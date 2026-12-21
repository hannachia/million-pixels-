import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import multer from 'multer';
import { adminRouter } from './admin.js';
import { config } from './config.js';
import { db, now } from './db.js';
import { UserError } from './errors.js';
import { GALLERY_MAX, deleteUploadFiles, displayFile, galleryFile, processUpload } from './images.js';
import { checkGallery, cleanText, listingRouter, newEditKey, saveGallery, shopDetails } from './listing.js';
import {
  createReservation, findTaken, freeLeft, getOrder, getUpload, getUploads, idxOf, markPaid,
  purgeExpiredFiles, recover, releaseOrder, sweepExpired,
} from './orders.js';
import { cancelOrder, createCheckout, syncOrder, webhookHandler } from './payments.js';
import { clientKey, rateLimit } from './ratelimit.js';
import { inSaleShop, medina, saleShop } from './shops.js';
import { UPLOAD_COLUMNS, ensureVoter, publicUpload, readVoter, socialRouter } from './social.js';
import { getState, loadWall } from './wall.js';
import { tierOf } from '../public/js/tiers.js';

const N = config.wallSize;
const app = express();
app.set('trust proxy', config.trustProxy);
app.use(compression()); // (JS, JSON and the page; images are already compressed and skipped)
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
  hsts: config.isProduction ? { maxAge: 15552000, includeSubDomains: false } : false,
}));

// Stripe needs the raw body to verify the signature, so this goes before express.json().
app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), webhookHandler);

app.use(express.json({ limit: '100kb' }));
app.use(adminRouter);
app.use(socialRouter);
app.use(listingRouter);

// ---------------------------------------------------------------- wall data

app.get('/api/state', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.json(getState());
});

app.get('/colormap.png', (req, res) => {
  res.set('Cache-Control', req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache');
  res.sendFile(config.colormapFile);
});

app.use('/tiles', express.static(config.tilesDir, {
  fallthrough: false, index: false, maxAge: '365d', immutable: true, dotfiles: 'deny',
}));

// A live upload's photo ({id}.webp), or a shop's gallery photo n ({id}-g{n}.webp).
app.get('/media/:file', (req, res) => {
  const m = /^([0-9a-f-]{36})(?:-g(\d{1,2}))?\.webp$/.exec(req.params.file);
  const u = m && getUpload(m[1]);
  if (!u || u.status !== 'live' || (m[2] && !(m[2] >= 1 && m[2] <= u.gallery))) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=86400');
  res.sendFile(m[2] ? galleryFile(u.id, Number(m[2])) : displayFile(u.id));
});

const readCoord = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n >= N) throw new UserError('Pixel coordinates must be whole numbers from 0 to 999.');
  return n;
};

app.get('/api/pixel', (req, res) => {
  const x = readCoord(req.query.x);
  const y = readCoord(req.query.y);
  const row = db.prepare(`
    SELECT p.state, ${UPLOAD_COLUMNS}
    FROM pixels p JOIN uploads u ON u.id = p.upload_id JOIN orders o ON o.id = u.order_id
    WHERE p.idx = ?`).get(idxOf(x, y));
  if (!row) return res.json({ status: 'free', x, y });
  if (row.state !== 'live') return res.json({ status: 'reserved', x, y });
  res.json({ status: 'live', x, y, upload: publicUpload(req, row) });
});

// ---------------------------------------------------------------- orders

// How many free pixels this visitor can still claim (per browser and per network address).
app.get('/api/free-pixels', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ perVisitor: config.freePixelsPerVisitor, left: freeLeft(clientKey(req), readVoter(req)) });
});

const upload = multer({
  dest: config.tmpDir,
  limits: {
    fileSize: config.maxUploadMb * 1024 * 1024,
    files: config.maxPixelsPerOrder + GALLERY_MAX,
    fields: 20,
    fieldSize: 256 * 1024,
  },
});

function parseJson(value, what) {
  try {
    return JSON.parse(value);
  } catch {
    throw new UserError(`Invalid ${what}.`);
  }
}

const cleanNote = (s) => cleanText(s, config.maxNoteLength);
const SALE_ONLY = 'Shops for sale are bought whole: click one to pick it. Pick other pixels for single photos or blocks.';

/**
 * Validate the request into a list of { x, y, w, h, note, file } rectangles: single pixels,
 * one block, or a shop for sale (the box round its inside, with `shop`, `cells`, its price,
 * its details and gallery as its tier allows, and whether it is featured). Single pixels and
 * blocks keep off the shops for sale.
 */
