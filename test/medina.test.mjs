// The medina map (public/js/medina.js): every pixel's address must be unique and must
// never change, since people are told it when they claim their pixels.
import assert from 'node:assert/strict';
import { BOAT, KIND, Medina, unpack } from '../public/js/medina.js';

const m = new Medina();
const seen = new Map();
for (let y = 0; y < 1000; y++) {
  for (let x = 0; x < 1000; x++) {
    const a = m.address(x, y);
    assert.ok(a && a.title && a.ar && a.quarter.t, `pixel (${x}, ${y}) has an address`);
    const other = seen.get(a.text);
    assert.equal(other, undefined, `"${a.text}" is the address of (${x}, ${y}) and of pixel #${other}`);
    seen.set(a.text, y * 1000 + x);
  }
}
console.log('  ✓ all 1,000,000 addresses are unique');

// Fixed addresses: if these change, every claimed pixel's address has moved.
assert.equal(m.address(777, 21).text, '2 Trig el-Qandil, Dar Hichem Ben Yassine, room 75, Houmet el-Hmama');
assert.equal(m.address(829, 600).text, '158 Souk es-Sakkajine el-Kbir, Qahwet Ben Othman, table 34, Houmet er-Rih');
assert.equal(m.address(100, 476).text, 'Oued en-Nour, mooring 3791, north bank, Houmet ech-Chebbek');
assert.equal(m.address(300, 447).text, 'Rsif el-Oued, cobblestone 1332, north bank, Houmet er-Rih');
assert.equal(m.address(431, 416).text, 'Qantret el-Blaghjia el-Kbir, stone 23, Houmet er-Rih');
assert.equal(m.address(250, 481).text, 'Oued en-Nour, mooring 2891, south bank, Houmet er-Rih');
assert.equal(m.address(208, 479).text, 'Qantret en-Nour, stone 177, Houmet er-Rih');
assert.equal(m.address(508, 313).text, 'el-Jamaa el-Kbir, tile 4251, Houmet er-Rih');
assert.equal(m.address(333, 0).text, 'Bab er-Rih, threshold 4, Houmet el-Barq');
assert.equal(m.address(125, 575).text, '1 Nahj el-Hlal, Masjed el-Qahwa, tile 466, Houmet el-Qahwa');
assert.equal(m.address(517, 165).text, '1 Sabbat el-Fajr, Jamiet ez-Zitouna, book 5221, Houmet el-Qandil');
assert.equal(m.address(637, 236).text, 'Sabil el-Leil, stone 119, Houmet el-Asfour');
assert.equal(m.address(955, 488).text, '1 Zenqet el-Ward, Mahbat el-Hilikoptir, square metre 821, Houmet el-Fadha');
assert.equal(m.address(246, 18).text, '5 Nahj ez-Zhar, Dar Rachid Ben Ridha, room 76, Houmet el-Barq');
assert.equal(m.address(663, 37).text, '2 Sabbat en-Nour, Kouchet el-Ain, shelf 1, Houmet el-Qandil');
// the green garden, its amenities, the alley that is its edge, and the houses facing it
assert.equal(m.address(480, 700).text, 'Jnen el-Khadra, the dunes, dune 4792, Houmet er-Rih');
assert.equal(m.address(527, 486).text, 'Jnen el-Khadra, the wheat fields, ear of wheat 2972, Houmet er-Rih');
assert.equal(m.address(507, 451).text, 'Jnen el-Khadra, the pond Birket el-Hrir, ripple 69, Houmet er-Rih');
assert.equal(m.address(480, 598).text, 'Jnen el-Khadra, the water garden, tile 551, Houmet er-Rih');
assert.equal(m.address(539, 440).text, 'Jnen el-Khadra, the statue of Ibn Khaldun, stone 21, Houmet er-Rih');
assert.equal(m.address(519, 686).text, 'Jnen el-Khadra, the plaza Sahet en-Najma, paving stone 792, Houmet er-Rih');
// the campus's one building: an office for each firm, side by side out to the water, and the lounge they share
assert.equal(m.address(497, 428).text, 'Jnen el-Khadra, Aziz IT, rack 146, Houmet er-Rih');
assert.equal(m.address(508, 423).text, "Jnen el-Khadra, Agence d'architecture Rõübà Hànnáchî, drawing board 111, Houmet er-Rih");
assert.equal(m.address(522, 425).text, 'Jnen el-Khadra, Alan Zhao Institute, bench 151, Houmet er-Rih');
assert.equal(m.address(509, 432).text, 'Jnen el-Khadra, the common lounge Le Salon, seat 58, Houmet er-Rih');
for (const firm of ['Alan Zhao Institute', "Agence d'architecture Rõübà Hànnáchî", 'Aziz IT']) { // (each with its own way out onto the water)
  let shore = false;
  for (let y = 405; y < 440 && !shore; y++) for (let x = 490; x < 530 && !shore; x++) shore = m.address(x, y).detail.startsWith(firm) && [1, -1, 1000, -1000].some((o) => m.water[y * 1000 + x + o]);
  assert.ok(shore, `${firm}'s office reaches the water`);
}
{ // each office well over a café's size (14 × 10 m), the institute's the largest
  const area = {};
  for (let i = 0; i < 1e6; i++) { const d = m.address(i % 1000, Math.floor(i / 1000)).detail; for (const f of ['Alan Zhao Institute', "Agence d'architecture", 'Aziz IT']) if (d.startsWith(f)) area[f] = (area[f] || 0) + 1; }
  assert.ok(Object.values(area).every((n) => n >= 180) && area['Alan Zhao Institute'] === Math.max(...Object.values(area)), `the offices are 180 m² or more, the institute's the largest (${JSON.stringify(area)})`);
}
assert.equal(m.address(530, 436).text, 'Jnen el-Khadra, the stream, ripple 28, Houmet er-Rih');
assert.equal(m.address(537, 601).text, 'Jnen el-Khadra, the coastal plain, olive tree 13, Houmet er-Rih');
assert.equal(m.address(512, 386).text, 'Jnen el-Khadra, the sea, wave 1, Houmet er-Rih');
assert.equal(m.address(530, 644).text, 'Jnen el-Khadra, the open-air concert hall Masrah el-Khadra, seat 1126, Houmet er-Rih');
assert.equal(m.address(552, 436).text, 'Jnen el-Khadra, the ferry stop Mersa en-Nejma, plank 81, Houmet er-Rih');
assert.equal(m.address(469, 433).text, 'Zenqet el-Khadra, cobblestone 1, Houmet er-Rih');
assert.equal(m.address(457, 471).text, 'Zenqet el-Khadra, cobblestone 117, Houmet er-Rih');
assert.equal(m.address(440, 455).text, 'Mawqef el-Khadra, bay 227, Houmet er-Rih');
const again = new Medina();
assert.deepEqual(again.place, m.place);
assert.deepEqual(again.number, m.number);
assert.deepEqual(again.paint('day'), m.paint('day'));
console.log('  ✓ addresses are stable');

