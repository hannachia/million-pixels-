// Animated "how to claim" demos shown in the claim panel until the visitor selects
// pixels. ClaimDemo: a miniature wall where a cursor selects a block, a photo lands on it
// and de-pixelates (the same effect as the real wall), a note is typed and the block is
// paid for and goes live. ShopDemo: a cursor clicks a shop for sale (gold) on a miniature
// medina, names it, a photo fills it inside its walls, and once paid for its walls turn
// green under its name. Each one's step list follows along and can be clicked.
import { money } from './util.js';
import { mosaicOf } from './viewer.js';

const COLS = 18, ROWS = 9;
const BLOCK = { x: 7, y: 3, w: 5, h: 4 };
const NOTE = 'Hello from Copenhagen!';
const C = {
  wall: '#000', grid: 'rgba(255,255,255,0.08)', accent: '#d6b04c', ok: '#4ade80',
  text: '#f2f2f5', muted: '#9a9aa8', bubble: 'rgba(28,28,34,0.96)', border: 'rgba(255,255,255,0.18)',
};
const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// Timeline (ms). Each step starts where the previous one ends.
const T = {
  enter: [0, 700], press: [700, 900], drag: [900, 2200],                       // 1. pick
  fly: [2900, 3700], reveal: [3700, 5300],                                     // 2. photo
  bubble: [5900, 6200], type: [6200, 7600],                                    // 3. note
  tally: [8200, 8500], toPay: [8500, 9200], click: [9200, 9400], live: [9400, 10200], // 4. pay
  end: 12000,
};
const STEPS = [0, 2900, 5900, 8200];
const STILL = [2600, 5600, 7900, 11500]; // a representative moment of each step (reduced motion)

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const prog = ([a, b], t) => clamp01((t - a) / (b - a));
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const lerp = (a, b, p) => a + (b - a) * p;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A small generated landscape photo (5:4, the block's shape). */
function makePhoto() {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 256;
  const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#5b3fd6'); sky.addColorStop(0.55, '#ff8a5c'); sky.addColorStop(1, '#ffd27a');
  x.fillStyle = sky; x.fillRect(0, 0, 320, 256);
  x.fillStyle = '#fff3c4'; x.beginPath(); x.arc(225, 105, 30, 0, Math.PI * 2); x.fill();
  const ridge = (base, amp, color, seed) => {
    x.fillStyle = color; x.beginPath(); x.moveTo(0, 256);
    for (let i = 0; i <= 16; i++) x.lineTo(i * 20, base - amp * Math.abs(Math.sin(i * 0.9 + seed)) - (i % 3) * 4);
    x.lineTo(320, 256); x.fill();
  };
  ridge(175, 55, '#7a3e6e', 0.3); ridge(205, 40, '#4b2a55', 1.7); ridge(235, 25, '#251a33', 2.9);
  return c;
}

/** Fixed pseudo-random "already claimed" pixels around the demo block. */
function makeClaimed() {
  const palette = ['#e8735a', '#5aa9e8', '#8bd17c', '#c78bd1', '#e8c65a', '#5ad1c2', '#d15a8b'];
  const cells = [];
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const inBlock = x >= BLOCK.x - 1 && x < BLOCK.x + BLOCK.w + 1 && y >= BLOCK.y - 1 && y < BLOCK.y + BLOCK.h + 1;
      if (!inBlock && rnd() < 0.16) cells.push([x, y, palette[Math.floor(rnd() * palette.length)]]);
    }
  }
  return cells;
}

