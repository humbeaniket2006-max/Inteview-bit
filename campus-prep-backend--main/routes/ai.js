const express = require('express');
const { aiComplete } = require('../lib/ai');
const {
  MAX,
  cleanText,
  evaluationSchema,
  getRoleRequirements,
  aiJson,
  reportSchema,
  score,
  strictScoringRules,
  validate,
  z
} = require('./shared');

const router = express.Router();

const chatSchema = z.object({
  messages: z.array(z.object({
    role: z.enum(['system', 'user', 'assistant']),
    content: z.string().min(1).max(3000).transform((v) => cleanText(v, 3000))
  })).min(1).max(12),
  responseFormat: z.enum(['json', 'text']).optional()
});

const resumeSectionSchema = z.object({
  skills: z.array(z.string().max(80)).max(40).default([]),
  projects: z.array(z.string().max(400)).max(12).default([]),
  experience: z.array(z.string().max(400)).max(12).default([]),
  education: z.array(z.string().max(250)).max(8).default([])
}).partial().default({});

const fitAnalysisSchema = z.object({
  schemaVersion: z.literal('resumeRoleFit.v1'),
  relevantSkills: z.array(z.string()).max(10),
  relevantProjects: z.array(z.string()).max(8),
  gaps: z.array(z.string()).max(10),
  impliedSeniority: z.string().max(120),
  roleRequirements: z.array(z.string()).max(12)
});

const questionsSchema = z.object({
  tech: z.array(z.string().min(5).max(400)).min(1).max(10),
  hr: z.array(z.string().min(5).max(400)).min(1).max(10),
  fitAnalysis: fitAnalysisSchema
});

const generateQuestionsSchema = z.object({
  name: z.string().min(1).max(MAX.name).transform((v) => cleanText(v, MAX.name)),
  role: z.string().min(1).max(MAX.role).transform((v) => cleanText(v, MAX.role)),
  college: z.string().max(MAX.college).optional().default('').transform((v) => cleanText(v, MAX.college)),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  qPer: z.coerce.number().int().min(1).max(10).default(5),
  resumeText: z.string().max(MAX.resumeText).optional().default('').transform((v) => cleanText(v, MAX.resumeText)),
  resumeSections: resumeSectionSchema.optional()
});

const evaluateAnswerSchema = z.object({
  role: z.string().min(1).max(MAX.role).transform((v) => cleanText(v, MAX.role)),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  round: z.enum(['tech', 'hr']),
  question: z.string().min(1).max(MAX.question).transform((v) => cleanText(v, MAX.question)),
  answer: z.string().max(MAX.answer).default('').transform((v) => cleanText(v, MAX.answer))
});

const generateReportSchema = z.object({
  name: z.string().min(1).max(MAX.name).transform((v) => cleanText(v, MAX.name)),
  role: z.string().min(1).max(MAX.role).transform((v) => cleanText(v, MAX.role)),
  college: z.string().max(MAX.college).optional().default('').transform((v) => cleanText(v, MAX.college)),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  techAvg: score, hrAvg: score, faceAvg: score, overall: score,
  commAvg: score.optional(), relAvg: score.optional(), depthAvg: score.optional(),
  faceInfo: z.string().max(1000).optional().default('').transform((v) => cleanText(v, 1000)),
  techCount: z.coerce.number().int().min(0).max(50).default(0),
  hrCount: z.coerce.number().int().min(0).max(50).default(0),
  worstAnswers: z.string().max(MAX.summary).optional().default('').transform((v) => cleanText(v, MAX.summary)),
  bestAnswers: z.string().max(MAX.summary).optional().default('').transform((v) => cleanText(v, MAX.summary)),
  resumeSnippet: z.string().max(MAX.resumeText).optional().default('').transform((v) => cleanText(v, MAX.resumeText)),
  fitAnalysis: fitAnalysisSchema.optional()
});

const confidenceProxySchema = z.object({
  eyeContact: score,
  confidence: score,
  expression: score,
  overall: score,
  note: z.string().max(120),
  signalType: z.literal('confidence_proxy'),
  disclaimer: z.string().max(200)
});

router.post('/chat', async (req, res, next) => {
  try {
    const { messages, responseFormat } = validate(chatSchema, req.body);
    const completion = await aiComplete({
      messages,
      temperature: 0.7,
      maxTokens: 1024,
      jsonMode: responseFormat === 'json'
    });
    res.json({ text: completion.text || '' });
  } catch (err) {
    next(err);
  }
});