// Zones (landmarks, and the quarter mosques, schools, playgrounds and squares) stay clear
// of every lane and souk.
let crossings = 0;
for (let i = 0; i < 1e6; i++) {
  const k = Math.floor(m.place[i] / (8192 * 8192));
  if (k !== KIND.LANE && k !== KIND.SOUK) continue;
  if (m.zoneAt((i % 1000) + 0.5, Math.floor(i / 1000) + 0.5, 0)) crossings++;
}
assert.equal(crossings, 0, 'no lane or souk runs through a zone');
console.log(`  ✓ no lane or souk runs through any of the ${m.zones.length} zones`);

// No house spans a souk or the river: each lies in one quarter, on one bank (m.side).
const parcelOf = new Map();
let spans = 0;
for (let i = 0; i < 1e6; i++) {
  if (Math.floor(m.place[i] / (8192 * 8192)) !== KIND.HOUSE) continue;
  const id = Math.floor(m.place[i] / 8192) % 8192, x = i % 1000, y = Math.floor(i / 1000);
  const pc = m.quarterOf[i] * 2 + m.side[i];
  if (!parcelOf.has(id)) parcelOf.set(id, pc);
  else if (parcelOf.get(id) !== pc) spans++;
}
assert.equal(spans, 0, 'no souk or river runs through a house');
console.log(`  ✓ no souk or river runs through any of the ${parcelOf.size} houses`);

