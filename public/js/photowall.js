// Photo wall mode (the default view): an endless tour of random photos.
//
//   zoom in → show the photo → zoom out → move to another photo → zoom in → …
//
// While the wall zooms in, the photo is drawn over its own spot and follows the
// wall exactly. It starts as the same average colours the wall shows and
// de-pixelates smoothly as it grows, becoming clear when the whole photo fills
// the same share of the screen, whether it is one pixel or a big block. Zooming
// out runs the same effect backwards. The server picks a random live pixel, so
// a photo's chance is proportional to the pixels it covers.
//
// Any interaction with the wall (drag, zoom, keys) ends the mode and hands the
// wall to the user. Clicking the big photo opens its info card.
// Also home of the like button shared with the info card.
import { SHOP_CATEGORIES, getMedina, medinaReady, renderAddress } from './medina.js';
import { $, api, renderShop, toast, whereText } from './util.js';
import { TIERS } from './tiers.js';

const HOLD_MS = 7000;       // a photo's stop; a shop's is longer, by how far it is seen (tiers.js: 10, 14 or 20 s)
const ZOOM_IN_MS = 2400;
const ZOOM_OUT_MS = 1400;
const MOVE_MS = 500;         // plus a little per screen px travelled (see run())
const CAPTION_SPACE = 150;  // px kept free under the photo for its caption
const CLEAR_FROM = 0.05;    // the photo starts to de-pixelate at this share of its final size
const OVERVIEW_MAX = 6;     // css px per wall pixel when zoomed out between photos…
const OVERVIEW_MIN = 2;     // …but never further out than this; the minimap shows where we are
const MAP_SIZE = 132;       // css px (smaller on phones, see CSS)
// Zoom-ins start (and zoom-outs end) with the photo at most this long on screen: small
// enough that the wall itself shows it as one colour per wall pixel, which is exactly
// how the overlay starts, so handing over between wall and overlay never jumps.
const HANDOFF_LONG = 64;
// A guided walk (jawla): from gate to gate past the landmarks, showing the photos along the way.
const WALK = [[333, 2], [508, 313], [462, 431], [501, 690], [330, 770], [757, 791], [667, 997]];
const EFFECT_MS = 1500;     // the pixel effect never sharpens faster than 0 → 1 in this time…
const EFFECT_OUT_MS = 1100; // …and pixelates again at most this fast while zooming out

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function renderLike(btn, { likes = 0, liked = false } = {}) {
  btn.setAttribute('aria-pressed', String(liked));
  btn.querySelector('.num').textContent = likes.toLocaleString('en-US');
  btn.setAttribute('aria-label', `${liked ? 'Unlike' : 'Like'} (${likes} like${likes === 1 ? '' : 's'})`);
}

/**
 * A photo's caption keeps its medina address folded away until the caption is clicked
 * (anywhere but its buttons; or its "Pixel (x, y)" line, from the keyboard); a second
 * click folds it again. foldAddress(caption) folds it for the next photo.
 */
export function bindAddressToggle(caption, where, onToggle = () => {}) {
  where.setAttribute('role', 'button');
  where.tabIndex = 0;
  where.title = 'Show its address in the medina';
  where.setAttribute('aria-expanded', 'false');
  const toggle = () => {
    const open = caption.classList.toggle('addr-open');
    where.setAttribute('aria-expanded', String(open));
    onToggle(open);
  };
  caption.addEventListener('click', (e) => { if (!e.target.closest('button, a') && !getSelection().toString()) toggle(); });
  where.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  foldAddress(caption);
}

export function foldAddress(caption) {
  caption.classList.remove('addr-open');
  caption.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', 'false');
}

