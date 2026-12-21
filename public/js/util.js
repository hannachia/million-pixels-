export const N = 1000;

export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) e.append(c);
  return e;
}

export const $ = (sel) => document.querySelector(sel);

export function money(cents, currency = 'usd') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export const fmt = (n) => n.toLocaleString('en-US');

/** A website as given, if it is http(s), or null. */
export function webUrl(s) {
  try { const u = s && new URL(s); return u && ['http:', 'https:'].includes(u.protocol) ? u : null; } catch { return null; }
}

/** A shop's contact, as a link where it is an email address or a phone number. */
export function contactNode(s) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return el('a', { href: `mailto:${s}`, text: s });
  if (/^\+?[\d\s().-]{6,}$/.test(s)) return el('a', { href: `tel:${s.replace(/[^\d+]/g, '')}`, text: s });
  return document.createTextNode(s);
}

const counted = new Set();
/**
 * Someone saw a claimed shop (kind 'view', from `source`: tiers.js SOURCES), or went to its
 * website ('click'): counted for its owner, once a page load (the first source, for a view).
 */
export function shopHit(u, kind = 'view', source = 'other') {
  if (!u?.id || u.shop == null || counted.has(`${u.id} ${kind}`)) return;
  counted.add(`${u.id} ${kind}`);
  fetch(`/api/uploads/${u.id}/hit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, source }), keepalive: true }).catch(() => {});
}

/** A claimed shop's photo and gallery, one at a time, from photo `k` (0: its photo on the wall). */
export function openGallery(u, k = 0) {
  const dlg = document.getElementById('gallery-dialog'), list = [u.imageUrl, ...(u.gallery || [])];
  let at = k;
  const show = () => {
    at = (at + list.length) % list.length;
    document.getElementById('gd-img').src = list[at];
    document.getElementById('gd-cap').textContent = `${u.shopName} · ${at + 1} of ${list.length}`;
  };
  document.getElementById('gd-prev').onclick = () => { at--; show(); };
  document.getElementById('gd-next').onclick = () => { at++; show(); };
  dlg.onkeydown = (e) => { if (e.key === 'ArrowLeft') { at--; show(); } else if (e.key === 'ArrowRight') { at++; show(); } };
  show();
  if (!dlg.open) dlg.showModal();
}

/**
 * A claimed shop in `box`: its name and kind by a dot of its colour (and "Grand shop" or
 * "Featured"), its description, offer, hours and contact, its menu, gallery and other links,
 * and a button to its website (http(s) only); or hide it. Counts as a view of the shop for
 * its owner, from `source`.
 */
export function renderShop(box, u, categories, source = 'other') {
  box.hidden = !u.shopName;
  if (!u.shopName) return;
  const color = u.shopColor || '#1ea05f', n = parseInt(color.slice(1), 16);
  box.style.setProperty('--shop-color', color);
  box.style.setProperty('--shop-ink', 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 150 ? '#1b1b1b' : '#ffffff');
  box.querySelector('.shop-n').textContent = u.shopName;
  box.querySelector('.shop-c').textContent = categories[u.shopCategory]?.[0] || '';
  const d = box.querySelector('.shop-d'), h = box.querySelector('.shop-h'), g = box.querySelector('.shop-g');
  const badge = u.featured ? 'Featured' : u.tier === 'grand' ? 'Grand shop' : '', t = box.querySelector('.shop-t');
  t.textContent = badge;
  t.hidden = !badge;
  d.textContent = u.shopDesc || '';
  d.hidden = !u.shopDesc;
  const o = box.querySelector('.shop-o');
  o.textContent = u.shopOffer || '';
  o.hidden = !u.shopOffer;
  // its menu or price list: a line an item ("Mint tea – 3 DT" sets the price apart)
  const m = box.querySelector('.shop-m'), lines = (u.shopMenu || '').split('\n').filter(Boolean);
  m.querySelector('ul').replaceChildren(...lines.map((line) => {
    const [, item, price] = /^(.*?)\s+[-–—:…]+\s+(.+)$/.exec(line) || [null, line, ''];
    return el('li', {}, el('span', { text: item }), price ? el('span', { class: 'price', text: price }) : null);
  }));
  m.hidden = !lines.length;
  m.open = false;
  const l = box.querySelector('.shop-l');
  l.replaceChildren(...(u.shopLinks || []).map(webUrl).filter(Boolean).map((url) => el('a', { href: url.href, target: '_blank', rel: 'noopener nofollow ugc', text: url.hostname.replace(/^www\./, '') })));
  l.hidden = !l.children.length;
  const bits = [u.shopHours && el('span', { text: u.shopHours }), u.shopContact && contactNode(u.shopContact)].filter(Boolean);
  h.replaceChildren(...bits.flatMap((b, k) => (k ? [' · ', b] : [b])));
  h.hidden = !bits.length;
  g.replaceChildren(...(u.gallery || []).map((src, k) => el('button', { type: 'button', class: 'thumb', 'aria-label': `Photo ${k + 2} of ${u.shopName}`, onclick: () => openGallery(u, k + 1) },
    el('img', { src, alt: '', loading: 'lazy' }))));
  g.hidden = !u.gallery?.length;
  const a = box.querySelector('.shop-u'), url = webUrl(u.shopUrl);
  a.hidden = !url;
  if (url) { a.href = url.href; a.textContent = `Visit ${url.hostname.replace(/^www\./, '')}`; a.onclick = () => shopHit(u, 'click'); }
  shopHit(u, 'view', source);
}

// The shops bought in this browser: [{ upload, key, shop, name }] (the owner's edit keys).
const MINE = 'mpp-my-shops';
export function myShops() {
  try { return JSON.parse(localStorage.getItem(MINE) || '[]').filter((s) => s && s.upload && s.key); } catch { return []; }
}
export function rememberShop(s) {
  const list = myShops().filter((m) => m.upload !== s.upload);
  try { localStorage.setItem(MINE, JSON.stringify([...list, s])); } catch { /* storage unavailable */ }
}

/** Where a photo is on the wall: a shop (claimed whole), or an older block or pixel. */
export const whereText = (u) => (u.shop != null ? `Shop of ${fmt(u.pixels)} pixels at (${u.x}, ${u.y})`
  : u.w * u.h > 1 ? `Block ${u.w}×${u.h} at (${u.x}, ${u.y})` : `Pixel (${u.x}, ${u.y})`);

export async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: opts.body && !(opts.body instanceof FormData) ? { 'Content-Type': 'application/json', ...opts.headers } : opts.headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/** Show a toast. Returns a handle with update(text, opts) and close(). */
export function toast(text, { type = '', timeout = 4500, spinner = false, action } = {}) {
  const box = document.getElementById('toasts');
  const t = el('div', { class: `toast ${type}`, role: type === 'error' ? 'alert' : 'status' });
  const spin = el('span', { class: 'spinner' });
  const msg = el('span');
  const render = (txt, o = {}) => {
    t.className = `toast ${o.type ?? type}`;
    msg.textContent = txt;
    t.replaceChildren(...[o.spinner ? spin : null, msg, o.action ? el('button', { class: 'link', text: o.action.label, onclick: o.action.onClick }) : null].filter(Boolean));
  };
  render(text, { type, spinner, action });
  box.append(t);
  let timer = timeout ? setTimeout(() => t.remove(), timeout) : null;
  return {
    update(txt, o = {}) {
      render(txt, o);
      clearTimeout(timer);
      if (o.timeout) timer = setTimeout(() => t.remove(), o.timeout);
    },
    close() { clearTimeout(timer); t.remove(); },
  };
}

/** Decode an image file in the browser (respects EXIF orientation; handles HEIC where the browser can). */
export async function decodeImage(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

const dims = (src) => [src.naturalWidth || src.width, src.naturalHeight || src.height];

/**
 * Shrink a photo before upload (saves bandwidth, strips metadata such as GPS).
 * Returns { blob, canvas } where canvas holds the resized image on black.
 */
export async function prepareImage(file, maxSide, encode = true) {
  const src = await decodeImage(file);
  const [w, h] = dims(src);
  const k = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  if (src.close) src.close();
  if (!encode) return { blob: null, canvas };
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error('Could not process this image');
  return { blob, canvas };
}

/** Draw src centre-cropped to fill an outW x outH canvas (same crop the server uses). */
export function coverCanvas(src, outW, outH) {
  const [w, h] = dims(src);
  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d');
  const k = Math.max(outW / w, outH / h); // scale factor
  const sw = outW / k, sh = outH / k;     // source region that fills the output
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, outW, outH);
  return c;
}

/** Exact average colour of each cell when src is cover-cropped onto a w x h grid. */
export function averageCanvas(src, w, h) {
  const k = Math.max(1, Math.floor(512 / Math.max(w, h)));
  const big = coverCanvas(src, w * k, h * k);
  const data = big.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w * k, h * k).data;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const W = w * k;
  for (let cy = 0; cy < h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      let r = 0, g = 0, b = 0;
      for (let y = cy * k; y < (cy + 1) * k; y++) {
        for (let x = cx * k; x < (cx + 1) * k; x++) {
          const o = (y * W + x) * 4;
          r += data[o]; g += data[o + 1]; b += data[o + 2];
        }
      }
      const o = (cy * w + cx) * 4;
      img.data[o] = r / (k * k); img.data[o + 1] = g / (k * k); img.data[o + 2] = b / (k * k); img.data[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}