export class ClaimDemo {
  /**
   * @param canvas   the stage
   * @param stepsEl  <ol> whose <li> items are highlighted as the demo runs (clickable)
   * @param getPrice () => { priceCents, currency }
   */
  constructor(canvas, stepsEl, getPrice) {
    this.canvas = canvas;
    this.timeline = { end: T.end, steps: STEPS, still: STILL }; // (when each step starts, a still of each, and the loop's length)
    this.steps = [...stepsEl.querySelectorAll('li')];
    this.getPrice = getPrice;
    this.photo = makePhoto();
    this.claimed = makeClaimed();
    this.active = false;
    this.t0 = 0;
    this.raf = 0;
    this.steps.forEach((li, i) => {
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      const go = () => this.jumpTo(i);
      li.addEventListener('click', go);
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  /** Run only while it is visible: the panel is open and nothing is selected yet. */
  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    cancelAnimationFrame(this.raf);
    if (on) {
      this.t0 = performance.now();
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }
  }

  jumpTo(i) {
    this.t0 = performance.now() - (reducedMotion() ? i * 3500 : this.timeline.steps[i]);
  }

  frame(now) {
    if (!this.active) return;
    const { end, steps, still } = this.timeline;
    let t;
    if (reducedMotion()) {
      const i = Math.floor((now - this.t0) / 3500) % steps.length;
      t = still[i];
    } else {
      t = (now - this.t0) % end;
    }
    this.draw(t);
    const step = steps.reduce((acc, s, i) => (t >= s ? i : acc), 0);
    this.steps.forEach((li, i) => li.classList.toggle('active', i === step));
    this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  // ------------------------------------------------------------ drawing

  draw(t) {
    const cv = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Fade the whole scene in and out around the loop point.
    ctx.globalAlpha = reducedMotion() ? 1 : Math.min(clamp01(t / 300), clamp01((T.end - t) / 400));

    const cell = Math.floor(Math.min((W - 16) / COLS, (H - 16) / ROWS));
    const gw = cell * COLS, gh = cell * ROWS;
    const ox = Math.round((W - gw) / 2), oy = Math.round((H - gh) / 2);
    const at = (x, y) => [ox + x * cell, oy + y * cell];
    const bx = ox + BLOCK.x * cell, by = oy + BLOCK.y * cell, bw = BLOCK.w * cell, bh = BLOCK.h * cell;

    // The mini wall.
    ctx.fillStyle = C.wall;
    roundRect(ctx, ox - 1, oy - 1, gw + 2, gh + 2, 4); ctx.fill();
    for (const [x, y, color] of this.claimed) {
      const [px, py] = at(x, y);
      ctx.fillStyle = color; ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
    }
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= COLS; x++) { ctx.moveTo(ox + x * cell + 0.5, oy); ctx.lineTo(ox + x * cell + 0.5, oy + gh); }
    for (let y = 0; y <= ROWS; y++) { ctx.moveTo(ox, oy + y * cell + 0.5); ctx.lineTo(ox + gw, oy + y * cell + 0.5); }
    ctx.stroke();

    // 1. Selection grows while dragging.
    const d = ease(prog(T.drag, t));
    const sw = t < T.press[1] ? (t >= T.press[0] ? 1 : 0) : Math.max(1, Math.round(lerp(1, BLOCK.w, d)));
    const sh = t < T.press[1] ? (t >= T.press[0] ? 1 : 0) : Math.max(1, Math.round(lerp(1, BLOCK.h, d)));
    const live = prog(T.live, t);
    const photoIn = t >= T.fly[1];
    if (sw && !photoIn) {
      ctx.fillStyle = 'rgba(214,176,76,0.28)';
      ctx.fillRect(bx, by, sw * cell, sh * cell);
    }

    // 2. The photo lands as average colours, then de-pixelates.
    if (photoIn) {
      const r = ease(prog(T.reveal, t));
      this.drawPhoto(ctx, bx, by, bw, bh, r);
    }
    if (sw) {
      ctx.strokeStyle = live > 0 ? `rgba(74,222,128,${0.6 + 0.4 * live})` : C.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx - 1, by - 1, (photoIn ? BLOCK.w : sw) * cell + 2, (photoIn ? BLOCK.h : sh) * cell + 2);
    }

    // The photo card flying in from the right.
    if (t >= T.fly[0] && t < T.fly[1]) {
      const p = ease(prog(T.fly, t));
      const cw = lerp(bw * 1.25, bw, p), ch = lerp(bh * 1.25, bh, p);
      const cx = lerp(W - cw - 8, bx, p), cy = lerp(H - ch - 6, by, p);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 16;
      ctx.drawImage(this.photo, cx, cy, cw, ch);
      ctx.restore();
    }

    // Status pill (top left).
    const n = BLOCK.w * BLOCK.h;
    const label = t < T.drag[0] ? 'Black pixels are free'
      : t < T.fly[0] ? `${sw * sh} pixel${sw * sh === 1 ? '' : 's'} selected`
      : t < T.bubble[0] ? 'Photo spread across the block'
      : t < T.type[1] ? 'Writing a note…'
      : t < T.tally[0] ? 'Note added'
      : live > 0 ? 'Live on the wall!' : 'Checkout';
    this.pill(ctx, 8, 8, label, live > 0 ? C.ok : C.accent);

    // 3. Note bubble above the block, typed out.
    if (t >= T.bubble[0] && t < T.tally[0] + 600) {
      const a = Math.min(prog(T.bubble, t), clamp01((T.tally[0] + 600 - t) / 300));
      const chars = Math.round(NOTE.length * prog(T.type, t));
      const caret = t < T.type[1] && Math.floor(t / 300) % 2 ? '|' : '';
      this.bubble(ctx, bx + bw / 2, by - 8, `“${NOTE.slice(0, chars)}${caret}”`, a);
    }

    // 4. Price tally and the Pay button.
    let payBtn = null;
    if (t >= T.tally[0]) {
      const a = prog(T.tally, t);
      const { priceCents = 100, currency = 'usd' } = this.getPrice() || {};
      const text = `${n} pixels × ${money(priceCents, currency)} = ${money(n * priceCents, currency)}`;
      ctx.font = `600 12px ${FONT}`;
      const tw = ctx.measureText(text).width;
      const btnW = 58, h = 28, w = tw + btnW + 26;
      const x = Math.round(W / 2 - w / 2), y = Math.round(H - h - 8);
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.fillStyle = C.bubble; ctx.strokeStyle = C.border; roundRect(ctx, x, y, w, h, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.text; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 10, y + h / 2 + 0.5);
      const paid = t >= T.click[1];
      const pressed = t >= T.click[0] && t < T.click[1];
      payBtn = { x: x + w - btnW - 5, y: y + 4, w: btnW, h: h - 8 };
      ctx.fillStyle = paid ? C.ok : C.accent;
      roundRect(ctx, payBtn.x, payBtn.y + (pressed ? 1 : 0), btnW, h - 8, 6); ctx.fill();
      ctx.fillStyle = '#1a1400'; ctx.textAlign = 'center';
      ctx.fillText(paid ? 'Paid ✓' : 'Pay', payBtn.x + btnW / 2, y + h / 2 + 0.5 + (pressed ? 1 : 0));
      ctx.textAlign = 'start';
      ctx.restore();
    }

    // Going live: a soft green glow and a few sparkles.
    if (live > 0 && live < 1) {
      ctx.save();
      ctx.globalAlpha *= 1 - live;
      const dist = lerp(6, Math.max(bw, bh) * 0.8, live);
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        ctx.fillStyle = i % 2 ? C.accent : C.ok;
        ctx.fillRect(bx + bw / 2 + Math.cos(ang) * dist - 2, by + bh / 2 + Math.sin(ang) * dist - 2, 4, 4);
      }
      ctx.restore();
    }

    // The cursor.
    this.cursor(ctx, t, { ox, oy, cell, bx, by, payBtn, W, H });
  }

