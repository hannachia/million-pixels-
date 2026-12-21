// Zoomable canvas viewer for the 1000 x 1000 wall.
//
// Layers, bottom to top:
//   the medina map (medina.js) + faint grid  →  colormap.png (one average colour per pixel)
//   →  photo tiles (only when zoomed in close)  →  reserved / selection / previews / hover.
//
// Pixel effect: how sharp a photo looks depends on how big the WHOLE photo is on
// screen (see blocksAcross). A photo shows its average colour per wall pixel while
// small, then a mosaic that gets finer as you zoom in, and is sharp once its long
// side is CLEAR_AT css px. A single pixel and a big block follow the same rule, so
// a block is sharp as soon as the whole block is a decent size on screen.

import { SHOP_CATEGORIES, STYLES, drawIcon, drawMapLabels } from './medina.js';
import { TIERS, reachOf } from './tiers.js';

const N = 1000;
const TILE = 256;
const MIN_LEVEL = 3;
const MAX_LEVEL = 8;
const REVEAL_AT = 48;            // css px: below this a photo's long side shows one colour per wall pixel
const CLEAR_AT = 192;            // css px: from this long side on, a photo is drawn sharp
const MAX_MEDIA = 40;            // block photos kept in memory for their mosaics
const MAX_INFLIGHT = 12;
const MAX_CACHED_TILES = 900;
const PULSE_MS = 3200;           // one slow breath of the claimed pixels over the map

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Mosaic blocks across a photo's long side when that side is longPx css px on screen
 * and spans `cells` wall pixels; 0 means "draw the photo sharp". The on-screen block
 * size shrinks from REVEAL_AT (one colour) to about 1 px at CLEAR_AT, but never gets
 * coarser than one block per wall pixel (what the colour map shows when zoomed out).
 */
const SHRINK = Math.log(REVEAL_AT) / Math.log(CLEAR_AT / REVEAL_AT);
export function blocksAcross(longPx, cells) {
  if (longPx >= CLEAR_AT) return 0;
  const blockPx = REVEAL_AT * Math.pow(Math.max(longPx, 1) / REVEAL_AT, -SHRINK);
  const B = Math.max(cells, longPx / blockPx);
  return longPx / B < 1.25 ? 0 : B; // finer than ~1 px per block looks sharp anyway
}

/**
 * How far a photo is through its pixelated → sharp transition (0 = still one colour per
 * wall pixel, 1 = sharp), for a long side of longPx css px spanning `cells` wall pixels.
 * It starts where blocksAcross first shows more detail than one block per wall pixel.
 */
export function revealProgress(longPx, cells) {
  const start = REVEAL_AT * Math.pow(cells, 1 / (1 + SHRINK));
  if (longPx >= CLEAR_AT && start >= CLEAR_AT) return 1;
  if (longPx <= start) return 0;
  return clamp(Math.log(longPx / start) / Math.log(CLEAR_AT / start), 0, 1);
}

/** '#rrggbb' or 'r, g, b' → [r, g, b] */
function rgbOf(v, fallback) {
  v = String(v || '').trim();
  let m = /^#([0-9a-f]{6})$/i.exec(v);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = /^#([0-9a-f]{3})$/i.exec(v);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16));
  m = v.match(/\d+(\.\d+)?/g);
  return m && m.length >= 3 ? m.slice(0, 3).map(Number) : fallback;
}

/**
 * Colours the canvas uses, read from the page's CSS custom properties so the wall
 * follows the site's design (see the tokens at the top of css/app.css).
 */
export function readTheme() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name, dflt) => cs.getPropertyValue(name).trim() || dflt;
  const accent = rgbOf(v('--accent', '#d6b04c'), [214, 176, 76]);
  return {
    bg: v('--wall-bg', '#0b0b0e'),
    wall: v('--wall', '#000'),
    grid: rgbOf(v('--grid-rgb', '255, 255, 255'), [255, 255, 255]),
    frame: v('--wall-frame', 'rgba(255,255,255,0.12)'),
    mat: v('--wall-mat', 'transparent'),
    stars: v('--wall-stars', '0') === '1',
    accentRgb: accent,
    accent: (a = 1) => `rgba(${accent[0]}, ${accent[1]}, ${accent[2]}, ${a})`,
    label: v('--surface-2', '#1c1c24'),
    text: v('--text', '#f2f2f5'),
  };
}

