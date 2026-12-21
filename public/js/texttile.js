// Text instead of a photo: the buyer types a short text, picks a font and colours,
// and it is drawn into an image with the exact shape of their pixels. That image is
// uploaded like a photo, so the wall, the pixel effect and the info card treat it the same.
//
// Fonts are system font stacks: the site's content security policy only allows fonts
// from the site itself, and since the text is baked into the image everyone sees
// exactly what the buyer saw.
import { el } from './util.js';

export const MAX_TEXT = 140;

export const FONTS = [
  { id: 'sans', label: 'Sans', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' },
  { id: 'serif', label: 'Serif', stack: 'Georgia, "Times New Roman", Times, serif' },
  { id: 'mono', label: 'Mono', stack: 'ui-monospace, "SF Mono", Menlo, Consolas, "Courier New", monospace' },
  { id: 'rounded', label: 'Rounded', stack: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", sans-serif' },
  { id: 'hand', label: 'Handwritten', stack: '"Bradley Hand", "Segoe Print", "Comic Sans MS", "Chalkboard SE", cursive' },
  { id: 'display', label: 'Display', stack: 'Impact, Haettenschweiler, "Arial Black", "Franklin Gothic Bold", sans-serif' },
  { id: 'elegant', label: 'Elegant', stack: 'Didot, "Bodoni 72", "Bodoni MT", "Playfair Display", "Times New Roman", serif' },
];

const SWATCHES = ['#111111', '#ffffff', '#ffc53d', '#ff5c5c', '#ff8ac6', '#7c5cff', '#1f6feb', '#14b8a6', '#22c55e'];

export const DEFAULT_TEXT = {
  text: '', font: 'sans', bold: true, italic: false, align: 'center', color: '#ffffff', bg: '#1f6feb', size: 1,
};

const fontStack = (id) => (FONTS.find((f) => f.id === id) || FONTS[0]).stack;
const fontCss = (st, px) => `${st.italic ? 'italic ' : ''}${st.bold ? 700 : 400} ${px}px ${fontStack(st.font)}`;

/** Break text into lines no wider than maxW at the current font (over-long words are split). */
function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxW) { line = test; continue; }
      if (line) out.push(line);
      if (ctx.measureText(word).width <= maxW) { line = word; continue; }
      let part = '';
      for (const ch of word) {
        if (part && ctx.measureText(part + ch).width > maxW) { out.push(part); part = ''; }
        part += ch;
      }
      line = part;
    }
    out.push(line);
  }
  return out;
}

/**
 * Draw the text into ctx (W x H): background, then the text wrapped and auto-sized to
 * fit with a margin, scaled by st.size (0.3–1 of the largest size that fits).
 */
export function drawText(ctx, W, H, st, { placeholder = 'Your text' } = {}) {
  ctx.fillStyle = st.bg;
  ctx.fillRect(0, 0, W, H);
  const text = st.text.trim() ? st.text : placeholder;
  const pad = Math.min(W, H) * 0.08;
  const boxW = W - 2 * pad, boxH = H - 2 * pad;
  const LH = 1.18;
  // Largest font size whose wrapped text fits the box (binary search).
  let lo = 2, hi = Math.max(4, Math.min(boxH, boxW) * 1.2), lines = [text];
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    ctx.font = fontCss(st, mid);
    const l = wrap(ctx, text, boxW);
    const fits = l.length * mid * LH <= boxH && l.every((s) => ctx.measureText(s).width <= boxW + 0.5);
    if (fits) { lo = mid; lines = l; } else hi = mid;
  }
  const px = Math.max(2, lo * Math.max(0.3, Math.min(1, st.size)));
  ctx.font = fontCss(st, px);
  lines = wrap(ctx, text, boxW);
  ctx.fillStyle = st.color;
  ctx.globalAlpha = st.text.trim() ? 1 : 0.45;
  ctx.textBaseline = 'middle';
  ctx.textAlign = st.align;
  const x = st.align === 'left' ? pad : st.align === 'right' ? W - pad : W / 2;
  const total = lines.length * px * LH;
  let y = H / 2 - total / 2 + (px * LH) / 2;
  for (const line of lines) { ctx.fillText(line, x, y); y += px * LH; }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'start';
}

/** The text as a canvas with the shape of a w x h block, longest side `long` px. */
export function textCanvas(st, w, h, long) {
  const a = w / h;
  const c = document.createElement('canvas');
  c.width = a >= 1 ? long : Math.max(1, Math.round(long * a));
  c.height = a >= 1 ? Math.max(1, Math.round(long / a)) : long;
  drawText(c.getContext('2d'), c.width, c.height, st);
  return c;
}

export const hasText = (st) => !!st && st.text.trim().length > 0;