  /** The photo over a block (cw × ch pixels) at reveal level r (0 = one average colour per pixel, 1 = sharp). */
  drawPhoto(ctx, x, y, w, h, r, cw = BLOCK.w, ch = BLOCK.h) {
    if (r >= 0.999) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.photo, x, y, w, h);
      return;
    }
    // Blocks per wall pixel grows geometrically; neighbouring levels are cross-faded.
    const kf = Math.pow(48, r);
    const k1 = Math.floor(kf), a = kf - k1;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(mosaicOf(this.photo, cw, ch, k1), x, y, w, h);
    if (a > 0.01) {
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.drawImage(mosaicOf(this.photo, cw, ch, k1 + 1), x, y, w, h);
      ctx.restore();
    }
    ctx.imageSmoothingEnabled = true;
  }

  cursor(ctx, t, { ox, oy, cell, bx, by, payBtn, W, H }) {
    const startX = bx + cell * 0.5, startY = by + cell * 0.5;
    const endX = bx + (BLOCK.w - 0.5) * cell, endY = by + (BLOCK.h - 0.5) * cell;
    let x, y, down = false;
    if (t < T.enter[1]) {
      const p = ease(prog(T.enter, t));
      x = lerp(W + 10, startX, p); y = lerp(H * 0.8, startY, p);
    } else if (t < T.drag[1]) {
      const p = ease(prog(T.drag, t));
      x = lerp(startX, endX, p); y = lerp(startY, endY, p); down = t >= T.press[0];
    } else if (t < T.toPay[0]) {
      const p = ease(prog([T.drag[1], T.drag[1] + 500], t));
      x = lerp(endX, W - 22, p); y = lerp(endY, oy + cell * 0.6, p); // park out of the way
    } else if (payBtn) {
      const p = ease(prog(T.toPay, t));
      const tx = payBtn.x + payBtn.w / 2, ty = payBtn.y + payBtn.h / 2;
      x = lerp(W - 22, tx, p); y = lerp(oy + cell * 0.6, ty, p);
      down = t >= T.click[0] && t < T.click[1];
    } else {
      x = W - 22; y = oy + cell * 0.6;
    }
    ctx.save();
    ctx.translate(x, y);
    if (down) {
      ctx.fillStyle = 'rgba(214,176,76,0.35)';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.scale(down ? 0.9 : 1, down ? 0.9 : 1);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 15); ctx.lineTo(4, 11.5); ctx.lineTo(7, 18); ctx.lineTo(9.5, 17);
    ctx.lineTo(6.5, 10.5); ctx.lineTo(11.5, 10.5); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.2; ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  pill(ctx, x, y, text, color) {
    ctx.font = `600 11px ${FONT}`;
    const w = ctx.measureText(text).width + 22, h = 20;
    ctx.fillStyle = C.bubble; ctx.strokeStyle = C.border; ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + 9, y + h / 2, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.text; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 16, y + h / 2 + 0.5);
  }

  bubble(ctx, cx, bottom, text, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `500 12px ${FONT}`;
    const w = Math.max(60, ctx.measureText(`“${NOTE}”`).width + 20), h = 26;
    const x = Math.round(cx - w / 2), y = Math.round(bottom - h - 6);
    ctx.fillStyle = C.bubble; ctx.strokeStyle = C.border; ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 5, y + h); ctx.lineTo(cx, y + h + 6); ctx.lineTo(cx + 5, y + h); ctx.fill();
    ctx.fillStyle = C.text; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 10, y + h / 2 + 0.5);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- buying a shop