function parseOrderRequest(body, files, gallery) {
  if (body.agree !== 'true') throw new UserError('Please confirm the photos follow the content rules.');

  if (gallery.length && body.layout !== 'shop') throw new UserError('Only a shop has a gallery.');

  if (body.layout === 'pixel') {
    const pixels = parseJson(body.pixels, 'pixel list');
    const notes = parseJson(body.notes || '[]', 'notes');
    if (!Array.isArray(pixels) || pixels.length === 0) throw new UserError('Pick at least one pixel.');
    if (pixels.length > config.maxPixelsPerOrder) {
      throw new UserError(`A single order can cover at most ${config.maxPixelsPerOrder.toLocaleString('en-US')} pixels.`);
    }
    if (files.length !== pixels.length) throw new UserError('Each pixel needs exactly one photo.');
    const seen = new Set();
    return pixels.map((p, i) => {
      if (!Array.isArray(p)) throw new UserError('Invalid pixel list.');
      const x = readCoord(p[0]);
      const y = readCoord(p[1]);
      if (seen.has(idxOf(x, y))) throw new UserError('The same pixel appears twice.');
      if (inSaleShop(idxOf(x, y))) throw new UserError(SALE_ONLY);
      seen.add(idxOf(x, y));
      return { x, y, w: 1, h: 1, note: cleanNote(Array.isArray(notes) ? notes[i] : ''), file: files[i].path };
    });
  }

  if (body.layout === 'block') {
    const b = parseJson(body.block, 'block');
    const x = readCoord(b?.x);
    const y = readCoord(b?.y);
    const w = Number(b?.w);
    const h = Number(b?.h);
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || x + w > N || y + h > N) {
      throw new UserError('That block does not fit on the wall.');
    }
    if (w * h > config.maxPixelsPerOrder) {
      throw new UserError(`A single order can cover at most ${config.maxPixelsPerOrder.toLocaleString('en-US')} pixels.`);
    }
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (inSaleShop(idxOf(i, j))) throw new UserError(SALE_ONLY);
    if (files.length !== 1) throw new UserError('Upload one photo for the block.');
    return [{ x, y, w, h, note: cleanNote(body.note), file: files[0].path }];
  }

  if (body.layout === 'shop') { // a shop for sale, whole but for its walls
    const shop = saleShop(Number(body.shop));
    if (!shop) throw new UserError('That shop is not for sale. Pick one of the shops marked for sale.');
    if (shop.cells.length > config.maxPixelsPerOrder) throw new UserError('That shop is too large to claim in one order.');
    const tier = tierOf(shop.cells.length), details = shopDetails(body, tier), featured = body.featured === 'true';
    checkGallery(gallery.length, tier);
    if (featured && tier === 'grand') throw new UserError('A grand shop is seen this way already: no need to feature it.');
    if (files.length !== 1) throw new UserError('Upload one photo for the shop.');
    return [{
      x: shop.x, y: shop.y, w: shop.w, h: shop.h, shop: shop.id, cells: shop.cells, core: shop.core, rest: shop.rest, featured,
      amountCents: shop.amountCents + (featured ? config.shopFeaturedPriceCents : 0), ...details, note: cleanNote(body.note), file: files[0].path, gallery: gallery.map((f) => f.path),
    }];
  }

  throw new UserError('Unknown layout.');
}