/** Wire a like button. getUpload() returns the upload it acts on (mutated in place). */
export function bindLike(btn, getUpload) {
  btn.addEventListener('click', async () => {
    const u = getUpload();
    if (!u || btn.disabled) return;
    const want = !u.liked;
    // Optimistic update; the server's answer is authoritative.
    renderLike(btn, { likes: Math.max(0, u.likes + (want ? 1 : -1)), liked: want });
    if (want) { btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
    btn.disabled = true;
    try {
      const r = await api(`/api/uploads/${u.id}/like`, { method: 'POST', body: JSON.stringify({ liked: want }) });
      Object.assign(u, r);
    } catch (err) {
      toast(err.message, { type: 'error' });
    } finally {
      btn.disabled = false;
      if (getUpload() === u) renderLike(btn, u);
    }
  });
}

async function loadImage(url) {
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { /* drawn as far as it loaded */ }
  return img;
}

/**
 * Draws a photo that covers cols x rows wall pixels at any pixelation level
 * L in [0, 1]: 0 = one average colour per wall pixel (what the wall shows),
 * 1 = the plain photo. In between, each wall pixel is split into k x k blocks,
 * k growing geometrically with L, and neighbouring k values are cross-faded so
 * the picture sharpens continuously instead of in steps.
 */
class Pixelator {
  constructor(img, cols, rows) {
    this.img = img;
    this.cols = cols;
    this.rows = rows;
    this.ok = img.naturalWidth > 0;
    // Mip levels made by halving: each step averages 2x2 blocks, so mosaics are true block means.
    this.levels = [img];
    let src = img, w = img.naturalWidth, h = img.naturalHeight;
    while (this.ok && (w > cols * 2 || h > rows * 2)) {
      const c = document.createElement('canvas');
      c.width = Math.max(cols, Math.round(w / 2));
      c.height = Math.max(rows, Math.round(h / 2));
      const cx = c.getContext('2d');
      cx.imageSmoothingQuality = 'low';
      cx.drawImage(src, 0, 0, c.width, c.height);
      this.levels.push(c);
      src = c; w = c.width; h = c.height;
    }
    this.kmax = this.ok ? Math.max(1, Math.min(Math.floor(img.naturalWidth / cols), Math.floor(img.naturalHeight / rows))) : 1;
    this.slots = [document.createElement('canvas'), document.createElement('canvas')];
  }

  /** The photo reduced to (cols*k) x (rows*k), drawn into a reusable canvas. */
  mosaic(k, slot) {
    const tw = this.cols * k, th = this.rows * k;
    let src = this.levels[0];
    for (const l of this.levels) if (l.width >= tw && l.height >= th) src = l;
    const c = this.slots[slot];
    if (c.width !== tw || c.height !== th) { c.width = tw; c.height = th; }
    const cx = c.getContext('2d');
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(src, 0, 0, tw, th);
    return c;
  }

  /** Paint at level L into ctx (W x H). maxK: blocks per wall pixel beyond which it looks sharp anyway. */
  draw(ctx, W, H, L, maxK) {
    ctx.clearRect(0, 0, W, H);
    if (!this.ok) { ctx.fillStyle = '#222'; ctx.fillRect(0, 0, W, H); return; }
    const top = Math.max(1, Math.min(this.kmax, maxK));
    // L^1.6 lingers on the coarse first steps (1 colour → 2x2 → 3x3), where each step
    // changes the picture most, and hurries through the fine ones you can hardly see.
    const kf = Math.pow(top, Math.pow(L, 1.6));
    if (L >= 0.999 || kf >= top) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.img, 0, 0, W, H);
      return;
    }
    const k1 = Math.floor(kf), a = kf - k1;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.drawImage(this.mosaic(k1, 0), 0, 0, W, H);
    if (a > 0.004) {
      ctx.globalAlpha = a;
      ctx.drawImage(this.mosaic(k1 + 1, 1), 0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }
}

/**
 * Small map of the whole wall in the corner: claimed pixels, the part on screen,
 * and a pulsing marker on the photo being shown (or flown to).
 */
class MiniMap {
  constructor(canvas, viewer) {
    this.canvas = canvas;
    this.viewer = viewer;
    this.source = null; // the colormap the pooled image was built from
    this.pooled = null;
  }

  /**
   * Shrink the 1000x1000 colour map to 200x200 so that every claimed pixel stays
   * visible: each map dot takes the mean colour of the claimed pixels inside it
   * (plain averaging would fade isolated pixels into the black).
   */
  rebuild(img) {
    const N = 1000, G = 200, B = N / G;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0);
    const src = cx.getImageData(0, 0, N, N).data;
    const out = document.createElement('canvas');
    out.width = out.height = G;
    const ox = out.getContext('2d');
    const dst = ox.createImageData(G, G);
    for (let gy = 0; gy < G; gy++) {
      for (let gx = 0; gx < G; gx++) {
        let r = 0, g = 0, b = 0, n = 0;
        for (let y = gy * B; y < (gy + 1) * B; y++) {
          for (let x = gx * B, o = (y * N + x) * 4; x < (gx + 1) * B; x++, o += 4) {
            if (src[o + 3]) { r += src[o]; g += src[o + 1]; b += src[o + 2]; n++; }
          }
        }
        const o = (gy * G + gx) * 4;
        if (n) { dst.data[o] = r / n; dst.data[o + 1] = g / n; dst.data[o + 2] = b / n; dst.data[o + 3] = 255; }
      }
    }
    ox.putImageData(dst, 0, 0);
    this.pooled = out;
    this.source = img;
  }

  draw(t, target) {
    const v = this.viewer;
    if (v.colormap && v.colormap !== this.source) this.rebuild(v.colormap);
    const cv = this.canvas;
    const S = cv.clientWidth || MAP_SIZE;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(S * dpr)) { cv.width = cv.height = Math.round(S * dpr); }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The medina in the main map's look (fading between looks as it does), the photos over it.
    ctx.fillStyle = v.theme.wall;
    ctx.fillRect(0, 0, S, S);
    if (v.map) {
      const { from, to, t: f } = v.mapLook;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(v.mapImage(from), 0, 0, S, S);
      if (f > 0.002 && to !== from) { ctx.globalAlpha = f; ctx.drawImage(v.mapImage(to), 0, 0, S, S); ctx.globalAlpha = 1; }
    }
    if (this.pooled) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.pooled, 0, 0, S, S);
    }
    const k = S / 1000;
    if (v.route) { // the guided walk's way
      ctx.beginPath();
      v.route.pts.forEach(([x, y], n) => (n ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
      ctx.strokeStyle = v.theme.accent(0.9); ctx.lineWidth = 1.5; ctx.stroke();
    }
    // The part of the wall on screen.
    const [x0, y0] = v.toGrid(0, v.insets.top);
    const [x1, y1] = v.toGrid(v.w, v.h - v.insets.bottom);
    const rx = clamp(x0 * k, 0, S), ry = clamp(y0 * k, 0, S);
    const rw = clamp(x1 * k, 0, S) - rx, rh = clamp(y1 * k, 0, S) - ry;
    const th = v.theme;
    ctx.strokeStyle = th.text;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1;
    if (rw > 3 && rh > 3) ctx.strokeRect(Math.round(rx) + 0.5, Math.round(ry) + 0.5, Math.round(rw), Math.round(rh));
    ctx.globalAlpha = 1;
    // The photo being shown: a pulsing ring around it.
    if (target) {
      const cx = (target.x + target.w / 2) * k, cy = (target.y + target.h / 2) * k;
      const p = (t % 1400) / 1400;
      ctx.strokeStyle = th.accent(1 - p);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 3 + 11 * p, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = th.accent();
      const bw = Math.max(4, target.w * k), bh = Math.max(4, target.h * k);
      ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
      ctx.strokeRect(cx - bw / 2 - 0.5, cy - bh / 2 - 0.5, bw + 1, bh + 1);
    }
  }
}

