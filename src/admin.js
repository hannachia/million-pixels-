// Admin area: /admin (a login page with ADMIN_EMAIL + ADMIN_PASSWORD, then a session cookie).
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import { db } from './db.js';
import { UserError } from './errors.js';
import { getOrder, getUpload, removeUpload } from './orders.js';
import { refund, refundConflict } from './payments.js';
import { claimedCount } from './wall.js';

// ---------------------------------------------------------------- login (a normal login page + session cookie)

const COOKIE = 'mpp_admin';
const SESSION_MS = 12 * 3600e3;
const TOKEN_RE = /^[a-f0-9]{64}$/;
const sessions = new Map(); // sha256(token) -> expiry. In memory: a restart signs the admin out.
const failures = new Map(); // ip -> failed logins in the last 15 minutes
setInterval(() => {
  failures.clear();
  const t = Date.now();
  for (const [k, exp] of sessions) if (exp < t) sessions.delete(k);
}, 15 * 60e3).unref();

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function readToken(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === COOKIE && TOKEN_RE.test(v || '')) return v;
  }
  return null;
}

function isLoggedIn(req) {
  const token = readToken(req);
  if (!token) return false;
  const key = hashToken(token);
  const exp = sessions.get(key);
  if (!exp || exp < Date.now()) { sessions.delete(key); return false; }
  return true;
}

const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: config.isProduction, path: '/' };

function adminEnabled(req, res, next) {
  if (!config.adminPassword) {
    return res.status(503).type('text').send('The admin area is disabled. Set ADMIN_PASSWORD (and ADMIN_EMAIL) in your .env file and restart.');
  }
  res.set('Cache-Control', 'no-store');
  next();
}

function requireAdmin(req, res, next) {
  if (isLoggedIn(req)) return next();
  if (req.originalUrl.startsWith('/api/')) return res.status(401).json({ error: 'Please sign in again.' });
  res.redirect('/admin/login');
}

// The admin API only takes same-origin JSON requests (a cross-site form cannot send those), on top of the
// SameSite=Strict session cookie.
function sameOriginJson(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const site = req.headers['sec-fetch-site'];
  if (!req.is('application/json') || (site && site !== 'same-origin')) {
    return res.status(403).json({ error: 'Admin actions must come from the admin page.' });
  }
  next();
}

export const adminRouter = express.Router();
adminRouter.use(['/admin', '/api/admin'], adminEnabled);
adminRouter.use('/api/admin', sameOriginJson);

const adminDir = path.join(config.root, 'admin');

// Public: the login page, its two files and the login request itself.
adminRouter.get('/admin/login', (req, res) => {
  if (isLoggedIn(req)) return res.redirect('/admin');
  res.sendFile(path.join(adminDir, 'login.html'));
});
adminRouter.get('/admin/login.css', (req, res) => res.sendFile(path.join(adminDir, 'login.css')));
adminRouter.get('/admin/login.js', (req, res) => res.sendFile(path.join(adminDir, 'login.js')));

adminRouter.post('/api/admin/login', async (req, res) => {
  if ((failures.get(req.ip) || 0) >= 10) {
    return res.status(429).json({ error: 'Too many failed attempts. Try again in 15 minutes.' });
  }
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 200);
  const password = String(req.body?.password || '').slice(0, 500);
  // Both are always checked, so the answer never says which one was wrong.
  const emailOk = safeEqual(email, config.adminEmail || 'admin');
  const passOk = safeEqual(password, config.adminPassword);
  if (!(emailOk && passOk)) {
    failures.set(req.ip, (failures.get(req.ip) || 0) + 1);
    await wait(700);
    return res.status(401).json({ error: 'Wrong email or password.' });
  }
  failures.delete(req.ip);
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(hashToken(token), Date.now() + SESSION_MS);
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
  res.json({ ok: true });
});

// Everything below needs a signed-in admin.
adminRouter.use(['/admin', '/api/admin'], requireAdmin);

adminRouter.get('/api/admin/me', (req, res) => res.json({ email: config.adminEmail || 'admin' }));

adminRouter.post('/api/admin/logout', (req, res) => {
  const token = readToken(req);
  if (token) sessions.delete(hashToken(token));
  res.clearCookie(COOKIE, cookieOptions);
  res.json({ ok: true });
});

adminRouter.get('/admin', (req, res) => res.sendFile(path.join(adminDir, 'index.html')));
adminRouter.use('/admin', express.static(adminDir, { index: false }));

