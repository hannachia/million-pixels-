// Minimal in-memory fixed-window rate limiter, keyed per client.

/** Expand an IPv6 address into its 8 groups. */
function ipv6Groups(ip) {
  const [head, tail] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail !== undefined && tail ? tail.split(':') : [];
  const fill = tail !== undefined ? Array(Math.max(0, 8 - h.length - t.length)).fill('0') : [];
  return [...h, ...fill, ...t];
}

/**
 * Who is this client? IPv4 address, or the /64 prefix for IPv6 (one home or
 * phone usually controls a whole /64, so per-address limits would be useless).
 */
export function clientKey(req) {
  const ip = String(req.ip || '').replace(/%.*$/, '');
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  if (!ip.includes(':')) return ip;
  return `${ipv6Groups(ip).slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

export function rateLimit({ max, windowMs, message = 'Too many requests, please slow down.' }) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const key = clientKey(req);
    const n = (hits.get(key) || 0) + 1;
    hits.set(key, n);
    if (n > max) return res.status(429).json({ error: message });
    next();
  };
}
