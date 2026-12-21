import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { config } from './config.js';
import { UserError } from './errors.js';

sharp.cache(false);

const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'gif', 'avif', 'heif', 'tiff']);
// The browser already shrinks photos to <= 4096px, so 30 MP is plenty and blocks decompression bombs.
const INPUT = { limitInputPixels: 30_000_000, autoOrient: true };
const WORK_MAX = 4096; // longest side of the image used to cut zoom tiles
const DISPLAY_MAX = 1000; // longest side of the photo shown in the info card and spotlight

export const uploadDir = (uploadId) => path.join(config.uploadsDir, uploadId);

// Bump when stored display photos change format (v2: cropped to the pixels' shape), so
// browsers do not keep showing a cached older version.
const MEDIA_VERSION = 2;
/** Public URL of an upload's display photo (rev: bumped each time its owner changes it). */
export const mediaUrl = (uploadId, rev = 0) => `/media/${uploadId}.webp?v=${MEDIA_VERSION}.${rev}`;
/** A shop's gallery photo n (1…GALLERY_MAX, the most a tier has: tiers.js), its file and its public URL. */
export { GALLERY_MAX } from '../public/js/tiers.js';
export const galleryFile = (uploadId, n) => path.join(uploadDir(uploadId), `gallery-${n}.webp`);
export const galleryUrl = (uploadId, n, rev = 0) => `/media/${uploadId}-g${n}.webp?v=${rev}`;
export const displayFile = (uploadId) => path.join(uploadDir(uploadId), 'display.webp');
export const workFile = (uploadId) => path.join(uploadDir(uploadId), 'work.webp');

/**
 * Size of the display photo for a w x h block: the largest w:h rectangle that
 * fits the (iw x ih) photo, scaled down so neither side exceeds DISPLAY_MAX.
 * Single pixels are square, so their photo is a centred square of at most 1000x1000.
 */
export function displaySize(iw, ih, w, h) {
  const a = w / h;
  const [cw, ch] = iw / ih > a ? [ih * a, ih] : [iw, iw / a];
  const f = Math.min(1, DISPLAY_MAX / Math.max(cw, ch));
  return [Math.max(1, Math.round(cw * f)), Math.max(1, Math.round(ch * f))];
}

/**
 * Pixels per wall cell in the work image. Single pixels get the full 256px
 * tile; large blocks get less so the work image stays <= 4096px.
 */
export const cellResolution = (w, h) => Math.max(1, Math.min(256, Math.floor(WORK_MAX / Math.max(w, h))));

// At most two photos are decoded at once, so big uploads can't starve tile serving.
let active = 0;
const waiting = [];
async function withSlot(fn) {
  while (active >= 2) await new Promise((r) => waiting.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

/**
 * Validate and process one uploaded photo for a w x h block of pixels.
 *  - display.webp: the part of the photo that is on the wall (centre-cropped to the
 *                  block's shape, max 1000x1000), shown when someone clicks it
 *  - work.webp:    the photo cropped to the block's aspect ratio, used to cut tiles
 * Returns the average colour of each cell as a w*h*3 byte buffer.
 */
export function processUpload(input, w, h, uploadId) {
  return withSlot(() => processUploadNow(input, w, h, uploadId));
}

async function processUploadNow(input, w, h, uploadId) {
  let meta;
  try {
    meta = await sharp(input, INPUT).metadata();
  } catch {
    throw new UserError('One of the files is not an image we can read. Please use JPEG, PNG, WebP or GIF.');
  }
  if (!ACCEPTED.has(meta.format)) {
    throw new UserError(`Unsupported image format (${meta.format}). Please use JPEG, PNG, WebP or GIF.`);
  }

  const dir = uploadDir(uploadId);
  await fs.mkdir(dir, { recursive: true });

  // EXIF orientations 5-8 rotate by 90°, so width and height swap after autoOrient.
  const [iw, ih] = (meta.orientation || 1) >= 5 ? [meta.height, meta.width] : [meta.width, meta.height];
  const [dw, dh] = displaySize(iw, ih, w, h);
  await sharp(input, INPUT)
    .flatten({ background: '#000000' })
    .resize(dw, dh, { fit: 'cover', position: 'centre' })
    .webp({ quality: 82 })
    .toFile(displayFile(uploadId));

  const S = cellResolution(w, h);
  const { data, info } = await sharp(input, INPUT)
    .flatten({ background: '#000000' })
    .resize(w * S, h * S, { fit: 'cover', position: 'centre' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Exact mean colour of every S x S cell.
  const colors = Buffer.alloc(w * h * 3);
  const W = info.width;
  const ch = info.channels;
  const area = S * S;
  for (let cy = 0; cy < h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      let r = 0, g = 0, b = 0;
      for (let y = cy * S; y < (cy + 1) * S; y++) {
        let o = (y * W + cx * S) * ch;
        for (let x = 0; x < S; x++, o += ch) {
          r += data[o];
          g += data[o + 1];
          b += data[o + 2];
        }
      }
      const c = (cy * w + cx) * 3;
      colors[c] = Math.round(r / area);
      colors[c + 1] = Math.round(g / area);
      colors[c + 2] = Math.round(b / area);
    }
  }

  await sharp(data, { raw: { width: info.width, height: info.height, channels: ch } })
    .webp({ quality: 92 })
    .toFile(workFile(uploadId));

  return { colors };
}

/** Save a shop's gallery photo to file: any shape, at most DISPLAY_MAX on its longest side. */
export function saveGalleryPhoto(input, file) {
  return withSlot(async () => {
    let meta;
    try {
      meta = await sharp(input, INPUT).metadata();
    } catch {
      throw new UserError('One of the gallery files is not an image we can read. Please use JPEG, PNG, WebP or GIF.');
    }
    if (!ACCEPTED.has(meta.format)) throw new UserError(`Unsupported image format (${meta.format}). Please use JPEG, PNG, WebP or GIF.`);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await sharp(input, INPUT).flatten({ background: '#000000' })
      .resize(DISPLAY_MAX, DISPLAY_MAX, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 }).toFile(file);
  });
}

export async function deleteUploadFiles(uploadId) {
  await fs.rm(uploadDir(uploadId), { recursive: true, force: true });
}