// Bridges cross the river square on (the souks bend to meet them): each deck's long axis
// is square to the way the river's own water runs beside it.
const axis = (pts) => { // the main direction of a set of points, as a unit vector
  let n = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
  for (const [x, y] of pts) { n++; mx += x; my += y; xx += x * x; yy += y * y; xy += x * y; }
  mx /= n; my /= n;
  const a = 0.5 * Math.atan2(2 * (xy / n - mx * my), xx / n - mx * mx - (yy / n - my * my));
  return [Math.cos(a), Math.sin(a), mx, my];
};
const decks = new Map();
for (let i = 0; i < 1e6; i++) {
  const p = m.place[i];
  if (Math.floor(p / (8192 * 8192)) !== KIND.BRIDGE) continue;
  if (!decks.has(p)) decks.set(p, []);
  decks.get(p).push([i % 1000, Math.floor(i / 1000)]);
}
assert.ok(decks.size >= 3, 'souks cross the river by bridges');
for (const deck of decks.values()) {
  const [dx, dy, mx, my] = axis(deck), water = [];
  for (let y = Math.round(my) - 18; y <= Math.round(my) + 18; y++) {
    for (let x = Math.round(mx) - 18; x <= Math.round(mx) + 18; x++) {
      if ((x - mx) ** 2 + (y - my) ** 2 < 18 * 18 && Math.floor(m.place[y * 1000 + x] / (8192 * 8192)) === KIND.RIVER) water.push([x, y]);
    }
  }
  const [rx, ry] = axis(water);
  assert.ok(Math.abs(dx * rx + dy * ry) < Math.sin(Math.PI / 12), `the bridge at (${Math.round(mx)}, ${Math.round(my)}) crosses the river square on`);
}
console.log(`  ✓ all ${decks.size} souk bridges cross the river square on`);

// The green garden lies in one piece, with the river for its sea: no lane, souk or house inside its outline.
let garden = 0, sea = 0;
for (let i = 0; i < 1e6; i++) {
  const [k, a, b] = [Math.floor(m.place[i] / (8192 * 8192)), Math.floor(m.place[i] / 8192) % 8192, m.place[i] % 8192];
  if (k !== KIND.LANDMARK || m.address(i % 1000, Math.floor(i / 1000)).title !== 'Jnen el-Khadra') continue;
  garden++;
  if (b === 1) sea++;
}
assert.ok(garden > 30000 && sea > 10000, `the green garden is large (${garden} px) and has its sea (${sea} px)`);
console.log(`  ✓ the green garden covers ${garden} pixels, ${sea} of them its sea`);
// …and is part of the street plan: wherever its land meets the medina, it meets its own alley.
const inGarden = (i) => Math.floor(m.place[i] / (8192 * 8192)) === KIND.LANDMARK && m.address(i % 1000, Math.floor(i / 1000)).title === 'Jnen el-Khadra';
let edges = 0, offRoad = 0;
for (let i = 1000; i < 999000; i++) {
  if (!inGarden(i) || m.water[i]) continue;
  for (const j of [i - 1, i + 1, i - 1000, i + 1000]) {
    if (inGarden(j)) continue;
    edges++;
    const k = Math.floor(m.place[j] / (8192 * 8192));
    if (k !== KIND.RING && k !== KIND.RIVER && k !== KIND.BRIDGE) offRoad++;
  }
}
assert.equal(offRoad, 0, 'the green garden is bounded by its alley or the water all round');
console.log(`  ✓ the green garden is bounded all round by its alley or the water (${edges} edges)`);

// No souk runs alongside the green garden on its own bank: within its rows of houses, a
// souk only heads towards it (meeting its road end on), never along it.
let alongside = 0;
for (let y = 1; y < 999; y++) {
  for (let x = 1; x < 999; x++) {
    const i = y * 1000 + x;
    if (Math.floor(m.place[i] / (8192 * 8192)) !== KIND.SOUK || m.side[i] !== 1) continue;
    // within 40 px of the garden road, and the souk runs the same way as the road near it
    let road = null;
    for (let r = 2; r <= 40 && !road; r += 2) {
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
        const j = (y + dy) * 1000 + x + dx;
        if (x + dx >= 0 && x + dx < 1000 && Math.floor(m.place[j] / (8192 * 8192)) === KIND.RING && m.address(x + dx, y + dy).title === 'Zenqet el-Khadra') { road = [dx, dy]; break; }
      }
    }
    if (road && Math.abs(road[0]) + Math.abs(road[1]) > 12) {
      // the souk continues across the line towards the road (heading to it), or along it
      const [dx, dy] = road, l = Math.abs(dx) + Math.abs(dy), sx = Math.round(-dy / l * 6), sy = Math.round(dx / l * 6);
      const k1 = Math.floor(m.place[(y + sy) * 1000 + x + sx] / (8192 * 8192)), k2 = Math.floor(m.place[(y - sy) * 1000 + x - sx] / (8192 * 8192));
      if (k1 === KIND.SOUK && k2 === KIND.SOUK) alongside++;
    }
  }
}
assert.ok(alongside < 40, `no souk runs alongside the green garden (${alongside} px do)`);
console.log('  ✓ no souk runs alongside the green garden: they meet its alley end on');

