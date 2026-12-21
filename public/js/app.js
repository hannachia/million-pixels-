import { ClaimPanel, galleryThumbs, salePrice } from './claim.js';
import { Arrival } from './arrival.js';
import { WallCaptions } from './caption.js';
import { Daylight } from './daylight.js';
import { SHOP_CATEGORIES, getMedina, iconCanvas, labelAt, medinaReady } from './medina.js';
import { door, picture, shopfront } from './pictures.js';
import { calendarAt } from './calendar.js';
import { PhotoWall } from './photowall.js';
import { MapSearch } from './search.js';
import { $, N, api, el, fmt, money, myShops, prepareImage, rememberShop, renderShop, shopHit, toast, webUrl } from './util.js';
import { SOURCES, TIERS } from './tiers.js';
import { WallViewer } from './viewer.js';

const app = { state: null };
const viewer = new WallViewer($('#wall'));
const claim = new ClaimPanel(viewer, app);

viewer.insets.top = $('.topbar').offsetHeight;
viewer.fit(false);
window.addEventListener('resize', () => { viewer.insets.top = $('.topbar').offsetHeight; });

// ------------------------------------------------------------------ state

async function refreshState() {
  const s = await api('/api/state');
  const prev = app.state;
  app.state = s;
  if (!prev || prev.colormapVersion !== s.colormapVersion) await viewer.loadColormap(s.colormapVersion);
  viewer.setReserved(s.reserved);
  viewer.setOwners(s.owners);
  const owners = JSON.stringify(s.owners);
  if (medinaReady() && owners !== JSON.stringify(prev?.owners)) { getMedina().setOwners(s.owners.filter((o) => o[4] === 'live')); search.refresh(); }
  showShopOfDay(s);
  viewer.setBlocks(s.blocks);
  viewer.setUploads(s.uploads);
  captions.update();
  $('#claimed-count').textContent = fmt(s.claimed);
  $('#progress-bar').style.width = `${(s.claimed / (s.size * s.size)) * 100}%`;
  if (claim.sel.size) {
    const gone = [...claim.sel].filter((i) => !viewer.isFree(i % N, (i / N) | 0));
    if (gone.length && claim.sale) {
      claim.clear();
      toast('Someone else has just claimed the shop you picked.', { type: 'error' });
    } else if (gone.length) {
      claim.removeIdxs(gone);
      toast(`${gone.length} of your selected pixel${gone.length === 1 ? ' was' : 's were'} just claimed by someone else.`, { type: 'error' });
    }
  }
  return s;
}
app.refreshState = refreshState;

function applyConfig(s) {
  const each = money(s.priceCents, s.currency);
  $('#price-tag').textContent = `${each} each`;
  claim.loadFree(); // (this visitor's free pixels, shown on the Claim button)
  document.querySelectorAll('.price-each').forEach((e) => { e.textContent = each; });
  document.querySelectorAll('.price-base').forEach((e) => { e.textContent = money(s.shopBasePriceCents, s.currency); });
  document.querySelectorAll('.price-shop').forEach((e) => { e.textContent = money(s.shopPriceCents, s.currency); });
  document.querySelectorAll('.price-extra').forEach((e) => { e.textContent = money(s.shopExtraPriceCents, s.currency); });
  document.querySelectorAll('.price-featured').forEach((e) => { e.textContent = money(s.shopFeaturedPriceCents, s.currency); });
  document.querySelectorAll('.note-max').forEach((e) => { e.textContent = s.limits.maxNoteLength; });
  $('#block-note').maxLength = s.limits.maxNoteLength;
  $('#shared-note').maxLength = s.limits.maxNoteLength;
  $('#test-banner').hidden = !s.testMode;
}

// ------------------------------------------------------------------ captions and photos

// Zoom in on a photo and its caption appears by itself (see caption.js).
let reportTarget = null;
const captions = new WallCaptions(viewer, {
  onReport: (u) => {
    reportTarget = u;
    $('#report-form').reset();
    reportDialog.showModal();
  },
});

// Shared links arrive with a short animation (random style, see arrival.js).
const arrival = new Arrival(viewer, { setSuspended: (on) => captions.setSuspended(on) });

/**
 * Bring a photo to a comfortable size, so its caption appears: a quick glide, or with
 * `artistic` (someone opened a shared link) an arrival animation from the whole wall.
 */
async function focusPhoto(x, y, { artistic = false } = {}) {
  photoWall.stop(false);
  let d;
  try {
    d = await api(`/api/pixel?x=${x}&y=${y}`);
  } catch (err) {
    toast(err.message, { type: 'error' });
    return;
  }
  if (d.status === 'reserved') return toast('Someone is checking out with this pixel right now.');
  if (d.status !== 'live') return toast(`Pixel (${x}, ${y}) is free.`);
  const u = d.upload;
  if (artistic) return arrival.play(u);
  const vp = viewer.viewport();
  const scale = Math.min((vp.w * 0.55) / u.w, (vp.h * 0.5) / u.h, viewer.maxScale);
  viewer.flyTo(u.x + u.w / 2, u.y + u.h / 2, Math.max(scale, viewer.scale), true, 700);
}

