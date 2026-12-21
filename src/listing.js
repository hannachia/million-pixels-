// A shop's listing: what its buyer gets beyond the pixels.
//
//   * details: name, kind, website, colour, description, opening hours, contact, a gallery
//     (2, 4 or 12 photos by its tier: public/js/tiers.js); a shop or grand shop also an
//     offer, a menu or price list and more links
//   * an edit link: the order returns a private key (only its hash is stored); with it the
//     owner can change the details and photos at any time, and feature the shop
//   * visitor stats: views and website clicks a day, one of each per visitor per day (a
//     stall's last 7 days; a shop's or grand shop's 90, and where its visitors came from)
//   * its own page /s/<shop> (index.html with the shop's title, text and photo for link
//     previews), and a QR code of that link
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import { config } from './config.js';
import { db } from './db.js';
import { UserError } from './errors.js';
import { GALLERY_MAX, galleryFile, mediaUrl, processUpload, saveGalleryPhoto } from './images.js';
import { cellsOf, createFeatureOrder, releaseOrder, scheduleBuild } from './orders.js';
import { createCheckout } from './payments.js';
import { clientKey, rateLimit } from './ratelimit.js';
import { SHOP_CATEGORIES } from './shops.js';
import { UPLOAD_COLUMNS, ensureVoter, publicUpload } from './social.js';
import { bumpState, paintPixels } from './wall.js';
import { SOURCES, TIERS, tierOf } from '../public/js/tiers.js';

const N = config.wallSize;

/** Text as typed: no control or direction characters, trimmed, at most max characters. */
export function cleanText(s, max) {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '')
    .trim()
    .slice(0, max);
}
const oneLine = (s, max) => cleanText(s, max).replace(/\s+/g, ' ');

/** A website for a shop: http(s) only, as given (with https:// added if it had no scheme), or ''. */
export function cleanUrl(s) {
  let v = String(s ?? '').trim();
  if (!v) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = `https://${v}`;
  let u;
  try { u = new URL(v); } catch { throw new UserError('That website address does not look right.'); }
  if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.') || u.username || u.password) throw new UserError('The website must be an http(s) address, like https://example.com.');
  if (u.href.length > 300) throw new UserError('That website address is too long.');
  return u.href;
}

/**
 * A shop's details from a form: its name and kind are required, the rest may be empty. A
 * shop or grand shop (`tier`) also has an offer, a menu (a line an item) and up to 3 more
 * links; a stall's are left empty.
 */
export function shopDetails(body, tier) {
  const shopName = oneLine(body.shopName, 40);
  if (!shopName) throw new UserError('Give your shop a name.');
  if (!Object.hasOwn(SHOP_CATEGORIES, body.shopCategory)) throw new UserError('Pick what kind of shop it is.');
  const color = String(body.shopColor ?? '').trim().toLowerCase();
  if (color && !/^#[0-9a-f]{6}$/.test(color)) throw new UserError('Pick the shop colour from the colour picker.');
  const extras = TIERS[tier].extras;
  const links = extras ? cleanText(body.shopLinks, 1000).split(/\s+/).filter(Boolean) : [];
  if (links.length > 3) throw new UserError('Add at most 3 more links.');
  const menu = extras ? cleanText(body.shopMenu, 1500).split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).filter(Boolean) : [];
  if (menu.length > 40) throw new UserError('A menu or price list has room for 40 lines.');
  return {
    shopName, shopCategory: body.shopCategory, shopUrl: cleanUrl(body.shopUrl), shopColor: color || null,
    shopDesc: cleanText(body.shopDesc, 300), shopHours: oneLine(body.shopHours, 80), shopContact: oneLine(body.shopContact, 120),
    shopOffer: extras ? oneLine(body.shopOffer, 140) : '', shopMenu: menu.join('\n'), shopLinks: links.length ? JSON.stringify(links.map(cleanUrl)) : null,
  };
}

/** A gallery of n photos is within what a shop of `tier` may show. */
export function checkGallery(n, tier) {
  if (n > TIERS[tier].gallery) throw new UserError(`A ${TIERS[tier].t.toLowerCase()}'s gallery has room for ${TIERS[tier].gallery} photos.`);
}

