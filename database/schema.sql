-- Brush On Block AI Customer Service Database Schema
-- PostgreSQL with pgvector extension for RAG functionality

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- CREATE EXTENSION IF NOT EXISTS "pgvector"; -- Temporarily disabled, needs specific pgvector image

-- Users table (customers and agents)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'customer', -- 'customer', 'agent', 'admin'
    phone VARCHAR(50),
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT true,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Conversations table
CREATE TABLE conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id UUID REFERENCES users(id),
    agent_id UUID REFERENCES users(id),
    status VARCHAR(50) NOT NULL DEFAULT 'active', -- 'active', 'waiting', 'closed', 'escalated'
    priority INTEGER DEFAULT 3, -- 1=urgent, 2=high, 3=normal, 4=low
    subject VARCHAR(500),
    channel VARCHAR(50) DEFAULT 'web_chat', -- 'web_chat', 'email', 'phone'
    metadata JSONB DEFAULT '{}',
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    closed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Messages table
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES users(id),
    sender_type VARCHAR(50) NOT NULL, -- 'customer', 'agent', 'ai', 'system'
    content TEXT NOT NULL,
    content_type VARCHAR(50) DEFAULT 'text', -- 'text', 'image', 'file', 'system'
    ai_confidence_score DECIMAL(3,2), -- For AI responses
    is_escalation_trigger BOOLEAN DEFAULT false,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Knowledge base entries for RAG system
CREATE TABLE knowledge_base (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(500) NOT NULL,
    content TEXT NOT NULL,
    content_type VARCHAR(50) DEFAULT 'faq', -- 'faq', 'product_info', 'policy', 'procedure'
    category VARCHAR(100),
    tags TEXT[],
    is_active BOOLEAN DEFAULT true,
    -- embedding VECTOR(1536), -- OpenAI ada-002 embeddings -- Temporarily disabled
    source_url TEXT,
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Agent availability and status
CREATE TABLE agent_status (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    agent_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'offline', -- 'online', 'busy', 'away', 'offline'
    max_concurrent_chats INTEGER DEFAULT 5,
    current_chat_count INTEGER DEFAULT 0,
    specialty TEXT[], -- ['skincare', 'shipping', 'returns', 'technical']
    last_activity TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(agent_id)
);

-- Escalation rules and triggers
CREATE TABLE escalation_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    trigger_type VARCHAR(100) NOT NULL, -- 'confidence_threshold', 'keyword', 'sentiment', 'exchange_count'
    trigger_config JSONB NOT NULL,
    action_config JSONB NOT NULL,
    is_active BOOLEAN DEFAULT true,
    priority INTEGER DEFAULT 100,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- File uploads and attachments
CREATE TABLE attachments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    filename VARCHAR(500) NOT NULL,
    original_filename VARCHAR(500) NOT NULL,
    file_size INTEGER NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    file_path TEXT NOT NULL,
    is_processed BOOLEAN DEFAULT false,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Customer feedback and ratings
CREATE TABLE feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES users(id),
    agent_id UUID REFERENCES users(id),
    rating INTEGER CHECK (rating >= 1 AND rating <= 5),
    feedback_text TEXT,
    feedback_type VARCHAR(50) DEFAULT 'conversation', -- 'conversation', 'ai_response', 'agent_performance'
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Analytics and conversation metrics
CREATE TABLE conversation_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    total_messages INTEGER DEFAULT 0,
    ai_messages INTEGER DEFAULT 0,
    human_messages INTEGER DEFAULT 0,
    avg_response_time_seconds INTEGER,
    first_response_time_seconds INTEGER,
    resolution_time_seconds INTEGER,
    escalation_count INTEGER DEFAULT 0,
    customer_satisfaction_score INTEGER,
    was_resolved BOOLEAN,
    resolution_type VARCHAR(100), -- 'ai_only', 'agent_assisted', 'escalated', 'abandoned'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_conversations_customer_id ON conversations(customer_id);
CREATE INDEX idx_conversations_agent_id ON conversations(agent_id);
CREATE INDEX idx_conversations_status ON conversations(status);
CREATE INDEX idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX idx_messages_created_at ON messages(created_at);
CREATE INDEX idx_knowledge_base_category ON knowledge_base(category);
-- CREATE INDEX idx_knowledge_base_embedding ON knowledge_base USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100); -- Temporarily disabled
CREATE INDEX idx_agent_status_agent_id ON agent_status(agent_id);
CREATE INDEX idx_escalation_rules_active ON escalation_rules(is_active);

