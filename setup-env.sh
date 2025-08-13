#!/bin/bash

echo "🔧 Setting up Brush On Block AI Customer Service environment..."

# Create backend .env file
cat > backend/.env << EOF
# Server Configuration
PORT=3001
NODE_ENV=development

# Database Configuration (Docker defaults - change if using local PostgreSQL)
DATABASE_URL=postgresql://bob_user:secure_password_123@localhost:5432/bob_ai_db
POSTGRES_USER=bob_user
POSTGRES_PASSWORD=secure_password_123
POSTGRES_DB=bob_ai_db

# JWT Configuration
JWT_SECRET=$(openssl rand -base64 32)
JWT_EXPIRES_IN=24h

# AI Provider Configuration - ADD YOUR KEYS HERE
OPENAI_API_KEY=sk-your-openai-api-key-here
ANTHROPIC_API_KEY=sk-ant-your-anthropic-key-here

# CORS Configuration
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000,https://yourdomain.com

# File Upload
MAX_FILE_SIZE=5242880
UPLOAD_DIR=uploads

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100

# Escalation Settings
CONFIDENCE_THRESHOLD=0.7
MAX_EXCHANGES_BEFORE_ESCALATION=3

# Logging
LOG_LEVEL=info
LOG_FILE=logs/app.log
EOF

echo "✅ Created backend/.env file"
echo ""
echo "⚠️  IMPORTANT: You still need to add your API keys:"
echo "   1. Get OpenAI API key from: https://platform.openai.com/api-keys"
echo "   2. Edit backend/.env and replace 'sk-your-openai-api-key-here'"
echo "   3. (Optional) Get Anthropic key from: https://console.anthropic.com/"
echo ""
echo "🐳 To start with Docker:"
echo "   cd infrastructure/docker"
echo "   docker-compose up -d"
echo ""
echo "🔧 To start manually:"
echo "   npm run install-all"
echo "   npm run dev"
echo ""
echo "🎉 Setup complete! Don't forget to add your OpenAI API key!"