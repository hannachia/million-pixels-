import { $, api, el, fmt, money } from './util.js';

const id = new URLSearchParams(location.search).get('order');
const back = (outcome) => { location.href = `/?order=${encodeURIComponent(id)}&checkout=${outcome}`; };

async function main() {
  const state = await api('/api/state');
  if (!state.testMode) {
    $('#error').hidden = false;
    $('#error').textContent = 'Test checkout is disabled because Stripe is configured.';
    return;
  }
  const o = await api(`/api/orders/${encodeURIComponent(id)}`);
  const line = (k, v, num = true) => el('div', { class: 'line' }, el('span', { text: k }), el('strong', { class: num ? 'num' : '', text: v }));
  $('#summary').append(...[
    o.layout === 'feature' ? line('For', 'Featuring your shop', false) : line('Pixels', fmt(o.pixelCount)),
    o.layout === 'feature' ? null : line('Layout', o.layout === 'shop' ? 'One photo across a whole shop' : o.layout === 'block' ? 'One photo across a block' : 'One photo per pixel', false),
    line('Total', money(o.amountCents, o.currency)),
  ].filter(Boolean));
  if (o.status !== 'pending') {
    $('#error').hidden = false;
    $('#error').textContent = `This order is ${o.status}.`;
    return;
  }
  $('#pay').disabled = false;
}

$('#pay').addEventListener('click', async () => {
  $('#pay').disabled = true;
  $('#pay').textContent = 'Processing…';
  try {
    await api(`/api/dev/orders/${encodeURIComponent(id)}/pay`, { method: 'POST' });
    back('success');
  } catch (err) {
    $('#error').hidden = false;
    $('#error').textContent = err.message;
  }
});
$('#cancel').addEventListener('click', () => back('cancelled'));

main().catch((err) => {
  $('#error').hidden = false;
  $('#error').textContent = err.message;
});
