const express = require('express');
const Joi = require('joi');
const { v4: uuidv4 } = require('uuid');

const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { query } = require('../config/database');
const logger = require('../utils/logger');

const router = express.Router();

// Validation schemas
const createUserSchema = Joi.object({
  email: Joi.string().email().required(),
  name: Joi.string().required().max(255),
  role: Joi.string().valid('customer', 'agent', 'admin').default('customer'),
  phone: Joi.string().max(50).optional(),
  metadata: Joi.object().optional()
});

const updateUserSchema = Joi.object({
  name: Joi.string().max(255).optional(),
  phone: Joi.string().max(50).optional(),
  avatar_url: Joi.string().uri().optional(),
  metadata: Joi.object().optional()
});

// GET /api/users - Get users (with filtering)
router.get('/', asyncHandler(async (req, res) => {
  const { role, active, limit = 50, offset = 0, search } = req.query;

  let whereClause = '1=1';
  const queryParams = [];

  if (role) {
    whereClause += ' AND role = $' + (queryParams.length + 1);
    queryParams.push(role);
  }

  if (active !== undefined) {
    whereClause += ' AND is_active = $' + (queryParams.length + 1);
    queryParams.push(active === 'true');
  }

  if (search) {
    whereClause += ' AND (name ILIKE $' + (queryParams.length + 1) + ' OR email ILIKE $' + (queryParams.length + 2) + ')';
    queryParams.push(`%${search}%`, `%${search}%`);
  }

  const usersQuery = `
    SELECT 
      id, email, name, role, phone, avatar_url, is_active, created_at, updated_at,
      (CASE WHEN role = 'agent' THEN 
        (SELECT status FROM agent_status WHERE agent_id = users.id)
       ELSE NULL END) as agent_status
    FROM users
    WHERE ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${queryParams.length + 1} OFFSET $${queryParams.length + 2}
  `;

  queryParams.push(parseInt(limit), parseInt(offset));

  const result = await query(usersQuery, queryParams);

  // Get total count for pagination
  const countQuery = `SELECT COUNT(*) FROM users WHERE ${whereClause}`;
  const countResult = await query(countQuery, queryParams.slice(0, -2));

  res.json({
    success: true,
    data: {
      users: result.rows,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        total: parseInt(countResult.rows[0].count)
      }
    }
  });
}));

// GET /api/users/:id - Get user by ID
router.get('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)) {
    throw new AppError('Invalid user ID format', 400, 'INVALID_ID');
  }

  const userQuery = `
    SELECT 
      u.*, 
      (CASE WHEN u.role = 'agent' THEN 
        json_build_object(
          'status', as_table.status,
          'max_concurrent_chats', as_table.max_concurrent_chats,
          'current_chat_count', as_table.current_chat_count,
          'specialty', as_table.specialty,
          'last_activity', as_table.last_activity
        )
       ELSE NULL END) as agent_info
    FROM users u
    LEFT JOIN agent_status as_table ON u.id = as_table.agent_id
    WHERE u.id = $1
  `;

  const result = await query(userQuery, [id]);

  if (result.rows.length === 0) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  res.json({
    success: true,
    data: {
      user: result.rows[0]
    }
  });
}));

// POST /api/users - Create new user
router.post('/', asyncHandler(async (req, res) => {
  const { error, value } = createUserSchema.validate(req.body);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { email, name, role, phone, metadata } = value;
  const userId = uuidv4();

  // Check if email already exists
  const existingUser = await query('SELECT id FROM users WHERE email = $1', [email]);
  if (existingUser.rows.length > 0) {
    throw new AppError('Email already exists', 409, 'EMAIL_EXISTS');
  }

  const result = await query(`
    INSERT INTO users (id, email, name, role, phone, metadata)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING *
  `, [userId, email, name, role, phone, metadata || {}]);

  // If creating an agent, also create agent_status record
  if (role === 'agent') {
    await query(`
      INSERT INTO agent_status (agent_id, status, specialty)
      VALUES ($1, 'offline', ARRAY[]::text[])
    `, [userId]);
  }

  logger.info('User created', {
    userId,
    email,
    role
  });

  res.status(201).json({
    success: true,
    data: {
      user: result.rows[0]
    }
  });
}));

// PUT /api/users/:id - Update user
router.put('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { error, value } = updateUserSchema.validate(req.body);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { name, phone, avatar_url, metadata } = value;

  // Build dynamic update query
  const updateFields = [];
  const queryParams = [];
  let paramCount = 1;

  if (name !== undefined) {
    updateFields.push(`name = $${paramCount}`);
    queryParams.push(name);
    paramCount++;
  }

  if (phone !== undefined) {
    updateFields.push(`phone = $${paramCount}`);
    queryParams.push(phone);
    paramCount++;
  }

  if (avatar_url !== undefined) {
    updateFields.push(`avatar_url = $${paramCount}`);
    queryParams.push(avatar_url);
    paramCount++;
  }

  if (metadata !== undefined) {
    updateFields.push(`metadata = $${paramCount}`);
    queryParams.push(metadata);
    paramCount++;
  }

  if (updateFields.length === 0) {
    throw new AppError('No valid fields to update', 400, 'NO_UPDATE_FIELDS');
  }

  updateFields.push(`updated_at = NOW()`);
  queryParams.push(id);

  const updateQuery = `
    UPDATE users 
    SET ${updateFields.join(', ')}
    WHERE id = $${paramCount}
    RETURNING *
  `;

  const result = await query(updateQuery, queryParams);

  if (result.rows.length === 0) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  logger.info('User updated', {
    userId: id,
    updatedFields: Object.keys(value)
  });

  res.json({
    success: true,
    data: {
      user: result.rows[0]
    }
  });
}));