app.post(
  '/api/orders',
  rateLimit({ max: 30, windowMs: 60 * 60e3, message: 'Too many checkout attempts. Please try again later.' }),
  upload.fields([{ name: 'photos', maxCount: config.maxPixelsPerOrder }, { name: 'gallery', maxCount: GALLERY_MAX }]),
  async (req, res) => {
    const files = req.files?.photos || [], gallery = req.files?.gallery || [];
    const created = [];
    try {
      const specs = parseOrderRequest(req.body || {}, files, gallery);

      sweepExpired();
      const client = clientKey(req);
      const pending = db.prepare("SELECT COUNT(*) FROM orders WHERE ip = ? AND status = 'pending'").pluck().get(client);
      if (pending >= config.maxPendingOrdersPerIp) {
        throw new UserError('You already have checkouts in progress. Finish or cancel them first (they expire after 30 minutes).', 429);
      }
      const wanted = specs.reduce((n, s) => n + (s.cells ? s.cells.length : s.w * s.h), 0);
      const reserved = db.prepare("SELECT COUNT(*) FROM pixels WHERE state = 'reserved'").pluck().get();
      if (reserved + wanted > config.maxReservedPixels) {
        throw new UserError('Lots of people are checking out right now. Please try again in a few minutes.', 503);
      }

      const taken = findTaken(specs);
      if (taken.length) {
        throw new UserError(specs[0].shop != null ? 'Someone has just claimed that shop. Please pick another.' : 'Some of those pixels are already taken. Please pick others.', 409, { taken });
      }

      const orderId = crypto.randomUUID();
      const uploads = [];
      const owner = specs[0].shop != null ? newEditKey() : null; // (the buyer's key to change their shop later)
      for (const s of specs) {
        const id = crypto.randomUUID();
        created.push(id);
        const { colors } = await processUpload(s.file, s.w, s.h, id);
        if (s.gallery?.length) await saveGallery(id, s.gallery);
        const { file: _f, gallery: g, core: _c, rest: _r, amountCents: _a, ...spec } = s;
        uploads.push({ ...spec, id, gallery: g?.length ?? 0, ownerHash: owner?.hash, colors });
      }

      // A shop: its listing, its rectangle at the shop price, the rest of it at the lower one; pixels and blocks at the pixel price.
      const shop = specs[0].shop != null ? specs[0] : null, inCore = shop ? shop.core.w * shop.core.h : 0;
      const pixelCount = shop ? inCore + shop.rest : uploads.reduce((n, u) => n + u.w * u.h, 0);
      // Free allowance: single pixels and blocks only (shops are always paid). Worked out here,
      // with no `await` before createReservation, so two parallel orders cannot both spend it.
      const voter = ensureVoter(req, res);
      const freePixels = shop ? 0 : Math.min(pixelCount, freeLeft(client, voter));
      const paidPixels = pixelCount - freePixels;
      const order = {
        id: orderId,
        layout: req.body.layout,
        pixel_count: pixelCount,
        amount_cents: shop ? shop.amountCents : paidPixels * config.priceCents,
        currency: config.currency,
        ip: client,
        created_at: now(),
        free_pixels: freePixels,
        voter,
        // Stripe's session lives 31 minutes; keep the pixels a few minutes longer for late webhooks.
        reserved_until: now() + (config.reservationMinutes + 6) * 60e3,
      };
      createReservation(order, uploads);

      if (!shop && paidPixels === 0) { // entirely free: publish straight away, no checkout
        markPaid(orderId, { paymentIntent: null, paidCents: 0 });
        created.length = 0;
        return res.json({
          orderId, free: true, freePixels, pixelCount, amountCents: 0,
          checkoutUrl: `${config.baseUrl}/?order=${orderId}&checkout=success&free=1`,
        });
      }

      let checkout;
      try {
        checkout = await createCheckout(order, uploads, shop ? [
          { quantity: 1, unitCents: config.shopBasePriceCents, name: 'Shop on The Million Pixel Project: its listing (name, website, gallery, own link, edits and visitor stats)' },
          { quantity: inCore, unitCents: config.shopPriceCents, name: 'Shop on The Million Pixel Project: a pixel of its rectangle' },
          { quantity: shop.rest, unitCents: config.shopExtraPriceCents, name: 'Shop on The Million Pixel Project: a pixel of the rest of it' },
          { quantity: shop.featured ? 1 : 0, unitCents: config.shopFeaturedPriceCents, name: 'Featured: seen like a grand shop on the map, in the search, the walks and the photo tour' },
        ] : [{ quantity: paidPixels, unitCents: config.priceCents, name: 'Pixel on The Million Pixel Project' }]);
      } catch (err) {
        console.error('[stripe] could not create checkout session', err);
        releaseOrder(orderId, 'cancelled');
        throw new UserError('Could not start the payment. Please try again in a moment.', 502);
      }
      db.prepare('UPDATE orders SET stripe_session_id = ? WHERE id = ?').run(checkout.sessionId, orderId);
      created.length = 0; // keep the files: the order exists now

      res.json({ orderId, checkoutUrl: checkout.url, pixelCount, freePixels, amountCents: order.amount_cents, ...(owner ? { edit: { upload: uploads[0].id, key: owner.key } } : {}) });
    } finally {
      await Promise.all([...files, ...gallery].map((f) => fs.rm(f.path, { force: true })));
      await Promise.all(created.map(deleteUploadFiles));
    }
  },
);

function publicOrder(order) {
  return {
    id: order.id,
    status: order.status,
    layout: order.layout,
    pixelCount: order.pixel_count,
    amountCents: order.amount_cents,
    currency: order.currency,
    reservedUntil: order.reserved_until,
    uploads: getUploads(order.id).map((u) => ({ x: u.x, y: u.y, w: u.w, h: u.h, shop: u.shop })),
    ...(order.layout === 'feature' ? { featureUpload: order.feature_upload } : {}),
  };
}