const reportDialog = $('#report-dialog');
$('#report-cancel').addEventListener('click', () => reportDialog.close());
$('#report-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const reason = $('#report-reason').value;
  if (!reason || !reportTarget) return;
  const details = $('#report-details').value.trim();
  reportDialog.close();
  try {
    await api(`/api/uploads/${reportTarget.id}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason: details ? `${reason}: ${details}` : reason }),
    });
    toast('Thanks. We will review this photo.', { type: 'ok' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
});

// ------------------------------------------------------------------ wall interaction

// A picture of a place, when its icon on the map is clicked (not over someone's photo);
// for a house, its own front door. From the card, a walk can start there.
const placeCard = $('#place-card');
let cardAt = null; // { x, y, name, shop? } of the place on the card
const hidePlace = () => { placeCard.hidden = true; };
$('#pc-close').addEventListener('click', hidePlace);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { hidePlace(); clearWalk(); } });
function showCard({ svg, t, a, e, url }, at, place, claimable) {
  $('#pc-picture').innerHTML = svg;
  $('#pc-t').textContent = t || '';
  $('#pc-ar').textContent = a || '';
  $('#pc-e').textContent = e ? e[0].toUpperCase() + e.slice(1) : '';
  $('#pc-claim').hidden = !claimable;
  $('#pc-claim').textContent = claimable === 'shop' ? 'Buy this shop' : 'Claim this pixel';
  const site = webUrl(url); // (a claimed shop's website: http(s) only)
  $('#pc-url').hidden = !site || place.shop !== undefined; // (a claimed shop's has its own button)
  if (site) $('#pc-url').href = site.href;
  $('#pc-shop').hidden = true;
  $('#pc-share').hidden = $('#pc-photo').hidden = place.shop === undefined;
  cardAt = place;
  placeCard.hidden = false;
  placeCard.dataset.at = JSON.stringify([at.x, at.y]);
  placeCardAt(at);
}
/** The card beside where it was clicked, kept on screen. */
function placeCardAt(at) {
  const w = placeCard.offsetWidth, h = placeCard.offsetHeight;
  placeCard.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, at.x + 18))}px`;
  placeCard.style.top = `${Math.max(64, Math.min(innerHeight - h - 8, at.y - h / 2))}px`;
}
const lookNow = () => document.documentElement.dataset.look || 'day';
$('#pc-claim').addEventListener('click', () => { hidePlace(); claim.open(); claim.toggleCell(cardAt.x, cardAt.y); });

/** A claimed shop's own pixel (one inside its walls), or null. */
const shopPixel = (id) => {
  const sh = medinaReady() ? getMedina().saleShops().get(id) : null;
  return sh ? { x: sh.cells[0] % N, y: (sh.cells[0] / N) | 0, sh } : null;
};

/** A claimed shop's card: its front (name on the sign, awning in its colour), then its details once loaded (a view from `source`). */
async function showShopCard(id, at, source = 'map') {
  const o = viewer.owners?.get(id), p = shopPixel(id);
  if (!p || o?.status !== 'live') return;
  const icon = SHOP_CATEGORIES[o.category]?.[1] || 'shop';
  showCard({ svg: shopfront(o.name, iconCanvas(icon, lookNow(), 48).toDataURL(), o.color, lookNow()), t: o.name, e: SHOP_CATEGORIES[o.category]?.[0] || '', url: o.url },
    at, { x: p.x, y: p.y, name: o.name, shop: id }, false);
  try {
    const d = await api(`/api/pixel?x=${p.x}&y=${p.y}`);
    if (cardAt?.shop !== id || placeCard.hidden || d.status !== 'live') return;
    renderShop($('#pc-shop'), d.upload, SHOP_CATEGORIES, source);
    placeCardAt(at);
  } catch { /* the card without its details */ }
}
$('#pc-share').addEventListener('click', () => {
  if (cardAt?.shop === undefined) return;
  navigator.clipboard?.writeText(`${location.origin}/s/${cardAt.shop}`).then(() => toast('Link to this shop copied'), () => toast(`${location.origin}/s/${cardAt.shop}`));
});
$('#pc-photo').addEventListener('click', () => { const p = cardAt; hidePlace(); if (p) focusPhoto(p.x, p.y); });

// Searching the map's places: once flown to, a place with a picture opens its card (a business, its shopfront).
const search = new MapSearch(viewer, {
  onPick: (e) => {
    const at = { x: viewer.sx(e.x), y: viewer.sy(e.y) };
    if (e.shop !== undefined) return showShopCard(e.shop, at, 'search');
    if (e.icon && picture(e.icon)) showCard({ svg: picture(e.icon, lookNow()), t: e.t, a: e.a, e: e.e }, at, { x: Math.floor(e.x), y: Math.floor(e.y), name: e.t }, false);
  },
});

// Walking directions: from a card (or a photo's caption) to wherever is clicked next, or
// ("Walk here") to the card's place from wherever is clicked next.
let walkFrom = null, walkToast = null;
function clearWalk() { walkFrom = null; walkToast?.close(); walkToast = null; viewer.route = null; viewer.invalidate(); }
function startWalk(from, to = false) {
  clearWalk();
  walkFrom = { ...from, to };
  hidePlace();
  walkToast = toast(to ? `Walking to ${from.name}: click where you are starting from.` : `Walking from ${from.name}: click where you would like to go.`,
    { timeout: 0, action: { label: 'Cancel', onClick: clearWalk } });
}
$('#pc-walk').addEventListener('click', () => cardAt && startWalk(cardAt));
$('#pc-walk-to').addEventListener('click', () => cardAt && startWalk(cardAt, true));
$('#wc-walk').addEventListener('click', () => { const u = captions.shown; if (u) startWalk({ x: u.at[0], y: u.at[1], name: u.shopName || 'this photo' }); });
function walkTo(x, y) {
  const m = getMedina(), there = walkFrom, here = { x, y, name: m.address(x, y).title };
  const [from, to] = there.to ? [here, there] : [there, here], r = m.route(from.x, from.y, to.x, to.y);
  walkToast?.close();
  walkFrom = null;
  if (!r) { walkToast = toast('There is no way on foot between those two places.'); return; }
  viewer.route = r;
  viewer.invalidate();
  const min = Math.max(1, Math.round(r.metres / 1.25 / 60));
  const via = r.streets.length ? `, along ${r.streets.slice(0, 3).join(', ')}${r.streets.length > 3 ? '…' : ''}` : '';
  // the shops it passes, by name: a grand (or featured) shop seen from further off, and named first
  const passed = [];
  for (const [id, o] of viewer.owners || []) {
    const sh = o.status === 'live' && m.saleShops().get(id), reach = sh && viewer.reachOfShop(id);
    if (!sh || id === there.shop) continue;
    const cx = sh.x + sh.w / 2, cy = sh.y + sh.h / 2, near = { grand: 400, shop: 144, stall: 64 }[reach];
    for (let k = 0; k < r.pts.length; k += 3) if ((r.pts[k][0] - cx) ** 2 + (r.pts[k][1] - cy) ** 2 < near) { passed.push([TIERS[reach].rank, o.name]); break; }
  }
  const names = passed.sort((a, b) => b[0] - a[0]).slice(0, 3).map((p) => p[1]);
  const past = names.length ? ` You pass ${names.join(', ')}.` : '';
  walkToast = toast(`About ${min} min on foot (${r.metres} m) from ${from.name} to ${to.name}${via}.${past}`, { timeout: 0, action: { label: 'Clear', onClick: clearWalk } });
}

viewer.onCellClick = (cell, info) => {
  hidePlace();
  const pin = !info.selecting && !walkFrom ? viewer.shopPinAt(info.x, info.y) : -1;
  if (pin >= 0) return showShopCard(pin, info); // (a claimed shop's pin on the map)
  if (!cell) return;
  const [x, y] = cell;
  if (walkFrom && medinaReady()) return walkTo(x, y);
  const st = viewer.status(x, y);
  if (info.selecting) {
    if (st === 'claimed') return toast('That pixel is already taken.');
    return claim.toggleCell(x, y); // (a pixel of a shop for sale picks the whole shop)
  }
  const label = st !== 'claimed' && !claim.isOpen && medinaReady() ? labelAt(viewer, getMedina(), info.x, info.y) : null;
  if (label?.sale !== undefined && viewer.owners?.get(label.sale)?.status === 'live') return showShopCard(label.sale, info);
  if (label && picture(label.icon)) {
    const sale = label.sale !== undefined && label.icon === 'sale' ? getMedina().saleShops().get(label.sale) : null; // (a shop for sale: what it costs)
    const e = sale ? `${label.e} · ${money(salePrice(sale, app.state), app.state.currency)}` : label.e;
    const at = sale ? { x: sale.cells[0] % N, y: (sale.cells[0] / N) | 0 } : { x, y };
    return showCard({ svg: picture(label.icon, lookNow()), t: label.t, a: label.a, e, url: label.url }, info, { ...at, name: label.t }, sale && viewer.isFree(at.x, at.y) ? 'shop' : false);
  }
  if (viewer.scale < 4) {
    viewer.flyTo(x + 0.5, y + 0.5, Math.min(viewer.scale * 4, 16));
    return;
  }
  if (st === 'claimed') return focusPhoto(x, y);
  if (st === 'reserved') return toast('Someone is checking out with this pixel right now.');
  if (claim.isOpen) return claim.toggleCell(x, y);
  // A free pixel: its address, and for a house its front door; a shop for sale, what it costs.
  const m = medinaReady() ? getMedina() : null, a = m?.address(x, y), shop = m ? m.shopAt(x, y) : -1;
  const sh = shop >= 0 ? m.saleShops().get(shop) : null, forSale = !!sh && viewer.isFree(sh.cells[0] % N, (sh.cells[0] / N) | 0);
  const sale = forSale ? ` · ${fmt(sh.cells.length)} pixels, ${money(salePrice(sh, app.state), app.state.currency)}` : '';
  if (a?.door) {
    return showCard({ svg: door(a.door.seed, lookNow(), a.door.num), t: a.title, a: a.ar, e: `${a.detail} · ${a.quarter.t}${sh ? sale : ' · free'}` }, info, { x, y, name: a.title }, forSale ? 'shop' : sh ? false : 'pixel');
  }
  if (forSale) return toast(`A shop for sale${sale}.`, { action: { label: 'Buy it', onClick: () => { claim.open(); claim.pickShop(x, y); } } });
  toast(`Pixel (${x}, ${y}) is free.`, {
    action: { label: 'Claim it', onClick: () => { claim.open(); claim.toggleCell(x, y); } },
  });
};

viewer.onRectSelect = (r, { shift }) => claim.addRect(r, { remove: shift });

viewer.onHover = (cell) => {
  const box = $('#coords');
  if (!cell) { box.replaceChildren(); return; }
  const [x, y] = cell;
  const st = viewer.status(x, y);
  box.replaceChildren(el('b', { text: `${x}, ${y}` }), ` · ${st === 'free' ? 'free' : st === 'reserved' ? 'reserved' : 'claimed'}`);
  if (medinaReady() && viewer.scale >= 3) box.append(el('span', { class: 'coords-addr', text: getMedina().address(x, y).title }));
};

// The medina under the wall takes a moment to build, so do it once the page is idle (with
// the names of the shops for sale that are claimed).
let mapIsReady;
const mapReady = new Promise((r) => { mapIsReady = r; });
(window.requestIdleCallback || ((f) => setTimeout(f, 300)))(() => {
  const m = getMedina();
  if (app.state) m.setOwners(app.state.owners.filter((o) => o[4] === 'live'));
  viewer.setMap(m);
  mapIsReady();
}, { timeout: 1500 });
// …as on the visitor's day: its season, the weekly market, Ramadan (calendar.js).
viewer.setMapWhen(calendarAt());
setInterval(() => viewer.setMapWhen(calendarAt()), 60 * 60e3);


// Which pixels are claimed: the button (or C) fades the map back and outlines them, so a
// photo of a lane or a garden is not mistaken for the map's own (remembered in that browser).
const claimedBtn = $('#claimed-btn');
const showClaimed = (on, announce) => {
  viewer.setShowClaimed(on);
  claimedBtn.setAttribute('aria-pressed', String(on));
  try { localStorage.setItem('mpp-show-claimed', on ? '1' : '0'); } catch { /* storage unavailable */ }
  if (announce) {
    const n = viewer.claimed.reduce((a, b) => a + b, 0);
    toast(on ? `${n.toLocaleString()} claimed ${n === 1 ? 'pixel' : 'pixels'} outlined` : 'The map is back');
  }
};
claimedBtn.addEventListener('click', () => showClaimed(!viewer.showClaimed, true));
window.addEventListener('keydown', (e) => {
  if ((e.key === 'c' || e.key === 'C') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.('input, textarea, select, dialog')) showClaimed(!viewer.showClaimed, true);
});
try { if (localStorage.getItem('mpp-show-claimed') === '1') showClaimed(true, false); } catch { /* storage unavailable */ }

// Its look follows the visitor's time of day; the sun-and-moon button picks one by hand.
const lightBtn = $('#light-btn');
const showLight = () => { lightBtn.title = daylight.label; lightBtn.setAttribute('aria-label', daylight.label); };
let daylight = null;
daylight = new Daylight((look) => {
  viewer.setMapLook(look);
  // The page's colours follow the map (see the data-look themes in app.css).
  const main = look.t < 0.5 ? look.from : look.to;
  if (document.documentElement.dataset.look !== main) {
    document.documentElement.dataset.look = main;
    viewer.refreshTheme();
  }
  if (daylight) showLight();
});
showLight();
lightBtn.addEventListener('click', () => { daylight.next(); toast(daylight.label); });

let hashTimer;
viewer.onViewChange = () => {
  // Photo wall mode may zoom past the normal limit; restore it once the user zooms back out.
  if (viewer.maxZoom > 256 && viewer.scale <= 256 && !photoWall.active) viewer.maxZoom = 256;
  captions.update();
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    if (photoWall.active) return;
    const [cx, cy] = viewer.center();
    if (Math.abs(viewer.scale - viewer.fitScale()) < 0.01) history.replaceState(null, '', location.pathname);
    else history.replaceState(null, '', `#v=${cx.toFixed(1)},${cy.toFixed(1)},${viewer.scale.toFixed(2)}`);
  }, 400);
};