// DELETE /api/users/:id - Soft delete user
router.delete('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await query(`
    UPDATE users 
    SET is_active = false, updated_at = NOW()
    WHERE id = $1 AND is_active = true
    RETURNING id, email, name
  `, [id]);

  if (result.rows.length === 0) {
    throw new AppError('User not found or already inactive', 404, 'USER_NOT_FOUND');
  }

  logger.info('User deactivated', {
    userId: id,
    email: result.rows[0].email
  });

  res.json({
    success: true,
    data: {
      message: 'User deactivated successfully',
      user: result.rows[0]
    }
  });
}));

// GET /api/users/agents/available - Get available agents
router.get('/agents/available', asyncHandler(async (req, res) => {
  const { specialty } = req.query;

  let specialtyClause = '';
  const queryParams = [];

  if (specialty) {
    specialtyClause = 'AND $1 = ANY(as_table.specialty)';
    queryParams.push(specialty);
  }

  const agentsQuery = `
    SELECT 
      u.id, u.name, u.email, u.avatar_url,
      as_table.status, as_table.max_concurrent_chats, as_table.current_chat_count,
      as_table.specialty, as_table.last_activity
    FROM users u
    INNER JOIN agent_status as_table ON u.id = as_table.agent_id
    WHERE u.role = 'agent' 
      AND u.is_active = true
      AND as_table.status IN ('online', 'away')
      AND as_table.current_chat_count < as_table.max_concurrent_chats
      ${specialtyClause}
    ORDER BY as_table.current_chat_count ASC, as_table.last_activity DESC
  `;

  const result = await query(agentsQuery, queryParams);

  res.json({
    success: true,
    data: {
      agents: result.rows,
      count: result.rows.length
    }
  });
}));

// PUT /api/users/:id/agent-settings - Update agent-specific settings
router.put('/:id/agent-settings', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { max_concurrent_chats, specialty } = req.body;

  // Validate agent exists
  const userResult = await query('SELECT role FROM users WHERE id = $1', [id]);
  if (userResult.rows.length === 0 || userResult.rows[0].role !== 'agent') {
    throw new AppError('Agent not found', 404, 'AGENT_NOT_FOUND');
  }

  // Build update query for agent_status
  const updateFields = [];
  const queryParams = [];
  let paramCount = 1;

  if (max_concurrent_chats !== undefined) {
    if (max_concurrent_chats < 1 || max_concurrent_chats > 20) {
      throw new AppError('Max concurrent chats must be between 1 and 20', 400, 'INVALID_CHAT_LIMIT');
    }
    updateFields.push(`max_concurrent_chats = $${paramCount}`);
    queryParams.push(max_concurrent_chats);
    paramCount++;
  }

  if (specialty !== undefined) {
    if (!Array.isArray(specialty)) {
      throw new AppError('Specialty must be an array', 400, 'INVALID_SPECIALTY');
    }
    updateFields.push(`specialty = $${paramCount}`);
    queryParams.push(specialty);
    paramCount++;
  }

  if (updateFields.length === 0) {
    throw new AppError('No valid fields to update', 400, 'NO_UPDATE_FIELDS');
  }

  updateFields.push(`updated_at = NOW()`);
  queryParams.push(id);

  const updateQuery = `
    UPDATE agent_status 
    SET ${updateFields.join(', ')}
    WHERE agent_id = $${paramCount}
    RETURNING *
  `;

  const result = await query(updateQuery, queryParams);

  logger.info('Agent settings updated', {
    agentId: id,
    max_concurrent_chats,
    specialty
  });

  res.json({
    success: true,
    data: {
      agent_settings: result.rows[0]
    }
  });
}));

// GET /api/users/:id/conversations - Get user's conversations
router.get('/:id/conversations', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, limit = 20, offset = 0 } = req.query;

  let whereClause = '(c.customer_id = $1 OR c.agent_id = $1)';
  const queryParams = [id];

  if (status) {
    whereClause += ' AND c.status = $' + (queryParams.length + 1);
    queryParams.push(status);
  }

  const conversationsQuery = `
    SELECT 
      c.*,
      u_customer.name as customer_name,
      u_customer.email as customer_email,
      u_agent.name as agent_name,
      (SELECT content FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message,
      (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id) as message_count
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
        offset: parseInt(offset)
      }
    }
  });
}));

module.exports = router;