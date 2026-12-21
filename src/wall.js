// In-memory state of the wall: the 1000x1000 colour map and version counters
// that tell browsers when to refetch images.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { config } from './config.js';
import { db, now } from './db.js';
import { mediaUrl } from './images.js';

const N = config.wallSize;
const rgba = Buffer.alloc(N * N * 4); // alpha 0 = free pixel (drawn black)

let claimed = 0;
let colormapVersion = 0;
let stateVersion = now();
let writeTimer = null;
let writing = Promise.resolve();
let cachedState = null;

function put(idx, color) {
  const o = idx * 4;
  if (rgba[o + 3] === 0) claimed++;
  rgba[o] = (color >> 16) & 255;
  rgba[o + 1] = (color >> 8) & 255;
  rgba[o + 2] = color & 255;
  rgba[o + 3] = 255;
}

export function bumpState() {
  stateVersion = Math.max(now(), stateVersion + 1);
  cachedState = null;
}

async function writeColormap() {
  const snapshot = Buffer.from(rgba);
  const tmp = `${config.colormapFile}.tmp`;
  await sharp(snapshot, { raw: { width: N, height: N, channels: 4 } })
    .png({ compressionLevel: 7, adaptiveFiltering: true })
    .toFile(tmp);
  await fs.rename(tmp, config.colormapFile);
  colormapVersion = now();
  bumpState();
}

function scheduleWrite() {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    writing = writing.then(writeColormap).catch((e) => console.error('[wall] colormap write failed', e));
  }, 250);
}

export async function loadWall() {
  rgba.fill(0);
  claimed = 0;
  const rows = db.prepare("SELECT idx, color FROM pixels WHERE state = 'live'").raw();
  for (const [idx, color] of rows.iterate()) put(idx, color);
  await writeColormap();
  console.log(`[wall] loaded ${claimed.toLocaleString('en-US')} claimed pixels`);
}

/** pixels: array of [idx, 0xRRGGBB] */
export function paintPixels(pixels) {
  for (const [idx, color] of pixels) put(idx, color);
  scheduleWrite();
  bumpState();
}

export function clearPixels(idxs) {
  for (const idx of idxs) {
    const o = idx * 4;
    if (rgba[o + 3] !== 0) claimed--;
    rgba.fill(0, o, o + 4);
  }
  scheduleWrite();
  bumpState();
}

const upsertBlock = db.prepare(
  'INSERT INTO tile_versions (bx, by, v) VALUES (?, ?, ?) ON CONFLICT(bx, by) DO UPDATE SET v = excluded.v',
);
export const bumpBlocks = db.transaction((blocks) => {
  const v = now();
  for (const [bx, by] of blocks) upsertBlock.run(bx, by, v);
  bumpState();
});

// Reserved pixels, as runs along their rows [x, y, w, 1] (a shop is no rectangle).
const reservedStmt = db.prepare("SELECT idx FROM pixels WHERE state = 'reserved' ORDER BY idx").pluck();
function reservedRuns() {
  const runs = [];
  for (const idx of reservedStmt.iterate()) {
    const x = idx % N, y = Math.floor(idx / N), last = runs[runs.length - 1];
    if (last && last[1] === y && last[0] + last[2] === x) last[2]++;
    else runs.push([x, y, 1, 1]);
  }
  return runs;
}
const blocksStmt = db.prepare('SELECT bx, by, v FROM tile_versions').raw();
// Live photos that cover more than one pixel: the viewer sharpens each as a whole
// image (by its size on screen), so it needs their position and photo.
// The shops for sale that are taken: [shop, name, category, url, 'live' | 'reserved', colour, upload id, featured]
// (all but the shop and its state only once paid for), in the order they were bought (a grand
// shop names the nearest lane no earlier one has: medina.js setOwners).
const ownersStmt = db.prepare(`
  SELECT u.shop, u.shop_name, u.shop_category, u.shop_url, u.status, u.shop_color, u.id, u.featured FROM uploads u JOIN orders o ON o.id = u.order_id
  WHERE u.shop IS NOT NULL AND (u.status = 'live' OR (u.status = 'pending' AND o.status IN ('pending', 'processing')))
  ORDER BY COALESCE(o.paid_at, o.created_at), u.shop
`).raw();
// (A shop's photo comes with its shop, which the viewer clips it to.)
const multiStmt = db.prepare("SELECT id, x, y, w, h, shop, rev FROM uploads WHERE status = 'live' AND w * h > 1").raw();