$('#zoom-in').addEventListener('click', () => { viewer.onInteract(); viewer.zoomBy(2); });
$('#zoom-out').addEventListener('click', () => { viewer.onInteract(); viewer.zoomBy(0.5); });
$('#zoom-fit').addEventListener('click', () => { viewer.onInteract(); viewer.fit(); });
const aboutDialog = $('#about-dialog');
/** Show how it works; with forClaim, its main button continues into claiming pixels. */
function showAbout(forClaim) {
  $('#about-ok').textContent = forClaim ? 'Choose my pixels' : 'Got it';
  $('#about-cancel').hidden = !forClaim;
  aboutDialog.returnValue = '';
  aboutDialog.showModal();
}
$('#about-btn').addEventListener('click', () => showAbout(false));

function openClaim() {
  photoWall.stop(true);
  claim.open();
}
// The explanation appears the first time someone wants to claim pixels, not on arrival.
$('#claim-btn').addEventListener('click', () => {
  if (claim.isOpen) return claim.close();
  let seen = false;
  try { seen = localStorage.getItem('mpp-about-seen') === '1'; } catch { /* storage unavailable */ }
  if (seen) return openClaim();
  try { localStorage.setItem('mpp-about-seen', '1'); } catch { /* ignore */ }
  photoWall.stop(false);
  aboutDialog.addEventListener('close', () => { if (aboutDialog.returnValue === 'ok') openClaim(); }, { once: true });
  showAbout(true);
});

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.target.closest('dialog')) return;
  if (photoWall.active) photoWall.stop(true);
  else if (claim.isOpen && !claim.sel.size) claim.close();
});

