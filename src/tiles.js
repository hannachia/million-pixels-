// Zoom tile pyramid.
//
// The wall is drawn from two layers:
//   * colormap.png – 1000x1000, one average colour per pixel (used when zoomed out)
//   * tiles        – 256x256 WebP images, used when zoomed in
//
// At zoom level L each wall pixel is 2^L screen pixels wide, so one tile covers
// 256 / 2^L wall pixels per side:
//   L=3 → 32x32 pixels per tile (8px each)      L=6 → 4x4  (64px each)
//   L=4 → 16x16 (16px each)                     L=7 → 2x2  (128px each)
//   L=5 → 8x8   (32px each)                     L=8 → 1x1  (the full 256px photo)
//
// Level 8 tiles are cut from each upload; every lower level is built from its
// four children, so a purchase only touches one tile per level per pixel.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { cellsOf } from './cells.js';
import { config } from './config.js';

export const TILE = 256;
export const MIN_LEVEL = 3;
export const MAX_LEVEL = 8;
export const cellsPerTile = (L) => TILE >> L;

export function tilePath(L, tx, ty) {
  return path.join(config.tilesDir, String(L), String(ty), `${tx}.webp`);
}

export async function mapLimit(items, limit, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  });
  await Promise.all(workers);
}

async function writeAtomic(pipeline, file) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await pipeline.toFile(tmp);
  await fs.rename(tmp, file);
}

const exists = (p) => fs.access(p).then(() => true, () => false);

/**
 * Cut the level-8 tiles (one 256x256 image per wall pixel) for an upload from
 * its work image, which is exactly (w*S) x (h*S) pixels: for each pixel it covers
 * (a shop's own, within the rectangle round it).
 * Returns the [x, y] wall cells that were written.
 */
export async function writeUploadTiles(upload, workFile) {
  const { data, info } = await sharp(workFile)
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const S = info.width / upload.w;
  if (!Number.isInteger(S) || info.height / upload.h !== S || info.channels !== 3) {
    throw new Error(`work image for ${upload.id} has unexpected size ${info.width}x${info.height}x${info.channels}`);
  }

  const cells = cellsOf(upload).map((idx) => [(idx % config.wallSize) - upload.x, Math.floor(idx / config.wallSize) - upload.y]); // (a shop: only its own pixels)

  await mapLimit(cells, 4, async ([dx, dy]) => {
    const sub = Buffer.allocUnsafe(S * S * 3);
    for (let row = 0; row < S; row++) {
      const start = ((dy * S + row) * info.width + dx * S) * 3;
      data.copy(sub, row * S * 3, start, start + S * 3);
    }
    let img = sharp(sub, { raw: { width: S, height: S, channels: 3 } });
    if (S !== TILE) img = img.resize(TILE, TILE, { fit: 'fill' });
    await writeAtomic(img.webp({ quality: 80 }), tilePath(MAX_LEVEL, upload.x + dx, upload.y + dy));
  });

  return cells.map(([dx, dy]) => [upload.x + dx, upload.y + dy]);
}

export async function deleteLevel8Tiles(cells) {
  await mapLimit(cells, 8, ([x, y]) => fs.rm(tilePath(MAX_LEVEL, x, y), { force: true }));
}

/** Rebuild one tile at level L from its four children at level L+1. */
async function rebuildTile(L, tx, ty) {
  const half = TILE / 2;
  const children = [
    [2 * tx, 2 * ty, 0, 0],
    [2 * tx + 1, 2 * ty, half, 0],
    [2 * tx, 2 * ty + 1, 0, half],
    [2 * tx + 1, 2 * ty + 1, half, half],
  ];
  const composites = [];
  for (const [cx, cy, left, top] of children) {
    const p = tilePath(L + 1, cx, cy);
    if (!(await exists(p))) continue;
    const { data, info } = await sharp(p)
      .ensureAlpha()
      .resize(half, half, { fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    composites.push({ input: data, raw: { width: info.width, height: info.height, channels: 4 }, left, top });
  }

  const out = tilePath(L, tx, ty);
  if (composites.length === 0) {
    await fs.rm(out, { force: true });
    return;
  }
  const img = sharp({
    create: { width: TILE, height: TILE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).composite(composites);
  await writeAtomic(img.webp({ quality: 78, alphaQuality: 90 }), out);
}

/**
 * Given changed level-8 cells, rebuild every ancestor tile down to level 3.
 * Returns the affected level-3 tiles as [bx, by] (one per 32x32 block).
 */
export async function rebuildPyramid(level8Cells) {
  let current = level8Cells;
  for (let L = MAX_LEVEL - 1; L >= MIN_LEVEL; L--) {
    const seen = new Set();
    const parents = [];
    for (const [tx, ty] of current) {
      const px = tx >> 1;
      const py = ty >> 1;
      const key = px * 100000 + py;
      if (!seen.has(key)) {
        seen.add(key);
        parents.push([px, py]);
      }
    }
    await mapLimit(parents, 4, ([px, py]) => rebuildTile(L, px, py));
    current = parents;
  }
  return current;
}
