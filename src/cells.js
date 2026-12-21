// The wall pixels an upload covers: its whole rectangle, or (a shop) only the cells listed.
import { config } from './config.js';

const N = config.wallSize;
export const idxOf = (x, y) => y * N + x;

/** Pixel indexes as stored in uploads.cells: 4 bytes each. */
export function packCells(cells) {
  const buf = Buffer.alloc(cells.length * 4);
  cells.forEach((idx, k) => buf.writeUInt32LE(idx, k * 4));
  return buf;
}

export function cellsOf(u) {
  if (u.cells) {
    if (Array.isArray(u.cells)) return u.cells;
    const out = [];
    for (let k = 0; k < u.cells.length; k += 4) out.push(u.cells.readUInt32LE(k));
    return out;
  }
  const out = [];
  for (let dy = 0; dy < u.h; dy++) for (let dx = 0; dx < u.w; dx++) out.push(idxOf(u.x + dx, u.y + dy));
  return out;
}