// Places are drawn at their real size (a pixel is about a metre): a full-size football
// ground in a block of its own, the university's campus, and the green garden's concert hall.
const size = (name) => { let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (let i = 0; i < 1e6; i++) if (m.address(i % 1000, Math.floor(i / 1000)).detail.startsWith(name)) { const x = i % 1000, y = Math.floor(i / 1000); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x1 - x0 + 1, y1 - y0 + 1]; };
const [pw, ph] = size('Malaab el-Koura'), [hw2, hh2] = size('the open-air concert hall');
assert.ok(pw >= 92 && pw <= 122 && ph >= 47 && ph <= 92, `the football ground is within the rules, 90–120 × 45–90 m (${pw} × ${ph})`);
assert.ok(Math.max(hw2, hh2) >= 60 && Math.min(hw2, hh2) >= 40, `the concert hall is about 66 × 44 m (${hw2} × ${hh2})`);
const [uw, uh] = size('Jamiet ez-Zitouna');
assert.ok(uw >= 104 && uh >= 74, `the university's campus is about 120 × 86 m (${uw} × ${uh})`);
console.log(`  ✓ the football ground (${pw} × ${ph} m), the university (${uw} × ${uh} m) and the concert hall (${hw2} × ${hh2} m) are their real size`);

// Shops and houses are a medina's size: a souk's shops a few metres across, courtyard
// houses of a few hundred square metres, and a street (or a dead-end passage through the
// block) at every door.
{
  const area = new Map(), door = new Set(), shut = new Set([KIND.LANE, KIND.SOUK, KIND.SQUARE, KIND.RING, KIND.QUAY, KIND.SABIL, KIND.GATE, KIND.BRIDGE]);
  for (let i = 0; i < 1e6; i++) {
    const [k, a] = unpack(m.place[i]);
    if (k !== KIND.HOUSE || m.zoneById.has(a)) continue;
    area.set(a, (area.get(a) || 0) + 1);
    const x = i % 1000;
    for (const j of [x > 0 ? i - 1 : -1, x < 999 ? i + 1 : -1, i - 1000, i + 1000]) if (j >= 0 && j < 1e6 && shut.has(unpack(m.place[j])[0])) door.add(a);
  }
  const median = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const shops = [...area].filter(([a]) => m.front.get(a)?.souk !== undefined && m.use[a] !== 'parking').map(([, n]) => n);
  const houses = [...area].filter(([a]) => m.blocks.kind[a] === 0).map(([, n]) => n);
  assert.ok(median(shops) >= 25 && median(shops) <= 80, `a souk's shops are a few metres across (median ${median(shops)} m²)`);
  assert.ok(median(houses) >= 150 && median(houses) <= 600, `courtyard houses of a few hundred m² (median ${median(houses)} m²)`);
  assert.ok(houses.filter((n) => n > 1500).length <= houses.length / 100, 'hardly any house is palace-sized');
  assert.equal(area.size - door.size, 0, 'every house has a street, or a passage, at its door');
  console.log(`  ✓ ${shops.length} shops (median ${median(shops)} m²) and ${houses.length} courtyard houses (median ${median(houses)} m²), each with a street at its door`);
}

// Car parks are rows of shops on a souk, so cars come in off a main road.
const parks = m.use.map((u, id) => (u === 'parking' ? id : -1)).filter((id) => id >= 0);
assert.ok(parks.length >= 10, `there are car parks (${parks.length} plots)`);
for (const id of parks) assert.ok(m.front.get(id)?.souk !== undefined, 'every car park opens onto a souk');
console.log(`  ✓ every car park (${new Set(parks.map((id) => m.blocks.rep[id])).size}) opens onto a souk`);

