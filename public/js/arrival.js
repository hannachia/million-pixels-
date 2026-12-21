// Arriving through a shared link (#p=x,y): the wall emerges from darkness, a whispered
// line appears, and one of three intros (picked at random) hints where the pixel is
// before the view dives onto it. After a short pause the caption appears, as in normal
// exploring.
//
//   coordinates  thin gold lines creep in and cross at the pixel while its coordinates decode,
//                then its address in the medina appears beneath them
//   ripple       two quiet heartbeats at the pixel, then faint ripples spreading across the wall
//   spotlight    a dark room; a flickering light wanders and settles on the pixel
//
// Any drag, scroll, click or key skips straight to the photo.
import { getMedina } from './medina.js';

const STYLES = ['coordinates', 'ripple', 'spotlight'];
const INTRO_MS = { coordinates: 2600, ripple: 2800, spotlight: 3200 };
const ZOOM_MS = 2800;
const PAUSE_MS = 600; // a beat on the photo before its caption appears
const WHISPERS = [
  'Someone left something for you here.',
  'Somewhere in a million pixels…',
  'One of these is waiting for you.',
  'A small light on a big wall.',
];
const DIM = 0.7;  // the neighbour dimming of normal exploring (viewer.drawSpotDim)
const VEIL = 0.55; // how dark the wall stays while the intro plays
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const prog = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const GOLD = (a) => `rgba(214, 176, 76, ${a})`;
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
/** Smooth pseudo-random flicker in [0, 1]. */
const flicker = (t, k = 1) => 0.5 + 0.25 * Math.sin(t * 0.011 * k) + 0.15 * Math.sin(t * 0.037 * k + 1.3) + 0.1 * Math.sin(t * 0.071 * k + 2.1);

export class Arrival {
  /**
   * @param viewer               WallViewer
   * @param opts.setSuspended(b) pause the automatic caption and dimming while this runs
   */
  constructor(viewer, { setSuspended } = {}) {
    this.viewer = viewer;
    this.setSuspended = setSuspended;
    this.run = null;
  }

  get active() { return !!this.run; }

