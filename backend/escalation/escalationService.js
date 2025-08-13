const { query } = require('../api/config/database');
const logger = require('../api/utils/logger');
const { broadcastToAgents } = require('../websocket/socketHandler');

class EscalationService {
  constructor() {
    this.escalationRules = new Map();
    this.loadEscalationRules();
  }

  /**
   * Load escalation rules from database
   */
  async loadEscalationRules() {
    try {
      const rulesResult = await query(`
        SELECT * FROM escalation_rules 
        WHERE is_active = true 
        ORDER BY priority ASC
      `);

      this.escalationRules.clear();
      rulesResult.rows.forEach(rule => {
        this.escalationRules.set(rule.id, rule);
      });

      logger.info(`Loaded ${this.escalationRules.size} escalation rules`);
    } catch (error) {
      logger.error('Error loading escalation rules:', error);
    }
  }

  /**
   * Check if a conversation should be escalated
   * @param {Object} context - Escalation context
   * @returns {Object} - Escalation decision
   */
  async shouldEscalate(context) {
    const {
      conversationId,
      message,
      aiConfidence,
      conversationHistory = [],
      customerData = {}
    } = context;

    try {
      // Check each escalation rule
      for (const [ruleId, rule] of this.escalationRules) {
        const shouldTrigger = await this.evaluateRule(rule, {
          conversationId,
          message,
          aiConfidence,
          conversationHistory,
          customerData
        });

        if (shouldTrigger) {
          const assignedAgent = await this.findAvailableAgent(rule, context);
          
          logger.info('Escalation triggered', {
            conversationId,
            ruleId,
            ruleName: rule.name,
            assignedAgentId: assignedAgent?.id
          });

          return {
            escalate: true,
            reason: rule.description || rule.name,
            ruleId,
            priority: this.calculateEscalationPriority(rule, context),
            assignedAgentId: assignedAgent?.id,
            estimatedWaitTime: assignedAgent?.estimatedWaitTime || null
          };
        }
      }

      return { escalate: false };

    } catch (error) {
      logger.error('Error in escalation evaluation:', error);
      // In case of error, escalate for safety
      return {
        escalate: true,
        reason: 'System error - escalating for safety',
        priority: 2
      };
    }
  }

  /**
   * Evaluate a specific escalation rule
   * @param {Object} rule - Escalation rule
   * @param {Object} context - Context data
   * @returns {boolean} - Whether rule should trigger
   */
  async evaluateRule(rule, context) {
    const { trigger_type, trigger_config } = rule;
    const { message, aiConfidence, conversationHistory, conversationId } = context;

    switch (trigger_type) {
      case 'confidence_threshold':
        return this.evaluateConfidenceThreshold(aiConfidence, trigger_config);

      case 'keyword':
        return this.evaluateKeywordTrigger(message, trigger_config);

      case 'sentiment':
        return this.evaluateSentimentTrigger(message, trigger_config);

      case 'exchange_count':
        return this.evaluateExchangeCount(conversationHistory, trigger_config);

      case 'time_based':
        return await this.evaluateTimeBased(conversationId, trigger_config);

      case 'customer_type':
        return this.evaluateCustomerType(context.customerData, trigger_config);

      default:
        logger.warn('Unknown escalation trigger type:', trigger_type);
        return false;
    }
  }

  /**
   * Evaluate confidence threshold trigger
   */
  evaluateConfidenceThreshold(aiConfidence, config) {
    const threshold = config.threshold || 0.7;
    return aiConfidence !== null && aiConfidence < threshold;
  }

  /**
   * Evaluate keyword trigger
   */
  evaluateKeywordTrigger(message, config) {
    const keywords = config.keywords || [];
    const messageLower = message.toLowerCase();
    
    return keywords.some(keyword => 
      messageLower.includes(keyword.toLowerCase())
    );
  }

  /**
   * Evaluate sentiment trigger
   */
  evaluateSentimentTrigger(message, config) {
    const { sentiment_threshold = -0.5, keywords = [] } = config;
    const messageLower = message.toLowerCase();

    // Simple sentiment analysis based on negative keywords
    const negativeKeywords = [
      'angry', 'frustrated', 'terrible', 'worst', 'horrible',
      'awful', 'disappointed', 'furious', 'outraged', 'disgusted',
      'hate', 'stupid', 'useless', 'pathetic', 'ridiculous'
    ];

    const sentimentKeywords = [...negativeKeywords, ...keywords];
    const negativeCount = sentimentKeywords.filter(keyword => 
      messageLower.includes(keyword.toLowerCase())
    ).length;

    // Calculate basic sentiment score
    const sentimentScore = negativeCount > 0 ? -(negativeCount * 0.3) : 0;
    
    return sentimentScore < sentiment_threshold;
  }

