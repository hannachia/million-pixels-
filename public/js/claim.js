// "Claim pixels" panel: selection, photos, notes and checkout. Single pixels and blocks
// anywhere free, or a shop for sale (marked in gold on the map) bought whole: all of it but
// its walls, with its name, kind, colour, website and the rest of its card, one photo or text
// spread across it and a gallery: a listing fee, its largest rectangle at the shop price, any
// rest of it at the lower one.
import { ClaimDemo, ShopDemo } from './claimdemo.js';
import { Crop, CropView } from './crop.js';
import { SHOP_CATEGORIES, getMedina, medinaReady, renderAddress } from './medina.js';
import { DEFAULT_TEXT, TextEditor, hasText, textCanvas } from './texttile.js';
import { TIERS, tierOf } from './tiers.js';
import { $, N, api, averageCanvas, el, fmt, money, prepareImage, rememberShop, toast } from './util.js';

const PIXEL_MAX_SIDE = 1600;
const BLOCK_MAX_SIDE = 4096;
const PIXEL_TEXT_SIDE = 1024; // text tiles are rendered sharp at upload time
const GALLERY_SIDE = 1600; // a shop's gallery photos: at most this long a side (how many: its tier's)

/** What shop `sh` (from saleShops) costs: its listing, its rectangle at the shop price, the rest of it at the lower one (and featuring it). */
export const salePrice = (sh, st, featured = false) => st.shopBasePriceCents + sh.core.w * sh.core.h * st.shopPriceCents + sh.rest * st.shopExtraPriceCents + (featured ? st.shopFeaturedPriceCents : 0);

/** The shop for sale at pixel (x, y) (inside or its walls), or null (or while the map is being drawn). */
const saleAt = (x, y) => {
  if (!medinaReady()) return null;
  const m = getMedina(), id = m.shopAt(x, y);
  return id >= 0 ? m.saleShops().get(id) || null : null;
};

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** "10×5" → "2:1" */
const ratio = (w, h) => `${w / gcd(w, h)}:${h / gcd(w, h)}`;

/** PNG keeps text edges crisp (the server converts it to WebP). */
const pngBlob = (canvas) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode'))), 'image/png'));

export class ClaimPanel {
  constructor(viewer, app) {
    this.viewer = viewer;
    this.app = app;
    this.sel = viewer.selection;
    this.sale = null;               // a shop for sale picked whole (saleShops), or null
    this.gallery = [];              // a shop's gallery: up to GALLERY_MAX photo files
    this.layout = 'pixel';
    this.layoutChosen = false;
    this.photos = new Map();        // idx -> { crop, thumb, note, text? } (text: a text tile instead of a photo)
    this.blocks = { photo: null, text: null }; // each { src, crop, near, far, key, box }
    this.blockKind = 'photo';       // what the block shows: 'photo' or 'text'
    this.blockText = { ...DEFAULT_TEXT };
    this.lastTextStyle = { ...DEFAULT_TEXT };
    this.preview = 'near';
    this.sameNote = false;
    this.busy = false;
    this.free = { perVisitor: 0, left: 0 }; // this visitor's free pixels (GET /api/free-pixels)

    this.panel = $('#claim-panel');
    this.demo = new ClaimDemo($('#claim-demo'), $('#claim-steps'), () => this.state);
    this.shopDemo = new ShopDemo($('#shop-demo'), $('#shop-steps'), () => this.state);
    // Framing editors: inline for a block, in a dialog for single-pixel photos.
    this.blockView = new CropView($('#block-preview'), $('#block-zoom'), {
      onChange: () => this.blockCropChanged(),
      paint: (ctx, W, H) => this.paintBlock(ctx, W, H),
    });
    this.cropView = new CropView($('#crop-canvas'), $('#crop-zoom'), { maxHeight: 340 });
    for (const [pre, view] of [['block', this.blockView], ['crop', this.cropView]]) {
      $(`#${pre}-zoom-in`).addEventListener('click', () => view.zoomBy(1.25));
      $(`#${pre}-zoom-out`).addEventListener('click', () => view.zoomBy(0.8));
      $(`#${pre}-fit`).addEventListener('click', () => view.fit());
      $(`#${pre}-fill`).addEventListener('click', () => view.fill());
    }
    // Text instead of a photo: inline for a block, in a dialog for single pixels.
    this.blockTextEditor = new TextEditor($('#block-text'), {
      onChange: (st) => { this.blockText = st; this.lastTextStyle = { ...st, text: '' }; this.updateTextBlock(this.bbox()); },
    });
    this.textEditor = new TextEditor($('#text-editor'), { onChange: () => this.paintTextDialog() });
    $('#shop-category').append(...Object.entries(SHOP_CATEGORIES).map(([k, [e]]) => el('option', { value: k, text: e[0].toUpperCase() + e.slice(1) })));
    this.bind();
  }