  /** Play the arrival at upload u (needs x, y, w, h). Resolves when it ends or is skipped. */
  play(u) {
    this.finish();
    const v = this.viewer;
    const vp = v.viewport();
    const target = {
      cx: u.x + u.w / 2, cy: u.y + u.h / 2,
      scale: Math.min((vp.w * 0.55) / u.w, (vp.h * 0.5) / u.h, v.maxScale),
    };
    if (reducedMotion()) {
      v.setView(target.cx, target.cy, target.scale);
      return Promise.resolve();
    }
    const style = STYLES[Math.floor(Math.random() * STYLES.length)];
    const intro = INTRO_MS[style];
    v.fit(false); // start from the whole wall
    return new Promise((resolve) => {
      const run = {
        u, style, target, intro, t0: performance.now(), start: null, resolve,
        whisper: WHISPERS[Math.floor(Math.random() * WHISPERS.length)],
        addr: getMedina().address(...u.at),
        dust: Array.from({ length: 40 }, () => [Math.random(), Math.random(), 0.6 + Math.random() * 1.4, Math.random() * 6]),
      };
      this.run = run;
      this.setSuspended?.(true);
      v.effect = (ctx, now) => this.draw(ctx, now - run.t0);
      const tick = () => {
        if (this.run !== run) return;
        const t = performance.now() - run.t0;
        if (t >= intro) this.dive(run, prog(t, intro, intro + ZOOM_MS));
        if (t >= intro + ZOOM_MS + PAUSE_MS) return this.finish();
        v.invalidate();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  /**
   * Zoom onto the pixel so that it never leaves the screen: its on-screen position glides
   * from where it is to the middle while the zoom deepens.
   */
  dive(run, p) {
    const v = this.viewer, T = run.target;
    const vp = v.viewport();
    const mid = { x: vp.x + vp.w / 2, y: vp.y + vp.h / 2 };
    if (!run.start) run.start = { s: v.scale, x: v.sx(T.cx), y: v.sy(T.cy) };
    const e = ease(p);
    const s = Math.exp(Math.log(run.start.s) + (Math.log(T.scale) - Math.log(run.start.s)) * e);
    const px = run.start.x + (mid.x - run.start.x) * e, py = run.start.y + (mid.y - run.start.y) * e;
    v.setView(T.cx - (px - mid.x) / s, T.cy - (py - mid.y) / s, s);
  }

  /** Jump to the end (the visitor took over) or clean up after the animation. */
  finish({ jump = false } = {}) {
    const run = this.run;
    if (!run) return;
    this.run = null;
    const v = this.viewer;
    if (jump) v.setView(run.target.cx, run.target.cy, run.target.scale);
    // Resume the normal caption and dimming in the same frame the effect stops, so the
    // darkness carries straight on into the usual neighbour dimming.
    v.effect = null;
    this.setSuspended?.(false);
    v.invalidate();
    run.resolve();
  }

  skip() { this.finish({ jump: true }); }

  // ------------------------------------------------------------ drawing

  draw(ctx, t) {
    const run = this.run;
    const v = this.viewer;
    const { u, style, intro } = run;
    const x = v.sx(u.x), y = v.sy(u.y), w = Math.max(1, v.sx(u.x + u.w) - x), h = Math.max(1, v.sy(u.y + u.h) - y);
    const g = { x, y, w, h, cx: x + w / 2, cy: y + h / 2, W: v.w, H: v.h, zoom: prog(t, intro, intro + ZOOM_MS) };

    if (style === 'spotlight') this.drawSpotlight(ctx, t, g);
    else this.drawVeil(ctx, t, g);
    this.drawDust(ctx, t, g);
    if (style === 'coordinates') this.drawCoordinates(ctx, t, g);
    if (style === 'ripple') this.drawRipple(ctx, t, g);
    this.drawWhisper(ctx, t, g);
  }

  /** Darkness: total at first, lifting to a veil, then settling into the usual dimming around the photo. */
  drawVeil(ctx, t, { x, y, w, h, W, H, zoom }) {
    const a = 1 - (1 - VEIL) * ease(prog(t, 0, 1400)); // the wall emerges from black
    const dark = a + (DIM - a) * ease(zoom);
    ctx.fillStyle = `rgba(0, 0, 0, ${dark})`;
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(x, y, w, h); ctx.fill('evenodd');
  }

  /** A few motes of golden dust drifting upwards until the dive. */
  drawDust(ctx, t, { W, H, zoom }) {
    const a = prog(t, 300, 1400) * (1 - prog(zoom, 0, 0.5));
    if (a <= 0) return;
    for (const [px, py, r, ph] of this.run.dust) {
      const yy = ((py - t * 0.00002 * r) % 1 + 1) % 1;
      const xx = px + Math.sin(t * 0.0006 + ph) * 0.015;
      ctx.fillStyle = GOLD(a * 0.35 * flicker(t + ph * 1000, 0.6));
      ctx.beginPath(); ctx.arc(xx * W, yy * H, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  /** A quiet italic line in the middle of the screen while the wall emerges. */
  drawWhisper(ctx, t, { W, H }) {
    const a = prog(t, 250, 1000) * (1 - prog(t, 1900, 2500));
    if (a <= 0) return;
    const v = this.viewer;
    ctx.save();
    ctx.font = `italic 20px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(242, 239, 230, ${0.85 * a})`;
    ctx.fillText(this.run.whisper, W / 2, v.insets.top + (H - v.insets.top) * 0.42);
    ctx.restore();
  }

  drawCoordinates(ctx, t, { x, y, w, h, cx, cy, W, H, zoom }) {
    const fade = 1 - prog(zoom, 0.5, 0.9);
    if (fade <= 0) return;
    const shimmer = 0.55 + 0.35 * flicker(t, 1.4);
    const slide = ease(prog(t, 500, 2200));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = GOLD(shimmer);
    ctx.lineWidth = 1;
    // Lines creep in from the left and the top and meet at the pixel…
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(cx * slide, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, cy * slide); ctx.stroke();
    // …then carry on faintly to the far edges and frame it.
    const on = prog(t, 2200, 2600);
    if (on > 0) {
      ctx.globalAlpha = fade * 0.4;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + (W - cx) * on, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + (H - cy) * on); ctx.stroke();
      ctx.globalAlpha = fade * on;
      ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
    }
    // The coordinates decode one digit at a time, flickering until each settles.
    const { u } = this.run;
    const real = `x ${String(u.x).padStart(3, '0')}  ·  y ${String(u.y).padStart(3, '0')}`;
    const show = prog(t, 600, 900);
    if (show > 0) {
      let digit = 0;
      const label = [...real].map((ch) => {
        if (!/\d/.test(ch)) return ch;
        const lockAt = 1000 + digit++ * 210;
        return t >= lockAt ? ch : String(Math.floor((Math.sin(t * 0.05 + digit * 7.3) * 0.5 + 0.5) * 10) % 10);
      }).join('');
      ctx.font = `italic 15px ${SERIF}`;
      const tw = ctx.measureText(label).width;
      const lx = clamp(cx + 14, 8, W - tw - 8), ly = clamp(cy - 14, this.viewer.insets.top + 18, H - 8);
      ctx.globalAlpha = fade * show;
      ctx.fillStyle = 'rgba(12, 11, 10, 0.7)';
      ctx.fillRect(lx - 6, ly - 15, tw + 12, 21);
      ctx.fillStyle = `rgba(242, 239, 230, ${0.75 + 0.25 * flicker(t, 2)})`;
      ctx.fillText(label, lx, ly);
      // Once the numbers settle, the street they lead to.
      const named = prog(t, 2100, 2500);
      if (named > 0) {
        const { addr } = this.run;
        const line = `${addr.title}  ·  ${addr.ar}`;
        ctx.globalAlpha = fade * named;
        ctx.font = `italic 13px ${SERIF}`;
        ctx.fillStyle = 'rgba(12, 11, 10, 0.7)';
        ctx.fillRect(lx - 6, ly + 6, ctx.measureText(line).width + 12, 20);
        ctx.fillStyle = GOLD(0.9);
        ctx.fillText(line, lx, ly + 20);
      }
    }
    ctx.restore();
  }

  drawRipple(ctx, t, { cx, cy, w, h, W, H, zoom }) {
    const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
    ctx.save();
    // Two quiet heartbeats at the pixel…
    for (const at of [500, 950]) {
      const p = prog(t, at, at + 600);
      if (p <= 0 || p >= 1) continue;
      ctx.fillStyle = GOLD(0.5 * Math.sin(p * Math.PI));
      ctx.beginPath(); ctx.arc(cx, cy, 3 + p * 12, 0, Math.PI * 2); ctx.fill();
    }
    // …then faint ripples spreading slowly across the wall.
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const p = prog(t, 1300 + i * 550, 1300 + i * 550 + 2300);
      if (p <= 0 || p >= 1) continue;
      ctx.strokeStyle = GOLD(0.55 * Math.sin(p * Math.PI) * (1 - p * 0.4));
      ctx.beginPath(); ctx.arc(cx, cy, 4 + ease(p) * far, 0, Math.PI * 2); ctx.stroke();
    }
    // During the dive a ring closes in on the photo and fades as it arrives.
    if (zoom > 0 && zoom < 1) {
      const r = Math.max(w, h) * 0.75 + (1 - ease(zoom)) * 90;
      ctx.strokeStyle = GOLD(0.6 * Math.sin(zoom * Math.PI));
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  drawSpotlight(ctx, t, { x, y, w, h, cx, cy, W, H, zoom }) {
    // A darker room than the other styles; it eases to the usual dimming as we arrive.
    const room = 1 - 0.15 * ease(prog(t, 0, 900));
    const dark = room + (DIM - room) * ease(zoom);
    // The light wanders in from a lower corner, loops once, and settles on the pixel.
    const p = ease(prog(t, 600, 3000));
    const sx0 = W * 0.1, sy0 = H * 0.88;
    const sx = sx0 + (cx - sx0) * p + Math.sin(p * Math.PI * 3) * 70 * (1 - p);
    const sy = sy0 + (cy - sy0) * p - Math.sin(p * Math.PI * 2) * 80 * (1 - p);
    const lit = prog(t, 500, 1100) * (0.8 + 0.2 * flicker(t, 1.7)); // a candle-like flicker
    const R = (40 + (Math.max(w, h) * 0.75 - 40) * ease(zoom)) * (0.97 + 0.03 * flicker(t, 2.3));
    const toRect = prog(zoom, 0.8, 1); // the round light becomes the photo's own outline
    ctx.save();
    const layers = 5;
    for (let i = 0; i < layers; i++) {
      ctx.fillStyle = `rgba(0, 0, 0, ${(dark / layers) * (1 - toRect)})`;
      ctx.beginPath(); ctx.rect(0, 0, W, H);
      if (lit > 0) ctx.arc(sx, sy, (R + i * 7) * lit, 0, Math.PI * 2);
      ctx.fill('evenodd');
    }
    if (toRect > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${dark * toRect})`;
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(x, y, w, h); ctx.fill('evenodd');
    }
    const glow = lit * (1 - prog(zoom, 0.5, 0.9));
    if (glow > 0) {
      ctx.fillStyle = `rgba(255, 236, 196, ${0.08 * glow})`;
      ctx.beginPath(); ctx.arc(sx, sy, R * lit, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = GOLD(0.35 * glow);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(sx, sy, R * lit + 2, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}
