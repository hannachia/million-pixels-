// Pictures of the places on the map, for the card that opens when a visitor clicks an
// icon: a small drawn scene for each kind of place (keyed like medina.js's icons), in
// the colours of the map's look at the time (day, dusk, evening or night).

const LOOKS = {
  day: { sky: '#cfe3f2', sky2: '#f1f6fa', ground: '#efe6d2', wall: '#fbf8f1', shade: '#e2d9c6', accent: '#2f62a8', accent2: '#6f9dd0', roof: '#c56b4a', green: '#86ab5f', dark: '#567f3d', water: '#2b8a90', water2: '#7cc0bd', sand: '#ecd6a8', trunk: '#8a6a45', ink: '#1d3557', light: '#ffd76a', sun: true },
  dusk: { sky: '#f0a26c', sky2: '#f8d9a6', ground: '#b27e4c', wall: '#f0d3a6', shade: '#cf9f6a', accent: '#8a3b2a', accent2: '#c0693f', roof: '#9a4a2c', green: '#7a8a3e', dark: '#4f5c27', water: '#2f6f72', water2: '#6aa3a0', sand: '#dfae70', trunk: '#5a3a22', ink: '#3a1f12', light: '#ffd27a', sun: true, low: true },
  evening: { sky: '#1f2a3d', sky2: '#463a52', ground: '#2c261b', wall: '#5a4c36', shade: '#43392a', accent: '#d6b04c', accent2: '#9c7e3a', roof: '#6b4a2e', green: '#46623a', dark: '#2e4428', water: '#284a5e', water2: '#4d7186', sand: '#62533a', trunk: '#3a2a1a', ink: '#f2e6c8', light: '#ffcf6a', moon: true },
  night: { sky: '#0a0c13', sky2: '#161b28', ground: '#141414', wall: '#2c2c2c', shade: '#202020', accent: '#cbbf9c', accent2: '#7d776a', roof: '#3a3530', green: '#27352b', dark: '#1b251e', water: '#1c2e3c', water2: '#33505f', sand: '#2f2b23', trunk: '#2a2219', ink: '#ece8dc', light: '#f6d98a', moon: true, stars: true },
};

