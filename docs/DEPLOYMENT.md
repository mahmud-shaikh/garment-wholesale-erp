# 🚀 Garment ERP — Deployment Guide

## Quick Start (Local Development)

```bash
# 1. Clone / extract project
cd garment-wholesale-erp

# 2. Install dependencies
npm install

# 3. Setup environment
cp .env.example .env
# Edit .env with your values

# 4. Start PostgreSQL (Docker)
docker run -d \
  --name garment-erp-db \
  -e POSTGRES_DB=garment_erp \
  -e POSTGRES_USER=erp_user \
  -e POSTGRES_PASSWORD=YourPassword123 \
  -p 5432:5432 \
  postgres:16-alpine

# 5. Run migrations + seed
npm run db:generate
npm run db:migrate
npm run db:seed

# 6. Start development
npm run dev
```

✅ Web: http://localhost:3000  
✅ API: http://localhost:4000  
✅ API Docs: http://localhost:4000/health  

---

## Production Deployment (DigitalOcean / AWS)

### Server Requirements
- **Minimum:** 2 vCPU, 4GB RAM, 50GB SSD
- **Recommended:** 4 vCPU, 8GB RAM, 100GB SSD
- **OS:** Ubuntu 22.04 LTS

### Step 1: Server Setup

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com | bash
sudo usermod -aG docker $USER

# Install Docker Compose
sudo apt install docker-compose-plugin -y

# Install nginx (optional, if not using Docker nginx)
# sudo apt install nginx certbot python3-certbot-nginx -y
```

### Step 2: Deploy Application

```bash
# Clone repository
git clone https://github.com/yourorg/garment-erp /opt/garment-erp
cd /opt/garment-erp

# Setup environment
cp .env.example .env
nano .env  # Fill in production values

# Deploy
docker compose up -d

# Run migrations
docker compose --profile migrate up migrate

# Check status
docker compose ps
docker compose logs -f api
```

### Step 3: SSL Certificate (Let's Encrypt)

```bash
# Install certbot
sudo apt install certbot -y

# Get certificate
sudo certbot certonly --standalone \
  -d yourdomain.com \
  -d www.yourdomain.com \
  --email admin@yourdomain.com \
  --agree-tos

# Copy certificates to docker/ssl/
sudo cp /etc/letsencrypt/live/yourdomain.com/fullchain.pem docker/ssl/
sudo cp /etc/letsencrypt/live/yourdomain.com/privkey.pem docker/ssl/

# Update nginx.conf with your domain
# Restart nginx
docker compose restart nginx

# Auto-renewal cron
echo "0 0 1 * * certbot renew --quiet && docker compose restart nginx" | sudo crontab -
```

### Step 4: Domain Setup

```
DNS Records:
A    yourdomain.com      → YOUR_SERVER_IP
A    www.yourdomain.com  → YOUR_SERVER_IP
A    api.yourdomain.com  → YOUR_SERVER_IP (optional)
```

---

## DigitalOcean Recommended Stack

```
Droplet:    2 vCPU, 4GB RAM (~$24/month)
Database:   DigitalOcean Managed PostgreSQL (~$15/month)
Spaces:     DigitalOcean Spaces (S3-compatible, $5/month)
CDN:        Cloudflare (Free)
Total:      ~$44/month to start
```

### Using DigitalOcean Managed Database

```bash
# Get connection string from DigitalOcean dashboard
# Update .env:
DATABASE_URL=postgresql://user:pass@db-cluster.db.ondigitalocean.com:25060/garment_erp?sslmode=require

# Update docker-compose.yml to remove postgres service
# (use external managed DB)
```

---

## AWS Recommended Stack

```
EC2:          t3.medium (~$30/month)
RDS:          PostgreSQL on RDS db.t3.micro (~$15/month)
S3:           AP-South-1 region
ElastiCache:  Redis t3.micro (~$15/month)
CloudFront:   CDN (pay per use)
Total:        ~$60/month
```

---

## Environment Variables (Production)

Critical values to set for production:

```bash
# MUST change these:
JWT_SECRET=<generate: openssl rand -hex 32>
JWT_REFRESH_SECRET=<generate: openssl rand -hex 32>
DB_PASSWORD=<strong random password>

# Payment (get from Razorpay dashboard):
RAZORPAY_KEY_ID=rzp_live_xxxx
RAZORPAY_KEY_SECRET=xxxxx
RAZORPAY_WEBHOOK_SECRET=xxxxx

# WhatsApp (Meta Business):
WHATSAPP_ACCESS_TOKEN=xxxxx
WHATSAPP_PHONE_NUMBER_ID=xxxxx

# Storage:
AWS_ACCESS_KEY_ID=xxxxx
AWS_SECRET_ACCESS_KEY=xxxxx
AWS_S3_BUCKET=your-bucket-name

# URLs:
APP_URL=https://yourdomain.com
API_URL=https://yourdomain.com  (behind nginx)
CORS_ORIGINS=https://yourdomain.com
```

---

## Monitoring

```bash
# View logs
docker compose logs -f api
docker compose logs -f web

# Check disk space
df -h

# Check memory
free -m

# Database size
docker exec garment-erp-db psql -U erp_user -d garment_erp -c "\l+"

# API health
curl https://yourdomain.com/health
```

---

## Backup Strategy

```bash
# Database backup script (add to cron)
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
docker exec garment-erp-db pg_dump -U erp_user garment_erp \
  | gzip > /backups/garment_erp_${DATE}.sql.gz

# Keep last 30 days
find /backups -name "*.sql.gz" -mtime +30 -delete

# Upload to S3 (optional)
aws s3 cp /backups/garment_erp_${DATE}.sql.gz s3://your-backup-bucket/

# Schedule: cron entry
# 0 2 * * * /opt/garment-erp/scripts/backup.sh
```
