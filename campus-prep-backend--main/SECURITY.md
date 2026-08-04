# Security Notes

## Changed

- CORS now uses the `CORS_ORIGIN` allowlist instead of `origin: '*'`.
- Startup fails fast when required secrets/config are missing.
- AI and interview request bodies are validated with zod before provider/Supabase use.
- LLM JSON is parsed in isolated error handling and validated against versioned schemas.
- Admin auth is header-only, constant-time compared, rate-limited, and failed attempts are logged without secrets.
- Interview writes require a short-lived `sessionToken` issued by `/api/interview/start`; writes to missing/completed sessions are rejected.
- The duplicate dead route file under `routes/routes/interview.js` was removed.
- Face analysis is labeled as a text-only confidence proxy unless real vision data is implemented.

## Residual Risk

- Supabase still uses a service-role key in the backend. This is acceptable server-side, but compromise of the backend environment remains high impact.
- Admin auth is still a shared secret. A proper admin identity provider would be stronger, but would require product/auth decisions beyond this hardening pass.
- CSP is configured at the API layer for conservative defaults; static frontend hosting should set its own CSP headers too.
- Rate limiting is in-memory and therefore best-effort on Vercel serverless instances. Use an external store for global limits.

## Dependency Added

- `zod`: explicit request and model-output schemas, replacing ad hoc validation and blind `JSON.parse`.
- `serverless-http`: thin Vercel wrapper for the existing Express app without rewriting routes.