// Every icon on the map opens a picture of its place, and labelAt() finds it where it is drawn.
const { picture } = await import('../public/js/pictures.js');
const { labelAt } = await import('../public/js/medina.js');
const L = m.labels, icons = new Set([...L.places.map((p) => p.icon), ...L.landmarks.map((l) => l.icon), 'bridge', 'fountain', 'masjed']);
for (const icon of icons) assert.ok(picture(icon).startsWith('<svg'), `there is a picture of a ${icon}`);
const view = (cx, cy, scale) => ({ scale, sx: (x) => 400 + (x - cx) * scale, sy: (y) => 400 + (y - cy) * scale });
const mosque = L.landmarks.find((l) => l.icon === 'mosque');
assert.equal(labelAt(view(mosque.x, mosque.y, 1), m, 400, 396)?.t, 'el-Jamaa el-Kbir', 'the Great Mosque is found where its icon is drawn');
const cafe = L.places.find((p) => p.icon === 'cafe');
assert.equal(labelAt(view(cafe.x, cafe.y, 5), m, 401, 399)?.icon, 'cafe', 'a café is found at its icon');
assert.notEqual(labelAt(view(cafe.x, cafe.y, 0.5), m, 400, 400)?.icon, 'cafe', 'but not while its icon is hidden');
console.log(`  ✓ every kind of icon (${icons.size}) has a picture, found where it is drawn`);

// The map's search finds its places: every gate, bridge and landmark among them, each
// with its middle inside its outline (search.js lights them up by these).
{
  const { entries } = m.directory(), kinds = (k) => entries.filter((e) => e.kind === k);
  assert.equal(kinds('Gates').length, m.gates.length, 'every gate can be searched for');
  assert.equal(kinds('Bridges').length, m.bridges.length, 'every souk bridge can be searched for');
  assert.ok(kinds('Landmarks').some((e) => e.t === 'el-Jamaa el-Kbir') && kinds('Landmarks').some((e) => e.t === 'Jamiet ez-Zitouna'), 'the landmarks can be searched for');
  for (const e of entries) assert.ok(e.x >= e.box[0] && e.x <= e.box[2] + 1 && e.y >= e.box[1] && e.y <= e.box[3] + 1, `${e.t} lies within its outline`);
  // No two places share a name: not in the search, nor among all the houses and shops.
  const named = new Map();
  for (const e of entries) { assert.ok(!named.has(e.t), `only one place is called ${e.t}`); named.set(e.t, e); }
  const houses = new Set();
  m.use.forEach((u, id) => {
    if ((!m.blocks.alive[id] && !m.zoneById.has(id)) || u === 'square' || (u === 'parking' && m.blocks.rep[id] !== id) || m.saleShops().has(id)) return; // (a shop for sale takes its buyer's name)
    const t = m.building(id).t;
    assert.ok(!houses.has(t), `only one house is called ${t}`);
    houses.add(t);
  });
  console.log(`  ✓ the map's search knows ${entries.length} places, and no two places (nor any of the ${houses.size} houses) share a name`);
  // The (nearly) rectangular shops are for sale: each its inside (not its walls, which stay the
  // map's), the largest rectangle in it at the full price and any rest at the lower one.
  const sale = [...m.saleShops().values()];
  assert.ok(sale.length > 100, `shops are for sale (${sale.length})`);
  for (const sh of sale) {
    const all = new Set(m.shopCells(sh.id)), inside = new Set(sh.cells);
    assert.ok(all.size >= 0.9 * ((Math.max(...[...all].map((i) => i % 1000)) - Math.min(...[...all].map((i) => i % 1000)) + 1) * (Math.max(...[...all].map((i) => Math.floor(i / 1000))) - Math.min(...[...all].map((i) => Math.floor(i / 1000))) + 1)), 'a shop for sale fills nine tenths of the rectangle round it');
    assert.ok(sh.walls.length && sh.walls.every((i) => !inside.has(i) && all.has(i)) && sh.cells.length + sh.walls.length === all.size, 'its walls are its edge, and not for sale');
    assert.ok(sh.cells.every((i) => [1, -1, 1000, -1000].every((o) => all.has(i + o))), 'its inside is all within its walls');
    for (let y = sh.core.y; y < sh.core.y + sh.core.h; y++) for (let x = sh.core.x; x < sh.core.x + sh.core.w; x++) assert.ok(inside.has(y * 1000 + x), 'its rectangle is inside it');
    assert.equal(sh.rest, sh.cells.length - sh.core.w * sh.core.h);
  }
  const forSale = m.labels.places.filter((p) => p.icon === 'sale');
  assert.equal(forSale.length, sale.length, 'each shop for sale is labelled so');
  m.setOwners([[sale[0].id, 'Café Lumière', 'cafe', 'https://example.com/', 'live', '#c4533a']]);
  const owned = m.labels.places.find((p) => p.sale === sale[0].id), at = sale[0].cells[0];
  assert.ok(owned.t === 'Café Lumière' && owned.icon === 'cafe' && m.address(at % 1000, Math.floor(at / 1000)).detail.startsWith('Café Lumière'), "a claimed shop takes its buyer's name, on the map and in its address");
  const [biz] = m.businesses();
  assert.ok(m.businesses().length === 1 && biz.t === 'Café Lumière' && biz.kind === 'Businesses' && biz.shop === sale[0].id && biz.color === '#c4533a', 'a claimed shop is listed among the businesses');
  assert.ok(biz.cells.length === sale[0].cells.length + sale[0].walls.length && biz.cells.every((i) => i % 1000 >= biz.box[0] && i % 1000 <= biz.box[2] && Math.floor(i / 1000) >= biz.box[1] && Math.floor(i / 1000) <= biz.box[3]), '…the whole of it, within its box');
  m.setOwners([]);
  assert.equal(m.businesses().length, 0, '…and no longer once it is not');
  // A grand shop names the nearest lane no earlier one has; a smaller one names none.
  const grand = sale.filter((sh) => sh.cells.length >= 200), small = sale.find((sh) => sh.cells.length < 30);
  m.setOwners([[grand[0].id, 'Dar Lumière', 'cafe', null, 'live'], [grand[1].id, 'Bait Nour', 'shop', null, 'live'], [small.id, 'Kiosk', 'shop', null, 'live', null, null, true]]);
  const l0 = m.laneNamedBy(grand[0].id), l1 = m.laneNamedBy(grand[1].id);
  assert.ok(l0?.t.endsWith('Dar Lumière') && l1?.t.endsWith('Bait Nour') && m.laneNamedBy(small.id) === null, `a grand shop names a lane (${l0?.t}), a stall none`);
  const ranked = m.businesses();
  assert.ok(ranked.every((e) => e.rank === 3) && ranked.find((e) => e.shop === grand[0].id).note === `names ${l0.t}`, 'grand and featured businesses rank first, with the lane they name');
  m.setOwners([]);
  assert.equal(m.laneNamedBy(grand[0].id), null, '…and the lane has its own name back');
  console.log(`  ✓ ${sale.length} shops are for sale (${sale.filter((sh) => !sh.rest).length} rectangles inside), their walls not, each labelled so until claimed`);
}

