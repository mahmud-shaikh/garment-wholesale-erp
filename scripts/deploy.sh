#!/bin/bash
# ============================================================
# Garment ERP - Production Deployment Script
# Run on your server after SSH login
# ============================================================

set -e

DEPLOY_DIR="/opt/garment-erp"
DOCKER_COMPOSE="docker compose"

echo "🚀 Deploying Garment ERP..."

# Pull latest code
echo "📥 Pulling latest code..."
git pull origin main

# Build Docker images
echo "🏗️  Building Docker images..."
$DOCKER_COMPOSE build --no-cache api web

# Run database migrations
echo "🔄 Running migrations..."
$DOCKER_COMPOSE run --rm migrate

# Restart services
echo "🔄 Restarting services..."
$DOCKER_COMPOSE up -d --remove-orphans

# Wait for health checks
echo "⏳ Waiting for services to be healthy..."
sleep 15

# Check health
API_HEALTH=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:4000/health)
if [ "$API_HEALTH" != "200" ]; then
  echo "❌ API health check failed (HTTP $API_HEALTH)"
  $DOCKER_COMPOSE logs api
  exit 1
fi

echo "✅ Deployment complete!"
echo "🌐 Application running at https://yourdomain.com"