router.post('/generate-questions', async (req, res, next) => {
  try {
    const body = validate(generateQuestionsSchema, req.body);
    const roleRequirements = getRoleRequirements(body.role);
    const diffDesc = {
      easy: 'Ask warm, beginner-friendly questions. Be encouraging.',
      medium: 'Ask moderately challenging, professional questions.',
      hard: 'Ask tough, probing questions. Be direct. Always add a follow-up.'
    }[body.difficulty];

    const prompt = `You are a campus recruiter.
Candidate: ${body.name}, applying for: "${body.role}", college: ${body.college || 'India'}.
Difficulty: ${body.difficulty}. ${diffDesc}
Grounded role requirements: ${roleRequirements.join(', ')}
Resume sections JSON: ${JSON.stringify(body.resumeSections || {})}
Resume raw text fallback: ${body.resumeText}

First produce a reusable resume-role fit analysis. Then generate exactly ${body.qPer} TECHNICAL questions and ${body.qPer} HR questions.
TECHNICAL: reference specific resume projects/skills and role gaps from fitAnalysis.
HR: include tell me about yourself, strengths, situational. Last HR question must be: "Do you have any questions for us?"
Return ONLY valid JSON:
{"tech":["q1"],"hr":["q1"],"fitAnalysis":{"schemaVersion":"resumeRoleFit.v1","relevantSkills":[],"relevantProjects":[],"gaps":[],"impliedSeniority":"","roleRequirements":[]}}`;

    const questions = await aiJson(aiComplete, {
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.8,
      maxTokens: 1800
    }, questionsSchema, { tech: [], hr: [], fitAnalysis: null });

    res.json({ questions, fitAnalysis: questions.fitAnalysis });
  } catch (err) {
    next(err);
  }
});

router.post('/evaluate-answer', async (req, res, next) => {
  try {
    const body = validate(evaluateAnswerSchema, req.body);
    const prompt = `You are a strict senior campus recruiter evaluating a candidate for "${body.role}".
${strictScoringRules}

Difficulty level: ${body.difficulty}
Round: ${body.round === 'tech' ? 'Technical' : 'HR'}
Question asked: ${body.question}
Candidate answer: ${body.answer}

Return ONLY valid JSON matching this exact schema:
{"schemaVersion":"evaluation.v1","score":0,"communication":0,"relevance":0,"depth":0,"subscores":{"communication":0,"relevance":0,"depth":0},"strengths":[],"gaps":[],"feedback":"","reaction":"","followUp":""}`;

    const evaluation = await aiJson(aiComplete, {
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      maxTokens: 700
    }, evaluationSchema, null);

    res.json({ evaluation });
  } catch (err) {
    next(err);
  }
});

router.post('/generate-report', async (req, res, next) => {
  try {
    const body = validate(generateReportSchema, req.body);
    const fitAnalysis = body.fitAnalysis || {
      schemaVersion: 'resumeRoleFit.v1',
      relevantSkills: [],
      relevantProjects: [],
      gaps: getRoleRequirements(body.role),
      impliedSeniority: 'campus candidate',
      roleRequirements: getRoleRequirements(body.role)
    };

    const prompt = `You are a senior campus recruiter writing a final performance report.
Use this shared scoring rubric when interpreting the scores:
${strictScoringRules}

CANDIDATE: ${body.name}
ROLE APPLIED: ${body.role}
COLLEGE: ${body.college || 'Not specified'}
DIFFICULTY: ${body.difficulty}
SCORES: Technical ${body.techAvg}/100 (${body.techCount}), HR ${body.hrAvg}/100 (${body.hrCount}), Communication ${body.commAvg || '-'}, Relevance ${body.relAvg || '-'}, Depth ${body.depthAvg || '-'}, Confidence proxy ${body.faceAvg}/100, Overall ${body.overall}/100
Confidence proxy note: ${body.faceInfo || 'No camera-derived signal. Treat as text-only confidence proxy.'}
Resume-role fit analysis JSON: ${JSON.stringify(fitAnalysis)}
Resume background: ${body.resumeSnippet || 'Not provided.'}
Weakest answers: ${body.worstAnswers || 'No weak answers recorded.'}
Strongest answers: ${body.bestAnswers || 'No strong answers recorded.'}

VERDICT RULES:
- "Strong Hire": Overall 80+, Technical 75+, HR 70+
- "Hire": Overall 65+, Technical 60+
- "Borderline": Overall 45-64 OR Technical below 50
- "Not Ready": Overall below 45 OR Technical below 35
- If technical below 40, verdict CANNOT be Hire or Strong Hire

Each action step must be specific, immediately actionable this week, and linked to a resumeArea and weakAnswerId.
Return ONLY valid JSON:
{"schemaVersion":"report.v1","verdict":"Borderline","quote":"","tech":"","hr":"","face":"","s1":"","s2":"","s3":"","actionSteps":[{"step":"","resumeArea":"","weakAnswerId":""}]}`;

    const report = await aiJson(aiComplete, {
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.4,
      maxTokens: 1200
    }, reportSchema, null);

    res.json({ report });
  } catch (err) {
    next(err);
  }
});

router.post('/analyze-face', async (req, res, next) => {
  try {
    const body = validate(z.object({
      question: z.string().max(MAX.question).default('').transform((v) => cleanText(v, MAX.question)),
      answer: z.string().max(MAX.answer).default('').transform((v) => cleanText(v, MAX.answer)),
      hasCamera: z.boolean().default(false)
    }), req.body);
    if (!body.hasCamera) return res.json(null);

    const prompt = `This is NOT real vision analysis. Estimate a text-only confidence proxy from answer clarity.
Question: ${body.question}
Answer: ${body.answer}
Return ONLY valid JSON:
{"eyeContact":0,"confidence":0,"expression":0,"overall":0,"note":"","signalType":"confidence_proxy","disclaimer":"Text-only proxy; no camera frames were analyzed."}`;

    const result = await aiJson(aiComplete, {
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.4,
      maxTokens: 180
    }, confidenceProxySchema, null);

    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
