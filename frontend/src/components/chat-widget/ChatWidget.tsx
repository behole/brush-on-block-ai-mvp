import React, { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import './ChatWidget.css';

interface Message {
  id: string;
  content: string;
  sender: 'customer' | 'agent' | 'ai';
  timestamp: Date;
  senderName?: string;
}

const ChatWidget: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [conversationStarted, setConversationStarted] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const connectToChat = () => {
    if (!customerName.trim()) return;

    // Connect to WebSocket
    socketRef.current = io(import.meta.env.VITE_WS_URL || 'ws://localhost:3001', {
      auth: {
        userType: 'customer',
        userId: `customer_${Date.now()}`,
        userName: customerName
      }
    });

    socketRef.current.on('connect', () => {
      console.log('✅ Connected to Brush On Block support server');
      setIsConnected(true);
      setConversationStarted(true);
      
      // Add welcome message
      const welcomeMessage: Message = {
        id: 'welcome',
        content: `Hi ${customerName}! Welcome to Brush On Block customer support. I'm connected to our AI system and ready to help with your mineral sunscreen questions!`,
        sender: 'ai',
        timestamp: new Date(),
        senderName: 'Brush On Block AI Assistant'
      };
      setMessages([welcomeMessage]);
    });

    socketRef.current.on('message_received', (message: any) => {
      const newMsg: Message = {
        id: message.id,
        content: message.content,
        sender: message.senderType === 'ai' ? 'ai' : 'agent',
        timestamp: new Date(message.timestamp),
        senderName: message.senderName
      };
      setMessages(prev => [...prev, newMsg]);
    });

    socketRef.current.on('typing_start', () => {
      setIsTyping(true);
    });

    socketRef.current.on('typing_stop', () => {
      setIsTyping(false);
    });

    socketRef.current.on('disconnect', () => {
      console.log('❌ Disconnected from support server');
      setIsConnected(false);
    });

    socketRef.current.on('connect_error', (error) => {
      console.error('❌ Connection error:', error);
      setIsConnected(false);
    });
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !socketRef.current) return;

    const message: Message = {
      id: `msg_${Date.now()}`,
      content: newMessage,
      sender: 'customer',
      timestamp: new Date(),
      senderName: customerName
    };

    setMessages(prev => [...prev, message]);
    
    // Send via WebSocket
    console.log('📤 Sending message to server:', newMessage);
    socketRef.current.emit('send_message', {
      content: newMessage,
      messageType: 'text'
    });

    setNewMessage('');

    // Demo response (in production, this would come from the AI backend)
    setTimeout(() => {
      const responses = [
        "Thank you for your question about Brush On Block! I'm here to help with product information, application tips, or order inquiries. Let me get that information for you.",
        "Great question! Our mineral powder sunscreen uses zinc oxide for broad-spectrum protection. Would you like specific details about application or ingredients?",
        "I can help with that! For shipping and order questions, I can check our latest policies. For product advice, I'm trained on all our mineral sunscreen formulations.",
        "Perfect! I specialize in Brush On Block products. Whether it's about our SPF 30 powder, sensitive skin compatibility, or application techniques, I'm here to help!"
      ];
      
      const randomResponse = responses[Math.floor(Math.random() * responses.length)];
      
      const aiResponse: Message = {
        id: `ai_${Date.now()}`,
        content: randomResponse + " (Demo Response - Full AI integration coming soon!)",
        sender: 'ai',
        timestamp: new Date(),
        senderName: 'Brush On Block AI Assistant'
      };
      setMessages(prev => [...prev, aiResponse]);
    }, 1500);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!conversationStarted) {
    return (
      <div className="chat-widget-container">
        <div className="chat-header">
          <div className="brand-logo">
            <div className="logo-placeholder">BOB</div>
            <div className="brand-info">
              <h2>Brush On Block</h2>
              <p>Mineral Sunscreen & Skincare Support</p>
            </div>
          </div>
        </div>
        
        <div className="chat-welcome">
          <h3>Welcome to Brush On Block Customer Support</h3>
          <p>Get instant help with our mineral powder sunscreen, skincare products, and more!</p>
          
          <div className="start-chat-form">
            <input
              type="text"
              placeholder="Enter your name to start chatting..."
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && connectToChat()}
              className="name-input"
            />
            <button 
              onClick={connectToChat}
              className="start-chat-btn"
              disabled={!customerName.trim()}
            >
              Start Chat
            </button>
          </div>
          
          <div className="quick-topics">
            <h4>Common Topics:</h4>
            <div className="topic-tags">
              <span className="topic-tag">Product Application</span>
              <span className="topic-tag">Ingredient Questions</span>
              <span className="topic-tag">Shipping & Returns</span>
              <span className="topic-tag">Skin Sensitivity</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="chat-widget-container">
      <div className="chat-header">
        <div className="brand-logo">
          <div className="logo-placeholder">BOB</div>
          <div className="brand-info">
            <h3>Brush On Block Support</h3>
            <p className={`status ${isConnected ? 'online' : 'offline'}`}>
              {isConnected ? 'Connected' : 'Connecting...'}
            </p>
          </div>
        </div>
        <div className="chat-actions">
          <button className="minimize-btn">−</button>
        </div>
      </div>

      <div className="chat-messages">
        {messages.map((message) => (
          <div key={message.id} className={`message ${message.sender}`}>
            <div className="message-content">
              <div className="message-header">
                <span className="sender-name">
                  {message.sender === 'customer' ? 'You' : message.senderName}
                </span>
                <span className="timestamp">
                  {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <div className="message-text">{message.content}</div>
            </div>
          </div>
        ))}
        
        {isTyping && (
          <div className="message ai">
            <div className="message-content">
              <div className="typing-indicator">
                <span></span><span></span><span></span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input">
        <div className="input-container">
          <textarea
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type your message about sunscreen, skincare, or orders..."
            className="message-input"
            rows={1}
          />
          <button 
            onClick={sendMessage}
            className="send-btn"
            disabled={!newMessage.trim()}
          >
            Send
          </button>
        </div>
        <div className="chat-footer">
          <span>Powered by Brush On Block AI • Available 24/7</span>
        </div>
      </div>
    </div>
  );
};

export default ChatWidget;