# Railway Deployment Guide

This guide will help you deploy the TopTools backend API to Railway.

## Prerequisites

- A Railway account (sign up at [railway.app](https://railway.app))
- A GitHub account with your code repository
- AWS account (for S3 file storage)

## Step 1: Create a Railway Project

1. Go to [railway.app](https://railway.app) and sign in
2. Click "New Project"
3. Select "Deploy from GitHub repo"
4. Choose your repository and the `backend` folder

## Step 2: Add PostgreSQL Database

1. In your Railway project, click "New" → "Database" → "Add PostgreSQL"
2. Railway will automatically create a PostgreSQL database and provide the `DATABASE_URL` environment variable

## Step 3: Configure Environment Variables

Go to your service settings → Variables and add the following environment variables:

### Required Variables

```env
# Server Configuration (PORT is automatically set by Railway)
NODE_ENV=production

# Frontend URL - Your frontend domain
FRONTEND_URL=https://your-frontend-domain.com

# CORS Configuration - Your frontend domain
CORS_ORIGIN=https://your-frontend-domain.com

# Database Configuration
# DATABASE_URL is automatically provided by Railway PostgreSQL service

# Better Auth Configuration
BETTER_AUTH_SECRET=your-super-secret-key-generate-with-openssl-rand-base64-32
BETTER_AUTH_URL=https://your-api-domain.up.railway.app

# AWS S3 Configuration (for file storage)
AWS_S3_BUCKET_NAME=your-s3-bucket-name
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your-aws-access-key-id
AWS_SECRET_ACCESS_KEY=your-aws-secret-access-key
```

### Optional Variables (OAuth)

```env
# Google OAuth (optional)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# GitHub OAuth (optional)
GITHUB_CLIENT_ID=your-github-client-id
GITHUB_CLIENT_SECRET=your-github-client-secret
```

### Generating BETTER_AUTH_SECRET

Run this command to generate a secure secret:

```bash
openssl rand -base64 32
```

Or use an online generator like [generate-secret.vercel.app](https://generate-secret.vercel.app/32)

## Step 4: Configure OAuth Redirect URLs

If you're using OAuth providers, update their redirect URLs:

### Google OAuth
- Go to [Google Cloud Console](https://console.cloud.google.com)
- Navigate to APIs & Services → Credentials
- Edit your OAuth 2.0 Client ID
- Add authorized redirect URI: `https://your-api-domain.up.railway.app/api/auth/callback/google`

### GitHub OAuth
- Go to GitHub Settings → Developer settings → OAuth Apps
- Edit your OAuth app
- Add callback URL: `https://your-api-domain.up.railway.app/api/auth/callback/github`

## Step 5: Deploy

Railway will automatically:
1. Detect the Node.js project
2. Install dependencies (`npm ci`)
3. Build the application (`npm run build`)
4. Generate Prisma client (via `postinstall` script)
5. Run database migrations (`prisma migrate deploy`)
6. Start the application (`npm run start:prod`)

## Step 6: Get Your API URL

1. Once deployed, Railway will provide a default domain: `your-project.up.railway.app`
2. You can customize it in Settings → Domains
3. Update your environment variables:
   - `BETTER_AUTH_URL` → Your Railway API URL
   - `CORS_ORIGIN` → Your frontend URL
   - `FRONTEND_URL` → Your frontend URL

## Step 7: Verify Deployment

1. Health Check: Visit `https://your-api-domain.up.railway.app/api`
2. API Docs: Visit `https://your-api-domain.up.railway.app/docs`
3. Check logs in Railway dashboard for any errors

## Database Migrations

Migrations run automatically during deployment via the `prisma migrate deploy` command in `nixpacks.toml`.

To run migrations manually:

1. Connect to Railway CLI: `railway link`
2. Run: `railway run npx prisma migrate deploy`

## Environment Variables Reference

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `PORT` | Auto | Server port (set by Railway) | `3001` |
| `NODE_ENV` | Yes | Environment mode | `production` |
| `DATABASE_URL` | Auto | PostgreSQL connection (set by Railway) | `postgresql://...` |
| `FRONTEND_URL` | Yes | Frontend application URL | `https://toptools.dev` |
| `CORS_ORIGIN` | Yes | Allowed CORS origin | `https://toptools.dev` |
| `BETTER_AUTH_SECRET` | Yes | Auth encryption secret | `base64-encoded-32-char` |
| `BETTER_AUTH_URL` | Yes | Backend API URL | `https://api.toptools.dev` |
| `AWS_S3_BUCKET_NAME` | Yes | S3 bucket name | `toptools-files` |
| `AWS_REGION` | Yes | AWS region | `us-east-1` |
| `AWS_ACCESS_KEY_ID` | Yes | AWS access key | `AKIA...` |
| `AWS_SECRET_ACCESS_KEY` | Yes | AWS secret key | `...` |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID | `...` |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth secret | `...` |
| `GITHUB_CLIENT_ID` | No | GitHub OAuth client ID | `...` |
| `GITHUB_CLIENT_SECRET` | No | GitHub OAuth secret | `...` |

## Troubleshooting

### Build Fails
- Check Railway logs for specific errors
- Ensure all dependencies are in `package.json`
- Verify Node.js version compatibility

### Database Connection Issues
- Verify `DATABASE_URL` is set correctly
- Check if PostgreSQL service is running
- Ensure migrations have run successfully

### S3 Upload Fails
- Verify AWS credentials are correct
- Check S3 bucket permissions
- Ensure bucket exists and region matches

### CORS Errors
- Verify `CORS_ORIGIN` matches your frontend URL exactly
- Check `FRONTEND_URL` in Better Auth config
- Ensure credentials are enabled in frontend requests

### OAuth Callbacks Fail
- Verify redirect URLs match exactly (including protocol)
- Check OAuth app credentials
- Ensure `BETTER_AUTH_URL` is set correctly

## Monitoring

Railway provides:
- Real-time logs
- Metrics and usage stats
- Automatic restarts on crashes
- Health check endpoints

## Custom Domain

1. Go to Settings → Domains
2. Add your custom domain (e.g., `api.toptools.dev`)
3. Configure DNS records as instructed
4. Update environment variables with new domain
5. Wait for SSL certificate provisioning

## Updates

Railway automatically deploys on every push to your connected branch. To manually redeploy:

1. Go to Deployments tab
2. Click "Redeploy" on the latest deployment

## Support

- Railway Docs: [docs.railway.app](https://docs.railway.app)
- Railway Discord: [discord.gg/railway](https://discord.gg/railway)

