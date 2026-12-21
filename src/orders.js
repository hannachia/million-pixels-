// Orders, reservations, publishing and removal.
//
// Life of an order:
//   pending     pixels reserved while the buyer is in Stripe Checkout (30 min)
//   processing  checkout finished with a delayed payment method (e.g. bank debit);
//               pixels stay reserved until Stripe confirms or fails the payment
//   paid        payment confirmed, pixels are live, zoom tiles are being built
//   live        everything published
//   expired / cancelled   reservation released, nothing charged
//   conflict / refunded   paid after the reservation lapsed and someone else took
//                         a pixel in the meantime → automatically refunded
//
// An order with layout 'feature' holds no pixels: it features a shop already open
// (feature_upload), and once paid sets that shop's `featured`.
import fs from 'node:fs/promises';
import { cellsOf, idxOf, packCells } from './cells.js';
import { config } from './config.js';
import { db, now } from './db.js';
import { UserError } from './errors.js';
import { deleteUploadFiles, workFile } from './images.js';
import { enqueue } from './queue.js';
import { deleteLevel8Tiles, rebuildPyramid, writeUploadTiles } from './tiles.js';
import { bumpBlocks, bumpState, clearPixels, paintPixels } from './wall.js';

const N = config.wallSize;
export { cellsOf, idxOf };

/** The colour of pixel idx in upload u (its colours cover u's whole rectangle). */
const colorAt = (u, idx) => {
  const i = (Math.floor(idx / N) - u.y) * u.w + (idx % N) - u.x;
  return (u.colors[i * 3] << 16) | (u.colors[i * 3 + 1] << 8) | u.colors[i * 3 + 2];
};

const q = {
  order: db.prepare('SELECT * FROM orders WHERE id = ?'),
  orderBySession: db.prepare('SELECT * FROM orders WHERE stripe_session_id = ?'),
  uploadsOf: db.prepare('SELECT * FROM uploads WHERE order_id = ?'),
  upload: db.prepare('SELECT * FROM uploads WHERE id = ?'),
  pixel: db.prepare('SELECT idx, upload_id, order_id, state FROM pixels WHERE idx = ?'),
  insertOrder: db.prepare(`
    INSERT INTO orders (id, status, layout, pixel_count, amount_cents, currency, ip, created_at, reserved_until, free_pixels, voter)
    VALUES (@id, 'pending', @layout, @pixel_count, @amount_cents, @currency, @ip, @created_at, @reserved_until, @free_pixels, @voter)`),
  insertUpload: db.prepare(`
    INSERT INTO uploads (id, order_id, x, y, w, h, note, colors, shop, cells, shop_name, shop_category, shop_url,
      shop_color, shop_desc, shop_hours, shop_contact, shop_offer, shop_menu, shop_links, gallery, featured, owner_hash, status, created_at)
    VALUES (@id, @order_id, @x, @y, @w, @h, @note, @colors, @shop, @cells, @shop_name, @shop_category, @shop_url,
      @shop_color, @shop_desc, @shop_hours, @shop_contact, @shop_offer, @shop_menu, @shop_links, @gallery, @featured, @owner_hash, 'pending', @created_at)`),
  insertFeature: db.prepare(`
    INSERT INTO orders (id, status, layout, pixel_count, amount_cents, currency, ip, created_at, reserved_until, feature_upload)
    VALUES (@id, 'pending', 'feature', 0, @amount_cents, @currency, @ip, @created_at, @reserved_until, @feature_upload)`),
  insertPixel: db.prepare('INSERT INTO pixels (idx, upload_id, order_id, state, color) VALUES (?, ?, ?, ?, ?)'),
  upsertLive: db.prepare(`
    INSERT INTO pixels (idx, upload_id, order_id, state, color) VALUES (?, ?, ?, 'live', ?)
    ON CONFLICT(idx) DO UPDATE SET upload_id = excluded.upload_id, order_id = excluded.order_id,
      state = 'live', color = excluded.color`),
  deleteReserved: db.prepare("DELETE FROM pixels WHERE order_id = ? AND state = 'reserved'"),
  expiredOrders: db.prepare("SELECT id FROM orders WHERE status IN ('pending', 'processing') AND reserved_until < ?"),
};

