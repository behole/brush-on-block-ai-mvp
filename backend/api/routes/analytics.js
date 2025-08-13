const express = require('express');
const Joi = require('joi');

const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { query } = require('../config/database');
const logger = require('../utils/logger');

const router = express.Router();

// Validation schema for date range queries
const dateRangeSchema = Joi.object({
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().optional(),
  period: Joi.string().valid('hour', 'day', 'week', 'month').default('day')
});

// GET /api/analytics/dashboard - Main dashboard metrics
router.get('/dashboard', asyncHandler(async (req, res) => {
  const { error, value } = dateRangeSchema.validate(req.query);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { start_date, end_date } = value;
  
  // Default to last 30 days if no date range provided
  const defaultStartDate = new Date();
  defaultStartDate.setDate(defaultStartDate.getDate() - 30);
  
  const startDate = start_date || defaultStartDate.toISOString();
  const endDate = end_date || new Date().toISOString();

  // Get overall metrics
  const overallMetrics = await query(`
    SELECT 
      COUNT(DISTINCT c.id) as total_conversations,
      COUNT(DISTINCT c.customer_id) as unique_customers,
      COUNT(DISTINCT c.agent_id) as active_agents,
      AVG(CASE WHEN cm.resolution_time_seconds IS NOT NULL 
          THEN cm.resolution_time_seconds END) as avg_resolution_time,
      COUNT(CASE WHEN c.status = 'active' THEN 1 END) as active_conversations,
      COUNT(CASE WHEN c.status = 'waiting' THEN 1 END) as waiting_conversations,
      COUNT(CASE WHEN c.status = 'escalated' THEN 1 END) as escalated_conversations,
      COUNT(CASE WHEN c.status = 'closed' THEN 1 END) as closed_conversations
    FROM conversations c
    LEFT JOIN conversation_metrics cm ON c.id = cm.conversation_id
    WHERE c.created_at BETWEEN $1 AND $2
  `, [startDate, endDate]);

  // Get AI performance metrics
  const aiMetrics = await query(`
    SELECT 
      COUNT(*) as total_ai_messages,
      AVG(ai_confidence_score) as avg_confidence,
      COUNT(CASE WHEN ai_confidence_score < 0.7 THEN 1 END) as low_confidence_responses,
      COUNT(DISTINCT conversation_id) as conversations_with_ai
    FROM messages
    WHERE sender_type = 'ai' 
      AND created_at BETWEEN $1 AND $2
      AND ai_confidence_score IS NOT NULL
  `, [startDate, endDate]);

  // Get escalation metrics
  const escalationMetrics = await query(`
    SELECT 
      COUNT(*) as total_escalations,
      COUNT(CASE WHEN cm.resolution_type = 'ai_only' THEN 1 END) as ai_only_resolutions,
      COUNT(CASE WHEN cm.resolution_type = 'agent_assisted' THEN 1 END) as agent_assisted,
      COUNT(CASE WHEN cm.resolution_type = 'escalated' THEN 1 END) as escalated_resolutions,
      AVG(cm.escalation_count) as avg_escalations_per_conversation
    FROM conversation_metrics cm
    INNER JOIN conversations c ON cm.conversation_id = c.id
    WHERE c.created_at BETWEEN $1 AND $2
  `, [startDate, endDate]);

  // Get customer satisfaction
  const satisfactionMetrics = await query(`
    SELECT 
      AVG(rating) as avg_rating,
      COUNT(*) as total_ratings,
      COUNT(CASE WHEN rating >= 4 THEN 1 END) as positive_ratings,
      COUNT(CASE WHEN rating <= 2 THEN 1 END) as negative_ratings
    FROM feedback
    WHERE created_at BETWEEN $1 AND $2
  `, [startDate, endDate]);

  res.json({
    success: true,
    data: {
      period: { start_date: startDate, end_date: endDate },
      overall: overallMetrics.rows[0],
      ai_performance: aiMetrics.rows[0],
      escalations: escalationMetrics.rows[0],
      satisfaction: satisfactionMetrics.rows[0]
    }
  });
}));