/** A tile of faint stars for themes that want a night sky around the wall. */
function starTile() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  let s = 42;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const r = rnd() < 0.85 ? 0.6 : 1.1;
    x.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.55})`;
    x.beginPath(); x.arc(rnd() * 256, rnd() * 256, r, 0, Math.PI * 2); x.fill();
  }
  return c;
}

/**
 * img reduced to cols*k x rows*k by repeated halving. Each halving step averages
 * 2x2 blocks exactly, so every mosaic block is the mean colour of its patch and
 * never bleeds into the neighbouring wall pixel. Cached per image and k.
 */
const mosaicCache = new WeakMap();
export function mosaicOf(img, cols, rows, k) {
  let byK = mosaicCache.get(img);
  if (!byK) mosaicCache.set(img, (byK = new Map()));
  const key = `${cols}x${rows}x${k}`;
  let out = byK.get(key);
  if (out) return out;
  const tw = cols * k, th = rows * k;
  let src = img, w = img.width, h = img.height;
  while (w / 2 >= tw && h / 2 >= th) {
    const c = document.createElement('canvas');
    c.width = Math.round(w / 2); c.height = Math.round(h / 2);
    const cx = c.getContext('2d');
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = 'low'; // bilinear at exactly 1/2 = 2x2 box average
    cx.drawImage(src, 0, 0, c.width, c.height);
    src = c; w = c.width; h = c.height;
  }
  out = document.createElement('canvas');
  out.width = tw; out.height = th;
  const ox = out.getContext('2d');
  ox.imageSmoothingEnabled = true;
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(src, 0, 0, tw, th);
  if (byK.size > 6) byK.delete(byK.keys().next().value);
  byK.set(key, out);
  return out;
}

// How a shop for sale is marked, by where it stands: [its inside, its walls] (a claimed shop's walls in its owner's colour)
const SALE_LOOK = {
  sale: ['rgba(255, 196, 40, 0.42)', 'rgba(222, 150, 20, 0.95)'],
  reserved: ['rgba(150, 150, 170, 0.45)', 'rgba(120, 120, 140, 0.9)'],
  live: [null, 'rgba(30, 160, 95, 0.95)'],
};
export const SHOP_GREEN = '#1ea05f'; // a claimed shop's colour unless its owner picks another
/** Black or white, whichever reads better on colour hex. */
export const inkOn = (hex) => {
  const n = parseInt(hex.slice(1), 16), l = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  return l > 150 ? '#1b1b1b' : '#ffffff';
};
// A claimed shop's pin (its icon in its colour) shows from zoom `pin` on, its name from `name`,
// by how far it is seen (tiers.js reachOf): a grand or featured shop from the whole wall on, a
// shop from a little closer, a stall once its souk's own icons show; `big` a grander pin.
const REACH = { grand: { pin: 0, name: 0.45, big: 1.3 }, shop: { pin: 0.9, name: 1.6, big: 1 }, stall: { pin: 2, name: 3, big: 0.9 } };

export class WallViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.N = N;

    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.insets = { top: 64, right: 0, bottom: 0, left: 0 };

    this.colormap = null;
    this.claimed = new Uint8Array(N * N);
    this.reserved = new Uint8Array(N * N);
    this.reservedRects = [];
    this.blocks = new Map();
    this.tiles = new Map();
    this.contentCache = new Map();
    this.inflight = 0;
    this.frame = 0;

    this.selection = new Set();
    this.selectionBox = null;
    this.previews = { pixels: new Map(), block: null }; // (a block's or shop's: { x, y, w, h, img, shop })
    this.highlight = null;

    this.claimMode = false;
    this.tool = 'select';
    this.spaceHeld = false;
    this.hover = null;
    this.dragRect = null;

    this.onCellClick = () => {};
    this.onRectSelect = () => {};
    this.onHover = () => {};
    this.onViewChange = () => {};
    this.onInteract = () => {}; // the user zoomed or moved the wall themselves
    this.onFrame = null;        // called after every animation frame (for overlays that follow the wall)
    this.maxZoom = 256;         // css px per wall pixel; photo wall mode raises it temporarily
    this.animDone = null;
    this.theme = readTheme();
    this.multi = [];
    this.mediaCache = new Map();
    this.spot = null; // { x, y, w, h, shop, amount }: dim everything except this photo (0–1)
    this.effect = null; // optional (ctx, t) => void drawn on top of everything each frame
    this.map = null;        // the medina under the wall (see setMap)
    this.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; // (boats keep still)
    this.mapLook = { from: 'evening', to: 'evening', t: 0 }; // its look, fading between two (daylight.js)
    this.mapImages = new Map();
    this.mapLabels = true;  // show its street and quarter names
    this.mapWhen = {};      // the day it shows: { season, market, ramadan } (calendar.js)
    this.glowLayer = null;  // claimed pixels as warm light, for the evening and night
    this.route = null;      // a way on foot to show: { pts: [[x, y], …] }
    this.marks = null;      // places found by the search: { dots: [[x, y], …], lit: [{ canvas, x0, y0, x, y }, …] } (search.js)
    this.showClaimed = false; // set by setShowClaimed: the map fades back and the claimed pixels are outlined
    this.rings = new Map();   // radius → the outline round the claimed pixels, a canvas (see ring)

    this.pointers = new Map();
    this.gesture = null;
    this.anim = null;
    this.dirty = true;

    this.resize();
    this.fit(false);
    this.bindEvents();
    requestAnimationFrame(() => this.loop());
  }

  // ------------------------------------------------------------- data

  async loadColormap(version) {
    const img = new Image();
    img.src = `/colormap.png?v=${version}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0);
    const data = cx.getImageData(0, 0, N, N).data;
    for (let i = 0; i < N * N; i++) this.claimed[i] = data[i * 4 + 3] > 0 ? 1 : 0;
    this.contentCache.clear();
    this.rings.clear();
    this.colormap = img;
    // After dark, claimed pixels glow like lit windows: their colour map, made small (so it
    // blurs when drawn large) and warm.
    const g = document.createElement('canvas'), G = 250;
    g.width = g.height = G;
    const gx = g.getContext('2d');
    gx.imageSmoothingEnabled = true;
    gx.drawImage(img, 0, 0, G, G);
    gx.globalCompositeOperation = 'source-in';
    gx.fillStyle = 'rgb(255, 196, 120)';
    gx.fillRect(0, 0, G, G);
    this.glowLayer = g;
    this.invalidate();
  }

  /** The medina map under the free pixels, and its names and icons (medina.js). */
  setMap(medina) {
    this.map = medina;
    this.mapFont = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'Georgia, serif';
    this.invalidate();
  }

  /** Show the map in a look, or part way from one look to another: { from, to, t }. */
  setMapLook(look) {
    this.mapLook = look;
    this.invalidate();
  }

  /** Show the map as on a given day (season, market day, Ramadan: see calendar.js). */
  setMapWhen(when) {
    if (JSON.stringify(when) === JSON.stringify(this.mapWhen)) return;
    this.mapWhen = when;
    this.mapImages.clear();
    this.invalidate();
  }

  /**
   * How opaque the claimed pixels' colours are over the map: they breathe slowly between
   * half and whole (every PULSE_MS), so the map shows through them and they stand out from
   * its own pixels; steady at 0.8 for visitors who prefer less motion. Solid with no map under them.
   */
  claimedAlpha(t) {
    if (!this.map) return 1;
    if (this.reduceMotion) return 0.8;
    return 0.75 + 0.25 * Math.cos((2 * Math.PI * t) / PULSE_MS);
  }

  /** Fade the map back and outline the claimed pixels, so they stand out from the map's own. */
  setShowClaimed(on) {
    this.showClaimed = on;
    this.invalidate();
  }

  /**
   * A ring `r` pixels wide round the claimed pixels, in the accent colour: the free pixels
   * that close to one, as a canvas (made once per radius and colour map).
   */
  ring(r) {
    let c = this.rings.get(r);
    if (!c) {
      const img = new ImageData(N, N), d = img.data, [cr, cg, cb] = this.theme.accentRgb;
      for (let i = 0; i < N * N; i++) {
        if (!this.claimed[i]) continue;
        const x = i % N, y = (i / N) | 0;
        for (let yy = Math.max(0, y - r); yy <= Math.min(N - 1, y + r); yy++) {
          for (let xx = Math.max(0, x - r); xx <= Math.min(N - 1, x + r); xx++) {
            const j = yy * N + xx;
            if (!this.claimed[j]) { d[j * 4] = cr; d[j * 4 + 1] = cg; d[j * 4 + 2] = cb; d[j * 4 + 3] = 255; }
          }
        }
      }
      c = document.createElement('canvas');
      c.width = c.height = N;
      c.getContext('2d').putImageData(img, 0, 0);
      this.rings.set(r, c);
    }
    return c;
  }

  /** The claimed pixels' outline: a ring of whole pixels from afar, a line round their edges up close. */
  drawClaimedOutline(vis, visible) {
    const { ctx, scale: s } = this;
    if (s < 3) { visible(this.ring(s < 1 ? 2 : 1)); return; }
    ctx.beginPath();
    for (let y = vis.y0; y < vis.y1; y++) {
      for (let x = vis.x0; x < vis.x1; x++) {
        const i = y * N + x;
        if (!this.claimed[i]) continue;
        const x0 = this.sx(x), y0 = this.sy(y), x1 = this.sx(x + 1), y1 = this.sy(y + 1);
        if (y === 0 || !this.claimed[i - N]) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); }
        if (y === N - 1 || !this.claimed[i + N]) { ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); }
        if (x === 0 || !this.claimed[i - 1]) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); }
        if (x === N - 1 || !this.claimed[i + 1]) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
      }
    }
    ctx.strokeStyle = this.theme.accent(0.95);
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /** The map painted in one look on the day shown, as a canvas (made once per look). */
  mapImage(look) {
    let c = this.mapImages.get(look);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = N;
      c.getContext('2d').putImageData(new ImageData(this.map.paint(look, this.mapWhen), N, N), 0, 0);
      this.mapImages.set(look, c);
    }
    return c;
  }

  /** How dark the map's look is (0 by day, 1 at night), for the lights that come on. */
  darkness() {
    const d = { day: 0, dusk: 0.25, evening: 0.7, night: 1 }, { from, to, t } = this.mapLook;
    return d[from] * (1 - t) + d[to] * t;
  }

  /** The bridge decks alone (the rest clear), in one look: drawn over the boats passing under them. */
  deckImage(look) {
    const key = `deck ${look}`;
    let c = this.mapImages.get(key);
    if (!c) {
      const all = this.map.paint(look, this.mapWhen), img = new ImageData(N, N);
      for (const i of this.map.decks) { img.data.set(all.subarray(i * 4, i * 4 + 4), i * 4); }
      c = document.createElement('canvas');
      c.width = c.height = N;
      c.getContext('2d').putImageData(img, 0, 0);
      this.mapImages.set(key, c);
    }
    return c;
  }

  /** Whether any boat's course is on screen (so the map keeps moving only then). */
  boatsInView() {
    const vis = this.visibleCells();
    return this.map.voyages.some((v) => {
      v.box ??= v.legs.flat().reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
      return v.box[0] < vis.x1 + 10 && v.box[2] > vis.x0 - 10 && v.box[1] < vis.y1 + 10 && v.box[3] > vis.y0 - 10;
    });
  }

  /** The boats on the river and the garden's sea: ferries (white, with a cabin) and feluccas (a sail). */
  drawBoats(t, vis) {
    const { ctx, scale: s } = this;
    if (s < 1.2) return;
    const th = this.darkness();
    for (const b of this.map.boatsAt(t)) {
      if (b.x < vis.x0 - 10 || b.x > vis.x1 + 10 || b.y < vis.y0 - 10 || b.y > vis.y1 + 10) continue;
      ctx.save();
      ctx.translate(this.sx(b.x), this.sy(b.y));
      ctx.rotate(Math.atan2(b.dy, b.dx));
      ctx.scale(s, s);
      const { L, W } = b; // (their real size: see BOAT in medina.js)
      ctx.fillStyle = b.kind === 'ferry' ? `rgba(250, 248, 240, ${1 - th * 0.5})` : `rgba(150, 100, 60, ${1 - th * 0.4})`;
      ctx.beginPath();
      if (b.kind === 'ferry') { ctx.moveTo(L / 2, 0); ctx.lineTo(L / 3, -W / 2); ctx.lineTo(-L / 3, -W / 2); ctx.lineTo(-L / 2, 0); ctx.lineTo(-L / 3, W / 2); ctx.lineTo(L / 3, W / 2); } // double-ended
      else { ctx.moveTo(L / 2, 0); ctx.lineTo(L / 4, -W / 2); ctx.lineTo(-L / 2, -W / 2); ctx.lineTo(-L / 2, W / 2); ctx.lineTo(L / 4, W / 2); }
      ctx.closePath(); ctx.fill();
      if (b.kind === 'ferry') { ctx.fillStyle = `rgba(52, 98, 160, ${1 - th * 0.5})`; ctx.fillRect(-L / 5, -W / 3, (2 * L) / 5, (2 * W) / 3); } // its wheelhouse, amidships
      else { ctx.fillStyle = `rgba(250, 246, 232, ${1 - th * 0.4})`; ctx.beginPath(); ctx.moveTo(L / 3, 0); ctx.lineTo(-L / 3, -W * 1.4); ctx.lineTo(-L / 3, 0); ctx.closePath(); ctx.fill(); }
      if (th > 0.4) { ctx.fillStyle = `rgba(255, 210, 130, ${th})`; ctx.beginPath(); ctx.arc(L / 2 - 0.6, 0, 0.6, 0, Math.PI * 2); ctx.fill(); } // a light at the bow
      ctx.restore();
    }
  }

  /** The way on foot being shown: a dotted line from start to end, over everything. */
  drawRoute() {
    const r = this.route;
    if (!r || r.pts.length < 2) return;
    const { ctx } = this, th = this.theme;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    r.pts.forEach(([x, y], k) => (k ? ctx.lineTo(this.sx(x), this.sy(y)) : ctx.moveTo(this.sx(x), this.sy(y))));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = th.accent(); ctx.lineWidth = 3; ctx.setLineDash([2, 6]); ctx.stroke();
    ctx.setLineDash([]);
    for (const [x, y] of [r.pts[0], r.pts[r.pts.length - 1]]) {
      ctx.beginPath(); ctx.arc(this.sx(x), this.sy(y), 6, 0, Math.PI * 2);
      ctx.fillStyle = th.accent(); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
    ctx.restore();
  }

  setReserved(rects) {
    this.reservedRects = rects;
    this.reserved.fill(0);
    for (const [x, y, w, h] of rects) {
      for (let j = y; j < y + h; j++) this.reserved.fill(1, j * N + x, j * N + x + w);
    }
    this.invalidate();
  }

  /** Darken the wall around the photo being looked at, by spot.amount. */
  drawSpotDim() {
    const s = this.spot;
    if (!s || s.amount <= 0.005) return;
    const { ctx } = this;
    const dx = this.sx(s.x), dy = this.sy(s.y), dw = this.sx(s.x + s.w) - dx, dh = this.sy(s.y + s.h) - dy;
    ctx.fillStyle = `rgba(0, 0, 0, ${0.7 * s.amount})`;
    if (s.shop != null && this.map) { // (only the shop itself stays lit)
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, this.w, this.h); ctx.clip();
      this.clipShop(s.shop, true);
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.rect(0, 0, this.w, this.h);
    ctx.rect(dx, dy, dw, dh);
    ctx.fill('evenodd');
  }

  /** Photos covering more than one pixel: [x, y, w, h, photoUrl, shop] (from /api/state; a shop's is clipped to it). */
  setUploads(list) {
    this.multi = list || [];
    this.invalidate();
  }

  setBlocks(list) {
    this.blocks = new Map(list.map(([bx, by, v]) => [bx * 1000 + by, v]));
    this.invalidate();
  }

  isFree(x, y) {
    const i = y * N + x;
    return !this.claimed[i] && !this.reserved[i];
  }

  status(x, y) {
    const i = y * N + x;
    return this.claimed[i] ? 'claimed' : this.reserved[i] ? 'reserved' : 'free';
  }

  // ------------------------------------------------------------- view math

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.invalidate();
  }

  viewport() {
    const { top, right, bottom, left } = this.insets;
    return { x: left, y: top, w: Math.max(50, this.w - left - right), h: Math.max(50, this.h - top - bottom) };
  }

  get minScale() {
    const v = this.viewport();
    return Math.min(v.w, v.h) / N / 2.5;
  }
  get maxScale() { return this.maxZoom; }

  fitScale() {
    const v = this.viewport();
    return Math.min((v.w - 32) / N, (v.h - 32) / N);
  }

  fit(animate = true) {
    this.flyTo(N / 2, N / 2, this.fitScale(), animate);
  }

  /** Grid coordinates of the screen point. */
  toGrid(sx, sy) {
    return [(sx - this.ox) / this.scale, (sy - this.oy) / this.scale];
  }

  cellAt(sx, sy) {
    const [gx, gy] = this.toGrid(sx, sy);
    const x = Math.floor(gx);
    const y = Math.floor(gy);
    return x >= 0 && y >= 0 && x < N && y < N ? [x, y] : null;
  }

  center() {
    const v = this.viewport();
    return this.toGrid(v.x + v.w / 2, v.y + v.h / 2);
  }

  setView(cx, cy, scale) {
    const v = this.viewport();
    this.scale = clamp(scale, this.minScale, this.maxScale);
    this.ox = v.x + v.w / 2 - cx * this.scale;
    this.oy = v.y + v.h / 2 - cy * this.scale;
    this.clampPan();
    this.invalidate();
    this.onViewChange();
  }

  clampPan() {
    const v = this.viewport();
    const size = N * this.scale;
    const cx = v.x + v.w / 2;
    const cy = v.y + v.h / 2;
    // Keep the centre of the viewport over the wall (with a little slack).
    const slack = Math.min(v.w, v.h) * 0.35;
    this.ox = clamp(this.ox, cx - size - slack, cx + slack);
    this.oy = clamp(this.oy, cy - size - slack, cy + slack);
  }

  zoomAt(sx, sy, factor) {
    const s = clamp(this.scale * factor, this.minScale, this.maxScale);
    const k = s / this.scale;
    this.ox = sx - (sx - this.ox) * k;
    this.oy = sy - (sy - this.oy) * k;
    this.scale = s;
    this.clampPan();
    this.invalidate();
    this.onViewChange();
  }

  zoomBy(factor) {
    const [cx, cy] = this.center();
    this.flyTo(cx, cy, this.scale * factor, true, 220);
  }

  /** Cancel the running flyTo animation (its promise resolves). */
  stopAnim() {
    this.anim = null;
    const done = this.animDone;
    this.animDone = null;
    done?.();
  }

  /** Animate to a view. Returns a promise that resolves when the move ends or is interrupted. */
  flyTo(cx, cy, scale, animate = true, duration = 550) {
    scale = clamp(scale, this.minScale, this.maxScale);
    this.stopAnim();
    if (!animate) {
      this.setView(cx, cy, scale);
      return Promise.resolve();
    }
    const [x0, y0] = this.center();
    const s0 = Math.log(this.scale);
    const s1 = Math.log(scale);
    const t0 = performance.now();
    this.anim = (t) => {
      const p = Math.min(1, (t - t0) / duration);
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      this.setView(x0 + (cx - x0) * e, y0 + (cy - y0) * e, Math.exp(s0 + (s1 - s0) * e));
      if (p >= 1) this.stopAnim();
    };
    this.invalidate();
    return new Promise((resolve) => { this.animDone = resolve; });
  }

  /** Zoom so the rectangle fills a comfortable part of the viewport. */
  focusRect(x, y, w, h, { maxScale = 64, animate = true, duration } = {}) {
    const v = this.viewport();
    const s = Math.min((v.w * 0.5) / w, (v.h * 0.5) / h, maxScale);
    return this.flyTo(x + w / 2, y + h / 2, Math.max(s, this.fitScale()), animate, duration);
  }

  invalidate() { this.dirty = true; }

  /** Re-read the colours after the page's design changed. */
  refreshTheme() {
    this.theme = readTheme();
    this.rings.clear(); // (drawn in the accent colour)
    this.invalidate();
  }

  // ------------------------------------------------------------- rendering

  loop() {
    const t = performance.now();
    if (this.anim) this.anim(t);
    if (this.highlight && !this.highlight.static) {
      if (t > this.highlight.until) this.highlight = null;
      this.dirty = true;
    }
    // Boats keep moving (not for visitors who prefer less motion), about 12 frames a second.
    if (this.map?.voyages && this.scale >= 1.2 && !this.reduceMotion && t - (this.boatFrame || 0) > 80 && this.boatsInView()) { this.boatFrame = t; this.dirty = true; }
    // The claimed pixels breathe over the map while they are single colours, about 15 frames a second.
    if (this.map && this.colormap && !this.reduceMotion && this.mosaicK() === 1 && t - (this.pulseFrame || 0) > 66) { this.pulseFrame = t; this.dirty = true; }
    if (this.marks?.lit?.length && t - (this.markFrame || 0) > 50) { this.markFrame = t; this.dirty = true; } // (they pulse)
    if (this.dirty) {
      this.dirty = false;
      this.draw(t);
    }
    this.onFrame?.(t);
    requestAnimationFrame(() => this.loop());
  }

  visibleCells() {
    const [gx0, gy0] = this.toGrid(0, 0);
    const [gx1, gy1] = this.toGrid(this.w, this.h);
    return {
      x0: clamp(Math.floor(gx0), 0, N), y0: clamp(Math.floor(gy0), 0, N),
      x1: clamp(Math.ceil(gx1), 0, N), y1: clamp(Math.ceil(gy1), 0, N),
    };
  }

  // Snap a grid coordinate to a device pixel so neighbouring tiles share edges.
  sx(gx) { return Math.round((this.ox + gx * this.scale) * this.dpr) / this.dpr; }
  sy(gy) { return Math.round((this.oy + gy * this.scale) * this.dpr) / this.dpr; }

  draw(t) {
    const { ctx, dpr, scale: s } = this, time = t;
    this.frame++;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const th = this.theme;
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, this.w, this.h);
    if (th.stars) {
      this.stars ??= ctx.createPattern(starTile(), 'repeat');
      ctx.fillStyle = this.stars;
      ctx.fillRect(0, 0, this.w, this.h);
    }

    const wx = this.sx(0), wy = this.sy(0), we = this.sx(N), he = this.sy(N);
    if (th.mat !== 'transparent') {
      // A mat and thin frame around the wall, like a framed print.
      const m = clamp((we - wx) * 0.03, 8, 28);
      ctx.fillStyle = th.mat;
      ctx.fillRect(wx - m, wy - m, we - wx + 2 * m, he - wy + 2 * m);
      ctx.strokeStyle = th.frame;
      ctx.lineWidth = 1;
      ctx.strokeRect(wx - m - 0.5, wy - m - 0.5, we - wx + 2 * m + 1, he - wy + 2 * m + 1);
    }
    ctx.fillStyle = th.wall;
    ctx.fillRect(wx, wy, we - wx, he - wy);
    if (th.mat === 'transparent') {
      ctx.strokeStyle = th.frame;
      ctx.lineWidth = 1;
      ctx.strokeRect(wx - 0.5, wy - 0.5, we - wx + 1, he - wy + 1);
    }

    const vis = this.visibleCells();
    if (vis.x1 <= vis.x0 || vis.y1 <= vis.y0) return;

    const visible = (img) => {
      ctx.imageSmoothingEnabled = s * dpr < 1;
      const w = vis.x1 - vis.x0, h = vis.y1 - vis.y0;
      ctx.drawImage(img, vis.x0, vis.y0, w, h,
        this.sx(vis.x0), this.sy(vis.y0), this.sx(vis.x1) - this.sx(vis.x0), this.sy(vis.y1) - this.sy(vis.y0));
    };
    if (this.map) {
      const { from, to, t } = this.mapLook;
      visible(this.mapImage(from));
      if (t > 0.002 && to !== from) {
        ctx.globalAlpha = t; // fading to the next look
        visible(this.mapImage(to));
        ctx.globalAlpha = 1;
      }
      // Lit windows after dark: the claimed pixels' glow on the map round them.
      const dark = this.darkness();
      if (dark > 0.2 && this.glowLayer) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55 * dark;
        ctx.imageSmoothingEnabled = true;
        const k = this.glowLayer.width / N, w = vis.x1 - vis.x0, h = vis.y1 - vis.y0;
        ctx.drawImage(this.glowLayer, vis.x0 * k, vis.y0 * k, w * k, h * k, this.sx(vis.x0), this.sy(vis.y0), this.sx(vis.x1) - this.sx(vis.x0), this.sy(vis.y1) - this.sy(vis.y0));
        ctx.restore();
      }
      this.drawBoats(this.reduceMotion ? 0 : time, vis);
      if (s >= 1.2) { // the bridges over them
        visible(this.deckImage(from));
        if (t > 0.002 && to !== from) { ctx.globalAlpha = t; visible(this.deckImage(to)); ctx.globalAlpha = 1; }
      }
      if (this.mapLabels) drawMapLabels(ctx, this, this.map, this.mapFont, t < 0.5 ? from : to); // photos cover them
      if (this.showClaimed) { // the map fades back, so the claimed pixels stand out
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = th.bg; // (the page round the wall, light by day and dark at night)
        ctx.fillRect(wx, wy, we - wx, he - wy);
        ctx.globalAlpha = 1;
      }
    }
    this.drawGrid(vis);
    if (this.colormap) {
      ctx.globalAlpha = this.claimedAlpha(time);
      visible(this.colormap);
      ctx.globalAlpha = 1;
    }

    if (this.mosaicK() !== 1) this.drawTiles(vis);
    this.drawMulti(vis);
    this.drawSaleShops(vis);
    if (this.showClaimed) this.drawClaimedOutline(vis, visible);
    this.drawRoute();
    this.drawSpotDim();
    this.drawReserved(vis);
    this.drawPreviews(vis);
    this.drawSelection(vis);
    this.drawHighlight(t);
    this.drawMarks(t);
    this.drawOverlays();
    this.effect?.(this.ctx, t); // e.g. the shared-link arrival animation (arrival.js)
    if (this.frame % 120 === 0) this.evictTiles();
  }

  drawGrid(vis) {
    const { ctx, scale: s } = this;
    const lines = (step, alpha) => {
      ctx.beginPath();
      const x0 = Math.ceil(vis.x0 / step) * step, y0 = Math.ceil(vis.y0 / step) * step;
      for (let x = x0; x <= vis.x1; x += step) { const px = this.sx(x) + 0.5; ctx.moveTo(px, this.sy(vis.y0)); ctx.lineTo(px, this.sy(vis.y1)); }
      for (let y = y0; y <= vis.y1; y += step) { const py = this.sy(y) + 0.5; ctx.moveTo(this.sx(vis.x0), py); ctx.lineTo(this.sx(vis.x1), py); }
      const [r, g, b] = this.theme.grid;
      ctx.strokeStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    if (s >= 10) lines(1, Math.min(0.09, (s - 10) / 120 + 0.04));
    else if (s >= 1.2) lines(10, 0.045);
    lines(100, 0.07);
  }

  /**
   * Mosaic blocks per wall pixel side at the current zoom: 1 = average colour only
   * (the colormap already shows that), 0 = the full photo. k grows with the square
   * of the zoom, so the photo dissolves in over a short zoom range.
   */
  mosaicK() {
    const B = blocksAcross(this.scale, 1);
    if (B === 0) return 0;
    if (B < 1.5) return 1;
    return 2 ** Math.floor(Math.log2(B)); // powers of two, so tile mosaics can be cached
  }

  /**
   * Draw a whole photo covering w x h wall pixels as a mosaic of B blocks across its
   * long side (0 = sharp). Neighbouring block counts are cross-faded, so zooming
   * sharpens it smoothly instead of in steps.
   */
  drawWhole(img, w, h, B, dx, dy, dw, dh) {
    const { ctx } = this;
    if (B === 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, dx, dy, dw, dh);
      return;
    }
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const grid = (n) => (w >= h
      ? [Math.min(iw, n), Math.max(1, Math.min(ih, Math.round((n * h) / w)))]
      : [Math.max(1, Math.min(iw, Math.round((n * w) / h))), Math.min(ih, n)]);
    const b0 = Math.floor(B), a = B - b0;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(mosaicOf(img, ...grid(b0), 1), dx, dy, dw, dh);
    if (a > 0.02) {
      ctx.globalAlpha = a;
      ctx.drawImage(mosaicOf(img, ...grid(b0 + 1), 1), dx, dy, dw, dh);
      ctx.globalAlpha = 1;
    }
  }

  /** The display photo of a block (loaded on demand, for its whole-photo mosaic). */
  media(url) {
    let m = this.mediaCache.get(url);
    if (!m) {
      m = { img: null };
      const img = new Image();
      img.onload = () => { m.img = img; this.invalidate(); };
      img.src = url;
      this.mediaCache.set(url, m);
      if (this.mediaCache.size > MAX_MEDIA) this.mediaCache.delete(this.mediaCache.keys().next().value);
    }
    return m;
  }

  /**
   * Photos covering several pixels sharpen as a whole: draw each visible block at the
   * level its own on-screen size calls for (the tile pass below used the single-pixel level).
   */
  drawMulti(vis) {
    const kCell = this.mosaicK(); // what the tile pass drew per wall pixel
    if (kCell === 0) return;      // already sharp everywhere
    const { ctx } = this;
    for (const [x, y, w, h, url, shop] of this.multi) {
      if (x + w <= vis.x0 || x >= vis.x1 || y + h <= vis.y0 || y >= vis.y1) continue;
      if (shop != null && !this.map) continue; // (a shop's photo waits for the map, to keep to the shop)
      const cells = Math.max(w, h);
      const B = blocksAcross(cells * this.scale, cells);
      if (B !== 0 && B / cells <= kCell) continue; // the tile pass already shows this much detail
      const dx = this.sx(x), dy = this.sy(y), dw = this.sx(x + w) - dx, dh = this.sy(y + h) - dy;
      if (B === 0) {
        // Sharp: the wall's own tiles have the best resolution at every zoom.
        const sub = { x0: Math.max(vis.x0, x), y0: Math.max(vis.y0, y), x1: Math.min(vis.x1, x + w), y1: Math.min(vis.y1, y + h) };
        ctx.save();
        if (shop != null) this.clipShop(shop); else { ctx.beginPath(); ctx.rect(dx, dy, dw, dh); ctx.clip(); }
        this.drawTiles(sub, 0);
        ctx.restore();
      } else {
        const m = this.media(url);
        if (!m.img) continue;
        ctx.save();
        if (shop != null) this.clipShop(shop);
        this.drawWhole(m.img, w, h, B, dx, dy, dw, dh);
        ctx.restore();
      }
    }
  }

  /** Draw img covering cols x rows wall pixels at (dx, dy, dw, dh) with the pixel effect k. */
  drawPixelated(img, cols, rows, k, dx, dy, dw, dh) {
    const { ctx } = this;
    if (k === 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, dx, dy, dw, dh);
    } else {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mosaicOf(img, cols, rows, Math.min(k, Math.floor(img.width / cols))), dx, dy, dw, dh);
    }
  }

  tileLevel() {
    return clamp(Math.ceil(Math.log2(this.scale * this.dpr) - 0.1), MIN_LEVEL, MAX_LEVEL);
  }

  drawTiles(vis, k = this.mosaicK()) {
    const L = this.tileLevel();
    const n = TILE >> L;
    const tx0 = Math.floor(vis.x0 / n), tx1 = Math.floor((vis.x1 - 1) / n);
    const ty0 = Math.floor(vis.y0 / n), ty1 = Math.floor((vis.y1 - 1) / n);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const v = this.blocks.get(((tx * n) >> 5) * 1000 + ((ty * n) >> 5));
        if (!v || !this.tileHasContent(L, tx, ty)) continue;
        const dx = this.sx(tx * n), dy = this.sy(ty * n);
        const dw = this.sx((tx + 1) * n) - dx, dh = this.sy((ty + 1) * n) - dy;
        const t = this.tile(L, tx, ty, v);
        const img = t.img || t.prev;
        if (img) this.drawPixelated(img, n, n, k, dx, dy, dw, dh);
        else if (k === 0) this.drawFallback(L, tx, ty, dx, dy, dw, dh); // mosaics wait for their tile
      }
    }
  }

  /** True if any claimed pixel lies inside this tile (avoids requesting empty tiles). */
  tileHasContent(L, tx, ty) {
    const key = `${L}/${tx}/${ty}`;
    let has = this.contentCache.get(key);
    if (has !== undefined) return has;
    const n = TILE >> L;
    const x0 = tx * n, y0 = ty * n, x1 = Math.min(N, x0 + n), y1 = Math.min(N, y0 + n);
    has = false;
    for (let y = y0; y < y1 && !has; y++) {
      const row = y * N;
      for (let x = x0; x < x1; x++) if (this.claimed[row + x]) { has = true; break; }
    }
    if (this.contentCache.size > 50000) this.contentCache.clear();
    this.contentCache.set(key, has);
    return has;
  }

  drawFallback(L, tx, ty, dx, dy, dw, dh) {
    for (let k = 1; L - k >= MIN_LEVEL; k++) {
      const p = this.tiles.get(`${L - k}/${tx >> k}/${ty >> k}`);
      const img = p && (p.img || p.prev);
      if (!img) continue;
      const sub = TILE >> k;
      const sxp = (tx & ((1 << k) - 1)) * sub, syp = (ty & ((1 << k) - 1)) * sub;
      this.ctx.drawImage(img, sxp, syp, sub, sub, dx, dy, dw, dh);
      return;
    }
  }

  tile(L, tx, ty, v) {
    const key = `${L}/${tx}/${ty}`;
    let t = this.tiles.get(key);
    if (t && t.v === v) {
      t.used = this.frame;
      if (t.state === 'idle') this.loadTile(t, key);
      return t;
    }
    const prev = t ? t.img || t.prev : null;
    t = { v, state: 'idle', img: null, prev, used: this.frame };
    this.tiles.set(key, t);
    this.loadTile(t, key);
    return t;
  }

  loadTile(t, key) {
    if (this.inflight >= MAX_INFLIGHT) return; // try again next frame
    t.state = 'loading';
    this.inflight++;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      this.inflight--;
      if (this.tiles.get(key) !== t) return;
      t.img = img;
      t.prev = null;
      t.state = 'ok';
      this.invalidate();
    };
    img.onerror = () => {
      this.inflight--;
      t.state = 'missing';
      t.prev = null;
      this.invalidate();
    };
    const [L, tx, ty] = key.split('/');
    img.src = `/tiles/${L}/${ty}/${tx}.webp?v=${t.v}`;
  }

  evictTiles() {
    if (this.tiles.size <= MAX_CACHED_TILES) return;
    const entries = [...this.tiles.entries()].filter(([, t]) => t.state !== 'loading').sort((a, b) => a[1].used - b[1].used);
    for (const [key] of entries.slice(0, this.tiles.size - MAX_CACHED_TILES * 0.8)) this.tiles.delete(key);
  }

  /** The shops for sale and taken: [[shop, name, category, url, 'live' | 'reserved', colour, upload id], …] (from /api/state). */
  setOwners(list) {
    this.owners = new Map((list || []).map((o) => [o[0], { status: o[4], name: o[1], category: o[2], url: o[3], color: o[5] || SHOP_GREEN, upload: o[6], featured: !!o[7] }]));
    this.invalidate();
  }

  /** How far claimed shop `id` is seen ('grand' | 'shop' | 'stall': tiers.js reachOf), or null. */
  reachOfShop(id) {
    const o = this.owners?.get(id), sh = o?.status === 'live' && this.map?.saleShops().get(id);
    return sh ? reachOf(sh.cells.length, o.featured) : null;
  }

  /**
   * Where a claimed shop's pin is on screen, at this zoom: { x, y, r } — over the middle of
   * the shop while it is small on screen, then on its top-left corner, out of its photo's way.
   */
  pinOf(sh, reach = 'shop') {
    const s = this.scale, r = Math.min(11, Math.max(6, 4 + s * 1.2)) * REACH[reach].big;
    return sh.w * s < 5 * r ? { x: this.sx(sh.x + sh.w / 2), y: this.sy(sh.y + sh.h / 2), r } : { x: this.sx(sh.x - 0.5), y: this.sy(sh.y - 0.5), r };
  }

  /** The claimed shop whose pin is at screen point (px, py), or -1. */
  shopPinAt(px, py) {
    if (!this.map) return -1;
    let best = -1, bd = Infinity;
    for (const [id, o] of this.owners || []) {
      const sh = o.status === 'live' && this.map.saleShops().get(id), reach = sh && this.reachOfShop(id);
      if (!sh || this.scale < REACH[reach].pin) continue;
      const p = this.pinOf(sh, reach), d = (px - p.x) ** 2 + (py - p.y) ** 2;
      if (d <= (p.r + 3) ** 2 && d < bd) { best = id; bd = d; }
    }
    return best;
  }

  /**
   * The shops for sale, marked as they stand: for sale, gold inside and round the walls;
   * being paid for, grey; claimed, walls in its owner's colour round the photo inside
   * (glowing after dark, like a lit sign), and a pin with its icon and its name, from
   * further out than the map's own labels (which its photo covers): the further, the grander
   * (REACH). Names that would overlap one already drawn are left out, the grandest drawn first.
   */
  drawSaleShops(vis) {
    if (!this.map) return;
    const { ctx } = this, s = this.scale, named = [], dark = this.darkness();
    for (const sh of this.map.saleShops().values()) {
      if (sh.x + sh.w < vis.x0 - 2 || sh.x > vis.x1 + 1 || sh.y + sh.h < vis.y0 - 2 || sh.y > vis.y1 + 4) continue;
      const o = this.owners?.get(sh.id), [inside, wall] = SALE_LOOK[o?.status || 'sale'];
      if (inside) this.fillCells(vis, sh.cells, inside);
      if (o?.status === 'live') {
        if (dark > 0.2) { // its sign lit: a glow round the shop in its colour
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, dark * 1.1);
          ctx.shadowColor = o.color; ctx.shadowBlur = Math.min(28, 6 + s * 2.5);
          ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(1.5, s * 0.6);
          ctx.strokeRect(this.sx(sh.x - 0.5), this.sy(sh.y - 0.5), this.sx(sh.x + sh.w + 0.5) - this.sx(sh.x - 0.5), this.sy(sh.y + sh.h + 0.5) - this.sy(sh.y - 0.5));
          ctx.restore();
        }
        this.fillCells(vis, sh.walls, o.color);
        const reach = reachOf(sh.cells.length, o.featured);
        if (o.name && s >= REACH[reach].pin) named.push([sh, o, reach]);
      } else this.fillCells(vis, sh.walls, wall);
    }
    if (!named.length) return;
    named.sort((a, b) => TIERS[b[2]].rank - TIERS[a[2]].rank); // (the grandest first: their names win any overlap)
    const st = STYLES[this.mapLook?.to || 'day'] || STYLES.day, taken = [];
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'; ctx.lineWidth = 3;
    for (const [sh, o, reach] of named) {
      const p = this.pinOf(sh, reach), icon = SHOP_CATEGORIES[o.category]?.[1] || 'shop';
      if (dark > 0.2) { ctx.shadowColor = o.color; ctx.shadowBlur = 10 * dark; }
      drawIcon(ctx, st, icon, p.x, p.y, p.r, 1, { bg: o.color, ring: 'rgba(255, 255, 255, 0.95)', fg: inkOn(o.color) });
      ctx.shadowBlur = 0;
      if (s < REACH[reach].name) continue;
      const size = Math.round(Math.min(13, 8 + s * 0.3) * (reach === 'grand' ? 1.15 : 1));
      ctx.font = `${reach === 'grand' ? 700 : 600} ${size}px ${this.mapFont}`;
      const small = sh.w * s < 5 * p.r, x = small ? p.x : this.sx(sh.x + sh.w / 2), y = small ? p.y + p.r + 3 : this.sy(sh.y + sh.h + 1) + 3;
      const w = ctx.measureText(o.name).width, box = [x - w / 2 - 2, y, x + w / 2 + 2, y + size + 2];
      if (taken.some((b) => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) continue;
      taken.push(box);
      ctx.strokeStyle = st.halo;
      ctx.strokeText(o.name, x, y);
      if (dark > 0.2) { ctx.shadowColor = o.color; ctx.shadowBlur = 8 * dark; }
      ctx.fillStyle = st.text;
      ctx.fillText(o.name, x, y);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  fillCells(vis, cells, style) {
    const { ctx } = this;
    ctx.fillStyle = style;
    for (const idx of cells) {
      const x = idx % N, y = (idx / N) | 0;
      if (x < vis.x0 - 1 || x > vis.x1 || y < vis.y0 - 1 || y > vis.y1) continue;
      const dx = this.sx(x), dy = this.sy(y);
      ctx.fillRect(dx, dy, Math.max(this.sx(x + 1) - dx, 1 / this.dpr), Math.max(this.sy(y + 1) - dy, 1 / this.dpr));
    }
  }

  drawReserved(vis) {
    if (!this.reservedRects.length) return;
    const { ctx } = this;
    ctx.fillStyle = 'rgba(150, 150, 170, 0.45)';
    for (const [x, y, w, h] of this.reservedRects) {
      if (x + w < vis.x0 || x > vis.x1 || y + h < vis.y0 || y > vis.y1) continue;
      const dx = this.sx(x), dy = this.sy(y);
      ctx.fillRect(dx, dy, Math.max(this.sx(x + w) - dx, 1), Math.max(this.sy(y + h) - dy, 1));
    }
  }

  drawPreviews(vis) {
    for (const [idx, img] of this.previews.pixels) {
      if (!this.selection.has(idx)) continue;
      const x = idx % N, y = (idx / N) | 0;
      if (x < vis.x0 - 1 || x > vis.x1 || y < vis.y0 - 1 || y > vis.y1) continue;
      const dx = this.sx(x), dy = this.sy(y);
      this.drawWhole(img, 1, 1, blocksAcross(this.scale, 1), dx, dy, Math.max(this.sx(x + 1) - dx, 1), Math.max(this.sy(y + 1) - dy, 1));
    }
    const b = this.previews.block;
    if (!b) return;
    const dx = this.sx(b.x), dy = this.sy(b.y);
    const cells = Math.max(b.w, b.h);
    this.ctx.save();
    if (b.shop != null && this.map) this.clipShop(b.shop);
    this.drawWhole(b.img, b.w, b.h, blocksAcross(cells * this.scale, cells), dx, dy, this.sx(b.x + b.w) - dx, this.sy(b.y + b.h) - dy);
    this.ctx.restore();
  }

  /** Clip to shop `id`'s pixels (row by row: a shop is no rectangle), or with `outside` to all but them. */
  clipShop(id, outside = false) {
    let runs = this.shopRuns?.get(id);
    if (!runs) {
      runs = [];
      for (const idx of this.map.shopCells(id)) {
        const x = idx % N, y = (idx / N) | 0, last = runs[runs.length - 1];
        if (last && last[1] === y && last[0] + last[2] === x) last[2]++; else runs.push([x, y, 1]);
      }
      (this.shopRuns ??= new Map()).set(id, runs);
    }
    const { ctx } = this;
    ctx.beginPath();
    if (outside) ctx.rect(0, 0, this.w, this.h);
    for (const [x, y, w] of runs) ctx.rect(this.sx(x), this.sy(y), this.sx(x + w) - this.sx(x), this.sy(y + 1) - this.sy(y));
    ctx.clip(outside ? 'evenodd' : 'nonzero');
  }

  drawSelection(vis) {
    if (!this.selection.size) return;
    const { ctx } = this;
    const unpreviewed = [];
    for (const idx of this.selection) {
      if (!this.previews.pixels.has(idx) && !this.previews.block) unpreviewed.push(idx);
    }
    this.fillCells(vis, unpreviewed, this.theme.accent(0.55));

    if (this.scale >= 6 && !this.previews.block) {
      ctx.strokeStyle = this.theme.accent(0.95);
      ctx.lineWidth = Math.max(1, Math.min(3, this.scale / 16));
      for (const idx of this.selection) {
        const x = idx % N, y = (idx / N) | 0;
        if (x < vis.x0 - 1 || x > vis.x1 || y < vis.y0 - 1 || y > vis.y1) continue;
        const dx = this.sx(x), dy = this.sy(y);
        ctx.strokeRect(dx + 0.5, dy + 0.5, this.sx(x + 1) - dx - 1, this.sy(y + 1) - dy - 1);
      }
    }

    const box = this.selectionBox;
    if (box) {
      const pad = 3;
      const dx = this.sx(box.x) - pad, dy = this.sy(box.y) - pad;
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = this.theme.accent(0.9);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(dx, dy, this.sx(box.x + box.w) - dx + pad, this.sy(box.y + box.h) - dy + pad);
      ctx.setLineDash([]);
    }
  }

  drawHighlight(t) {
    if (!this.highlight) return;
    const { ctx } = this;
    const pulse = this.highlight.static ? 0.4 : 0.5 + 0.5 * Math.sin(t / 180);
    ctx.strokeStyle = this.theme.accent(0.5 + 0.5 * pulse);
    ctx.lineWidth = 2 + pulse * 2;
    for (const [x, y, w, h] of this.highlight.rects) {
      const pad = 4 + pulse * 4;
      const dx = this.sx(x) - pad, dy = this.sy(y) - pad;
      ctx.strokeRect(dx, dy, this.sx(x + w) - dx + pad, this.sy(y + h) - dy + pad);
    }
  }

  /**
   * The search's places: a dot at each listed, and those picked (a place, or all of a group)
   * lit up over their whole areas, pulsing, each ringed so it can be found from afar (when
   * there are not too many).
   */
  drawMarks(t) {
    const mk = this.marks;
    if (!mk) return;
    const { ctx, scale: s } = this, vis = this.visibleCells(), lit = mk.lit || [];
    ctx.save();
    if (lit.length) {
      const pulse = this.reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t / 260);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 0.35 + 0.3 * pulse;
      for (const a of lit) ctx.drawImage(a.canvas, this.sx(a.x0), this.sy(a.y0), a.canvas.width * s, a.canvas.height * s);
      ctx.globalAlpha = 1;
      ctx.lineWidth = lit.length > 1 ? 2 : 3; ctx.strokeStyle = this.theme.accent(0.9);
      if (lit.length <= 40) {
        for (const a of lit) {
          const r = Math.max(lit.length > 1 ? 9 : 14, Math.min(40, Math.max(a.canvas.width, a.canvas.height) * s * 0.6)) + pulse * (lit.length > 1 ? 3 : 6);
          ctx.beginPath(); ctx.arc(this.sx(a.x), this.sy(a.y), r, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    ctx.fillStyle = this.theme.accent(0.95);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.5;
    for (const [x, y] of mk.dots) {
      if (x < vis.x0 - 5 || x > vis.x1 + 5 || y < vis.y0 - 5 || y > vis.y1 + 5) continue;
      ctx.beginPath(); ctx.arc(this.sx(x), this.sy(y), 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  drawOverlays() {
    const { ctx } = this;
    if (this.dragRect) {
      const r = this.normRect(this.dragRect);
      const dx = this.sx(r.x), dy = this.sy(r.y);
      const dw = this.sx(r.x + r.w) - dx, dh = this.sy(r.y + r.h) - dy;
      ctx.fillStyle = this.theme.accent(0.18);
      ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeStyle = this.theme.accent();
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(dx + 0.5, dy + 0.5, dw - 1, dh - 1);
      ctx.setLineDash([]);
      const label = `${r.w} × ${r.h}`;
      ctx.font = '600 12px ui-monospace, Menlo, monospace';
      const tw = ctx.measureText(label).width + 12;
      ctx.fillStyle = this.theme.label;
      ctx.fillRect(dx, dy - 24, tw, 20);
      ctx.fillStyle = this.theme.accent();
      ctx.fillText(label, dx + 6, dy - 10);
    }
    if (this.hover && this.scale >= 3 && !this.dragRect) {
      const [x, y] = this.hover;
      const dx = this.sx(x), dy = this.sy(y);
      const st = this.status(x, y);
      ctx.strokeStyle = this.claimMode && this.tool === 'select'
        ? (st === 'free' ? '#4ade80' : '#ff6b6b')
        : this.theme.text;
      ctx.lineWidth = Math.max(1.5, Math.min(3, this.scale / 12));
      ctx.strokeRect(dx, dy, this.sx(x + 1) - dx, this.sy(y + 1) - dy);
    }
  }

  normRect(r) {
    const x = Math.min(r.x0, r.x1), y = Math.min(r.y0, r.y1);
    return { x, y, w: Math.abs(r.x1 - r.x0) + 1, h: Math.abs(r.y1 - r.y0) + 1 };
  }

  flash(rects, ms = 6000) {
    this.highlight = { rects, until: performance.now() + ms };
  }

  // ------------------------------------------------------------- input

  get selecting() {
    return this.claimMode && this.tool === 'select' && !this.spaceHeld;
  }

  updateCursor() {
    const c = this.canvas.classList;
    c.toggle('selecting', this.selecting && !this.gesture);
    c.toggle('dragging', this.gesture === 'pan' || this.gesture === 'pinch');
    const pointing = !this.selecting && this.hover && this.scale >= 4 &&
      this.status(...this.hover) === 'claimed';
    c.toggle('pointing', !!pointing && !this.gesture);
  }

  bindEvents() {
    const cv = this.canvas;
    window.addEventListener('resize', () => {
      const [cx, cy] = this.center();
      const s = this.scale;
      this.resize();
      this.setView(cx, cy, s);
    });

    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.onInteract();
      this.stopAnim();
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      const dy = e.deltaY * unit;
      const factor = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018));
      this.zoomAt(e.clientX, e.clientY, factor);
    }, { passive: false });

    cv.addEventListener('pointerdown', (e) => {
      this.onInteract();
      cv.setPointerCapture(e.pointerId);
      this.stopAnim();
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.dragRect = null;
        this.gesture = 'pinch';
        this.pinch = {
          d: Math.hypot(a.x - b.x, a.y - b.y) || 1,
          cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2,
          scale: this.scale, ox: this.ox, oy: this.oy,
        };
      } else if (this.pointers.size === 1) {
        const panButton = e.button === 1 || e.button === 2;
        this.start = { x: e.clientX, y: e.clientY, ox: this.ox, oy: this.oy, cell: this.cellAt(e.clientX, e.clientY) };
        this.gesture = !panButton && this.selecting ? 'select?' : 'pan?';
      }
      this.updateCursor();
    });

    cv.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' || !this.pointers.size) {
        const cell = this.cellAt(e.clientX, e.clientY);
        const key = cell ? cell[0] * N + cell[1] : -1;
        const prev = this.hover ? this.hover[0] * N + this.hover[1] : -1;
        if (key !== prev) {
          this.hover = cell;
          this.onHover(cell);
          this.invalidate();
        }
      }
      if (!this.pointers.has(e.pointerId)) { this.updateCursor(); return; }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.gesture === 'pinch' && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const p = this.pinch;
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const s = clamp(p.scale * (d / p.d), this.minScale, this.maxScale);
        const gx = (p.cx - p.ox) / p.scale, gy = (p.cy - p.oy) / p.scale;
        this.scale = s;
        this.ox = cx - gx * s;
        this.oy = cy - gy * s;
        this.clampPan();
        this.invalidate();
        this.onViewChange();
        return;
      }

      const dx = e.clientX - this.start.x, dy = e.clientY - this.start.y;
      const moved = Math.hypot(dx, dy) > 4;
      if (this.gesture === 'pan?' && moved) this.gesture = 'pan';
      if (this.gesture === 'select?' && moved) this.gesture = 'select';

      if (this.gesture === 'pan') {
        this.ox = this.start.ox + dx;
        this.oy = this.start.oy + dy;
        this.clampPan();
        this.invalidate();
        this.onViewChange();
      } else if (this.gesture === 'select' && this.start.cell) {
        const [gx, gy] = this.toGrid(e.clientX, e.clientY);
        this.dragRect = {
          x0: this.start.cell[0], y0: this.start.cell[1],
          x1: clamp(Math.floor(gx), 0, N - 1), y1: clamp(Math.floor(gy), 0, N - 1),
        };
        this.invalidate();
      }
      this.updateCursor();
    });

    const end = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.delete(e.pointerId);
      if (this.gesture === 'pinch') {
        if (this.pointers.size === 0) this.gesture = null;
        else {
          // Continue as a pan with the remaining finger.
          const [p] = [...this.pointers.values()];
          this.start = { x: p.x, y: p.y, ox: this.ox, oy: this.oy, cell: null };
          this.gesture = 'pan';
        }
      } else if (this.pointers.size === 0) {
        if ((this.gesture === 'pan?' || this.gesture === 'select?') && e.type === 'pointerup') {
          const cell = this.cellAt(e.clientX, e.clientY);
          this.onCellClick(cell, { x: e.clientX, y: e.clientY, selecting: this.selecting, shift: e.shiftKey });
        } else if (this.gesture === 'select' && this.dragRect) {
          this.onRectSelect(this.normRect(this.dragRect), { shift: e.shiftKey });
        }
        this.dragRect = null;
        this.gesture = null;
      }
      this.invalidate();
      this.updateCursor();
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && !this.pointers.size && this.hover) {
        this.hover = null;
        this.onHover(null);
        this.invalidate();
      }
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input, textarea, select, dialog')) return;
      if (e.code === 'Space') { this.spaceHeld = true; this.updateCursor(); e.preventDefault(); return; }
      const step = 80;
      const k = {
        '+': () => this.zoomBy(2), '=': () => this.zoomBy(2), '-': () => this.zoomBy(0.5), '_': () => this.zoomBy(0.5),
        '0': () => this.fit(),
        ArrowLeft: () => { this.ox += step; }, ArrowRight: () => { this.ox -= step; },
        ArrowUp: () => { this.oy += step; }, ArrowDown: () => { this.oy -= step; },
      }[e.key];
      if (k) {
        e.preventDefault();
        this.onInteract();
        k();
        this.clampPan();
        this.invalidate();
        this.onViewChange();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') { this.spaceHeld = false; this.updateCursor(); }
    });
  }
}