const hashKey = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');
/** A new owner's key (given to the buyer once) and its hash (kept). */
export function newEditKey() {
  const key = crypto.randomBytes(18).toString('base64url');
  return { key, hash: hashKey(key) };
}

/** A shop's gallery photos, saved as gallery-1… (into new files first, so a bad one changes nothing). */
export async function saveGallery(uploadId, files) {
  for (let n = 1; n <= files.length; n++) await saveGalleryPhoto(files[n - 1], `${galleryFile(uploadId, n)}.new.webp`);
  for (let n = 1; n <= GALLERY_MAX; n++) {
    if (n <= files.length) await fs.rename(`${galleryFile(uploadId, n)}.new.webp`, galleryFile(uploadId, n));
    else await fs.rm(galleryFile(uploadId, n), { force: true });
  }
}

// ---------------------------------------------------------------- visitor stats

const today = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const q = {
  shop: db.prepare(`SELECT ${UPLOAD_COLUMNS}, u.cells AS mask, u.order_id, u.owner_hash, u.status FROM uploads u JOIN orders o ON o.id = u.order_id WHERE u.id = ?`),
  liveShop: db.prepare(`SELECT ${UPLOAD_COLUMNS} FROM uploads u JOIN orders o ON o.id = u.order_id WHERE u.shop = ? AND u.status = 'live'`),
  isShop: db.prepare("SELECT id FROM uploads WHERE id = ? AND status = 'live' AND shop IS NOT NULL").pluck(),
  seen: db.prepare('INSERT OR IGNORE INTO shop_seen (upload_id, voter, day, kind) VALUES (?, ?, ?, ?)'),
  count: {
    view: db.prepare('INSERT INTO shop_stats (upload_id, day, views) VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET views = views + 1'),
    click: db.prepare('INSERT INTO shop_stats (upload_id, day, clicks) VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET clicks = clicks + 1'),
  },
  forget: db.prepare('DELETE FROM shop_seen WHERE day < ?'),
  source: db.prepare('INSERT INTO shop_sources (upload_id, day, source, views) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET views = views + 1'),
  days: db.prepare('SELECT day, views, clicks FROM shop_stats WHERE upload_id = ? AND day >= ? ORDER BY day'),
  sources: db.prepare('SELECT source, SUM(views) AS views FROM shop_sources WHERE upload_id = ? AND day >= ? GROUP BY source ORDER BY views DESC'),
  total: db.prepare('SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(clicks), 0) AS clicks FROM shop_stats WHERE upload_id = ?'),
};

/**
 * Its last `n` days (oldest first, each { day, views, clicks }), the totals since it opened,
 * and (for a shop or grand shop: `sources`) where those days' visitors came from [{ source, views }].
 */
export function shopStats(uploadId, n = 7, sources = false) {
  const days = Array.from({ length: n }, (_, k) => today(Date.now() - (n - 1 - k) * 864e5));
  const got = new Map(q.days.all(uploadId, days[0]).map((r) => [r.day, r]));
  return {
    days: days.map((day) => got.get(day) || { day, views: 0, clicks: 0 }), ...q.total.get(uploadId),
    ...(sources ? { sources: q.sources.all(uploadId, days[0]) } : {}),
  };
}

/** The live shop on map shop id, as publicUpload shows it, or null. */
export const liveShop = (shop) => (Number.isInteger(shop) ? q.liveShop.get(shop) : null) ?? null;
export const shopLink = (shop) => `${config.baseUrl}/s/${shop}`;

// ---------------------------------------------------------------- routes

export const listingRouter = express.Router();