export const getOrder = (id) => q.order.get(id);
export const getOrderBySession = (id) => q.orderBySession.get(id);
export const getUploads = (orderId) => q.uploadsOf.all(orderId);
export const getUpload = (id) => q.upload.get(id);

const freeUsedBy = {
  ip: db.prepare("SELECT COALESCE(SUM(free_pixels), 0) FROM orders WHERE ip = ? AND status IN ('pending', 'processing', 'paid', 'live')").pluck(),
  voter: db.prepare("SELECT COALESCE(SUM(free_pixels), 0) FROM orders WHERE voter = ? AND status IN ('pending', 'processing', 'paid', 'live')").pluck(),
};

/**
 * How many free pixels this visitor can still claim. The allowance is counted twice, by the
 * visitor's cookie and by their network address, and the smaller remainder wins, so clearing
 * cookies or opening a private window does not hand out a fresh allowance. Pixels of orders
 * that expired or were cancelled are not counted: the allowance comes back.
 */
export function freeLeft(client, voter) {
  const used = Math.max(freeUsedBy.ip.get(client), voter ? freeUsedBy.voter.get(voter) : 0);
  return Math.max(0, config.freePixelsPerVisitor - used);
}

/** Return the indexes of any pixels in these rectangles that are already taken or reserved. */
export function findTaken(rects, limit = 2000) {
  const taken = [];
  for (const r of rects) {
    for (const idx of cellsOf(r)) {
      if (q.pixel.get(idx)) {
        taken.push(idx);
        if (taken.length >= limit) return taken;
      }
    }
  }
  return taken;
}

/** Atomically reserve all pixels for a new order. Throws 409 if any are taken. */
export const createReservation = db.transaction((order, uploads) => {
  const taken = findTaken(uploads);
  if (taken.length) {
    throw new UserError('Some of the pixels you picked were just claimed by someone else. Please pick others.', 409, { taken });
  }
  q.insertOrder.run({ free_pixels: 0, voter: null, ...order });
  for (const u of uploads) {
    q.insertUpload.run({
      ...u, shop: u.shop ?? null, cells: u.cells ? packCells(u.cells) : null,
      shop_name: u.shopName ?? null, shop_category: u.shopCategory ?? null, shop_url: u.shopUrl ?? null,
      shop_color: u.shopColor ?? null, shop_desc: u.shopDesc ?? null, shop_hours: u.shopHours ?? null, shop_contact: u.shopContact ?? null,
      shop_offer: u.shopOffer || null, shop_menu: u.shopMenu || null, shop_links: u.shopLinks ?? null,
      gallery: u.gallery ?? 0, featured: u.featured ? 1 : 0, owner_hash: u.ownerHash ?? null, order_id: order.id, created_at: order.created_at,
    });
    for (const idx of cellsOf(u)) q.insertPixel.run(idx, u.id, order.id, 'reserved', colorAt(u, idx));
  }
  bumpState();
});

/** A checkout to feature a shop already open (no pixels to reserve). */
export function createFeatureOrder(order) {
  q.insertFeature.run(order);
}

/** Release a reservation that was never paid. Returns true if anything changed. */
export const releaseOrder = db.transaction((orderId, status = 'expired') => {
  const order = q.order.get(orderId);
  if (!order || !['pending', 'processing'].includes(order.status)) return false;
  q.deleteReserved.run(orderId);
  db.prepare("UPDATE uploads SET status = 'expired' WHERE order_id = ? AND status = 'pending'").run(orderId);
  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, orderId);
  bumpState();
  return true;
});

/**
 * Checkout completed but the payment method settles later (e.g. SEPA debit, up to
 * 14 business days): hold the pixels until Stripe reports success or failure.
 */
