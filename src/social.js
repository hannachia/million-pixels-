// Spotlight (weighted-random photos) and anonymous likes.
//
// There are no user accounts: each browser gets a random visitor id in an
// HttpOnly cookie, and a visitor can like each photo once. Clearing cookies
// allows a repeat like, so the per-IP rate limit keeps that in check.
import crypto from 'node:crypto';
import express from 'express';
import { config } from './config.js';
import { db, now } from './db.js';
import { UserError } from './errors.js';
import { galleryUrl, mediaUrl } from './images.js';
import { clientKey, rateLimit } from './ratelimit.js';
import { randomLiveIdx, shopWeights } from './wall.js';
import { reachOf, tierOf } from '../public/js/tiers.js';

const COOKIE = 'mpp_vid';
const ID_RE = /^[a-f0-9]{32}$/;

export function readVoter(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === COOKIE && ID_RE.test(v || '')) return v;
  }
  return null;
}

export function ensureVoter(req, res) {
  let id = readVoter(req);
  if (!id) {
    id = crypto.randomBytes(16).toString('hex');
    res.cookie(COOKIE, id, {
      httpOnly: true, sameSite: 'lax', secure: config.isProduction, maxAge: 2 * 365 * 24 * 3600e3, path: '/',
    });
  }
  return id;
}

const countStmt = db.prepare('SELECT COUNT(*) FROM likes WHERE upload_id = ?').pluck();
const likedStmt = db.prepare('SELECT 1 FROM likes WHERE upload_id = ? AND voter = ?').pluck();
const addStmt = db.prepare('INSERT OR IGNORE INTO likes (upload_id, voter, ip, created_at) VALUES (?, ?, ?, ?)');
const delStmt = db.prepare('DELETE FROM likes WHERE upload_id = ? AND voter = ?');
const liveUpload = db.prepare("SELECT id FROM uploads WHERE id = ? AND status = 'live'").pluck();

/** { likes, liked } for one upload and one visitor id (or null). */
function likeInfo(uploadId, voter) {
  return { likes: countStmt.get(uploadId), liked: voter ? !!likedStmt.get(uploadId, voter) : false };
}

/** What publicUpload needs (from uploads u JOIN orders o). */
export const UPLOAD_COLUMNS = `u.id, u.x, u.y, u.w, u.h, u.shop, length(u.cells) / 4 AS cells, substr(u.cells, 1, 4) AS first,
  u.shop_name, u.shop_category, u.shop_url, u.shop_color, u.shop_desc, u.shop_hours, u.shop_contact, u.shop_offer, u.shop_menu, u.shop_links,
  u.gallery, u.rev, u.featured, u.note, o.paid_at`;
const uploadAt = db.prepare(`
  SELECT ${UPLOAD_COLUMNS}
  FROM pixels p JOIN uploads u ON u.id = p.upload_id JOIN orders o ON o.id = u.order_id
  WHERE p.idx = ? AND p.state = 'live'`);
const uploadById = db.prepare(`SELECT ${UPLOAD_COLUMNS} FROM uploads u JOIN orders o ON o.id = u.order_id WHERE u.id = ?`);
/** How often the spotlight shows one of the shops (which, by what its owner has paid). */
const SHOP_SPOTLIGHT = 0.35;
function shopPick(skip) {
  const list = shopWeights().filter((s) => s.id !== skip);
  let r = Math.random() * list.reduce((n, s) => n + s.weight, 0);
  for (const s of list) if ((r -= s.weight) < 0) return uploadById.get(s.id);
  return null;
}

/** Public view of a live upload, as the info card and spotlight show it. */
export function publicUpload(req, row) {
  return {
    id: row.id, x: row.x, y: row.y, w: row.w, h: row.h, note: row.note,
    shop: row.shop ?? null, pixels: row.cells ?? row.w * row.h, // (a shop's pixels, claimed whole)
    shopName: row.shop_name || null, shopCategory: row.shop_category || null, shopUrl: row.shop_url || null,
    shopColor: row.shop_color || null, shopDesc: row.shop_desc || null, shopHours: row.shop_hours || null, shopContact: row.shop_contact || null,
    shopOffer: row.shop_offer || null, shopMenu: row.shop_menu || null, shopLinks: row.shop_links ? JSON.parse(row.shop_links) : [],
    ...(row.shop != null ? { tier: tierOf(row.cells), reach: reachOf(row.cells, !!row.featured), featured: !!row.featured } : {}),
    gallery: Array.from({ length: row.gallery || 0 }, (_, k) => galleryUrl(row.id, k + 1, row.rev || 0)),
    at: row.first ? [row.first.readUInt32LE(0) % config.wallSize, Math.floor(row.first.readUInt32LE(0) / config.wallSize)] : [row.x, row.y], // (one of its own pixels: a shop's box can start outside it)
    imageUrl: mediaUrl(row.id, row.rev || 0), claimedAt: row.paid_at,
    ...likeInfo(row.id, readVoter(req)),
  };
}

export const socialRouter = express.Router();

// A random live photo; its chance is proportional to the pixels it covers, but for the
// shops, which have a share of their own. `not` skips the photo currently on screen
// (unless it is the only one).
socialRouter.get('/api/spotlight', rateLimit({ max: 5000, windowMs: 60 * 60e3 }), (req, res) => {
  res.set('Cache-Control', 'no-store');
  const skip = String(req.query.not || '');
  let row = Math.random() < SHOP_SPOTLIGHT ? shopPick(skip) : null;
  for (let i = 0; i < 4 && (!row || row.id === skip); i++) {
    const idx = randomLiveIdx();
    if (idx < 0) break;
    row = uploadAt.get(idx) || row;
  }
  if (!row) return res.json({ upload: null });
  res.json({ upload: publicUpload(req, row) });
});

socialRouter.post(
  '/api/uploads/:id/like',
  rateLimit({ max: 300, windowMs: 60 * 60e3, message: 'You are liking very fast. Please try again later.' }),
  (req, res) => {
    // JSON only: a cross-site form cannot send it, so likes cannot be forged from other sites.
    if (!req.is('application/json')) throw new UserError('Expected JSON.', 415);
    const id = liveUpload.get(req.params.id);
    if (!id) throw new UserError('Photo not found', 404);
    const voter = ensureVoter(req, res);
    if (req.body?.liked === false) delStmt.run(id, voter);
    else addStmt.run(id, voter, clientKey(req), now());
    res.json(likeInfo(id, voter));
  },
);