// ------------------------------------------------------------------ photo wall mode

const photoWall = new PhotoWall(viewer, {
  onOpen: () => {}, // it stops right on the photo, so its caption appears by itself
  // Closing it on purpose turns off the automatic restart for this visit.
  onStop: (byUser) => { if (byUser) autoPhotoWall = false; resetIdle(); captions.update(); },
});
// Any zoom or drag by the user ends photo wall mode and gives them the wall.
viewer.onInteract = () => {
  if (arrival.active) arrival.skip(); // go straight to the photo
  photoWall.stop(false);
};

/** Photo wall mode is the default view, so it starts as soon as nothing else is going on. */
function canAutoStart() {
  // Not while someone is reading a caption, or busy with a dialog or the claim panel.
  return !document.hidden && !document.querySelector('dialog[open]') && !captions.visible && !arrival.active
    && !claim.isOpen && !!app.state?.claimed;
}

/** Start now, or as soon as the page is actually on screen (e.g. opened in a background tab). */
function startWhenVisible() {
  if (document.hidden) {
    document.addEventListener('visibilitychange', startWhenVisible, { once: true });
  } else if (canAutoStart()) {
    photoWall.start();
  }
}

// After a while without interaction it comes back by itself.
const IDLE_MS = 20000;
let autoPhotoWall = true;
let idleTimer;
function resetIdle() {
  clearTimeout(idleTimer);
  if (autoPhotoWall) idleTimer = setTimeout(maybeAutoStart, IDLE_MS);
}
function maybeAutoStart() {
  if (!autoPhotoWall || photoWall.active) return;
  if (!canAutoStart()) return resetIdle();
  photoWall.start();
}
for (const ev of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(ev, resetIdle, { passive: true });

$('#pw-resume').addEventListener('click', () => {
  autoPhotoWall = true; // pressing it also re-enables the automatic restart
  photoWall.start();
});

// ------------------------------------------------------------------ shops: of the day, and their owners'

// The shop of the day (the server's pick, the same for everyone): a chip in the header, and
// the first stop of the photo tour.
function showShopOfDay(s) {
  const o = s.owners.find((r) => r[0] === s.shopOfDay && r[4] === 'live');
  $('#sotd-btn').hidden = !o;
  if (o) $('#sotd-name').textContent = o[1];
  photoWall.featured = captions.featured = o ? o[0] : null;
}
$('#sotd-btn').addEventListener('click', () => {
  const p = shopPixel(app.state?.shopOfDay);
  if (p) focusPhoto(p.x, p.y);
});

/** Go to a claimed shop, from its own link (/s/<id>, ?qr=1 from its QR code, or #shop=<id>): the arrival, then its photo and details. */
async function arriveAtShop(id, source = 'link') {
  await mapReady;
  const p = shopPixel(id);
  if (!p || viewer.owners?.get(id)?.status !== 'live') return toast('That shop is not open (yet).');
  api(`/api/pixel?x=${p.x}&y=${p.y}`).then((d) => d.upload && shopHit(d.upload, 'view', source), () => {}); // (counted as from its link)
  focusPhoto(p.x, p.y, { artistic: true });
}

// The owner's page for their shop: its visitors, its link and QR code, and its details and
// photos to change. Opened with the private edit link (#edit=<upload>.<key>), by "My shop"
// (the keys this browser keeps), or by itself once a shop's payment has gone through.
const editDialog = $('#edit-dialog');
let editing = null; // { upload, key, data }
let editGallery = [];
$('#ed-category').append(...Object.entries(SHOP_CATEGORIES).map(([k, [e]]) => el('option', { value: k, text: e[0].toUpperCase() + e.slice(1) })));

function showMyShop() { $('#myshop-btn').hidden = !myShops().length; }
$('#myshop-btn').addEventListener('click', () => { const s = myShops().at(-1); if (s) openEdit(s.upload, s.key); });

async function openEdit(upload, key, { welcome = false } = {}) {
  let d;
  try {
    d = await api(`/api/shops/${upload}/edit`, { headers: { 'X-Edit-Key': key } });
  } catch (err) {
    toast(err.status === 404 ? 'That shop is not open yet: its payment may still be going through.' : err.message, { type: 'error', timeout: 8000 });
    return;
  }
  editing = { upload, key, data: d };
  rememberShop({ upload, key, shop: d.upload.shop, name: d.upload.shopName });
  showMyShop();
  fillEdit(d, welcome);
  if (!editDialog.open) editDialog.showModal();
}

function fillEdit(d, welcome) {
  const u = d.upload;
  $('#ed-title').textContent = u.shopName;
  $('#ed-welcome').hidden = !welcome;
  $('#ed-editlink').value = `${location.origin}/#edit=${editing.upload}.${editing.key}`;
  $('#ed-link').value = d.link;
  $('#ed-qr').src = d.qr;
  $('#ed-qr-dl').href = `${d.qr}?download=1`;
  $('#ed-name').value = u.shopName;
  $('#ed-category').value = u.shopCategory;
  $('#ed-color').value = u.shopColor || '#1ea05f';
  $('#ed-url').value = u.shopUrl || '';
  $('#ed-desc').value = u.shopDesc || '';
  $('#ed-hours').value = u.shopHours || '';
  $('#ed-contact').value = u.shopContact || '';
  const T = TIERS[u.tier];
  $('#ed-extras').hidden = !T.extras;
  $('#ed-offer').value = u.shopOffer || '';
  $('#ed-menu').value = u.shopMenu || '';
  $('#ed-links').value = (u.shopLinks || []).join('\n');
  $('#ed-gallery-max').textContent = `(up to ${T.gallery} photos: they replace the ones above)`;
  const lane = medinaReady() ? getMedina().laneNamedBy(u.shop) : null;
  $('#ed-names').hidden = !lane;
  if (lane) $('#ed-names').textContent = `As a grand shop, it gives its name to ${lane.t}: in addresses, on the map and in walking directions.`;
  // featuring it: for a stall or a shop not featured yet
  $('#ed-feature').hidden = u.tier === 'grand';
  $('#ed-feature-text').textContent = u.featured
    ? 'Your shop is featured: it is seen like a grand shop on the map, first in the search, on the walks and in the photo tour.'
    : 'Seen like a grand shop: from the whole wall on the map, first in the search, on the walks, and for 20 seconds in the photo tour.';
  $('#ed-feature-btn').hidden = u.featured;
  $('#ed-feature-btn').textContent = `Feature it for ${money(d.featuredPriceCents, d.currency)}`;
  $('#ed-photo').src = u.imageUrl;
  $('#ed-photo-file').value = '';
  $('#ed-gallery-file').value = '';
  $('#ed-gallery-clear').checked = false;
  editGallery = [];
  $('#ed-gallery').replaceChildren(...u.gallery.map((src) => el('span', { class: 'thumb' }, el('img', { src, alt: '' }))));
  $('#ed-gallery').hidden = !u.gallery.length;
  // its last 7 or 90 days: views (and website clicks inside them), and where they came from
  const days = d.stats.days, max = Math.max(1, ...days.map((x) => x.views)), long = days.length > 7;
  $('#ed-stats-title').textContent = long ? 'Visitors, the last 90 days' : 'Visitors this week';
  $('#ed-chart').classList.toggle('long', long);
  $('#ed-chart').style.gridTemplateColumns = `repeat(${days.length}, 1fr)`;
  $('#ed-chart').replaceChildren(...days.map((x) => {
    const v = el('i', { class: 'v' }), c = el('i', { class: 'c' });
    v.style.height = `${(x.views / max) * 100}%`;
    c.style.height = `${(x.clicks / max) * 100}%`;
    return el('div', { class: 'ed-day', title: `${x.day}: ${x.views} view${x.views === 1 ? '' : 's'}, ${x.clicks} website click${x.clicks === 1 ? '' : 's'}` },
      el('div', { class: 'ed-bars' }, v, c), el('span', { text: new Date(`${x.day}T12:00:00Z`).toLocaleDateString(undefined, long ? { day: 'numeric', month: 'short' } : { weekday: 'short' }) }));
  }));
  const week = days.slice(-7).reduce((a, x) => [a[0] + x.views, a[1] + x.clicks], [0, 0]);
  const n = (k, one) => `${fmt(k)} ${one}${k === 1 ? '' : 's'}`;
  $('#ed-totals').textContent = `This week: ${n(week[0], 'view')} and ${n(week[1], 'website click')}. Since it opened: ${n(d.stats.views, 'view')} and ${n(d.stats.clicks, 'click')}. A visitor counts once a day.`;
  const src = d.stats.sources, most = Math.max(1, ...(src || []).map((x) => x.views));
  $('#ed-sources').hidden = !src?.length;
  $('#ed-sources').replaceChildren(...(src || []).map((x) => {
    const bar = el('i');
    bar.style.width = `${(x.views / most) * 100}%`;
    return el('div', { class: 'ed-source' }, el('span', { text: SOURCES[x.source] || x.source }), el('span', {}, bar), el('b', { text: fmt(x.views) }));
  }));
  $('#ed-more-stats').hidden = !!src;
  $('#ed-csv').hidden = !src;
}

// Its visitors as a spreadsheet: a row a day (a shop's or grand shop's 90).
$('#ed-csv').addEventListener('click', () => {
  const d = editing?.data;
  if (!d) return;
  const rows = [['day', 'views', 'website clicks'], ...d.stats.days.map((x) => [x.day, x.views, x.clicks]), [], ['source (90 days)', 'views'], ...(d.stats.sources || []).map((x) => [SOURCES[x.source] || x.source, x.views])];
  const a = el('a', { href: URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })), download: `${d.upload.shopName.replace(/[^\w-]+/g, '-')}-visitors.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// Featuring a shop already open: a checkout of its own; back from it, followOrder.
$('#ed-feature-btn').addEventListener('click', async () => {
  if (!editing) return;
  const btn = $('#ed-feature-btn');
  btn.disabled = true;
  try {
    const r = await api(`/api/shops/${editing.upload}/feature`, { method: 'POST', headers: { 'X-Edit-Key': editing.key } });
    window.location.href = r.checkoutUrl;
  } catch (err) {
    toast(err.message, { type: 'error', timeout: 8000 });
    btn.disabled = false;
  }
});

$('#ed-close').addEventListener('click', () => editDialog.close());
for (const [btn, input, what] of [['#ed-copy', '#ed-link', "Your shop's link copied"], ['#ed-copy-edit', '#ed-editlink', 'Edit link copied: keep it private']]) {
  $(btn).addEventListener('click', () => { $(input).select(); navigator.clipboard?.writeText($(input).value).then(() => toast(what)); });
}
$('#ed-view').addEventListener('click', () => {
  const p = editing && shopPixel(editing.data.upload.shop);
  editDialog.close();
  if (p) focusPhoto(p.x, p.y);
});
$('#ed-gallery-file').addEventListener('change', (e) => {
  const max = TIERS[editing?.data.upload.tier || 'stall'].gallery, files = [...e.target.files].slice(0, max);
  if (e.target.files.length > max) toast(`Your shop's gallery has room for ${max} photos: the first ${max} are kept.`);
  editGallery = files;
  galleryThumbs($('#ed-gallery'), files, (k) => { editGallery = editGallery.filter((_, j) => j !== k); galleryThumbs($('#ed-gallery'), editGallery, () => {}); });
});
// A sign for the shop's window: its name, its QR code and its link (print.css shows only it).
$('#ed-print').addEventListener('click', () => {
  const d = editing?.data;
  if (!d) return;
  $('#ps-name').textContent = d.upload.shopName;
  $('#ps-link').textContent = d.link.replace(/^https?:\/\//, '');
  const img = $('#ps-qr');
  img.onload = () => { img.onload = null; window.print(); };
  img.src = d.qr;
  if (img.complete) { img.onload = null; window.print(); }
});

$('#edit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!editing) return;
  const btn = $('#ed-save'), fd = new FormData();
  for (const [k, f] of [['shopName', 'name'], ['shopCategory', 'category'], ['shopUrl', 'url'], ['shopColor', 'color'], ['shopDesc', 'desc'], ['shopHours', 'hours'], ['shopContact', 'contact'],
    ['shopOffer', 'offer'], ['shopMenu', 'menu'], ['shopLinks', 'links']]) {
    fd.set(k, $(`#ed-${f}`).value.trim());
  }
  btn.disabled = true;
  btn.textContent = 'Saving…';
  try {
    const photo = $('#ed-photo-file').files[0];
    if (photo) fd.set('photo', (await prepareImage(photo, 4096)).blob, 'photo.jpg');
    for (const [k, f] of editGallery.entries()) fd.append('gallery', (await prepareImage(f, 1600)).blob, `gallery-${k + 1}.jpg`);
    if ($('#ed-gallery-clear').checked && !editGallery.length) fd.set('clearGallery', 'true');
    const d = await api(`/api/shops/${editing.upload}/edit`, { method: 'POST', body: fd, headers: { 'X-Edit-Key': editing.key } });
    editing.data = d;
    rememberShop({ upload: editing.upload, key: editing.key, shop: d.upload.shop, name: d.upload.shopName });
    fillEdit(d, false);
    captions.cache.clear();
    await refreshState();
    toast(photo ? 'Saved. Your new photo appears on the wall in a moment.' : 'Saved.', { type: 'ok' });
  } catch (err) {
    toast(err.message, { type: 'error', timeout: 8000 });
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save changes';
  }
});

