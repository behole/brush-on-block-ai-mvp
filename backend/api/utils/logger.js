const winston = require('winston');
const path = require('path');

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4
};

// Define colors for each level
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'white'
};

winston.addColors(colors);

// Define log format
const format = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.colorize({ all: true }),
  winston.format.printf((info) => {
    if (typeof info.message === 'object') {
      info.message = JSON.stringify(info.message, null, 2);
    }
    return `${info.timestamp} ${info.level}: ${info.message}`;
  })
);

// Define transports
const transports = [
  // Console transport
  new winston.transports.Console({
    level: process.env.LOG_LEVEL || 'info',
    format
  }),
  
  // File transport for errors
  new winston.transports.File({
    filename: path.join(process.cwd(), 'logs', 'error.log'),
    level: 'error',
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.json()
    ),
    maxsize: 5242880, // 5MB
    maxFiles: 5
  }),
  
  // File transport for all logs
  new winston.transports.File({
    filename: path.join(process.cwd(), 'logs', 'combined.log'),
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.json()
    ),
    maxsize: 5242880, // 5MB
    maxFiles: 5
  })
];

// Create logger instance
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  levels,
  format,
  transports,
  exitOnError: false
});

// Create logs directory if it doesn't exist
const fs = require('fs');
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Stream for HTTP requests (Morgan)
logger.stream = {
  write: (message) => {
    logger.http(message.trim());
  }
};

// Custom logging methods for different scenarios
logger.apiRequest = (req, res, responseTime) => {
  logger.http(`${req.method} ${req.originalUrl} ${res.statusCode} - ${responseTime}ms`);
};

logger.aiInteraction = (data) => {
  logger.info('AI Interaction', {
    conversationId: data.conversationId,
    userMessage: data.userMessage?.substring(0, 100),
    aiResponse: data.aiResponse?.substring(0, 100),
    confidence: data.confidence,
    escalated: data.escalated
  });
};

logger.escalation = (data) => {
  logger.warn('Conversation Escalated', {
    conversationId: data.conversationId,
    reason: data.reason,
    customerId: data.customerId,
    agentId: data.agentId
  });
};

logger.socketConnection = (socketId, event, data) => {
  logger.debug(`Socket ${event}`, {
    socketId,
    data: typeof data === 'object' ? JSON.stringify(data).substring(0, 200) : data
  });
};

module.exports = logger;