export function markProcessing(orderId, { email, paymentIntent } = {}) {
  db.prepare(`
    UPDATE orders SET status = 'processing', reserved_until = ?, email = COALESCE(?, email),
      stripe_payment_intent = COALESCE(?, stripe_payment_intent)
    WHERE id = ? AND status = 'pending'`).run(now() + 30 * 24 * 3600e3, email ?? null, paymentIntent ?? null, orderId);
}

const markPaidTx = db.transaction((orderId, { email, paymentIntent, paidCents }) => {
  const order = q.order.get(orderId);
  if (!order) return { result: 'missing' };
  if (!['pending', 'processing', 'expired', 'cancelled'].includes(order.status)) return { result: 'already', order };

  if (order.layout === 'feature') { // featuring a shop: refunded if it has closed, or was featured meanwhile
    db.prepare('UPDATE orders SET email = COALESCE(?, email), stripe_payment_intent = COALESCE(?, stripe_payment_intent), paid_cents = COALESCE(?, paid_cents, amount_cents), paid_at = ? WHERE id = ?')
      .run(email ?? null, paymentIntent ?? null, paidCents ?? null, now(), orderId);
    const done = db.prepare("UPDATE uploads SET featured = 1 WHERE id = ? AND status = 'live' AND featured = 0").run(order.feature_upload).changes;
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(done ? 'live' : 'conflict', orderId);
    bumpState();
    return { result: done ? 'ok' : 'conflict', painted: [], order: q.order.get(orderId) };
  }

  const uploads = q.uploadsOf.all(orderId);
  // Can't publish if someone else holds one of the pixels, or if a long-expired
  // reservation's photos were already cleaned up. Either way the buyer is refunded.
  const conflict = uploads.some((u) =>
    !['pending', 'expired'].includes(u.status) ||
    cellsOf(u).some((idx) => {
      const p = q.pixel.get(idx);
      return p && p.order_id !== orderId;
    }),
  );

  db.prepare(`UPDATE orders SET email = COALESCE(?, email), stripe_payment_intent = COALESCE(?, stripe_payment_intent),
              paid_cents = COALESCE(?, paid_cents, amount_cents) WHERE id = ?`)
    .run(email ?? null, paymentIntent ?? null, paidCents ?? null, orderId);

  if (conflict) {
    q.deleteReserved.run(orderId);
    db.prepare("UPDATE uploads SET status = 'expired' WHERE order_id = ? AND status = 'pending'").run(orderId);
    db.prepare("UPDATE orders SET status = 'conflict', paid_at = ? WHERE id = ?").run(now(), orderId);
    bumpState();
    return { result: 'conflict', order: q.order.get(orderId) };
  }

  const painted = [];
  for (const u of uploads) {
    if (!['pending', 'expired'].includes(u.status)) continue;
    for (const idx of cellsOf(u)) {
      const color = colorAt(u, idx);
      q.upsertLive.run(idx, u.id, orderId, color);
      painted.push([idx, color]);
    }
    db.prepare("UPDATE uploads SET status = 'live' WHERE id = ?").run(u.id);
  }
  db.prepare("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ?").run(now(), orderId);
  return { result: 'ok', painted, order: q.order.get(orderId) };
});

/**
 * Mark an order as paid and publish it. Idempotent: safe to call from both the
 * webhook and the success page. Returns { result: 'ok' | 'already' | 'conflict' | 'missing' }.
 */
export function markPaid(orderId, info = {}) {
  const res = markPaidTx(orderId, info);
  if (res.result === 'ok') {
    paintPixels(res.painted);
    scheduleBuild(orderId);
  }
  return res;
}

