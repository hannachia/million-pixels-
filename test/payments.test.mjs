// Integration test of the payment flow against a fake Stripe API (see test/run.mjs).
import sharp from 'sharp';
import Stripe from 'stripe';
import { getMedina } from '../public/js/medina.js';
const APP = process.env.APP_URL, FAKE = process.env.FAKE_STRIPE_URL;
const stripe = new Stripe('sk_test_fake');
const SECRET = process.env.STRIPE_WEBHOOK_SECRET;
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const j = (r) => r.json();
const img = new Blob([await sharp({ create: { width: 400, height: 300, channels: 3, background: '#3a7bd5' } }).jpeg().toBuffer()], { type: 'image/jpeg' });

async function order(layout, spec, ip) {
  const fd = new FormData();
  fd.set('agree', 'true'); fd.set('layout', layout);
  if (layout === 'block') { fd.set('block', JSON.stringify(spec)); fd.set('note', 'stripe test'); fd.append('photos', img, 'a.jpg'); }
  else { fd.set('pixels', JSON.stringify(spec)); fd.set('notes', JSON.stringify(spec.map(() => 'n'))); spec.forEach(() => fd.append('photos', img, 'p.jpg')); }
  const r = await fetch(`${APP}/api/orders`, { method: 'POST', body: fd, headers: ip ? { 'X-Forwarded-For': ip } : {} });
  return { status: r.status, body: await r.json() };
}
const fakeState = () => fetch(`${FAKE}/_test/state`).then(j);
const sessionFor = async (orderId) => (await fakeState()).sessions.find((s) => s.metadata.order_id === orderId);
async function webhook(type, obj, { secret = SECRET, id } = {}) {
  const payload = JSON.stringify({ id: id || `evt_${Math.random().toString(36).slice(2)}`, object: 'event', type, data: { object: obj } });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const r = await fetch(`${APP}/api/stripe/webhook`, { method: 'POST', body: payload, headers: { 'Content-Type': 'application/json', 'Stripe-Signature': header } });
  return { status: r.status, text: await r.text() };
}
const getOrder = (id) => fetch(`${APP}/api/orders/${id}`).then(j);
const pixel = (x, y) => fetch(`${APP}/api/pixel?x=${x}&y=${y}`).then(j);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitStatus(id, want, tries = 40) { for (let i = 0; i < tries; i++) { const o = await getOrder(id); if (want.includes(o.status)) return o; await sleep(250); } return getOrder(id); }

// A. create checkout session with correct parameters
const A = await order('block', { x: 10, y: 10, w: 5, h: 4 });
ok(A.status === 200 && A.body.checkoutUrl.startsWith('https://checkout.stripe.test/'), `A: order created, redirect to Stripe (${A.status})`);
const sA = await sessionFor(A.body.orderId);
ok(sA.params['line_items[0][quantity]'] === '20', 'A: quantity = 20 pixels');
ok(sA.params['line_items[0][price_data][unit_amount]'] === '100' && sA.params['line_items[0][price_data][currency]'] === 'eur', 'A: unit price €1.00 EUR');
ok(sA.params.mode === 'payment', 'A: mode=payment');
const ttl = sA.expires_at - Date.now() / 1000; ok(ttl >= 1800 && ttl <= 1860, `A: session expires in 30-31 min, Stripe's minimum (${Math.round(ttl)}s)`);
ok(sA.params.success_url === `${APP}/?order=${A.body.orderId}&checkout=success`, 'A: success_url points back to the wall');
ok((await pixel(12, 12)).status === 'reserved', 'A: pixels reserved during checkout');

// B. webhook: bad signature, completed, duplicate
ok((await webhook('checkout.session.completed', sA, { secret: 'whsec_wrong' })).status === 400, 'B: bad signature rejected (400)');
await fetch(`${FAKE}/_test/complete/${sA.id}`);
const sAdone = await sessionFor(A.body.orderId);
const evtId = 'evt_dup_test';
const B1 = await webhook('checkout.session.completed', sAdone, { id: evtId });
ok(B1.status === 200, 'B: completed webhook accepted');
const oA = await waitStatus(A.body.orderId, ['live']);
ok(oA.status === 'live', `B: order published (status ${oA.status})`);
ok((await pixel(12, 12)).status === 'live', 'B: pixel is live');
const B2 = await webhook('checkout.session.completed', sAdone, { id: evtId });
ok(B2.text.includes('duplicate'), 'B: duplicate event ignored');

