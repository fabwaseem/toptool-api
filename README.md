# TopTools API

Backend API for TopTools - A collection of free online tools for images, PDFs, text, and developers.

## Features

- 🔒 **Security**: Helmet, CORS, Rate Limiting
- 🔐 **Authentication**: Better Auth with Prisma adapter
- 📚 **Documentation**: Swagger/OpenAPI at `/docs`
- ✅ **Validation**: class-validator with DTOs
- 🚀 **Performance**: Rate limiting (100 req/min)
- 📄 **PDF Tools**: Password protection and unlocking
- ⭐ **Favorites**: Bookmark tools for quick access
- 📊 **Analytics**: Tool usage tracking

## Getting Started

### Prerequisites

- Node.js 18+ (LTS recommended)
- PostgreSQL database
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Run database migrations
npx prisma db push

# Start development server
npm run start:dev
```

### Environment Variables

Create a `.env` file in the api directory:

```env
# Server Configuration
PORT=3001
NODE_ENV=development

# CORS Configuration
CORS_ORIGIN=http://localhost:3000

# Database Configuration - PostgreSQL
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/toptools?schema=public"

# Better Auth Configuration
BETTER_AUTH_SECRET="your-super-secret-key-change-in-production"
BETTER_AUTH_URL="http://localhost:3001"

# OAuth Providers (optional)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
```

## API Endpoints

### Health Check

- `GET /api` - API health status

### Authentication (Better Auth)

- `POST /api/auth/sign-up/email` - Register new user
- `POST /api/auth/sign-in/email` - Sign in with email/password
- `POST /api/auth/sign-out` - Sign out
- `GET /api/auth/get-session` - Get current session

### PDF Tools

- `POST /api/pdf/protect` - Add password protection to PDF
- `POST /api/pdf/unlock` - Remove password from protected PDF

### Tools & Stats

- `GET /api/tools` - Get all tools
- `GET /api/tools/stats` - Get global usage stats
- `GET /api/tools/popular` - Get popular tools
- `GET /api/tools/category/:category` - Get tools by category
- `GET /api/tools/:slug` - Get tool by slug
- `POST /api/tools/track` - Track tool usage

### Favorites (requires authentication)

- `GET /api/favorites` - Get user's favorites
- `POST /api/favorites/:slug` - Add to favorites
- `DELETE /api/favorites/:slug` - Remove from favorites
- `POST /api/favorites/:slug/toggle` - Toggle favorite status
- `GET /api/favorites/:slug/check` - Check if favorited

## API Documentation

When the server is running, access Swagger documentation at:
- **Development**: http://localhost:3001/docs
- **JSON Spec**: http://localhost:3001/docs-json

## Security Features

1. **Helmet**: HTTP security headers
2. **CORS**: Cross-origin resource sharing configuration
3. **Rate Limiting**: 
   - 10 requests/second
   - 100 requests/minute
   - 1000 requests/hour
4. **Input Validation**: Strict DTO validation
5. **Authentication**: Better Auth with session management
6. **File Validation**: Only PDF files allowed (max 50MB)

## Database Schema

### Better Auth Tables
- `user` - User accounts
- `session` - Active sessions
- `account` - OAuth accounts
- `verification` - Email verification tokens

### Custom Tables
- `tool` - Tool definitions
- `tool_stats` - Usage statistics per tool
- `tool_usage` - Individual usage records
- `favorite` - User favorites/bookmarks

## Development

```bash
# Development mode with hot-reload
npm run start:dev

# Production build
npm run build
npm run start:prod

# Linting
npm run lint

# Testing
npm run test

# Database
npx prisma studio  # Open Prisma Studio
npx prisma db push # Push schema changes
```

## Deployment

### Railway

This project is configured for deployment on Railway. See [RAILWAY.md](./RAILWAY.md) for detailed deployment instructions.

Quick steps:
1. Create a Railway project and connect your GitHub repo
2. Add a PostgreSQL database service
3. Configure environment variables (see `.env.example`)
4. Deploy!

Railway will automatically:
- Install dependencies
- Build the application
- Run database migrations
- Start the server

### Other Platforms

The application can be deployed to any platform that supports Node.js:

1. Set all required environment variables
2. Run `npm ci && npm run build`
3. Run `npx prisma generate && npx prisma migrate deploy`
4. Start with `npm run start:prod`

## Project Structure

```
src/
├── main.ts              # Application entry point
├── app.module.ts        # Root module
├── app.controller.ts    # Health check endpoint
├── app.service.ts       # Health check service
├── auth/
│   └── auth.ts          # Better Auth configuration
├── prisma/
│   ├── prisma.module.ts # Prisma module
│   └── prisma.service.ts # Prisma service
├── pdf/
│   ├── pdf.module.ts    # PDF module
│   ├── pdf.controller.ts # PDF endpoints
│   ├── pdf.service.ts   # PDF processing logic
│   └── dto/
├── tools/
│   ├── tools.module.ts  # Tools module
│   ├── tools.controller.ts # Tools endpoints
│   ├── tools.service.ts # Tools service
│   └── dto/
└── favorites/
    ├── favorites.module.ts  # Favorites module
    ├── favorites.controller.ts # Favorites endpoints
    └── favorites.service.ts # Favorites service
```

## License

MIT
