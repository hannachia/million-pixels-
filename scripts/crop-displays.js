// One-off upgrade: crop display photos saved by older versions (the whole photo,
// up to 1200px) to the part that is on the wall (square for single pixels, the
// block's shape for blocks, max 1000x1000). Safe to run more than once, and
// safe while the server is running.
//
//   npm run crop-displays
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { db } from '../src/db.js';
import { displayFile, displaySize } from '../src/images.js';
import { mapLimit } from '../src/tiles.js';

sharp.cache(false);
const uploads = db.prepare("SELECT id, w, h FROM uploads WHERE status IN ('pending', 'live')").all();
let cropped = 0, missing = 0;

await mapLimit(uploads, 4, async (u) => {
  const file = displayFile(u.id);
  let meta;
  try {
    meta = await sharp(file).metadata();
  } catch {
    missing++;
    return;
  }
  const [dw, dh] = displaySize(meta.width, meta.height, u.w, u.h);
  if (dw === meta.width && dh === meta.height) return; // already done
  const tmp = `${file}.tmp`;
  await sharp(file).resize(dw, dh, { fit: 'cover', position: 'centre' }).webp({ quality: 82 }).toFile(tmp);
  await fs.rename(tmp, file);
  cropped++;
});

console.log(`Cropped ${cropped} of ${uploads.length} photos${missing ? ` (${missing} display files missing)` : ''}.`);