// GET /api/analytics/conversations/timeline - Conversation volume over time
router.get('/conversations/timeline', asyncHandler(async (req, res) => {
  const { error, value } = dateRangeSchema.validate(req.query);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { start_date, end_date, period } = value;
  
  const defaultStartDate = new Date();
  defaultStartDate.setDate(defaultStartDate.getDate() - 30);
  
  const startDate = start_date || defaultStartDate.toISOString();
  const endDate = end_date || new Date().toISOString();

  // Determine date truncation based on period
  const dateTrunc = {
    'hour': 'hour',
    'day': 'day',
    'week': 'week',
    'month': 'month'
  }[period];

  const timelineQuery = `
    SELECT 
      DATE_TRUNC('${dateTrunc}', created_at) as time_period,
      COUNT(*) as conversation_count,
      COUNT(CASE WHEN status = 'closed' THEN 1 END) as closed_count,
      COUNT(CASE WHEN status = 'escalated' THEN 1 END) as escalated_count,
      COUNT(DISTINCT customer_id) as unique_customers
    FROM conversations
    WHERE created_at BETWEEN $1 AND $2
    GROUP BY time_period
    ORDER BY time_period
  `;

  const result = await query(timelineQuery, [startDate, endDate]);

  res.json({
    success: true,
    data: {
      period: { start_date: startDate, end_date: endDate, period },
      timeline: result.rows
    }
  });
}));

// GET /api/analytics/agents/performance - Agent performance metrics
router.get('/agents/performance', asyncHandler(async (req, res) => {
  const { error, value } = dateRangeSchema.validate(req.query);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { start_date, end_date } = value;
  
  const defaultStartDate = new Date();
  defaultStartDate.setDate(defaultStartDate.getDate() - 30);
  
  const startDate = start_date || defaultStartDate.toISOString();
  const endDate = end_date || new Date().toISOString();

  const agentPerformanceQuery = `
    SELECT 
      u.id as agent_id,
      u.name as agent_name,
      COUNT(DISTINCT c.id) as conversations_handled,
      COUNT(DISTINCT m.id) as messages_sent,
      AVG(cm.resolution_time_seconds) as avg_resolution_time,
      AVG(f.rating) as avg_customer_rating,
      COUNT(f.id) as feedback_count,
      COUNT(CASE WHEN cm.was_resolved = true THEN 1 END) as resolved_conversations,
      as_table.specialty
    FROM users u
    LEFT JOIN conversations c ON u.id = c.agent_id
    LEFT JOIN messages m ON c.id = m.conversation_id AND m.sender_id = u.id
    LEFT JOIN conversation_metrics cm ON c.id = cm.conversation_id
    LEFT JOIN feedback f ON c.id = f.conversation_id AND f.agent_id = u.id
    LEFT JOIN agent_status as_table ON u.id = as_table.agent_id
    WHERE u.role = 'agent'
      AND (c.created_at IS NULL OR c.created_at BETWEEN $1 AND $2)
    GROUP BY u.id, u.name, as_table.specialty
    ORDER BY conversations_handled DESC NULLS LAST
  `;

  const result = await query(agentPerformanceQuery, [startDate, endDate]);

  res.json({
    success: true,
    data: {
      period: { start_date: startDate, end_date: endDate },
      agents: result.rows
    }
  });
}));