export class PhotoWall {
  /**
   * @param viewer               WallViewer
   * @param opts.onOpen(upload)  the user clicked the big photo: show its info card
   * @param opts.onStop(byUser)  mode ended; byUser is true for the close button / Esc
   */
  constructor(viewer, { onOpen, onStop }) {
    this.viewer = viewer;
    this.onOpen = onOpen;
    this.onStop = onStop;
    this.active = false;
    this.paused = false;
    this.seq = 0;
    this.current = null; // upload on screen
    this.shown = null;   // { u, pix, to, from0, L } while the photo overlay is out
    this.root = $('#photowall');
    this.canvas = $('#pw-canvas');
    this.caption = $('#pw-caption');
    this.bar = $('#pw-bar');
    this.bar.style.setProperty('--pw-hold', `${HOLD_MS}ms`);
    this.map = new MiniMap($('#pw-map'), viewer);
    this.target = null; // photo being flown to or shown (marked on the map)
    this.featured = null; // the shop of the day (its id): the tour's first stop, once a visit
    this.featuredShown = false;

    $('#pw-next').addEventListener('click', () => this.skipHold?.());
    $('#pw-walk').addEventListener('click', () => this.setWalk(!this.walk));
    $('#pw-close').addEventListener('click', () => this.stop(true));
    $('#pw-pause').addEventListener('click', () => this.setPaused(!this.paused));
    bindLike($('#pw-like'), () => this.current);
    bindAddressToggle(this.caption, $('#pw-where'));
    const open = () => {
      const u = this.current;
      if (!u) return;
      this.stop(false);
      this.onOpen(u);
    };
    this.canvas.addEventListener('click', open);
    this.canvas.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    this.canvas.addEventListener('wheel', () => this.stop(false), { passive: true });
    // Hovering the photo or its caption pauses the countdown.
    for (const el of [this.canvas, this.caption]) {
      el.addEventListener('pointerenter', () => this.root.classList.add('hover'));
      el.addEventListener('pointerleave', () => this.root.classList.remove('hover'));
    }
    $('#pw-btn').addEventListener('click', () => (this.active ? this.stop(true) : this.start()));
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.setPaused(false);
    const v = this.viewer;
    v.maxZoom = 4096; // a single pixel may fill the screen
    v.insets.bottom = CAPTION_SPACE;
    v.onFrame = (t) => { this.track(t); this.map.draw(t, this.target); };
    document.body.classList.add('photowall-on');
    v.mapLabels = false; // street names would only flicker past
    $('#pw-btn').setAttribute('aria-pressed', 'true');
    this.run(++this.seq);
  }

