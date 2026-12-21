import Database from 'better-sqlite3';
import { config } from './config.js';

export const db = new Database(config.dbFile);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS orders (
  id                    TEXT PRIMARY KEY,
  status                TEXT NOT NULL,      -- pending | processing | paid | live | expired | cancelled | conflict | refunded
  layout                TEXT NOT NULL,      -- pixel | block | shop | feature (featuring a shop already open)
  pixel_count           INTEGER NOT NULL,
  amount_cents          INTEGER NOT NULL,
  currency              TEXT NOT NULL,
  stripe_session_id     TEXT,
  stripe_payment_intent TEXT,
  email                 TEXT,
  ip                    TEXT,
  created_at            INTEGER NOT NULL,
  reserved_until        INTEGER NOT NULL,
  paid_at               INTEGER,
  refunded_cents        INTEGER NOT NULL DEFAULT 0,
  paid_cents            INTEGER,                -- what Stripe actually charged (incl. tax)
  free_pixels           INTEGER NOT NULL DEFAULT 0, -- how many of pixel_count came out of the buyer's free allowance
  voter                 TEXT                    -- the buyer's anonymous visitor cookie (to count the free allowance)
);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS orders_session ON orders(stripe_session_id);

CREATE TABLE IF NOT EXISTS uploads (
  id             TEXT PRIMARY KEY,
  order_id       TEXT NOT NULL REFERENCES orders(id),
  x              INTEGER NOT NULL,
  y              INTEGER NOT NULL,
  w              INTEGER NOT NULL,
  h              INTEGER NOT NULL,
  note           TEXT NOT NULL DEFAULT '',
  colors         BLOB NOT NULL,             -- w*h*3 bytes: average RGB of each pixel cell
  shop           INTEGER,                   -- the shop claimed (its id on the medina map)
  cells          BLOB,                      -- the pixels it covers (4 bytes each), if not all of x, y, w, h
  shop_name      TEXT,                      -- the shop as its buyer names it
  shop_category  TEXT,                      -- …what it is (a key of SHOP_CATEGORIES)
  shop_url       TEXT,                      -- …and its website
  shop_color     TEXT,                      -- …its colour (#rrggbb): its walls, its awning
  shop_desc      TEXT,                      -- …what it says of itself
  shop_hours     TEXT,                      -- …when it is open
  shop_contact   TEXT,                      -- …how to reach it
  gallery        INTEGER NOT NULL DEFAULT 0, -- …how many more photos it shows (gallery-1.webp…)
  owner_hash     TEXT,                      -- sha256 of the owner's edit key (a shop's buyer can change it later)
  rev            INTEGER NOT NULL DEFAULT 0, -- bumped each time the owner changes its photos
  featured       INTEGER NOT NULL DEFAULT 0, -- a shop seen like a grand one (an upgrade, at checkout or later)
  shop_offer     TEXT,                      -- a shop's or grand shop's current offer…
  shop_menu      TEXT,                      -- …its menu or price list, a line an item…
  shop_links     TEXT,                      -- …and its other links (JSON array of http(s) URLs)
  status         TEXT NOT NULL,             -- pending | live | removed | expired
  tiles_ready    INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL,
  removed_at     INTEGER,
  removed_reason TEXT,
  reports_open   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS uploads_order ON uploads(order_id);
CREATE INDEX IF NOT EXISTS uploads_status ON uploads(status);

-- One row per claimed or reserved pixel. idx = y * 1000 + x.
CREATE TABLE IF NOT EXISTS pixels (
  idx       INTEGER PRIMARY KEY,
  upload_id TEXT NOT NULL,
  order_id  TEXT NOT NULL,
  state     TEXT NOT NULL,                  -- reserved | live
  color     INTEGER NOT NULL                -- 0xRRGGBB
);
CREATE INDEX IF NOT EXISTS pixels_upload ON pixels(upload_id);
CREATE INDEX IF NOT EXISTS pixels_order ON pixels(order_id);
CREATE INDEX IF NOT EXISTS pixels_state ON pixels(state);

CREATE TABLE IF NOT EXISTS reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  upload_id  TEXT NOT NULL,
  reason     TEXT NOT NULL,
  ip         TEXT,
  created_at INTEGER NOT NULL,
  resolved   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS reports_upload ON reports(upload_id);

-- Cache-busting version per 32x32-pixel block of the wall (= one zoom-level-3 tile).
CREATE TABLE IF NOT EXISTS tile_versions (
  bx INTEGER NOT NULL,
  by INTEGER NOT NULL,
  v  INTEGER NOT NULL,
  PRIMARY KEY (bx, by)
);

-- One like per anonymous visitor (cookie) per photo.
CREATE TABLE IF NOT EXISTS likes (
  upload_id  TEXT NOT NULL,
  voter      TEXT NOT NULL,
  ip         TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (upload_id, voter)
);

-- A shop's visitors, a day at a time (its owner sees them), and who has been counted already that day.
CREATE TABLE IF NOT EXISTS shop_stats (
  upload_id TEXT NOT NULL,
  day       TEXT NOT NULL,                  -- YYYY-MM-DD (UTC)
  views     INTEGER NOT NULL DEFAULT 0,
  clicks    INTEGER NOT NULL DEFAULT 0,     -- on its website
  PRIMARY KEY (upload_id, day)
);
CREATE TABLE IF NOT EXISTS shop_sources (  -- where a day's views came from (tiers.js SOURCES)
  upload_id TEXT NOT NULL,
  day       TEXT NOT NULL,
  source    TEXT NOT NULL,
  views     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (upload_id, day, source)
);
CREATE TABLE IF NOT EXISTS shop_seen (
  upload_id TEXT NOT NULL,
  voter     TEXT NOT NULL,
  day       TEXT NOT NULL,
  kind      TEXT NOT NULL,
  PRIMARY KEY (upload_id, voter, day, kind)
);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS webhook_events (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL,
  received_at INTEGER NOT NULL
);
`);

// Lightweight migrations for databases created by older versions.
const hasColumn = (table, col) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);
if (!hasColumn('orders', 'paid_cents')) db.exec('ALTER TABLE orders ADD COLUMN paid_cents INTEGER');
if (!hasColumn('uploads', 'shop')) db.exec('ALTER TABLE uploads ADD COLUMN shop INTEGER');
if (!hasColumn('uploads', 'cells')) db.exec('ALTER TABLE uploads ADD COLUMN cells BLOB');
for (const col of ['shop_name', 'shop_category', 'shop_url', 'shop_color', 'shop_desc', 'shop_hours', 'shop_contact', 'owner_hash', 'shop_offer', 'shop_menu', 'shop_links']) {
  if (!hasColumn('uploads', col)) db.exec(`ALTER TABLE uploads ADD COLUMN ${col} TEXT`);
}
for (const col of ['gallery', 'rev', 'featured']) if (!hasColumn('uploads', col)) db.exec(`ALTER TABLE uploads ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 0`);
if (!hasColumn('orders', 'feature_upload')) db.exec('ALTER TABLE orders ADD COLUMN feature_upload TEXT'); // (a 'feature' order: the shop it features)
if (!hasColumn('orders', 'free_pixels')) db.exec('ALTER TABLE orders ADD COLUMN free_pixels INTEGER NOT NULL DEFAULT 0');
if (!hasColumn('orders', 'voter')) db.exec('ALTER TABLE orders ADD COLUMN voter TEXT');
db.exec('CREATE INDEX IF NOT EXISTS orders_ip ON orders(ip)');
db.exec('CREATE INDEX IF NOT EXISTS orders_voter ON orders(voter)');

export const now = () => Date.now();