// A view of a shop's card (kind 'view', from `source`: tiers.js SOURCES) or a click on its
// website ('click'): counted once a visitor a day (a view's source, the first of the day).
listingRouter.post(
  '/api/uploads/:id/hit',
  rateLimit({ max: 3000, windowMs: 60 * 60e3 }),
  (req, res) => {
    if (!req.is('application/json')) throw new UserError('Expected JSON.', 415);
    const id = q.isShop.get(req.params.id);
    if (!id) throw new UserError('Shop not found', 404);
    const kind = req.body?.kind === 'click' ? 'click' : 'view';
    const source = Object.hasOwn(SOURCES, req.body?.source) ? req.body.source : 'other';
    const day = today();
    if (q.seen.run(id, ensureVoter(req, res), day, kind).changes) {
      q.count[kind].run(id, day);
      if (kind === 'view') q.source.run(id, day, source);
    }
    res.json({ ok: true });
  },
);
setInterval(() => q.forget.run(today(Date.now() - 2 * 864e5)), 6 * 60 * 60e3).unref();

/** The shop whose owner key came with the request (header X-Edit-Key), or a 403/404. */
function ownedShop(req) {
  const u = q.shop.get(req.params.id);
  if (!u || u.shop == null || u.status !== 'live' || !u.owner_hash) throw new UserError('Shop not found, or not open yet.', 404);
  const a = Buffer.from(hashKey(req.get('x-edit-key') || ''), 'hex'), b = Buffer.from(u.owner_hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new UserError('This edit link is not valid for this shop.', 403);
  return u;
}

const editView = (req, id) => {
  const u = q.shop.get(id), tier = TIERS[tierOf(u.cells)];
  return {
    upload: publicUpload(req, u), stats: shopStats(id, tier.days, tier.extras), link: shopLink(u.shop), qr: `/api/shops/${u.shop}/qr.svg`,
    featuredPriceCents: config.shopFeaturedPriceCents, currency: config.currency,
  };
};

const editLimit = rateLimit({ max: 120, windowMs: 60 * 60e3, message: 'Too many changes. Please try again later.' });

listingRouter.get('/api/shops/:id/edit', editLimit, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(editView(req, ownedShop(req).id));
});

const upload = multer({
  dest: config.tmpDir,
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 + GALLERY_MAX, fields: 20, fieldSize: 16 * 1024 },
});

// Change a shop's details, and (if sent) its photo or its gallery (which `clearGallery` empties).
listingRouter.post(
  '/api/shops/:id/edit',
  editLimit,
  upload.fields([{ name: 'photo', maxCount: 1 }, { name: 'gallery', maxCount: GALLERY_MAX }]),
  async (req, res) => {
    const photo = req.files?.photo?.[0], gallery = req.files?.gallery || [];
    try {
      const u = ownedShop(req), tier = tierOf(u.cells);
      const d = shopDetails(req.body || {}, tier);
      checkGallery(gallery.length, tier);
      let colors = null, count = u.gallery;
      if (photo) ({ colors } = await processUpload(photo.path, u.w, u.h, u.id));
      if (gallery.length || req.body.clearGallery === 'true') {
        await saveGallery(u.id, gallery.map((f) => f.path));
        count = gallery.length;
      }
      const painted = [];
      db.transaction(() => {
        db.prepare(`UPDATE uploads SET shop_name = ?, shop_category = ?, shop_url = ?, shop_color = ?, shop_desc = ?, shop_hours = ?,
                    shop_contact = ?, shop_offer = ?, shop_menu = ?, shop_links = ?, gallery = ?, rev = rev + ? WHERE id = ?`)
          .run(d.shopName, d.shopCategory, d.shopUrl, d.shopColor, d.shopDesc, d.shopHours, d.shopContact, d.shopOffer, d.shopMenu, d.shopLinks,
            count, photo || count !== u.gallery || gallery.length ? 1 : 0, u.id);
        if (!colors) return;
        // A new photo: its colours on the wall now, its zoom tiles in the background.
        db.prepare('UPDATE uploads SET colors = ?, tiles_ready = 0 WHERE id = ?').run(colors, u.id);
        const set = db.prepare('UPDATE pixels SET color = ? WHERE idx = ? AND upload_id = ?');
        for (const idx of cellsOf({ ...u, cells: u.mask })) {
          const i = (Math.floor(idx / N) - u.y) * u.w + (idx % N) - u.x;
          const c = (colors[i * 3] << 16) | (colors[i * 3 + 1] << 8) | colors[i * 3 + 2];
          if (set.run(c, idx, u.id).changes) painted.push([idx, c]);
        }
      })();
      if (painted.length) {
        paintPixels(painted);
        scheduleBuild(u.order_id);
      } else bumpState();
      res.json(editView(req, u.id));
    } finally {
      await Promise.all([photo, ...gallery].filter(Boolean).map((f) => fs.rm(f.path, { force: true })));
    }
  },
);

