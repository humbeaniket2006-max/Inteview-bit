const express = require('express');
const { randomUUID } = require('crypto');
const supabase = require('../supabase');
const { MAX, cleanText, score, signSessionToken, validate, verifySessionToken, z } = require('./shared');

const router = express.Router();

const startSchema = z.object({
  name: z.string().min(1).max(MAX.name).transform((v) => cleanText(v, MAX.name)),
  college: z.string().max(MAX.college).optional().default('').transform((v) => cleanText(v, MAX.college)),
  role: z.string().min(1).max(MAX.role).transform((v) => cleanText(v, MAX.role)),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  qPer: z.coerce.number().int().min(1).max(10).default(5)
});

const sessionSchema = z.object({
  sessionId: z.string().uuid(),
  sessionToken: z.string().min(20)
});

const answerSchema = sessionSchema.extend({
  round: z.enum(['tech', 'hr']),
  qIdx: z.coerce.number().int().min(0).max(99),
  question: z.string().min(1).max(MAX.question).transform((v) => cleanText(v, MAX.question)),
  answer: z.string().max(MAX.answer).default('').transform((v) => cleanText(v, MAX.answer)),
  score, communication: score, relevance: score, depth: score,
  feedback: z.string().max(500).default('').transform((v) => cleanText(v, 500))
});

const reportSchema = sessionSchema.extend({
  overallScore: score, techScore: score, hrScore: score, faceScore: score,
  verdict: z.enum(['Strong Hire', 'Hire', 'Borderline', 'Not Ready']),
  quote: z.string().max(800).transform((v) => cleanText(v, 800)),
  tech: z.string().max(800).transform((v) => cleanText(v, 800)),
  hr: z.string().max(800).transform((v) => cleanText(v, 800)),
  face: z.string().max(500).transform((v) => cleanText(v, 500)),
  s1: z.string().max(500).transform((v) => cleanText(v, 500)),
  s2: z.string().max(500).transform((v) => cleanText(v, 500)),
  s3: z.string().max(500).transform((v) => cleanText(v, 500)),
  commAvg: score.optional(), relAvg: score.optional(), depthAvg: score.optional(),
  violations: z.coerce.number().int().min(0).max(999).default(0),
  totalDuration: z.coerce.number().int().min(0).max(24 * 60 * 60).default(0)
});

const violationSchema = sessionSchema.extend({
  reason: z.string().min(1).max(250).transform((v) => cleanText(v, 250)),
  timestamp: z.string().datetime().optional()
});

async function requireOpenSession(sessionId, sessionToken) {
  if (!verifySessionToken(sessionId, sessionToken)) {
    const err = new Error('Invalid session token');
    err.status = 401;
    err.code = 'SESSION_AUTH_FAILED';
    throw err;
  }
  const { data, error } = await supabase.from('sessions').select('id,status').eq('id', sessionId).single();
  if (error || !data) {
    const err = new Error('Session not found');
    err.status = 404;
    err.code = 'SESSION_NOT_FOUND';
    throw err;
  }
  if (data.status === 'completed') {
    const err = new Error('Session already completed');
    err.status = 409;
    err.code = 'SESSION_COMPLETED';
    throw err;
  }
  return data;
}

router.post('/start', async (req, res, next) => {
  try {
    const body = validate(startSchema, req.body);
    const sessionId = randomUUID();
    const { error } = await supabase.from('sessions').insert({
      id: sessionId,
      student_name: body.name,
      college: body.college,
      role: body.role,
      difficulty: body.difficulty,
      q_per_round: body.qPer,
      status: 'in_progress',
      started_at: new Date().toISOString()
    });
    if (error) throw error;
    res.json({ sessionId, sessionToken: signSessionToken(sessionId) });
  } catch (err) {
    next(err);
  }
});

router.post('/save-answer', async (req, res, next) => {
  try {
    const body = validate(answerSchema, req.body);
    await requireOpenSession(body.sessionId, body.sessionToken);
    const { error } = await supabase.from('answers').insert({
      session_id: body.sessionId,
      round: body.round,
      q_index: body.qIdx,
      question: body.question,
      answer: body.answer,
      score: body.score,
      communication: body.communication,
      relevance: body.relevance,
      depth: body.depth,
      feedback: body.feedback,
      answered_at: new Date().toISOString()
    });
    if (error) throw error;
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/save-report', async (req, res, next) => {
  try {
    const body = validate(reportSchema, req.body);
    await requireOpenSession(body.sessionId, body.sessionToken);
    const { error } = await supabase.from('sessions').update({
      status: 'completed',
      overall_score: body.overallScore,
      tech_score: body.techScore,
      hr_score: body.hrScore,
      face_score: body.faceScore,
      comm_avg: body.commAvg,
      relevance_avg: body.relAvg,
      depth_avg: body.depthAvg,
      verdict: body.verdict,
      report_quote: body.quote,
      report_tech: body.tech,
      report_hr: body.hr,
      report_face: body.face,
      action_step_1: body.s1,
      action_step_2: body.s2,
      action_step_3: body.s3,
      violations: body.violations,
      total_duration_secs: body.totalDuration,
      completed_at: new Date().toISOString()
    }).eq('id', body.sessionId).neq('status', 'completed');
    if (error) throw error;
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/save-violation', async (req, res, next) => {
  try {
    const body = validate(violationSchema, req.body);
    await requireOpenSession(body.sessionId, body.sessionToken);
    const { error } = await supabase.from('violations').insert({
      session_id: body.sessionId,
      reason: body.reason,
      occurred_at: body.timestamp || new Date().toISOString()
    });
    if (error) throw error;
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