// C. success page sync without webhook
const C = await order('pixel', [[50, 50], [52, 50]]);
const sC = await sessionFor(C.body.orderId);
await fetch(`${FAKE}/_test/complete/${sC.id}`);
const oC = await waitStatus(C.body.orderId, ['live', 'paid']);
ok(['live', 'paid'].includes(oC.status), `C: success page fulfils order without webhook (status ${oC.status})`);

// D. cancel from Stripe page
const D = await order('block', { x: 100, y: 100, w: 3, h: 3 });
const oD = await fetch(`${APP}/api/orders/${D.body.orderId}/cancel`, { method: 'POST' }).then(j);
ok(oD.status === 'cancelled', 'D: cancel releases order');
ok((await sessionFor(D.body.orderId)).status === 'expired', 'D: Stripe session expired');
ok((await pixel(101, 101)).status === 'free', 'D: pixels free again');

// E. late payment after the pixels were taken -> automatic refund
const E1 = await order('pixel', [[200, 200]], '10.0.0.1');
const sE1 = await sessionFor(E1.body.orderId);
await webhook('checkout.session.expired', { ...sE1, status: 'expired' });
ok((await getOrder(E1.body.orderId)).status === 'expired', 'E: expired webhook releases reservation');
const E2 = await order('pixel', [[200, 200]], '10.0.0.2');
ok(E2.status === 200, 'E: another buyer can now reserve the pixel');
const sE2 = await sessionFor(E2.body.orderId);
await fetch(`${FAKE}/_test/complete/${sE2.id}`);
await webhook('checkout.session.completed', await sessionFor(E2.body.orderId));
// the first buyer's payment arrives late
const late = { ...sE1, status: 'complete', payment_status: 'paid', payment_intent: 'pi_late', customer_details: { email: 'late@example.com' } };
await webhook('checkout.session.completed', late);
const oE1 = await getOrder(E1.body.orderId);
ok(oE1.status === 'refunded', `E: late payer refunded automatically (status ${oE1.status})`);
const refunds = (await fakeState()).refunds;
ok(refunds.some((r) => r.payment_intent === 'pi_late' && r.full), 'E: full Stripe refund issued (amount omitted, so tax is included)');
ok((await waitStatus(E2.body.orderId, ['live'])).status === 'live', 'E: second buyer keeps the pixel');

// F. delayed payment method (e.g. bank debit)
const F = await order('pixel', [[300, 300]]);
const sF = await sessionFor(F.body.orderId);
await fetch(`${FAKE}/_test/complete/${sF.id}?unpaid=1`);
await webhook('checkout.session.completed', await sessionFor(F.body.orderId));
ok((await getOrder(F.body.orderId)).status === 'processing', 'F: unpaid completion -> processing (pixels held)');
ok((await pixel(300, 300)).status === 'reserved', 'F: pixel still reserved');
await webhook('checkout.session.async_payment_succeeded', { ...(await sessionFor(F.body.orderId)), payment_status: 'paid' });
ok((await waitStatus(F.body.orderId, ['live'])).status === 'live', 'F: async payment success publishes');

// G. validation
const G1 = await order('pixel', [[50, 50]]);
ok(G1.status === 409, `G: buying a taken pixel -> 409 (${G1.status})`);
const G2 = await order('block', { x: 990, y: 990, w: 20, h: 5 });
ok(G2.status === 400, `G: block off the wall -> 400 (${G2.status})`);
const fd = new FormData(); fd.set('agree', 'true'); fd.set('layout', 'pixel'); fd.set('pixels', '[[1,1]]'); fd.append('photos', new Blob(['not an image']), 'x.jpg');
const G3 = await fetch(`${APP}/api/orders`, { method: 'POST', body: fd }); ok(G3.status === 400, `G: non-image upload -> 400 (${G3.status})`);
ok((await pixel(1, 1)).status === 'free', 'G: rejected upload reserved nothing');