// Feature a shop already open (seen like a grand shop): a checkout of its own. Once paid,
// the order (layout 'feature') sets the shop's `featured` (orders.js markPaid).
listingRouter.post('/api/shops/:id/feature', editLimit, async (req, res) => {
  const u = ownedShop(req);
  if (u.featured) throw new UserError('This shop is featured already.', 409);
  if (tierOf(u.cells) === 'grand') throw new UserError('A grand shop is seen this way already.');
  const order = {
    id: crypto.randomUUID(), amount_cents: config.shopFeaturedPriceCents, currency: config.currency, ip: clientKey(req),
    created_at: Date.now(), reserved_until: Date.now() + (config.reservationMinutes + 6) * 60e3, feature_upload: u.id,
  };
  createFeatureOrder(order);
  let checkout;
  try {
    checkout = await createCheckout({ ...order, layout: 'feature', pixel_count: 0 }, [{ shopName: u.shop_name }],
      [{ quantity: 1, unitCents: config.shopFeaturedPriceCents, name: `Featuring ${u.shop_name} on The Million Pixel Project` }]);
  } catch (err) {
    console.error('[stripe] could not create checkout session', err);
    releaseOrder(order.id, 'cancelled');
    throw new UserError('Could not start the payment. Please try again in a moment.', 502);
  }
  db.prepare('UPDATE orders SET stripe_session_id = ? WHERE id = ?').run(checkout.sessionId, order.id);
  res.json({ orderId: order.id, checkoutUrl: checkout.url, amountCents: order.amount_cents });
});

// The QR code of a shop's own link (?download=1 to save it). It links with ?qr=1, so its
// owner can tell the visitors it brings.
listingRouter.get('/api/shops/:shop/qr.svg', async (req, res) => {
  const u = liveShop(Number(req.params.shop));
  if (!u) throw new UserError('Shop not found', 404);
  const svg = await QRCode.toString(`${shopLink(u.shop)}?qr=1`, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#111111', light: '#ffffff' } });
  res.set('Cache-Control', 'public, max-age=3600');
  if (req.query.download) res.attachment(`${u.shop_name.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'shop'}-qr.svg`);
  res.type('image/svg+xml').send(svg);
});

// A shop's own page: the site, with the shop's name, text and photo for link previews.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let indexHtml = null;
listingRouter.get('/s/:shop', async (req, res) => {
  const u = /^\d+$/.test(req.params.shop) ? liveShop(Number(req.params.shop)) : null;
  if (!u) return res.redirect(302, '/');
  if (!indexHtml || !config.isProduction) indexHtml = await fs.readFile(path.join(config.root, 'public', 'index.html'), 'utf8');
  const title = `${u.shop_name} · The Million Pixel Project`;
  const kind = SHOP_CATEGORIES[u.shop_category]?.[0] || 'shop';
  const text = u.shop_desc || `${u.shop_name}: ${kind}, in the medina of The Million Pixel Project, a wall of one million pixels where every pixel is a photo.`;
  const meta = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(text)}">`,
    `<meta property="og:title" content="${esc(u.shop_name)}">`,
    `<meta property="og:description" content="${esc(text)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:url" content="${esc(shopLink(u.shop))}">`,
    `<meta property="og:image" content="${esc(config.baseUrl + mediaUrl(u.id, u.rev))}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<link rel="canonical" href="${esc(shopLink(u.shop))}">`,
  ].join('\n  ');
  const html = indexHtml
    .replace(/<title>[^<]*<\/title>\s*<meta name="description"[^>]*>\s*<meta property="og:title"[^>]*>\s*<meta property="og:description"[^>]*>/, meta);
  res.set('Cache-Control', 'no-cache').type('html').send(html);
});