  stop(byUser = false) {
    if (!this.active) return;
    this.active = false;
    this.seq++;
    this.skipHold?.();
    this.hideOverlay();
    this.current = null;
    this.prefetch = null;
    const v = this.viewer;
    v.stopAnim();
    v.onFrame = null;
    this.target = null;
    v.insets.bottom = 0;
    // Keep the current zoom reachable so nothing jumps; it drops back to normal
    // once the user zooms out (see app.js).
    v.maxZoom = Math.max(256, v.scale);
    document.body.classList.remove('photowall-on');
    v.mapLabels = true;
    if (this.walk) this.setWalk(false);
    $('#pw-btn').setAttribute('aria-pressed', 'false');
    this.onStop?.(byUser);
  }

  setPaused(p) {
    this.paused = p;
    this.root.classList.toggle('paused', p);
    const btn = $('#pw-pause');
    btn.setAttribute('aria-label', p ? 'Resume' : 'Pause');
    btn.title = p ? 'Resume' : 'Pause';
    btn.innerHTML = p
      ? '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2l10 6-10 6z" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2h3v12H4zM9 2h3v12H9z" fill="currentColor"/></svg>';
  }

  /** Start or end a guided walk: the photos along a way from gate to gate, in order. */
  setWalk(on) {
    const v = this.viewer, btn = $('#pw-walk');
    this.walk = null;
    if (on && medinaReady()) {
      const m = getMedina(), pts = [];
      for (let k = 1; k < WALK.length; k++) { const r = m.route(...WALK[k - 1], ...WALK[k]); if (r) pts.push(...r.pts); }
      // the photos within 30 m of the way, by how far along it they are
      const near = (x, y) => { let best = [Infinity, 0]; for (let n = 0; n < pts.length; n += 2) { const d = (pts[n][0] - x) ** 2 + (pts[n][1] - y) ** 2; if (d < best[0]) best = [d, n]; } return best; };
      const stops = [], shops = new Set();
      // (a shop from further off than a photo: a grand or featured one from further still)
      for (const [x, y, w, h, , shop] of v.multi) {
        const [d, n] = near(x + w / 2, y + h / 2), within = shop == null ? 900 : v.reachOfShop(shop) === 'grand' ? 14400 : 3600;
        if (d < within) { stops.push([n, x, y, shop != null]); if (shop != null) shops.add(n); }
      }
      for (let i = 0; i < 1e6; i++) {
        if (!v.claimed[i]) continue;
        const x = i % 1000, y = (i - x) / 1000;
        if (v.multi.some(([bx, by, bw, bh]) => x >= bx && x < bx + bw && y >= by && y < by + bh)) continue;
        const [d, n] = near(x + 0.5, y + 0.5);
        if (d < 900) stops.push([n, x, y]);
      }
      stops.sort((a, b) => a[0] - b[0]);
      const every = Math.max(1, Math.ceil(stops.length / 40)); // forty stops at most, spread along it (and every shop)
      this.walk = { pts, stops: stops.filter((s, k) => s[3] || k % every === 0).map(([, x, y]) => [x, y]), at: 0, shops: stops.filter((s) => s[3]).length };
      if (!this.walk.stops.length) { this.walk = null; toast('No photos along the way yet.'); }
    }
    v.route = this.walk ? { pts: this.walk.pts } : null;
    v.invalidate();
    btn.setAttribute('aria-pressed', String(!!this.walk));
    btn.title = this.walk ? 'Back to random photos' : 'Guided walk: photos along a way from gate to gate';
    $('.pw-hint').textContent = this.walk ? `Guided walk · ${this.walk.stops.length} photos${this.walk.shops ? `, ${this.walk.shops} of them shops,` : ''} from Bab er-Rih to Bab el-Bahr` : 'Photo wall · drag or zoom the wall to explore it yourself';
  }