const lastSync = new Map();
app.get('/api/orders/:id', async (req, res) => {
  let order = getOrder(req.params.id);
  if (!order) throw new UserError('Order not found', 404);
  if (['pending', 'processing'].includes(order.status) && now() - (lastSync.get(order.id) || 0) > 3000) {
    lastSync.set(order.id, now());
    try {
      await syncOrder(order);
    } catch (err) {
      console.error('[stripe] sync failed', err.message);
    }
    order = getOrder(order.id);
  }
  res.json(publicOrder(order));
});

app.post('/api/orders/:id/cancel', async (req, res) => {
  const order = getOrder(req.params.id);
  if (!order) throw new UserError('Order not found', 404);
  await cancelOrder(order);
  res.json(publicOrder(getOrder(order.id)));
});

// Test mode only: pretend Stripe confirmed the payment.
app.post('/api/dev/orders/:id/pay', (req, res) => {
  if (!config.testMode) throw new UserError('Not available when Stripe is configured.', 404);
  const order = getOrder(req.params.id);
  if (!order) throw new UserError('Order not found', 404);
  const r = markPaid(order.id, { email: 'test@example.com', paymentIntent: 'pi_test_mode' });
  res.json({ result: r.result });
});

app.post(
  '/api/uploads/:id/report',
  rateLimit({ max: 20, windowMs: 60 * 60e3, message: 'Thanks, we have received your reports.' }),
  (req, res) => {
    const u = getUpload(req.params.id);
    if (!u || u.status !== 'live') throw new UserError('Photo not found', 404);
    const reason = String(req.body?.reason || '').trim().slice(0, 500);
    if (!reason) throw new UserError('Please tell us what is wrong with this photo.');
    db.prepare('INSERT INTO reports (upload_id, reason, ip, created_at) VALUES (?, ?, ?, ?)').run(u.id, reason, clientKey(req), now());
    db.prepare('UPDATE uploads SET reports_open = reports_open + 1 WHERE id = ?').run(u.id);
    res.json({ ok: true });
  },
);

app.get('/healthz', (req, res) => res.json({ ok: true }));

// ---------------------------------------------------------------- static site

app.use(express.static(path.join(config.root, 'public'), { maxAge: config.isProduction ? '1h' : 0 }));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? `Each photo must be smaller than ${config.maxUploadMb} MB.`
      : err.code === 'LIMIT_FILE_COUNT'
        ? `You can upload up to ${config.maxPixelsPerOrder.toLocaleString('en-US')} photos per order (and ${GALLERY_MAX} in a shop's gallery).`
        : err.code === 'LIMIT_UNEXPECTED_FILE' && err.field === 'gallery'
          ? `A shop's gallery has room for ${GALLERY_MAX} photos at most (a stall's 2, a shop's 4).`
          : 'Upload failed: ' + err.message;
    return res.status(413).json({ error: msg });
  }
  if (err instanceof UserError) return res.status(err.status).json({ error: err.message, ...err.extra });
  if (err.status === 404 || err.statusCode === 404) return res.status(404).end();
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

// ---------------------------------------------------------------- start

if (config.isProduction && config.testMode && !config.allowTestModeInProduction) {
  console.error('Refusing to start: NODE_ENV=production but STRIPE_SECRET_KEY is not set, so anyone could claim pixels for free.\n' +
    'Add your Stripe keys to .env, or set ALLOW_TEST_MODE_IN_PRODUCTION=true for a private trial run.');
  process.exit(1);
}

await loadWall();
const t0 = Date.now();
medina(); // (the map, to know the shops: built before the first order needs it)
console.log(`[shops] ${medina().saleShops().size.toLocaleString('en-US')} shops for sale (map built in ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
recover();
sweepExpired();
setInterval(sweepExpired, 60e3);
setInterval(() => purgeExpiredFiles().catch((e) => console.error('[purge]', e)), 60 * 60e3);

const server = app.listen(config.port, (err) => {
  if (err) {
    console.error(`Could not listen on port ${config.port}: ${err.message}`);
    process.exit(1);
  }
  console.log(`The Million Pixel Project is running at ${config.baseUrl}`);
  if (config.testMode) console.log('TEST MODE: no STRIPE_SECRET_KEY set, payments are simulated.');
  if (!config.adminPassword) console.log('Admin area disabled: set ADMIN_PASSWORD to enable /admin.');
});

// Docker / hosts stop the app with SIGTERM: finish open requests, then close the database cleanly.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(`${sig}: shutting down`);
    server.close(() => { try { db.close(); } catch { /* already closed */ } process.exit(0); });
    setTimeout(() => process.exit(0), 10e3).unref();
  });
}