const SHOP = { x: 6, y: 2, w: 7, h: 5 }; // (its walls included: the inside is one pixel in from them)
const SHOP_NAME = 'Café Lumière';
const ST = {
  enter: [0, 900], press: [1100, 1300],                                        // 1. click a gold shop
  name: [1700, 3200],                                                          // 2. name it
  fly: [3600, 4200], reveal: [4200, 5400],                                     // 3. a photo inside its walls
  tally: [5800, 6100], toPay: [6100, 6700], click: [6700, 6900], live: [6900, 7700], // 4. pay: its walls take its colour
  end: 10000,
};
const SHOP_LOOK = { house: '#2b2b33', lane: '#34507a', wall: '#de9614', inside: 'rgba(255,196,40,0.42)', sold: '#c4533a' }; // (sold: the colour its buyer picks)

/** A cursor buys a shop for sale on a miniature medina (see the top of this file). */
export class ShopDemo extends ClaimDemo {
  constructor(canvas, stepsEl, getPrice) {
    super(canvas, stepsEl, getPrice);
    this.timeline = { end: ST.end, steps: [0, ST.name[0], ST.fly[0], ST.tally[0]], still: [1600, 3400, 5600, 9200] };
  }

  draw(t) {
    const cv = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = reducedMotion() ? 1 : Math.min(clamp01(t / 300), clamp01((ST.end - t) / 400));

    const cell = Math.floor(Math.min((W - 16) / COLS, (H - 16) / ROWS));
    const ox = Math.round((W - cell * COLS) / 2), oy = Math.round((H - cell * ROWS) / 2);
    const sx = ox + SHOP.x * cell, sy = oy + SHOP.y * cell, sw = SHOP.w * cell, sh = SHOP.h * cell;
    const ix = sx + cell, iy = sy + cell, iw = sw - 2 * cell, ih = sh - 2 * cell; // its inside

    // The miniature medina: houses either side of a souk and a lane.
    ctx.fillStyle = SHOP_LOOK.house;
    roundRect(ctx, ox - 1, oy - 1, cell * COLS + 2, cell * ROWS + 2, 4); ctx.fill();
    ctx.fillStyle = SHOP_LOOK.lane;
    ctx.fillRect(ox, oy + 7 * cell, cell * COLS, cell);
    ctx.fillRect(ox + 3 * cell, oy, cell, 7 * cell);
    ctx.fillRect(ox + 14 * cell, oy, cell, 7 * cell);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= COLS; x++) { ctx.moveTo(ox + x * cell + 0.5, oy); ctx.lineTo(ox + x * cell + 0.5, oy + ROWS * cell); }
    for (let y = 0; y <= ROWS; y++) { ctx.moveTo(ox, oy + y * cell + 0.5); ctx.lineTo(ox + COLS * cell, oy + y * cell + 0.5); }
    ctx.stroke();