  // ------------------------------------------------------------ the tour

  async run(seq) {
    const alive = () => this.active && seq === this.seq;
    const v = this.viewer;
    const animate = !reducedMotion();
    let next = await this.fetchPhoto();
    while (alive()) {
      if (!next) {
        toast('There are no photos on the wall yet.');
        return this.stop(false);
      }
      const { u, pix } = next;
      this.target = u;
      const tx = u.x + u.w / 2, ty = u.y + u.h / 2;

      // Zoomed out, move over to the photo (zooming out first if we are still close in).
      const out = this.overviewScale(tx, ty, Math.max(u.w, u.h));
      if (v.scale > out * 1.1) await v.flyTo(...v.center(), out, animate, ZOOM_OUT_MS);
      if (!alive()) return;
      const [cx, cy] = v.center();
      const dist = Math.hypot(tx - cx, ty - cy);
      if (dist > 0.5) await v.flyTo(tx, ty, v.scale, animate, MOVE_MS + Math.min(900, dist * v.scale * 0.35));
      if (!alive()) return;

      // Zoom in; the photo sharpens as it grows.
      this.current = u;
      this.fillCaption(u);
      const target = this.targetScale(u);
      this.showOverlay(u, pix, target);
      await v.flyTo(tx, ty, target, animate, ZOOM_IN_MS);
      if (!alive()) return;

      // Show it.
      this.root.classList.add('captioned');
      this.prefetch = this.fetchPhoto(u.id);
      const hold = u.shop != null ? TIERS[u.reach].hold : HOLD_MS;
      this.slideshow(u, hold);
      await this.hold(hold);
      this.stopSlides();
      if (!alive()) return;
      next = await this.prefetch; // usually loaded long ago; keep the caption up meanwhile
      this.prefetch = null;
      if (!alive()) return;
      this.root.classList.remove('captioned');
      this.dim(false, ZOOM_OUT_MS * 0.8);

      // Zoom out far enough to see where the next photo is; it pixelates again as it shrinks.
      const nu = next?.u;
      const outScale = nu
        ? this.overviewScale(nu.x + nu.w / 2, nu.y + nu.h / 2, Math.max(u.w, u.h, nu.w, nu.h))
        : this.overviewScale(tx, ty, Math.max(u.w, u.h));
      // Pixelate relative to where this zoom-out ends, so it is back to plain colours by then
      // (a big block may end up larger on screen than when its zoom-in started).
      if (this.shown) this.shown.fa = clamp(Math.max(this.shown.fa, (outScale * u.w) / this.shown.to.w * 1.05), 0.01, 0.95);
      await v.flyTo(tx, ty, outScale, animate, ZOOM_OUT_MS);
      if (!alive()) return;
      await this.settled();    // let the photo finish pixelating before the wall takes over
      if (!alive()) return;
      this.hideOverlay();
      this.current = null;
    }
  }

