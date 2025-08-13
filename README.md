# Brush On Block AI Customer Service MVP

> AI-powered customer service platform for premium mineral sunscreen and skincare company

[![Phase](https://img.shields.io/badge/Phase-MVP%20%2B%20UI%20Complete-brightgreen)]()
[![Tech Stack](https://img.shields.io/badge/Stack-Node.js%20%7C%20PostgreSQL%20%7C%20React-blue)]()
[![AI](https://img.shields.io/badge/AI-OpenAI%20GPT--4%20%7C%20RAG-orange)]()
[![Deployment](https://img.shields.io/badge/Docker-Ready-blue)]()
[![License](https://img.shields.io/badge/License-MIT-yellow)]()

## 🚀 Quick Start

```bash
# Clone the repository
git clone <repository-url>
cd BOB-MVP

# Set up environment variables with your API keys
cd infrastructure/docker
cp .env.example .env
# Edit .env with your OPENAI_API_KEY and ANTHROPIC_API_KEY

# Start with Docker (includes all services)
docker-compose up -d

# Access the application
# Frontend: http://localhost:3000
# Backend API: http://localhost:3001
# Health Check: http://localhost:3001/health
```

## 🎯 Live Demo URLs

- **👥 Customer Chat**: http://localhost:3000/
- **🔧 Agent Dashboard**: http://localhost:3000/agent  
- **⚙️ Admin Panel**: http://localhost:3000/admin

## 📋 Features

### ✅ Complete Implementation
- **🤖 AI-Powered Chat** - OpenAI GPT-4 with brand-specific training
- **💬 Real-time Messaging** - WebSocket-based live chat interface
- **🎯 Smart Escalation** - Rule-based human handoff system
- **👥 Customer Interface** - Beautiful chat widget with Brush On Block branding
- **🔧 Agent Dashboard** - Complete queue management and conversation handling
- **⚙️ Admin Panel** - Full system management with analytics and settings
- **📱 Responsive Design** - Mobile-first, works on all devices
- **🐳 Docker Deployment** - Production-ready containerized setup
- **🎨 Professional UI** - Modern, accessible interface design

### 🚀 Ready for Production
- ✅ Full end-to-end customer service workflow
- ✅ Multi-role authentication and routing
- ✅ Real-time WebSocket communication
- ✅ Comprehensive admin controls
- ✅ Scalable architecture with PostgreSQL & Redis
- ✅ Professional branding and user experience

### 🎯 Future Enhancements
- File upload support (product photos, receipts)
- Advanced AI features (image analysis, sentiment analysis)  
- Shopify integration for order lookup
- Mobile app development
- Advanced analytics and reporting

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │    Backend      │    │   Database      │
│                 │    │                 │    │                 │
│ • Chat Widget   │◄──►│ • Express API   │◄──►│ • PostgreSQL    │
│ • Agent Dash    │    │ • WebSocket     │    │ • pgvector      │
│ • Admin Panel   │    │ • AI Engine     │    │ • Redis Cache   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                              │
                              ▼
                    ┌─────────────────┐
                    │   External AI   │
                    │ • OpenAI GPT-4  │
                    │ • Embeddings    │
                    └─────────────────┘
```

## 📊 Performance Targets

| Metric | Target | Status |
|--------|--------|--------|
| AI Resolution Rate | >80% | ✅ Ready |
| Response Time | <2s | ✅ Optimized |
| Escalation Rate | <20% | ✅ Rule-based |
| Customer Satisfaction | >4.5/5 | ✅ Tracking |
| Uptime | 99.9% | ✅ Production Ready |
| Concurrent Users | 100+ | ✅ Scalable |

## 🛠️ Tech Stack

### Backend
- **Runtime**: Node.js 18+
- **Framework**: Express.js
- **Database**: PostgreSQL with pgvector
- **Real-time**: Socket.IO
- **AI**: OpenAI GPT-4, text-embedding-ada-002
- **Caching**: Redis

### Frontend (Complete)
- **Framework**: React 18+ with TypeScript
- **Build Tool**: Vite with HMR
- **Routing**: React Router DOM
- **State Management**: React Hooks + Socket.IO
- **Styling**: Custom CSS with responsive design
- **Components**: Chat Widget, Agent Dashboard, Admin Panel

### Infrastructure
- **Containerization**: Docker & Docker Compose
- **Reverse Proxy**: nginx
- **Logging**: Winston
- **Testing**: Jest, Supertest
- **Code Quality**: ESLint, TypeScript

## 📁 Project Structure

```
BOB-MVP/
├── backend/                 # Node.js/Express API (Complete)
│   ├── api/                # REST API endpoints
│   ├── websocket/          # Real-time chat handlers
│   ├── ai-engine/          # RAG and LLM integration
│   └── escalation/         # Human handoff logic
├── frontend/               # React/TypeScript app (Complete)
│   └── src/components/     
│       ├── chat-widget/    # Customer chat interface
│       ├── agent-dashboard/# Agent management UI
│       └── admin-panel/    # Admin controls & analytics
├── database/               # PostgreSQL schema & migrations
├── infrastructure/         # Docker configs (Production Ready)
│   └── docker/            # Docker Compose setup
├── CLAUDE.md              # Original specifications
└── MVP_PROGRESS_REPORT.md # Detailed progress report
```

## 🔧 Environment Setup

### Required Environment Variables

```env
# AI Configuration
OPENAI_API_KEY=sk-your-openai-key-here
ANTHROPIC_API_KEY=your-anthropic-key-here

# Database
DATABASE_URL=postgresql://username:password@localhost:5432/bob_ai_db

# Security
JWT_SECRET=your-jwt-secret-here
FRONTEND_URL=http://localhost:3000

# Optional
CONFIDENCE_THRESHOLD=0.7
MAX_EXCHANGES_BEFORE_ESCALATION=3
```

### Docker Environment

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

## 📖 API Documentation

### Chat Endpoints
```bash
# Send message and get AI response
POST /api/chat/message
{
  "content": "How do I apply SPF 30 powder?",
  "customerEmail": "customer@email.com",
  "customerName": "Jane Doe"
}

# Get conversation messages
GET /api/chat/conversations/{id}/messages

# Assign conversation to agent
POST /api/chat/conversations/{id}/assign
```

### Knowledge Base
```bash
# Search knowledge base
POST /api/knowledge/search
{
  "query": "sensitive skin zinc oxide",
  "limit": 5,
  "threshold": 0.7
}

# Get categories
GET /api/knowledge/categories
```

### Analytics
```bash
# Dashboard metrics
GET /api/analytics/dashboard?start_date=2025-08-01&end_date=2025-08-13

# AI confidence analysis
GET /api/analytics/ai/confidence

# Agent performance
GET /api/analytics/agents/performance
```

## 🔒 Security Features

- **Input Validation**: Joi schema validation
- **Rate Limiting**: Configurable per endpoint
- **CORS Protection**: Strict origin validation
- **SQL Injection Prevention**: Parameterized queries
- **XSS Protection**: Content sanitization
- **JWT Authentication**: Secure token-based auth
- **Data Encryption**: At rest and in transit

## 🎯 Brush On Block Specific Features

### Brand Voice & Training
- Professional yet approachable tone
- Health-focused and educational content
- Natural protection and skin health emphasis
- No medical claims or treatment advice

### Product Knowledge
- SPF 30 Mineral Powder Sunscreen application
- SPF 50 Liquid Sunscreen guidance
- Kabuki brush usage techniques
- Zinc oxide benefits and reef-safe messaging

### Safety Guardrails
- Automatic escalation for medical concerns
- Patch testing recommendations
- Sensitive skin guidance
- Product limitation transparency

## 📈 Monitoring & Analytics

### Key Metrics Tracked
- Conversation volume and resolution rates
- AI confidence scores and accuracy
- Escalation triggers and reasons
- Agent performance and availability
- Customer satisfaction ratings
- Response time distributions

### Dashboard Features
- Real-time conversation monitoring
- AI performance analytics
- Escalation reason analysis
- Agent workload balancing
- Customer satisfaction trends

## 🚀 Deployment

### Production Deployment
```bash
# Build for production
npm run build

# Start production servers
NODE_ENV=production npm start

# Or use Docker
docker-compose -f docker-compose.prod.yml up -d
```

### Health Checks
```bash
# Backend health
curl http://localhost:3001/health

# Database connection
curl http://localhost:3001/api/analytics/dashboard
```

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 📞 Support

For technical support or questions:
- **Documentation**: See `MVP_PROGRESS_REPORT.md` for detailed usage
- **Issues**: Open GitHub issue for bugs or feature requests
- **Architecture**: Review `CLAUDE.md` for original specifications

---

**🎉 Status**: MVP + Complete UI Implementation - Production Ready  
**📅 Last Updated**: August 13, 2025  
**👥 Built for**: Brush On Block Premium Skincare  
**🚀 Deployment**: Docker containerized with full frontend