-- Update timestamps trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply update triggers
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_conversations_updated_at BEFORE UPDATE ON conversations FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_agent_status_updated_at BEFORE UPDATE ON agent_status FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Sample escalation rules
INSERT INTO escalation_rules (name, description, trigger_type, trigger_config, action_config) VALUES
('Low Confidence Threshold', 'Escalate when AI confidence is below 70%', 'confidence_threshold', '{"threshold": 0.7}', '{"action": "escalate_to_agent", "priority": 2}'),
('Negative Sentiment', 'Escalate when negative emotional language detected', 'sentiment', '{"sentiment_threshold": -0.5, "keywords": ["angry", "frustrated", "terrible", "worst"]}', '{"action": "escalate_to_agent", "priority": 1}'),
('Multiple Exchanges', 'Escalate after 3 back-and-forth exchanges without resolution', 'exchange_count', '{"max_exchanges": 3}', '{"action": "escalate_to_agent", "priority": 2}'),
('Human Request', 'Immediate escalation when customer requests human agent', 'keyword', '{"keywords": ["speak to someone", "talk to agent", "human", "representative"]}', '{"action": "escalate_to_agent", "priority": 1}');

-- Sample knowledge base entries (Brush On Block specific)
INSERT INTO knowledge_base (title, content, category, tags) VALUES
('SPF 30 Powder Application', 'To apply our SPF 30 mineral powder sunscreen: 1) Start with clean, moisturized skin, 2) Use circular motions with our kabuki brush, 3) Apply in thin layers, building coverage gradually, 4) Pay attention to often-missed areas like ears, neck, and around the eyes. The key is multiple light layers rather than one heavy application.', 'product_usage', ARRAY['spf30', 'application', 'powder', 'brush']),
('Sensitive Skin Compatibility', 'Our mineral powder sunscreen is formulated with gentle, non-comedogenic ingredients. The zinc oxide provides natural protection without clogging pores. However, since everyone''s skin is unique, we always recommend patch testing first. Apply a small amount to your inner wrist and wait 24 hours to check for any reaction.', 'product_info', ARRAY['sensitive_skin', 'zinc_oxide', 'patch_test']),
('Ingredient Benefits - Zinc Oxide', 'Zinc oxide is our primary active ingredient, providing broad-spectrum UVA and UVB protection. It''s a mineral sunscreen ingredient that sits on top of the skin and physically blocks harmful rays. It''s gentle, non-irritating, and reef-safe, making it ideal for sensitive skin and environmentally conscious consumers.', 'ingredients', ARRAY['zinc_oxide', 'mineral', 'broad_spectrum', 'reef_safe']),
('Return Policy', 'We offer a 30-day satisfaction guarantee on all products. If you''re not completely happy with your purchase, you can return it within 30 days of delivery for a full refund. Products should be in original condition. Please contact our customer service team to initiate a return.', 'policy', ARRAY['returns', 'refund', '30_day', 'guarantee']);

-- Sample users (agents and test customer)
INSERT INTO users (email, name, role) VALUES
('agent1@brushonblock.com', 'Sarah Johnson', 'agent'),
('agent2@brushonblock.com', 'Mike Chen', 'agent'),
('admin@brushonblock.com', 'Admin User', 'admin'),
('test@customer.com', 'Test Customer', 'customer');

-- Sample agent status
INSERT INTO agent_status (agent_id, status, specialty) 
SELECT id, 'offline', ARRAY['skincare', 'product_info'] 
FROM users WHERE role = 'agent';