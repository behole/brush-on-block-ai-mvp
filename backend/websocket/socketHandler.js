const logger = require('../api/utils/logger');
const { query } = require('../api/config/database');
const { v4: uuidv4 } = require('uuid');

// Socket event types
const EVENTS = {
  // Connection events
  CONNECTION: 'connection',
  DISCONNECT: 'disconnect',
  
  // Chat events
  JOIN_CONVERSATION: 'join_conversation',
  LEAVE_CONVERSATION: 'leave_conversation',
  SEND_MESSAGE: 'send_message',
  MESSAGE_RECEIVED: 'message_received',
  
  // Agent events
  AGENT_ONLINE: 'agent_online',
  AGENT_OFFLINE: 'agent_offline',
  AGENT_BUSY: 'agent_busy',
  AGENT_AVAILABLE: 'agent_available',
  
  // System events
  TYPING_START: 'typing_start',
  TYPING_STOP: 'typing_stop',
  ESCALATION: 'escalation',
  CONVERSATION_ASSIGNED: 'conversation_assigned',
  CONVERSATION_CLOSED: 'conversation_closed',
  
  // Error events
  ERROR: 'error',
  UNAUTHORIZED: 'unauthorized'
};

// Store active connections
const activeConnections = new Map();
const conversationRooms = new Map();
const agentConnections = new Map();

function socketHandler(io) {
  // Authentication middleware for sockets
  io.use(async (socket, next) => {
    try {
      const { userType, userId, conversationId, token } = socket.handshake.auth;
      
      // Basic validation
      if (!userType || !['customer', 'agent', 'admin'].includes(userType)) {
        return next(new Error('Invalid user type'));
      }

      // For customers, we allow anonymous connections with optional conversationId
      if (userType === 'customer') {
        socket.userType = 'customer';
        socket.userId = userId || `anonymous_${uuidv4()}`;
        socket.conversationId = conversationId;
        return next();
      }

      // For agents and admins, require proper authentication
      if (userType === 'agent' || userType === 'admin') {
        if (!userId || !token) {
          return next(new Error('Authentication required for agents'));
        }
        
        // Verify agent exists in database
        const userResult = await query('SELECT * FROM users WHERE id = $1 AND role = $2', [userId, userType]);
        if (userResult.rows.length === 0) {
          return next(new Error('Invalid user credentials'));
        }

        socket.userType = userType;
        socket.userId = userId;
        socket.userData = userResult.rows[0];
        return next();
      }

      next(new Error('Authentication failed'));
    } catch (error) {
      logger.error('Socket authentication error:', error);
      next(new Error('Authentication failed'));
    }
  });

  io.on(EVENTS.CONNECTION, (socket) => {
    logger.socketConnection(socket.id, 'connected', {
      userType: socket.userType,
      userId: socket.userId,
      conversationId: socket.conversationId
    });

    // Store connection
    activeConnections.set(socket.id, {
      socket,
      userType: socket.userType,
      userId: socket.userId,
      conversationId: socket.conversationId,
      connectedAt: new Date()
    });

    // Handle different user types
    if (socket.userType === 'agent' || socket.userType === 'admin') {
      handleAgentConnection(socket);
    } else {
      handleCustomerConnection(socket);
    }

    // Common event handlers
    setupCommonHandlers(socket, io);

    // Handle disconnection
    socket.on(EVENTS.DISCONNECT, (reason) => {
      handleDisconnection(socket, reason, io);
    });
  });

  return io;
}

function handleAgentConnection(socket) {
  // Store agent connection
  agentConnections.set(socket.userId, {
    socketId: socket.id,
    socket,
    status: 'online',
    connectedAt: new Date()
  });

  // Update agent status in database
  updateAgentStatus(socket.userId, 'online');

  // Join agent room for broadcasts
  socket.join('agents');

  // Emit agent online event to other agents
  socket.broadcast.to('agents').emit(EVENTS.AGENT_ONLINE, {
    agentId: socket.userId,
    agentName: socket.userData.name,
    timestamp: new Date()
  });

  // Send pending conversations to agent
  sendPendingConversations(socket);

  logger.info('Agent connected', {
    agentId: socket.userId,
    agentName: socket.userData.name
  });
}

function handleCustomerConnection(socket) {
  // If customer has a conversation ID, join that conversation room
  if (socket.conversationId) {
    socket.join(`conversation_${socket.conversationId}`);
    
    // Track conversation participants
    if (!conversationRooms.has(socket.conversationId)) {
      conversationRooms.set(socket.conversationId, new Set());
    }
    conversationRooms.get(socket.conversationId).add(socket.id);

    logger.info('Customer joined conversation', {
      customerId: socket.userId,
      conversationId: socket.conversationId
    });
  }
}