/** Controls for editing a text tile, built inside `root`. onChange(state) fires on every edit. */
export class TextEditor {
  constructor(root, { onChange } = {}) {
    this.onChange = onChange;
    this.st = { ...DEFAULT_TEXT };
    const id = `te${Math.random().toString(36).slice(2, 7)}`;

    this.input = el('textarea', { class: 'note-input te-text', rows: 2, maxlength: MAX_TEXT, placeholder: 'Type your text', 'aria-label': 'Text' });
    this.count = el('span', { text: '0' });
    this.font = el('select', { class: 'te-font', 'aria-label': 'Font' }, FONTS.map((f) => el('option', { value: f.id, text: f.label })));
    this.boldBtn = el('button', { type: 'button', class: 'te-toggle', 'aria-pressed': 'true', title: 'Bold' }, el('b', { text: 'B' }));
    this.italicBtn = el('button', { type: 'button', class: 'te-toggle', 'aria-pressed': 'false', title: 'Italic' }, el('i', { text: 'I' }));
    this.alignBtns = ['left', 'center', 'right'].map((a) => el('button', { type: 'button', class: 'te-toggle', 'data-align': a, title: `Align ${a}`, 'aria-label': `Align ${a}` },
      el('span', { class: `te-align te-align-${a}`, 'aria-hidden': 'true' }, el('i'), el('i'), el('i'))));
    this.color = el('input', { type: 'color', 'aria-label': 'Text colour', title: 'Text colour' });
    this.bg = el('input', { type: 'color', 'aria-label': 'Background colour', title: 'Background colour' });
    this.swatches = SWATCHES.map((c) => {
      const b = el('button', { type: 'button', class: 'te-swatch', title: `Background ${c}`, 'aria-label': `Background ${c}`, 'data-c': c });
      b.style.background = c; // via CSSOM: the CSP blocks inline style attributes
      return b;
    });
    this.size = el('input', { type: 'range', min: '30', max: '100', step: '1', 'aria-label': 'Text size', id: `${id}-size` });

    root.replaceChildren(
      this.input,
      el('div', { class: 'char-count' }, this.count, ` / ${MAX_TEXT}`),
      el('div', { class: 'te-row' }, this.font, this.boldBtn, this.italicBtn, el('span', { class: 'te-sep' }), ...this.alignBtns),
      el('div', { class: 'te-row' },
        el('label', { class: 'te-color' }, this.color, 'Text'),
        el('label', { class: 'te-color' }, this.bg, 'Background'),
        el('span', { class: 'te-swatches' }, this.swatches)),
      el('div', { class: 'te-row' }, el('label', { for: `${id}-size`, class: 'te-label', text: 'Size' }), this.size, el('span', { class: 'te-label muted small', text: 'auto-fits' })),
    );

    const set = (patch) => { Object.assign(this.st, patch); this.sync(); this.onChange?.(this.state); };
    this.input.addEventListener('input', () => set({ text: this.input.value.slice(0, MAX_TEXT) }));
    this.font.addEventListener('change', () => set({ font: this.font.value }));
    this.boldBtn.addEventListener('click', () => set({ bold: !this.st.bold }));
    this.italicBtn.addEventListener('click', () => set({ italic: !this.st.italic }));
    for (const b of this.alignBtns) b.addEventListener('click', () => set({ align: b.dataset.align }));
    this.color.addEventListener('input', () => set({ color: this.color.value }));
    this.bg.addEventListener('input', () => set({ bg: this.bg.value }));
    for (const s of this.swatches) {
      s.addEventListener('click', () => {
        // Pick a readable text colour automatically when the background changes.
        const c = s.dataset.c;
        const light = ['#ffffff', '#ffc53d', '#ff8ac6', '#22c55e', '#14b8a6'].includes(c);
        set({ bg: c, color: light ? '#111111' : '#ffffff' });
      });
    }
    this.size.addEventListener('input', () => set({ size: this.size.value / 100 }));
    this.sync();
  }

  get state() { return { ...this.st }; }
  set state(st) { this.st = { ...DEFAULT_TEXT, ...st }; this.sync(); }

  sync() {
    const st = this.st;
    if (this.input.value !== st.text) this.input.value = st.text;
    this.count.textContent = String(st.text.length);
    this.font.value = st.font;
    this.boldBtn.setAttribute('aria-pressed', String(st.bold));
    this.italicBtn.setAttribute('aria-pressed', String(st.italic));
    for (const b of this.alignBtns) b.setAttribute('aria-pressed', String(b.dataset.align === st.align));
    this.color.value = st.color;
    this.bg.value = st.bg;
    for (const s of this.swatches) s.classList.toggle('on', s.dataset.c === st.bg);
    this.size.value = String(Math.round(st.size * 100));
  }

  focus() { this.input.focus(); }
}