// The day shows on the map: the seasons in the plantings, market day's stalls, lanterns
// after dark (and Ramadan's coloured lights).
const { calendarAt, isRamadan, seasonAt } = await import('../public/js/calendar.js');
assert.equal(isRamadan(new Date(2026, 1, 20, 12)), true, 'Ramadan 2026 began in mid-February');
assert.equal(isRamadan(new Date(2026, 3, 1, 12)), false);
assert.equal(seasonAt(new Date(2026, 6, 1)), 'summer');
assert.deepEqual(calendarAt(new Date(2026, 9, 25, 12)), { season: 'autumn', market: true, ramadan: false }, 'a Sunday in autumn');
const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
const plain = m.paint('day');
assert.ok(differ(plain, m.paint('day', { season: 'summer' })) > 1000, 'the wheat ripens in summer');
assert.ok(differ(plain, m.paint('day', { market: true })) > 200, 'stalls line the market souk on market day');
assert.ok(differ(m.paint('night'), m.paint('night', { ramadan: true })) > 1000, 'Ramadan lights at night');
console.log('  ✓ the seasons, market day and Ramadan show on the map');

// Every gate has a way in, and the way on foot from each to the Great Mosque.
for (const g of m.gates) {
  const [x, y] = g.side === 0 ? [g.at, 1] : g.side === 1 ? [998, g.at] : g.side === 2 ? [g.at, 998] : [1, g.at];
  const r = m.route(x, y, 508, 313);
  assert.ok(r && r.metres > 100 && r.metres < 2000, `a walk from ${g.t} at (${x}, ${y}) to the Great Mosque (${r?.metres} m)`);
}
console.log(`  ✓ every gate (${m.gates.length}) has a way in, and a walk to the Great Mosque`);

