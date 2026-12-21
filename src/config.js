import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Load .env if present (Node >= 20.12 has this built in).
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envFile);
}

const env = process.env;
const int = (v, d) => (v === undefined || v === '' ? d : parseInt(v, 10));
const bool = (v, d = false) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));

const DATA_DIR = path.resolve(ROOT, env.DATA_DIR || 'data');

export const config = {
  root: ROOT,
  port: int(env.PORT, 3000),
  baseUrl: (env.BASE_URL || `http://localhost:${int(env.PORT, 3000)}`).replace(/\/+$/, ''),
  trustProxy: env.TRUST_PROXY === undefined || env.TRUST_PROXY === '' ? false
    : /^\d+$/.test(env.TRUST_PROXY) ? parseInt(env.TRUST_PROXY, 10)
    : bool(env.TRUST_PROXY, false) || env.TRUST_PROXY,
  isProduction: env.NODE_ENV === 'production',

  // The wall
  wallSize: 1000,                       // 1000 x 1000 = 1,000,000 pixels
  priceCents: int(env.PRICE_PER_PIXEL_CENTS, 100),                     // a single pixel, or one of a block
  shopBasePriceCents: int(env.SHOP_BASE_PRICE_CENTS, 4900),           // a shop for sale: its listing (name, link, edits, stats…)
  shopPriceCents: int(env.SHOP_PRICE_PER_PIXEL_CENTS, 500),            // …and a pixel in the rectangle inside it
  shopExtraPriceCents: int(env.SHOP_PRICE_PER_EXTRA_PIXEL_CENTS, 250), // …and a pixel of the rest of a shop not quite rectangular
  shopFeaturedPriceCents: int(env.SHOP_FEATURED_PRICE_CENTS, 4900),    // featuring a shop: seen like a grand one
  currency: (env.CURRENCY || 'eur').toLowerCase(),
  // Free pixels each visitor may claim before paying (single pixels and blocks only: shops and
  // featuring are always paid). Counted per visitor cookie AND per network address. 0 turns it off.
  freePixelsPerVisitor: Math.max(0, int(env.FREE_PIXELS_PER_VISITOR, 5)),

  // Limits
  maxPixelsPerOrder: int(env.MAX_PIXELS_PER_ORDER, 10000),  // single pixels, a block or a shop
  maxUploadMb: int(env.MAX_UPLOAD_MB, 15),
  maxNoteLength: int(env.MAX_NOTE_LENGTH, 500),
  maxPendingOrdersPerIp: int(env.MAX_PENDING_ORDERS_PER_IP, 3),
  maxReservedPixels: int(env.MAX_RESERVED_PIXELS, 100000), // across all open checkouts
  reservationMinutes: 30,               // Stripe Checkout minimum session lifetime

  // Stripe
  stripeSecretKey: env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
  stripeAutomaticTax: bool(env.STRIPE_AUTOMATIC_TAX, false),
  // Optional: limit checkout to some Stripe payment methods (comma-separated, e.g. "card"). Empty = whatever is
  // turned on in the Stripe Dashboard (Settings, Payment methods), which includes cards, Apple Pay and Google Pay.
  stripeAllowedPaymentMethods: (env.STRIPE_ALLOWED_PAYMENT_METHODS || '').split(',').map((m) => m.trim()).filter(Boolean),
  stripeApiBase: env.STRIPE_API_BASE || '', // only for testing against stripe-mock
  allowTestModeInProduction: bool(env.ALLOW_TEST_MODE_IN_PRODUCTION, false),

  // Admin
  adminEmail: (env.ADMIN_EMAIL || '').trim().toLowerCase(), // the login name; empty = the old name "admin"
  adminPassword: env.ADMIN_PASSWORD || '',

  // Storage
  dataDir: DATA_DIR,
  dbFile: path.join(DATA_DIR, 'wall.sqlite'),
  tilesDir: path.join(DATA_DIR, 'tiles'),
  uploadsDir: path.join(DATA_DIR, 'uploads'),
  tmpDir: path.join(DATA_DIR, 'tmp'),
  colormapFile: path.join(DATA_DIR, 'colormap.png'),
};

config.testMode = !config.stripeSecretKey;

for (const dir of [config.dataDir, config.tilesDir, config.uploadsDir, config.tmpDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