  /**
   * Evaluate exchange count trigger
   */
  evaluateExchangeCount(conversationHistory, config) {
    const maxExchanges = config.max_exchanges || 3;
    
    // Count back-and-forth exchanges (customer -> ai -> customer -> ai)
    let exchanges = 0;
    let lastSender = null;
    
    for (const msg of conversationHistory) {
      if (msg.sender !== lastSender) {
        if (msg.sender === 'customer' || msg.sender === 'ai') {
          exchanges++;
        }
        lastSender = msg.sender;
      }
    }

    return Math.floor(exchanges / 2) >= maxExchanges;
  }

  /**
   * Evaluate time-based trigger
   */
  async evaluateTimeBased(conversationId, config) {
    try {
      const { max_duration_minutes = 30 } = config;
      
      const conversationResult = await query(`
        SELECT created_at FROM conversations WHERE id = $1
      `, [conversationId]);

      if (conversationResult.rows.length === 0) return false;

      const startTime = new Date(conversationResult.rows[0].created_at);
      const currentTime = new Date();
      const durationMinutes = (currentTime - startTime) / (1000 * 60);

      return durationMinutes > max_duration_minutes;
    } catch (error) {
      logger.error('Error evaluating time-based trigger:', error);
      return false;
    }
  }

  /**
   * Evaluate customer type trigger
   */
  evaluateCustomerType(customerData, config) {
    const { customer_types = [], priority_customers = [] } = config;
    
    if (priority_customers.includes(customerData.email)) {
      return true;
    }

    if (customerData.type && customer_types.includes(customerData.type)) {
      return true;
    }

    return false;
  }

  /**
   * Find available agent for escalation
   * @param {Object} rule - Escalation rule
   * @param {Object} context - Context data
   * @returns {Object} - Available agent info
   */
  async findAvailableAgent(rule, context) {
    try {
      const { action_config } = rule;
      const requiredSpecialty = action_config.required_specialty;

      let specialtyClause = '';
      const queryParams = [];

      if (requiredSpecialty) {
        specialtyClause = 'AND $1 = ANY(ag.specialty)';
        queryParams.push(requiredSpecialty);
      }

      const agentQuery = `
        SELECT 
          u.id, u.name, u.email,
          ag.status, ag.current_chat_count, ag.max_concurrent_chats,
          ag.specialty,
          -- Calculate estimated wait time based on current load
          CASE 
            WHEN ag.current_chat_count = 0 THEN 0
            WHEN ag.current_chat_count < ag.max_concurrent_chats THEN ag.current_chat_count * 2
            ELSE 10 + (ag.current_chat_count - ag.max_concurrent_chats) * 5
          END as estimated_wait_minutes
        FROM users u
        INNER JOIN agent_status ag ON u.id = ag.agent_id
        WHERE u.role = 'agent' 
          AND u.is_active = true
          AND ag.status = 'online'
          AND ag.current_chat_count < ag.max_concurrent_chats
          ${specialtyClause}
        ORDER BY 
          ag.current_chat_count ASC,
          ag.last_activity DESC
        LIMIT 1
      `;

      const result = await query(agentQuery, queryParams);

      if (result.rows.length > 0) {
        const agent = result.rows[0];
        
        // Update agent's current chat count
        await query(`
          UPDATE agent_status 
          SET current_chat_count = current_chat_count + 1
          WHERE agent_id = $1
        `, [agent.id]);

        return {
          id: agent.id,
          name: agent.name,
          email: agent.email,
          specialty: agent.specialty,
          estimatedWaitTime: agent.estimated_wait_minutes
        };
      }

      // No agents available - add to queue
      logger.warn('No agents available for escalation', {
        conversationId: context.conversationId,
        requiredSpecialty
      });

      return null;

    } catch (error) {
      logger.error('Error finding available agent:', error);
      return null;
    }
  }

  /**
   * Calculate escalation priority
   * @param {Object} rule - Escalation rule
   * @param {Object} context - Context data
   * @returns {number} - Priority level (1=highest, 4=lowest)
   */
  calculateEscalationPriority(rule, context) {
    let priority = rule.priority || 3;

    // Adjust priority based on context
    if (context.aiConfidence !== null && context.aiConfidence < 0.5) {
      priority = Math.max(1, priority - 1); // Increase priority for very low confidence
    }

    if (context.customerData?.type === 'vip') {
      priority = Math.max(1, priority - 1); // Increase priority for VIP customers
    }

    if (rule.trigger_type === 'sentiment' && context.message) {
      const urgentWords = ['emergency', 'urgent', 'asap', 'immediately'];
      const hasUrgentWords = urgentWords.some(word => 
        context.message.toLowerCase().includes(word)
      );
      if (hasUrgentWords) {
        priority = 1; // Highest priority for urgent requests
      }
    }

    return Math.max(1, Math.min(4, priority));
  }