adminRouter.get('/api/admin/stats', (req, res) => {
  const revenue = db.prepare(`
    SELECT COALESCE(SUM(COALESCE(paid_cents, amount_cents)), 0) AS gross, COALESCE(SUM(refunded_cents), 0) AS refunded,
           COUNT(*) AS orders
    FROM orders WHERE status IN ('paid', 'live', 'refunded', 'conflict')`).get();
  const byStatus = db.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all();
  const openReports = db.prepare('SELECT COUNT(*) FROM uploads WHERE reports_open > 0 AND status = ?').pluck().get('live');
  const conflicts = db.prepare("SELECT COUNT(*) FROM orders WHERE status = 'conflict'").pluck().get();
  res.json({
    claimed: claimedCount(),
    grossCents: revenue.gross,
    refundedCents: revenue.refunded,
    paidOrders: revenue.orders,
    byStatus,
    openReports,
    conflicts,
    currency: config.currency,
    testMode: config.testMode,
  });
});

adminRouter.get('/api/admin/uploads', (req, res) => {
  const view = String(req.query.view || 'reported');
  const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
  const where = {
    reported: "u.status = 'live' AND u.reports_open > 0",
    recent: "u.status = 'live'",
    removed: "u.status = 'removed'",
  }[view];
  if (!where) throw new UserError('Unknown view');
  const order = view === 'reported' ? 'u.reports_open DESC, o.paid_at DESC' : view === 'removed' ? 'u.removed_at DESC' : 'o.paid_at DESC';
  const rows = db.prepare(`
    SELECT u.id, u.x, u.y, u.w, u.h, u.note, u.status, u.reports_open, u.removed_reason, u.removed_at,
           o.id AS order_id, o.email, o.paid_at, o.amount_cents, o.pixel_count, o.refunded_cents, o.layout
    FROM uploads u JOIN orders o ON o.id = u.order_id
    WHERE ${where} ORDER BY ${order} LIMIT 50 OFFSET ?`).all(offset);
  const reasons = db.prepare('SELECT reason, created_at FROM reports WHERE upload_id = ? AND resolved = 0 ORDER BY id DESC LIMIT 5');
  for (const r of rows) r.reports = r.reports_open ? reasons.all(r.id) : [];
  res.json({ uploads: rows, offset });
});

adminRouter.post('/api/admin/uploads/:id/remove', async (req, res) => {
  const reason = String(req.body?.reason || '').slice(0, 500);
  const doRefund = !!req.body?.refund;
  const removed = removeUpload(req.params.id, reason);
  if (!removed) throw new UserError('That photo is not live (already removed?)', 404);
  let refundId = null;
  let refundError = null;
  if (doRefund) {
    const order = getOrder(removed.order_id);
    const charged = order.paid_cents ?? order.amount_cents;
    const share = Math.round((charged / order.pixel_count) * removed.w * removed.h);
    try {
      refundId = await refund(order, share, `Removed by admin: ${reason}`, `remove-refund-${removed.id}`);
    } catch (err) {
      refundError = err.message;
    }
  }
  res.json({ ok: true, refundId, refundError });
});

adminRouter.post('/api/admin/uploads/:id/dismiss', (req, res) => {
  const u = getUpload(req.params.id);
  if (!u) throw new UserError('Not found', 404);
  db.prepare('UPDATE reports SET resolved = 1 WHERE upload_id = ?').run(u.id);
  db.prepare('UPDATE uploads SET reports_open = 0 WHERE id = ?').run(u.id);
  res.json({ ok: true });
});

// Retry the automatic refund of an order that was paid after its pixels were taken.
adminRouter.post('/api/admin/orders/:id/refund', async (req, res) => {
  const order = getOrder(req.params.id);
  if (!order || order.status !== 'conflict') throw new UserError('Only orders marked "conflict" can be refunded here.', 400);
  await refundConflict(order.id);
  res.json({ ok: true, status: getOrder(order.id).status });
});

adminRouter.get('/api/admin/orders', (req, res) => {
  const status = req.query.status ? String(req.query.status) : null;
  const rows = db.prepare(`
    SELECT id, status, layout, pixel_count, amount_cents, refunded_cents, email, created_at, paid_at, stripe_payment_intent
    FROM orders ${status ? 'WHERE status = ?' : ''} ORDER BY created_at DESC LIMIT 100`).all(...(status ? [status] : []));
  res.json({ orders: rows });
});