    // 1. The shop for sale: gold walls round a gold inside, picked whole with a click.
    const live = prog(ST.live, t), picked = t >= ST.press[0], photoIn = t >= ST.fly[1];
    ctx.fillStyle = live > 0 ? SHOP_LOOK.sold : SHOP_LOOK.wall;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = '#000';
    ctx.fillRect(ix, iy, iw, ih);
    ctx.fillStyle = picked ? 'rgba(214,176,76,0.55)' : SHOP_LOOK.inside;
    if (!photoIn) ctx.fillRect(ix, iy, iw, ih);
    if (picked && !photoIn) { ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.strokeRect(ix - 1, iy - 1, iw + 2, ih + 2); }

    // 3. The photo lands inside its walls, and de-pixelates.
    if (photoIn) this.drawPhoto(ctx, ix, iy, iw, ih, ease(prog(ST.reveal, t)), SHOP.w - 2, SHOP.h - 2);
    if (t >= ST.fly[0] && t < ST.fly[1]) {
      const p = ease(prog(ST.fly, t));
      const cw = lerp(iw * 1.4, iw, p), ch = lerp(ih * 1.4, ih, p);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 16;
      ctx.drawImage(this.photo, lerp(W - cw - 8, ix, p), lerp(H - ch - 6, iy, p), cw, ch);
      ctx.restore();
    }

