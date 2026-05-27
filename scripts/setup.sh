#!/bin/bash
# ============================================================
# Garment ERP - Development Setup Script
# Run: chmod +x scripts/setup.sh && ./scripts/setup.sh
# ============================================================

set -e

echo ""
echo "🧥 GARMENT WHOLESALE ERP — Setup Script"
echo "========================================"
echo ""

# Check Node version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt "20" ]; then
  echo "❌ Node.js 20+ required. Current: $(node -v)"
  exit 1
fi
echo "✅ Node.js $(node -v)"

# Check npm version
echo "✅ npm $(npm -v)"

# Install dependencies
echo ""
echo "📦 Installing dependencies..."
npm install

# Setup environment
if [ ! -f .env ]; then
  echo ""
  echo "📝 Creating .env from .env.example..."
  cp .env.example .env
  echo "⚠️  Please edit .env with your actual values!"
fi

# Setup database
echo ""
echo "🗄️  Setting up database..."

# Check PostgreSQL
if ! command -v psql &> /dev/null; then
  echo "⚠️  PostgreSQL not found. Please install PostgreSQL 14+ or use Docker."
else
  echo "✅ PostgreSQL found"
fi

# Generate Prisma client
echo ""
echo "⚙️  Generating Prisma client..."
npm run db:generate

# Run migrations
echo ""
echo "🔄 Running database migrations..."
npm run db:migrate

# Seed database
echo ""
echo "🌱 Seeding demo data..."
npm run db:seed

echo ""
echo "========================================"
echo "✅ Setup complete!"
echo ""
echo "Start development servers:"
echo "  npm run dev"
echo ""
echo "Services will be available at:"
echo "  🌐 Web:     http://localhost:3000"
echo "  🔌 API:     http://localhost:4000"
echo "  🗄️  DB:      localhost:5432"
echo ""
echo "Demo login:"
echo "  📧 Email:    admin@demo.com"
echo "  🔑 Password: Admin@123"
echo "========================================"