// The main streets make sense: every souk ends at another street (a souk, a fountain's
// square, the quay, the garden's alley, a bridge or a gate), never in a dead end; every
// bridge runs straight on from a souk; gates stand well apart along the wall.
{
  const street = new Set([KIND.SOUK, KIND.SABIL, KIND.QUAY, KIND.RING, KIND.GATE, KIND.BRIDGE, KIND.SQUARE]);
  const soukAt = (x, y) => { const [k, a, b] = unpack(m.place[Math.floor(y) * 1000 + Math.floor(x)]); return k === KIND.SOUK ? a * 8192 + b : -1; };
  let ends = 0;
  for (const [key, line] of m.soukLines) {
    const inside = line.filter(([x, y]) => x >= 0 && y >= 0 && x < 1000 && y < 1000), on = inside.map(([x, y]) => soukAt(x, y) === key);
    if (!on.some(Boolean)) continue;
    for (const end of [on.indexOf(true), on.lastIndexOf(true)]) {
      const [x, y] = inside[end];
      let meets = false;
      for (let dy = -7; dy <= 7 && !meets; dy++) for (let dx = -7; dx <= 7 && !meets; dx++) {
        const X = Math.floor(x) + dx, Y = Math.floor(y) + dy;
        if (X < 0 || Y < 0 || X >= 1000 || Y >= 1000) continue;
        const [k, a, b] = unpack(m.place[Y * 1000 + X]);
        meets = (street.has(k) && !(k === KIND.SOUK && a * 8192 + b === key)) || (k === KIND.LANDMARK && m.address(X, Y).title === 'Qantret en-Nour');
      }
      assert.ok(meets, `the souk ending at (${Math.round(x)}, ${Math.round(y)}) meets another street`);
      ends++;
    }
  }
  for (const b of [...m.bridges, m.grand]) { // a souk (bent to meet it) at one end of the deck, at least
    const ends2 = [-1, 1].map((sg) => [b.x - b.ty * b.half * sg, b.y + b.tx * b.half * sg]);
    const souk = ends2.some(([x, y]) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (unpack(m.place[(Math.round(y) + dy) * 1000 + Math.round(x) + dx])[0] === KIND.SOUK) return true; return false; });
    assert.ok(souk, `the bridge at (${Math.round(b.x)}, ${Math.round(b.y)}) runs straight on from a souk`);
  }
  for (const g of m.gates) for (const o of m.gates) if (o !== g && o.side === g.side) assert.ok(Math.abs(o.at - g.at) >= 90, `${g.t} and ${o.t} are well apart`);
  // and none points into the green garden: a souk drawn by it or its sea has a good stretch on the land (or carries a bridge)
  const carries = new Set([...m.bridges.map((b) => b.key), m.grandKey]);
  for (const [key, line] of m.soukLines) {
    if (m.absorbed.has(key) || carries.has(key)) continue;
    let land = 0, garden = false;
    for (const [x, y] of line) {
      if (x < 0 || y < 0 || x >= 1000 || y >= 1000) continue;
      const i = Math.floor(y) * 1000 + Math.floor(x), [k, a] = unpack(m.place[i]);
      if (m.water[i] === 2 || (k === KIND.LANDMARK && m.address(Math.floor(x), Math.floor(y)).title === 'Jnen el-Khadra')) garden = true;
      else if (!m.water[i]) land++;
    }
    assert.ok(!garden || land >= 50, `the souk ending at (${Math.round(line[0][0])}, ${Math.round(line[0][1])}) does not just point into the green garden`);
  }
  // every souk is the same width all along (measured square across it, away from its ends)
  const widths = [];
  for (const [key, line] of m.soukLines) {
    if (m.absorbed.has(key) || line.length < 120) continue;
    for (const f of [0.3, 0.5, 0.7]) {
      const k = Math.floor(line.length * f), [x, y] = line[k], [ax, ay] = line[k - 3], [bx, by] = line[k + 3];
      if (x < 5 || y < 5 || x > 995 || y > 995) continue;
      const l = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / l, ny = (bx - ax) / l;
      let n = 0;
      for (let t = -10; t <= 10; t += 0.25) { const [kd, a2, b2] = unpack(m.place[Math.floor(y + ny * t) * 1000 + Math.floor(x + nx * t)]); if (kd === KIND.SOUK && a2 * 8192 + b2 === key) n++; }
      if (n) widths.push(n / 4);
    }
  }
  const wide = widths.filter((w) => w < 3.5 || w > 7.5);
  assert.ok(wide.length <= widths.length / 20, `the souks keep an even width (${wide.length} of ${widths.length} places out of 3.5–7.5 m: ${wide.slice(0, 5)})`);
  // two souks joined on the land by a bend meet in a curve, not a corner
  for (const f of m.fillets) assert.ok(f.R >= 20, `the bend at (${Math.round(f.x)}, ${Math.round(f.y)}) is a curve (radius ${f.R} m)`);
  // where souks reach the green garden, a gate: a square on its alley with a way straight in
  assert.ok(m.entrances.length >= 2, `the green garden has gates where the souks reach it (${m.entrances.length})`);
  for (const e of m.entrances) {
    const x = Math.round(e.x + e.nx * 3), y = Math.round(e.y + e.ny * 3), r = m.route(x, y, 519, 711);
    assert.ok(r && r.metres < 700, `from the gate square at (${x}, ${y}) into the green garden (${r?.metres} m)`);
  }
  console.log(`  ✓ all ${ends} souk ends meet another street, none points into the green garden (its ${m.entrances.length} gates lead in), every bridge runs straight on from a souk, the gates stand well apart, the souks keep an even width (${widths.length} places measured) and the ${m.fillets.length} joined on the land meet in a curve`);
}