    // 2. Its name, typed in (and on the map below it once it is yours).
    if (t >= ST.name[0] && t < ST.tally[0] + 400) {
      const a = Math.min(prog([ST.name[0], ST.name[0] + 300], t), clamp01((ST.tally[0] + 400 - t) / 300));
      const chars = Math.round(SHOP_NAME.length * prog([ST.name[0] + 300, ST.name[1]], t));
      const caret = t < ST.name[1] && Math.floor(t / 300) % 2 ? '|' : '';
      this.tag(ctx, sx + sw / 2, sy - 8, `${SHOP_NAME.slice(0, chars)}${caret}`, a);
    }
    if (live > 0) {
      ctx.save();
      ctx.globalAlpha *= live;
      ctx.font = `600 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = C.text;
      ctx.fillText(SHOP_NAME, sx + sw / 2, sy + sh + 3);
      ctx.restore();
    }

    // Status pill (top left).
    const n = (SHOP.w - 2) * (SHOP.h - 2);
    const label = t < ST.press[0] ? 'Gold shops are for sale'
      : t < ST.name[0] ? `${n} pixels picked, walls not`
      : t < ST.fly[0] ? 'Naming it…'
      : t < ST.tally[0] ? 'Photo inside the walls'
      : live > 0 ? 'Yours: its walls in your colour' : 'Checkout';
    this.pill(ctx, 8, 8, label, live > 0 ? C.ok : C.accent);

    // 4. Price and the Pay button.
    let payBtn = null;
    if (t >= ST.tally[0]) {
      const { shopBasePriceCents = 4900, shopPriceCents = 500, currency = 'usd' } = this.getPrice() || {};
      const text = `${money(shopBasePriceCents, currency)} + ${n} × ${money(shopPriceCents, currency)} = ${money(shopBasePriceCents + n * shopPriceCents, currency)}`;
      ctx.font = `600 12px ${FONT}`;
      const tw = ctx.measureText(text).width, btnW = 58, h = 28, w = tw + btnW + 26;
      const x = Math.round(W / 2 - w / 2), y = Math.round(H - h - 8);
      ctx.save();
      ctx.globalAlpha *= prog(ST.tally, t);
      ctx.fillStyle = C.bubble; ctx.strokeStyle = C.border; roundRect(ctx, x, y, w, h, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.text; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 10, y + h / 2 + 0.5);
      const paid = t >= ST.click[1], pressed = t >= ST.click[0] && t < ST.click[1];
      payBtn = { x: x + w - btnW - 5, y: y + 4, w: btnW, h: h - 8 };
      ctx.fillStyle = paid ? C.ok : C.accent;
      roundRect(ctx, payBtn.x, payBtn.y + (pressed ? 1 : 0), btnW, h - 8, 6); ctx.fill();
      ctx.fillStyle = '#1a1400'; ctx.textAlign = 'center';
      ctx.fillText(paid ? 'Paid ✓' : 'Pay', payBtn.x + btnW / 2, y + h / 2 + 0.5 + (pressed ? 1 : 0));
      ctx.restore();
    }

    // The cursor: in to the shop, a click, out of the way, then to Pay.
    const cx = sx + sw / 2, cy = sy + sh / 2, park = [W - 22, oy + cell * 0.6];
    let x, y, down = false;
    if (t < ST.enter[1]) { const p = ease(prog(ST.enter, t)); x = lerp(W + 10, cx, p); y = lerp(H * 0.8, cy, p); }
    else if (t < ST.press[1] + 300) { x = cx; y = cy; down = t >= ST.press[0] && t < ST.press[1]; }
    else if (t < ST.toPay[0] || !payBtn) { const p = ease(prog([ST.press[1] + 300, ST.press[1] + 800], t)); x = lerp(cx, park[0], p); y = lerp(cy, park[1], p); }
    else {
      const p = ease(prog(ST.toPay, t));
      x = lerp(park[0], payBtn.x + payBtn.w / 2, p); y = lerp(park[1], payBtn.y + payBtn.h / 2, p);
      down = t >= ST.click[0] && t < ST.click[1];
    }
    ctx.save();
    ctx.translate(x, y);
    if (down) { ctx.fillStyle = 'rgba(214,176,76,0.35)'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); }
    ctx.scale(down ? 0.9 : 1, down ? 0.9 : 1);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 15); ctx.lineTo(4, 11.5); ctx.lineTo(7, 18); ctx.lineTo(9.5, 17);
    ctx.lineTo(6.5, 10.5); ctx.lineTo(11.5, 10.5); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.2; ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  /** A name tag above the shop. */
  tag(ctx, cx, bottom, text, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `600 12px ${FONT}`;
    const w = Math.max(60, ctx.measureText(SHOP_NAME).width + 24), h = 24;
    const x = Math.round(cx - w / 2), y = Math.round(bottom - h - 6);
    ctx.fillStyle = C.bubble; ctx.strokeStyle = C.border; ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 5, y + h); ctx.lineTo(cx, y + h + 6); ctx.lineTo(cx + 5, y + h); ctx.fill();
    ctx.fillStyle = C.text; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 12, y + h / 2 + 0.5);
    ctx.restore();
  }
}