// GET /api/analytics/topics - Most common conversation topics/categories
router.get('/topics', asyncHandler(async (req, res) => {
  const { error, value } = dateRangeSchema.validate(req.query);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { start_date, end_date } = value;
  
  const defaultStartDate = new Date();
  defaultStartDate.setDate(defaultStartDate.getDate() - 30);
  
  const startDate = start_date || defaultStartDate.toISOString();
  const endDate = end_date || new Date().toISOString();

  // Analyze conversation subjects and common keywords
  const topicsQuery = `
    SELECT 
      COALESCE(subject, 'No Subject') as topic,
      COUNT(*) as conversation_count,
      AVG(cm.resolution_time_seconds) as avg_resolution_time,
      COUNT(CASE WHEN status = 'escalated' THEN 1 END) as escalated_count,
      AVG(f.rating) as avg_satisfaction
    FROM conversations c
    LEFT JOIN conversation_metrics cm ON c.id = cm.conversation_id
    LEFT JOIN feedback f ON c.id = f.conversation_id
    WHERE c.created_at BETWEEN $1 AND $2
      AND subject IS NOT NULL
    GROUP BY subject
    HAVING COUNT(*) > 1
    ORDER BY conversation_count DESC
    LIMIT 20
  `;

  const result = await query(topicsQuery, [startDate, endDate]);

  // Get knowledge base usage statistics
  const knowledgeUsageQuery = `
    SELECT 
      kb.category,
      kb.content_type,
      COUNT(*) as usage_count
    FROM knowledge_base kb
    WHERE kb.is_active = true
    GROUP BY kb.category, kb.content_type
    ORDER BY usage_count DESC
  `;

  const knowledgeResult = await query(knowledgeUsageQuery);

  res.json({
    success: true,
    data: {
      period: { start_date: startDate, end_date: endDate },
      conversation_topics: result.rows,
      knowledge_categories: knowledgeResult.rows
    }
  });
}));

// GET /api/analytics/ai/confidence - AI confidence score distribution
router.get('/ai/confidence', asyncHandler(async (req, res) => {
  const { error, value } = dateRangeSchema.validate(req.query);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { start_date, end_date } = value;
  
  const defaultStartDate = new Date();
  defaultStartDate.setDate(defaultStartDate.getDate() - 7); // Default to last 7 days for AI metrics
  
  const startDate = start_date || defaultStartDate.toISOString();
  const endDate = end_date || new Date().toISOString();

  const confidenceDistributionQuery = `
    SELECT 
      CASE 
        WHEN ai_confidence_score >= 0.9 THEN 'Very High (0.9-1.0)'
        WHEN ai_confidence_score >= 0.8 THEN 'High (0.8-0.9)'
        WHEN ai_confidence_score >= 0.7 THEN 'Medium (0.7-0.8)'
        WHEN ai_confidence_score >= 0.6 THEN 'Low (0.6-0.7)'
        ELSE 'Very Low (<0.6)'
      END as confidence_range,
      COUNT(*) as message_count,
      AVG(ai_confidence_score) as avg_confidence,
      COUNT(CASE WHEN is_escalation_trigger = true THEN 1 END) as escalation_triggers
    FROM messages
    WHERE sender_type = 'ai' 
      AND ai_confidence_score IS NOT NULL
      AND created_at BETWEEN $1 AND $2
    GROUP BY 
      CASE 
        WHEN ai_confidence_score >= 0.9 THEN 'Very High (0.9-1.0)'
        WHEN ai_confidence_score >= 0.8 THEN 'High (0.8-0.9)'
        WHEN ai_confidence_score >= 0.7 THEN 'Medium (0.7-0.8)'
        WHEN ai_confidence_score >= 0.6 THEN 'Low (0.6-0.7)'
        ELSE 'Very Low (<0.6)'
      END
    ORDER BY avg_confidence DESC
  `;

  const result = await query(confidenceDistributionQuery, [startDate, endDate]);

  // Get hourly AI performance
  const hourlyPerformanceQuery = `
    SELECT 
      EXTRACT(hour FROM created_at) as hour_of_day,
      COUNT(*) as ai_responses,
      AVG(ai_confidence_score) as avg_confidence,
      COUNT(CASE WHEN is_escalation_trigger = true THEN 1 END) as escalations
    FROM messages
    WHERE sender_type = 'ai' 
      AND ai_confidence_score IS NOT NULL
      AND created_at BETWEEN $1 AND $2
    GROUP BY EXTRACT(hour FROM created_at)
    ORDER BY hour_of_day
  `;

  const hourlyResult = await query(hourlyPerformanceQuery, [startDate, endDate]);

  res.json({
    success: true,
    data: {
      period: { start_date: startDate, end_date: endDate },
      confidence_distribution: result.rows,
      hourly_performance: hourlyResult.rows
    }
  });
}));

