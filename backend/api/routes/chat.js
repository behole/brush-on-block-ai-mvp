const express = require('express');
const Joi = require('joi');
const { v4: uuidv4 } = require('uuid');

const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { aiChatLimiter } = require('../middleware/rateLimiter');
const { query, transaction } = require('../config/database');
const logger = require('../utils/logger');
const aiEngine = require('../../ai-engine/ragProcessor');
const escalationService = require('../../escalation/escalationService');

const router = express.Router();

// Validation schemas
const messageSchema = Joi.object({
  conversationId: Joi.string().uuid().optional(),
  content: Joi.string().required().max(2000),
  customerId: Joi.string().uuid().optional(),
  customerEmail: Joi.string().email().optional(),
  customerName: Joi.string().max(100).optional(),
  metadata: Joi.object().optional()
});

const conversationSchema = Joi.object({
  customerId: Joi.string().uuid().optional(),
  subject: Joi.string().max(500).optional(),
  priority: Joi.number().integer().min(1).max(4).default(3),
  metadata: Joi.object().optional()
});

// GET /api/chat/conversations - Get conversations (for agents/admin)
router.get('/conversations', asyncHandler(async (req, res) => {
  const { status, limit = 20, offset = 0, agentId, customerId } = req.query;

  let whereClause = '1=1';
  const queryParams = [];

  if (status) {
    whereClause += ' AND c.status = $' + (queryParams.length + 1);
    queryParams.push(status);
  }

  if (agentId) {
    whereClause += ' AND c.agent_id = $' + (queryParams.length + 1);
    queryParams.push(agentId);
  }

  if (customerId) {
    whereClause += ' AND c.customer_id = $' + (queryParams.length + 1);
    queryParams.push(customerId);
  }

  const conversationsQuery = `
    SELECT 
      c.*,
      u_customer.name as customer_name,
      u_customer.email as customer_email,
      u_agent.name as agent_name,
      (
        SELECT content 
        FROM messages 
        WHERE conversation_id = c.id 
        ORDER BY created_at DESC 
        LIMIT 1
      ) as last_message,
      (
        SELECT COUNT(*) 
        FROM messages 
        WHERE conversation_id = c.id
      ) as message_count
    FROM conversations c
    LEFT JOIN users u_customer ON c.customer_id = u_customer.id
    LEFT JOIN users u_agent ON c.agent_id = u_agent.id
    WHERE ${whereClause}
    ORDER BY c.updated_at DESC
    LIMIT $${queryParams.length + 1} OFFSET $${queryParams.length + 2}
  `;

  queryParams.push(parseInt(limit), parseInt(offset));

  const result = await query(conversationsQuery, queryParams);

  res.json({
    success: true,
    data: {
      conversations: result.rows,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        total: result.rows.length
      }
    }
  });
}));

// POST /api/chat/conversations - Create new conversation
router.post('/conversations', asyncHandler(async (req, res) => {
  const { error, value } = conversationSchema.validate(req.body);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { customerId, subject, priority, metadata } = value;
  const conversationId = uuidv4();

  const result = await query(`
    INSERT INTO conversations (id, customer_id, subject, priority, metadata, status)
    VALUES ($1, $2, $3, $4, $5, 'active')
    RETURNING *
  `, [conversationId, customerId, subject, priority, metadata || {}]);

  logger.info('New conversation created', {
    conversationId,
    customerId,
    subject
  });

  res.status(201).json({
    success: true,
    data: {
      conversation: result.rows[0]
    }
  });
}));

