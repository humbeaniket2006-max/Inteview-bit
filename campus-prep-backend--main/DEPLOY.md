# Deploying CampusPrep Backend

## Local

1. Copy `.env.example` to `.env`.
2. Set Supabase, admin, CORS, and active AI provider variables.
3. Run `npm install`.
4. Run `npm start`.

## AI Provider Switch

Set these env vars:

- `AI_PROVIDER`: `groq`, `openai`, `anthropic`, or `gemini`
- `AI_MODEL`: model string for that provider
- The matching API key only: `GROQ_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GEMINI_API_KEY`

Default behavior is unchanged: if `AI_PROVIDER` and `AI_MODEL` are unset, the app uses Groq with `llama-3.3-70b-versatile`.

Verify the active provider with:

```bash
npm run check:ai
```

## Vercel

This repo uses a single Express app shared by local and Vercel deployments:

- `app.js`: configured Express app without `.listen()`
- `server.js`: local `npm start` entrypoint
- `api/index.js`: Vercel serverless entrypoint using `serverless-http`
- `vercel.json`: routes `/api/*` and `/health` to the serverless function

Set all runtime variables in the Vercel dashboard. Vercel does not rely on your local `.env` file at runtime.

Required Vercel env vars:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_KEY`
- `ADMIN_KEY`
- `CORS_ORIGIN`
- `AI_PROVIDER` and `AI_MODEL` if not using defaults
- The one API key matching `AI_PROVIDER`

Deploy with:

```bash
vercel --prod
```

## Rate Limiting Tradeoff

The app still uses `express-rate-limit` with in-memory storage. On Vercel serverless this is best-effort per function instance, not a globally consistent limit across all instances. I kept this tradeoff intentionally to avoid adding Redis/Upstash operational setup in this pass. For production-grade global limits, wire `express-rate-limit` to an external store such as Upstash Redis.

## CORS And Admin Auth

CORS remains env-driven via `CORS_ORIGIN`, and admin auth remains header-only through `x-admin-key`. The `serverless-http` wrapper preserves request headers, so no admin-auth changes were needed for Vercel.