const R = (x, y, w, h, f, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${more}/>`;
const C = (x, y, r, f, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${more}/>`;
const E = (x, y, rx, ry, f, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${more}/>`;
const P = (d, f, more = '') => `<path d="${d}" fill="${f}" ${more}/>`;
const S = (d, col, w = 2) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** An arched opening w wide, h tall, its top-left at (x, y). */
const arch = (x, y, w, h, f) => P(`M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z`, f);
const tree = (x, y, r, K) => R(x - 1.5, y, 3, r * 1.3, K.trunk) + C(x, y, r, K.green) + C(x - r * 0.35, y - r * 0.3, r * 0.55, K.dark, 'opacity="0.35"');
const olive = (x, y, r, K) => R(x - 1.5, y, 3, r, K.trunk) + E(x, y - 1, r * 1.25, r * 0.8, K.dark) + E(x + 2, y - 3, r * 0.8, r * 0.5, K.green, 'opacity="0.7"');
const palm = (x, y, h, K) => S(`M${x} ${y}Q${x + 4} ${y - h / 2} ${x} ${y - h}`, K.trunk, 3)
  + [[-16, -4], [-12, 6], [16, -4], [12, 6], [0, -12]].map(([dx, dy]) => S(`M${x} ${y - h}Q${x + dx / 2} ${y - h - 8} ${x + dx} ${y - h + dy}`, K.dark, 3)).join('');
// the green garden's outline (as its icon in medina.js), x and y in about -1 to 1
const GARDEN = [[-0.2, -0.8], [0.07, -0.88], [0.16, -0.76], [0.31, -0.83], [0.22, -0.66], [0.32, -0.43], [0.25, -0.24], [0.12, -0.02],
  [0.42, 0.16], [0.25, 0.46], [0, 0.9], [-0.43, 0.09], [-0.34, -0.15], [-0.26, -0.38], [-0.24, -0.61]];
/** The campus's long, low building on the water: three offices, office k picked out, each with a terrace of its own. */
const offices = (K, k) => ground(K, 96, K.green) + R(0, 116, 240, 34, K.water) + S('M0 132Q60 126 120 134T240 130', K.water2, 1.5)
  + R(12, 102, 216, 14, K.trunk) + R(12, 56, 216, 46, K.wall, 'rx="23"') + [84, 156].map((x) => R(x, 56, 3, 60, K.shade)).join('')
  + [0, 1, 2].map((j) => R(26 + j * 72, 70, 46, 24, j === k ? K.accent : K.accent2, j === k ? '' : 'opacity="0.6"')).join('');
const crenels = (x, y, w, n, f) => Array.from({ length: n }, (_, k) => R(x + (k * w) / n, y - 4, w / n / 2, 4, f)).join('');

function sky(K) {
  let out = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${K.sky}"/><stop offset="1" stop-color="${K.sky2}"/></linearGradient></defs>` + R(0, 0, 240, 150, 'url(#sky)');
  if (K.sun) out += C(K.low ? 200 : 205, K.low ? 92 : 28, K.low ? 16 : 11, K.light, 'opacity="0.9"');
  if (K.moon) out += C(205, 28, 10, K.light, 'opacity="0.85"') + C(210, 24, 9, K.sky);
  if (K.stars) out += [[30, 20], [70, 12], [120, 26], [160, 10], [95, 40], [180, 46], [20, 50]].map(([x, y]) => C(x, y, 0.9, K.ink, 'opacity="0.7"')).join('');
  return out;
}
const ground = (K, y = 112, f = K.ground) => R(0, y, 240, 150 - y, f);

// What each kind of place looks like. K is the look's colours.
const SCENES = {
  mosque: (K) => ground(K) + R(20, 72, 200, 40, K.wall) + crenels(20, 72, 130, 16, K.wall)
    + Array.from({ length: 7 }, (_, k) => arch(28 + k * 17, 84, 10, 28, K.shade)).join('')
    + P('M70 72A22 18 0 0 1 114 72Z', K.wall) + S('M70 72A22 18 0 0 1 114 72', K.shade, 1.5) + R(91, 48, 2, 7, K.accent)
    + R(150, 30, 38, 82, K.wall) + R(156, 16, 26, 16, K.wall) + R(161, 6, 16, 12, K.wall) + P('M161 6Q169 -4 177 6Z', K.accent)
    + arch(163, 40, 12, 18, K.accent2) + arch(163, 66, 12, 18, K.accent2) + arch(126, 92, 14, 20, K.accent),
  masjed: (K) => ground(K) + R(40, 66, 110, 46, K.wall) + P('M70 66A24 20 0 0 1 118 66Z', K.wall) + S('M70 66A24 20 0 0 1 118 66', K.shade, 1.5)
    + R(150, 30, 28, 82, K.wall) + R(155, 18, 18, 14, K.wall) + P('M155 18Q164 8 173 18Z', K.accent) + arch(158, 42, 12, 16, K.accent2)
    + arch(86, 82, 16, 30, K.accent) + R(52, 80, 10, 12, K.accent2) + R(126, 80, 10, 12, K.accent2) + palm(208, 112, 46, K),
  kasbah: (K) => ground(K, 112, K.sand) + R(30, 52, 180, 60, K.shade) + crenels(30, 52, 180, 18, K.shade)
    + R(22, 34, 34, 78, K.wall) + crenels(22, 34, 34, 4, K.wall) + R(184, 34, 34, 78, K.wall) + crenels(184, 34, 34, 4, K.wall)
    + arch(104, 70, 32, 42, K.roof) + R(118, 70, 4, 42, K.trunk, 'opacity="0.4"') + R(34, 50, 6, 10, K.ink, 'opacity="0.5"') + R(196, 50, 6, 10, K.ink, 'opacity="0.5"'),
  palace: (K) => ground(K) + R(36, 58, 168, 54, K.wall) + P('M96 58A24 22 0 0 1 144 58Z', K.wall) + S('M96 58A24 22 0 0 1 144 58', K.shade, 1.5)
    + [48, 78, 146, 176].map((x) => arch(x, 72, 16, 24, K.accent)).join('') + arch(108, 74, 24, 38, K.accent2)
    + R(30, 108, 180, 4, K.shade) + palm(18, 112, 54, K) + palm(222, 112, 50, K),
  market: (K) => ground(K) + R(10, 46, 220, 66, K.shade) + Array.from({ length: 5 }, (_, k) => arch(18 + k * 44, 56, 36, 56, K.wall)).join('')
    + Array.from({ length: 5 }, (_, k) => Array.from({ length: 4 }, (_, j) => R(14 + k * 44 + j * 11, 62, 6, 12, j % 2 ? K.wall : K.roof)).join('')).join('')
    + Array.from({ length: 5 }, (_, k) => [C(26 + k * 44, 104, 5, K.roof), C(38 + k * 44, 104, 5, K.light), C(32 + k * 44, 98, 5, K.green)].join('')).join(''),
  garden: (K) => ground(K, 100, K.green) + P('M0 100L120 92L240 100V150H0Z', K.green) + S('M120 92V150M20 122H220', K.sand, 6)
    + E(120, 120, 16, 6, K.water) + C(120, 112, 2, K.water2) + S('M120 112Q116 102 112 110M120 112Q124 102 128 110', K.water2, 1.5)
    + tree(40, 92, 14, K) + tree(200, 92, 14, K) + tree(70, 108, 10, K) + tree(170, 108, 10, K) + R(0, 96, 240, 5, K.wall),
  olives: (K) => ground(K, 96, K.sand) + [0, 1, 2].map((row) => Array.from({ length: 6 - row }, (_, k) => olive(28 + k * (36 + row * 6) + row * 10, 100 + row * 16, 9 + row * 2, K)).join('')).join(''),
  palms: (K) => ground(K, 104, K.sand) + P('M0 112Q60 96 120 110T240 104V150H0Z', K.sand) + P('M0 124Q80 110 160 126T240 120V150H0Z', K.shade, 'opacity="0.35"')
    + palm(40, 120, 56, K) + palm(80, 116, 66, K) + palm(150, 118, 60, K) + palm(196, 122, 48, K),
  tunisia: (K) => R(0, 0, 240, 150, K.water) + S('M10 30Q60 20 110 34T230 40', K.water2, 1.5) + S('M10 124Q70 114 130 128T230 122', K.water2, 1.5)
    + P(GARDEN.map(([x, y], k) => `${k ? 'L' : 'M'}${(120 + x * 100).toFixed(1)} ${(75 + y * 76).toFixed(1)}`).join('') + 'Z', K.sand)
    + P(GARDEN.slice(0, 9).concat([[-0.26, -0.38], [-0.24, -0.61]]).map(([x, y], k) => `${k ? 'L' : 'M'}${(120 + x * 100).toFixed(1)} ${(75 + y * 76).toFixed(1)}`).join('') + 'Z', K.green)
    + [[-0.08, -0.62], [0.05, -0.48], [-0.12, -0.3], [0.18, -0.35], [0.02, 0.05]].map(([x, y]) => C(120 + x * 100, 75 + y * 76, 3, K.dark)).join('')
    + S(`M${120 - 8} ${75 - 0.66 * 76}L${120 + 6} ${75 - 0.3 * 76}L${120 + 4} ${75 + 0.1 * 76}L${120 - 4} ${75 + 0.45 * 76}`, K.wall, 1.2),
  bridge: (K) => R(0, 90, 240, 60, K.water) + S('M0 128Q60 122 120 130T240 126', K.water2, 1.5) + R(0, 82, 14, 68, K.ground) + R(226, 82, 14, 68, K.ground)
    + P('M10 62H230V114' + [3, 2, 1, 0].map((k) => { const x0 = 18.8 + k * 52.8; return `H${(x0 + 44).toFixed(1)}A22 22 0 0 0 ${x0.toFixed(1)} 114`; }).join('') + 'H10Z', K.shade)
    + R(10, 58, 220, 5, K.wall),
  fountain: (K) => ground(K) + Array.from({ length: 12 }, (_, k) => R(k * 20 + ((k % 2) * 4), 118, 16, 3, K.shade)).join('')
    + E(120, 110, 52, 12, K.shade) + E(120, 106, 46, 9, K.water) + R(115, 76, 10, 30, K.wall) + E(120, 76, 16, 4, K.shade)
    + S('M120 74Q112 56 104 70M120 74Q128 56 136 70M120 74V54', K.water2, 2),
  cafe: (K) => ground(K) + R(0, 30, 240, 82, K.wall) + arch(150, 50, 36, 62, K.accent) + R(150, 78, 36, 2, K.accent2) + R(30, 52, 26, 26, K.accent2)
    + S('M30 65H56M43 52V78', K.wall, 2) + E(100, 106, 28, 5, K.shade) + R(98, 106, 4, 6, K.trunk) + R(70, 96, 6, 16, K.trunk) + R(124, 96, 6, 16, K.trunk)
    + R(92, 96, 5, 9, K.water2, 'opacity="0.9"') + R(104, 96, 5, 9, K.water2, 'opacity="0.9"') + C(95, 95, 2, K.green) + C(106, 95, 2, K.green)
    + P('M78 40Q100 24 122 40Z', K.accent) + R(99, 40, 2, 20, K.trunk),
  restaurant: (K) => ground(K) + R(0, 30, 240, 82, K.wall) + arch(20, 46, 30, 66, K.accent) + arch(190, 46, 30, 66, K.accent)
    + E(120, 100, 56, 8, K.shade) + R(118, 100, 4, 12, K.trunk) + E(104, 94, 14, 4, K.wall) + P('M94 94Q104 80 114 94Z', K.light)
    + E(138, 94, 12, 4, K.wall) + C(138, 91, 4, K.roof) + S('M120 30V44', K.ink, 1.2) + P('M112 44H128L124 58H116Z', K.light, 'opacity="0.9"'),
  shop: (K) => ground(K) + R(20, 34, 200, 78, K.wall) + arch(60, 46, 120, 66, K.shade)
    + [58, 74, 90].map((y) => R(70, y, 100, 2, K.trunk)).join('') + [62, 78, 94].map((y) => Array.from({ length: 9 }, (_, k) => R(72 + k * 11, y - 8, 7, 8, [K.roof, K.light, K.accent2, K.green][(k + y) % 4])).join('')).join('')
    + Array.from({ length: 8 }, (_, k) => R(40 + k * 20, 34, 10, 10, k % 2 ? K.wall : K.accent)).join(''),
  bakery: (K) => ground(K) + R(0, 40, 240, 72, K.wall) + P('M70 112V78A50 40 0 0 1 170 78V112Z', K.shade) + P('M96 112V92A24 18 0 0 1 144 92V112Z', K.ink, 'opacity="0.8"')
    + P('M104 112Q112 98 120 110Q126 96 136 112Z', K.light) + E(40, 104, 16, 6, K.sand) + E(36, 96, 14, 5, K.sand) + [180, 196, 212].map((x) => R(x, 80, 6, 30, K.sand, 'rx="3"')).join(''),
  spice: (K) => ground(K) + R(0, 40, 240, 72, K.wall) + [[50, K.roof], [100, K.light], [150, '#c98a2e'], [200, K.green]].map(([x, f]) => E(x, 104, 22, 6, K.shade) + P(`M${x - 18} 104Q${x} 62 ${x + 18} 104Z`, f)).join(''),
  cone: (K) => ground(K) + R(0, 40, 240, 72, K.wall) + E(120, 104, 60, 8, K.trunk) + Array.from({ length: 16 }, (_, k) => C(72 + (k % 8) * 13, 98 - Math.floor(k / 8) * 6, 4, k % 3 ? K.sand : K.trunk)).join('')
    + [40, 200].map((x) => P(`M${x - 10} 70L${x + 10} 70L${x} 100Z`, K.wall, `stroke="${K.shade}"`) + C(x, 68, 8, K.sand)).join(''),
  book: (K) => ground(K) + R(30, 20, 180, 92, K.trunk) + [40, 68, 96].map((y) => R(36, y + 22, 168, 3, K.shade)).join('')
    + [40, 68, 96].map((y) => Array.from({ length: 16 }, (_, k) => R(38 + k * 10.4, y + 4 + (k % 3) * 2, 8, 18 - (k % 3) * 2, [K.roof, K.accent, K.green, K.light, K.accent2][(k * 3 + y) % 5])).join('')).join(''),
  hammam: (K) => ground(K) + R(30, 70, 180, 42, K.wall) + [[70, 22], [120, 30], [170, 22]].map(([x, r]) => P(`M${x - r} 70A${r} ${r * 0.9} 0 0 1 ${x + r} 70Z`, K.wall) + C(x - 6, 70 - r * 0.5, 1.5, K.light) + C(x + 6, 70 - r * 0.55, 1.5, K.light) + C(x, 70 - r * 0.7, 1.5, K.light)).join('')
    + S('M100 30Q96 20 102 12M120 26Q116 16 122 6M140 30Q136 20 142 12', K.shade, 2) + arch(110, 84, 20, 28, K.accent),
  school: (K) => ground(K) + R(30, 48, 180, 64, K.wall) + arch(108, 70, 24, 42, K.accent) + [44, 74, 146, 176].map((x) => arch(x, 62, 18, 24, K.accent2)).join('')
    + R(30, 44, 180, 6, K.shade) + R(118, 8, 2, 40, K.ink) + R(120, 8, 22, 14, K.roof) + C(131, 15, 4, K.wall) + C(132, 15, 3, K.roof),
  tree: (K) => ground(K, 100, K.green) + R(0, 96, 240, 6, K.wall) + tree(60, 82, 16, K) + tree(190, 86, 13, K)
    + Array.from({ length: 22 }, (_, k) => C(14 + k * 10, 116 + (k % 3) * 8, 3, k % 2 ? K.wall : K.light)).join('') + S('M110 150Q120 120 130 100', K.sand, 6),
  play: (K) => ground(K, 108, K.sand) + S('M40 108L60 40L100 40L120 108M80 40V80', K.trunk, 4) + S('M74 40V86M86 40V86', K.ink, 1.5) + R(70, 86, 20, 4, K.roof)
    + S('M150 108L170 50H182V108', K.accent, 4) + S('M182 56L222 106', K.light, 6) + E(196, 128, 30, 6, K.shade, 'opacity="0.6"'),
  ball: (K) => R(0, 0, 240, 150, K.green) + P('M30 140L70 30H170L210 140Z', K.dark, 'opacity="0.25"') + S('M30 140L70 30H170L210 140ZM50 85H190', K.wall, 2)
    + E(120, 85, 18, 7, 'none', `stroke="${K.wall}" stroke-width="2"`) + S('M100 30V20H140V30', K.wall, 2.5) + C(150, 110, 7, K.wall) + C(150, 110, 2.5, K.ink),
  music: (K) => ground(K) + [0, 1, 2, 3].map((k) => P(`M${20 + k * 14} 112A${100 - k * 14} ${70 - k * 12} 0 0 1 ${220 - k * 14} 112`, 'none', `stroke="${k % 2 ? K.shade : K.wall}" stroke-width="12"`)).join('')
    + R(86, 96, 68, 16, K.roof) + P('M90 96L120 80L150 96Z', K.accent) + S('M196 30V52M196 30L210 34V48', K.accent, 2) + C(193, 52, 3, K.accent) + C(207, 48, 3, K.accent),
  ferry: (K) => R(0, 80, 240, 70, K.water) + S('M0 110Q40 104 80 110T160 108T240 110', K.water2, 1.5) + R(0, 86, 90, 8, K.trunk) + [10, 30, 50, 70].map((x) => R(x, 94, 4, 20, K.trunk)).join('')
    + P('M110 96H222L210 116H120Z', K.wall) + R(130, 80, 60, 16, K.wall) + R(136, 84, 8, 6, K.accent2) + R(150, 84, 8, 6, K.accent2) + R(164, 84, 8, 6, K.accent2) + R(176, 68, 6, 12, K.roof)
    + S('M40 40Q46 34 52 40Q58 34 64 40M80 26Q85 21 90 26Q95 21 100 26', K.ink, 1.5),
  heli: (K) => ground(K, 100, K.shade) + E(120, 122, 70, 20, K.wall, 'opacity="0.35"') + S('M58 122A62 18 0 0 0 182 122A62 18 0 0 0 58 122', K.wall, 2)
    + S('M104 112L100 132M136 112L140 132M102 122H138', K.wall, 3) + E(120, 70, 30, 16, K.accent) + R(96, 64, 22, 10, K.water2, 'rx="3"') + P('M146 66L196 58L196 66L148 76Z', K.accent)
    + R(192, 50, 4, 20, K.accent) + S('M54 46H186M120 46V54', K.ink, 2.5) + S('M104 86V96M136 86V96M96 96H146', K.ink, 2),
  uni: (K) => ground(K, 112) + R(30, 62, 180, 50, K.wall) + R(26, 56, 188, 8, K.shade) + P('M96 56A24 24 0 0 1 144 56Z', K.accent) + R(118, 22, 4, 12, K.accent)
    + [44, 64, 84, 148, 168, 188].map((x) => arch(x, 72, 10, 22, K.accent2)).join('') + arch(108, 70, 24, 42, K.shade) + R(104, 64, 32, 4, K.roof)
    + `<text x="120" y="108" font-size="7" font-family="serif" fill="${K.ink}" text-anchor="middle" opacity="0.7">جامعة</text>` + olive(18, 104, 9, K) + olive(222, 104, 9, K)
    + S('M60 128h8M76 126h4M150 130h10', K.ink, 1.5) + C(64, 122, 3, K.roof) + C(156, 124, 3, K.accent2),
  compass: (K) => offices(K, 1) + [0, 1, 2].map((j) => P(`M${84 + j * 24} 56L${108 + j * 24} 42V56Z`, K.shade)).join(''),
  flask: (K) => offices(K, 2) + tree(192, 48, 12, K),
  laptop: (K) => offices(K, 0) + E(50, 46, 13, 6, K.shade, 'transform="rotate(-25 50 46)"') + S('M50 50V56', K.ink, 2),
  sale: (K) => ground(K) + R(30, 40, 180, 72, K.wall) + R(26, 34, 188, 8, K.shade) + arch(70, 54, 100, 58, K.shade)
    + Array.from({ length: 9 }, (_, k) => R(72, 60 + k * 6, 96, 2, K.wall, 'opacity="0.55"')).join('')
    + R(92, 72, 56, 22, '#f2b51e', 'rx="3"') + `<text x="120" y="87" font-size="11" font-family="sans-serif" font-weight="700" fill="#3a2600" text-anchor="middle">FOR SALE</text>`,
  statue: (K) => ground(K) + E(120, 124, 70, 12, K.shade, 'opacity="0.6"') + R(98, 92, 44, 30, K.wall) + R(94, 88, 52, 6, K.shade) + R(94, 118, 52, 6, K.shade)
    + P('M112 88L114 60L108 46L114 34L126 34L132 46L127 60L128 88Z', K.accent) + C(120, 26, 8, K.accent) + S('M114 40L100 30', K.accent, 5)
    + R(108, 100, 24, 3, K.shade) + R(112, 106, 16, 2, K.shade) + palm(40, 112, 46, K) + palm(200, 112, 40, K),
  parking: (K) => R(0, 60, 240, 90, K.shade) + Array.from({ length: 7 }, (_, k) => R(16 + k * 32, 66, 2, 34, K.wall)).join('') + R(0, 104, 240, 4, K.wall, 'opacity="0.6"')
    + [[22, K.roof], [86, K.accent2], [150, K.light]].map(([x, f]) => R(x, 72, 24, 26, f, 'rx="5"') + R(x + 4, 76, 16, 7, K.ink, 'opacity="0.35"')).join('')
    + R(196, 14, 30, 30, K.accent, 'rx="4"') + `<text x="211" y="37" font-size="24" font-family="sans-serif" font-weight="700" fill="#fff" text-anchor="middle">P</text>` + R(209, 44, 4, 18, K.ink),
};

/**
 * A Tunisian front door, its own for each house (`seed`, the house's id): arched and
 * studded with nails in a pattern, painted Sidi Bou Said blue, yellow, green, oxblood
 * or white, in a stone frame, with knockers, sometimes a little door within it, a
 * bougainvillea or a lantern, and the house number on a tile. As SVG markup, in a
 * look's light; `thumb` crops it to the door alone.
 */
export function door(seed, look = 'day', num = null, thumb = false) {
  let r = (seed * 2654435761 + 12345) >>> 0;
  const rnd = () => { r = (r ^ (r << 13)) >>> 0; r = (r ^ (r >>> 17)) >>> 0; r = (r ^ (r << 5)) >>> 0; return r / 4294967296; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const wall = pick(['#f7f3ea', '#f3ead6', '#eef2f4', '#f6efe2']), stone = pick(['#d9c39a', '#e8dfcc', '#cdb48a']);
  const [paint, nails] = pick([['#2b5ea8', '#1a1a1a'], ['#2b5ea8', '#e8e2d2'], ['#3f86c8', '#1a1a1a'], ['#e0a92b', '#1a1a1a'], ['#2f7a52', '#1a1a1a'], ['#a8432d', '#1a1a1a'], ['#f4efe4', '#2b5ea8']]);
  const x0 = 88, x1 = 152, top = 52, bot = 132, w = x1 - x0, cx = (x0 + x1) / 2, ar = w / 2; // the leaf: an arch from top + ar down to bot
  const arch = (a, b, t, bt) => `M${a} ${bt}V${t + (b - a) / 2}A${(b - a) / 2} ${(b - a) / 2} 0 0 1 ${b} ${t + (b - a) / 2}V${bt}Z`;
  let out = R(0, 0, 240, 150, wall) + R(0, 132, 240, 18, '#e2d8c4');
  // the frame: plain stone, or stripes of black and white stone (ablaq) round the arch
  if (rnd() < 0.4) {
    out += P(arch(x0 - 10, x1 + 10, top - 10, bot), stone);
    for (let k = 0; k < 9; k++) {
      const a0 = Math.PI + (k * Math.PI) / 9, a1 = a0 + Math.PI / 9, ro = ar + 10, ri = ar;
      const pt = (rad, a) => `${(cx + Math.cos(a) * rad).toFixed(1)} ${(top + ar + Math.sin(a) * rad).toFixed(1)}`;
      out += P(`M${pt(ri, a0)}L${pt(ro, a0)}A${ro} ${ro} 0 0 1 ${pt(ro, a1)}L${pt(ri, a1)}A${ri} ${ri} 0 0 0 ${pt(ri, a0)}Z`, k % 2 ? '#1f1f1f' : '#f2ede2');
    }
  } else out += P(arch(x0 - 8, x1 + 8, top - 8, bot), stone);
  out += P(arch(x0, x1, top, bot), paint) + S(arch(x0, x1, top, bot), 'rgba(0,0,0,0.25)', 1);
  const nail = (x, y, rad = 1.3) => C(x.toFixed(1), y.toFixed(1), rad, nails);
  // nails round the edge of the leaf
  for (let y = bot - 4; y > top + ar; y -= 6) out += nail(x0 + 4, y) + nail(x1 - 4, y);
  for (let k = 0; k <= 10; k++) { const a = Math.PI + (k * Math.PI) / 10; out += nail(cx + Math.cos(a) * (ar - 4), top + ar + Math.sin(a) * (ar - 4)); }
  // the pattern of nails in the middle
  const motif = Math.floor(rnd() * 5);
  if (motif === 0) { // an arch within the arch
    for (let y = bot - 12; y > top + ar + 4; y -= 6) out += nail(x0 + 14, y) + nail(x1 - 14, y);
    for (let k = 0; k <= 8; k++) { const a = Math.PI + (k * Math.PI) / 8; out += nail(cx + Math.cos(a) * (ar - 14), top + ar + 4 + Math.sin(a) * (ar - 14)); }
  } else if (motif === 1) { // a crescent and a star
    for (let k = 0; k < 14; k++) { const a = -0.4 + (k * 2.6) / 13; out += nail(cx - 4 + Math.cos(a + Math.PI / 2) * 13, 84 + Math.sin(a + Math.PI / 2) * 13); }
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rad = k % 2 ? 3 : 7; out += nail(cx + 6 + Math.cos(a) * rad, 84 + Math.sin(a) * rad, 1.1); }
  } else if (motif === 2) { // a lattice of diamonds
    for (let y = top + ar - 4; y < bot - 8; y += 8) for (let x = x0 + 12 + ((y / 8) % 2) * 5; x < x1 - 10; x += 10) out += nail(x, y, 1.1);
  } else if (motif === 3) { // a rosette
    for (const rad of [6, 12, 18]) for (let k = 0; k < rad * 1.2; k++) { const a = (k * 2 * Math.PI) / Math.round(rad * 1.2); out += nail(cx + Math.cos(a) * rad, 90 + Math.sin(a) * rad, 1.1); }
  } else { // two columns with capitals
    for (const x of [x0 + 16, x1 - 16]) { for (let y = bot - 8; y > top + ar; y -= 5) out += nail(x, y, 1.1); out += nail(x - 3, top + ar - 2, 1.1) + nail(x + 3, top + ar - 2, 1.1); }
  }
  // a little door within the big one, knockers, a marble step
  if (rnd() < 0.5) out += R(x0 + 6, 96, 22, 34, 'none', `stroke="${nails}" stroke-width="1.2" stroke-dasharray="1.5 2.5"`);
  out += C(cx - 7, 104, 3.2, 'none', `stroke="${nails === '#1a1a1a' ? '#3a3a3a' : nails}" stroke-width="1.5"`);
  if (rnd() < 0.5) out += C(cx + 7, 104, 3.2, 'none', `stroke="${nails === '#1a1a1a' ? '#3a3a3a' : nails}" stroke-width="1.5"`);
  out += R(x0 - 12, 132, w + 24, 5, '#f4f1ea') + R(x0 - 12, 137, w + 24, 2, '#cfc6b4');
  // the house number on a tile, and sometimes a bougainvillea or a lantern
  if (num !== null) out += R(x1 + 14, 70, 18, 14, '#ffffff', 'stroke="#2b5ea8" stroke-width="1.5" rx="2"') + `<text x="${x1 + 23}" y="81" font-size="10" font-family="sans-serif" font-weight="700" fill="#2b5ea8" text-anchor="middle">${num}</text>`;
  if (rnd() < 0.45) out += S(`M${x0 - 30} 20Q${x0 - 10} 26 ${x0 + 4} 36`, '#5a7a3a', 2.5) + Array.from({ length: 14 }, (_, k) => C(x0 - 34 + k * 3.2 + rnd() * 3, 18 + rnd() * 16, 2.6, rnd() < 0.5 ? '#d9468c' : '#e86aa6')).join('');
  else if (rnd() < 0.5) out += R(x0 - 22, 60, 2, 10, '#2a2a2a') + P(`M${x0 - 28} 70H${x0 - 14}L${x0 - 17} 84H${x0 - 25}Z`, '#e8c25a', 'stroke="#2a2a2a" stroke-width="1"');
  // the look's light
  const shade = { dusk: 'rgba(150,70,20,0.22)', evening: 'rgba(20,16,40,0.48)', night: 'rgba(0,0,12,0.62)' }[look];
  if (shade) out += R(0, 0, 240, 150, shade);
  return `<svg viewBox="${thumb ? '62 26 116 116' : '0 0 240 150'}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The house's front door">${out}</svg>`;
}

const xml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ink = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 150 ? '#1b1b1b' : '#ffffff'; };