function setupCommonHandlers(socket, io) {
  // Join conversation room
  socket.on(EVENTS.JOIN_CONVERSATION, async (data) => {
    try {
      const { conversationId } = data;
      
      if (!conversationId) {
        socket.emit(EVENTS.ERROR, { message: 'Conversation ID required' });
        return;
      }

      // Verify conversation exists and user has access
      const conversationResult = await query(`
        SELECT c.*, u_customer.name as customer_name, u_agent.name as agent_name
        FROM conversations c
        LEFT JOIN users u_customer ON c.customer_id = u_customer.id
        LEFT JOIN users u_agent ON c.agent_id = u_agent.id
        WHERE c.id = $1
      `, [conversationId]);

      if (conversationResult.rows.length === 0) {
        socket.emit(EVENTS.ERROR, { message: 'Conversation not found' });
        return;
      }

      const conversation = conversationResult.rows[0];

      // Check access permissions
      const hasAccess = 
        socket.userType === 'agent' || 
        socket.userType === 'admin' ||
        (socket.userType === 'customer' && 
         (conversation.customer_id === socket.userId || !conversation.customer_id));

      if (!hasAccess) {
        socket.emit(EVENTS.UNAUTHORIZED, { message: 'Access denied to conversation' });
        return;
      }

      // Join conversation room
      socket.join(`conversation_${conversationId}`);
      socket.conversationId = conversationId;

      // Track conversation participants
      if (!conversationRooms.has(conversationId)) {
        conversationRooms.set(conversationId, new Set());
      }
      conversationRooms.get(conversationId).add(socket.id);

      // Notify others in the conversation
      socket.broadcast.to(`conversation_${conversationId}`).emit('user_joined', {
        userType: socket.userType,
        userId: socket.userId,
        userName: socket.userData?.name || 'Customer',
        timestamp: new Date()
      });

      logger.socketConnection(socket.id, 'joined_conversation', { conversationId });

    } catch (error) {
      logger.error('Error joining conversation:', error);
      socket.emit(EVENTS.ERROR, { message: 'Failed to join conversation' });
    }
  });

  // Leave conversation room
  socket.on(EVENTS.LEAVE_CONVERSATION, (data) => {
    const { conversationId } = data;
    
    if (conversationId) {
      socket.leave(`conversation_${conversationId}`);
      
      // Remove from conversation tracking
      if (conversationRooms.has(conversationId)) {
        conversationRooms.get(conversationId).delete(socket.id);
        if (conversationRooms.get(conversationId).size === 0) {
          conversationRooms.delete(conversationId);
        }
      }

      // Notify others
      socket.broadcast.to(`conversation_${conversationId}`).emit('user_left', {
        userType: socket.userType,
        userId: socket.userId,
        timestamp: new Date()
      });

      logger.socketConnection(socket.id, 'left_conversation', { conversationId });
    }
  });

  // Handle real-time message sending
  socket.on(EVENTS.SEND_MESSAGE, async (data) => {
    try {
      const { conversationId, content, messageType = 'text', metadata = {} } = data;

      if (!conversationId || !content) {
        socket.emit(EVENTS.ERROR, { message: 'Conversation ID and content required' });
        return;
      }

      // Save message to database
      const messageId = uuidv4();
      const senderType = socket.userType === 'agent' ? 'agent' : 'customer';
      
      await query(`
        INSERT INTO messages (id, conversation_id, sender_id, sender_type, content, content_type, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [messageId, conversationId, socket.userId, senderType, content, messageType, metadata]);

      // Update conversation timestamp
      await query('UPDATE conversations SET updated_at = NOW() WHERE id = $1', [conversationId]);

      // Prepare message object
      const messageObj = {
        id: messageId,
        conversationId,
        senderId: socket.userId,
        senderType,
        senderName: socket.userData?.name || 'Customer',
        content,
        contentType: messageType,
        metadata,
        timestamp: new Date()
      };

      // Emit to all participants in the conversation
      io.to(`conversation_${conversationId}`).emit(EVENTS.MESSAGE_RECEIVED, messageObj);

      // If it's a customer message, notify available agents
      if (senderType === 'customer') {
        socket.broadcast.to('agents').emit('new_customer_message', {
          conversationId,
          message: messageObj,
          requiresAttention: true
        });
      }

      logger.socketConnection(socket.id, 'message_sent', {
        conversationId,
        messageId,
        contentLength: content.length
      });

    } catch (error) {
      logger.error('Error sending message:', error);
      socket.emit(EVENTS.ERROR, { message: 'Failed to send message' });
    }
  });

  // Handle typing indicators
  socket.on(EVENTS.TYPING_START, (data) => {
    const { conversationId } = data;
    if (conversationId) {
      socket.broadcast.to(`conversation_${conversationId}`).emit(EVENTS.TYPING_START, {
        userId: socket.userId,
        userName: socket.userData?.name || 'Customer',
        userType: socket.userType
      });
    }
  });

  socket.on(EVENTS.TYPING_STOP, (data) => {
    const { conversationId } = data;
    if (conversationId) {
      socket.broadcast.to(`conversation_${conversationId}`).emit(EVENTS.TYPING_STOP, {
        userId: socket.userId,
        userType: socket.userType
      });
    }
  });

  // Agent-specific handlers
  if (socket.userType === 'agent' || socket.userType === 'admin') {
    setupAgentHandlers(socket, io);
  }
}

function setupAgentHandlers(socket, io) {
  // Update agent status
  socket.on('update_status', async (data) => {
    const { status } = data;
    const validStatuses = ['online', 'busy', 'away', 'offline'];
    
    if (!validStatuses.includes(status)) {
      socket.emit(EVENTS.ERROR, { message: 'Invalid status' });
      return;
    }

    try {
      await updateAgentStatus(socket.userId, status);
      
      // Update local tracking
      if (agentConnections.has(socket.userId)) {
        agentConnections.get(socket.userId).status = status;
      }

      // Notify other agents
      socket.broadcast.to('agents').emit('agent_status_updated', {
        agentId: socket.userId,
        agentName: socket.userData.name,
        status,
        timestamp: new Date()
      });

      logger.info('Agent status updated', {
        agentId: socket.userId,
        status
      });

    } catch (error) {
      logger.error('Error updating agent status:', error);
      socket.emit(EVENTS.ERROR, { message: 'Failed to update status' });
    }
  });

  // Assign conversation to agent
  socket.on('assign_conversation', async (data) => {
    try {
      const { conversationId, agentId = socket.userId } = data;

      await query(`
        UPDATE conversations 
        SET agent_id = $1, status = 'active', updated_at = NOW()
        WHERE id = $2 AND status IN ('waiting', 'escalated')
      `, [agentId, conversationId]);

      // Notify conversation participants
      io.to(`conversation_${conversationId}`).emit(EVENTS.CONVERSATION_ASSIGNED, {
        conversationId,
        agentId,
        agentName: socket.userData.name,
        timestamp: new Date()
      });

      // Notify other agents
      socket.broadcast.to('agents').emit('conversation_assigned', {
        conversationId,
        agentId,
        agentName: socket.userData.name
      });

      logger.info('Conversation assigned', {
        conversationId,
        agentId
      });

    } catch (error) {
      logger.error('Error assigning conversation:', error);
      socket.emit(EVENTS.ERROR, { message: 'Failed to assign conversation' });
    }
  });
}

function handleDisconnection(socket, reason, io) {
  logger.socketConnection(socket.id, 'disconnected', { reason });

  // Clean up active connections
  activeConnections.delete(socket.id);

  // Clean up conversation rooms
  if (socket.conversationId && conversationRooms.has(socket.conversationId)) {
    conversationRooms.get(socket.conversationId).delete(socket.id);
    if (conversationRooms.get(socket.conversationId).size === 0) {
      conversationRooms.delete(socket.conversationId);
    }
  }

  // Handle agent disconnection
  if (socket.userType === 'agent') {
    agentConnections.delete(socket.userId);
    updateAgentStatus(socket.userId, 'offline');
    
    // Notify other agents
    socket.broadcast.to('agents').emit(EVENTS.AGENT_OFFLINE, {
      agentId: socket.userId,
      agentName: socket.userData?.name,
      timestamp: new Date()
    });

    logger.info('Agent disconnected', {
      agentId: socket.userId,
      agentName: socket.userData?.name,
      reason
    });
  }
}

async function updateAgentStatus(agentId, status) {
  try {
    await query(`
      INSERT INTO agent_status (agent_id, status, last_activity)
      VALUES ($1, $2, NOW())
      ON CONFLICT (agent_id)
      DO UPDATE SET status = $2, last_activity = NOW(), updated_at = NOW()
    `, [agentId, status]);
  } catch (error) {
    logger.error('Error updating agent status in database:', error);
  }
}

async function sendPendingConversations(socket) {
  try {
    const pendingResult = await query(`
      SELECT c.*, u.name as customer_name, u.email as customer_email,
             (SELECT content FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message
      FROM conversations c
      LEFT JOIN users u ON c.customer_id = u.id
      WHERE c.status IN ('waiting', 'escalated')
      ORDER BY c.priority ASC, c.created_at ASC
      LIMIT 20
    `);

    socket.emit('pending_conversations', {
      conversations: pendingResult.rows,
      count: pendingResult.rows.length
    });
  } catch (error) {
    logger.error('Error fetching pending conversations:', error);
  }
}

// Utility functions for external use
function getActiveConnections() {
  return {
    total: activeConnections.size,
    agents: agentConnections.size,
    customers: activeConnections.size - agentConnections.size,
    conversations: conversationRooms.size
  };
}

function getAgentStatus() {
  const agents = [];
  for (const [agentId, connection] of agentConnections) {
    agents.push({
      agentId,
      status: connection.status,
      connectedAt: connection.connectedAt
    });
  }
  return agents;
}

function broadcastToAgents(event, data) {
  for (const [agentId, connection] of agentConnections) {
    connection.socket.emit(event, data);
  }
}

function broadcastToConversation(conversationId, event, data) {
  const io = require('../api/server').io;
  if (io) {
    io.to(`conversation_${conversationId}`).emit(event, data);
  }
}

module.exports = {
  socketHandler,
  EVENTS,
  getActiveConnections,
  getAgentStatus,
  broadcastToAgents,
  broadcastToConversation
};