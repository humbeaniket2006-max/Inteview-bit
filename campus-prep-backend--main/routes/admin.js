const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const supabase = require('../supabase');

const router = express.Router();

router.use(rateLimit({
  windowMs: 60 * 1000,
  max: 12,
  message: { error: 'Too many admin requests.', code: 'ADMIN_RATE_LIMIT' }
}));

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function adminAuth(req, res, next) {
  const key = req.headers['x-admin-key'];
  if (!key || !safeEqual(key, process.env.ADMIN_KEY)) {
    console.warn('admin_auth_failed', { ip: req.ip, path: req.path });
    return res.status(401).json({ error: 'Unauthorized', code: 'ADMIN_UNAUTHORIZED' });
  }
  next();
}

router.get('/dashboard', adminAuth, async (req, res, next) => {
  try {
    const { data: sessions, error } = await supabase
      .from('sessions')
      .select('*')
      .order('started_at', { ascending: false });
    if (error) throw error;

    const completed = sessions.filter((s) => s.status === 'completed');
    const stats = {
      total: sessions.length,
      completed: completed.length,
      inProgress: sessions.filter((s) => s.status === 'in_progress').length,
      avgScore: completed.length ? Math.round(completed.reduce((a, s) => a + (s.overall_score || 0), 0) / completed.length) : 0,
      avgTech: completed.length ? Math.round(completed.reduce((a, s) => a + (s.tech_score || 0), 0) / completed.length) : 0,
      avgHR: completed.length ? Math.round(completed.reduce((a, s) => a + (s.hr_score || 0), 0) / completed.length) : 0,
      verdictBreakdown: {
        'Strong Hire': completed.filter((s) => s.verdict === 'Strong Hire').length,
        Hire: completed.filter((s) => s.verdict === 'Hire').length,
        Borderline: completed.filter((s) => s.verdict === 'Borderline').length,
        'Not Ready': completed.filter((s) => s.verdict === 'Not Ready').length
      }
    };
    res.json({ stats, sessions });
  } catch (err) {
    next(err);
  }
});

router.get('/student/:sessionId', adminAuth, async (req, res, next) => {
  try {
    const id = req.params.sessionId;
    const [{ data: session, error: sErr }, { data: answers, error: aErr }, { data: violations, error: vErr }] = await Promise.all([
      supabase.from('sessions').select('*').eq('id', id).single(),
      supabase.from('answers').select('*').eq('session_id', id).order('q_index'),
      supabase.from('violations').select('*').eq('session_id', id).order('occurred_at')
    ]);
    if (sErr) throw sErr;
    if (aErr) throw aErr;
    if (vErr) throw vErr;
    res.json({ session, answers, violations });
  } catch (err) {
    next(err);
  }
});

router.get('/export', adminAuth, async (req, res, next) => {
  try {
    const { data: sessions, error } = await supabase
      .from('sessions').select('*').eq('status', 'completed')
      .order('completed_at', { ascending: false });
    if (error) throw error;

    const headers = ['Name', 'College', 'Role', 'Difficulty', 'Overall', 'Technical', 'HR', 'Verdict', 'Violations', 'Date'];
    const rows = sessions.map((s) => [
      s.student_name, s.college, s.role, s.difficulty,
      s.overall_score, s.tech_score, s.hr_score,
      s.verdict, s.violations || 0,
      s.completed_at ? new Date(s.completed_at).toLocaleDateString('en-IN') : '-'
    ]);
    // Prefix formula-leading characters so spreadsheet apps (Excel, Sheets)
    // never interpret an attacker-controlled cell (e.g. student_name) as a
    // formula when an admin opens the exported CSV. See SECURITY_AUDIT.md CP-INJ-004.
    const escapeCsvCell = (value) => {
      let cell = String(value ?? '');
      if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`;
      return `"${cell.replace(/"/g, '""')}"`;
    };
    const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="campusprep-results.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