// GET /api/analytics/escalations/reasons - Escalation reasons analysis
router.get('/escalations/reasons', asyncHandler(async (req, res) => {
  const { error, value } = dateRangeSchema.validate(req.query);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { start_date, end_date } = value;
  
  const defaultStartDate = new Date();
  defaultStartDate.setDate(defaultStartDate.getDate() - 30);
  
  const startDate = start_date || defaultStartDate.toISOString();
  const endDate = end_date || new Date().toISOString();

  // Analyze escalation triggers from messages metadata
  const escalationReasonsQuery = `
    SELECT 
      m.metadata->>'escalation_reason' as escalation_reason,
      COUNT(*) as occurrence_count,
      COUNT(DISTINCT m.conversation_id) as unique_conversations,
      AVG(cm.resolution_time_seconds) as avg_resolution_time_after_escalation
    FROM messages m
    INNER JOIN conversations c ON m.conversation_id = c.id
    LEFT JOIN conversation_metrics cm ON c.id = cm.conversation_id
    WHERE m.sender_type = 'system'
      AND m.metadata->>'escalation_reason' IS NOT NULL
      AND m.created_at BETWEEN $1 AND $2
    GROUP BY m.metadata->>'escalation_reason'
    ORDER BY occurrence_count DESC
  `;

  const result = await query(escalationReasonsQuery, [startDate, endDate]);

  // Get escalation trends over time
  const escalationTrendsQuery = `
    SELECT 
      DATE_TRUNC('day', m.created_at) as escalation_date,
      COUNT(*) as escalation_count,
      COUNT(DISTINCT m.conversation_id) as conversations_escalated
    FROM messages m
    WHERE m.sender_type = 'system'
      AND m.metadata->>'escalation_reason' IS NOT NULL
      AND m.created_at BETWEEN $1 AND $2
    GROUP BY DATE_TRUNC('day', m.created_at)
    ORDER BY escalation_date
  `;

  const trendsResult = await query(escalationTrendsQuery, [startDate, endDate]);

  res.json({
    success: true,
    data: {
      period: { start_date: startDate, end_date: endDate },
      escalation_reasons: result.rows,
      escalation_trends: trendsResult.rows
    }
  });
}));

// GET /api/analytics/response-times - Response time analysis
router.get('/response-times', asyncHandler(async (req, res) => {
  const { error, value } = dateRangeSchema.validate(req.query);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { start_date, end_date } = value;
  
  const defaultStartDate = new Date();
  defaultStartDate.setDate(defaultStartDate.getDate() - 7);
  
  const startDate = start_date || defaultStartDate.toISOString();
  const endDate = end_date || new Date().toISOString();

  const responseTimesQuery = `
    SELECT 
      cm.first_response_time_seconds,
      cm.avg_response_time_seconds,
      cm.resolution_time_seconds,
      c.status,
      c.priority,
      cm.resolution_type
    FROM conversation_metrics cm
    INNER JOIN conversations c ON cm.conversation_id = c.id
    WHERE c.created_at BETWEEN $1 AND $2
      AND cm.first_response_time_seconds IS NOT NULL
  `;

  const result = await query(responseTimesQuery, [startDate, endDate]);

  // Calculate percentiles and averages
  const analysisQuery = `
    SELECT 
      AVG(first_response_time_seconds) as avg_first_response,
      PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY first_response_time_seconds) as median_first_response,
      PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY first_response_time_seconds) as p95_first_response,
      AVG(resolution_time_seconds) as avg_resolution_time,
      PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY resolution_time_seconds) as median_resolution_time,
      PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY resolution_time_seconds) as p95_resolution_time
    FROM conversation_metrics cm
    INNER JOIN conversations c ON cm.conversation_id = c.id
    WHERE c.created_at BETWEEN $1 AND $2
      AND cm.first_response_time_seconds IS NOT NULL
  `;

  const analysisResult = await query(analysisQuery, [startDate, endDate]);

  res.json({
    success: true,
    data: {
      period: { start_date: startDate, end_date: endDate },
      response_time_data: result.rows,
      summary_statistics: analysisResult.rows[0]
    }
  });
}));

module.exports = router;