  /** Ask the server how many free pixels this visitor has left, and show it. */
  async loadFree() {
    try {
      this.free = await api('/api/free-pixels');
    } catch { /* no allowance shown: everything is paid */ }
    if (!this.state) return;
    const tag = $('#price-tag');
    tag.textContent = this.free.left > 0 ? `${fmt(this.free.left)} free, then ${money(this.state.priceCents, this.state.currency)} each` : `${money(this.state.priceCents, this.state.currency)} each`;
    if (this.isOpen) this.render();
  }

  /** How many of the selected pixels come out of the free allowance (a shop is always paid). */
  freeCount() {
    return this.sale ? 0 : Math.min(this.sel.size, this.free.left);
  }

  get state() { return this.app.state; }
  /** What the block currently shows (the photo and the text are kept separately). */
  get block() { return this.blocks[this.blockKind]; }
  get limits() { return this.state.limits; }

  // ------------------------------------------------------------ open / close

  open() {
    this.isOpen = true;
    this.panel.hidden = false;
    $('#claim-toolbar').hidden = false;
    document.body.classList.add('claiming');
    $('#claim-btn').classList.add('active-claim');
    this.viewer.claimMode = true;
    this.setTool('select');
    this.viewer.insets.right = window.innerWidth > 760 ? 404 : 0;
    this.viewer.insets.bottom = window.innerWidth > 760 ? 0 : window.innerHeight * 0.62;
    this.render();
    // Zoom in a bit so single pixels are pickable.
    if (this.viewer.scale < 2.5) {
      const [cx, cy] = this.viewer.center();
      this.viewer.flyTo(cx, cy, 4);
    }
  }

  close() {
    this.isOpen = false;
    this.demo.setActive(false);
    this.shopDemo.setActive(false);
    this.panel.hidden = true;
    $('#claim-toolbar').hidden = true;
    document.body.classList.remove('claiming');
    $('#claim-btn').classList.remove('active-claim');
    this.viewer.claimMode = false;
    this.viewer.insets.right = 0;
    this.viewer.insets.bottom = 0;
    this.viewer.invalidate();
  }

  setTool(tool) {
    this.viewer.tool = tool;
    for (const b of document.querySelectorAll('[data-tool]')) b.classList.toggle('active', b.dataset.tool === tool);
    $('#toolbar-hint').textContent = tool === 'select'
      ? 'Drag over free pixels to select a block · click to toggle one pixel, or a gold shop to buy it whole · Shift+drag removes'
      : 'Drag to move around · hold Space while selecting to move';
    this.viewer.updateCursor();
  }

  // ------------------------------------------------------------ selection

  toggleCell(x, y) {
    if (saleAt(x, y)) return this.pickShop(x, y);
    if (this.sale) this.clear(); // (from a shop to single pixels)
    const idx = y * N + x;
    if (this.sel.has(idx)) this.sel.delete(idx);
    else if (!this.viewer.isFree(x, y)) {
      toast(this.viewer.status(x, y) === 'reserved' ? 'Someone is paying for that pixel right now.' : 'That pixel is already taken.');
      return;
    } else if (this.sel.size >= this.limits.maxPixelsPerOrder) {
      toast(`You can claim up to ${fmt(this.limits.maxPixelsPerOrder)} pixels per order.`, { type: 'error' });
      return;
    } else this.sel.add(idx);
    this.changed();
  }