  async fetchPhoto(not) {
    try {
      let u;
      const sh = !this.walk && !this.featuredShown && this.featured != null && medinaReady() ? getMedina().saleShops().get(this.featured) : null;
      if (sh) { // the shop of the day first
        this.featuredShown = true;
        const d = await api(`/api/pixel?x=${sh.cells[0] % 1000}&y=${Math.floor(sh.cells[0] / 1000)}`);
        u = d.status === 'live' ? d.upload : null;
        if (!u) return this.fetchPhoto(not);
      } else if (this.walk) { // the next stop on the guided walk (round again at the end)
        const [x, y] = this.walk.stops[this.walk.at++ % this.walk.stops.length];
        const d = await api(`/api/pixel?x=${x}&y=${y}`);
        u = d.status === 'live' ? d.upload : null;
        if (!u) return this.fetchPhoto(not);
      } else ({ upload: u } = await api(`/api/spotlight${not ? `?not=${encodeURIComponent(not)}` : ''}`));
      if (!u) return null;
      const img = await loadImage(u.imageUrl);
      return { u, pix: new Pixelator(img, u.w, u.h) };
    } catch (err) {
      toast(err.message, { type: 'error' });
      return null;
    }
  }

  /** Zoomed out enough that the next photo is within reach of the current view. */
  overviewScale(tx, ty, cells = 1) {
    const v = this.viewer;
    const vp = v.viewport();
    const [cx, cy] = v.center();
    const d = Math.hypot(tx - cx, ty - cy);
    const cap = HANDOFF_LONG / cells; // keep the photos involved small enough to hand over cleanly
    const lo = Math.min(Math.max(v.fitScale(), OVERVIEW_MIN), cap);
    return Math.max(v.fitScale(), clamp((Math.min(vp.w, vp.h) * 0.5) / Math.max(d, 1), lo, Math.min(OVERVIEW_MAX, cap)));
  }


  /** Zoom at which the whole photo fills the free part of the screen: the same share for any size. */
  targetScale(u) {
    const vp = this.viewer.viewport();
    // On wide screens keep the photo clear of the minimap in the corner.
    const side = window.innerWidth >= 700 ? 2 * (MAP_SIZE + 28) : 32;
    return Math.min(Math.min(vp.w - side, 760) / u.w, (vp.h - 24) / u.h);
  }

  /** The photo's own spot on the wall, in screen coordinates (follows the wall as it moves). */
  spotRect(u) {
    const v = this.viewer;
    const x = v.sx(u.x), y = v.sy(u.y);
    return { x, y, w: Math.max(1, v.sx(u.x + u.w) - x), h: Math.max(1, v.sy(u.y + u.h) - y) };
  }

  showOverlay(u, pix, target) {
    const v = this.viewer;
    const vp = v.viewport();
    const w = u.w * target, h = u.h * target;
    const to = { x: vp.x + (vp.w - w) / 2, y: vp.y + (vp.h - h) / 2, w, h };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.setAttribute('aria-label', `Open this photo on the wall${u.note ? `: ${u.note.slice(0, 80)}` : ''}`);
    const cw = Math.max(w, Math.min(440, window.innerWidth - 32));
    const c = this.caption.style;
    c.left = `${to.x + (w - cw) / 2}px`;
    c.top = `${to.y + h + 12}px`;
    c.width = `${cw}px`;
    // De-pixelation runs from CLEAR_FROM of the final size (or from the size the photo
    // already has, for big blocks) up to the final size, so it always starts at L = 0.
    const f0 = this.spotRect(u).w / to.w;
    this.shown = { u, pix, to, fa: clamp(Math.max(CLEAR_FROM, f0 * 1.02), 0.01, 0.9), maxK: Math.ceil((w * dpr) / u.w / 1.5), L: 0, drawn: -1, t: null };
    this.track(performance.now());
    this.root.hidden = false;
    void this.root.offsetWidth; // start the fade from undimmed, not from the hidden state
    this.dim(true, ZOOM_IN_MS * 0.6);
  }

  hideOverlay() {
    this.stopSlides();
    this.shown?.waiting?.();
    this.shown = null;
    this.root.hidden = true;
    this.root.classList.remove('captioned');
    this.root.classList.remove('dim');
  }