/**
 * A claimed shop's front: its name on the sign, an awning striped in its colour, its kind's
 * icon (an image URL: medina.js's iconCanvas) in the window, lit up after dark. As SVG
 * markup, in a look's colours.
 */
export function shopfront(name, img, color = '#1ea05f', look = 'day') {
  const K = LOOKS[look] || LOOKS.day, lit = look === 'evening' || look === 'night';
  const size = Math.max(7, Math.min(15, 280 / Math.max(6, [...name].length)));
  const glass = lit ? K.light : K.sky2;
  let out = sky(K) + ground(K, 128) + R(14, 24, 212, 104, K.wall) + R(10, 20, 220, 6, K.shade);
  if (lit) out += `<defs><filter id="sf-glow" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="6"/></filter></defs>`
    + R(30, 30, 180, 26, color, 'filter="url(#sf-glow)" opacity="0.85"');
  out += R(34, 32, 172, 24, color, 'rx="3"') + R(34, 32, 172, 24, 'none', `rx="3" stroke="${K.shade}" stroke-width="1.5"`)
    + `<text x="120" y="${44 + size * 0.36}" font-size="${size.toFixed(1)}" font-family="Georgia, serif" font-weight="700" fill="${ink(color)}" text-anchor="middle"${[...name].length > 22 ? ' textLength="160" lengthAdjust="spacingAndGlyphs"' : ''}>${xml(name)}</text>`;
  // the awning: stripes of its colour and white, scalloped
  out += Array.from({ length: 8 }, (_, k) => R(28 + k * 23, 60, 23, 14, k % 2 ? '#ffffff' : color)).join('')
    + Array.from({ length: 8 }, (_, k) => P(`M${28 + k * 23} 74A11.5 6 0 0 0 ${51 + k * 23} 74Z`, k % 2 ? '#ffffff' : color)).join('')
    + R(28, 60, 184, 2, 'rgba(0,0,0,0.15)');
  // its windows (its icon in one, goods in the other) and its door
  out += R(30, 86, 62, 38, glass, `stroke="${K.shade}" stroke-width="3"`) + `<image href="${img}" x="45" y="89" width="32" height="32"/>`
    + R(148, 86, 62, 38, glass, `stroke="${K.shade}" stroke-width="3"`)
    + [[160, K.roof], [174, K.accent2], [188, K.green], [198, K.light]].map(([x, f], k) => C(x, 116 - (k % 2) * 6, 5, f)).join('') + R(150, 120, 58, 3, K.trunk)
    + arch(104, 78, 32, 50, lit ? K.light : K.accent) + R(104, 126, 32, 2, K.shade) + C(130, 104, 1.6, K.ink)
    + R(10, 128, 220, 3, K.shade);
  if (lit) out += R(30, 86, 62, 38, K.light, 'opacity="0.25" filter="url(#sf-glow)"') + R(148, 86, 62, 38, K.light, 'opacity="0.25" filter="url(#sf-glow)"');
  return `<svg viewBox="0 0 240 150" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${xml(name)}'s shopfront">${out}</svg>`;
}

/** A picture of a kind of place (an icon key from medina.js), as SVG markup, in a look's colours. */
export function picture(key, look = 'day') {
  const K = LOOKS[look] || LOOKS.day, scene = SCENES[key];
  if (!scene) return '';
  const own = key === 'tunisia' || key === 'ball'; // scenes that fill their own frame
  return `<svg viewBox="0 0 240 150" xmlns="http://www.w3.org/2000/svg" role="img">${own ? '' : sky(K)}${scene(K)}</svg>`;
}
