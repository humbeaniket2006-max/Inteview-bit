require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { DEFAULT_MODELS, DEFAULT_PROVIDER, requiredAiKeyName } = require('./lib/ai/config');

const aiProvider = (process.env.AI_PROVIDER || DEFAULT_PROVIDER).toLowerCase();
const REQUIRED_ENV = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_KEY',
  'ADMIN_KEY',
  'CORS_ORIGIN',
  requiredAiKeyName(aiProvider)
].filter(Boolean);

const unsupportedProvider = !DEFAULT_MODELS[aiProvider];
const missingEnv = REQUIRED_ENV.filter((name) => !process.env[name]);
const configError = unsupportedProvider
  ? `Unsupported AI_PROVIDER "${aiProvider}". Use groq, openai, anthropic, or gemini.`
  : missingEnv.length
    ? `Missing required environment variables: ${missingEnv.join(', ')}`
    : null;

if (configError) {
  // Never process.exit() inside a serverless runtime — it can hang the
  // invocation instead of failing cleanly. Log it, and let every request
  // below fail fast with a real HTTP response.
  console.error('config_error', configError);
}

const app = express();

// Fail fast instead of crashing the process if config is bad.
app.use((req, res, next) => {
  if (!configError) return next();
  if (req.path === '/health') {
    return res.status(503).json({ status: 'misconfigured', error: configError });
  }
  return res.status(503).json({ error: 'Server misconfigured.', code: 'CONFIG_ERROR' });
});

const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'", "https://cdnjs.cloudflare.com"],
      connectSrc: ["'self'", ...allowedOrigins],
      imgSrc: ["'self'", 'data:', 'blob:'],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      workerSrc: ["'self'", 'blob:', "https://cdnjs.cloudflare.com"]
    }
  }
}));
// Scoped to /api only — /health is a liveness check and shouldn't be
// subject to browser-origin rules meant for the actual API surface.
app.use('/api', cors({
  origin(origin, cb) {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error('CORS origin not allowed'));
  }
}));
app.use(express.json({ limit: '10mb' }));
app.set('trust proxy', 1);

app.use('/api/', rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { error: 'Too many requests.' }
}));

app.use('/api/ai', require('./routes/ai'));
app.use('/api/interview', require('./routes/interview'));
app.use('/api/admin', require('./routes/admin'));

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use((err, req, res, next) => {
  const code = err.code || 'INTERNAL_ERROR';
  const status = err.status || 500;
  console.error('request_error', {
    code,
    status,
    path: req.path,
    method: req.method,
    message: err.message
  });
  res.status(status).json({
    error: process.env.NODE_ENV === 'production' ? 'Something went wrong.' : err.message,
    code
  });
});

module.exports = app;