// Boats keep to the water and never bump into each other: sail them through a long
// stretch of time (a quarter of a second at a time) and check every position, hull and
// all (each a capsule its real length and beam: bow, stern and both sides in the water).
m.boatsAt(0);
let closest = Infinity, ashore = 0;
const cycle = Math.max(...m.voyages.map((v) => v.cycle));
const hull = (b) => { const l = Math.hypot(b.dx, b.dy) || 1, ux = b.dx / l, uy = b.dy / l, h = (b.L - b.W) / 2; return { a: [b.x - ux * h, b.y - uy * h], b: [b.x + ux * h, b.y + uy * h], r: b.W / 2, ux, uy }; };
const segDist = (p, q) => { // distance between two segments (sampled finely enough at this scale)
  let d = Infinity;
  for (let s = 0; s <= 8; s++) for (let u = 0; u <= 8; u++) {
    const x1 = p.a[0] + ((p.b[0] - p.a[0]) * s) / 8, y1 = p.a[1] + ((p.b[1] - p.a[1]) * s) / 8, x2 = q.a[0] + ((q.b[0] - q.a[0]) * u) / 8, y2 = q.a[1] + ((q.b[1] - q.a[1]) * u) / 8;
    d = Math.min(d, Math.hypot(x1 - x2, y1 - y2));
  }
  return d;
};
for (let t = 0; t < cycle * 2000; t += 250) {
  const boats = m.boatsAt(t), hulls = boats.map(hull);
  for (let i = 0; i < boats.length; i++) {
    const H = hulls[i], wet = (x, y) => m.water[Math.floor(y) * 1000 + Math.floor(x)];
    const ends = [H.a, H.b].flatMap(([x, y]) => [[x - H.ux * H.r, y - H.uy * H.r], [x + H.ux * H.r, y + H.uy * H.r], [x - H.uy * H.r, y + H.ux * H.r], [x + H.uy * H.r, y - H.ux * H.r]]);
    if (!ends.every(([x, y]) => wet(x, y))) ashore++;
    for (let j = i + 1; j < boats.length; j++) closest = Math.min(closest, segDist(H, hulls[j]) - H.r - hulls[j].r);
  }
}
assert.equal(ashore, 0, 'no boat ever leaves the water, from bow to stern');
assert.ok(closest >= 1, `no two hulls ever come within a metre of each other (closest ${closest.toFixed(1)} m)`);
assert.ok(m.voyages.filter((v) => v.kind === 'ferry').length >= 2 && m.decks.length > 100, 'ferries call at the piers; bridge decks are drawn over the boats');
console.log(`  ✓ ${m.voyages.length} boats (ferries ${BOAT.ferry.L} m, feluccas ${BOAT.felucca.L} m long) keep to the water and their hulls never come within ${closest.toFixed(1)} m of each other`);

// Every house has a front door of its own.
const { door } = await import('../public/js/pictures.js');
const d1 = m.address(777, 21).door, d2 = m.address(829, 600).door;
assert.ok(d1 && d2 && door(d1.seed) === door(d1.seed) && door(d1.seed) !== door(d2.seed), 'each house its own door, always the same');
console.log('  ✓ each house has a door of its own');

// The look follows the time of day.
const { lookAt } = await import('../public/js/daylight.js');
const at = (h, min = 0) => lookAt(new Date(2026, 0, 1, h, min));
assert.deepEqual(at(12), { from: 'day', to: 'day', t: 0 });
assert.deepEqual(at(2), { from: 'night', to: 'night', t: 0 });
assert.deepEqual(at(22), { from: 'evening', to: 'evening', t: 0 });
assert.equal(at(18).to, 'dusk');
assert.equal(at(0, 0).from, 'evening');
assert.ok(at(0, 0).t > 0.4 && at(0, 0).t < 0.6, 'half way to night at midnight');
console.log('  ✓ the look follows the time of day');
