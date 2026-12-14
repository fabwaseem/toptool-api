# TopTools API

NestJS backend for [TopTools](https://github.com/fabwaseem/toptools), a collection of free online tools for images, PDFs, text and developers.

Frontend: [toptools](https://github.com/fabwaseem/toptools)

## Features

- **Tool catalogue**: categories, tools, popularity and usage tracking, served from PostgreSQL and seeded from the frontend's tool list
- **Favourites**: signed-in users can bookmark tools
- **PDF**: compress (single and batch), info, password protect, unlock
- **Image**: compress (single and batch), info, convert
- **Audio**: convert (ffmpeg)
- **Network**: DNS lookup, WHOIS, redirect checker
- **Storage**: S3 presigned upload and download URLs
- **Auth**: Better Auth with Prisma adapter, email and password plus optional Google and GitHub OAuth
- Helmet, CORS allowlist, rate limiting (per second, minute and hour), DTO validation, Swagger docs at `/docs`

## Tech stack

NestJS 11, TypeScript, Prisma with PostgreSQL, Better Auth, sharp, pdf-lib, ffmpeg-static, AWS SDK v3.

## Quick start

Requires Node 20+ and PostgreSQL.

```bash
npm install
cp .env.example .env          # set DATABASE_URL and secrets
npx prisma migrate deploy     # create the schema
npm run db:seed               # load categories and tools
npm run start:dev             # http://localhost:3001 (docs at /docs)
```

## Environment variables

See [`.env.example`](.env.example).

| Variable | Purpose |
| --- | --- |
| `PORT`, `NODE_ENV` | server settings |
| `DATABASE_URL` | PostgreSQL connection string |
| `CORS_ORIGIN` | allowed frontend origin |
| `FRONTEND_URL` | where to redirect after OAuth |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | session secret and public API URL |
| `AWS_S3_BUCKET_NAME`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | S3 storage (optional) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | OAuth (optional) |

## Main endpoints

All routes are under the `/api` prefix; full list in Swagger.

| Area | Routes |
| --- | --- |
| Tools | `GET /tools`, `/tools/popular`, `/tools/stats`, `/tools/category/:category`, `/tools/:slug`, `POST /tools/track` |
| Favourites (auth) | `GET /favorites`, `POST /favorites/:slug`, `DELETE /favorites/:slug`, `POST /favorites/:slug/toggle`, `GET /favorites/:slug/check` |
| PDF | `POST /pdf/compress`, `/pdf/compress/batch`, `/pdf/info`, `/pdf/protect`, `/pdf/unlock` |
| Image | `POST /image/compress`, `/image/compress/batch`, `/image/info`, `/image/convert` |
| Audio | `POST /audio/convert` |
| Network | `POST /network/dns-lookup`, `/network/whois`, `/network/redirect-checker` |
| Auth | Better Auth under `/api/auth/*` |

## Scripts

`npm run build`, `npm run start:prod`, `npm test`, `npm run db:studio`, `npm run generate-seed` (rebuild the seed from the frontend's tool list).

## Deployment

`railway.json` and `nixpacks.toml` build the app, run `prisma migrate deploy` and start `node dist/main`. Any Node host with PostgreSQL works.

## License

[MIT](LICENSE)

Built by [Waseem Anjum](https://fabwaseem.com).
