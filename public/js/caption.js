// Captions while exploring the wall yourself: zoom in until a photo is a good size
// on screen and its note and details appear next to it by themselves, following it as
// you pan and zoom. Only the photo nearest the middle of the view gets a caption, so
// the wall never fills up with labels. When you zoom into that photo (it is in the
// middle of the screen and as big there as its caption needs) the rest of the wall dims
// around it, by the same rule whether it covers one wall pixel or hundreds; zooming in on
// the map beside a photo leaves the wall as it is.
import { bindAddressToggle, bindLike, foldAddress, renderLike } from './photowall.js';
import { SHOP_CATEGORIES, getMedina, medinaReady, renderAddress } from './medina.js';
import { $, api, renderShop, toast, whereText } from './util.js';
import { revealProgress } from './viewer.js';

const SHOW_AT = 200; // css px: a photo's long side on screen before its caption appears…
const HIDE_AT = 160; // …and below which it disappears again (so it doesn't flicker at the edge)
const SETTLE_MS = 120; // wait for the view to rest briefly before loading a new caption
const DIM_FROM = HIDE_AT, DIM_TO = 240; // css px: the wall dims as a photo's long side grows from this to that
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export class WallCaptions {
  /**
   * @param viewer               WallViewer
   * @param opts.onReport(upload) the visitor pressed Report
   */
  constructor(viewer, { onReport }) {
    this.viewer = viewer;
    this.el = $('#wall-caption');
    this.cache = new Map(); // "x,y" of a photo's top-left → upload details
    this.featured = null;   // the shop of the day (its id), marked as such
    this.focus = null;      // { key, x, y, w, h } photo the caption belongs to
    this.shown = null;      // upload whose details are in the caption
    this.timer = null;
    this.pending = false;
    this.suspended = false; // e.g. while the shared-link spotlight does its own dimming

    bindLike($('#wc-like'), () => this.shown);
    bindAddressToggle(this.el, $('#wc-where'), () => this.place());
    $('#wc-share').addEventListener('click', async () => {
      const u = this.shown;
      if (!u) return;
      const url = `${location.origin}/#p=${u.x},${u.y}`;
      try {
        await navigator.clipboard.writeText(url);
        toast('Link copied');
      } catch {
        toast(url, { timeout: 10000 });
      }
    });
    $('#wc-report').addEventListener('click', () => this.shown && onReport(this.shown));
  }

  get visible() { return !!this.shown && this.el.classList.contains('on'); }

  setSuspended(on) {
    this.suspended = on;
    this.refresh(); // right away, so the dimming takes over in the same frame (no flash)
  }

  /** Call whenever the view changes; work is batched to one update per frame. */
  update() {
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => { this.pending = false; this.refresh(); });
  }

  /** Photos covering more than one pixel, as rects (from the viewer's state). */
  blockAt(x, y) {
    for (const [bx, by, bw, bh] of this.viewer.multi) {
      if (x >= bx && x < bx + bw && y >= by && y < by + bh) return { x: bx, y: by, w: bw, h: bh };
    }
    return null;
  }

  /** The photo nearest the middle of the view that has started to sharpen, or null. */
  pick() {
    const v = this.viewer;
    const [cx, cy] = v.center();
    const vis = v.visibleCells();
    let best = null, bestD = Infinity;
    const consider = (r) => {
      r.key = `${r.x},${r.y}`;
      const cells = Math.max(r.w, r.h);
      if (revealProgress(cells * v.scale, cells) <= 0) return;
      const d = Math.hypot(cx - (r.x + r.w / 2), cy - (r.y + r.h / 2));
      if (d < bestD) { best = r; bestD = d; }
    };
    for (const [x, y, w, h, , shop] of v.multi) {
      if (x + w > vis.x0 && x < vis.x1 && y + h > vis.y0 && y < vis.y1) consider({ x, y, w, h, shop });
    }
    // Single pixels: only worth scanning once a single pixel can be big enough.
    if (revealProgress(v.scale, 1) > 0 && (vis.x1 - vis.x0) * (vis.y1 - vis.y0) <= 1500) {
      for (let y = vis.y0; y < vis.y1; y++) {
        for (let x = vis.x0; x < vis.x1; x++) {
          if (v.status(x, y) === 'claimed' && !this.blockAt(x, y)) consider({ x, y, w: 1, h: 1 });
        }
      }
    }
    return best;
  }

  /**
   * How much the view is on this photo (0–1): its long side on screen, in css px (the same
   * for a single pixel as for a big block), and how close it is to the middle of the screen.
   */
  zoomedInto(r) {
    const v = this.viewer, vp = v.viewport(), short = Math.min(vp.w, vp.h);
    const x0 = v.sx(r.x), y0 = v.sy(r.y), x1 = v.sx(r.x + r.w), y1 = v.sy(r.y + r.h);
    const cx = vp.x + vp.w / 2, cy = vp.y + vp.h / 2;
    const off = Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1));
    const size = ease((Math.max(x1 - x0, y1 - y0) - DIM_FROM) / (DIM_TO - DIM_FROM));
    return size * (1 - ease((off - 0.15 * short) / (0.2 * short)));
  }

  refresh() {
    const v = this.viewer;
    const off = this.suspended || document.body.classList.contains('photowall-on') || document.body.classList.contains('claiming');
    const photo = off ? null : this.pick();
    // Dim the rest of the wall as you zoom into this photo (eased, so it fades in and out softly).
    if (photo) {
      const cells = Math.max(photo.w, photo.h);
      const amount = ease(revealProgress(cells * v.scale, cells)) * this.zoomedInto(photo);
      v.spot = amount > 0 ? { x: photo.x, y: photo.y, w: photo.w, h: photo.h, shop: photo.shop, amount } : null;
    } else {
      v.spot = null;
    }
    v.invalidate();
    // The caption comes once it is big enough to read comfortably.
    const long = photo ? Math.max(photo.w, photo.h) * v.scale : 0;
    const target = photo && long >= (this.focus?.key === photo.key ? HIDE_AT : SHOW_AT) ? photo : null;
    if ((target?.key ?? null) !== (this.focus?.key ?? null)) {
      this.focus = target;
      this.hide();
      clearTimeout(this.timer);
      if (target) this.timer = setTimeout(() => this.load(target), SETTLE_MS);
    }
    if (this.shown) this.place();
  }

  async load(target) {
    let u = this.cache.get(target.key);
    if (!u) {
      // (a shop's box can start on one of its walls, or outside it: ask for one of its own pixels)
      const own = target.shop != null && medinaReady() ? getMedina().saleShops().get(target.shop)?.cells[0] : undefined;
      const [x, y] = own !== undefined ? [own % 1000, Math.floor(own / 1000)] : [target.x, target.y];
      try {
        const d = await api(`/api/pixel?x=${x}&y=${y}`);
        if (d.status !== 'live') return;
        u = d.upload;
        this.cache.set(target.key, u);
        if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value);
      } catch {
        return;
      }
    }
    if (this.focus?.key !== target.key) return; // the view moved on meanwhile
    this.show(u);
  }

  show(u) {
    this.shown = u;
    const note = $('#wc-note');
    note.textContent = u.note || '';
    note.hidden = !u.note; // no note: no line at all
    renderShop($('#wc-shop'), u, SHOP_CATEGORIES, 'wall');
    $('#wc-shop').classList.toggle('featured', u.shop != null && u.shop === this.featured);
    renderAddress($('#wc-addr'), ...u.at);
    foldAddress(this.el); // folded again for each photo
    $('#wc-where').textContent = whereText(u);
    $('#wc-date').textContent = u.claimedAt
      ? `Claimed ${new Date(u.claimedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}`
      : '';
    renderLike($('#wc-like'), u);
    this.el.hidden = false;
    this.place();
    void this.el.offsetWidth; // fade in from transparent
    this.el.classList.add('on');
  }

  hide() {
    this.shown = null;
    this.el.classList.remove('on');
    this.el.hidden = true;
  }

  /** Below the photo if there is room, else above it, else over its lower edge. */
  place() {
    const v = this.viewer, f = this.focus;
    if (!f) return;
    const x = v.sx(f.x), y = v.sy(f.y), w = v.sx(f.x + f.w) - x, h = v.sy(f.y + f.h) - y;
    const W = window.innerWidth, H = window.innerHeight, top = v.insets.top + 12, gap = 14;
    const cw = Math.min(W - 24, Math.max(260, Math.min(400, w)));
    this.el.style.width = `${cw}px`;
    const ch = this.el.offsetHeight;
    let cy;
    if (y + h + gap + ch <= H - 12) cy = y + h + gap;
    else if (y - gap - ch >= top) cy = y - gap - ch;
    else cy = Math.max(top, Math.min(H - ch - 12, y + h - ch - gap));
    const cx = Math.max(12, Math.min(W - cw - 12, x + w / 2 - cw / 2));
    this.el.style.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px)`;
  }
}