// H. refund fails once (Stripe outage) -> webhook 500 -> Stripe retries -> refund succeeds
const H1 = await order('pixel', [[400, 400]], '10.0.0.3');
const sH1 = await sessionFor(H1.body.orderId);
await webhook('checkout.session.expired', { ...sH1, status: 'expired' });
const H2 = await order('pixel', [[400, 400]], '10.0.0.4');
await fetch(`${FAKE}/_test/complete/${(await sessionFor(H2.body.orderId)).id}`);
await webhook('checkout.session.completed', await sessionFor(H2.body.orderId));
await fetch(`${FAKE}/_test/fail-refunds?n=10`); // more than the SDK's own automatic retries
const lateH = { ...sH1, status: 'complete', payment_status: 'paid', payment_intent: 'pi_late_h', amount_total: 100 };
const h1 = await webhook('checkout.session.completed', lateH, { id: 'evt_h' });
ok(h1.status === 500 && (await getOrder(H1.body.orderId)).status === 'conflict', 'H: failed refund -> 500 so Stripe retries; order stays "conflict"');
await fetch(`${FAKE}/_test/fail-refunds?n=0`);
const h2 = await webhook('checkout.session.completed', lateH, { id: 'evt_h' });
ok(h2.status === 200 && (await getOrder(H1.body.orderId)).status === 'refunded', 'H: retried event completes the refund');
const hRefunds = (await fakeState()).refunds.filter((r) => r.payment_intent === 'pi_late_h');
ok(hRefunds.length === 1 && hRefunds[0].idempotencyKey === `conflict-refund-${H1.body.orderId}`, 'H: exactly one refund, with an idempotency key');