  /**
   * Notify agents about new escalation
   * @param {string} conversationId - Conversation ID
   * @param {Object} escalationInfo - Escalation details
   */
  async notifyAgents(conversationId, escalationInfo) {
    try {
      // Get conversation details for notification
      const conversationResult = await query(`
        SELECT 
          c.*, 
          u.name as customer_name, 
          u.email as customer_email,
          (SELECT content FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message
        FROM conversations c
        LEFT JOIN users u ON c.customer_id = u.id
        WHERE c.id = $1
      `, [conversationId]);

      if (conversationResult.rows.length === 0) return;

      const conversation = conversationResult.rows[0];

      const notification = {
        type: 'escalation',
        conversationId,
        conversation,
        escalation: escalationInfo,
        timestamp: new Date().toISOString()
      };

      // Broadcast to all online agents
      broadcastToAgents('new_escalation', notification);

      logger.info('Escalation notification sent to agents', {
        conversationId,
        reason: escalationInfo.reason
      });

    } catch (error) {
      logger.error('Error notifying agents about escalation:', error);
    }
  }

  /**
   * Create escalation rule
   * @param {Object} ruleData - Rule configuration
   * @returns {Object} - Created rule
   */
  async createEscalationRule(ruleData) {
    try {
      const {
        name,
        description,
        trigger_type,
        trigger_config,
        action_config,
        priority = 100
      } = ruleData;

      const result = await query(`
        INSERT INTO escalation_rules (
          name, description, trigger_type, trigger_config, action_config, priority
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `, [name, description, trigger_type, trigger_config, action_config, priority]);

      // Reload rules
      await this.loadEscalationRules();

      logger.info('Escalation rule created', {
        ruleId: result.rows[0].id,
        name
      });

      return result.rows[0];
    } catch (error) {
      logger.error('Error creating escalation rule:', error);
      throw error;
    }
  }

  /**
   * Update escalation rule
   * @param {string} ruleId - Rule ID
   * @param {Object} updates - Rule updates
   * @returns {Object} - Updated rule
   */
  async updateEscalationRule(ruleId, updates) {
    try {
      const updateFields = [];
      const queryParams = [];
      let paramCount = 1;

      Object.entries(updates).forEach(([key, value]) => {
        if (['name', 'description', 'trigger_config', 'action_config', 'priority', 'is_active'].includes(key)) {
          updateFields.push(`${key} = $${paramCount}`);
          queryParams.push(value);
          paramCount++;
        }
      });

      if (updateFields.length === 0) {
        throw new Error('No valid fields to update');
      }

      queryParams.push(ruleId);
      const updateQuery = `
        UPDATE escalation_rules 
        SET ${updateFields.join(', ')}
        WHERE id = $${paramCount}
        RETURNING *
      `;

      const result = await query(updateQuery, queryParams);

      if (result.rows.length === 0) {
        throw new Error('Escalation rule not found');
      }

      // Reload rules
      await this.loadEscalationRules();

      logger.info('Escalation rule updated', {
        ruleId,
        updatedFields: Object.keys(updates)
      });

      return result.rows[0];
    } catch (error) {
      logger.error('Error updating escalation rule:', error);
      throw error;
    }
  }

  /**
   * Get escalation statistics
   * @param {Object} options - Query options
   * @returns {Object} - Escalation stats
   */
  async getEscalationStats(options = {}) {
    try {
      const { start_date, end_date } = options;
      
      const defaultStartDate = new Date();
      defaultStartDate.setDate(defaultStartDate.getDate() - 7);
      
      const startDate = start_date || defaultStartDate.toISOString();
      const endDate = end_date || new Date().toISOString();

      const statsQuery = `
        SELECT 
          er.name as rule_name,
          er.trigger_type,
          COUNT(*) as trigger_count,
          AVG(cm.resolution_time_seconds) as avg_resolution_time
        FROM messages m
        INNER JOIN conversations c ON m.conversation_id = c.id
        LEFT JOIN conversation_metrics cm ON c.id = cm.conversation_id
        INNER JOIN escalation_rules er ON m.metadata->>'rule_id' = er.id::text
        WHERE m.sender_type = 'system'
          AND m.metadata->>'escalation_reason' IS NOT NULL
          AND m.created_at BETWEEN $1 AND $2
        GROUP BY er.id, er.name, er.trigger_type
        ORDER BY trigger_count DESC
      `;

      const result = await query(statsQuery, [startDate, endDate]);

      return {
        period: { start_date: startDate, end_date: endDate },
        rule_statistics: result.rows
      };
    } catch (error) {
      logger.error('Error getting escalation stats:', error);
      throw error;
    }
  }
}

// Create singleton instance
const escalationService = new EscalationService();

module.exports = escalationService;