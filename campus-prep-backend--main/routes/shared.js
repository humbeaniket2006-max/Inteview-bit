const crypto = require('crypto');
const { z } = require('zod');

const MAX = {
  name: 80,
  role: 120,
  college: 120,
  resumeText: 12000,
  answer: 6000,
  question: 1000,
  summary: 5000
};

const promptInjectionPattern = /\b(ignore|forget|override|disregard)\b.{0,40}\b(previous|above|system|developer|instruction|prompt|rules?)\b/gi;

const strictScoringRules = `
STRICT SCORING RULES - apply these exactly:
- Score 0-30: Blank, "I don't know", completely off-topic, or just 1-2 generic sentences with zero substance
- Score 31-44: Attempts the question but extremely vague, no examples, no structure whatsoever
- Score 45-59: Partial answer - addresses the question but misses key points or lacks any depth
- Score 60-69: Decent answer - on-topic and reasonable but lacks specific examples or detail
- Score 70-79: Good answer - clear, structured, addresses the question with at least one real example
- Score 80-89: Strong - specific examples with outcomes, good structure, demonstrates real knowledge
- Score 90-100: Exceptional - very specific, mentions numbers/results, excellent articulation and depth

MANDATORY RULES:
1. Do NOT give scores above 60 just because the candidate tried or seemed confident
2. Do NOT give scores above 70 unless the answer has specific examples or real technical detail
3. A vague 2-4 sentence answer with no specifics scores 30-45, NOT 60+
4. "I would do X and Y" with no real examples = maximum 45
5. Answer that doesn't directly address the question = maximum 40
6. Answers under 30 words = maximum 35
7. You are a real campus recruiter. Most candidates score 40-65. Only truly impressive answers score 70+.
`;

const roleRequirements = {
  'software engineer': ['data structures', 'algorithms', 'javascript', 'backend fundamentals', 'databases', 'debugging'],
  'frontend developer': ['html', 'css', 'javascript', 'accessibility', 'responsive ui', 'browser performance'],
  'backend developer': ['api design', 'databases', 'authentication', 'caching', 'node.js', 'system design basics'],
  'data analyst': ['sql', 'excel', 'python', 'statistics', 'dashboards', 'business interpretation'],
  'data scientist': ['python', 'statistics', 'machine learning', 'feature engineering', 'model evaluation', 'sql'],
  'product manager': ['user research', 'prioritization', 'metrics', 'communication', 'roadmapping', 'tradeoffs']
};

function cleanText(value = '', max = 1000) {
  return String(value)
    .replace(promptInjectionPattern, '[removed unsafe instruction]')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
    .slice(0, max)
    .trim();
}

function validate(schema, body) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const err = new Error('Invalid request body');
    err.status = 400;
    err.code = 'VALIDATION_ERROR';
    err.details = parsed.error.flatten();
    throw err;
  }
  return parsed.data;
}

function parseModelJson(text, schema, fallback) {
  let parsed;
  try {
    parsed = JSON.parse(text || '{}');
  } catch (cause) {
    const err = new Error('Model returned malformed JSON');
    err.status = 502;
    err.code = 'MODEL_JSON_ERROR';
    err.cause = cause;
    err.fallback = fallback;
    throw err;
  }
  const checked = schema.safeParse(parsed);
  if (!checked.success) {
    const err = new Error('Model JSON did not match schema');
    err.status = 502;
    err.code = 'MODEL_SCHEMA_ERROR';
    err.details = checked.error.flatten();
    err.fallback = fallback;
    throw err;
  }
  return checked.data;
}

async function aiJson(aiComplete, options, schema, fallback) {
  const run = async () => {
    const timeout = new Promise((_, reject) => {
      setTimeout(() => {
        const err = new Error('AI provider request timed out');
        err.code = 'AI_TIMEOUT';
        reject(err);
      }, 20000);
    });
    return Promise.race([
      aiComplete({ ...options, jsonMode: true }),
      timeout
    ]);
  };

  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const completion = await run();
      return parseModelJson(completion.text || '{}', schema, fallback);
    } catch (err) {
      lastError = err;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }
  throw lastError;
}

function getRoleRequirements(role = '') {
  const normalized = role.toLowerCase();
  const key = Object.keys(roleRequirements).find((item) => normalized.includes(item));
  return key ? roleRequirements[key] : roleRequirements['software engineer'];
}

function signSessionToken(sessionId) {
  const payload = `${sessionId}.${Date.now() + 1000 * 60 * 60 * 6}`;
  const sig = crypto.createHmac('sha256', process.env.ADMIN_KEY).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(sessionId, token) {
  if (!token) return false;
  const parts = String(token).split('.');
  if (parts.length !== 3) return false;
  const [tokenSessionId, expiresAt, sig] = parts;
  if (tokenSessionId !== sessionId || Number(expiresAt) < Date.now()) return false;
  const payload = `${tokenSessionId}.${expiresAt}`;
  const expected = crypto.createHmac('sha256', process.env.ADMIN_KEY).update(payload).digest('base64url');
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

const score = z.coerce.number().min(0).max(100);
const evaluationSchema = z.object({
  schemaVersion: z.literal('evaluation.v1'),
  score,
  communication: score,
  relevance: score,
  depth: score,
  subscores: z.object({ communication: score, relevance: score, depth: score }),
  strengths: z.array(z.string()).max(4).default([]),
  gaps: z.array(z.string()).max(4).default([]),
  feedback: z.string().max(500),
  reaction: z.string().max(80),
  followUp: z.string().max(300).default('')
});

const reportSchema = z.object({
  schemaVersion: z.literal('report.v1'),
  verdict: z.enum(['Strong Hire', 'Hire', 'Borderline', 'Not Ready']),
  quote: z.string().max(800),
  tech: z.string().max(800),
  hr: z.string().max(800),
  face: z.string().max(500),
  s1: z.string().max(500),
  s2: z.string().max(500),
  s3: z.string().max(500),
  actionSteps: z.array(z.object({
    step: z.string().max(500),
    resumeArea: z.string().max(120),
    weakAnswerId: z.string().max(120)
  })).min(1).max(3)
});

module.exports = {
  MAX,
  cleanText,
  evaluationSchema,
  getRoleRequirements,
  aiJson,
  reportSchema,
  score,
  signSessionToken,
  strictScoringRules,
  validate,
  verifySessionToken,
  z
};