// I. admin API rejects cross-site style requests
const loginReq = (body, extra = {}) => fetch(`${APP}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(body) });
const bad1 = await loginReq({ email: 'boss@example.com', password: 'wrong' });
ok(bad1.status === 401 && !bad1.headers.get('set-cookie'), 'I: wrong password -> 401, no session');
const bad2 = await loginReq({ email: 'someone@else.com', password: 'testpw' });
ok(bad2.status === 401, 'I: wrong email -> 401');
const bad3 = await loginReq({ email: 'admin', password: 'testpw' });
ok(bad3.status === 401, 'I: the old user name "admin" no longer works once ADMIN_EMAIL is set');
const basic = await fetch(`${APP}/api/admin/stats`, { headers: { Authorization: 'Basic ' + Buffer.from('admin:testpw').toString('base64') } });
ok(basic.status === 401, 'I: HTTP Basic auth is no longer accepted');
const nav = await fetch(`${APP}/admin`, { redirect: 'manual' });
ok(nav.status === 302 && nav.headers.get('location') === '/admin/login', 'I: /admin without a session redirects to the login page');
const loginPage = await fetch(`${APP}/admin/login`);
ok(loginPage.status === 200 && (await loginPage.text()).includes('Sign in'), 'I: the login page is public');
const good = await loginReq({ email: ' BOSS@example.com ', password: 'testpw' });
const sessionCookie = (good.headers.get('set-cookie') || '').split(';')[0];
ok(good.ok && sessionCookie.startsWith('mpp_admin=') && /httponly/i.test(good.headers.get('set-cookie')) && /samesite=strict/i.test(good.headers.get('set-cookie')), 'I: right email (any case) + password -> HttpOnly SameSite=Strict session cookie');
const auth = { Cookie: sessionCookie };
const me = await fetch(`${APP}/api/admin/me`, { headers: auth }).then(j);
ok(me.email === 'boss@example.com', 'I: /api/admin/me shows the admin email');
const adminPage = await fetch(`${APP}/admin`, { headers: auth });
ok(adminPage.status === 200 && (await adminPage.text()).includes('Sign out'), 'I: the admin page opens with the session');
const pid = (await pixel(52, 50)).upload.id;
const i1 = await fetch(`${APP}/api/admin/uploads/${pid}/remove`, { method: 'POST', headers: { ...auth, 'Content-Type': 'text/plain' }, body: 'x' });
ok(i1.status === 403, `I: admin POST without JSON -> 403 (${i1.status})`);
const i2 = await fetch(`${APP}/api/admin/uploads/${pid}/remove`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' }, body: '{}' });
ok(i2.status === 403, `I: cross-site admin POST -> 403 (${i2.status})`);
const i3 = await fetch(`${APP}/api/admin/uploads/${pid}/remove`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: '{"reason":"test","refund":true}' }).then(j);
ok(i3.ok && i3.refundId && (await pixel(52, 50)).status === 'free', 'I: same-origin admin removal works, refunds and frees the pixel');
const i4 = await fetch(`${APP}/api/admin/stats`);
ok(i4.status === 401, 'I: admin API needs a signed-in admin');
const out = await fetch(`${APP}/api/admin/logout`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: '{}' });
const after = await fetch(`${APP}/api/admin/stats`, { headers: auth });
ok(out.ok && after.status === 401, 'I: signing out ends the session');

// K. malformed requests
const k1 = await fetch(`${APP}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
ok(k1.status === 400, `K: non-multipart order -> 400, not 500 (${k1.status})`);

// L. spotlight and anonymous likes
const spot = await fetch(`${APP}/api/spotlight`).then(j);
ok(spot.upload && spot.upload.imageUrl && (await pixel(spot.upload.x, spot.upload.y)).status === 'live', 'L: spotlight returns a live photo');
const lid = (await pixel(12, 12)).upload.id;
const like = async (liked, cookie) => {
  const r = await fetch(`${APP}/api/uploads/${lid}/like`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify({ liked }) });
  return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], body: await r.json() };
};
const l1 = await like(true);
ok(l1.status === 200 && l1.body.likes === 1 && l1.body.liked && l1.cookie.startsWith('mpp_vid='), 'L: first like counts and sets a visitor cookie');
ok((await like(true, l1.cookie)).body.likes === 1, 'L: the same visitor cannot like twice');
ok((await like(true)).body.likes === 2, 'L: another visitor adds a like');
const lp = await fetch(`${APP}/api/pixel?x=12&y=12`, { headers: { Cookie: l1.cookie } }).then(j);
ok(lp.upload.likes === 2 && lp.upload.liked === true, 'L: pixel info includes likes and whether you liked it');
ok((await like(false, l1.cookie)).body.likes === 1, 'L: unlike removes only your like');
const lf = await fetch(`${APP}/api/uploads/${lid}/like`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'liked=true' });
ok(lf.status === 415, `L: form posts (cross-site forgery) are rejected (${lf.status})`);
const ln = await fetch(`${APP}/api/uploads/nope/like`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
ok(ln.status === 404, `L: liking an unknown photo -> 404 (${ln.status})`);

// M. display photos show only the part on the wall (test photos are 400x300)
const dims = async (url) => sharp(Buffer.from(await (await fetch(`${APP}${url}`)).arrayBuffer())).metadata();
const mp = await dims((await pixel(50, 50)).upload.imageUrl);
ok(mp.width === 300 && mp.height === 300, `M: single-pixel photo is centre-cropped to a square (${mp.width}x${mp.height})`);
const mb = await dims((await pixel(12, 12)).upload.imageUrl);
ok(mb.width === 375 && mb.height === 300, `M: block photo is cropped to the block's 5:4 shape (${mb.width}x${mb.height})`);

// N. text tiles are uploaded as PNG
const png = new Blob([await sharp({ create: { width: 512, height: 512, channels: 3, background: '#7c5cff' } }).png().toBuffer()], { type: 'image/png' });
const nfd = new FormData();
nfd.set('agree', 'true'); nfd.set('layout', 'pixel');
nfd.set('pixels', JSON.stringify([[777, 21]])); nfd.set('notes', JSON.stringify(['text tile']));
nfd.append('photos', png, 'pixel.png');
const nr = await fetch(`${APP}/api/orders`, { method: 'POST', body: nfd });
ok(nr.status === 200, `N: a PNG (text tile) upload is accepted (${nr.status})`);

// S. shops for sale: bought whole but for their walls, with a name, kind, colour, website and
// the rest of its card, and a gallery; a listing fee of $49, then the largest rectangle inside
// at $5 a pixel, the rest of a shop not quite rectangular at $2.50
const m = getMedina();
const at = (i) => [i % 1000, Math.floor(i / 1000)];
const forSale = [...m.saleShops().values()].filter((s) => s.cells.length >= 6 && s.cells.length <= 80).sort((a, b) => b.rest - a.rest);
const [SA, SB] = forSale;
async function shopOrder(shop, { name = 'Café Lumière', category = 'cafe', url = 'example.com', color = '#c4533a', gallery = 0, layout = 'shop', more = {} } = {}) {
  const sfd = new FormData();
  sfd.set('agree', 'true'); sfd.set('layout', layout); sfd.set('shop', String(shop.id)); sfd.set('note', 'shop test');
  sfd.set('shopName', name); sfd.set('shopCategory', category); sfd.set('shopUrl', url); sfd.set('shopColor', color);
  sfd.set('shopDesc', 'Coffee by the river.'); sfd.set('shopHours', 'Mon–Sat 8–19'); sfd.set('shopContact', '+216 71 000 000');
  for (const [k, v] of Object.entries(more)) sfd.set(k, v);
  if (layout === 'block') sfd.set('block', JSON.stringify({ x: 900, y: 900, w: 2, h: 2 }));
  sfd.append('photos', img, 'shop.jpg');
  for (let k = 0; k < gallery; k++) sfd.append('gallery', img, `g${k}.jpg`);
  const r = await fetch(`${APP}/api/orders`, { method: 'POST', body: sfd });
  return { status: r.status, body: await r.json() };
}
ok(SA.rest > 0, `S: a shop not quite rectangular (${SA.core.w}×${SA.core.h} inside, and ${SA.rest} more pixels)`);
const S1 = await shopOrder(SA, { gallery: 2 });
const sS = await sessionFor(S1.body.orderId);
ok(S1.status === 200 && S1.body.pixelCount === SA.cells.length, `S: the shop's ${SA.cells.length} pixels inside its walls (${S1.status})`);
ok(sS.params['line_items[0][quantity]'] === '1' && sS.params['line_items[0][price_data][unit_amount]'] === '4900', 'S: its listing at $49.00');
ok(sS.params['line_items[1][quantity]'] === String(SA.core.w * SA.core.h) && sS.params['line_items[1][price_data][unit_amount]'] === '500', 'S: its rectangle at $5.00 a pixel');
ok(sS.params['line_items[2][quantity]'] === String(SA.rest) && sS.params['line_items[2][price_data][unit_amount]'] === '250', 'S: the rest of it at $2.50 a pixel');
ok(S1.body.amountCents === 4900 + SA.core.w * SA.core.h * 500 + SA.rest * 250, `S: the shop costs $${S1.body.amountCents / 100}`);
ok(/^[0-9a-f-]{36}$/.test(S1.body.edit?.upload) && S1.body.edit.key.length >= 20, "S: the buyer gets the shop's private edit key");
ok((await order('block', { x: 950, y: 950, w: 2, h: 2 })).body.edit === undefined, 'S: (a block does not)');
ok((await pixel(...at(SA.cells[0]))).status === 'reserved' && (await pixel(...at(SA.walls[0]))).status === 'free', 'S: the shop reserved during checkout, but not its walls');
await fetch(`${FAKE}/_test/complete/${sS.id}`);
await webhook('checkout.session.completed', await sessionFor(S1.body.orderId));
ok((await waitStatus(S1.body.orderId, ['live'])).status === 'live', 'S: the shop is live');
const pS = (await pixel(...at(SA.cells[0]))).upload, stS = await fetch(`${APP}/api/state`).then(j);
ok(pS.shopName === 'Café Lumière' && pS.shopCategory === 'cafe' && pS.shopUrl === 'https://example.com/', `S: its name, kind and website (${pS.shopUrl})`);
ok(pS.shopColor === '#c4533a' && pS.shopDesc === 'Coffee by the river.' && pS.shopHours === 'Mon–Sat 8–19' && pS.shopContact === '+216 71 000 000', 'S: its colour, description, hours and contact');
ok(pS.gallery.length === 2 && (await fetch(`${APP}${pS.gallery[1]}`)).status === 200, 'S: its gallery of 2 photos, served');
ok((await fetch(`${APP}/media/${pS.id}-g3.webp`)).status === 404, 'S: (no third gallery photo)');
ok(stS.owners.some((o) => o[0] === SA.id && o[1] === 'Café Lumière' && o[4] === 'live' && o[5] === '#c4533a' && o[6] === pS.id), 'S: the wall knows whose the shop is, its colour and photo');
ok(stS.shopBasePriceCents === 4900 && stS.shopPriceCents === 500 && stS.shopExtraPriceCents === 250, 'S: the prices in the state');
ok(stS.shopOfDay === SA.id, 'S: the only shop is the shop of the day');
for (const [what, bad] of [['no name', { name: ' ' }], ['an unknown kind', { category: 'casino' }], ['a script for a website', { url: 'javascript:alert(1)' }], ['a website that is no address', { url: 'not a site' }],
  ['a colour that is not one', { color: 'red; background: url(x)' }], ['five gallery photos', { gallery: 5 }], ['a gallery for a block', { layout: 'block', gallery: 1 }]]) {
  const r = await shopOrder(SB, bad);
  ok(r.status >= 400 && r.status < 500, `S: ${what} -> ${r.status} (${r.body.error})`);
}

// T. the owner's edit link: change the shop's details, photo and gallery any time
const EK = S1.body.edit, edit = (opts = {}, key = EK.key) => fetch(`${APP}/api/shops/${EK.upload}/edit`, { ...opts, headers: { ...(key ? { 'X-Edit-Key': key } : {}), ...opts.headers } });
ok((await edit({}, null)).status === 403 && (await edit({}, 'x'.repeat(24))).status === 403, 'T: no key, or a wrong one -> 403');
const T1 = await edit().then(j);
ok(T1.upload.shopName === 'Café Lumière' && T1.link === `${APP}/s/${SA.id}` && T1.stats.days.length === 7, 'T: the owner sees the shop, its link and a week of stats');
const efd = new FormData();
for (const [k, v] of Object.entries({ shopName: 'Café Soleil', shopCategory: 'bakery', shopUrl: 'soleil.example', shopColor: '#2b6cb0', shopDesc: 'Bread at dawn.', shopHours: '', shopContact: 'hello@soleil.example', clearGallery: 'true' })) efd.set(k, v);
const red = new Blob([await sharp({ create: { width: 400, height: 300, channels: 3, background: '#d02020' } }).jpeg().toBuffer()], { type: 'image/jpeg' });
efd.set('photo', red, 'new.jpg');
const T2 = await edit({ method: 'POST', body: efd });
const T2b = await T2.json();
ok(T2.status === 200 && T2b.upload.shopName === 'Café Soleil' && T2b.upload.shopColor === '#2b6cb0' && T2b.upload.shopHours === null && T2b.upload.gallery.length === 0, `T: details changed, gallery removed (${T2.status})`);
ok(T2b.upload.imageUrl !== pS.imageUrl, `T: a new photo gets a new address (${T2b.upload.imageUrl})`);
await sleep(1500);
const cS = await fetch(`${APP}/api/state`).then(j);
ok(cS.owners.some((o) => o[0] === SA.id && o[1] === 'Café Soleil' && o[5] === '#2b6cb0'), 'T: the map shows its new name and colour');
const tile = await sharp(await fetch(`${APP}/tiles/8/${at(SA.cells[0])[1]}/${at(SA.cells[0])[0]}.webp`).then((r) => r.arrayBuffer()).then(Buffer.from)).stats();
ok(tile.channels[0].mean > 150 && tile.channels[2].mean < 100, `T: its zoom tiles are cut from the new photo (r ${Math.round(tile.channels[0].mean)}, b ${Math.round(tile.channels[2].mean)})`);
const badEdit = new FormData(); badEdit.set('shopName', ''); badEdit.set('shopCategory', 'cafe');
ok((await edit({ method: 'POST', body: badEdit })).status === 400, 'T: a shop needs its name -> 400');

// U. its visitors: a view or a website click counted once a visitor a day; its link and QR code
const hit = (kind, cookie) => fetch(`${APP}/api/uploads/${EK.upload}/hit`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify({ kind }) });
const v1 = await hit('view'), cookie = (v1.headers.get('set-cookie') || '').split(';')[0];
await hit('view', cookie); await hit('click', cookie); await hit('view'); // (a second visitor: no cookie)
const U1 = (await edit().then(j)).stats;
ok(U1.days[6].views === 2 && U1.days[6].clicks === 1 && U1.views === 2 && U1.clicks === 1, `U: 2 visitors' views and 1 click today (${U1.days[6].views}, ${U1.days[6].clicks})`);
ok((await fetch(`${APP}/api/uploads/${EK.upload}/hit`, { method: 'POST', body: 'kind=view', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).status === 415, 'U: not JSON -> 415');
ok((await fetch(`${APP}/api/uploads/${(await pixel(12, 12)).upload.id}/hit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status === 404, 'U: a block is not a shop -> 404');
const qr = await fetch(`${APP}/api/shops/${SA.id}/qr.svg`);
ok(qr.status === 200 && qr.headers.get('content-type').startsWith('image/svg+xml') && (await qr.text()).startsWith('<svg'), 'U: its QR code');
ok((await fetch(`${APP}/api/shops/${SB.id}/qr.svg`)).status === 404, 'U: (none for a shop still for sale)');
const page = await fetch(`${APP}/s/${SA.id}`).then((r) => r.text());
ok(page.includes('<meta property="og:title" content="Café Soleil">') && page.includes('og:image') && page.includes('/js/app.js'), 'U: its own page, with its name and photo for link previews');
ok((await fetch(`${APP}/s/${SB.id}`, { redirect: 'manual' })).status === 302, 'U: (a shop still for sale: to the wall)');
let shopSpots = 0;
for (let k = 0; k < 40; k++) if ((await fetch(`${APP}/api/spotlight`).then(j)).upload?.shop === SA.id) shopSpots++;
ok(shopSpots >= 4, `U: the spotlight shows the shop often, whatever its size (${shopSpots} of 40)`);
// V. by size: a stall, a shop or a grand shop (public/js/tiers.js); and featuring, at checkout or later
async function pay(orderId) {
  const s = await sessionFor(orderId);
  await fetch(`${FAKE}/_test/complete/${s.id}`);
  await webhook('checkout.session.completed', await sessionFor(orderId));
  return waitStatus(orderId, ['live', 'conflict', 'refunded']);
}
const GR = [...m.saleShops().values()].filter((s) => s.cells.length >= 200).sort((a, b) => a.cells.length - b.cells.length)[0];
const extras = { shopOffer: 'Second coffee free', shopMenu: 'Mint tea – 3 DT\nCoffee – 4 DT', shopLinks: 'instagram.com/lumiere\nhttps://example.org/book' };
ok((await shopOrder(GR, { more: { featured: 'true' } })).status === 400, 'V: a grand shop is not featured (it is seen so already) -> 400');
const V1 = await shopOrder(GR, { gallery: 6, more: extras });
ok(V1.status === 200 && (await pay(V1.body.orderId)).status === 'live', `V: a grand shop (${GR.cells.length} px) with a gallery of 6, an offer, a menu and links`);
const vG = (await pixel(...at(GR.cells[0]))).upload;
ok(vG.tier === 'grand' && vG.reach === 'grand' && vG.gallery.length === 6, `V: …it is grand (${vG.tier}), its gallery of 6`);
ok(vG.shopOffer === 'Second coffee free' && vG.shopMenu === 'Mint tea – 3 DT\nCoffee – 4 DT' && vG.shopLinks.length === 2 && vG.shopLinks[0] === 'https://instagram.com/lumiere', 'V: …its offer, menu and links');
const vEd = await fetch(`${APP}/api/shops/${V1.body.edit.upload}/edit`, { headers: { 'X-Edit-Key': V1.body.edit.key } }).then(j);
await fetch(`${APP}/api/uploads/${vG.id}/hit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'view', source: 'qr' }) });
const vEd2 = await fetch(`${APP}/api/shops/${V1.body.edit.upload}/edit`, { headers: { 'X-Edit-Key': V1.body.edit.key } }).then(j);
ok(vEd.stats.days.length === 90 && vEd2.stats.sources.some((x) => x.source === 'qr' && x.views === 1), 'V: its owner sees 90 days, and that a visitor came from its QR code');
ok(T1.stats.sources === undefined, "V: (a stall's owner sees a week, without sources)");
const ST = forSale.find((s) => s.cells.length < 30 && s.id !== SA.id && s.id !== SB.id);
ok((await shopOrder(ST, { gallery: 3 })).status === 400, 'V: a stall has room for 2 gallery photos -> 400');
const V2 = await shopOrder(ST, { more: { ...extras, featured: 'true' } });
const sV2 = await sessionFor(V2.body.orderId);
ok(V2.status === 200 && V2.body.amountCents === 4900 + ST.core.w * ST.core.h * 500 + ST.rest * 250 + 4900 && Object.values(sV2.params).includes('4900') && Object.keys(sV2.params).filter((k) => k.endsWith('[unit_amount]')).length === (ST.rest ? 4 : 3), `V: a stall featured at checkout: $${V2.body.amountCents / 100}, featuring its own line`);
await pay(V2.body.orderId);
const vS = (await pixel(...at(ST.cells[0]))).upload;
ok(vS.tier === 'stall' && vS.reach === 'grand' && vS.featured && vS.shopOffer === null && vS.shopLinks.length === 0, 'V: …seen like a grand shop, but a stall still (no offer, menu or links)');
const feat = (key, id) => fetch(`${APP}/api/shops/${id}/feature`, { method: 'POST', headers: { 'X-Edit-Key': key } });
ok((await feat(V2.body.edit.key, V2.body.edit.upload)).status === 409 && (await feat(V1.body.edit.key, V1.body.edit.upload)).status === 400, 'V: featuring it again -> 409, a grand shop -> 400');
const fr = await feat(EK.key, EK.upload), F1 = await fr.json();
ok(fr.status === 200 && F1.amountCents === 4900 && (await sessionFor(F1.orderId)).params['line_items[0][price_data][unit_amount]'] === '4900', 'V: featuring a stall later: a checkout of its own, $49');
ok((await getOrder(F1.orderId)).layout === 'feature' && (await pixel(...at(SA.cells[0]))).upload.featured === false, "V: …not featured till it's paid");
ok((await pay(F1.orderId)).status === 'live' && (await pixel(...at(SA.cells[0]))).upload.featured === true, 'V: …paid: featured');
const F2 = await feat(EK.key, EK.upload);
ok(F2.status === 409, 'V: …and only once');
const vState = await fetch(`${APP}/api/state`).then(j);
ok(vState.owners.find((o) => o[0] === SA.id)[7] === true && vState.shopFeaturedPriceCents === 4900, 'V: the wall knows it is featured');

const notForSale = [...m.use.keys()].find((id) => m.shopCells(id).length && !m.saleShops().has(id));
ok((await shopOrder({ id: notForSale })).status === 400, 'S: a shop not for sale -> 400');
ok((await order('pixel', [at(SB.walls[0])])).status === 400, "S: a shop's walls can't be claimed as single pixels -> 400");
ok((await order('pixel', [at(SB.cells[0])])).status === 400, "S: nor its inside, which is bought only whole -> 400");
ok((await order('block', { x: SB.x - 1, y: SB.y - 1, w: 3, h: 3 })).status === 400, 'S: nor a block over it -> 400');
ok((await pixel(...at(SB.cells[0]))).status === 'free', 'S: rejected orders reserved nothing');

console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