  addRect(r, { remove = false } = {}) {
    if (this.sale) this.clear(); // (from a shop to pixels)
    let skipped = 0, shops = 0;
    let capped = false;
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const idx = y * N + x;
        if (remove) { this.sel.delete(idx); continue; }
        if (this.sel.has(idx)) continue;
        if (saleAt(x, y)) { shops++; continue; } // (shops for sale are bought whole)
        if (!this.viewer.isFree(x, y)) { skipped++; continue; }
        if (this.sel.size >= this.limits.maxPixelsPerOrder) { capped = true; continue; }
        this.sel.add(idx);
      }
    }
    if (capped) toast(`Selection capped at ${fmt(this.limits.maxPixelsPerOrder)} pixels per order.`, { type: 'error' });
    else if (skipped) toast(`${fmt(skipped)} pixel${skipped === 1 ? ' was' : 's were'} already taken and left out.`);
    else if (shops) toast('Shops for sale (in gold) were left out: they are bought whole. Click one to pick it.');
    this.changed();
  }

  clear() {
    this.sel.clear();
    this.sale = null;
    this.changed();
  }

  /** The tier of the shop picked (tiers.js), or null. */
  get tier() { return this.sale ? tierOf(this.sale.cells.length) : null; }
  /** Featuring the shop picked (not for a grand shop: it is seen so already). */
  get featured() { return !!this.sale && this.tier !== 'grand' && $('#shop-featured').checked; }

  /** The photos for a shop's gallery (the first its tier has room for, of those picked). */
  setGallery(files) {
    const imgs = files.filter((f) => f.type.startsWith('image/') || /\.(heic|heif|avif)$/i.test(f.name)), max = TIERS[this.tier || 'grand'].gallery;
    if (imgs.length > max) toast(`This shop's gallery has room for ${max} photos: the first ${max} are kept.`);
    this.gallery = imgs.slice(0, max);
    $('#shop-gallery').value = '';
    galleryThumbs($('#shop-gallery-thumbs'), this.gallery, (k) => this.setGallery(this.gallery.filter((_, j) => j !== k)));
  }

  /** Pick the shop for sale at pixel (x, y) (or its walls): all of it but its walls, every pixel still free. */
  pickShop(x, y) {
    if (!medinaReady()) { toast('The map is still being drawn. Try again in a moment.'); return; }
    const sale = saleAt(x, y);
    if (!sale) { toast('That shop is not for sale. Look for the shops marked in gold.'); return; }
    if (sale.cells.some((i) => !this.viewer.isFree(i % N, (i / N) | 0))) {
      toast(sale.cells.some((i) => this.viewer.status(i % N, (i / N) | 0) === 'claimed') ? 'That shop has already been claimed.' : 'Someone is paying for that shop right now.');
      return;
    }
    if (sale.cells.length > this.limits.maxPixelsPerOrder) { toast('That shop is too large to claim in one order.', { type: 'error' }); return; }
    this.sel.clear();
    for (const i of sale.cells) this.sel.add(i);
    this.sale = sale;
    this.changed();
  }

  removeIdxs(idxs) {
    for (const i of idxs) this.sel.delete(i);
    this.changed();
  }

  bbox() {
    if (!this.sel.size) return null;
    let x0 = N, y0 = N, x1 = -1, y1 = -1;
    for (const idx of this.sel) {
      const x = idx % N, y = (idx / N) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  changed() {
    for (const idx of [...this.photos.keys()]) if (!this.sel.has(idx)) this.photos.delete(idx);
    if (this.sel.size === 0) { this.layoutChosen = false; this.sale = null; }
    if (this.sale && this.sale.cells.some((i) => !this.sel.has(i))) this.sale = null; // (a pixel of it taken away: no longer the whole shop)
    this.render();
  }

  // ------------------------------------------------------------ rendering

  render() {
    const n = this.sel.size;
    const box = this.bbox();
    const shop = !!this.sale;
    const isRect = !!box && (box.w * box.h === n || shop); // (a shop: one photo across the box round it)
    const price = this.state.priceCents;

    this.viewer.selectionBox = n > 1 && !shop ? box : null;
    $('#claim-empty').hidden = n > 0;
    this.demo.setActive(this.isOpen && n === 0);
    this.shopDemo.setActive(this.isOpen && n === 0);
    $('#claim-form').hidden = n === 0;
    $('#claim-foot').hidden = n === 0;
    $('#shop-fields').hidden = !shop;
    if (shop) this.renderTier();
    document.querySelector('.layout-seg').hidden = shop;

    // Choose a sensible layout (a shop: always one photo across it).
    const canPixel = !shop;
    const canBlock = isRect;
    if (shop) this.layout = 'block';
    else if (!this.layoutChosen) this.layout = isRect && n > 1 ? 'block' : 'pixel';
    if (this.layout === 'block' && !canBlock) this.layout = 'pixel';
    if (this.layout === 'pixel' && !canPixel && canBlock) this.layout = 'block';

    $('#sel-count').textContent = shop ? `A shop of ${fmt(n)} pixels` : `${fmt(n)} pixel${n === 1 ? '' : 's'}`;
    $('#sel-where').textContent = box ? (shop ? `at (${box.x}, ${box.y})` : isRect && n > 1 ? `${box.w}×${box.h} at (${box.x}, ${box.y})` : n === 1 ? `at (${box.x}, ${box.y})` : '') : '';
    // One pixel or one block has one address (a block's is its top-left pixel's; a shop's, one of its own).
    if (shop) renderAddress($('#sel-addr'), this.sale.cells[0] % N, (this.sale.cells[0] / N) | 0);
    else if (box && (n === 1 || isRect)) renderAddress($('#sel-addr'), box.x, box.y);
    else $('#sel-addr').hidden = true;

    for (const b of document.querySelectorAll('[data-layout]')) {
      const on = b.dataset.layout === this.layout;
      b.setAttribute('aria-selected', String(on));
      b.disabled = b.dataset.layout === 'block' ? !canBlock : !canPixel;
      b.title = b.dataset.layout === 'block' && !canBlock ? 'Select a solid rectangle of free pixels to use one photo' : '';
    }

    const hint = $('#layout-hint');
    hint.className = 'hint-text';
    if (this.layout === 'pixel') {
      hint.textContent = n === 1 ? 'A photo or a short text fills this pixel.' : 'Each pixel gets its own photo or text, and note.';
    } else if (shop) {
      hint.textContent = `Your ${this.blockKind === 'text' ? 'text' : 'photo'} is fitted to ${ratio(box.w, box.h)} and spread across the shop, inside its walls. Its name and icon appear on the map, its walls in its colour.`;
    } else if (this.blockKind === 'text') {
      hint.textContent = `Your text is drawn in a ${ratio(box.w, box.h)} frame and spread across the block. From afar each pixel shows the colour of its piece; up close the whole text appears.`;
    } else {
      hint.textContent = `Your photo is cropped to ${ratio(box.w, box.h)} and spread across the block. From afar each pixel shows the colour of its piece; up close the whole photo appears.`;
    }

    $('#layout-pixel').hidden = this.layout !== 'pixel' || !canPixel;
    $('#layout-block').hidden = this.layout !== 'block';

    if (this.layout === 'pixel' && canPixel) this.renderPixelList();
    if (this.layout === 'block') this.renderBlock(box);

    // Viewer previews
    this.viewer.previews.pixels = this.layout === 'pixel'
      ? new Map([...this.photos].map(([i, p]) => [i, p.thumb]))
      : new Map();
    this.viewer.previews.block = this.layout === 'block' && this.block?.near
      ? { ...box, img: this.block.near, shop: this.sale?.id }
      : null;
    this.viewer.invalidate();

    // Totals (a shop: its listing, its rectangle at the shop price, the rest of it at the lower one)
    const cur = this.state.currency;
    if (shop) {
      const inCore = this.sale.core.w * this.sale.core.h, rest = this.sale.rest;
      $('#total-desc').textContent = `Listing ${money(this.state.shopBasePriceCents, cur)} + ${fmt(inCore)} × ${money(this.state.shopPriceCents, cur)}${rest ? ` + ${fmt(rest)} × ${money(this.state.shopExtraPriceCents, cur)}` : ''}${this.featured ? ` + featured ${money(this.state.shopFeaturedPriceCents, cur)}` : ''}`;
    } else {
      const free = this.freeCount();
      $('#total-desc').textContent = free
        ? `${fmt(n)} pixel${n === 1 ? '' : 's'}: ${fmt(free)} free${n > free ? ` + ${fmt(n - free)} × ${money(price, cur)}` : ''}`
        : `${fmt(n)} pixel${n === 1 ? '' : 's'} × ${money(price, cur)}`;
    }
    const note = $('#free-note');
    note.hidden = shop || this.free.perVisitor === 0;
    note.textContent = this.free.left > 0
      ? `You have ${fmt(this.free.left)} free pixel${this.free.left === 1 ? '' : 's'} left (${fmt(this.free.perVisitor)} per person). Shops are always paid.`
      : `Your ${fmt(this.free.perVisitor)} free pixels are used up. Every pixel is ${money(price, cur)}.`;
    $('#total-amount').textContent = money(this.total(), cur);
    this.updatePayButton();
  }

  /** What the selection costs. */
  total() {
    return this.sale ? salePrice(this.sale, this.state, this.featured) : (this.sel.size - this.freeCount()) * this.state.priceCents;
  }

  /** What the shop picked is (a stall, a shop or a grand shop) and what that gives it: the form follows. */
  renderTier() {
    const tier = this.tier, T = TIERS[tier], cur = this.state.currency;
    const gets = {
      stall: 'seen close up on the map, a 10-second stop in the photo tour, a gallery of 2 and a week of visitor stats.',
      shop: 'seen from mid zoom, a 14-second tour stop, an offer, a menu and more links, a gallery of 4 and 90 days of visitor stats by source.',
      grand: 'seen from the whole wall, first in the search, a 20-second tour stop with a slideshow, an offer, a menu and more links, a gallery of 12, 90 days of stats by source, and a lane named after it.',
    }[tier];
    $('#shop-tier').replaceChildren(el('strong', { text: `A ${T.t.toLowerCase()} of ${fmt(this.sale.cells.length)} pixels: ` }), gets);
    $('#shop-extras').hidden = !T.extras;
    $('#shop-gallery-max').textContent = `(up to ${T.gallery} more photos)`;
    $('#shop-featured-row').hidden = tier === 'grand';
    document.querySelectorAll('.price-featured').forEach((e) => { e.textContent = money(this.state.shopFeaturedPriceCents, cur); });
    if (this.gallery.length > T.gallery) this.setGallery(this.gallery);
  }

  ready() {
    const n = this.sel.size;
    if (!n || this.busy) return false;
    if (this.layout === 'pixel') {
      return [...this.sel].every((i) => this.photos.has(i));
    }
    if ($('#layout-block').hidden || !this.block?.near) return false;
    if (this.sale && (!$('#shop-name').value.trim() || !$('#shop-category').value)) return false;
    return this.blockKind === 'text' ? hasText(this.blockText) : true;
  }

  updatePayButton() {
    const btn = $('#pay-btn');
    const n = this.sel.size;
    const ok = this.ready();
    btn.disabled = !ok || !$('#agree').checked;
    const free = this.total() === 0 && !this.sale;
    const amount = free ? 'for free' : money(this.total(), this.state.currency);
    if (this.busy) return;
    if (!ok && this.sale && !$('#shop-name').value.trim()) {
      btn.textContent = 'Name your shop';
    } else if (!ok && this.sale && !$('#shop-category').value) {
      btn.textContent = 'Choose what it is';
    } else if (!ok && this.layout === 'pixel') {
      const missing = [...this.sel].filter((i) => !this.photos.has(i)).length;
      btn.textContent = missing ? `Add ${missing} more photo${missing === 1 ? '' : 's'} or text` : free ? 'Claim for free' : `Pay ${amount}`;
    } else if (!ok) {
      btn.textContent = this.blockKind === 'text' ? 'Type your text' : 'Choose a photo';
    } else if (free) {
      btn.textContent = `Claim ${fmt(this.sel.size)} pixel${this.sel.size === 1 ? '' : 's'} for free`;
    } else if (!$('#agree').checked) {
      btn.textContent = `Pay ${amount}`;
    } else {
      btn.textContent = `Pay ${amount} with Stripe`;
    }
    $('#pay-fine').hidden = free;
  }

  renderPixelList() {
    const list = $('#pixel-list');
    const sorted = [...this.sel].sort((a, b) => a - b);
    $('#shared-note').hidden = !this.sameNote;
    list.replaceChildren(...sorted.map((idx) => this.pixelRow(idx)));
  }

  pixelRow(idx) {
    const x = idx % N, y = (idx / N) | 0;
    const p = this.photos.get(idx);
    const input = el('input', { type: 'file', accept: 'image/*', 'aria-label': `Photo for pixel ${x}, ${y}` });
    input.addEventListener('change', () => input.files[0] && this.setPixelPhoto(idx, input.files[0]));
    const thumb = el('label', { class: `thumb${p ? ' has-photo' : ''}`, title: p ? 'Change photo' : 'Choose photo' },
      p ? p.thumb : '+', input);
    const note = this.sameNote ? null : el('textarea', {
      class: 'note-input', rows: 2, maxlength: this.limits.maxNoteLength, placeholder: 'Note (optional)',
    });
    if (note) {
      note.value = p?.note ?? this.pendingNotes?.get(idx) ?? '';
      note.addEventListener('input', () => {
        const ph = this.photos.get(idx);
        if (ph) ph.note = note.value;
        else (this.pendingNotes ??= new Map()).set(idx, note.value);
      });
    }
    const adjust = p && !p.text ? el('button', { class: 'link crop-link', type: 'button', text: 'Adjust crop', onclick: () => this.editPixelCrop(idx) }) : null;
    const textLink = el('button', {
      class: 'link crop-link', type: 'button', text: p?.text ? 'Edit text' : p ? 'Use text instead' : 'Use text', onclick: () => this.editPixelText(idx),
    });
    return el('li', { class: `pixel-row${p ? '' : ' missing'}` },
      thumb,
      el('div', {}, el('div', { class: 'coord num', text: `pixel (${x}, ${y})` }), adjust, textLink, note),
      el('button', { class: 'icon-btn remove', 'aria-label': `Remove pixel ${x}, ${y}`, text: '×', onclick: () => this.removeIdxs([idx]) }),
    );
  }

  async setPixelPhoto(idx, file) {
    try {
      const { canvas } = await prepareImage(file, PIXEL_MAX_SIDE, false);
      const crop = new Crop(canvas, 1); // a pixel is square
      const note = this.photos.get(idx)?.note ?? this.pendingNotes?.get(idx) ?? '';
      this.photos.set(idx, { crop, thumb: crop.toCanvas(128), note });
      this.render();
    } catch {
      toast(`Couldn't read “${file.name}”. Try a JPEG or PNG.`, { type: 'error' });
    }
  }

  /** Open the framing dialog for one pixel's photo; Cancel (or Esc) restores the previous framing. */
  editPixelCrop(idx) {
    const p = this.photos.get(idx);
    if (!p) return;
    const dialog = $('#crop-dialog');
    const saved = p.crop.state;
    $('#crop-sub').textContent = `Choose which part of the photo fills pixel (${idx % N}, ${(idx / N) | 0}). Only this square is shown on the wall.`;
    dialog.returnValue = '';
    dialog.showModal();
    this.cropView.setCrop(p.crop); // after showModal, so the canvas can measure its space
    dialog.addEventListener('close', () => {
      if (dialog.returnValue === 'done') p.thumb = p.crop.toCanvas(128);
      else p.crop.state = saved;
      this.cropView.setCrop(null);
      this.render();
    }, { once: true });
  }

  /** Open the text dialog for one pixel; "Use this text" turns the pixel into a text tile. */
  editPixelText(idx) {
    const dialog = $('#text-dialog');
    const p = this.photos.get(idx);
    this.textEditor.state = p?.text ?? { ...this.lastTextStyle, text: '' };
    $('#text-sub').textContent = `Type a short text for pixel (${idx % N}, ${(idx / N) | 0}) and style it. It fills the square pixel.`;
    dialog.returnValue = '';
    dialog.showModal();
    this.paintTextDialog();
    this.textEditor.focus();
    dialog.addEventListener('close', () => {
      if (dialog.returnValue !== 'done') return;
      const st = this.textEditor.state;
      const src = textCanvas(st, 1, 1, 512);
      const crop = new Crop(src, 1);
      const note = this.photos.get(idx)?.note ?? this.pendingNotes?.get(idx) ?? '';
      this.photos.set(idx, { crop, thumb: crop.toCanvas(128), note, text: st });
      this.lastTextStyle = { ...st, text: '' };
      this.render();
    }, { once: true });
  }

  paintTextDialog() {
    const cv = $('#text-canvas');
    const W = Math.min(300, (cv.parentElement.clientWidth || 320) - 22);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.style.width = cv.style.height = `${W}px`;
    cv.width = cv.height = Math.round(W * dpr);
    const c = textCanvas(this.textEditor.state, 1, 1, cv.width);
    cv.getContext('2d').drawImage(c, 0, 0);
  }

  async addPixelPhotos(files) {
    const empty = [...this.sel].sort((a, b) => a - b).filter((i) => !this.photos.has(i));
    const list = [...files];
    if (!empty.length) {
      toast('Every selected pixel already has a photo. Select more pixels first, or click a thumbnail to replace it.');
      return;
    }
    const t = list.length > 3 ? toast(`Preparing ${list.length} photos…`, { spinner: true, timeout: 0 }) : null;
    for (let i = 0; i < Math.min(empty.length, list.length); i++) await this.setPixelPhoto(empty[i], list[i]);
    t?.close();
    if (list.length > empty.length) {
      toast(`${list.length - empty.length} extra photo${list.length - empty.length === 1 ? ' was' : 's were'} not used. Select more pixels to add them.`);
    }
  }

  async setBlockPhoto(file) {
    const t = toast('Preparing photo…', { spinner: true, timeout: 0 });
    try {
      const { canvas } = await prepareImage(file, BLOCK_MAX_SIDE, false);
      this.blocks.photo = { src: canvas, crop: null, near: null, far: null, key: null };
      this.blockKind = 'photo';
      this.render();
    } catch {
      toast(`Couldn't read “${file.name}”. Try a JPEG or PNG.`, { type: 'error' });
    } finally {
      t.close();
    }
  }

  renderBlock(box) {
    const text = this.blockKind === 'text';
    for (const b of document.querySelectorAll('[data-kind]')) b.classList.toggle('active', b.dataset.kind === this.blockKind);
    $('#block-text').hidden = !text;
    $('#block-change').hidden = text;
    $('#block-cropper').classList.toggle('text-mode', text);
    this.blockView.locked = text; // the text is laid out automatically; nothing to drag or zoom
    if (text && box && this.blocks.text?.key !== `${box.w}x${box.h}`) this.updateTextBlock(box);
    const has = !!this.block;
    $('#block-drop').hidden = has || text;
    $('#block-cropper').hidden = !has;
    $('#block-preview-row').hidden = !has;
    if (!has || !box) return;
    const key = `${box.w}x${box.h}`;
    if (!text && this.block.key !== key) {
      // New photo or a differently shaped block: frame it to the block's ratio, filled and centred.
      this.block.crop = new Crop(this.block.src, box.w / box.h);
      this.block.key = key;
    }
    this.block.box = box;
    if (this.blockView.crop !== this.block.crop) this.blockView.setCrop(this.block.crop);
    else this.blockView.changed();
    for (const b of document.querySelectorAll('[data-preview]')) b.classList.toggle('active', b.dataset.preview === this.preview);
  }

  /** Redraw the block's text tile (on every edit, and when the block changes shape). */
  updateTextBlock(box) {
    if (!box) return;
    const src = textCanvas(this.blockText, box.w, box.h, 1024);
    const old = this.blocks.text;
    this.blocks.text = { src, crop: new Crop(src, box.w / box.h), near: old?.near ?? null, far: old?.far ?? null, key: `${box.w}x${box.h}`, box };
    if (this.blockKind === 'text' && this.layout === 'block') {
      this.blockView.setCrop(this.blocks.text.crop);
      this.updatePayButton();
    }
  }

  /** The framing changed: refresh the previews (panel, "from afar" mosaic and the wall). */
  blockCropChanged() {
    const blk = this.block;
    if (!blk?.crop || !blk.box) return;
    const { w, h } = blk.box;
    blk.near = blk.crop.toCanvas(640);
    blk.far = averageCanvas(blk.near, w, h);
    if (this.layout === 'block') {
      this.viewer.previews.block = { ...blk.box, img: blk.near };
      this.viewer.invalidate();
    }
    this.updatePayButton();
  }

  paintBlock(ctx, W, H) {
    const blk = this.block;
    if (this.preview === 'far' && blk?.far) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(blk.far, 0, 0, W, H);
    } else {
      blk.crop.draw(ctx, W, H);
    }
  }

  // ------------------------------------------------------------ checkout

  /** Add the layout, notes and framed photos to the order form. */
  async addPhotos(fd) {
    if (this.layout === 'pixel') {
      const sorted = [...this.sel].sort((a, b) => a - b);
      const shared = $('#shared-note').value;
      fd.set('pixels', JSON.stringify(sorted.map((i) => [i % N, (i / N) | 0])));
      fd.set('notes', JSON.stringify(sorted.map((i) => (this.sameNote ? shared : this.photos.get(i).note || ''))));
      // Upload exactly the framed square of each photo.
      for (const i of sorted) {
        const p = this.photos.get(i);
        if (p.text) fd.append('photos', await pngBlob(textCanvas(p.text, 1, 1, PIXEL_TEXT_SIDE)), `pixel-${i}.png`);
        else fd.append('photos', await p.crop.toBlob(PIXEL_MAX_SIDE), `pixel-${i}.jpg`);
      }
    } else {
      const box = this.bbox();
      if (this.sale) { // a shop: which, and its card
        fd.set('shop', String(this.sale.id));
        for (const [k, f] of [['shopName', 'name'], ['shopCategory', 'category'], ['shopUrl', 'url'], ['shopColor', 'color'], ['shopDesc', 'desc'], ['shopHours', 'hours'], ['shopContact', 'contact'],
          ...(TIERS[this.tier].extras ? [['shopOffer', 'offer'], ['shopMenu', 'menu'], ['shopLinks', 'links']] : [])]) {
          fd.set(k, $(`#shop-${f}`).value.trim());
        }
        if (this.featured) fd.set('featured', 'true');
        for (const [k, file] of this.gallery.entries()) fd.append('gallery', (await prepareImage(file, GALLERY_SIDE)).blob, `gallery-${k + 1}.jpg`);
      } else fd.set('block', JSON.stringify(box));
      fd.set('note', $('#block-note').value);
      if (this.blockKind === 'text') {
        // Draw the text afresh at full resolution, so it stays sharp when zoomed in on the wall.
        const long = Math.max(1024, Math.min(BLOCK_MAX_SIDE, 256 * Math.max(box.w, box.h)));
        fd.append('photos', await pngBlob(textCanvas(this.blockText, box.w, box.h, long)), 'block.png');
      } else {
        fd.append('photos', await this.block.crop.toBlob(BLOCK_MAX_SIDE), 'block.jpg');
      }
    }
  }

  async pay() {
    if (!this.ready() || !$('#agree').checked) return;
    this.busy = true; // before the (async) photo encoding, so a double click can't order twice
    $('#pay-btn').disabled = true;
    const n = this.sel.size;
    const fd = new FormData();
    fd.set('agree', 'true');
    fd.set('layout', this.sale ? 'shop' : this.layout);
    try {
      await this.addPhotos(fd);
    } catch {
      this.busy = false;
      this.updatePayButton();
      toast('Could not prepare your photo. Please try choosing it again.', { type: 'error' });
      return;
    }

    const btn = $('#pay-btn');
    btn.disabled = true;
    btn.textContent = 'Uploading…';
    const t = toast('Uploading your photo' + (n > 1 && this.layout === 'pixel' ? 's' : '') + '…', { spinner: true, timeout: 0 });
    try {
      const res = await upload('/api/orders', fd, (p) => {
        btn.textContent = p < 1 ? `Uploading… ${Math.round(p * 100)}%` : this.total() === 0 && !this.sale ? 'Claiming…' : 'Preparing checkout…';
      });
      // A shop's owner key: kept in this browser, and shown once the shop is open.
      if (res.edit) rememberShop({ upload: res.edit.upload, key: res.edit.key, shop: this.sale?.id, name: $('#shop-name').value.trim(), order: res.orderId });
      t.update(res.free ? 'Claimed! Publishing your pixels…' : 'Opening secure checkout…', { spinner: true });
      window.location.href = res.checkoutUrl;
    } catch (err) {
      t.close();
      this.busy = false;
      if (err.status === 409 && err.data?.taken?.length) {
        if (this.sale) this.clear(); else this.removeIdxs(err.data.taken);
        await this.app.refreshState();
      }
      toast(err.message, { type: 'error', timeout: 7000 });
      this.loadFree();
      this.render();
    }
  }

  // ------------------------------------------------------------ events

  bind() {
    $('#claim-close').addEventListener('click', () => this.close());
    $('#sel-clear').addEventListener('click', () => this.clear());
    $('#sel-goto').addEventListener('click', () => {
      const b = this.bbox();
      if (b) this.viewer.focusRect(b.x, b.y, b.w, b.h);
    });
    for (const b of document.querySelectorAll('[data-tool]')) b.addEventListener('click', () => this.setTool(b.dataset.tool));
    for (const b of document.querySelectorAll('[data-layout]')) {
      b.addEventListener('click', () => { this.layout = b.dataset.layout; this.layoutChosen = true; this.render(); });
    }
    for (const b of document.querySelectorAll('[data-kind]')) {
      b.addEventListener('click', () => {
        this.blockKind = b.dataset.kind;
        this.render();
        if (this.blockKind === 'text') this.blockTextEditor.focus();
      });
    }
    // "Use this text" needs some text first.
    $('#text-done').addEventListener('click', (e) => {
      if (hasText(this.textEditor.state)) return;
      e.preventDefault();
      toast('Type some text first.');
      this.textEditor.focus();
    });
    for (const b of document.querySelectorAll('[data-preview]')) {
      b.addEventListener('click', () => { this.preview = b.dataset.preview; this.render(); });
    }
    $('#pixel-files').addEventListener('change', async (e) => {
      await this.addPixelPhotos(e.target.files);
      e.target.value = '';
    });
    $('#same-note').addEventListener('change', (e) => { this.sameNote = e.target.checked; this.render(); });
    $('#block-file').addEventListener('change', (e) => {
      if (e.target.files[0]) this.setBlockPhoto(e.target.files[0]);
      e.target.value = '';
    });
    $('#block-change').addEventListener('click', () => $('#block-file').click());
    for (const drop of [$('#block-drop'), $('#block-cropper')]) {
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('dragover'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
      drop.addEventListener('drop', (e) => {
        e.preventDefault();
        drop.classList.remove('dragover');
        const f = e.dataTransfer.files[0];
        if (f) this.setBlockPhoto(f);
      });
    }
    const note = $('#block-note');
    note.addEventListener('input', () => { $('#block-note-count').textContent = note.value.length; });
    $('#agree').addEventListener('change', () => this.updatePayButton());
    for (const f of ['#shop-name', '#shop-category']) $(f).addEventListener('input', () => this.updatePayButton());
    $('#shop-gallery').addEventListener('change', (e) => this.setGallery([...e.target.files]));
    $('#shop-featured').addEventListener('change', () => this.render());
    $('#pay-btn').addEventListener('click', () => this.pay());

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || e.target.closest('input, textarea, select, dialog')) return;
      if (e.key === 's' || e.key === 'S') this.setTool('select');
      if (e.key === 'm' || e.key === 'M') this.setTool('move');
    });
  }
}

/** Thumbnails of the photos picked for a gallery in `box`, each with a button to drop it (onRemove(k)). */
export function galleryThumbs(box, files, onRemove) {
  for (const img of box.querySelectorAll('img')) URL.revokeObjectURL(img.src);
  box.replaceChildren(...files.map((f, k) => el('span', { class: 'thumb' },
    el('img', { src: URL.createObjectURL(f), alt: '' }),
    el('button', { type: 'button', class: 'thumb-x', 'aria-label': 'Remove this photo', text: '×', onclick: () => onRemove(k) }))));
  box.hidden = !files.length;
}

function upload(url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.upload.onload = () => onProgress(1);
    xhr.onload = () => {
      const data = xhr.response || {};
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
      const err = new Error(data.error || `Upload failed (${xhr.status})`);
      err.status = xhr.status;
      err.data = data;
      reject(err);
    };
    xhr.onerror = () => reject(new Error('Network error while uploading. Please try again.'));
    xhr.send(formData);
  });
}
