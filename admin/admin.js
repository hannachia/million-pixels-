import { $, api as rawApi, el, fmt, money, toast } from '/js/util.js';

// If the session ended (or the server restarted), go back to the login page.
async function api(path, opts) {
  try {
    return await rawApi(path, opts);
  } catch (err) {
    if (err.status === 401) { location.replace('/admin/login'); await new Promise(() => {}); }
    throw err;
  }
}

let view = 'reported';
let offset = 0;
let currency = 'usd';
let removing = null;

const uploadAmount = (u) => Math.round((u.amount_cents / Math.max(1, u.pixel_count)) * u.w * u.h);
const date = (ms) => (ms ? new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

async function loadStats() {
  const s = await api('/api/admin/stats');
  currency = s.currency;
  $('#mode').textContent = s.testMode ? 'TEST MODE (no Stripe keys)' : '';
  const kpi = (label, value, warn) => el('div', { class: `kpi${warn ? ' warn' : ''}` },
    el('div', { class: 'label', text: label }), el('div', { class: 'value', text: value }));
  $('#kpis').replaceChildren(
    kpi('Pixels claimed', fmt(s.claimed)),
    kpi('Gross revenue', money(s.grossCents, s.currency)),
    kpi('Refunded', money(s.refundedCents, s.currency)),
    kpi('Paid orders', fmt(s.paidOrders)),
    kpi('Open reports', fmt(s.openReports), s.openReports > 0),
    kpi('Needs attention', fmt(s.conflicts), s.conflicts > 0),
  );
  $('#reported-count').textContent = s.openReports || '';
}

function uploadItem(u) {
  const where = u.w * u.h > 1 ? `Block ${u.w}×${u.h} at (${u.x}, ${u.y})` : `Pixel (${u.x}, ${u.y})`;
  const media = u.status === 'live'
    ? el('img', { src: `/media/${u.id}.webp?v=2`, alt: '', loading: 'lazy' })
    : el('div', { class: 'noimg', text: 'deleted' });
  const actions = el('div', { class: 'item-actions' });
  if (u.status === 'live') {
    actions.append(el('button', { class: 'btn danger', text: 'Remove…', onclick: () => openRemove(u) }));
    if (u.reports_open) actions.append(el('button', { class: 'btn ghost', text: 'Dismiss reports', onclick: () => dismiss(u) }));
  }
  return el('article', { class: `item${u.reports_open ? ' reported' : ''}` },
    media,
    el('div', {},
      el('p', { class: `note${u.note ? '' : ' empty'}`, text: u.note || 'No note' }),
      el('div', { class: 'meta' },
        el('a', { href: `/#p=${u.x},${u.y}`, target: '_blank', rel: 'noopener', text: where }),
        el('span', { text: `${fmt(u.w * u.h)} px · ${money(uploadAmount(u), currency)}` }),
        el('span', { text: u.email || 'no email' }),
        el('span', { text: `Paid ${date(u.paid_at)}` }),
        u.status === 'removed' ? el('span', { text: `Removed ${date(u.removed_at)}${u.removed_reason ? `: ${u.removed_reason}` : ''}` }) : null,
        u.refunded_cents ? el('span', { text: `Order refunded ${money(u.refunded_cents, currency)}` }) : null,
      ),
      u.reports?.length
        ? el('div', { class: 'reports' }, ...u.reports.map((r) => el('div', { text: `⚑ ${r.reason} · ${date(r.created_at)}` })))
        : null,
    ),
    actions,
  );
}

function ordersTable(orders) {
  const row = (o) => el('tr', {},
    el('td', { text: date(o.created_at) }),
    el('td', {}, el('span', { class: `status ${o.status}`, text: o.status })),
    el('td', { class: 'num', text: fmt(o.pixel_count) }),
    el('td', { class: 'num', text: money(o.amount_cents, currency) }),
    el('td', { class: 'num', text: o.refunded_cents ? money(o.refunded_cents, currency) : '' }),
    el('td', { text: o.email || '' }),
    el('td', { text: { block: 'block', shop: 'shop', feature: 'featuring' }[o.layout] || 'per pixel' }),
    el('td', { class: 'num', text: o.stripe_payment_intent || '' }),
    el('td', {}, o.status === 'conflict' ? el('button', { class: 'link', text: 'Retry refund', onclick: () => retryRefund(o) }) : null),
  );
  return el('div', { class: 'table-wrap' }, el('table', { class: 'orders' },
    el('thead', {}, el('tr', {}, ...['Created', 'Status', 'Pixels', 'Amount', 'Refunded', 'Email', 'Layout', 'Stripe payment', ''].map((h) => el('th', { text: h })))),
    el('tbody', {}, ...orders.map(row)),
  ));
}

async function load(append = false) {
  const list = $('#list');
  if (!append) offset = 0;
  if (view === 'orders') {
    const { orders } = await api('/api/admin/orders');
    list.replaceChildren(orders.length ? ordersTable(orders) : el('div', { class: 'empty-state', text: 'No orders yet.' }));
    $('#more').hidden = true;
    return;
  }
  const { uploads } = await api(`/api/admin/uploads?view=${view}&offset=${offset}`);
  const items = uploads.map(uploadItem);
  if (append) list.append(...items);
  else list.replaceChildren(...(items.length ? items : [el('div', { class: 'empty-state', text: view === 'reported' ? 'No open reports.' : 'Nothing here yet.' })]));
  offset += uploads.length;
  $('#more').hidden = uploads.length < 50;
}

function openRemove(u) {
  removing = u;
  $('#remove-form').reset();
  $('#remove-amount').textContent = money(uploadAmount(u), currency);
  $('#remove-dialog').showModal();
}

async function retryRefund(o) {
  try {
    const r = await api(`/api/admin/orders/${o.id}/refund`, { method: 'POST', body: '{}' });
    toast(r.status === 'refunded' ? 'Refunded' : `Status: ${r.status}`, { type: 'ok' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
  await Promise.all([loadStats(), load()]);
}

async function dismiss(u) {
  await api(`/api/admin/uploads/${u.id}/dismiss`, { method: 'POST', body: '{}' });
  toast('Reports dismissed');
  await Promise.all([loadStats(), load()]);
}

$('#remove-cancel').addEventListener('click', () => $('#remove-dialog').close());
$('#remove-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = removing;
  $('#remove-dialog').close();
  try {
    const r = await api(`/api/admin/uploads/${u.id}/remove`, {
      method: 'POST',
      body: JSON.stringify({ reason: $('#remove-reason').value, refund: $('#remove-refund').checked }),
    });
    if (r.refundError) toast(`Removed, but the refund failed: ${r.refundError}`, { type: 'error', timeout: 10000 });
    else toast(r.refundId ? 'Removed and refunded' : 'Removed', { type: 'ok' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
  await Promise.all([loadStats(), load()]);
});

for (const b of document.querySelectorAll('[data-view]')) {
  b.addEventListener('click', () => {
    view = b.dataset.view;
    for (const o of document.querySelectorAll('[data-view]')) o.classList.toggle('active', o === b);
    load();
  });
}
$('#more').addEventListener('click', () => load(true));

$('#logout').addEventListener('click', async () => {
  try { await api('/api/admin/logout', { method: 'POST', body: '{}' }); } catch { /* signed out anyway */ }
  location.replace('/admin/login');
});

api('/api/admin/me').then((me) => { $('#who').textContent = me.email; }).catch(() => {});
await loadStats();
await load();
