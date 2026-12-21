// Fill the wall with generated demo photos (development only).
//
//   npm run seed                          # ~1500 single pixels + 8 blocks + 20 shops
//   npm run seed -- --pixels 5000 --blocks 20 --shops 50
//   npm run seed -- --photos ./my-photos  # use your own JPEG/PNG files instead
//   npm run seed -- --pixels 0 --blocks 0 --texts 60   # just add text tiles
//
// Stop the server before seeding and start it again afterwards.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../src/config.js';
import { now } from '../src/db.js';
import { processUpload } from '../src/images.js';
import { createReservation, findTaken, markPaid } from '../src/orders.js';
import { drain } from '../src/queue.js';
import { SHOP_CATEGORIES, inSaleShop, medina, saleShop } from '../src/shops.js';
import { flushColormap, loadWall } from '../src/wall.js';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const nPixels = parseInt(args.pixels ?? '1500', 10);
const nBlocks = parseInt(args.blocks ?? '8', 10);
const nTexts = parseInt(args.texts ?? '0', 10);
const nShops = parseInt(args.shops ?? '20', 10);
const photoDir = args.photos;

if (config.isProduction && !args.force) {
  console.error('Refusing to seed a production database (NODE_ENV=production). Pass --force if you really mean it.');
  process.exit(1);
}

const N = config.wallSize;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const gauss = () => Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(2 * Math.PI * Math.random());

const own = photoDir
  ? fs.readdirSync(photoDir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).map((f) => path.join(photoDir, f))
  : [];

