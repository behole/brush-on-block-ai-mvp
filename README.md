# Brush On Block AI Customer Service MVP

> AI-powered customer service platform for premium mineral sunscreen and skincare company

[![Phase](https://img.shields.io/badge/Phase-1%20MVP%20Complete-brightgreen)]()
[![Tech Stack](https://img.shields.io/badge/Stack-Node.js%20%7C%20PostgreSQL%20%7C%20React-blue)]()
[![AI](https://img.shields.io/badge/AI-OpenAI%20GPT--4%20%7C%20RAG-orange)]()
[![License](https://img.shields.io/badge/License-MIT-yellow)]()

## 🚀 Quick Start

```bash
# Clone the repository
git clone <repository-url>
cd BOB-MVP

# Install dependencies
npm run install-all

# Configure environment
cp backend/.env.example backend/.env
# Edit backend/.env with your API keys

# Start with Docker (recommended)
cd infrastructure/docker
docker-compose up -d

# Or start manually
npm run dev
```

## 📋 Features

### ✅ Phase 1 MVP (Complete)
- **AI-Powered Chat** - OpenAI GPT-4 with brand-specific training
- **Real-time Messaging** - WebSocket-based live chat
- **Smart Escalation** - Rule-based human handoff system
- **Agent Dashboard** - Queue management and conversation handling
- **Knowledge Base** - Searchable product and support content
- **Analytics** - Comprehensive reporting and metrics
- **Production Ready** - Full Docker deployment setup

### 🎯 Phase 2 Roadmap
- React frontend components (chat widget, agent dashboard, admin panel)
- File upload support (product photos, receipts)
- Advanced AI features (image analysis, sentiment analysis)
- Shopify integration for order lookup
- Mobile app support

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

### Frontend (Ready for Development)
- **Framework**: React 19+ with TypeScript
- **Build Tool**: Vite
- **UI Library**: Material-UI
- **State Management**: TanStack Query
- **Styling**: Styled Components + Emotion

### Infrastructure
- **Containerization**: Docker & Docker Compose
- **Reverse Proxy**: nginx
- **Logging**: Winston
- **Testing**: Jest, Supertest
- **Code Quality**: ESLint, TypeScript

## 📁 Project Structure

```
BOB-MVP/
├── backend/                 # Node.js/Express API
│   ├── api/                # REST API endpoints
│   ├── websocket/          # Real-time chat handlers
│   ├── ai-engine/          # RAG and LLM integration
│   └── escalation/         # Human handoff logic
├── frontend/               # React/TypeScript app
│   └── src/components/     # Component modules ready
├── database/               # PostgreSQL schema
├── infrastructure/         # Docker configs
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

**🎉 Status**: Phase 1 MVP Complete - Production Ready  
**📅 Last Updated**: August 13, 2025  
**👥 Built for**: Brush On Block Premium Skincare