// POST /api/chat/message - Send message and get AI response
router.post('/message', aiChatLimiter, asyncHandler(async (req, res) => {
  const { error, value } = messageSchema.validate(req.body);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { conversationId, content, customerId, customerEmail, customerName, metadata } = value;

  await transaction(async (client) => {
    let actualConversationId = conversationId;
    let customer = null;

    // Create or get customer if needed
    if (!customerId && customerEmail) {
      const existingCustomer = await client.query(
        'SELECT * FROM users WHERE email = $1 AND role = $2',
        [customerEmail, 'customer']
      );

      if (existingCustomer.rows.length > 0) {
        customer = existingCustomer.rows[0];
      } else {
        const newCustomer = await client.query(`
          INSERT INTO users (email, name, role)
          VALUES ($1, $2, 'customer')
          RETURNING *
        `, [customerEmail, customerName || 'Anonymous']);
        customer = newCustomer.rows[0];
      }
    } else if (customerId) {
      const customerResult = await client.query('SELECT * FROM users WHERE id = $1', [customerId]);
      customer = customerResult.rows[0];
    }

    // Create conversation if it doesn't exist
    if (!actualConversationId) {
      actualConversationId = uuidv4();
      await client.query(`
        INSERT INTO conversations (id, customer_id, status)
        VALUES ($1, $2, 'active')
      `, [actualConversationId, customer?.id]);
    }

    // Insert customer message
    const customerMessageId = uuidv4();
    await client.query(`
      INSERT INTO messages (id, conversation_id, sender_id, sender_type, content, metadata)
      VALUES ($1, $2, $3, 'customer', $4, $5)
    `, [customerMessageId, actualConversationId, customer?.id, content, metadata || {}]);

    // Get conversation history for context
    const historyResult = await client.query(`
      SELECT content, sender_type, created_at
      FROM messages
      WHERE conversation_id = $1
      ORDER BY created_at ASC
    `, [actualConversationId]);

    const conversationHistory = historyResult.rows.map(row => ({
      content: row.content,
      sender: row.sender_type,
      timestamp: row.created_at
    }));

    try {
      // Generate AI response using RAG system
      const aiResponse = await aiEngine.generateResponse(content, conversationHistory);

      // Check for escalation triggers
      const shouldEscalate = await escalationService.shouldEscalate({
        conversationId: actualConversationId,
        message: content,
        aiConfidence: aiResponse.confidence,
        conversationHistory
      });

      if (shouldEscalate.escalate) {
        // Handle escalation
        await client.query(`
          UPDATE conversations 
          SET status = 'escalated', agent_id = $2, updated_at = NOW()
          WHERE id = $1
        `, [actualConversationId, shouldEscalate.assignedAgentId]);

        // Insert escalation system message
        await client.query(`
          INSERT INTO messages (id, conversation_id, sender_type, content, metadata)
          VALUES ($1, $2, 'system', $3, $4)
        `, [
          uuidv4(),
          actualConversationId,
          `This conversation has been escalated to a human agent: ${shouldEscalate.reason}`,
          { escalation_reason: shouldEscalate.reason, agent_id: shouldEscalate.assignedAgentId }
        ]);

        logger.escalation({
          conversationId: actualConversationId,
          reason: shouldEscalate.reason,
          customerId: customer?.id,
          agentId: shouldEscalate.assignedAgentId
        });

        res.json({
          success: true,
          data: {
            conversationId: actualConversationId,
            response: {
              content: "I'm connecting you with one of our specialists who can better assist you. Please wait a moment.",
              sender: 'system',
              escalated: true,
              escalationReason: shouldEscalate.reason
            }
          }
        });
      } else {
        // Insert AI response
        const aiMessageId = uuidv4();
        await client.query(`
          INSERT INTO messages (id, conversation_id, sender_type, content, ai_confidence_score, metadata)
          VALUES ($1, $2, 'ai', $3, $4, $5)
        `, [
          aiMessageId,
          actualConversationId,
          aiResponse.content,
          aiResponse.confidence,
          { sources: aiResponse.sources || [] }
        ]);

        // Update conversation timestamp
        await client.query('UPDATE conversations SET updated_at = NOW() WHERE id = $1', [actualConversationId]);

        logger.aiInteraction({
          conversationId: actualConversationId,
          userMessage: content,
          aiResponse: aiResponse.content,
          confidence: aiResponse.confidence,
          escalated: false
        });

        res.json({
          success: true,
          data: {
            conversationId: actualConversationId,
            response: {
              content: aiResponse.content,
              sender: 'ai',
              confidence: aiResponse.confidence,
              sources: aiResponse.sources || [],
              escalated: false
            }
          }
        });
      }
    } catch (aiError) {
      logger.error('AI processing error:', aiError);

      // Fallback to human escalation if AI fails
      await client.query(`
        UPDATE conversations 
        SET status = 'escalated', updated_at = NOW()
        WHERE id = $1
      `, [actualConversationId]);

      res.json({
        success: true,
        data: {
          conversationId: actualConversationId,
          response: {
            content: "I'm having trouble processing your request right now. Let me connect you with a human agent who can help.",
            sender: 'system',
            escalated: true,
            escalationReason: 'AI service unavailable'
          }
        }
      });
    }
  });
}));

// GET /api/chat/conversations/:id/messages - Get conversation messages
router.get('/conversations/:id/messages', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { limit = 50, offset = 0 } = req.query;

  if (!id || !id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)) {
    throw new AppError('Invalid conversation ID', 400, 'INVALID_ID');
  }

  const messagesResult = await query(`
    SELECT 
      m.*,
      u.name as sender_name,
      u.email as sender_email
    FROM messages m
    LEFT JOIN users u ON m.sender_id = u.id
    WHERE m.conversation_id = $1
    ORDER BY m.created_at ASC
    LIMIT $2 OFFSET $3
  `, [id, parseInt(limit), parseInt(offset)]);

  res.json({
    success: true,
    data: {
      messages: messagesResult.rows
    }
  });
}));

// POST /api/chat/conversations/:id/assign - Assign conversation to agent
router.post('/conversations/:id/assign', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { agentId } = req.body;

  if (!agentId) {
    throw new AppError('Agent ID is required', 400, 'MISSING_AGENT_ID');
  }

  const result = await query(`
    UPDATE conversations 
    SET agent_id = $1, status = 'active', updated_at = NOW()
    WHERE id = $2
    RETURNING *
  `, [agentId, id]);

  if (result.rows.length === 0) {
    throw new AppError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
  }

  logger.info('Conversation assigned to agent', {
    conversationId: id,
    agentId
  });

  res.json({
    success: true,
    data: {
      conversation: result.rows[0]
    }
  });
}));

// POST /api/chat/conversations/:id/close - Close conversation
router.post('/conversations/:id/close', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { resolution, feedback } = req.body;

  const result = await query(`
    UPDATE conversations 
    SET status = 'closed', closed_at = NOW(), updated_at = NOW(),
        metadata = metadata || $2
    WHERE id = $1
    RETURNING *
  `, [id, { resolution, feedback }]);

  if (result.rows.length === 0) {
    throw new AppError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
  }

  logger.info('Conversation closed', {
    conversationId: id,
    resolution
  });

  res.json({
    success: true,
    data: {
      conversation: result.rows[0]
    }
  });
}));

module.exports = router;