/** Cut and publish the zoom tiles for a paid order (runs in the background queue). */
export function scheduleBuild(orderId) {
  return enqueue(`build ${orderId}`, async () => {
    const uploads = db
      .prepare("SELECT * FROM uploads WHERE order_id = ? AND status = 'live' AND tiles_ready = 0")
      .all(orderId);
    const cells = [];
    const done = [];
    let failed = 0;
    for (const u of uploads) {
      try {
        cells.push(...(await writeUploadTiles(u, workFile(u.id))));
        done.push(u);
      } catch (err) {
        failed++;
        console.error(`[build] upload ${u.id} failed (will retry on next restart):`, err.message);
      }
    }
    const blocks = await rebuildPyramid(cells);
    bumpBlocks(blocks);
    for (const u of done) {
      db.prepare('UPDATE uploads SET tiles_ready = 1 WHERE id = ?').run(u.id);
      await fs.rm(workFile(u.id), { force: true });
    }
    // The average colours are already on the wall; the order is 'live' once every photo has tiles.
    if (!failed) db.prepare("UPDATE orders SET status = 'live' WHERE id = ? AND status = 'paid'").run(orderId);
    console.log(`[build] order ${orderId}: ${cells.length} pixel(s) published${failed ? `, ${failed} photo(s) failed` : ''}`);
  });
}

/** Admin removal: frees the pixels and deletes the photo. */
export function removeUpload(uploadId, reason = '') {
  const tx = db.transaction(() => {
    const u = q.upload.get(uploadId);
    if (!u || u.status !== 'live') return null;
    const idxs = db.prepare('SELECT idx FROM pixels WHERE upload_id = ?').pluck().all(uploadId);
    db.prepare('DELETE FROM pixels WHERE upload_id = ?').run(uploadId);
    db.prepare("UPDATE uploads SET status = 'removed', removed_at = ?, removed_reason = ?, reports_open = 0 WHERE id = ?")
      .run(now(), reason.slice(0, 500), uploadId);
    db.prepare('UPDATE reports SET resolved = 1 WHERE upload_id = ?').run(uploadId);
    return { u, idxs };
  });
  const res = tx();
  if (!res) return null;
  clearPixels(res.idxs);
  scheduleRemoval(uploadId);
  return res.u;
}

function scheduleRemoval(uploadId) {
  return enqueue(`remove ${uploadId}`, async () => {
    const u = q.upload.get(uploadId);
    // Delete the tiles of every cell not yet re-published by a new owner. (A newer
    // owner's build job runs after this one and rewrites its tiles anyway.)
    const cells = cellsOf(u)
      .filter((idx) => {
        const p = q.pixel.get(idx);
        return !p || p.state !== 'live' || p.upload_id === uploadId;
      })
      .map((idx) => [idx % N, Math.floor(idx / N)]);
    await deleteLevel8Tiles(cells);
    const blocks = await rebuildPyramid(cells);
    bumpBlocks(blocks);
    await deleteUploadFiles(uploadId);
    db.prepare('UPDATE uploads SET tiles_ready = 0 WHERE id = ?').run(uploadId);
  });
}

/** Release reservations whose checkout window has passed. */
export function sweepExpired() {
  for (const { id } of q.expiredOrders.all(now())) releaseOrder(id, 'expired');
}

/**
 * Delete photos of reservations released more than a week ago. (Stripe retries
 * webhooks for 3 days; a payment that still arrives later is refunded.)
 */
export async function purgeExpiredFiles() {
  const rows = db
    .prepare(`SELECT u.id FROM uploads u JOIN orders o ON o.id = u.order_id
              WHERE u.status = 'expired' AND o.status NOT IN ('pending', 'processing') AND o.reserved_until < ?`)
    .pluck()
    .all(now() - 7 * 24 * 3600e3);
  for (const id of rows) {
    await deleteUploadFiles(id);
    db.prepare("UPDATE uploads SET status = 'purged' WHERE id = ? AND status = 'expired'").run(id);
  }
}

/** Finish any background work interrupted by a restart. */
export function recover() {
  for (const id of db.prepare("SELECT id FROM orders WHERE status = 'paid'").pluck().all()) scheduleBuild(id);
  for (const id of db.prepare("SELECT id FROM uploads WHERE status = 'removed' AND tiles_ready = 1").pluck().all()) {
    scheduleRemoval(id);
  }
}