/** A small generated "landscape photo" as an SVG rendered by sharp. */
function generated(w, h) {
  const hue = Math.floor(rand(0, 360));
  const hue2 = (hue + rand(20, 160)) % 360;
  const sunX = rand(0.15, 0.85) * w, sunY = rand(0.15, 0.55) * h, sunR = rand(0.06, 0.16) * Math.min(w, h);
  const hills = Array.from({ length: 3 }, (_, i) => {
    const base = h * (0.55 + i * 0.13);
    const pts = [`0,${h}`];
    for (let x = 0; x <= 8; x++) pts.push(`${(x / 8) * w},${base + Math.sin(x * rand(0.6, 1.4) + rand(0, 6)) * h * 0.06}`);
    pts.push(`${w},${h}`);
    return `<polygon points="${pts.join(' ')}" fill="hsl(${(hue2 + i * 12) % 360},${45 - i * 5}%,${32 - i * 9}%)"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="hsl(${hue},70%,${rand(35, 70)}%)"/>
      <stop offset="1" stop-color="hsl(${(hue + 40) % 360},80%,${rand(60, 85)}%)"/>
    </linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="hsl(${(hue + 180) % 360},90%,85%)" opacity="0.9"/>
    ${hills}
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
}

// Text tiles, drawn like the browser's text editor (js/texttile.js): one of its font
// styles, auto-fitted to the shape of the pixels, on a coloured background.
const TEXT_FONTS = [
  { family: 'Helvetica, Arial, sans-serif', width: 0.56, bold: true },
  { family: 'Georgia, serif', width: 0.55, bold: true },
  { family: '"Courier New", monospace', width: 0.62 },
  { family: 'Impact, "Arial Black", sans-serif', width: 0.48 },
  { family: '"Bradley Hand", "Comic Sans MS", cursive', width: 0.55, bold: true },
  { family: 'Didot, "Times New Roman", serif', width: 0.5, italic: true },
];
const TEXT_COLOURS = [
  ['#1f6feb', '#ffffff'], ['#111111', '#ffffff'], ['#ffc53d', '#111111'], ['#ff5c5c', '#ffffff'],
  ['#7c5cff', '#ffffff'], ['#14b8a6', '#111111'], ['#ffffff', '#111111'], ['#ff8ac6', '#111111'], ['#22c55e', '#111111'],
];
const TEXTS = [
  'Hello world', 'I ♥ DTU', 'Marry me?', 'Est. 2026', 'Ad astra', 'Space is big', 'Hi mom!',
  'Carpe diem', 'Go Danes!', 'Was here', 'Love you, Ana', 'Pixel #1', 'Stay curious', 'Hygge',
  'Hello from Copenhagen', 'Dream big', 'To the moon', 'Be kind', 'Ellie + Jonas', 'Skål!',
];
const xml = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Greedy word wrap using an average character width (em) per font. */
function wrapText(text, size, maxW, em) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const test = line ? `${line} ${word}` : word;
    if (test.length * size * em <= maxW || !line) line = test;
    else { lines.push(line); line = word; }
  }
  lines.push(line);
  return lines;
}

function textTile(w, h, text) {
  const font = pick(TEXT_FONTS);
  const [bg, fg] = pick(TEXT_COLOURS);
  const pad = Math.min(w, h) * 0.08, boxW = w - 2 * pad, boxH = h - 2 * pad, LH = 1.18;
  let size = Math.min(boxW, boxH) * 1.2, lines = [text];
  for (; size > 4; size *= 0.94) {
    lines = wrapText(text, size, boxW, font.width);
    if (lines.length * size * LH <= boxH && lines.every((l) => l.length * size * font.width <= boxW)) break;
  }
  const y0 = h / 2 - (lines.length * size * LH) / 2 + (size * LH) / 2;
  const tspans = lines.map((l, i) => `<text x="${w / 2}" y="${y0 + i * size * LH}" text-anchor="middle" dominant-baseline="central">${xml(l)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <rect width="100%" height="100%" fill="${bg}"/>
    <g font-family='${font.family}' font-size="${size}" fill="${fg}" font-weight="${font.bold ? 700 : 400}" font-style="${font.italic ? 'italic' : 'normal'}">${tspans}</g>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function photo(w, h) {
  if (own.length) {
    return sharp(pick(own), { limitInputPixels: false, autoOrient: true })
      .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer();
  }
  return generated(w, h);
}

/** Rectangles r keep off the shops for sale (those are bought whole, and their walls not at all). */
const offShops = (r) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (inSaleShop(y * N + x)) return false; return true; };

/** Claim shop `shop` (from saleShop) whole, with a name, a kind, a colour, its card and a photo across it. */
async function makeShopOrder(shop) {
  const orderId = crypto.randomUUID(), id = crypto.randomUUID();
  const { colors } = await processUpload(await photo(1200, Math.max(1, Math.round((1200 * shop.h) / shop.w))), shop.w, shop.h, id);
  createReservation({
    id: orderId, layout: 'shop', pixel_count: shop.cells.length, amount_cents: shop.amountCents, currency: config.currency,
    ip: 'seed', created_at: now(), reserved_until: now() + 3600e3,
  }, [{
    id, x: shop.x, y: shop.y, w: shop.w, h: shop.h, shop: shop.id, cells: shop.cells, note: pick(NOTES), colors,
    shopName: `${pick(SHOP_WORDS)} ${pick(SHOP_WORDS)}`, shopCategory: pick(Object.keys(SHOP_CATEGORIES)), shopUrl: Math.random() < 0.5 ? 'https://example.com/' : null,
    shopColor: pick(SHOP_COLORS), shopDesc: pick(SHOP_DESCS), shopHours: pick(['Mon–Sat 9:00–18:00', 'Every day 8:00–22:00', 'Tue–Sun 10:00–19:00', '']),
    shopContact: pick(['+216 71 000 000', 'hello@example.com', '@medina.shop', '']),
  }]);
  markPaid(orderId, { email: 'seed@example.com', paymentIntent: 'pi_seed' });
}
const SHOP_WORDS = ['Atelier', 'Dar', 'Studio', 'Maison', 'Bait', 'Corner', 'Jasmine', 'Lumière', 'Medina', 'Blue', 'Olive', 'Sahara', 'Pixel', 'Nour'];
const SHOP_COLORS = ['#1ea05f', '#c4533a', '#2b6cb0', '#d69e2e', '#805ad5', '#d53f8c', '#319795', '#1a1a1a'];
const SHOP_DESCS = ['Made by hand in the medina, a few steps from the souk.', 'Small, friendly and open late.', 'Ideas, drawings and good coffee.', ''];

async function makeOrder(rects, layout, { text = false } = {}) {
  const orderId = crypto.randomUUID();
  const uploads = [];
  for (const r of rects) {
    const id = crypto.randomUUID();
    const W = r.w > 1 ? 1200 : 512, H = r.w > 1 ? Math.round((1200 * r.h) / r.w) : 512;
    const img = text ? await textTile(W, H, pick(TEXTS)) : await photo(W, H);
    const { colors } = await processUpload(img, r.w, r.h, id);
    uploads.push({ id, ...r, note: text ? pick(['', '', 'Written, not photographed.', 'A message for the wall.']) : pick(NOTES), colors });
  }
  const pixels = uploads.reduce((n, u) => n + u.w * u.h, 0);
  createReservation({
    id: orderId, layout, pixel_count: pixels, amount_cents: pixels * config.priceCents, currency: config.currency,
    ip: 'seed', created_at: now(), reserved_until: now() + 3600e3,
  }, uploads);
  markPaid(orderId, { email: 'seed@example.com', paymentIntent: 'pi_seed' });
}

const NOTES = [
  'Hello from Copenhagen!', 'For my grandmother, who loved sunsets.', 'We were here. 2026.',
  'First pixel I ever bought.', 'Happy birthday, Sam!', 'Look up at the stars tonight.',
  'Our dog Biscuit, the goodest boy.', '', 'Will you marry me, Alex?', 'Ad astra.',
  'Keep going. It gets better.', 'Pixel art is real art.', '',
];

await loadWall();
const t0 = Date.now();

// Blocks first so they find space.
let blocks = 0;
for (let tries = 0; blocks < nBlocks && tries < nBlocks * 50; tries++) {
  const w = Math.floor(rand(6, 40)), h = Math.floor(w * rand(0.5, 1));
  const r = { x: Math.floor(rand(0, N - w)), y: Math.floor(rand(0, N - h)), w, h };
  if (findTaken([r], 1).length || !offShops(r)) continue;
  await makeOrder([r], 'block');
  blocks++;
}

// Single pixels in loose clusters, a few per order.
const centers = Array.from({ length: 12 }, () => [rand(80, N - 80), rand(80, N - 80), rand(8, 45)]);
let placed = 0;
const taken = new Set();
while (placed < nPixels) {
  const batch = [];
  const size = Math.min(nPixels - placed, Math.ceil(rand(1, 6)));
  for (let tries = 0; batch.length < size && tries < 200; tries++) {
    const [cx, cy, spread] = pick(centers);
    const x = Math.round(cx + gauss() * spread), y = Math.round(cy + gauss() * spread);
    if (x < 0 || y < 0 || x >= N || y >= N || taken.has(y * N + x)) continue;
    if (findTaken([{ x, y, w: 1, h: 1 }], 1).length || inSaleShop(y * N + x)) { taken.add(y * N + x); continue; }
    taken.add(y * N + x);
    batch.push({ x, y, w: 1, h: 1 });
  }
  if (!batch.length) break;
  await makeOrder(batch, 'pixel');
  placed += batch.length;
  if (placed % 250 < batch.length) console.log(`  ${placed} / ${nPixels} single pixels`);
}

// Text tiles: some as single pixels, some as wide blocks.
let texts = 0;
for (let tries = 0; texts < nTexts && tries < nTexts * 80; tries++) {
  const block = Math.random() < 0.45;
  const w = block ? Math.floor(rand(4, 16)) : 1, h = block ? Math.max(2, Math.floor(w * rand(0.25, 0.6))) : 1;
  const [cx, cy, spread] = block ? [rand(40, N - 60), rand(40, N - 60), 0] : pick(centers);
  const x = Math.round(cx + gauss() * spread), y = Math.round(cy + gauss() * spread);
  const r = { x, y, w, h };
  if (x < 0 || y < 0 || x + w > N || y + h > N || findTaken([r], 1).length || !offShops(r)) continue;
  await makeOrder([r], block ? 'block' : 'pixel', { text: true });
  texts++;
}

// Shops for sale, bought whole.
let shops = 0;
for (const sh of [...medina().saleShops().keys()].map(saleShop).sort(() => Math.random() - 0.5)) {
  if (shops >= nShops) break;
  if (findTaken([sh], 1).length) continue;
  await makeShopOrder(sh);
  shops++;
}

console.log('Building zoom tiles…');
await drain();
await flushColormap();
console.log(`Seeded ${blocks} blocks, ${placed} single pixels, ${texts} text tiles and ${shops} shops in ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