  /**
   * Every frame: pin the canvas to the photo's spot and pixelate by how big it is on
   * screen. The level follows the zoom but changes at most 1/EFFECT_MS per ms, so a
   * fast zoom can never make the picture jump.
   */
  track(t) {
    const s = this.shown;
    if (!s) return;
    const r = this.spotRect(s.u);
    this.canvas.style.transform = `translate(${r.x}px, ${r.y}px) scale(${r.w / s.to.w}, ${r.h / s.to.h})`;
    const f = r.w / s.to.w;
    let goal = f <= s.fa ? 0 : clamp(Math.log(f / s.fa) / Math.log(1 / s.fa), 0, 1);
    goal = goal * goal * (3 - 2 * goal); // ease in and out of the effect
    const dt = s.t === null ? 0 : Math.max(0, t - s.t);
    s.t = t;
    if (reducedMotion()) s.L = goal;
    else s.L = goal > s.L ? Math.min(goal, s.L + dt / EFFECT_MS) : Math.max(goal, s.L - dt / EFFECT_OUT_MS);
    if (s.L === 0 && s.waiting) { s.waiting(); s.waiting = null; }
    if (Math.abs(s.L - s.drawn) < 0.001 && !(s.L === 1 && s.drawn !== 1) && !(s.L === 0 && s.drawn !== 0)) return;
    s.drawn = s.L;
    s.pix.draw(this.canvas.getContext('2d'), this.canvas.width, this.canvas.height, s.L, s.maxK);
  }

  /**
   * Darken everything around the photo (the photo itself sits above the dimming layer).
   * A CSS transition makes it fade with the zoom: in while zooming in, out while zooming out.
   */
  dim(on, ms) {
    this.root.style.setProperty('--pw-dim-ms', `${Math.round(ms)}ms`);
    this.root.classList.toggle('dim', on);
  }

  /** Resolves once the photo is back to plain average colours (matching the wall). */
  settled() {
    const s = this.shown;
    if (!s || s.L === 0) return Promise.resolve();
    return new Promise((resolve) => { s.waiting = resolve; });
  }

  /**
   * A grand (or featured) shop's gallery, over its photo while the tour holds on it: its photo
   * first, then each gallery photo in turn, for an equal share of the stop.
   */
  slideshow(u, ms) {
    const list = u.gallery || [], to = this.shown?.to;
    if (!list.length || !to || !TIERS[u.reach]?.slideshow || reducedMotion()) return;
    const img = $('#pw-slide'), step = ms / (list.length + 1);
    Object.assign(img.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.w}px`, height: `${to.h}px` });
    let k = 0;
    const next = () => {
      if (this.paused || this.root.classList.contains('hover')) { this.slideTimer = setTimeout(next, 500); return; } // (it waits, like the bar)
      img.src = list[k++];
      img.classList.add('on');
      if (k < list.length) this.slideTimer = setTimeout(next, step);
    };
    this.slideTimer = setTimeout(next, step);
  }

  stopSlides() {
    clearTimeout(this.slideTimer);
    $('#pw-slide').classList.remove('on');
  }

  /** Wait for the progress bar (paused while hovered or paused), or the Next button. */
  hold(ms = HOLD_MS) {
    this.bar.style.setProperty('--pw-hold', `${ms}ms`);
    return new Promise((resolve) => {
      const done = () => { this.bar.onanimationend = null; this.skipHold = null; resolve(); };
      this.skipHold = done;
      this.bar.classList.remove('run');
      void this.bar.offsetWidth;
      this.bar.classList.add('run');
      this.bar.onanimationend = done;
    });
  }

  fillCaption(u) {
    const note = $('#pw-note');
    note.textContent = u.note || '';
    note.hidden = !u.note; // no note: no line at all
    renderAddress($('#pw-addr'), ...u.at);
    renderShop($('#pw-shop'), u, SHOP_CATEGORIES, 'tour');
    $('#pw-shop').classList.toggle('featured', u.shop != null && u.shop === this.featured);
    foldAddress(this.caption); // folded again for each photo
    if (this.walk) { // which stop of the walk, and the shop's name if it is one
      const n = (this.walk.at - 1) % this.walk.stops.length + 1;
      $('.pw-hint').textContent = `Guided walk · stop ${n} of ${this.walk.stops.length}${u.shopName ? ` · ${u.shopName}` : ''}`;
    }
    $('#pw-where').textContent = whereText(u);
    $('#pw-date').textContent = u.claimedAt
      ? new Date(u.claimedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
      : '';
    renderLike($('#pw-like'), u);
  }
}
