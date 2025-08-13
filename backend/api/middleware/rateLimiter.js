const rateLimit = require('express-rate-limit');
const logger = require('../utils/logger');

// Basic rate limiter for all routes
const basicLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX) || 100, // Limit each IP to 100 requests per windowMs
  message: {
    success: false,
    error: {
      message: 'Too many requests from this IP, please try again later',
      code: 'RATE_LIMIT_EXCEEDED'
    }
  },
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  handler: (req, res) => {
    logger.warn('Rate limit exceeded', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      url: req.originalUrl
    });
    res.status(429).json({
      success: false,
      error: {
        message: 'Too many requests from this IP, please try again later',
        code: 'RATE_LIMIT_EXCEEDED'
      }
    });
  }
});

// Strict rate limiter for AI chat endpoints
const aiChatLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 10, // Limit to 10 AI requests per minute per IP
  message: {
    success: false,
    error: {
      message: 'Too many chat requests, please slow down',
      code: 'CHAT_RATE_LIMIT_EXCEEDED'
    }
  },
  skipSuccessfulRequests: false,
  handler: (req, res) => {
    logger.warn('AI chat rate limit exceeded', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      conversationId: req.body.conversationId
    });
    res.status(429).json({
      success: false,
      error: {
        message: 'Too many chat requests, please slow down',
        code: 'CHAT_RATE_LIMIT_EXCEEDED'
      }
    });
  }
});

// File upload rate limiter
const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5, // Limit to 5 file uploads per 10 minutes per IP
  message: {
    success: false,
    error: {
      message: 'Too many file uploads, please try again later',
      code: 'UPLOAD_RATE_LIMIT_EXCEEDED'
    }
  },
  skipSuccessfulRequests: false
});

// Authentication rate limiter (for login attempts)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit to 5 login attempts per 15 minutes per IP
  message: {
    success: false,
    error: {
      message: 'Too many authentication attempts, please try again later',
      code: 'AUTH_RATE_LIMIT_EXCEEDED'
    }
  },
  skipSuccessfulRequests: true // Don't count successful requests
});

// Create dynamic rate limiter based on user type
const createUserBasedLimiter = (customerLimit, agentLimit) => {
  return rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: (req) => {
      // Check user role from token or session
      const userRole = req.user?.role || 'customer';
      return userRole === 'agent' ? agentLimit : customerLimit;
    },
    keyGenerator: (req) => {
      // Use user ID if available, otherwise fall back to IP
      return req.user?.id || req.ip;
    },
    message: (req) => ({
      success: false,
      error: {
        message: `Rate limit exceeded for ${req.user?.role || 'customer'}`,
        code: 'USER_RATE_LIMIT_EXCEEDED'
      }
    })
  });
};

module.exports = {
  basicLimiter,
  aiChatLimiter,
  uploadLimiter,
  authLimiter,
  createUserBasedLimiter
};