// ------------------------------------------------------------------ returning from checkout

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function followOrder(id, free = false) {
  const t = toast(free ? 'Publishing your free pixels…' : 'Payment received. Publishing…', { spinner: true, timeout: 0 });
  let focused = false, welcomed = false;
  for (let i = 0; i < 150; i++) {
    let o = null;
    try {
      o = await api(`/api/orders/${id}`);
    } catch (err) {
      if (err.status === 404) break;
    }
    if (o?.layout === 'feature' && o.status === 'live') { // (featuring a shop: no pixels to publish)
      await refreshState();
      t.update('Your shop is featured now: it is seen like a grand shop.', { type: 'ok', timeout: 10000 });
      const mine = myShops().find((s) => s.upload === o.featureUpload);
      if (mine) openEdit(mine.upload, mine.key);
      return;
    }
    if (o && o.layout !== 'feature' && (o.status === 'paid' || o.status === 'live')) {
      await refreshState();
      const rects = o.uploads.map((u) => [u.x, u.y, u.w, u.h]);
      if (!focused) {
        focused = true;
        const xs = rects.map((r) => r[0]), ys = rects.map((r) => r[1]);
        const x0 = Math.min(...xs), y0 = Math.min(...ys);
        const x1 = Math.max(...rects.map((r) => r[0] + r[2])), y1 = Math.max(...rects.map((r) => r[1] + r[3]));
        viewer.focusRect(x0, y0, x1 - x0, y1 - y0, { maxScale: 48 });
      }
      viewer.flash(rects, 8000);
      const mine = o.layout === 'shop' && !welcomed && myShops().find((s) => s.order === id);
      if (mine) { welcomed = true; openEdit(mine.upload, mine.key, { welcome: true }); }
      if (o.status === 'live') {
        const u = o.uploads[0];
        t.update('Your pixels are live. Thank you!', {
          type: 'ok', timeout: 12000,
          action: { label: 'Copy link', onClick: () => navigator.clipboard?.writeText(`${location.origin}/#p=${u.x},${u.y}`).then(() => toast('Link copied')) },
        });
        return;
      }
    } else if (o?.status === 'processing') {
      t.update('Your payment is processing. Your pixels are reserved and will appear as soon as it clears.', { type: 'ok', timeout: 15000 });
      return;
    } else if (o && ['refunded', 'conflict'].includes(o.status)) {
      t.update(o.layout === 'feature' ? 'That shop was featured already (or has closed), so this payment is refunded in full.' : o.status === 'refunded'
        ? 'Sorry, someone else claimed those pixels while you were paying, so you have been refunded in full.'
        : 'Sorry, someone else claimed those pixels while you were paying. A full refund is on its way.', { type: 'error', timeout: 20000 });
      await refreshState();
      return;
    } else if (o && ['expired', 'cancelled'].includes(o.status)) {
      t.update('This checkout expired before the payment went through. Nothing was charged.', { type: 'error', timeout: 12000 });
      await refreshState();
      return;
    }
    await sleep(i < 20 ? 1500 : 4000);
  }
  t.update('Still waiting for the payment confirmation. Refresh the page in a minute to see your pixels.', { timeout: 12000 });
}