// The live shops, each with what its owner has paid (the shop and any featuring after): the
// photo tour's and the shop of the day's odds.
const weightsStmt = db.prepare(`
  SELECT u.id, u.shop, o.amount_cents + COALESCE((SELECT SUM(f.amount_cents) FROM orders f WHERE f.feature_upload = u.id AND f.status IN ('paid', 'live')), 0) AS weight
  FROM uploads u JOIN orders o ON o.id = u.order_id WHERE u.shop IS NOT NULL AND u.status = 'live' ORDER BY u.shop`);
export const shopWeights = () => weightsStmt.all().map((s) => ({ ...s, weight: Math.max(1, s.weight) }));

// The shop of the day: one of the live shops, the same all day (UTC) for everyone, its odds by what was paid for it.
function shopOfDay(day) {
  const shops = shopWeights(), total = shops.reduce((n, s) => n + s.weight, 0);
  let r = crypto.createHash('sha256').update(day).digest().readUInt32LE(0) % Math.max(1, total);
  for (const s of shops) if ((r -= s.weight) < 0) return s.shop;
  return null;
}

export function getState() {
  const day = new Date().toISOString().slice(0, 10);
  if (!cachedState || cachedState.day !== day) {
    cachedState = {
      version: stateVersion,
      day,
      shopOfDay: shopOfDay(day),
      colormapVersion,
      size: N,
      claimed,
      reserved: reservedRuns(),
      owners: ownersStmt.all().map(([shop, name, category, url, st, color, id, featured]) => (st === 'live' ? [shop, name, category, url || null, 'live', color || null, id, !!featured] : [shop, null, null, null, 'reserved'])),
      blocks: blocksStmt.all(),
      uploads: multiStmt.all().map(([id, x, y, w, h, shop, rev]) => [x, y, w, h, mediaUrl(id, rev), shop]),
      priceCents: config.priceCents,
      shopBasePriceCents: config.shopBasePriceCents,
      shopPriceCents: config.shopPriceCents,
      shopExtraPriceCents: config.shopExtraPriceCents,
      shopFeaturedPriceCents: config.shopFeaturedPriceCents,
      currency: config.currency,
      limits: {
        maxPixelsPerOrder: config.maxPixelsPerOrder,
        maxUploadMb: config.maxUploadMb,
        maxNoteLength: config.maxNoteLength,
      },
      testMode: config.testMode,
    };
  }
  return cachedState;
}

export const claimedCount = () => claimed;

/**
 * A uniformly random live pixel, or -1 if the wall is empty. Picking a pixel
 * (not a photo) makes each photo's chance proportional to the pixels it covers.
 * Rejection sampling on the colour map is fast unless the wall is nearly empty.
 */
const nthLive = db.prepare("SELECT idx FROM pixels WHERE state = 'live' LIMIT 1 OFFSET ?").pluck();
export function randomLiveIdx() {
  if (!claimed) return -1;
  for (let i = 0; i < 2000; i++) {
    const idx = Math.floor(Math.random() * N * N);
    if (rgba[idx * 4 + 3]) return idx;
  }
  return nthLive.get(Math.floor(Math.random() * claimed)) ?? -1;
}
export const flushColormap = async () => {
  clearTimeout(writeTimer);
  await writing;
  await writeColormap();
};
