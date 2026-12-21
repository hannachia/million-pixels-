// Choosing which part of a photo goes into the selected pixels.
//
// Crop holds the framing: a frame with the block's aspect ratio over the photo,
// zoomed relative to "cover" (z = 1: the photo just fills the frame, the default).
// Zooming out below 1 shows more of the photo, down to the whole photo with black
// edges (z = zMin); zooming in shows less. The framed area is exactly what gets
// uploaded, so the server's own centre crop leaves it unchanged.
//
// CropView wires a Crop to a canvas, a zoom slider and Fit / Fill buttons, with
// drag to move, and wheel or pinch to zoom.

const Z_MAX = 6;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Crop {
  constructor(src, aspect) {
    this.src = src;
    this.iw = src.naturalWidth || src.width;
    this.ih = src.naturalHeight || src.height;
    this.setAspect(aspect);
  }

  setAspect(aspect) {
    this.aspect = aspect;
    this.reset();
  }

  /** Back to the default: the photo fills the frame, centred. */
  reset() {
    this.z = 1;
    this.cx = this.iw / 2;
    this.cy = this.ih / 2;
  }

  /** Fit the whole photo inside the frame. */
  fit() {
    this.z = this.zMin;
    this.cx = this.iw / 2;
    this.cy = this.ih / 2;
  }

  // Frame units: the frame is 1 wide and 1/aspect tall.
  get coverScale() { return Math.max(1 / this.iw, 1 / this.aspect / this.ih); }
  get zMin() { return Math.min(1 / this.iw, 1 / this.aspect / this.ih) / this.coverScale; }
  get zMax() { return Z_MAX; }
  get scale() { return this.coverScale * this.z; } // frame units per photo pixel

  /** Keep the frame covered by the photo where possible; centre it on axes where it can't be. */
  clampPan() {
    const s = this.scale;
    const vw = 1 / s, vh = 1 / this.aspect / s; // visible photo pixels across the frame
    this.cx = vw >= this.iw ? this.iw / 2 : clamp(this.cx, vw / 2, this.iw - vw / 2);
    this.cy = vh >= this.ih ? this.ih / 2 : clamp(this.cy, vh / 2, this.ih - vh / 2);
  }

  setZoom(z, fx = 0.5, fy = 0.5) {
    // Keep the photo point under (fx, fy) of the frame where it is.
    const s0 = this.scale;
    const px = this.cx + (fx - 0.5) / s0, py = this.cy + (fy - 0.5) / this.aspect / s0;
    this.z = clamp(z, this.zMin, this.zMax);
    const s1 = this.scale;
    this.cx = px - (fx - 0.5) / s1;
    this.cy = py - (fy - 0.5) / this.aspect / s1;
    this.clampPan();
  }

  /** Move by a drag of (dx, dy) on a frame drawn W css px wide. */
  pan(dx, dy, W) {
    const k = this.scale * W;
    this.cx -= dx / k;
    this.cy -= dy / k;
    this.clampPan();
  }

  /** Draw the framed area into ctx at W x H (black where the photo does not reach). */
  draw(ctx, W, H) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const k = this.scale * W; // output px per photo pixel
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.src, W / 2 - this.cx * k, H / 2 - this.cy * k, this.iw * k, this.ih * k);
  }

  /** The framed area as a new canvas whose longest side is `long` px. */
  toCanvas(long) {
    const w = this.aspect >= 1 ? long : Math.max(1, Math.round(long * this.aspect));
    const h = this.aspect >= 1 ? Math.max(1, Math.round(long / this.aspect)) : long;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    this.draw(c.getContext('2d'), w, h);
    return c;
  }

  /** Longest side worth uploading: the frame's long side measured in photo pixels, capped at maxSide. */
  outputLong(maxSide) {
    const frameLong = this.aspect >= 1 ? 1 / this.scale : 1 / this.aspect / this.scale;
    return clamp(Math.round(frameLong), 64, maxSide);
  }

  toBlob(maxSide) {
    const c = this.toCanvas(this.outputLong(maxSide));
    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode photo'))), 'image/jpeg', 0.9));
  }

  get state() { return { z: this.z, cx: this.cx, cy: this.cy }; }
  set state(s) { Object.assign(this, s); this.clampPan(); }
}

export class CropView {
  /**
   * @param canvas  where the framed photo is shown (its CSS aspect-ratio is set here)
   * @param slider  <input type=range> for zoom
   * @param opts.onChange()            the framing changed (called at most once per frame)
   * @param opts.paint(ctx, W, H)      optional custom painter (e.g. the "from afar" mosaic)
   * @param opts.maxHeight             css px; tall frames are narrowed to fit
   */
  constructor(canvas, slider, { onChange, paint, maxHeight = 300 } = {}) {
    this.canvas = canvas;
    this.maxHeight = maxHeight;
    this.slider = slider;
    this.onChange = onChange;
    this.paint = paint;
    this.crop = null;
    this.locked = false; // true: show only, no dragging or zooming
    this.pending = false;
    this.pointers = new Map();

    slider.min = '0'; slider.max = '1000'; slider.step = '1';
    slider.addEventListener('input', () => {
      if (!this.crop) return;
      // The slider is logarithmic, so each step feels the same at any zoom.
      const { zMin, zMax } = this.crop;
      this.crop.setZoom(zMin * Math.pow(zMax / zMin, slider.value / 1000));
      this.changed(false);
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.crop || this.locked) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: this.crop.z };
      }
      canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev || !this.crop) return;
      const cur = { x: e.clientX, y: e.clientY };
      this.pointers.set(e.pointerId, cur);
      if (this.pointers.size >= 2 && this.pinch) {
        const [a, b] = [...this.pointers.values()];
        this.crop.setZoom(this.pinch.z * (Math.hypot(a.x - b.x, a.y - b.y) / this.pinch.d));
      } else {
        this.crop.pan(cur.x - prev.x, cur.y - prev.y, canvas.clientWidth);
      }
      this.changed();
    });
    const up = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (!this.pointers.size) canvas.classList.remove('dragging');
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => {
      if (!this.crop || this.locked) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      this.crop.setZoom(this.crop.z * Math.exp(-e.deltaY * unit * 0.002), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      this.changed();
    }, { passive: false });
  }

  setCrop(crop) {
    this.crop = crop;
    this.changed();
  }

  /** Zoom by a factor around the centre (the − / + buttons). */
  zoomBy(f) {
    if (!this.crop) return;
    this.crop.setZoom(this.crop.z * f);
    this.changed();
  }

  fit() { if (this.crop) { this.crop.fit(); this.changed(); } }
  fill() { if (this.crop) { this.crop.reset(); this.changed(); } }

  changed(syncSlider = true) {
    if (syncSlider && this.crop) {
      const { zMin, zMax, z } = this.crop;
      this.slider.value = String(Math.round((1000 * Math.log(z / zMin)) / Math.log(zMax / zMin)));
    }
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.onChange?.(); // first, so a custom painter sees the new framing
      this.render();
    });
  }

  render() {
    const c = this.canvas;
    if (!this.crop) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // As wide as the stage allows, but never taller than maxHeight (so tall blocks stay undistorted).
    const stage = c.parentElement;
    const avail = (stage?.clientWidth || 340) - 22;
    const W = Math.max(40, Math.min(avail, this.maxHeight * this.crop.aspect)), H = W / this.crop.aspect;
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    }
    const ctx = c.getContext('2d');
    if (this.paint) this.paint(ctx, c.width, c.height);
    else this.crop.draw(ctx, c.width, c.height);
  }
}