async function cancelOrder(id) {
  try {
    const o = await api(`/api/orders/${id}/cancel`, { method: 'POST' });
    if (o.status === 'cancelled' || o.status === 'expired') toast('Checkout cancelled. Your pixels were released.');
    else if (o.status === 'paid' || o.status === 'live') return followOrder(id);
  } catch { /* ignore */ }
  await refreshState();
}

// ------------------------------------------------------------------ start

(async function start() {
  try {
    const s = await refreshState();
    applyConfig(s);
  } catch (err) {
    toast('Could not load the wall. Please refresh the page.', { type: 'error', timeout: 0 });
    console.error(err);
    return;
  }

  const params = new URLSearchParams(location.search);
  const orderId = params.get('order');
  if (orderId) {
    history.replaceState(null, '', location.pathname);
    if (params.get('checkout') === 'cancelled') cancelOrder(orderId);
    else followOrder(orderId, params.get('free') === '1');
  } else {
    const h = location.hash, own = /^\/s\/(\d+)\/?$/.exec(location.pathname);
    let m;
    if ((m = /^#edit=([0-9a-f-]{36})\.([\w-]{10,64})$/.exec(h))) {
      history.replaceState(null, '', location.pathname); // (the key out of the address bar)
      openEdit(m[1], m[2]);
    } else if (own || (m = /^#shop=(\d+)$/.exec(h))) {
      arriveAtShop(Number((own || m)[1]), params.get('qr') ? 'qr' : 'link');
    } else if ((m = /^#p=(\d+),(\d+)$/.exec(h))) {
      focusPhoto(Math.min(N - 1, +m[1]), Math.min(N - 1, +m[2]), { artistic: true });
    } else if ((m = /^#v=([\d.]+),([\d.]+),([\d.]+)$/.exec(h))) {
      viewer.setView(+m[1], +m[2], +m[3]);
    } else {
      startWhenVisible();
    }
  }

  window.addEventListener('hashchange', () => {
    let m;
    if ((m = /^#edit=([0-9a-f-]{36})\.([\w-]{10,64})$/.exec(location.hash))) {
      history.replaceState(null, '', location.pathname);
      return openEdit(m[1], m[2]);
    }
    if ((m = /^#shop=(\d+)$/.exec(location.hash))) return arriveAtShop(+m[1]);
    if (!(m = /^#p=(\d+),(\d+)$/.exec(location.hash))) return;
    focusPhoto(Math.min(N - 1, +m[1]), Math.min(N - 1, +m[2]), { artistic: true });
  });
  showMyShop();

  resetIdle();
  setInterval(() => { if (!document.hidden) refreshState().catch(() => {}); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshState().catch(() => {}); });
})();
