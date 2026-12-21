// Consistent copy of the database (safe while the site is running): npm run backup
// Photos and tiles live in DATA_DIR too: copy that whole folder as well (the database alone is not enough).
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../src/config.js';
import { db } from '../src/db.js';

const dir = path.join(path.dirname(config.dbFile), 'backups');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `db-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`);
await db.backup(file);
for (const old of fs.readdirSync(dir).filter((f) => f.startsWith('db-')).sort().slice(0, -14)) fs.rmSync(path.join(dir, old)); // keep the last 14
console.log('Backup written to', file);
