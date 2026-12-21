// The free-pixel allowance (FREE_PIXELS_PER_VISITOR=3), against the fake Stripe API (see test/run.mjs).
import sharp from 'sharp';
const APP = process.env.APP_URL;
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const img = new Blob([await sharp({ create: { width: 200, height: 200, channels: 3, background: '#3a7bd5' } }).jpeg().toBuffer()], { type: 'image/jpeg' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function order(spec, ip, cookie = '') {
  const fd = new FormData();
  fd.set('agree', 'true'); fd.set('layout', 'pixel');
  fd.set('pixels', JSON.stringify(spec)); fd.set('notes', JSON.stringify(spec.map(() => '')));
  spec.forEach(() => fd.append('photos', img, 'p.jpg'));
  const r = await fetch(`${APP}/api/orders`, { method: 'POST', body: fd, headers: { 'X-Forwarded-For': ip, ...(cookie ? { cookie } : {}) } });
  return { status: r.status, body: await r.json(), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const left = async (ip, cookie = '') => (await fetch(`${APP}/api/free-pixels`, { headers: { 'X-Forwarded-For': ip, ...(cookie ? { cookie } : {}) } }).then((r) => r.json())).left;

const A = '10.9.0.1';
ok(await left(A) === 3, 'free: a new visitor has 3 free pixels');
const o1 = await order([[10, 10], [11, 10]], A);
ok(o1.status === 200 && o1.body.free === true && o1.body.amountCents === 0 && !o1.body.checkoutUrl.includes('stripe'), 'free: 2 pixels are free, no checkout');
await sleep(500);
const st = await fetch(`${APP}/api/orders/${o1.body.orderId}`).then((r) => r.json());
ok(['paid', 'live'].includes(st.status), 'free: a free order is paid at once');
ok(await left(A) === 1, 'free: 1 free pixel left');
const o2 = await order([[12, 10], [13, 10]], A, o1.cookie);
ok(o2.status === 200 && !o2.body.free && o2.body.freePixels === 1 && o2.body.amountCents === 100, 'free: 2 pixels = 1 free + 1 paid ($1)');
ok(await left(A, o1.cookie) === 0, 'free: allowance used up');
const o3 = await order([[14, 10]], A, o1.cookie);
ok(o3.status === 200 && o3.body.freePixels === 0 && o3.body.amountCents === 100, 'free: after that every pixel is $1');
const o4 = await order([[15, 10]], A); // same address, cookies cleared
ok(o4.status === 200 && o4.body.freePixels === 0, 'free: clearing cookies does not give a new allowance (same address)');
const o5 = await order([[16, 10]], '10.9.0.2');
ok(o5.status === 200 && o5.body.free === true, 'free: another visitor gets their own 3');

console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
