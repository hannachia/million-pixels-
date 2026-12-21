// Minimal stateful fake of the Stripe endpoints the app uses.
import http from 'node:http';
const sessions = new Map(); const refunds = []; const log = [];
let failRefunds = 0;
let n = 0;
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const params = Object.fromEntries(new URLSearchParams(body));
    const url = new URL(req.url, 'http://x');
    log.push({ method: req.method, path: url.pathname, params, auth: req.headers.authorization?.slice(0, 20) });
    let m;
    if (req.method === 'POST' && url.pathname === '/v1/checkout/sessions') {
      // Stripe API 2026-09-30 removed this parameter and rejects it; the fake does too, so a regression shows up in the tests.
      if (Object.keys(params).some((k) => k.startsWith('payment_method_types'))) return send(res, 400, { error: { type: 'invalid_request_error', param: 'payment_method_types', message: 'The `payment_method_types` parameter is no longer supported when creating a Checkout Session.' } });
      const id = `cs_test_${++n}`;
      const s = { id, object: 'checkout.session', status: 'open', payment_status: 'unpaid', url: `https://checkout.stripe.test/pay/${id}`,
        metadata: { order_id: params['metadata[order_id]'] }, client_reference_id: params.client_reference_id, payment_intent: null,
        expires_at: +params.expires_at, customer_details: null, params };
      sessions.set(id, s); return send(res, 200, s);
    }
    if ((m = /^\/v1\/checkout\/sessions\/([^/]+)$/.exec(url.pathname)) && req.method === 'GET') {
      const s = sessions.get(m[1]); return s ? send(res, 200, s) : send(res, 404, { error: { message: 'No such session', type: 'invalid_request_error' } });
    }
    if ((m = /^\/v1\/checkout\/sessions\/([^/]+)\/expire$/.exec(url.pathname))) {
      const s = sessions.get(m[1]);
      if (!s || s.status !== 'open') return send(res, 400, { error: { message: 'Only open sessions can be expired', type: 'invalid_request_error' } });
      s.status = 'expired'; return send(res, 200, s);
    }
    if (url.pathname === '/v1/refunds' && req.method === 'POST') {
      if (failRefunds > 0) { failRefunds--; return send(res, 500, { error: { message: 'Simulated Stripe outage', type: 'api_error' } }); }
      const s = [...sessions.values()].find((x) => x.payment_intent === params.payment_intent);
      const full = params.amount === undefined;
      const r = { id: `re_test_${++n}`, object: 'refund', amount: full ? (s?.amount_total ?? 0) : +params.amount, full,
        payment_intent: params.payment_intent, status: 'succeeded', idempotencyKey: req.headers['idempotency-key'] };
      refunds.push(r); return send(res, 200, r);
    }
    // test controls
    if ((m = /^\/_test\/complete\/([^/]+)$/.exec(url.pathname))) {
      const s = sessions.get(m[1]); s.status = 'complete'; s.payment_status = url.searchParams.get('unpaid') ? 'unpaid' : 'paid';
      s.payment_intent = `pi_test_${m[1]}`; s.customer_details = { email: 'buyer@example.com' };
      s.amount_total = (+s.params['line_items[0][quantity]']) * (+s.params['line_items[0][price_data][unit_amount]']);
      return send(res, 200, s);
    }
    if (url.pathname === '/_test/fail-refunds') { failRefunds = +url.searchParams.get('n'); return send(res, 200, { failRefunds }); }
    if (url.pathname === '/_test/state') return send(res, 200, { sessions: [...sessions.values()], refunds, log });
    send(res, 404, { error: { message: 'unknown ' + url.pathname } });
  });
}).listen(+(process.env.FAKE_STRIPE_PORT || 12111), () => console.log('[fake-stripe] listening'));
