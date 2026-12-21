// The map under the wall. Every pixel has an address in an imaginary Tunisian medina,
// Medina en-Nour (مدينة النور, "the city of light"):
//
//   houses (dar)      courtyard houses of a few hundred square metres, several to a block
//                     (blocks about 46 px across, between the lanes), sharing party walls;
//                     one with no street at its door is reached by a dead-end passage
//                     through its block. Each pixel is a room. Some houses are inns, baths,
//                     little gardens…, and each quarter has its mosque (masjed). Gardens
//                     fill their cell, so their edges follow the alleys
//   lanes             the winding gaps between houses: Nahj (street), Zenqet (alley), Sabbat (covered passage),
//                     Driba (passage), Trig (road)
//   quarters (houma)  bigger cells, about 220 px; the roads between them are the souks,
//                     each lined on both sides by shops about 5 m wide and 8 m deep
//                     (numbered along it), a lane behind them and an alley every eight
//                     or so, at right angles to it
//   landmarks         the Great Mosque, the Kasbah, a palace, the grand market, a garden,
//                     an olive grove and a palm grove: regular rectangles with a street all
//                     around, placed where no souk or the river runs; the grand bridge; and
//   the green garden  (Jnen el-Khadra) in the middle: a garden in a country's outline, its
//                     coast on the river; along the rest an alley is its edge, with paths in
//                     from it. A football pitch, a concert hall, cafés and ferry piers stand
//                     among its plantings.
//                     Round it the houses stand in rows following its outline, the alleys
//                     running straight out from it; the quarter that stood there gives way,
//                     and so does any souk that would run alongside it, so the souks round
//                     it meet its road end on (see TUNISIA)
//   zones             the regular places: landmarks, and the quarter mosques, schools,
//                     playgrounds and squares, each a small rectangle with a lane around it,
//                     framed by plots lined up with it in the same way; each small one laid
//                     out its own way (see addZone)
//   Oued en-Nour      a river from the west, round the green garden's coast as its sea and on
//                     to the east, between stone quays (Rsif el-Oued) lined with houses,
//                     crossed by a bridge (qantra) square across it wherever a souk meets it,
//                     the souks bending to meet its ends (see warpSouks)
//   squares (rahba)   a few cells left open, each with a fountain
//   car parks (mawqef) rows of shops on a souk given over to parking, near the gates and the
//                     busiest places: cars come in off the main roads, the medina is for walking;
//                     and the green garden's own (Mawqef el-Khadra), before its busiest gate
//   football ground   a full-size pitch (Malaab el-Koura) in a block of its own
//   fountains (sabil) where three souks meet, each in a little round square
//   helipad           by the east wall, away from the dense middle
//   university        Jamiet ez-Zitouna, north of the Great Mosque as the old ones grew: faculty
//                     ranges round a planted quad, a domed library facing its gate across it,
//                     and a lecture theatre either side: symmetric about its axis
//   rampart (sour)    around the edge, with a gate (bab) wherever a souk meets it (see placeGates)
//
// Houses never straddle a souk or the river: each belongs to one quarter on one bank (its
// parcel), and a pixel only looks among the houses of its own. The banks, and how far each
// pixel is from the water and from the garden, come from exact distance transforms of the
// water and the garden (see makeWater), so quays and rows of houses follow their curves.
//
// It is drawn to one scale, about a metre a pixel: lanes 2–3 m wide, souks 5 m, shops
// 5 × 8 m, courtyard houses a few hundred m², the river 22 m, gates 7 m, the Great Mosque
// 100 m long, the football pitch 105 × 68 m, car-park bays 2.5 × 5 m, ferries 14 m long.
//
// The cells are Voronoi cells of jittered grids, looked up at "bent" coordinates (the
// pixel moved by smooth noise), so lanes and souks curve like an old town's.
//
// It keeps the visitor's calendar (paint's `when`, from calendar.js): the seasons in the
// plantings, the weekly market's stalls, lanterns after dark and Ramadan's lights. Boats
// sail its water (voyages), every house has a door (pictures.js), and route() finds the
// way on foot between any two places.
//
// The map is built once as a material per pixel (house, lane, water, tree…); each look
// (STYLES: day, dusk, evening, night) is a palette over those materials, so the wall can
// fade from one to the next as the visitor's day goes by (see daylight.js).
//
// Every address is unique: a pixel belongs to one place (a house, a lane, a souk stall,
// a mooring…) and is numbered within it in reading order. Everything is computed from
// the coordinates with integer hashing and +, *, / and sqrt only (all exactly rounded),
// so every browser builds the same map and a pixel's address never changes.

import { door } from './pictures.js';
import { TIERS, reachOf, tierOf } from './tiers.js';

const N = 1000;
const BLOCK = 46;       // blocks of old houses between the lanes…
const HOME = 17;        // …each holding courtyard houses about this far apart, sharing walls
const DISTRICT = 220;   // quarter cells
const LANE_W = 2.6;     // a lane's width: a pixel is in one when it is within LANE_W / 2 of the border between the two nearest houses
const SOUK_W = 5;       // …and in a souk when the same holds for the quarter seeds
const RIVER_HALF = 11;  // half the river's width
const RAMPART = 2;      // the rampart's thickness at the wall's edge
const GATE_HALF = 3.5;  // half a gate's width (a bab's arch, about 7 m)
const GATE_GAP = 90;    // gates are at least this far apart along the wall
const BRIDGE_HALF = 5;  // half its width
const RING = 3;         // the street (or lane) around each zone (wider on some sides of the small ones)
const PLOT = 24;        // width of the plots lining a landmark's street (18 round small zones)…
const FADE = 30;        // …and beyond them the lanes bend back into curves over this distance
const APPROACH = 2;     // plots either side of the lane leading straight to some small zones
const SOUK_HALF = 3;    // about half a souk's width
const SOUK_PLOT = 8;    // the shops lining every souk are this deep (from the souk to the lane behind)…
const SHOP_W = 5;       // …and about this wide, as a souk's shops are…
const SOUK_ROW = 8;     // …in rows of about eight, with an alley between rows
const ROW = 3;          // the houses on the quays and round the garden stand in rows of about three
const QUAY = 4;         // the stone quay along each bank
const SLIVER = 6;       // a lane running along a quay closer than this, with only houses between, runs into it
const RIVER_PLOT = 24;  // the houses lining the quays
const SOUK_BAND = SOUK_HALF + SOUK_PLOT + 2;           // beyond the shops, the other houses
const RIVER_BAND = QUAY + RIVER_PLOT + 2;              // …beyond the houses on the quays (from the water)…
const SEA_ROWS = 2;      // …and on the far shore of the green garden's sea (within SEA_REACH of the garden), two rows of them
const SEA_REACH = 95;
const SEA_BAND = QUAY + SEA_ROWS * RIVER_PLOT + 2;
const GARDEN_PLOT = 20;  // the houses round the green garden, in rows following its outline…
const GARDEN_ROWS = 3;
const GARDEN_ROAD = RING; // the alley round the green garden, for people on foot…
const GARDEN_BAND = GARDEN_ROAD + GARDEN_ROWS * GARDEN_PLOT + 2; // …and beyond its road and those rows, the rest
const SPAN = 3.5;       // half a souk bridge's width
// Boats, length × beam in metres: a double-ended river ferry, and a felucca (as on the Nile).
export const BOAT = { ferry: { L: 14, W: 4 }, felucca: { L: 9, W: 2.5 } };
const SABIL_R = 9;      // where three souks meet, a little round square this wide with a fountain (sabil)
const QUAY_NAME = { t: 'Rsif el-Oued', a: 'رصيف الواد', e: 'The river quay' };
const ID = 8192;        // house (and other place) ids run below this: a place packs kind × ID² + a × ID + b
const OPEN = ID - 1;    // stands for "the zone's own lane" where a place id pairs with a neighbour
// Small zones by place: [width, height], and how many to place (the mosques: one per quarter).
const ZONE_SIZE = { masjed: [26, 26], medrsa: [36, 26], malaab: [24, 24], square: [28, 28], pitch: [107, 70], helipad: [40, 40], university: [120, 86] };
const ZONE_COUNT = { medrsa: 5, square: 5, malaab: 8 }; // wanted, in this order (fewer fit if there isn't room)

export const KIND = { HOUSE: 1, LANE: 2, SOUK: 3, RIVER: 4, BRIDGE: 5, SQUARE: 6, RAMPART: 7, GATE: 8, LANDMARK: 9, RING: 10, QUAY: 11, SABIL: 12 };

// Materials: what a pixel looks like, whatever the palette.
const M = {
  HOUSE: 0, LANE: 1, SOUK: 2, RIVER: 3, BANK: 4, BRIDGE: 5, PARAPET: 6, GRAND: 7, GRAND_EDGE: 8, PLAZA: 9,
  STONE: 10, WALL: 11, COURT: 12, ACCENT: 13, WATER: 14, TREE: 15, GRASS: 16, PATH: 17, ROW: 18, AWNING: 19,
  SAND: 20, SHRINE: 21, RAMPART: 22, GATE: 23, QUAY: 24, SEAM: 25,
};

function hs(a, b, c = 0) {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// Words for names: transliterated as in Tunisian street signs (with the article
// assimilated before "sun letters"), in Arabic, and in English after "of".
const W = (t, a, e) => ({ t, a, e });
const WORDS = [
  W('el-Yasmin', 'الياسمين', 'jasmine'), W('el-Fell', 'الفل', 'Arabian jasmine'), W('ez-Zitouna', 'الزيتونة', 'the olive tree'),
  W('en-Nakhla', 'النخلة', 'the palm'), W('er-Rommana', 'الرمانة', 'the pomegranate'), W('en-Narenj', 'النارنج', 'bitter oranges'),
  W('el-Ward', 'الورد', 'roses'), W('el-Qamar', 'القمر', 'the moon'), W('en-Nour', 'النور', 'light'),
  W('ech-Chems', 'الشمس', 'the sun'), W('en-Nejma', 'النجمة', 'the star'), W('el-Bahr', 'البحر', 'the sea'),
  W('er-Rih', 'الريح', 'the wind'), W('el-Matar', 'المطر', 'rain'), W('el-Hout', 'الحوت', 'the fish'),
  W('el-Fanous', 'الفانوس', 'the lantern'), W('el-Hrir', 'الحرير', 'silk'), W('ez-Zhar', 'الزهر', 'orange blossom'),
  W('el-Ambar', 'العنبر', 'amber'), W('el-Ghzala', 'الغزالة', 'the gazelle'), W('el-Hmama', 'الحمامة', 'the dove'),
  W('el-Asfour', 'العصفور', 'the sparrow'), W('el-Mraya', 'المراية', 'the mirror'), W('el-Kharrouba', 'الخروبة', 'the carob tree'),
  W('el-Louz', 'اللوز', 'almonds'), W('et-Tout', 'التوت', 'mulberries'), W('el-Karma', 'الكرمة', 'the vine'),
  W('el-Hlal', 'الهلال', 'the crescent'), W('es-Sahab', 'السحاب', 'clouds'), W('el-Fajr', 'الفجر', 'dawn'),
  W('el-Leil', 'الليل', 'night'), W('el-Mesk', 'المسك', 'musk'), W('el-Bkhour', 'البخور', 'incense'),
  W('el-Qahwa', 'القهوة', 'coffee'), W('ech-Chebbek', 'الشباك', 'the window'), W('el-Khoukha', 'الخوخة', 'the peach'),
  W('el-Barq', 'البرق', 'lightning'), W('el-Ain', 'العين', 'the spring'), W('el-Bir', 'البير', 'the well'),
  W('es-Sebbala', 'السبالة', 'the fountain'), W('el-Hanna', 'الحنة', 'henna'), W('el-Oud', 'العود', 'the oud'),
  W('el-Qandil', 'القنديل', 'the oil lamp'), W('en-Nesma', 'النسمة', 'the breeze'), W('el-Fakhar', 'الفخار', 'pottery'),
  W('el-Bortqal', 'البرتقال', 'oranges'), W('el-Assal', 'العسل', 'honey'), W('el-Fadha', 'الفضة', 'silver'),
  W('ed-Dhab', 'الذهب', 'gold'), W('el-Morjane', 'المرجان', 'coral'), W('el-Loulou', 'اللؤلؤ', 'pearls'),
];
const word = (t) => WORDS.find((w) => w.t === t);
// People's names, for the houses and shops named after whoever keeps them: men's (for a
// family, Ben …, or a man and his father) and women's (Lalla …, as many a bath or garden).
const MEN = [['Ali', 'علي'], ['Salah', 'صالح'], ['Mohamed', 'محمد'], ['Ahmed', 'أحمد'], ['Mahmoud', 'محمود'], ['Habib', 'حبيب'],
  ['Hassen', 'حسن'], ['Hussein', 'حسين'], ['Youssef', 'يوسف'], ['Brahim', 'إبراهيم'], ['Mokhtar', 'مختار'], ['Mabrouk', 'مبروك'],
  ['Moncef', 'منصف'], ['Mongi', 'منجي'], ['Slim', 'سليم'], ['Karim', 'كريم'], ['Nabil', 'نبيل'], ['Sami', 'سامي'], ['Tarek', 'طارق'],
  ['Fethi', 'فتحي'], ['Hamza', 'حمزة'], ['Bechir', 'بشير'], ['Chedly', 'الشاذلي'], ['Abdallah', 'عبد الله'], ['Abdelaziz', 'عبد العزيز'],
  ['Othman', 'عثمان'], ['Omar', 'عمر'], ['Khaled', 'خالد'], ['Lotfi', 'لطفي'], ['Mourad', 'مراد'], ['Nejib', 'نجيب'], ['Ridha', 'رضا'],
  ['Sadok', 'الصادق'], ['Zied', 'زياد'], ['Walid', 'وليد'], ['Jamel', 'جمال'], ['Kamel', 'كمال'], ['Adel', 'عادل'], ['Hichem', 'هشام'],
  ['Ilyes', 'إلياس'], ['Anis', 'أنيس'], ['Aziz', 'عزيز'], ['Bilel', 'بلال'], ['Chokri', 'شكري'], ['Faouzi', 'فوزي'], ['Ghazi', 'غازي'],
  ['Hamadi', 'حمادي'], ['Hatem', 'حاتم'], ['Jalel', 'جلال'], ['Makram', 'مكرم'], ['Nizar', 'نزار'], ['Rachid', 'رشيد'], ['Riadh', 'رياض'],
  ['Saber', 'صابر'], ['Sofiene', 'سفيان'], ['Wassim', 'وسيم'], ['Yassine', 'ياسين'], ['Zouhair', 'زهير'], ['Mehdi', 'مهدي'], ['Taoufik', 'توفيق']];
const WOMEN = [['Aicha', 'عائشة'], ['Fatma', 'فاطمة'], ['Khadija', 'خديجة'], ['Meriem', 'مريم'], ['Zeineb', 'زينب'], ['Amina', 'آمنة'],
  ['Salma', 'سلمى'], ['Leila', 'ليلى'], ['Nadia', 'نادية'], ['Hela', 'هالة'], ['Rim', 'ريم'], ['Asma', 'أسماء'], ['Olfa', 'ألفة'],
  ['Saida', 'سعيدة'], ['Habiba', 'حبيبة'], ['Zohra', 'زهرة'], ['Hedia', 'هادية'], ['Monia', 'منية'], ['Najet', 'نجاة'], ['Latifa', 'لطيفة'],
  ['Manoubia', 'منوبية'], ['Jamila', 'جميلة']];
/**
 * The k-th name a house or shop of one kind can take (no two alike): the words first, then
 * a lady's, a family's, and a man's and his father's, each list taken in a scrambled order
 * (by a step coprime with its length) starting from `off`. As { t, a, e }.
 */
function houseName(k, off) {
  const step = (n) => [7, 11, 13, 17, 19, 23, 29, 31].find((p) => n % p !== 0);
  const at = (n, j) => (j * step(n) + off) % n;
  if (k < WORDS.length) return WORDS[at(WORDS.length, k)];
  k -= WORDS.length;
  if (k < WOMEN.length) { const [t, a] = WOMEN[at(WOMEN.length, k)]; return { t: `Lalla ${t}`, a: `للا ${a}`, e: `Lady ${t}` }; }
  k -= WOMEN.length;
  if (k < MEN.length) { const [t, a] = MEN[at(MEN.length, k)]; return { t: `Ben ${t}`, a: `بن ${a}`, e: `the Ben ${t} family` }; }
  k -= MEN.length;
  const n = MEN.length * (MEN.length - 1), j = at(n, k % n), [t1, a1] = MEN[Math.floor(j / (MEN.length - 1))];
  const [t2, a2] = MEN.filter((m) => m[0] !== t1)[j % (MEN.length - 1)];
  return { t: `${t1} Ben ${t2}`, a: `${a1} بن ${a2}`, e: `${t1} son of ${t2}` };
}

const LANE_TYPES = [W('Nahj', 'نهج', 'Street'), W('Zenqet', 'زنقة', 'Alley'), W('Sabbat', 'ساباط', 'Covered passage'),
  W('Driba', 'دريبة', 'Passage'), W('Trig', 'طريق', 'Road')];
const LANE_NAMES = LANE_TYPES.length * WORDS.length;

// Souks are named after the trades that line them.
const TRADES = [
  W('el-Attarine', 'العطارين', 'the perfumers'), W('ech-Chaouachia', 'الشواشية', 'the chechia makers'),
  W('el-Blaghjia', 'البلاغجية', 'the slipper makers'), W('en-Nhas', 'النحاس', 'copper'), W('ez-Zrabi', 'الزرابي', 'carpets'),
  W('el-Kotbiya', 'الكتبية', 'the booksellers'), W('el-Kmach', 'القماش', 'cloth'), W('ed-Dhab', 'الذهب', 'gold'),
  W('el-Fakka', 'الفكة', 'dried fruit'), W('es-Sakkajine', 'السكاجين', 'the saddlers'), W('el-Hout', 'الحوت', 'fish'),
  W('el-Khodra', 'الخضرة', 'vegetables'), W('el-Fakhar', 'الفخار', 'pottery'), W('el-Bkhour', 'البخور', 'incense'),
  W('el-Ghzal', 'الغزل', 'yarn'), W('el-Hdid', 'الحديد', 'the ironworkers'), W('el-Hrir', 'الحرير', 'silk'),
  W('el-Mesk', 'المسك', 'musk'), W('el-Leffa', 'اللفة', 'spices'), W('el-Blat', 'البلاط', 'tiles'),
  W('el-Qahwa', 'القهوة', 'coffee'), W('el-Fadha', 'الفضة', 'silver'), W('el-Jlid', 'الجلد', 'leather'), W('ez-Zit', 'الزيت', 'oil'),
];
const SOUK_QUALIFIERS = [W('', '', ''), W(' el-Kbir', ' الكبير', 'great'), W(' es-Sghir', ' الصغير', 'little'),
  W(' el-Jdid', ' الجديد', 'new'), W(' el-Qdim', ' القديم', 'old')];

// What a house can be: its name (in the construct form used before a word), the
// English, what one pixel of it is called, its icon on the map (none for dwellings),
// and its material when it isn't an ordinary house.
const P = (t, a, e, unit, icon = null, mat = M.HOUSE) => ({ t, a, e, unit, icon, mat });
const PLACES = {
  dar: P('Dar', 'دار', 'house', 'room'),
  fondouk: P('Fondouk', 'فندق', 'inn', 'room'),
  borj: P('Borj', 'برج', 'tower', 'stone'),
  ouekala: P('Ouekalet', 'وكالة', 'merchants’ lodge', 'room'),
  hammam: P('Hammam', 'حمام', 'bathhouse', 'tile', 'hammam'),
  masjed: P('Masjed', 'مسجد', 'mosque', 'tile', 'masjed', M.SHRINE),
  medrsa: P('Medrset', 'مدرسة', 'school', 'desk', 'school', M.SHRINE),
  qahwa: P('Qahwet', 'قهوة', 'café', 'table', 'cafe'),
  mataam: P('Mataam', 'مطعم', 'restaurant', 'table', 'restaurant'),
  hanout: P('Hanout', 'حانوت', 'shop', 'shelf', 'shop'),
  koucha: P('Kouchet', 'كوشة', 'bakery', 'shelf', 'bakery'),
  attar: P('Attar', 'عطار', 'spice shop', 'jar', 'spice'),
  hammas: P('Hammas', 'حماص', 'nut roaster', 'jar', 'cone'),
  maktba: P('Maktbet', 'مكتبة', 'bookshop', 'shelf', 'book'),
  jnina: P('Jninet', 'جنينة', 'little garden', 'flower bed', 'tree', M.GRASS),
  malaab: P('Malaab', 'ملعب', 'playground', 'pebble', 'play', M.SAND),
  parking: P('Mawqef', 'موقف', 'car park', 'bay', 'parking', M.PLAZA),
  pitch: P('Malaab el-Koura', 'ملعب الكورة', 'football ground', 'blade of grass', 'ball', M.GRASS),
  helipad: P('Mahbat el-Hilikoptir', 'مهبط الهليكوبتر', 'helipad', 'square metre', 'heli', M.PLAZA),
  university: P('Jamiet ez-Zitouna', 'جامعة الزيتونة', 'university', 'book', 'uni', M.SHRINE),
};

// [place, out of 100] for the shops on a souk, the houses on the quays, and the rest.
// (Squares, schools, playgrounds and mosques are zones, placed separately.)
const ON_SOUK = [['hanout', 30], ['qahwa', 18], ['mataam', 14], ['koucha', 9], ['attar', 10], ['hammas', 8], ['maktba', 7], ['dar', 4]];
const ELSEWHERE = [['jnina', 5], ['qahwa', 3], ['mataam', 1], ['hanout', 2], ['koucha', 1], ['hammam', 2],
  ['fondouk', 6], ['borj', 4], ['ouekala', 5], ['dar', 71]];
// The shops, cafés and restaurants. Those whose plots are (nearly) rectangles square to the map
// are for sale (see saleShops), each claimed whole but for its walls.
export const SHOP_USES = new Set(['hanout', 'qahwa', 'mataam', 'koucha', 'attar', 'hammas', 'maktba']);
const SALE_FILL = 0.9; // (how much of the rectangle round it a shop's plot must fill to be for sale)
// What a shop for sale can be, once claimed: [what it is, its icon]
export const SHOP_CATEGORIES = {
  cafe: ['café', 'cafe'], restaurant: ['restaurant', 'restaurant'], shop: ['shop', 'shop'], bakery: ['bakery', 'bakery'],
  spices: ['spices and sweets', 'spice'], books: ['books', 'book'], design: ['design and architecture', 'compass'],
  tech: ['IT and technology', 'laptop'], research: ['research and education', 'flask'], other: ['business', 'shop'],
};
const RIVERSIDE = [['qahwa', 20], ['mataam', 12], ['jnina', 8], ['hanout', 6], ['fondouk', 6], ['dar', 48]];
const pickPlace = (table, h) => {
  let r = h % 100;
  for (const [k, w] of table) { if (r < w) return k; r -= w; }
  return 'dar';
};

// Landmarks: a rectangle (centre and size, in wall pixels), a look, a name, and the
// street around it. Positions were found by searching outwards from where each was
// wanted for the nearest spot where fits() holds, in this order: mosque, market,
// garden, kasbah, palace, olive grove, palm grove. The green garden (see TUNISIA) and
// the grand bridge have no rectangle: x and y are where the garden's name goes, and the
// bridge is drawn across the river at GRAND_X.
const L = (x, y, w, h, look, t, a, e, unit, ring) => ({ x, y, w, h, look, t, a, e, unit, ring });
const LANDMARKS = [
  L(508, 313, 100, 84, 'mosque', 'el-Jamaa el-Kbir', 'الجامع الكبير', 'The Great Mosque', 'tile', W('Nahj el-Jamaa', 'نهج الجامع', 'Mosque street')),
  L(83, 88, 100, 100, 'kasbah', 'el-Qasba', 'القصبة', 'The Kasbah, the old citadel', 'stone', W('Nahj el-Qasba', 'نهج القصبة', 'Kasbah street')),
  L(757, 791, 100, 88, 'palace', 'Qsar en-Nour', 'قصر النور', 'Palace of light', 'room', W('Nahj el-Qsar', 'نهج القصر', 'Palace street')),
  L(330, 770, 92, 68, 'market', 'es-Souk el-Kbir', 'السوق الكبير', 'The grand covered market', 'stall', W('Nahj es-Souk', 'نهج السوق', 'Market street')),
  L(760, 170, 96, 96, 'garden', 'Jnen en-Nour', 'جنان النور', 'Garden of light', 'flower bed', W('Nahj el-Jnen', 'نهج الجنان', 'Garden street')),
  L(780, 341, 96, 112, 'olives', 'Ghabet ez-Zitoun', 'غابة الزيتون', 'The olive grove', 'olive tree', W('Trig ez-Zitoun', 'طريق الزيتون', 'Olive road')),
  L(91, 735, 112, 96, 'palms', 'Ghabet en-Nakhil', 'غابة النخيل', 'The palm grove', 'palm', W('Trig en-Nakhil', 'طريق النخيل', 'Palm road')),
  L(519, 711, 0, 0, 'tunisia', 'Jnen el-Khadra', 'جنان الخضراء', 'The green garden', 'stone', W('Zenqet el-Khadra', 'زنقة الخضراء', 'The green alley')),
  L(0, 0, 0, 0, 'bridge', 'Qantret en-Nour', 'قنطرة النور', 'The bridge of light', 'stone', null),
];
const BRIDGE_LM = LANDMARKS.length - 1, TN_LM = LANDMARKS.findIndex((l) => l.look === 'tunisia');

// The green garden (Jnen el-Khadra): a garden in the outline of a country its visitors
// will know at a glance, never named, set into the middle of the medina with the river
// for its sea. Statues of people born in its main towns stand where the towns would be; a
// wide promenade runs down its coast to the concert hall in its south, and narrower paths
// inland, past a big plaza, with the cafés beside them, and three firms'
// offices round a shared lounge in one building on the shore of its north cape. It is planted region by region as the country looks: cork
// oaks and wheat in the north, oranges on the cape, olives along the east coast, the
// steppe, palm groves, a water garden in the Arab way where the salt lakes lie across its
// middle, the dunes of the sand sea south of it, stone terraces and the coastal plain east
// of the hills, all in the map's own materials, with its one river as a stream and
// reed-fringed ponds where its lakes are; the regions' borders wander and mingle, as
// landscapes do (see drawGarden).
// Longitude and latitude are drawn at TN_K px a degree (TN_COS shrinks longitude, as at
// 34° N), with [TN_LON, TN_LAT] at wall pixel [TN_X, TN_Y].
const TN_K = 52, TN_COS = 0.83, TN_LON = 7.52, TN_LAT = 37.35, TN_X = 425, TN_Y = 412; // (about 175 × 370 m: the map is about a metre a pixel)
const tnAt = ([lon, lat]) => [TN_X + (lon - TN_LON) * TN_COS * TN_K, TN_Y + (TN_LAT - lat) * TN_K];
const SEA_W = 28; // the sea along its coast
const TUNISIA = {
  // [lon, lat], clockwise from the land border on the north coast; the land border
  // starts again at LAND_FROM
  outline: [
    [8.62, 36.94], [8.75, 36.96], [8.95, 37.03], [9.1, 37.13], [9.22, 37.23], [9.5, 37.25], [9.75, 37.34], [9.85, 37.33],
    [9.87, 37.27], [10.02, 37.25], [10.2, 37.2], [10.25, 37.12], [10.18, 36.98], [10.3, 36.88], [10.3, 36.8], [10.35, 36.72],
    [10.5, 36.7], [10.58, 36.83], [10.8, 37], [11.04, 37.08], [11.12, 36.88], [11, 36.7], [10.86, 36.55], [10.74, 36.45],
    [10.6, 36.4], [10.48, 36.2], [10.5, 36.02], [10.64, 35.83], [10.83, 35.76], [10.95, 35.62], [11.06, 35.5], [11.15, 35.24],
    [11, 35], [10.8, 34.8], [10.76, 34.73], [10.55, 34.55], [10.3, 34.4], [10.08, 34.28], [10.02, 34.05], [10.1, 33.88],
    [10.25, 33.75], [10.45, 33.65], [10.62, 33.58], [10.8, 33.5], [10.98, 33.42], [11.11, 33.5], [11.2, 33.4], [11.3, 33.25],
    [11.56, 33.17],
    [11.53, 32.95], [11.5, 32.55], [11.3, 32.3], [10.95, 32.1], [10.72, 32], [10.55, 31.7], [10.3, 31.45], [10.2, 31],
    [10, 30.65], [9.8, 30.4], [9.55, 30.23],
    [9.25, 30.75], [9.05, 31.1], [8.7, 31.6], [8.35, 32.1], [8, 32.6], [7.6, 33.15], [7.52, 33.45], [7.65, 33.8],
    [7.8, 34.1], [7.95, 34.4], [8.25, 34.65], [8.3, 35], [8.3, 35.3], [8.4, 35.65], [8.3, 36], [8.38, 36.4], [8.45, 36.7],
  ],
  LAND_FROM: 48,
  islands: [
    [[10.76, 33.89], [10.88, 33.9], [10.98, 33.88], [11.06, 33.8], [11.04, 33.68], [10.92, 33.64], [10.8, 33.67], [10.73, 33.76]],
    [[11.05, 34.65], [11.13, 34.7], [11.25, 34.76], [11.35, 34.82], [11.32, 34.86], [11.2, 34.8], [11.08, 34.73]],
  ],
  // the hills of the south, terraced, between the sand sea and the coastal plain (drawn a
  // little east of where they are, to leave the concert hall room)
  terraces: [[9.98, 33.62], [10.25, 33.3], [10.7, 32.95], [10.78, 32.55], [10.7, 32.15]],
  // palm groves round the oases, most of them a town's fountain
  oases: [[8.78, 34.42], [8, 34], [7.86, 33.88], [10.1, 33.88]],
  // where the salt lakes lie across its middle, a water garden in the Arab way: round the
  // fountain `at`, `half` m either way (see waterGardenMaterial), the palm groves kept apart
  waterGarden: { at: 9, half: [27, 13] },
  // its one river that always runs (the Medjerda), as a stream from the land border through
  // the reservoir's pond to the sea, north of the path along its valley and south of the cape
  stream: [[8.3, 36.45], [8.78, 36.5], [8.97, 36.61], [9.2, 36.6], [9.37, 36.58], [9.61, 36.65], [9.85, 36.86], [10.05, 36.895], [10.32, 36.93]],
  // ponds for its lakes, with reeds round them, near where they are (clear of the paths):
  // Sebkhet Sijoumi by Tunis, the Sidi Salem reservoir and Sebkhet Kelbia, each named like a
  // fountain (pondName), not after its lake. [lon, lat, half-width, half-height in m]
  lakes: [[10.05, 36.7, 4, 2.5], [9.37, 36.58, 8, 3.5], [10.25, 36, 6, 5]],
  // the north cape, a campus: lawns and trees, `half` m either way of `at`; on its shore one
  // low, round building (`offices`: an ellipse `half` m either way of `at`, cut off by the
  // water), offices for three firms side by side, west to east (`firms`, split `splits` m
  // east of its middle), each out to the water and opening into the next, round a lounge
  // they share in the middle of its landward side, its way in (`lounge`: [dx, dy, rx, ry] m)
  campus: { at: [9.62, 37.07], half: [26, 15] },
  offices: { at: [9.582, 37.273], half: [27, 19], firms: ['it', 'studio', 'institute'], splits: [-6, 8], lounge: [0, 15, 7, 4] },
  // where its main towns are, a statue of someone born there (the town never named):
  // [lon, lat, who, in Arabic, what they were]. Tunis, Béja, Le Kef, Kasserine, Kairouan,
  // Monastir, Sfax, Gafsa, Tozeur, Kebili and Gabès; a fountain at Kebili, with no one named,
  // in the middle of the water garden. (Bizerte's cape has the campus's offices.)
  towns: [
    [10.18, 36.8, 'Ibn Khaldun', 'ابن خلدون', 'historian (1332–1406)'],
    [9.18, 36.73, 'Zouheïra Salem', 'زهيرة سالم', 'singer'], [8.71, 36.17, 'Saliha', 'صليحة', 'singer (1914–1958)'],
    [8.84, 35.17, 'Ali Ben Ghedhahem', 'علي بن غذاهم', 'leader of the revolt of 1864 (1814–1867)'], [10.1, 35.68, 'Sahnun', 'سحنون', 'jurist (776–854)'],
    [10.76, 35.74, 'Habib Bourguiba', 'الحبيب بورقيبة', 'first president of the republic (1903–2000)'], [10.76, 34.74, 'Hédi Chaker', 'الهادي شاكر', 'nationalist (1908–1953)'],
    [8.78, 34.42, 'Ahmed Tlili', 'أحمد التليلي', 'trade unionist (1916–1967)'], [8, 34, 'Aboul-Qacem Echebbi', 'أبو القاسم الشابي', 'poet (1909–1934)'],
    [8.968, 33.706], [10.1, 33.88, 'Mohamed Ali El Hammi', 'محمد علي الحامي', 'trade unionist (1890–1928)'],
  ],
  // the promenade, wider than the paths: down the coast from the north cape to the concert
  // hall (by fountain, with a bend or two to keep it on land)
  promenade: [0, [10.35, 36.2], 5, 6, [10.4, 34.62], [10, 34.35], [9.9, 34.1], 10, [9.69, 33.3]],
  // the paths: inland by the hills, across the steppe, along the water garden's two axes
  // (west to east, and from the north on to the concert hall), from the concert hall's stage
  // door to the south gate, and into its side from the west (from fountain to fountain, or
  // between the places named)
  paths: [
    [0, 1, 2, 3, 7, 8],
    [5, 4, 3],
    [8, [8.296, 33.706], 9, [9.64, 33.706], 10],
    [7, [8.968, 33.994], 9, [8.968, 33.417], [9.55, 33.3], 'the concert hall'],
    ['the concert hall', [9.69, 32.5], [9.57, 30.3], 'the south gate'],
    ['the green alley', [7.86, 32.77], [9.25, 32.77], 'the concert hall'],
  ],
  // fountains with a path out to the alley along its land border
  gates: [3, 8],
  // what there is to do: [kind (see TN_AMENITY), lon, lat, which way it faces], beside the
  // paths: the concert hall at the promenade's end, a café on the promenade south of the
  // north cape, another on it among the olives, and a third by the concert hall's path to
  // the south gate; two ferry lines, along the north coast and out
  // to the islands; a big plaza on the way to the south gate, in the open south; and on the
  // campus on the north cape, offices for an architects' studio, a research institute and an
  // IT firm, and the lounge they share (where they are is the campus's: see offices)
  amenities: [
    ['hall', 9.69, 32.77],
    ['cafe', 10.13, 36.26], ['cafe', 10.47, 35.49], ['cafe', 9.9, 31.57],
    ['ferry', 10.3, 36.81], ['ferry', 10.66, 35.84], ['ferry', 10.78, 34.74], ['ferry', 10.88, 33.9],
    ['plaza', 9.71, 32.081],
    ['studio'], ['institute'], ['it'], ['lounge'],
  ],
};
// The green garden's amenities: name (with a word of its own, or not), what it is, what one pixel of it is, its icon.
const TN_AMENITY = {
  hall: { t: 'Masrah el-Khadra', a: 'مسرح الخضراء', e: 'open-air concert hall', unit: 'seat', icon: 'music' },
  cafe: { t: 'Qahwet', a: 'قهوة', e: 'café', unit: 'table', icon: 'cafe', named: true },
  ferry: { t: 'Mersa', a: 'مرسى', e: 'ferry stop', unit: 'plank', icon: 'ferry', named: true },
  plaza: { t: 'Sahet en-Najma', a: 'ساحة النجمة', e: 'plaza', unit: 'paving stone', icon: 'fountain' },
  // (firms on the campus, known by their own names; the Arabic says what they are)
  studio: { t: "Agence d'architecture Rõübà Hànnáchî", a: 'مكتب هندسة معمارية', e: 'architecture firm', unit: 'drawing board', icon: 'compass', own: true },
  institute: { t: 'Alan Zhao Institute', a: 'معهد بحوث', e: 'research institute', unit: 'bench', icon: 'flask', own: true },
  lounge: { t: 'Le Salon', a: 'الصالون', e: 'common lounge', unit: 'seat', icon: 'cafe' },
  it: { t: 'Aziz IT', a: 'خدمات إعلامية', e: 'IT service provider', unit: 'rack', icon: 'laptop', own: true },
};
const amenityName = (k) => {
  const [kind] = TUNISIA.amenities[k], A = TN_AMENITY[kind], w = WORDS[(k * 13 + 9) % WORDS.length];
  return A.named ? { t: `${A.t} ${w.t}`, a: `${A.a} ${w.a}` } : { t: A.t, a: A.a };
};
// What grows (or lies) in each part of it: [what it is, what one pixel of it is]
const TN_LANDS = [null,
  ['the sea', 'wave'], ['the garden wall', 'stone'], ['the cork oak wood', 'cork oak'], ['the wheat fields', 'ear of wheat'],
  ['the orange grove', 'orange tree'], ['the olive grove', 'olive tree'], ['the alfa steppe', 'tuft of alfa'], ['the stone terraces', 'stone'],
  ['the palm groves', 'palm'], ['the sand garden', 'grain of sand'], ['the dunes', 'dune'], ['the island of palms', 'palm'],
  ['the little island', 'palm'], ['the stream', 'ripple'], ['the coastal plain', 'olive tree'], ['the water garden', 'tile'],
  ['the campus', 'blade of grass'],
];
// …by name
const TN_L = { sea: 1, wall: 2, oaks: 3, wheat: 4, oranges: 5, olives: 6, steppe: 7, terraces: 8, palms: 9, sand: 10, dunes: 11, island: 12, islet: 13, stream: 14, plain: 15, riad: 16, campus: 17 };
const TN_POND = TN_LANDS.length, TN_PATH = 1000, TN_FOUNTAIN = 2000, TN_AMENITY_AT = 3000; // sub-places from these on are ponds, paths, fountains and amenities
const fountainName = (c) => `Ain ${WORDS[(c * 7 + 3) % WORDS.length].t}`;
/** The statue at town c (null where there is a fountain): { t, a, e }. */
const statue = (c) => { const [, , who, ar, what] = TUNISIA.towns[c]; return who ? { t: `Timthal ${who}`, a: `تمثال ${ar}`, e: `statue of ${who}, ${what}`, who } : null; };
const townName = (c) => statue(c)?.t || fountainName(c);
const TN_PARK = { t: 'Mawqef el-Khadra', a: 'موقف الخضراء', e: 'car park of the green garden' }; // (the car park before its busiest gate)
const pondName = (k) => `Birket ${WORDS[(k * 11 + 5) % WORDS.length].t}`;

// The river: in from the west, out to the sea along the garden's coast, and on from the
// sea to the east (control points, beyond the wall at either end).
const RIVER_WEST = [[-30, 520], [60, 505], [150, 470], [240, 482], [330, 452], [410, 436], [462, 414]];
const RIVER_EAST = [[614, 624], [680, 652], [760, 632], [845, 664], [930, 636], [1030, 646]];
const GRAND_X = 250; // where the grand bridge crosses the river (west of the garden)

// The eight old gates, two on each side: [side, position along it, name]. Sides: 0 top,
// 1 right, 2 bottom, 3 left. Each moves onto a souk that meets the wall near it, and every
// other souk that meets the wall has a gate of its own (see placeGates).
const GATES = [
  [0, 333, 'er-Rih'], [0, 667, 'en-Nour'], [1, 333, 'el-Fajr'], [1, 667, 'ech-Chems'],
  [2, 333, 'el-Yasmin'], [2, 667, 'el-Bahr'], [3, 333, 'el-Qamar'], [3, 667, 'el-Leil'],
].map(([side, at, name]) => {
  const w = word(name);
  return { side, at, t: `Bab ${w.t}`, a: `باب ${w.a}`, e: `Gate of ${w.e}` };
});

// ---------------------------------------------------------------- looks

// A palette per look, by material, plus how names and icons are drawn over it.
const pal = (o) => Object.entries(o).reduce((a, [k, v]) => { a[M[k]] = v; return a; }, []);
export const STYLES = {
  day: { // white walls and blue lanes, like Sidi Bou Said
    c: pal({
      HOUSE: [232, 229, 220], LANE: [150, 176, 204], SOUK: [52, 98, 160], RIVER: [26, 118, 128], BANK: [104, 172, 166],
      BRIDGE: [214, 196, 160], PARAPET: [246, 238, 216], GRAND: [224, 208, 172], GRAND_EDGE: [250, 246, 232], PLAZA: [212, 220, 226],
      STONE: [226, 212, 182], WALL: [52, 98, 160], COURT: [244, 238, 222], ACCENT: [52, 98, 160], WATER: [44, 140, 150],
      TREE: [110, 156, 96], GRASS: [168, 196, 140], PATH: [236, 226, 200], ROW: [120, 150, 80], AWNING: [196, 92, 80],
      SAND: [236, 214, 170], SHRINE: [246, 242, 232], RAMPART: [52, 98, 160], GATE: [232, 229, 220], QUAY: [222, 208, 176], SEAM: [198, 196, 190],
    }),
    text: 'rgba(20, 52, 100, 0.95)', ar: 'rgba(30, 86, 156, 0.95)', lane: 'rgba(40, 70, 110, 0.9)', souk: 'rgba(20, 52, 100, 0.95)',
    river: 'rgba(240, 248, 255, 0.95)', halo: 'rgba(255, 255, 255, 0.85)',
    icon: { bg: 'rgba(30, 86, 156, 0.95)', ring: 'rgba(255, 255, 255, 0.9)', fg: '#ffffff' },
  },
  dusk: { // warm terracotta and ochre, a tone per quarter
    c: pal({
      HOUSE: [60, 38, 27], LANE: [132, 100, 64], SOUK: [176, 134, 76], RIVER: [22, 64, 72], BANK: [70, 120, 120],
      BRIDGE: [196, 160, 100], PARAPET: [232, 202, 142], GRAND: [212, 178, 118], GRAND_EDGE: [242, 216, 162], PLAZA: [110, 82, 54],
      STONE: [118, 94, 64], WALL: [214, 180, 116], COURT: [150, 122, 86], ACCENT: [214, 180, 116], WATER: [50, 120, 130],
      TREE: [90, 110, 52], GRASS: [62, 80, 40], PATH: [150, 118, 78], ROW: [100, 116, 52], AWNING: [150, 60, 44],
      SAND: [150, 112, 66], SHRINE: [150, 122, 86], RAMPART: [196, 160, 100], GATE: [60, 38, 27], QUAY: [166, 130, 82], SEAM: [92, 64, 42],
    }),
    houseTones: [[60, 38, 27], [70, 44, 28], [56, 40, 30], [66, 46, 26]],
    text: 'rgba(250, 234, 200, 0.97)', ar: 'rgba(246, 212, 150, 0.95)', lane: 'rgba(250, 234, 200, 0.9)', souk: 'rgba(255, 238, 200, 0.97)',
    river: 'rgba(180, 230, 230, 0.95)', halo: 'rgba(40, 20, 10, 0.75)',
    icon: { bg: 'rgba(150, 66, 42, 0.95)', ring: 'rgba(246, 226, 186, 0.9)', fg: '#f6e2ba' },
  },
  evening: { // gilded ink: dark houses, thin gold lanes
    c: pal({
      HOUSE: [16, 15, 12], LANE: [46, 40, 28], SOUK: [86, 70, 42], RIVER: [14, 28, 40], BANK: [44, 68, 88],
      BRIDGE: [104, 88, 56], PARAPET: [140, 120, 76], GRAND: [118, 100, 62], GRAND_EDGE: [168, 144, 90], PLAZA: [30, 27, 20],
      STONE: [42, 38, 30], WALL: [120, 102, 62], COURT: [64, 58, 46], ACCENT: [120, 102, 62], WATER: [40, 80, 110],
      TREE: [38, 62, 36], GRASS: [24, 38, 25], PATH: [60, 54, 38], ROW: [62, 76, 40], AWNING: [92, 50, 40],
      SAND: [46, 40, 27], SHRINE: [40, 37, 30], RAMPART: [120, 102, 62], GATE: [16, 15, 12], QUAY: [82, 70, 46], SEAM: [40, 36, 27],
    }),
    text: 'rgba(242, 230, 200, 0.95)', ar: 'rgba(214, 176, 76, 0.9)', lane: 'rgba(242, 239, 230, 0.9)', souk: 'rgba(242, 222, 170, 1)',
    river: 'rgba(150, 190, 215, 0.9)', halo: 'rgba(0, 0, 0, 0.7)',
    icon: { bg: 'rgba(12, 11, 10, 0.92)', ring: 'rgba(214, 176, 76, 0.9)', fg: '#d6b04c' },
  },
  night: { // fine lines: the city asleep, only its streets faintly lit
    c: pal({
      HOUSE: [11, 11, 11], LANE: [52, 50, 46], SOUK: [118, 108, 86], RIVER: [12, 20, 28], BANK: [70, 96, 118],
      BRIDGE: [150, 138, 110], PARAPET: [190, 180, 150], GRAND: [150, 138, 110], GRAND_EDGE: [204, 194, 164], PLAZA: [11, 11, 11],
      STONE: [11, 11, 11], WALL: [150, 138, 110], COURT: [11, 11, 11], ACCENT: [90, 84, 70], WATER: [30, 46, 60],
      TREE: [22, 28, 22], GRASS: [11, 11, 11], PATH: [52, 50, 46], ROW: [22, 28, 22], AWNING: [11, 11, 11],
      SAND: [11, 11, 11], SHRINE: [11, 11, 11], RAMPART: [118, 108, 86], GATE: [11, 11, 11], QUAY: [96, 90, 74], SEAM: [30, 29, 26],
    }),
    text: 'rgba(236, 232, 220, 0.95)', ar: 'rgba(200, 190, 160, 0.9)', lane: 'rgba(200, 196, 186, 0.85)', souk: 'rgba(220, 210, 180, 0.95)',
    river: 'rgba(140, 170, 200, 0.9)', halo: 'rgba(0, 0, 0, 0.8)',
    icon: { bg: null, ring: null, fg: 'rgba(236, 232, 220, 0.95)' },
  },
};

// ---------------------------------------------------------------- noise and cells

const K = 1 / 4294967296;
/** Smooth 1-D value noise in [0, 1). */
function noise1(x, salt) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const a = hs(i, salt) * K, b = hs(i + 1, salt) * K;
  return a + (b - a) * u;
}
/** Smooth 2-D value noise in [0, 1). */
function noise2(x, y, salt) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hs(ix, iy, salt) * K, b = hs(ix + 1, iy, salt) * K, c = hs(ix, iy + 1, salt) * K, d = hs(ix + 1, iy + 1, salt) * K;
  const top = a + (b - a) * u, bot = c + (d - c) * u;
  return top + (bot - top) * v;
}
/** Bend (x, y) by two octaves of noise, so straight cell borders become winding. */
function bend(x, y, [a1, s1, a2, s2, salt], out) {
  out.x = x + a1 * (2 * noise2(x / s1, y / s1, salt) - 1) + a2 * (2 * noise2(x / s2, y / s2, salt + 1) - 1);
  out.y = y + a1 * (2 * noise2(x / s1, y / s1, salt + 2) - 1) + a2 * (2 * noise2(x / s2, y / s2, salt + 3) - 1);
  return out;
}
const BEND_LANES = [13, 110, 4.5, 34, 31];
const BEND_SOUKS = [34, 260, 10, 90, 41];

/** Seeds of a jittered grid of cells `size` px wide, with a ring of cells beyond the wall. */
function seeds(size, salt) {
  const cells = Math.ceil(N / size), w = cells + 2;
  const sx = new Float64Array(w * w), sy = new Float64Array(w * w);
  for (let cy = -1; cy <= cells; cy++) {
    for (let cx = -1; cx <= cells; cx++) {
      const h = hs(cx, cy, salt), id = (cy + 1) * w + cx + 1;
      sx[id] = (cx + 0.2 + 0.6 * ((h & 1023) / 1023)) * size;
      sy[id] = (cy + 0.2 + 0.6 * (((h >>> 10) & 1023) / 1023)) * size;
    }
  }
  return { size, cells, w, sx, sy };
}

/** The two nearest seeds to (x, y): writes ids and distances into `out`. */
function nearest(S, x, y, out) {
  const gx = Math.floor(x / S.size), gy = Math.floor(y / S.size);
  let e1 = Infinity, e2 = Infinity, e3 = Infinity, i1 = -1, i2 = -1, i3 = -1;
  for (let cy = gy - 1; cy <= gy + 1; cy++) {
    if (cy < -1 || cy > S.cells) continue;
    for (let cx = gx - 1; cx <= gx + 1; cx++) {
      if (cx < -1 || cx > S.cells) continue;
      const id = (cy + 1) * S.w + cx + 1;
      if (S.gone && S.gone[id]) continue;
      const dx = x - S.sx[id], dy = y - S.sy[id], e = dx * dx + dy * dy;
      if (e < e1) { e3 = e2; i3 = i2; e2 = e1; i2 = i1; e1 = e; i1 = id; } else if (e < e2) { e3 = e2; i3 = i2; e2 = e; i2 = id; } else if (e < e3) { e3 = e; i3 = id; }
    }
  }
  out.i1 = i1; out.i2 = i2; out.i3 = i3; out.d1 = Math.sqrt(e1); out.d2 = Math.sqrt(e2); out.d3 = Math.sqrt(e3);
  return out;
}

/**
 * Bucket the live seeds of S by half a cell, so nearestB() can find them however they
 * are spread, searching outwards from a point.
 */
function bucket(S) {
  const w = (S.cells + 4) * 2; // half cells, from cell -2 to cell cells + 1
  S.bw = S.cells + 4;
  S.fw = w;
  S.buckets = Array.from({ length: w * w }, () => []);
  for (let id = 0; id < S.sx.length; id++) {
    if (!S.alive[id]) continue;
    const bx = Math.floor((S.sx[id] * 2) / S.size) + 4, by = Math.floor((S.sy[id] * 2) / S.size) + 4;
    if (bx >= 0 && by >= 0 && bx < w && by < w) S.buckets[by * w + bx].push(id);
  }
}

/**
 * Like nearest(), for bucketed seeds: only those in `parcel` (if given) of the kinds in
 * `mask`, `r` cells around (x, y)'s cell. The half cells are taken in rings outwards from
 * the point's, stopping once none further out could hold a nearer seed than the two
 * found; of seeds exactly as near, the one with the lower id.
 */
function nearestB(S, x, y, out, parcel = -1, mask = 7, r = 1) {
  const gx = Math.floor(x / S.size) + 2, gy = Math.floor(y / S.size) + 2, h = S.size / 2, w = S.fw;
  const x0 = Math.max(0, gx - r) * 2, x1 = Math.min(S.bw - 1, gx + r) * 2 + 1, y0 = Math.max(0, gy - r) * 2, y1 = Math.min(S.bw - 1, gy + r) * 2 + 1;
  const cx = Math.floor((x * 2) / S.size) + 4, cy = Math.floor((y * 2) / S.size) + 4;
  const far = Math.max(cx - x0, x1 - cx, cy - y0, y1 - cy);
  let e1 = Infinity, e2 = Infinity, i1 = -1, i2 = -1;
  const look = (bx, by) => {
    if (bx < x0 || bx > x1 || by < y0 || by > y1) return;
    for (const id of S.buckets[by * w + bx]) {
      if ((parcel >= 0 && S.parcel[id] !== parcel) || !(mask & (1 << S.kind[id]))) continue;
      const dx = x - S.sx[id], dy = y - S.sy[id], e = dx * dx + dy * dy;
      if (e < e1 || (e === e1 && id < i1)) { e2 = e1; i2 = i1; e1 = e; i1 = id; } else if (e < e2 || (e === e2 && id < i2)) { e2 = e; i2 = id; }
    }
  };
  for (let k = 0; k <= far; k++) {
    if (k > 1 && (k - 1) * h * (k - 1) * h > e2) break; // (every seed in ring k is at least k - 1 half cells away)
    if (k === 0) { look(cx, cy); continue; }
    for (let d = -k; d <= k; d++) { look(cx + d, cy - k); look(cx + d, cy + k); }
    for (let d = -k + 1; d <= k - 1; d++) { look(cx - k, cy + d); look(cx + k, cy + d); }
  }
  out.i1 = i1; out.i2 = i2; out.d1 = Math.sqrt(e1); out.d2 = Math.sqrt(e2);
  return out;
}

/** The point that bend() takes to (x, y): the bend is gentle, so stepping back by the miss converges. */
function unbend(x, y, b, out) {
  const t = {};
  let px = x, py = y;
  for (let k = 0; k < 30; k++) { bend(px, py, b, t); px += x - t.x; py += y - t.y; }
  out.x = px; out.y = py;
  return out;
}

/**
 * Quarter i's cell, in bent coordinates, shrunk by `inset` from every souk: its corners
 * [{ x, y, k }], k being the quarter across the side from that corner to the next
 * (-1 along the frame, well beyond the wall).
 */
function cellOf(D, i, inset) {
  const lo = -150, hi = N + 150;
  let poly = [{ x: lo, y: lo, k: -1 }, { x: hi, y: lo, k: -1 }, { x: hi, y: hi, k: -1 }, { x: lo, y: hi, k: -1 }];
  for (let k = 0; k < D.sx.length && poly.length; k++) {
    if (k === i || (D.gone && D.gone[k])) continue;
    const dx = D.sx[k] - D.sx[i], dy = D.sy[k] - D.sy[i], len = Math.sqrt(dx * dx + dy * dy);
    const mx = (D.sx[i] + D.sx[k]) / 2, my = (D.sy[i] + D.sy[k]) / 2;
    const s = (p) => ((mx - p.x) * dx + (my - p.y) * dy) / len - inset; // how far inside the souk with k
    const out = [];
    for (let j = 0; j < poly.length; j++) {
      const a = poly[j], b = poly[(j + 1) % poly.length], sa = s(a), sb = s(b);
      if (sa >= 0) out.push(a);
      if ((sa >= 0) !== (sb >= 0)) {
        const t = sa / (sa - sb);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, k: sa >= 0 ? k : a.k });
      }
    }
    poly = out;
  }
  return poly;
}

/**
 * How far each pixel is from the nearest pixel where on[i] is set (0 there): Felzenszwalb
 * and Huttenlocher's exact distance transform, a column then a row at a time.
 */
function distanceTo(on) {
  const BIG = 1e20, sq = new Float64Array(N * N), f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  const pass = () => { // squared distances along one line, f → d
    let k = 0;
    v[0] = 0; z[0] = -BIG; z[1] = BIG;
    for (let q = 1; q < N; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = BIG;
    }
    k = 0;
    for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  };
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) f[y] = on[y * N + x] ? 0 : BIG;
    pass();
    for (let y = 0; y < N; y++) sq[y * N + x] = d[y];
  }
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) f[x] = sq[y * N + x];
    pass();
    for (let x = 0; x < N; x++) out[y * N + x] = Math.sqrt(d[x]);
  }
  return out;
}

/** A smooth line through control points [[x, y], …] (Catmull-Rom), a point every pixel or so. */
function spline(P) {
  const out = [];
  for (let k = 0; k < P.length - 1; k++) {
    const p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(P.length - 1, k + 2)];
    const steps = Math.ceil(Math.sqrt((p2[0] - p1[0]) * (p2[0] - p1[0]) + (p2[1] - p1[1]) * (p2[1] - p1[1])));
    for (let j = 0; j < steps; j++) {
      const t = j / steps, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push(P[P.length - 1]);
  return out;
}

/**
 * Where the field f (a value per pixel) crosses `level`, as polylines [[x, y], …] in wall
 * coordinates (marching squares between pixel centres), leaving out the stretches where
 * keep(x, y) is false. In a fixed order, so every browser gets the same lines.
 */
function contours(f, level, keep) {
  const segs = [], at = new Map(); // edge → the segments meeting it
  const cross = (i, j, x0, y0, x1, y1) => { const t = (level - f[i]) / (f[j] - f[i]); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; };
  for (let y = 0; y < N - 1; y++) {
    for (let x = 0; x < N - 1; x++) {
      const i = y * N + x, a = f[i] < level, b = f[i + 1] < level, c = f[i + N + 1] < level, d = f[i + N] < level;
      if (a === b && b === c && c === d) continue;
      const cx = x + 0.5, cy = y + 0.5; // edges: top, right, bottom, left, by key and crossing point
      const E = [];
      if (a !== b) E[0] = [(y * N + x) * 2, cross(i, i + 1, cx, cy, cx + 1, cy)];
      if (b !== c) E[1] = [(y * N + x + 1) * 2 + 1, cross(i + 1, i + N + 1, cx + 1, cy, cx + 1, cy + 1)];
      if (d !== c) E[2] = [((y + 1) * N + x) * 2, cross(i + N, i + N + 1, cx, cy + 1, cx + 1, cy + 1)];
      if (a !== d) E[3] = [(y * N + x) * 2 + 1, cross(i, i + N, cx, cy, cx, cy + 1)];
      const ids = E.map((e, k) => (e ? k : -1)).filter((k) => k >= 0);
      let pairs = [ids];
      if (ids.length === 4) { // a saddle: pair the edges by the middle's value
        const mid = (f[i] + f[i + 1] + f[i + N + 1] + f[i + N]) / 4 < level;
        pairs = a === mid ? [[0, 1], [3, 2]] : [[0, 3], [1, 2]];
      }
      for (const [p, q] of pairs) {
        const [k1, pt1] = E[p], [k2, pt2] = E[q];
        if (!keep((pt1[0] + pt2[0]) / 2, (pt1[1] + pt2[1]) / 2)) continue;
        const n = segs.length;
        segs.push([k1, pt1, k2, pt2]);
        for (const k of [k1, k2]) { const l = at.get(k); if (l) l.push(n); else at.set(k, [n]); }
      }
    }
  }
  const used = new Uint8Array(segs.length), lines = [];
  const next = (k) => (at.get(k) || []).find((m) => !used[m]) ?? -1;
  const walk = (k, out) => { // follow the chain on from edge k, collecting the points
    for (let n = next(k); n >= 0; n = next(k)) {
      used[n] = 1;
      const [k1, p1, k2, p2] = segs[n];
      [k, out[out.length]] = k1 === k ? [k2, p2] : [k1, p1];
    }
  };
  for (let n = 0; n < segs.length; n++) {
    if (used[n]) continue;
    used[n] = 1;
    const [k1, p1, k2, p2] = segs[n], ahead = [], behind = [];
    walk(k2, ahead);
    walk(k1, behind);
    lines.push([...behind.reverse(), p1, p2, ...ahead]);
  }
  return lines;
}

const HOUSES = 0, PLOTS = 1, BEHIND = 2; // kinds of house seed: ordinary houses, plots in rows, stand-ins behind the rows
/** Distance from (x, y) to the segment from a to b ([x, y] each). */
function segDist([ax, ay], [bx, by], x, y) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  const ex = ax + t * dx - x, ey = ay + t * dy - y;
  return Math.sqrt(ex * ex + ey * ey);
}
/** A polygon [[x, y], …] made quick to test points against (see inPoly). */
function shape(P) {
  const xy = new Float64Array(P.flat()), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  return { xy, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
/** Is (x, y) inside polygon F (from shape())? */
function inPoly(F, x, y) {
  if (x < F.x0 || x > F.x1 || y < F.y0 || y > F.y1) return false;
  const P = F.xy, n = P.length;
  let c = false;
  for (let a = 0, b = n - 2; a < n; b = a, a += 2) {
    const ya = P[a + 1], yb = P[b + 1];
    if (ya > y !== yb > y && x < P[a] + ((y - ya) * (P[b] - P[a])) / (yb - ya)) c = !c;
  }
  return c;
}
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// A pixel's place, packed into one integer: kind, then two ids of 12 bits each.
const pack = (kind, a, b = 0) => kind * ID * ID + a * ID + b;
export const unpack = (p) => [Math.floor(p / (ID * ID)), Math.floor(p / ID) % ID, p % ID];
const pairKey = (a, b) => (a < b ? a * ID + b : b * ID + a);
const near = (dx, dy, r) => dx * dx + dy * dy < r * r;
/** A shop for sale's label until it is claimed. */
const SALE_LABEL = (sh) => ({ t: 'For sale', a: 'للبيع', e: `a shop of ${sh.cells.length.toLocaleString('en-US')} pixels`, icon: 'sale' });
/** The largest rectangle of pixels from `set` inside box b, square to the map (row by row, as histograms). */
function largestRect(set, b) {
  const hts = new Array(b.w).fill(0);
  let best = { x: b.x, y: b.y, w: 0, h: 0 };
  for (let r = 0; r < b.h; r++) {
    for (let c = 0; c < b.w; c++) hts[c] = set.has((b.y + r) * N + b.x + c) ? hts[c] + 1 : 0;
    const stack = [];
    for (let c = 0; c <= b.w; c++) {
      const hc = c < b.w ? hts[c] : 0;
      let start = c;
      while (stack.length && stack[stack.length - 1][1] >= hc) {
        const [s0, h0] = stack.pop();
        if (h0 * (c - s0) > best.w * best.h) best = { x: b.x + s0, y: b.y + r - h0 + 1, w: c - s0, h: h0 };
        start = s0;
      }
      stack.push([start, hc]);
    }
  }
  return best;
}
const grid = (x, y, step, size) => Math.floor(x + 1000) % step < size && Math.floor(y + 1000) % step < size;
/** The landmark whose rectangle, grown by `pad`, holds (x, y); -1 if none. */
const landmarkAt = (x, y, pad = 0) => LANDMARKS.findIndex((l) => l.w > 0 && Math.abs(x - l.x) < l.w / 2 + pad && Math.abs(y - l.y) < l.h / 2 + pad);
/** How far (x, y) is outside zone z's rectangle, along the axis where it's furthest (0 inside). */
const outside = (z, x, y) => Math.max(0, Math.abs(x - z.x) - z.w / 2, Math.abs(y - z.y) - z.h / 2);
/** …and outside its street. */
const around = (z, x, y) => Math.max(0, z.rx0 - x, x - z.rx1, z.ry0 - y, y - z.ry1);
/** The side of zone z (0 top, 1 right, 2 bottom, 3 left) that (x, y) lies off. */
const sideOf = (z, x, y) => (Math.max(z.rx0 - x, x - z.rx1) > Math.max(z.ry0 - y, y - z.ry1) ? (x < z.rx0 ? 3 : 1) : y < z.ry0 ? 0 : 2);
/** Zone z's street rectangle (its rectangle grown by each side's street), and how far its plots reach. */
function framed(z) {
  const [t, r, b, l] = z.ring;
  z.rx0 = z.x - z.w / 2 - l; z.rx1 = z.x + z.w / 2 + r; z.ry0 = z.y - z.h / 2 - t; z.ry1 = z.y + z.h / 2 + b;
  z.pad = z.plot + 2; // around it, ordinary houses give way to its plots…
  z.reach = z.pad + (z.axis.includes(true) ? APPROACH * z.plot : 0); // …and the lanes run straight
  return z;
}
const FADE_TILE = 20;
const SOUK_TILE = 16;

export class Medina {
  constructor() {
    this.districts = seeds(DISTRICT, 2);
    this.place = new Int32Array(N * N);   // packed place per pixel
    this.number = new Uint16Array(N * N); // number within its place, in reading order
    this.mat = new Uint8Array(N * N);     // material per pixel (see M)
    this.quarterOf = new Uint8Array(N * N); // quarter per pixel (for looks that tint quarters)
    this.painted = new Map();             // look → RGBA image
    this.garden = this.drawGarden();
    // A quarter whose centre falls in the garden gives way to it: the quarters round it
    // close in, so their souks meet the garden's road instead of running beside it.
    const D = this.districts;
    D.gone = D.sx.map((x, i) => { const k = this.gardenIndex(Math.floor(x), Math.floor(D.sy[i])); return k >= 0 && this.garden.where[k] === 2; });
    this.makeWater();
    this.planBlocks();
    this.build();
    this.toWater = this.toLand = this.toGarden = this.sabilMap = null; // needed only while building
  }

  /**
   * The green garden, drawn once over its part of the wall: for each pixel `where` it is
   * (2 the garden, 1 its sea: set by makeWater(), 0 neither), a material, and what is
   * there (a sub-place: one of TN_LANDS, TN_POND + a pond, TN_PATH + a path, or TN_FOUNTAIN + a fountain).
   */
  drawGarden() {
    const T = TUNISIA, poly = (pts) => pts.map(tnAt), outline = poly(T.outline), mainland = shape(outline), islands = T.islands.map((P) => shape(poly(P)));
    // the land beyond its land border, closed round the frame: never its sea
    const [, ry] = tnAt(T.outline[T.LAND_FROM]), [, cy] = outline[0];
    const beyond = shape([...outline.slice(T.LAND_FROM), outline[0], [-200, cy], [-200, N + 200], [N + 200, N + 200], [N + 200, ry]]);
    const terraces = poly(T.terraces), oases = T.oases.map(tnAt), fountains = T.towns.map(tnAt);
    const [rx0, ry0] = fountains[T.waterGarden.at], [rA, rB] = T.waterGarden.half; // (the water garden's middle and half-size)
    const [cx0, cy0] = tnAt(T.campus.at), [cA, cB] = T.campus.half; // (the campus's)
    const stream = poly(T.stream), lakes = T.lakes.map(([lon, lat, rx, ry]) => [...tnAt([lon, lat]), rx, ry]), inLake = ([lx, ly, rx, ry], x, y, grow) => ((x - lx) / (rx + grow)) ** 2 + ((y - ly) / (ry + grow)) ** 2 < 1;
    // the promenade (the first, and wider), then the paths: through fountains (by number) and
    // bends ([lon, lat]), from or to a place named
    const named = (q) => (typeof q === 'number' ? townName(q) : q);
    const paths = [T.promenade, ...T.paths].map((P) => P.filter((q) => typeof q !== 'string').map((q) => (Array.isArray(q) ? tnAt(q) : fountains[q])));
    const pathNames = ['the promenade', ...T.paths.map((P) => `the path from ${named(P[0])} to ${named(P[P.length - 1])}`)];
    const PROMENADE_W = 1.6, PATH_W = 0.9; // (half-widths)
    // gates: from a fountain straight to the nearest point of the land border, and a little beyond
    const border = [...outline.slice(T.LAND_FROM), outline[0]];
    for (const f of T.gates) {
      const [fx, fy] = fountains[f];
      let best = null;
      for (let k = 1; k < border.length; k++) {
        const [ax, ay] = border[k - 1], [bx, by] = border[k], dx = bx - ax, dy = by - ay;
        const t = Math.max(0, Math.min(1, ((fx - ax) * dx + (fy - ay) * dy) / (dx * dx + dy * dy))), px = ax + t * dx, py = ay + t * dy;
        const d = (px - fx) * (px - fx) + (py - fy) * (py - fy);
        if (!best || d < best[2]) best = [px, py, d];
      }
      const l = Math.sqrt(best[2]) || 1;
      paths.push([[fx, fy], [best[0] + ((best[0] - fx) / l) * 2, best[1] + ((best[1] - fy) / l) * 2]]);
      pathNames.push(`the path from ${townName(f)} to the green alley`);
    }
    const toLine = (L, x, y) => { let d = Infinity; for (let k = 1; k < L.length; k++) d = Math.min(d, segDist(L[k - 1], L[k], x, y)); return d; };
    // The amenities (drawn over whatever is planted there, after it): a concert hall in
    // tiers (in the middle of the garden's south, its stage to the south), cafés on a
    // terrace, and ferry piers out into the sea. Each on land has a path of its own to the
    // nearest garden path.
    // (the campus offices and their lounge: parts of one building, placed once the land is drawn)
    const [ox0, oy0] = tnAt(T.offices.at), O = T.offices;
    const amenities = T.amenities.map(([kind, lon, lat, facing], n) => {
      if (kind === 'lounge') return { kind, cx: ox0 + O.lounge[0], cy: oy0 + O.lounge[1], dir: [0, 1], n, office: true };
      if (O.firms.includes(kind)) return { kind, cx: ox0, cy: oy0, dir: [0, 1], n, office: true };
      const [cx, cy] = tnAt([lon, lat]);
      let dir = facing || [0, 1];
      if (kind === 'ferry') { // the pier points away from the land round it, out to sea
        let lx = 0, ly = 0, n2 = 0;
        for (let y = -8; y <= 8; y++) {
          for (let x = -8; x <= 8; x++) {
            if (x * x + y * y > 64) continue;
            const px = cx + x, py = cy + y;
            if (inPoly(mainland, px, py) || islands.some((P) => inPoly(P, px, py))) { lx += x; ly += y; n2++; }
          }
        }
        const l = Math.sqrt(lx * lx + ly * ly) || 1;
        dir = [-lx / l, -ly / l];
      }
      return { kind, cx, cy, dir, n };
    });
    const ways = paths.slice(); // (to the garden's own paths, not another amenity's)
    for (const A of amenities) {
      if (A.kind === 'ferry' || (A.office && A.kind !== 'lounge')) continue; // (the offices are reached through their lounge)
      let best = null;
      for (const P of ways) {
        for (let k = 1; k < P.length; k++) {
          const [ax, ay] = P[k - 1], [bx, by] = P[k], dx = bx - ax, dy = by - ay;
          const t = Math.max(0, Math.min(1, ((A.cx - ax) * dx + (A.cy - ay) * dy) / (dx * dx + dy * dy))), px = ax + t * dx, py = ay + t * dy;
          const d = (px - A.cx) * (px - A.cx) + (py - A.cy) * (py - A.cy);
          if (!best || d < best[2]) best = [px, py, d];
        }
      }
      paths.push([[A.cx, A.cy], [best[0], best[1]]]);
      pathNames.push(`the path to the ${TN_AMENITY[A.kind].e} ${amenityName(A.n).t}`);
    }
    const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), m = SEA_W + 3;
    const X0 = Math.max(0, Math.floor(Math.min(...xs) - m)), Y0 = Math.max(0, Math.floor(Math.min(...ys) - m));
    const W = Math.min(N, Math.ceil(Math.max(...xs) + m)) - X0, H = Math.min(N, Math.ceil(Math.max(...ys) + m)) - Y0;
    const where = new Uint8Array(W * H), mat = new Uint8Array(W * H), sub = new Uint16Array(W * H), sc = TN_K / 22;
    const L = { ...TN_L, lake: TN_POND };
    // Its parts meet as landscapes do, not on ruled lines: where each pixel is taken to lie
    // wanders a little (a smooth noise, so the borders curve gently), and an ordered dither
    // lets two parts mingle over a pixel or two where they meet.
    const lattice = (gx, gy, s) => (hs(gx, gy, s) % 2001) / 1000 - 1;
    const smooth = (x, y, size, s) => {
      const fx = x / size, fy = y / size, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty), a = lattice(x0, y0, s), b = lattice(x0 + 1, y0, s), c = lattice(x0, y0 + 1, s), d = lattice(x0 + 1, y0 + 1, s);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    const wander = (x, y, s) => smooth(x, y, 18, s) * 0.7 + smooth(x, y, 7, s + 1) * 0.3;
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const hillsAt = (la) => { // the hills' longitude at latitude la
      const P = T.terraces, k = Math.max(1, P.findIndex(([, b]) => b <= la));
      const [a0, b0] = P[k - 1], [a1, b1] = P[Math.min(k, P.length - 1)];
      return a0 + (a1 - a0) * Math.max(0, Math.min(1, (b0 - la) / (b0 - b1 || 1)));
    };
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = j * W + i, x = X0 + i + 0.5, y = Y0 + j + 0.5;
        const dith = (BAYER[(j & 3) * 4 + (i & 3)] + 0.5) / 16 - 0.5, e = wander(x, y, 85) * 0.22 + dith * 0.1; // (e: an edge's give)
        const lon = TN_LON + (x - TN_X) / (TN_COS * TN_K) + wander(x, y, 81) * 0.12 + dith * 0.05;
        const lat = TN_LAT - (y - TN_Y) / TN_K + wander(x, y, 83) * 0.1 + dith * 0.04;
        const isle = inPoly(islands[0], x, y) ? L.island : inPoly(islands[1], x, y) ? L.islet : 0;
        let land = 0, m = M.RIVER;
        if (isle || inPoly(mainland, x, y)) {
          const lake = lakes.findIndex((P) => inLake(P, x, y, 1.5));
          if (isle) land = isle;
          else if (lake >= 0) land = L.lake + lake;
          else if (toLine(stream, x, y) < 1.1) land = L.stream;
          else if (Math.abs(x - rx0) < rA && Math.abs(y - ry0) < rB) land = L.riad;
          else if (((x - cx0) / cA) ** 2 + ((y - cy0) / cB) ** 2 < 1 + e) land = L.campus;
          else if (oases.some(([ox, oy]) => near(x - ox, y - oy, 3.4 * sc * (1 + e))) && (Math.abs(x - rx0) > rA + 4 || Math.abs(y - ry0) > rB + 4)) land = L.palms; // (apart from the water garden)
          else if (toLine(terraces, x, y) < 2.2 * sc * (1 + e)) land = L.terraces;
          else if (lat >= 36.66 && lon < 9.55) land = L.oaks; // the wooded hills of the north-west, above the river's valley
          else if (lat >= 36.3 && lon > 10.5) land = L.oranges; // the cape
          else if (lat >= 35.75) land = L.wheat; // the valley and the high plains
          else if (lat > 34.45 && lon > 10.25 - (35.75 - lat) * 0.3) land = L.olives; // the coast
          else if (lat > 34.2) land = L.steppe;
          else if (lat < 33.75 && lon > hillsAt(lat) + 0.12) land = L.plain; // the coastal plain, east of the hills
          else if (lat < 33.5 && lon < hillsAt(lat) - 0.35) land = L.dunes; // the sand sea, from the salt lakes' south shore
          else land = L.sand;
          if (land >= L.lake) m = inLake(lakes[land - L.lake], x, y, 0) ? M.WATER : (i + j) % 2 ? M.GRASS : M.TREE; // (reeds round a pond)
          else if (land === L.riad) m = this.waterGardenMaterial(x - rx0, y - ry0, rA, rB);
          else m = this.plant(land, i, j);
          where[k] = 2;
        } else if (!inPoly(beyond, x, y)) where[k] = 1; // the sea, if near enough (see makeWater)
        // the towns' statues (or fountains), and the paths between them (over the stream, a footbridge)
        if (where[k]) {
          const f = fountains.findIndex(([fx2, fy2], c) => near(x - fx2, y - fy2, statue(c) ? 3.6 : 2.9));
          const r = f >= 0 ? -1 : paths.findIndex((P, n) => toLine(P, x, y) < (n === 0 ? PROMENADE_W : PATH_W));
          if (f >= 0) {
            const [ax, ay] = fountains[f], dx = x - Math.floor(ax) - 0.5, dy = y - Math.floor(ay) - 0.5; // (a statue square on the pixels)
            if (!statue(f)) m = near(x - ax, y - ay, 1.6) ? M.WATER : M.ACCENT;
            else m = !near(dx, dy, 2.8) ? M.ACCENT : Math.abs(dx) > 1 || Math.abs(dy) > 1 ? M.COURT : dx || dy ? M.STONE : M.WALL; // a statue on its plinth, in a paved round
            land = TN_FOUNTAIN + f; where[k] = 2;
          }
          else if (r >= 0) { m = land === L.stream ? M.BRIDGE : M.LANE; land = TN_PATH + r; where[k] = 2; }
        }
        mat[k] = m; sub[k] = land;
      }
    }
    // The campus building: on the land within its ellipse; each office's label at its middle.
    const footprint = new Uint8Array(W * H); // (fixed before anything is drawn over it)
    for (let k = 0; k < W * H; k++) footprint[k] = where[k] === 2 && sub[k] < TN_FOUNTAIN && ((X0 + (k % W) + 0.5 - ox0) / O.half[0]) ** 2 + ((Y0 + Math.floor(k / W) + 0.5 - oy0) / O.half[1]) ** 2 < 1 ? 1 : 0;
    const inBuilding = (x, y) => { const i = Math.floor(x) - X0, j = Math.floor(y) - Y0; return i >= 0 && j >= 0 && i < W && j < H && footprint[j * W + i] === 1; };
    const wet = (x, y) => { const i = Math.floor(x) - X0, j = Math.floor(y) - Y0; return i >= 0 && j >= 0 && i < W && j < H && where[j * W + i] !== 2; };
    const office = { x: ox0, y: oy0, inBuilding, wet, firms: O.firms, splits: O.splits, lounge: O.lounge };
    for (const A of amenities) if (A.office) A.office = office;
    for (const A of amenities.filter((B) => O.firms.includes(B.kind))) {
      let sx = 0, sy = 0, n = 0, x0 = Infinity, x1 = -Infinity;
      for (let y = Math.floor(oy0 - O.half[1]); y <= oy0 + O.half[1]; y++) {
        for (let x = Math.floor(ox0 - O.half[0]); x <= ox0 + O.half[0]; x++) if (this.officeMaterial(A, x + 0.5, y + 0.5) >= 0) { sx += x + 0.5; sy += y + 0.5; n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); }
      }
      A.cx = sx / n; A.cy = sy / n; A.area = n; A.wide = x1 - x0; // (its label no wider than it)
    }
    // Drawn at their real size (a pixel is about a metre), the ones on land only on its land.
    for (const A of amenities) {
      const R = { hall: 36, cafe: 8, ferry: 22, plaza: 26, studio: 34, institute: 34, it: 34, lounge: 34 }[A.kind];
      const [ax0, ay0] = A.office ? [ox0, oy0] : [A.cx, A.cy];
      for (let y = Math.floor(ay0 - R); y <= Math.ceil(ay0 + R); y++) {
        for (let x = Math.floor(ax0 - R); x <= Math.ceil(ax0 + R); x++) {
          const i = x - X0, j = y - Y0, k = j * W + i;
          if (i < 0 || j < 0 || i >= W || j >= H || (A.kind !== 'ferry' && where[k] !== 2)) continue;
          const m = this.amenityMaterial(A, x + 0.5 - A.cx, y + 0.5 - A.cy);
          if (m < 0) continue;
          mat[k] = m; sub[k] = TN_AMENITY_AT + A.n; where[k] = 2;
        }
      }
    }
    return { X0, Y0, W, H, where, mat, sub, pathNames, amenities };
  }

  /** What pixel (i, j) of the green garden's part `land` is planted with: like the gardens, groves and squares round it. */
  plant(land, i, j) {
    switch (land) {
      case TN_L.oaks: return grid(i, j, 2, 1) ? M.GRASS : M.TREE;
      case TN_L.wheat: return hs(Math.floor((i + (Math.floor(j / 10) % 2) * 7) / 14), Math.floor(j / 10), 71) % 2 ? (j % 2 ? M.GRASS : M.ROW) : j % 2 ? M.SAND : M.GRASS; // fields, green or ripening, in furrows
      case TN_L.oranges: return grid(i, j, 2, 1) ? M.ROW : M.GRASS;
      case TN_L.olives: return i % 3 === 1 && j % 3 === 1 ? M.ROW : M.GRASS;
      case TN_L.steppe: return j % 3 === 1 && (i + (Math.floor(j / 3) % 2) * 2) % 4 === 0 ? M.GRASS : M.SAND; // tufts of alfa
      case TN_L.terraces: return j % 3 === 0 ? M.PATH : M.STONE;
      case TN_L.stream: return M.WATER;
      case TN_L.plain: return i % 4 === 2 && j % 4 === 2 ? M.ROW : M.SAND; // olives far apart
      case TN_L.palms: return grid(i, j, 2, 1) ? M.TREE : M.GRASS;
      case TN_L.dunes: return (i + Math.floor(j / 2)) % 5 === 0 ? M.PATH : M.SAND;
      case TN_L.island: case TN_L.islet: return (i + j) % 3 === 0 ? M.TREE : M.SAND;
      case TN_L.campus: return grid(i + (Math.floor(j / 6) % 2) * 3, j, 6, 2) ? M.TREE : M.GRASS; // lawns under trees
      default: return M.SAND;
    }
  }

  /**
   * The campus building's material at (x, y), in firm A's office or the lounge (-1 outside
   * it): one low, round building out to the water, glazed along it; each office opens into
   * the next through a doorway in the wall between them, and all of them onto the lounge they
   * share, a courtyard with a tree in the middle and a ring of benches, its landward side
   * open to the walk. Inside, the IT firm's racks under a satellite dish, the architects'
   * long model table, and the institute's planted light well.
   */
  officeMaterial(A, x, y) {
    const o = A.office, dx = x - o.x, dy = y - o.y, [lx, ly, lrx, lry] = o.lounge;
    if (!o.inBuilding(x, y)) return -1;
    const lounge = ((dx - lx) / lrx) ** 2 + ((dy - ly) / lry) ** 2 < 1, part = dx < o.splits[0] ? 0 : dx < o.splits[1] ? 1 : 2;
    if (A.kind === 'lounge' ? !lounge : lounge || o.firms[part] !== A.kind) return -1;
    const out = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([ex, ey]) => !o.inBuilding(x + ex, y + ey));
    if (out.length) return out.some(([ex, ey]) => o.wet(x + ex, y + ey)) ? M.PLAZA : lounge ? M.COURT : M.WALL; // glass on the water, the lounge open to the walk
    if (lounge) { const r = Math.hypot(dx - lx, dy - ly); return r < 1.2 ? M.TREE : r < 2.4 ? M.GRASS : r >= 3.4 && r < 4.3 && Math.floor(Math.atan2(dy - ly, dx - lx) * 3) % 2 ? M.BRIDGE : M.COURT; }
    if (part > 0 && Math.floor(dx) === o.splits[part - 1]) return Math.abs(dy) < 1.5 ? M.COURT : M.WALL; // the wall between offices, and its doorway
    const c = x - A.cx, v = y - A.cy;
    if (A.kind === 'it') return near(c, v, 2.2) ? (near(c, v, 0.9) ? M.WALL : M.COURT) : Math.floor(dy + 50) % 3 ? M.PLAZA : M.SEAM;
    if (A.kind === 'studio') return Math.abs(c) < 3 && Math.abs(v) < 1.5 ? M.COURT : M.SHRINE; // (its model table)
    const r = Math.hypot(c, v); // (the institute)
    return r < 1.2 ? M.TREE : r < 2.6 ? M.GRASS : M.SHRINE;
  }

  /**
   * The water garden's material at (dx, dy) from its fountain, `a` × `b` either way: a
   * garden in four quarters (chahar bagh) inside a clipped hedge and a walk round it. Its
   * two axes are walks between rills of water, crossing at a paved square round the
   * fountain; each quarter is lawns edged with flowers, an orange tree in each, between
   * little paths, with a row of orange trees along the rills.
   */
  waterGardenMaterial(dx, dy, a, b) {
    const ax = Math.abs(dx), ay = Math.abs(dy);
    if (ax >= a - 1 || ay >= b - 1) return ay < 2.5 || ax < 2.5 ? M.PATH : M.TREE; // the hedge, open where the axes go through it
    if (ax >= a - 3 || ay >= b - 3) return M.PATH; // the walk round it
    if (ax < 6 && ay < 5) return M.COURT; // the square round the fountain
    if (ay < 1.5 || ax < 1.5) return M.PATH; // the axes' walks…
    if (ay < 2.5 || ax < 2.5) return M.WATER; // …between rills
    if (ay < 3.5 || ax < 3.5) return Math.floor(ax + ay) % 2 ? M.GRASS : M.TREE; // orange trees along the rills
    const u = Math.floor(ax - 3.5) % 7, v = Math.floor(ay - 3.5);
    if (u === 6) return M.PATH; // between the beds
    if ((u === 2 || u === 3) && (v === 2 || v === 3)) return M.TREE; // an orange tree in each bed, on a lawn…
    return (u === 0 || u === 5 || v === 0 || v === 5) && (u + v) % 2 === 0 ? M.AWNING : M.GRASS; // …edged with flowers
  }

  /**
   * The material at (dx, dy) from the middle of one of the green garden's amenities, or
   * -1 if that is outside it. Real sizes, about a metre a pixel: an open-air concert hall
   * for about 2,500 people (66 × 44 m), café kiosks on terraces (14 × 10 m) and 20 m ferry
   * piers.
   */
  amenityMaterial(A, dx, dy) {
    if (A.office) return this.officeMaterial(A, A.cx + dx, A.cy + dy); // (the campus building's)
    const ax = Math.abs(dx), ay = Math.abs(dy);
    switch (A.kind) {
      case 'hall': { // tiers of seats round an orchestra, facing a stage (towards A.dir) with wings and a back wall
        const v = dx * A.dir[0] + dy * A.dir[1], u = Math.abs(dx * A.dir[1] - dy * A.dir[0]);
        if (v > 3) return u < 22 && v < 15 ? (v >= 13 || u >= 20 ? M.WALL : M.COURT) : -1;
        const r = Math.sqrt(u * u + v * 1.15 * v * 1.15);
        if (r >= 33) return -1;
        if (r < 10) return M.SAND;
        return r >= 32 ? M.WALL : Math.floor(r / 2) % 2 ? M.STONE : M.PATH;
      }
      case 'cafe': // a kiosk, and tables on its terrace
        if (ax >= 7 || ay >= 5) return -1;
        if (dx < -1 && dy < 0) return M.ACCENT;
        return Math.floor(dx + 7) % 3 === 1 && Math.floor(dy + 5) % 3 === 1 ? M.COURT : M.PLAZA;
      case 'plaza': { // a big paved square, palms round it, an eight-pointed star round a fountain in its middle
        if (ax >= 24 || ay >= 16) return -1;
        if (ax >= 22 || ay >= 14) return Math.floor(ax + ay) % 3 === 0 ? M.TREE : M.GRASS; // palms round it
        const star = (r) => Math.max(ax, ay) < r || (ax + ay) * Math.SQRT1_2 < r;
        if (near(dx, dy, 2.5)) return M.WATER;
        if (near(dx, dy, 3.5)) return M.ACCENT;
        if (star(9)) return star(7.8) ? M.PLAZA : M.ACCENT;
        return Math.floor(ax) % 4 === 3 || Math.floor(ay) % 4 === 3 ? M.PLAZA : M.COURT; // paving stones
      }
      case 'ferry': { // a pier, planked like the bridges, with a landing at its end
        const along = dx * A.dir[0] + dy * A.dir[1], across = Math.abs(dy * A.dir[0] - dx * A.dir[1]);
        if (along > -1 && along < 16 && across < 2.5) return across < 1.5 ? M.BRIDGE : M.PARAPET;
        if (along >= 14 && along < 20 && across < 4) return along >= 19 || across >= 3 ? M.PARAPET : M.BRIDGE;
        return -1;
      }
      default:
        return -1;
    }
  }

  /** The green garden's raster index for wall pixel (x, y), or -1 outside it. */
  gardenIndex(x, y) {
    const G = this.garden, i = x - G.X0, j = y - G.Y0;
    return i >= 0 && j >= 0 && i < G.W && j < G.H ? j * G.W + i : -1;
  }

  /**
   * The river and the sea: which pixels are water (1 the river, 2 the garden's sea), how
   * far every pixel is from water, from land and from the garden, and which bank each
   * is on (0 the one reached from the wall's top-left corner, 1 the other).
   */
  makeWater() {
    const water = (this.water = new Uint8Array(N * N)), garden = new Uint8Array(N * N);
    this.rivers = [RIVER_WEST, RIVER_EAST].map(spline);
    for (const line of this.rivers) {
      for (let k = 1; k < line.length; k++) {
        const a = line[k - 1], b = line[k];
        for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - RIVER_HALF)); y <= Math.min(N - 1, Math.ceil(Math.max(a[1], b[1]) + RIVER_HALF)); y++) {
          for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - RIVER_HALF)); x <= Math.min(N - 1, Math.ceil(Math.max(a[0], b[0]) + RIVER_HALF)); x++) {
            if (segDist(a, b, x + 0.5, y + 0.5) < RIVER_HALF) water[y * N + x] = 1;
          }
        }
      }
    }
    const G = this.garden;
    for (let j = 0; j < G.H; j++) {
      for (let i = 0; i < G.W; i++) if (G.where[j * G.W + i] === 2) { const p = (G.Y0 + j) * N + G.X0 + i; garden[p] = 1; water[p] = 0; }
    }
    this.toGarden = distanceTo(garden);
    for (let j = 0; j < G.H; j++) {
      for (let i = 0; i < G.W; i++) {
        const k = j * G.W + i, p = (G.Y0 + j) * N + G.X0 + i;
        if (G.where[k] !== 1) continue;
        if (this.toGarden[p] < SEA_W) { G.sub[k] = 1; if (!water[p]) water[p] = 2; } else G.where[k] = 0;
      }
    }
    this.toWater = distanceTo(water);
    this.toLand = distanceTo(water.map((w) => (w ? 0 : 1)));
    // The banks: land joined to the top-left corner without crossing water is bank 0;
    // the water takes the bank nearest it.
    const side = (this.side = new Uint8Array(N * N).fill(2)), queue = new Int32Array(N * N);
    let head = 0, tail = 0;
    const flood = (from, ok, value) => {
      while (head < tail) {
        const i = queue[head++], x = i % N, v = from ? side[i] : value;
        for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
          if (j >= 0 && j < N * N && side[j] === 2 && ok(j)) { side[j] = v; queue[tail++] = j; }
        }
      }
    };
    side[0] = 0; queue[tail++] = 0;
    flood(false, (j) => !water[j], 0);
    for (let i = 0; i < N * N; i++) if (!water[i] && side[i] === 2) side[i] = 1;
    head = tail = 0;
    for (let i = 0; i < N * N; i++) if (!water[i]) queue[tail++] = i;
    flood(true, () => true);
    const first = G.where.indexOf(2); // the bank the garden is on
    this.gardenSide = side[(G.Y0 + Math.floor(first / G.W)) * N + G.X0 + (first % G.W)];
    // The grand bridge crosses the west river where it passes GRAND_X.
    const W = this.rivers[0], g = W.reduce((b, p, k) => (Math.abs(p[0] - GRAND_X) < Math.abs(W[b][0] - GRAND_X) ? k : b), 0);
    this.grand = { ...this.riverFrame(0, g), half: RIVER_HALF + QUAY + 3 }; // (moved onto a souk in findBridges)
  }

  /** River r's middle at its point k, and the way it runs there (a unit vector). */
  riverFrame(r, k) {
    const L = this.rivers[r], a = L[Math.max(0, k - 4)], b = L[Math.min(L.length - 1, k + 4)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy);
    return { x: L[k][0], y: L[k][1], tx: dx / l, ty: dy / l };
  }

  /**
   * Decide what every house is, and lay out the zones: the landmarks, then each
   * quarter's mosque, then squares, schools and playgrounds wherever they fit. Then the
   * plots: around each zone a ring of them lined up with it, along every souk a row of
   * shops, and along each quay a row of houses facing the river; ordinary houses fill
   * the rest.
   */
  planBlocks() {
    const g = seeds(BLOCK, 1), D = this.districts, n0 = g.sx.length;
    const B = (this.blocks = { size: BLOCK, cells: g.cells, sx: [...g.sx], sy: [...g.sy], alive: new Array(n0).fill(true), group: new Array(n0).fill(-1), parcel: [], kind: new Array(n0).fill(HOUSES) });
    this.use = Array.from({ length: n0 }, (_, id) => pickPlace(ELSEWHERE, hs(id, 15)));
    this.front = new Map(); // plot → the souk or quay it faces: { souk } or { river: side }, and its number there
    this.warps = [];
    this.traceSouks();
    this.findBridges();
    this.warpSouks();
    this.traceSouks(); // (again, as the warps bend them)
    this.warpEnds();
    this.traceSouks(); // (and again, meeting the quays and the garden square on)
    this.placeGates();
    this.settleSouks();
    this.makeFillets();
    this.parkGates();
    const all = (v) => [v, v, v, v];
    this.zones = LANDMARKS.filter((l) => l.w > 0).map((l) => framed({
      x: l.x, y: l.y, w: l.w, h: l.h, look: l.look, landmark: LANDMARKS.indexOf(l),
      plot: PLOT, ring: all(RING), sides: all('plots'), axis: all(false), back: true,
    }));
    // A football ground in a block of its own: a full-size pitch (105 × 68 m, with a metre
    // of grass round it for the goals; smaller, but still within the rules, if there is
    // no room), at the house nearest the south-west of the middle where it fits.
    for (const size of [[107, 70], [102, 66], [97, 62]]) {
      const by = [...Array(n0).keys()].map((id) => [(B.sx[id] - 300) * (B.sx[id] - 300) + (B.sy[id] - 620) * (B.sy[id] - 620), id]);
      const id = by.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, id]) => id).find((id) => this.addZone(id, 'pitch', size));
      if (id !== undefined) { this.use[id] = 'pitch'; break; }
    }
    // A helipad (40 × 40 m) by the east wall, where helicopters come and go without
    // crossing the dense middle: at the house nearest there where it fits.
    {
      const by = [...Array(n0).keys()].map((id) => [(B.sx[id] - 900) * (B.sx[id] - 900) + (B.sy[id] - 480) * (B.sy[id] - 480), id]);
      const id = by.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, id]) => id).find((id) => this.addZone(id, 'helipad', ZONE_SIZE.helipad));
      if (id !== undefined) this.use[id] = 'helipad';
    }
    // A university (120 × 86 m, or a little smaller if there is no room) just north of the
    // Great Mosque, as the old ones grew up beside the mosque that first taught.
    for (const size of [[120, 86], [112, 80], [104, 74]]) {
      const by = [...Array(n0).keys()].map((id) => [(B.sx[id] - 510) * (B.sx[id] - 510) + (B.sy[id] - 170) * (B.sy[id] - 170), id]);
      const id = by.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, id]) => id).find((id) => this.addZone(id, 'university', size));
      if (id !== undefined) { this.use[id] = 'university'; break; }
    }
    // Each quarter's mosque: the house nearest its centre that has room for one.
    this.masjedQuarter = new Map();
    for (let q = 0; q < D.sx.length; q++) {
      if (D.gone[q]) continue;
      const near = [];
      for (let id = 0; id < n0; id++) {
        const d = (B.sx[id] - D.sx[q]) ** 2 + (B.sy[id] - D.sy[q]) ** 2;
        if (d < 110 * 110) near.push([d, id]);
      }
      for (const [, id] of near.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
        if (this.addZone(id, 'masjed')) { this.use[id] = 'masjed'; this.masjedQuarter.set(id, q); break; }
      }
    }
    // Then squares, playgrounds and schools, in the houses (taken in a scrambled order) where they fit.
    const order = [...Array(n0).keys()].sort((a, b) => hs(a, 5) - hs(b, 5) || a - b);
    for (const [look, want] of Object.entries(ZONE_COUNT)) {
      let placed = 0;
      for (const id of order) {
        if (placed === want) break;
        if (ZONE_SIZE[this.use[id]] || !this.addZone(id, look)) continue;
        this.use[id] = look;
        placed++;
      }
    }
    this.zoneById = new Map(this.zones.filter((z) => z.id !== undefined).map((z) => [z.id, z]));
    for (const z of this.zones) z.parcel = this.parcelAt(z.x, z.y);

    // Ordinary houses give way to the plots round the zones and along the souks and quays.
    for (let id = 0; id < n0; id++) {
      const x = B.sx[id], y = B.sy[id];
      if (this.soukDist(x, y) < SOUK_BAND || this.waterDist(x, y) < this.waterBand(this.gardenDist(x, y)) || this.gardenDist(x, y) < GARDEN_BAND) B.alive[id] = false;
      // round a zone, except off a side left open to the old houses (but not right up to its street)
      for (const z of this.zones) if (around(z, x, y) < z.pad && (around(z, x, y) < 8 || z.sides[sideOf(z, x, y)] !== 'open')) B.alive[id] = false;
    }
    const gb = this.grand, placed = [], behind = [];
    let group = 0;
    const push = (x, y, kind, group, pc, use) => {
      const id = B.sx.length;
      B.sx.push(x); B.sy.push(y); B.alive.push(true); B.group.push(group); B.kind.push(kind);
      B.parcel[id] = pc;
      this.use.push(use);
      return id;
    };
    // A plot at (x, y), and where the next plot back would be (gx, gy): that stand-in is
    // never a house, but makes a straight lane behind the row.
    const rowOf = new Map(); // a shop → its row (shops in one row stand closer than other plots may)
    const add = (x, y, table, group = -1, front = null, zone = null, bx = null, by = null, row = null) => {
      if (x < RAMPART + 3 || y < RAMPART + 3 || x > N - RAMPART - 3 || y > N - RAMPART - 3) return -1;
      if ((x - gb.x) * (x - gb.x) + (y - gb.y) * (y - gb.y) < 48 * 48 || this.waterDist(x, y) < 3 || this.gardenDist(x, y) < GARDEN_ROAD + 3) return -1;
      const pc = this.parcelAt(x, y);
      if (this.zones.some((z) => z !== zone && z.parcel === pc && around(z, x, y) < z.pad)) return -1; // another zone's plots are there
      for (const o of placed) {
        const d2 = (B.sx[o] - x) * (B.sx[o] - x) + (B.sy[o] - y) * (B.sy[o] - y);
        if (B.parcel[o] === pc && d2 < (row !== null && rowOf.get(o) === row ? (SHOP_W * SHOP_W) / 2 : 121)) return -1;
      }
      const id = push(x, y, PLOTS, group, pc, pickPlace(table, hs(B.sx.length, 15)));
      if (row !== null) rowOf.set(id, row);
      if (front) this.front.set(id, front);
      placed.push(id);
      if (bx !== null) behind.push([bx, by, id, zone]);
      return id;
    };

    // Round each zone, plots evenly along a rectangle half a plot beyond its street, so the
    // lanes between them meet the street at right angles: on each side separate plots, a
    // row sharing walls, or nothing (the old houses come up to the street); sometimes a
    // lane leads straight out from the middle of a side, lined with more plots. Where a
    // souk or the river passes close, a plot comes in nearer the street.
    const OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (const z of this.zones) {
      const p = z.plot, o = p / 2, table = z.landmark !== undefined ? ON_SOUK : ELSEWHERE;
      const C = [[z.rx0 - o, z.ry0 - o], [z.rx1 + o, z.ry0 - o], [z.rx1 + o, z.ry1 + o], [z.rx0 - o, z.ry1 + o]]; // corners, clockwise
      const plotAt = (x, y, grp) => {
        const ax = Math.max(z.rx0, Math.min(z.rx1, x)), ay = Math.max(z.ry0, Math.min(z.ry1, y));
        for (let t = o; t >= 3; t--) {
          const sx = ax + ((x - ax) * t) / o, sy = ay + ((y - ay) * t) / o;
          if (this.parcelAt(sx, sy) !== z.parcel || this.soukDist(sx, sy) < SOUK_HALF + 2 || this.waterDist(sx, sy) < QUAY + 3 || this.gardenDist(sx, sy) < GARDEN_ROAD + 3) continue;
          const u = (t + p) / o;
          add(sx, sy, table, grp, null, z, z.back ? ax + (x - ax) * u : null, ay + (y - ay) * u);
          return;
        }
      };
      for (let side = 0; side < 4; side++) {
        if (z.sides[side] === 'open') continue;
        const [ax, ay] = C[side], [bx, by] = C[(side + 1) % 4], len = Math.abs(bx - ax) + Math.abs(by - ay);
        let n = Math.max(1, Math.round(len / p));
        if (z.axis[side] && n % 2 === 0) n += len / p > n ? 1 : -1; // an odd number, so a lane runs down the middle
        const rows = z.sides[side] === 'row' && n > 1 ? Math.max(1, Math.round((n - 1) / ROW)) : 0;
        for (let k = 1; k < n; k++) plotAt(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, rows ? group + Math.floor(((k - 1) * rows) / (n - 1)) : -1);
        group += rows;
        if (z.sides[(side + 3) % 4] !== 'open') plotAt(ax, ay, -1); // the corner, where both sides have plots
        if (!z.axis[side] || n < 2) continue;
        // The lane down the middle carries on outwards, between more plots.
        const ux = (bx - ax) / len, uy = (by - ay) / len, [nx, ny] = OUT[side], half = len / n / 2;
        for (let j = 1; j <= APPROACH; j++) {
          for (const sg of [-1, 1]) {
            const x = (ax + bx) / 2 + ux * half * sg + nx * p * j, y = (ay + by) / 2 + uy * half * sg + ny * p * j;
            if (add(x, y, ELSEWHERE, -1, null, z) < 0) continue;
            for (let g = 0; g < n0; g++) if ((B.sx[g] - x) * (B.sx[g] - x) + (B.sy[g] - y) * (B.sy[g] - y) < p * p) B.alive[g] = false;
          }
        }
      }
    }

    // Along both sides of every souk, a row of shops: their fronts on the souk, an alley
    // every few shops, and one at each corner where souks meet. The row is laid out on
    // each quarter's cell shrunk by half a plot, then unbent onto the wall.
    const o = SOUK_HALF + SOUK_PLOT / 2, q = {}, f = {}, h = {};
    for (let i = 0; i < D.sx.length; i++) {
      if (D.gone[i]) continue;
      const poly = cellOf(D, i, o), deep = cellOf(D, i, o + SOUK_PLOT);
      for (let j = 0; j < poly.length; j++) {
        const a = poly[j], b = poly[(j + 1) % poly.length], prev = poly[(j + poly.length - 1) % poly.length];
        if (a.k < 0) continue;
        const gone = this.absorbed.get(pairKey(i, a.k));
        const ok = (x, y) => gone !== 'all' && this.parcelAt(x, y) >> 1 === this.joined(i, this.inBand(x, y)) && this.waterDist(x, y) >= QUAY + 2 + SOUK_PLOT / 2
          && this.gardenDist(x, y) >= GARDEN_ROAD + 2 + SOUK_PLOT / 2 && !(gone && this.inBand(x, y, SOUK_PLOT / 2))
          && !this.fillets.some((fl) => this.inBend(fl, x, y) > fl.R - SOUK_PLOT); // (not along the corner a bend cuts off)
        if (prev.k >= 0) { // a corner between two souks
          this.wallOf(a.x, a.y, q);
          const c = deep.findIndex((d, n) => d.k === a.k && deep[(n + deep.length - 1) % deep.length].k === prev.k);
          if (c >= 0) this.wallOf(deep[c].x, deep[c].y, h);
          if (ok(q.x, q.y)) add(q.x, q.y, ON_SOUK, -1, null, null, c >= 0 ? h.x : null, h.y);
        }
        // Points along this side, each `o` from the souk on the wall (the bend stretches distances a little).
        const dx = D.sx[a.k] - D.sx[i], dy = D.sy[a.k] - D.sy[i], dl = Math.sqrt(dx * dx + dy * dy), ux = (dx / dl) * o, uy = (dy / dl) * o;
        const steps = Math.max(1, Math.ceil(Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y))));
        const line = [];
        let len = 0;
        for (let s = 0; s <= steps; s++) {
          const bx = a.x + ((b.x - a.x) * s) / steps, by = a.y + ((b.y - a.y) * s) / steps;
          this.wallOf(bx, by, q); this.wallOf(bx + ux, by + uy, f);
          const rx = q.x - f.x, ry = q.y - f.y, r = Math.sqrt(rx * rx + ry * ry);
          const px = f.x + (rx * o) / r, py = f.y + (ry * o) / r;
          if (s) { const [lx, ly] = line[s - 1]; len += Math.sqrt((px - lx) * (px - lx) + (py - ly) * (py - ly)); }
          line.push([px, py, len, (rx * SOUK_PLOT) / r, (ry * SOUK_PLOT) / r]);
        }
        const shops = Math.round(len / SHOP_W);
        if (shops < 2) continue;
        const rows = Math.max(1, Math.round((shops - 1) / SOUK_ROW)), g0 = group, row = pairKey(i, a.k);
        group += rows;
        for (let k = 1, s = 0; k < shops; k++) {
          const at = (len * k) / shops;
          while (s < line.length - 2 && line[s + 1][2] < at) s++;
          const [x0, y0, l0, bx, by] = line[s], [x1, y1, l1] = line[s + 1], t = l1 > l0 ? (at - l0) / (l1 - l0) : 0;
          const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
          if (ok(x, y)) add(x, y, ON_SOUK, g0 + Math.floor(((k - 1) * rows) / (shops - 1)), { souk: pairKey(i, a.k), nx: bx / SOUK_PLOT, ny: by / SOUK_PLOT }, null, x + bx, y + by, row);
        }
      }
    }

    // Along each bend, its own rows of shops, inside it and outside, square to it.
    this.fillets.forEach((fl, n) => {
      for (const side of [-1, 1]) {
        const pts = this.arc(fl, fl.R + side * o, SHOP_W), rows = Math.max(1, Math.round((pts.length - 1) / SOUK_ROW)), g0 = group;
        group += rows;
        pts.forEach(([x, y, ux, uy], k) => {
          if (!k || k === pts.length - 1 || this.waterDist(x, y) < QUAY + 2 + SOUK_PLOT / 2 || this.gardenDist(x, y) < GARDEN_ROAD + 2 + SOUK_PLOT / 2) return;
          add(x, y, ON_SOUK, g0 + Math.floor((k * rows) / pts.length), { souk: fl.key, nx: ux * side, ny: uy * side }, null, x + ux * side * SOUK_PLOT, y + uy * side * SOUK_PLOT, -1 - n * 2 - (side + 1) / 2);
        });
      }
    });

    // Along the road round the green garden, and along each quay, a row of houses facing
    // it, with an alley every few houses: laid along the line half a plot out (where the
    // distance from the garden, or the water, is that). Round the garden, more rows
    // behind, each a plot further out along the same line square to its edge, so its
    // outline shapes the blocks: lanes between the rows follow it and the alleys run
    // straight out across them. The last row's stand-ins are a plot further out still.
    const rowAlong = (field, level, plot, keep, front, rows = 1, most = rows) => { // (rows: a number, or one for each point (x, y), up to most)
      for (const line of contours(field, level, keep)) {
        let len = 0;
        const at = [0];
        for (let k = 1; k < line.length; k++) { const dx = line[k][0] - line[k - 1][0], dy = line[k][1] - line[k - 1][1]; at.push((len += Math.sqrt(dx * dx + dy * dy))); }
        const homes = Math.floor(len / plot), chunks = Math.ceil(homes / ROW);
        for (let h = 0, k = 0; h < homes; h++) {
          const want = ((h + 0.5) * len) / homes;
          while (k < line.length - 2 && at[k + 1] < want) k++;
          const t = at[k + 1] > at[k] ? (want - at[k]) / (at[k + 1] - at[k]) : 0;
          const x = line[k][0] + (line[k + 1][0] - line[k][0]) * t, y = line[k][1] + (line[k + 1][1] - line[k][1]) * t;
          // outwards: square to the line (its way over a few points), on the side up the field,
          // so each row behind stands square behind the one in front
          let a2 = k, b2 = k + 1; // (the line steps a pixel at a time: its way over about 12 px each side)
          while (a2 > 0 && at[k] - at[a2] < 12) a2--;
          while (b2 < line.length - 1 && at[b2] - at[k] < 12) b2++;
          const [ax, ay] = line[a2], [bx, by] = line[b2];
          const tl = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) || 1;
          let nx = -(by - ay) / tl, ny = (bx - ax) / tl;
          if (this.fieldAt(field, x + nx * 3, y + ny * 3) < this.fieldAt(field, x - nx * 3, y - ny * 3)) { nx = -nx; ny = -ny; }
          const ux = nx * plot, uy = ny * plot;
          const n = typeof rows === 'function' ? rows(x, y) : rows;
          for (let r = 0; r < n; r++) {
            const rx = x + ux * r, ry = y + uy * r;
            // (stop where the row would bend round a corner of the outline, or reach a souk)
            if (r && (Math.abs(this.fieldAt(field, rx, ry) - level - plot * r) > plot * 0.4 || this.soukDist(rx, ry) < SOUK_HALF + 2 + plot / 2)) break;
            const last = r === n - 1;
            add(rx, ry, RIVERSIDE, group + r * chunks + Math.floor(h / ROW), r ? null : front(x, y), null, last ? rx + ux : null, ry + uy);
          }
        }
        group += most * chunks;
      }
    };
    const inside = (x, y) => x > RAMPART + 4 && y > RAMPART + 4 && x < N - RAMPART - 4 && y < N - RAMPART - 4;
    rowAlong(this.toGarden, GARDEN_ROAD + GARDEN_PLOT / 2, GARDEN_PLOT, (x, y) => inside(x, y) && this.waterDist(x, y) > QUAY + 4, () => ({ ring: TN_LM }), GARDEN_ROWS);
    // (and across the garden's sea from it, its waterfront: rows following the shore, not the garden)
    rowAlong(this.toWater, QUAY + RIVER_PLOT / 2, RIVER_PLOT, (x, y) => inside(x, y) && this.gardenDist(x, y) > SEA_W + QUAY + 4,
      (x, y) => ({ river: this.side[Math.floor(y) * N + Math.floor(x)] }), (x, y) => (this.gardenDist(x, y) < SEA_REACH ? SEA_ROWS : 1), SEA_ROWS);

    // Car parks: a row of shops on a souk given over to parking, so cars come in off the main
    // road and stop there, near where people arrive: just inside the gates, and by the
    // football ground, the green garden, the Great Mosque and the grand market.
    const rowsOn = new Map(); // a row of shops → its plots
    for (const [id, fr] of this.front) if (fr.souk !== undefined && B.group[id] >= 0) (rowsOn.get(B.group[id]) || rowsOn.set(B.group[id], []).get(B.group[id])).push(id);
    const lots = [];
    const wanted = [...this.gates.map((g) => (g.side === 0 ? [g.at, 60] : g.side === 1 ? [N - 60, g.at] : g.side === 2 ? [g.at, N - 60] : [60, g.at])),
      ...this.zones.filter((z) => ['pitch', 'helipad', 'university'].includes(z.look)).map((z) => [z.x, z.y]), [440, 560], [520, 770], [508, 313], [330, 770]];
    for (const [tx, ty] of wanted) {
      let best = null;
      for (const [, ids] of rowsOn) {
        if (ids.length < 2) continue;
        const cx = ids.reduce((s2, id) => s2 + B.sx[id], 0) / ids.length, cy = ids.reduce((s2, id) => s2 + B.sy[id], 0) / ids.length, d = (cx - tx) * (cx - tx) + (cy - ty) * (cy - ty);
        if (d < 140 * 140 && !lots.some(([lx, ly]) => (lx - cx) * (lx - cx) + (ly - cy) * (ly - cy) < 160 * 160) && (!best || d < best[0])) best = [d, ids, cx, cy];
      }
      if (best) { lots.push([best[2], best[3]]); for (const id of best[1]) this.use[id] = 'parking'; }
    }

    // Number the shops along each souk and the houses along each quay: odd on one side, even on the other.
    const sides = new Map();
    for (const [id, fr] of this.front) {
      const k = fr.souk ?? (fr.ring !== undefined ? -3 : -1 - fr.river), list = sides.get(k) || [];
      sides.set(k, list);
      list.push(id);
    }
    for (const [k, list] of sides) {
      const line = this.soukLines.get(k), [x0, y0] = line ? line[0] : [0, 0], [x1, y1] = line ? line[line.length - 1] : [1, 0];
      const along = (id) => (line ? (B.sx[id] - x0) * (x1 - x0) + (B.sy[id] - y0) * (y1 - y0) : id);
      for (const side of [0, 1]) {
        // a souk's sides are its two quarters (the lower-numbered one odd); a quay's, its bank
        const mine = list.filter((id) => (k < 0 ? side === 0 : (B.parcel[id] >> 1) === Math.floor(k / ID) === (side === 0)));
        // (the garden street has houses on one side only: 1, 2, 3…)
        mine.sort((a, b) => along(a) - along(b) || a - b).forEach((id, n) => { this.front.get(id).num = k === -3 ? n + 1 : 2 * n + 1 + (k < 0 ? -1 - k : side); });
      }
    }

    // The stand-ins behind the plots: only where ordinary houses lie behind (elsewhere
    // the plots run back to the next row), and not where another plot, or another zone's, is.
    for (let id = 0; id < n0; id++) if (B.alive[id]) B.parcel[id] = this.parcelAt(B.sx[id], B.sy[id]);
    const d2 = (o, x, y) => (B.sx[o] - x) * (B.sx[o] - x) + (B.sy[o] - y) * (B.sy[o] - y);
    for (const [x, y, id, zone] of behind) {
      const pc = this.parcelAt(x, y);
      if (pc !== B.parcel[id] || this.zones.some((z) => z !== zone && z.parcel === pc && around(z, x, y) < z.pad)) continue;
      if (placed.some((o) => o !== id && B.parcel[o] === pc && !(rowOf.has(id) && rowOf.get(o) === rowOf.get(id)) && d2(o, x, y) < 225)) continue;
      let houses = false;
      for (let o = 0; o < n0 && !houses; o++) houses = B.alive[o] && B.parcel[o] === pc && d2(o, x, y) < BLOCK * BLOCK;
      if (houses) push(x, y, BEHIND, B.group[id], pc, 'dar');
    }
    // The old houses: each block between the lanes holds several courtyard houses sharing
    // party walls, about HOME apart (the inner ones reached by the block's own passage), laid
    // out where build() looks for them, at the bent position. A garden stays whole.
    bucket(B);
    const homes = new Map(), wb = {}, nb = {};
    for (let gy = 0; gy * HOME < N; gy++) {
      for (let gx = 0; gx * HOME < N; gx++) {
        const x = (gx + 0.5 + (hs(gx, gy, 81) * K - 0.5) * 0.6) * HOME, y = (gy + 0.5 + (hs(gx, gy, 82) * K - 0.5) * 0.6) * HOME;
        if (x < RAMPART + 4 || y < RAMPART + 4 || x > N - RAMPART - 4 || y > N - RAMPART - 4) continue;
        if (this.soukDist(x, y) < SOUK_BAND || this.waterDist(x, y) < this.waterBand(this.gardenDist(x, y)) || this.gardenDist(x, y) < GARDEN_BAND || this.zones.some((z) => around(z, x, y) < z.pad)) continue;
        const pc = this.parcelAt(x, y);
        bend(x, y, BEND_LANES, wb);
        const o = nearestB(B, wb.x, wb.y, nb, pc, 1 << HOUSES, 2).i1;
        if (o < 0 || o >= n0 || ZONE_SIZE[this.use[o]] || this.use[o] === 'jnina') continue;
        (homes.get(o) || homes.set(o, []).get(o)).push([wb.x, wb.y, pc]);
      }
    }
    for (const [id, list] of [...homes].sort((a, b) => a[0] - b[0])) {
      if (list.length < 2) continue;
      B.alive[id] = false;
      list.forEach(([x, y, pc], k) => push(x, y, HOUSES, group, pc, k ? pickPlace(ELSEWHERE, hs(B.sx.length, 15)) : this.use[id]));
      group++;
    }
    // A public fountain (sabil) where three souks meet, in a little round square: not where
    // a souk has given way, nor by the water, the garden, a zone or the wall.
    this.sabils = [...this.junctions.values()].filter(({ x, y, souks }) => x > 30 && y > 30 && x < N - 30 && y < N - 30
      && souks.every((k) => !this.absorbed.has(k)) && this.waterDist(x, y) > RIVER_BAND && this.gardenDist(x, y) > GARDEN_BAND
      && !this.zones.some((z) => around(z, x, y) < SABIL_R + 2)).sort((a, b) => a.y - b.y || a.x - b.x)
      .filter((f, n, all) => !all.slice(0, n).some((g) => (g.x - f.x) * (g.x - f.x) + (g.y - f.y) * (g.y - f.y) < 40 * 40)) // one where souks meet close together
      .slice(0, WORDS.length);
    this.sabilMap = new Uint8Array(N * N);
    this.sabils.forEach((f, n) => {
      for (let y = Math.floor(f.y - SABIL_R); y <= Math.ceil(f.y + SABIL_R); y++) {
        for (let x = Math.floor(f.x - SABIL_R); x <= Math.ceil(f.x + SABIL_R); x++) if (near(x + 0.5 - f.x, y + 0.5 - f.y, SABIL_R)) this.sabilMap[y * N + x] = n + 1;
      }
    });
    if (B.sx.length >= OPEN) throw new Error('Medina: too many house seeds');
    for (let id = 0; id < n0; id++) B.parcel[id] = this.parcelAt(B.sx[id], B.sy[id]);
    // A lane is named after the two rows (or houses) it runs between: each row by its first plot.
    const first = new Map();
    B.rep = B.sx.map((_, id) => {
      if (B.group[id] < 0) return id;
      const k = B.group[id] * 4 + B.kind[id];
      if (!first.has(k)) first.set(k, id);
      return first.get(k);
    });
    bucket(B);

    // Which zones are near each part of the wall (for fadeAt() and zoneAt()).
    const tw = N / FADE_TILE;
    this.tiles = Array.from({ length: tw * tw }, () => []);
    for (const z of this.zones) {
      const r = z.reach + FADE;
      const tx0 = Math.max(0, Math.floor((z.rx0 - r) / FADE_TILE)), tx1 = Math.min(tw - 1, Math.floor((z.rx1 + r) / FADE_TILE));
      const ty0 = Math.max(0, Math.floor((z.ry0 - r) / FADE_TILE)), ty1 = Math.min(tw - 1, Math.floor((z.ry1 + r) / FADE_TILE));
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) this.tiles[ty * tw + tx].push(z);
    }
  }

  /** Each souk's centre line on the wall (a side of two quarters' cells, unbent), a point every pixel or so. */
  traceSouks() {
    const D = this.districts, pt = {};
    this.soukLines = new Map(); // souk → [[x, y], …]
    // A souk running alongside the green garden, close by on its land side, gives way to its
    // road: the two quarters either side are one block in the rows round the garden, or
    // (if much of the souk runs alongside) one quarter (see joined()). Which, is settled once
    // the bridges are found (see settleSouks).
    this.absorbed = new Map(); // souk → 'band' or 'all'
    for (let i = 0; i < D.sx.length; i++) {
      if (D.gone[i]) continue;
      const poly = cellOf(D, i, 0);
      for (let j = 0; j < poly.length; j++) {
        const a = poly[j], b = poly[(j + 1) % poly.length];
        if (a.k <= i) continue; // each souk once, and nothing along the frame
        const steps = Math.max(1, Math.ceil(Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y))));
        const line = [];
        for (let s = 0; s <= steps; s++) {
          this.wallOf(a.x + ((b.x - a.x) * s) / steps, a.y + ((b.y - a.y) * s) / steps, pt);
          if (pt.x < -40 || pt.y < -40 || pt.x > N + 40 || pt.y > N + 40) continue;
          line.push([pt.x, pt.y]);
        }
        if (line.length < 2) continue;
        // Alongside the garden (within its rows, on its own bank) or the river (within the
        // houses on its quay), within about 35° of the edge's direction.
        const parallel = (f, s) => {
          const [x, y] = line[s], dx = x - line[s - 1][0], dy = y - line[s - 1][1];
          const gx = this.fieldAt(f, x + 1.5, y) - this.fieldAt(f, x - 1.5, y), gy = this.fieldAt(f, x, y + 1.5) - this.fieldAt(f, x, y - 1.5);
          const l = Math.sqrt((dx * dx + dy * dy) * (gx * gx + gy * gy));
          return l > 0 && Math.abs(dx * gx + dy * gy) < 0.57 * l;
        };
        let along = 0, out = 0;
        for (let s = 1; s < line.length; s++) {
          const [x, y] = line[s], d = this.gardenDist(x, y), w = this.waterDist(x, y);
          if (x >= 0 && y >= 0 && x < N && y < N && d > 0) out++;
          if (d > 0 && d < GARDEN_BAND && w > QUAY + 4 && this.fieldAt(this.side, x, y) === this.gardenSide && parallel(this.toGarden, s)) along++;
          else if (d >= GARDEN_BAND && w > QUAY + 1 && w < RIVER_BAND && parallel(this.toWater, s)) along++;
        }
        const key = pairKey(i, a.k), gone = along < 12 ? null : along >= 0.35 * out ? 'all' : 'band';
        if (gone) this.absorbed.set(key, gone);
        this.soukLines.set(key, line);
      }
    }
    // Where three souks meet (a corner of three quarters' cells), on the wall.
    this.junctions = new Map();
    for (let i = 0; i < D.sx.length; i++) {
      if (D.gone[i]) continue;
      const poly = cellOf(D, i, 0);
      poly.forEach((a, j) => {
        const prev = poly[(j + poly.length - 1) % poly.length];
        if (a.k < 0 || prev.k < 0) return;
        const key = [i, a.k, prev.k].sort((u, v) => u - v).join(',');
        if (!this.junctions.has(key)) { this.wallOf(a.x, a.y, pt); this.junctions.set(key, { x: pt.x, y: pt.y, souks: [pairKey(i, a.k), pairKey(i, prev.k), pairKey(a.k, prev.k)] }); }
      });
    }
  }

  /** How far from the water the rows of houses along it reach, where a point is `toG` from the green garden. */
  waterBand(toG) { return toG < SEA_REACH ? SEA_BAND : RIVER_BAND; }

  /** Whether (x, y) is among the rows of houses round the green garden or along a quay (plus `margin`). */
  inBand(x, y, margin = 0) { return this.gardenDist(x, y) < GARDEN_BAND + margin || this.waterDist(x, y) < RIVER_BAND + margin; }

  /** The quarter q is joined to where a souk gave way to the garden or the river (in those rows if `band`, also where only there). */
  joined(q, band) {
    const J = band ? this.joinedBand : this.joinedAll;
    while (J[q] !== q) q = J[q];
    return q;
  }

  /**
   * The souk at a pixel whose nearest quarters are D (see nearest()), or -1: between the two
   * nearest, or, where those two are one (their souk gave way), between them and the next
   * nearest, so the souks meet the joined quarter's edge squarely rather than narrowing to
   * a point where the one that gave way would have been.
   */
  soukHere(D, band, px, py) {
    const Q = this.districts, off = (j, dj) => { // how far the pixel is from the border between quarter D.i1 and quarter j
      const dx = Q.sx[j] - Q.sx[D.i1], dy = Q.sy[j] - Q.sy[D.i1];
      return (dj * dj - D.d1 * D.d1) / (2 * Math.sqrt(dx * dx + dy * dy));
    };
    let k = -1;
    if (!this.soukGone(D.i1, D.i2, band)) k = off(D.i2, D.d2) < SOUK_W / 2 ? pairKey(D.i1, D.i2) : -1;
    else if (D.i3 >= 0 && off(D.i3, D.d3) < SOUK_W / 2) {
      for (const o of [D.i1, D.i2]) { const j = pairKey(o, D.i3); if (this.soukLines.has(j) && !this.soukGone(o, D.i3, band)) { k = j; break; } }
    }
    // where two souks join in a bend (see makeFillets): the bend, and not their old corner
    for (const f of this.fillets || []) {
      const r = this.inBend(f, px, py);
      if (r < 0) continue;
      if (Math.abs(r - f.R) < SOUK_W / 2) return f.key;
      if (r > f.R && (k === f.key || k === f.key2)) return -1;
    }
    return k;
  }

  /** How far (x, y) is from the middle of bend f, if it is in the bend's sector, facing its old corner (else -1). */
  inBend(f, x, y) {
    const wx = x - f.x, wy = y - f.y;
    if (wx * wx + wy * wy > f.reach * f.reach || wx * f.bx + wy * f.by < 0) return -1;
    const c1 = f.a1x * wy - f.a1y * wx, c2 = wx * f.a2y - wy * f.a2x; // (between its two tangent points, as seen from its middle)
    if (c1 * f.turn < 0 || c2 * f.turn < 0) return -1;
    return Math.sqrt(wx * wx + wy * wy);
  }

  /** The quarter a pixel (souk-space nearest D, wall point x, y) belongs to: its nearest, unless a bend has cut that quarter's corner off. */
  quarterHere(D, x, y) {
    for (const f of this.fillets || []) if (D.i1 === f.inner && this.inBend(f, x, y) > f.R) return f.outer;
    return D.i1;
  }

  /** Whether the souk between quarters a and b has given way (at a pixel in those rows if `band`). */
  soukGone(a, b, band) {
    const g = this.absorbed.get(pairKey(a, b));
    return g === 'all' || (g === 'band' && band);
  }

  /** How far (x, y) is from the middle of the nearest souk (up to about 50 px; Infinity if further). */
  soukDist(x, y) {
    const tw = Math.ceil(N / SOUK_TILE) + 6, tx = Math.floor(x / SOUK_TILE) + 3, ty = Math.floor(y / SOUK_TILE) + 3;
    let e = Infinity;
    for (let j = Math.max(0, ty - 3); j <= Math.min(tw - 1, ty + 3); j++) {
      for (let i = Math.max(0, tx - 3); i <= Math.min(tw - 1, tx + 3); i++) {
        for (const [px, py] of this.soukTiles[j * tw + i]) e = Math.min(e, (px - x) * (px - x) + (py - y) * (py - y));
      }
    }
    return Math.sqrt(e);
  }

  /** A per-pixel field's value at (x, y). */
  fieldAt(f, x, y) { return f[Math.max(0, Math.min(N - 1, Math.floor(y))) * N + Math.max(0, Math.min(N - 1, Math.floor(x)))]; }

  /** How far (x, y) is from the water (0 in it). */
  waterDist(x, y) { return this.toWater[Math.max(0, Math.min(N - 1, Math.floor(y))) * N + Math.max(0, Math.min(N - 1, Math.floor(x)))]; }

  /** How far (x, y) is from the green garden (0 in it). */
  gardenDist(x, y) { return this.toGarden[Math.max(0, Math.min(N - 1, Math.floor(y))) * N + Math.max(0, Math.min(N - 1, Math.floor(x)))]; }

  /** The parcel (x, y) is in: its quarter, and which bank. No house spans two. */
  parcelAt(x, y) {
    const w = this.soukSpace(x, y, {});
    return this.joined(this.quarterHere(nearest(this.districts, w.x, w.y, {}), x, y), this.inBand(x, y)) * 2 + this.side[Math.max(0, Math.min(N - 1, Math.floor(y))) * N + Math.max(0, Math.min(N - 1, Math.floor(x)))];
  }

  /**
   * Where a souk crosses the river, a bridge straight across it: one for souks that cross
   * close together, one per souk, and none beside the grand bridge or the rampart. Souks
   * meeting the garden's sea end at the quay; on both banks the quays lead to the bridges.
   */
  findBridges() {
    const cross = [], used = new Set();
    for (const [key, line] of this.soukLines) {
      if (this.absorbed.has(key)) continue;
      let from = -1; // where the souk went into the water
      for (let s = 0; s < line.length; s++) {
        const [x, y] = line[s], wet = x >= 0 && y >= 0 && x < N && y < N && this.water[Math.floor(y) * N + Math.floor(x)];
        if (wet && from < 0) from = s;
        if (wet || from < 0) continue;
        const [ax, ay] = line[Math.max(0, from - 1)], mid = line[Math.floor((from + s) / 2)];
        from = -1;
        // across the river from bank to bank (not along it, nor into the garden or its sea)
        if (this.water[Math.floor(mid[1]) * N + Math.floor(mid[0])] !== 1 || this.gardenDist(ax, ay) < 8 || this.gardenDist(x, y) < 8) continue;
        if (Math.sqrt((x - ax) * (x - ax) + (y - ay) * (y - ay)) > 4 * RIVER_HALF) continue;
        if (mid[0] < 20 || mid[0] > N - 20) continue;
        cross.push({ x: mid[0], y: mid[1], key, a: [ax, ay], b: [x, y] });
      }
    }
    // The grand bridge carries the souk that crosses the west river nearest GRAND_X (if one
    // does, within 100 px), so the souk runs on to it and on from it; no other bridge beside it.
    const W = this.rivers[0], onWest = (c) => W.some(([x, y]) => (x - c.x) * (x - c.x) + (y - c.y) * (y - c.y) < RIVER_HALF * RIVER_HALF);
    const main = cross.filter((c) => onWest(c) && Math.abs(c.x - GRAND_X) < 100).sort((a, b) => Math.abs(a.x - GRAND_X) - Math.abs(b.x - GRAND_X) || a.key - b.key)[0];
    // A bridge crosses square on, from the point of the river's middle nearest where its souk
    // crosses; the souks bend to meet it (see warpSouks).
    const deck = (c) => {
      let best = [0, 0, Infinity];
      this.rivers.forEach((L, r) => L.forEach(([x, y], k) => { const d = (x - c.x) * (x - c.x) + (y - c.y) * (y - c.y); if (d < best[2]) best = [r, k, d]; }));
      return { ...this.riverFrame(best[0], best[1]), half: RIVER_HALF + QUAY + 3 };
    };
    if (main) this.grand = deck(main);
    this.grandKey = main ? main.key : -1;
    const g = this.grand;
    for (let n = cross.length - 1; n >= 0; n--) if ((cross[n].x - g.x) * (cross[n].x - g.x) + (cross[n].y - g.y) * (cross[n].y - g.y) < 45 * 45) cross.splice(n, 1);
    cross.sort((a, b) => a.x - b.x || a.y - b.y || a.key - b.key);
    const groups = [];
    for (const c of cross) {
      const last = groups.find((l) => (c.x - l[0].x) * (c.x - l[0].x) + (c.y - l[0].y) * (c.y - l[0].y) < 40 * 40);
      if (last) last.push(c); else groups.push([c]);
    }
    this.bridges = [];
    for (const list of groups) {
      const c = list.find((x) => !used.has(x.key));
      if (!c) continue;
      used.add(c.key);
      this.bridges.push({ ...deck(c), key: c.key });
    }
  }

  /**
   * Bend the souks to meet the bridges and each other, by warping the space they are laid
   * out in near each (see soukSpace):
   *  - round each bridge, so that within R0 of its middle a souk on either bank runs
   *    straight along the deck's line, square across the river, easing back to its own way
   *    by R1;
   *  - where souks meet in the water or the garden, so they meet on the land beside it
   *    instead of each stopping at the shore.
   */
  warpSouks() {
    const warps = [], kept = (k) => this.soukLines.has(k) && !this.absorbed.has(k);
    this.bends = [];
    const heads = [...this.bridges, this.grand];
    for (const b of heads) {
      const nx = -b.ty, ny = b.tx, R0 = b.half + 6, sides = [];
      for (const sg of [1, -1]) { // the souk reaching the quay on this bank, and its way from it
        let best = null;
        for (const [key, line] of this.soukLines) {
          if (!kept(key)) continue;
          for (let k = 0; k < line.length; k++) {
            const [x, y] = line[k], w = x >= 0 && y >= 0 && x < N && y < N ? this.waterDist(x, y) : 0, d2 = (x - b.x) * (x - b.x) + (y - b.y) * (y - b.y);
            if (w > QUAY && w < QUAY + 3 && ((x - b.x) * nx + (y - b.y) * ny) * sg > 0 && d2 < 45 * 45 && (!best || d2 < best.d2)) best = { line, k, d2 };
          }
        }
        if (!best) { sides.push(null); continue; }
        const [lx, ly] = best.line[best.k];
        let far = null; // a point of the souk about 50 px from the bridge, on this bank
        for (const [x, y] of best.line) {
          const d = Math.sqrt((x - b.x) * (x - b.x) + (y - b.y) * (y - b.y));
          if (((x - b.x) * nx + (y - b.y) * ny) * sg > 0 && (!far || Math.abs(d - 50) < far.e)) far = { x, y, e: Math.abs(d - 50) };
        }
        const ex0 = far.x - lx, ey0 = far.y - ly, el = Math.sqrt(ex0 * ex0 + ey0 * ey0), ex = ex0 / el, ey = ey0 / el; // away from the river
        const en = ex * nx + ey * ny;
        if (!el || Math.abs(en) < 0.3) { sides.push(null); continue; } // (running along the river: no souk to meet)
        const lam = -((lx - b.x) * nx + (ly - b.y) * ny) / en; // where its line meets the river's middle line
        const s = -ey * b.tx + ex * b.ty < 0 ? -1 : 1; // (across it, the same way round as along the river)
        sides.push({ x: lx + ex * lam, y: ly + ey * lam, ex, ey, px: -ey * s, py: ex * s });
      }
      warps.push({ x: b.x, y: b.y, tx: b.tx, ty: b.ty, nx, ny, R0, R1: R0 + 40, sides });
    }
    const ashore = (k, j) => { // the souk's way from junction j, if it carries on over land
      const line = this.soukLines.get(k), from = (line[0][0] - j.x) ** 2 + (line[0][1] - j.y) ** 2 < (line[line.length - 1][0] - j.x) ** 2 + (line[line.length - 1][1] - j.y) ** 2;
      const [x, y] = from ? line[Math.min(line.length - 1, 80)] : line[Math.max(0, line.length - 81)];
      return this.waterDist(x, y) > QUAY + 2 && this.gardenDist(x, y) > GARDEN_ROAD + 2;
    };
    for (const j of this.junctions.values()) {
      const ks = j.souks.filter((k) => kept(k) && ashore(k, j));
      if (ks.length < 2 || !(this.waterDist(j.x, j.y) <= QUAY + 2 || this.gardenDist(j.x, j.y) <= GARDEN_ROAD + 2)) continue;
      if (heads.some((b) => (b.x - j.x) * (b.x - j.x) + (b.y - j.y) * (b.y - j.y) < 70 * 70)) continue;
      this.bends.push({ x: j.x, y: j.y, souks: ks }); // (joined on the land by a bend: see makeFillets)
    }
    this.warps = warps;
  }

  /**
   * Where a souk comes down to the water's edge or the green garden's alley (not over a
   * bridge), bend its last stretch to meet that road square on, so it ends there in a T
   * instead of pointing on across the water or into the garden: within R0 of where it meets
   * the edge it runs straight in, easing back to its own way by R1. Laid out on the souks
   * as the other warps leave them, so put before those.
   */
  warpEnds() {
    const ends = [], heads = [...this.bridges, this.grand];
    const land = ([x, y]) => x >= 0 && y >= 0 && x < N && y < N && this.waterDist(x, y) > QUAY + 3 && this.gardenDist(x, y) > GARDEN_ROAD + 3; // (a souk ending a few px short of the edge meets it)
    for (const [key, line] of [...this.soukLines].sort((a, b) => a[0] - b[0])) {
      if (this.absorbed.has(key)) continue;
      for (const pts of [line, line.slice().reverse()]) {
        for (let s = 1; s < pts.length; s++) {
          const [cx, cy] = pts[s];
          if (!land(pts[s - 1]) || land(pts[s]) || cx < 0 || cy < 0 || cx >= N || cy >= N) continue; // (from the land onto the edge, not off the wall)
          const [ex, ey] = pts[s], near = (p, r) => (p.x - ex) * (p.x - ex) + (p.y - ey) * (p.y - ey) < r * r;
          if (heads.some((b) => near(b, 45)) || ends.some((w) => near(w, 25)) || this.bends.some((b) => near(b, 90))) continue;
          const f = this.waterDist(ex, ey) <= QUAY + 3 ? this.toWater : this.toGarden; // (the edge it meets)
          let nx = this.fieldAt(f, ex + 4, ey) - this.fieldAt(f, ex - 4, ey), ny = this.fieldAt(f, ex, ey + 4) - this.fieldAt(f, ex, ey - 4);
          const nl = Math.sqrt(nx * nx + ny * ny);
          if (!nl) continue;
          nx /= nl; ny /= nl; // into the land
          let far = null; // its way back from the edge: to a point about 45 px up it
          for (let k = s - 1; k >= 0; k--) { const d = Math.sqrt((pts[k][0] - ex) ** 2 + (pts[k][1] - ey) ** 2); far = pts[k]; if (d >= 45) break; }
          const fx = far[0] - ex, fy = far[1] - ey, fl = Math.sqrt(fx * fx + fy * fy) || 1, cos = (fx * nx + fy * ny) / fl;
          if (fl < 30 || cos > 0.98 || cos < 0.2) continue; // (barely on the land; square on already; or running along it)
          const sg = (-fy * -ny + fx * nx) / fl < 0 ? -1 : 1; // (across the souk, the same way round as along the edge)
          ends.push({ x: ex, y: ey, nx, ny, tx: -ny, ty: nx, end: [fx / fl, fy / fl], across: [(-fy / fl) * sg, (fx / fl) * sg], R0: 12, R1: 50 });
        }
      }
    }
    this.warps = [...ends, ...this.warps];
  }

  /** (x, y) moved by the warps of warpSouks (into out). */
  warp(x, y, out) {
    for (const w of this.warps) {
      const dx = x - w.x, dy = y - w.y, e = dx * dx + dy * dy;
      if (e >= w.R1 * w.R1) continue;
      const r = Math.sqrt(e), k = r <= w.R0 ? 1 : smooth(1 - (r - w.R0) / (w.R1 - w.R0));
      let ax, ay;
      if (w.to) { ax = x + w.to[0]; ay = y + w.to[1]; } // as if from where the junction was
      else if (w.end) { // as if along its souk, on the land side of the edge it meets
        const c = dx * w.nx + dy * w.ny;
        if (c < 0) continue;
        const a = dx * w.tx + dy * w.ty;
        ax = w.x + a * w.across[0] + c * w.end[0]; ay = w.y + a * w.across[1] + c * w.end[1];
      }
      else { // as if along its souk
        const c = dx * w.nx + dy * w.ny, sd = w.sides[c >= 0 ? 0 : 1];
        if (!sd) continue;
        const a = dx * w.tx + dy * w.ty, ac = Math.abs(c);
        ax = sd.x + a * sd.px + ac * sd.ex; ay = sd.y + a * sd.py + ac * sd.ey; // (its width laid square across the souk, so it keeps it)
      }
      x += k * (ax - x); y += k * (ay - y);
    }
    out.x = x; out.y = y;
    return out;
  }

  /** Where (x, y) on the wall is in the space the souks are laid out in: warped, then bent. */
  soukSpace(x, y, out) {
    this.warp(x, y, out);
    return bend(out.x, out.y, BEND_SOUKS, out);
  }

  /** The point on the wall that soukSpace() takes to (x, y) (into out). */
  wallOf(x, y, out) {
    unbend(x, y, BEND_SOUKS, out);
    if (!this.warps.length) return out;
    const qx = out.x, qy = out.y, t = {};
    let px = qx, py = qy;
    for (let k = 0; k < 60; k++) { this.warp(px, py, t); px += 0.6 * (qx - t.x); py += 0.6 * (qy - t.y); }
    out.x = px; out.y = py;
    return out;
  }

  /**
   * The ways into the green garden. Wherever a souk comes to its alley, or a bridge lands
   * beside it, a gate: a little square on the alley, and a path from it straight into the
   * garden to the nearest of its paths (and part of that path). Where souks come within
   * 40 px of each other they share one wider square, a piazza before the garden.
   * this.entrances = [{ x, y (on the alley's outer edge), nx, ny (away from the garden), half, depth }].
   */
  parkGates() {
    const G = this.garden, arrive = [];
    const at = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
    const alley = (x, y) => at(x, y) && !this.water[Math.floor(y) * N + Math.floor(x)] && this.gardenDist(x, y) <= GARDEN_ROAD + 3;
    const land = (x, y) => at(x, y) && !this.water[Math.floor(y) * N + Math.floor(x)] && this.gardenDist(x, y) > GARDEN_ROAD + 3;
    for (const [key, line] of [...this.soukLines].sort((a, b) => a[0] - b[0])) {
      if (this.absorbed.has(key)) continue;
      for (const pts of [line, line.slice().reverse()]) {
        for (let s = 1; s < pts.length; s++) if (land(...pts[s - 1]) && alley(...pts[s])) { arrive.push(pts[s]); break; }
      }
    }
    for (const b of [...this.bridges, this.grand]) { // (a bridge landing by the garden)
      for (const sg of [1, -1]) {
        const x = b.x - b.ty * b.half * sg, y = b.y + b.tx * b.half * sg;
        if (at(x, y) && this.gardenDist(x, y) < 30) arrive.push([x, y]);
      }
    }
    const groups = [];
    for (const p of arrive) {
      const g = groups.find((list) => list.some(([x, y]) => (x - p[0]) * (x - p[0]) + (y - p[1]) * (y - p[1]) < 40 * 40));
      if (g) g.push(p); else groups.push([p]);
    }
    this.entrances = [];
    for (const list of groups) {
      const cx = list.reduce((s, p) => s + p[0], 0) / list.length, cy = list.reduce((s, p) => s + p[1], 0) / list.length;
      let nx = this.fieldAt(this.toGarden, cx + 4, cy) - this.fieldAt(this.toGarden, cx - 4, cy), ny = this.fieldAt(this.toGarden, cx, cy + 4) - this.fieldAt(this.toGarden, cx, cy - 4);
      const nl = Math.sqrt(nx * nx + ny * ny) || 1;
      nx /= nl; ny /= nl; // away from the garden
      // the square: just outside the alley, square to it (a piazza wider and deeper)
      const half = list.length > 1 ? 15 : 8, depth = list.length > 1 ? 16 : 9;
      let x = cx, y = cy;
      for (let k = 0; k < 40 && this.gardenDist(x, y) > GARDEN_ROAD; k++) { x -= nx; y -= ny; }
      for (let k = 0; k < 40 && this.gardenDist(x, y) < GARDEN_ROAD; k++) { x += nx; y += ny; }
      const e = { x, y, nx, ny, half, depth };
      for (const [ax, ay] of list) { // (reaching every street that comes to it)
        e.half = Math.max(e.half, Math.abs((ax - x) * ny - (ay - y) * nx) + 6);
        e.depth = Math.max(e.depth, (ax - x) * nx + (ay - y) * ny + 6);
      }
      // Where souks (or a bridge) come together, the square is the garden's car park: the
      // largest rectangle there that keeps clear of the quay, slid along the alley to fit.
      if (list.length > 1) {
        const dry = (o, h, d) => {
          for (let c = -1; c <= d; c++) for (let a = o - h; a <= o + h; a++) if (this.waterDist(x + nx * c + ny * a, y + ny * c - nx * a) <= QUAY + 1) return false;
          return true;
        };
        let best = null;
        for (let h = e.half; h >= 10; h--) {
          for (let d = e.depth; d >= 14; d -= 2) {
            if (best && h * d <= best[0]) continue;
            const o = [...Array(21).keys()].map((k) => (k % 2 ? -(k + 1) / 2 : k / 2)).find((o2) => dry(o2, h, d));
            if (o !== undefined) best = [h * d, o, h, d];
          }
        }
        if (best) { [, , e.half, e.depth] = best; e.x = x += ny * best[1]; e.y = y -= nx * best[1]; e.park = true; }
      }
      this.entrances.push(e);
      // the path in: from the garden's edge, straight to the nearest point of its paths
      let gx = x, gy = y;
      for (let k = 0; k < 60; k++) { const i = this.gardenIndex(Math.floor(gx), Math.floor(gy)); if (i >= 0 && G.where[i] === 2) break; gx -= nx; gy -= ny; }
      let best = null;
      for (let j = Math.max(0, Math.floor(gy - G.Y0) - 90); j < Math.min(G.H, Math.floor(gy - G.Y0) + 90); j++) {
        for (let i = Math.max(0, Math.floor(gx - G.X0) - 90); i < Math.min(G.W, Math.floor(gx - G.X0) + 90); i++) {
          const k = j * G.W + i, sb = G.sub[k];
          if (G.where[k] !== 2 || sb < TN_PATH || sb >= TN_FOUNTAIN) continue;
          const d = (G.X0 + i + 0.5 - gx) ** 2 + (G.Y0 + j + 0.5 - gy) ** 2;
          if (!best || d < best[0]) best = [d, G.X0 + i + 0.5, G.Y0 + j + 0.5, sb];
        }
      }
      if (!best) continue;
      const [, tx, ty, sb] = best, len = Math.sqrt(best[0]);
      for (let t = 0; t <= len; t += 0.5) {
        const px = gx + ((tx - gx) * t) / (len || 1), py = gy + ((ty - gy) * t) / (len || 1);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const k = this.gardenIndex(Math.floor(px) + dx, Math.floor(py) + dy);
            if (k < 0 || G.where[k] !== 2 || G.sub[k] >= TN_FOUNTAIN) continue; // (not over a fountain or an amenity)
            G.mat[k] = M.LANE; G.sub[k] = sb;
          }
        }
      }
    }
  }

  /**
   * A souk that gave way only near the water or the garden would stop short there, leading
   * nowhere. One that mostly runs alongside them gives way all along; one that mostly
   * comes towards them runs on to the quay (or the garden's alley, or a bridge) after all.
   * Then the quarters either side of each souk that gave way are joined, and the souks that
   * remain are laid out for soukDist().
   */
  settleSouks() {
    const D = this.districts, tw = Math.ceil(N / SOUK_TILE) + 6;
    for (const [key, gone] of [...this.absorbed]) {
      if (gone !== 'band') continue;
      const L = this.soukLines.get(key).filter(([x, y]) => x >= 0 && y >= 0 && x < N && y < N);
      if (L.filter(([x, y]) => !this.inBand(x, y)).length >= L.length / 2) this.absorbed.delete(key); else this.absorbed.set(key, 'all');
    }
    // A souk whose way lies through the green garden or its sea, with only a stub of it on the
    // land, would only point into them: it gives way all along (unless it carries a bridge).
    const carries = new Set([...this.bridges.map((b) => b.key), this.grandKey]);
    for (const [key, line] of this.soukLines) {
      if (this.absorbed.has(key) || carries.has(key)) continue;
      let land = 0, garden = false;
      for (const [x, y] of line) {
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const w = this.water[Math.floor(y) * N + Math.floor(x)];
        if (w === 2 || this.gardenDist(x, y) <= GARDEN_ROAD) garden = true;
        else if (!w) land++;
      }
      if (garden && land < 50) this.absorbed.set(key, 'all');
    }
    this.joinedBand = D.sx.map((_, i) => i);
    this.joinedAll = D.sx.map((_, i) => i);
    const root = (J, i) => { while (J[i] !== i) i = J[i]; return i; };
    const join = (J, i, k) => { const a = root(J, i), b = root(J, k); J[Math.max(a, b)] = Math.min(a, b); };
    for (const [key, gone] of this.absorbed) { const i = Math.floor(key / ID), k = key % ID; join(this.joinedBand, i, k); if (gone === 'all') join(this.joinedAll, i, k); }
    this.tileSouks();
  }

  /** Lay the souks that remain out in tiles for soukDist(): their middle lines (and the bends', and not the old corners they cut). */
  tileSouks() {
    const tw = Math.ceil(N / SOUK_TILE) + 6, put = (x, y) => this.soukTiles[(Math.floor(y / SOUK_TILE) + 3) * tw + Math.floor(x / SOUK_TILE) + 3]?.push([x, y]);
    this.soukTiles = Array.from({ length: tw * tw }, () => []);
    for (const [key, line] of [...this.soukLines].sort((a, b) => a[0] - b[0])) {
      const gone = this.absorbed.get(key), bent = (this.fillets || []).filter((f) => f.key === key || f.key2 === key);
      for (const [x, y] of line) if ((!gone || (gone === 'band' && !this.inBand(x, y))) && !bent.some((f) => this.inBend(f, x, y) > f.R - 1)) put(x, y);
    }
    for (const f of this.fillets || []) for (const [x, y] of this.arc(f, f.R, 1)) put(x, y);
  }

  /**
   * Where two souks meet out in the water or the green garden (their third gave way), join
   * them on the land by a bend instead: an arc of a circle touching both, as tight as it can
   * be while still clear of the water and the garden. Beyond it, their old stretches to the
   * corner are blocks of the quarter outside, which takes in the corner the bend cuts off the
   * quarter inside (see quarterHere). this.fillets = [{ x, y (its middle), R, bx, by (towards
   * the corner, negated), a1, a2 (to its ends), turn, reach, inner, outer, key, key2 }].
   */
  makeFillets() {
    this.fillets = [];
    for (const b of this.bends) {
      const ks = b.souks.filter((k) => this.soukLines.has(k) && !this.absorbed.has(k));
      if (ks.length !== 2) continue;
      const rays = ks.map((k) => { // each souk's way from the corner: through points 40 and 160 px along it
        let pts = this.soukLines.get(k);
        const d2 = ([x, y]) => (x - b.x) * (x - b.x) + (y - b.y) * (y - b.y);
        if (d2(pts[0]) > d2(pts[pts.length - 1])) pts = pts.slice().reverse();
        let len = 0, A = null, B = pts[pts.length - 1];
        for (let s = 1; s < pts.length; s++) {
          len += Math.sqrt((pts[s][0] - pts[s - 1][0]) ** 2 + (pts[s][1] - pts[s - 1][1]) ** 2);
          if (!A && len >= 40) A = pts[s];
          if (len >= 160) { B = pts[s]; break; }
        }
        A ??= pts[0];
        const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
        return { k, x: B[0], y: B[1], ux: dx / l, uy: dy / l };
      });
      const [r1, r2] = rays, det = r1.uy * r2.ux - r1.ux * r2.uy;
      if (Math.abs(det) < 0.05) continue; // (all but straight on: nothing to bend)
      const t1 = ((r2.x - r1.x) * -r2.uy + (r2.y - r1.y) * r2.ux) / det;
      const vx = r1.x + r1.ux * t1, vy = r1.y + r1.uy * t1; // the corner
      const cos = r1.ux * r2.ux + r1.uy * r2.uy, sinH = Math.sqrt((1 - cos) / 2), cosH = Math.sqrt((1 + cos) / 2);
      let bx = r1.ux + r2.ux, by = r1.uy + r2.uy;
      const bl = Math.sqrt(bx * bx + by * by);
      bx /= bl; by /= bl;
      let R = 0;
      for (let r = 20; r <= 260 && !R; r += 5) { // the tightest bend whose middle is clear of the water and the garden
        const ax = vx + bx * (r / sinH - r), ay = vy + by * (r / sinH - r);
        if (ax > 0 && ay > 0 && ax < N && ay < N && this.waterDist(ax, ay) > QUAY + 10 && this.gardenDist(ax, ay) > GARDEN_ROAD + 10) R = r;
      }
      if (!R) continue;
      const td = (R * cosH) / sinH, cx = vx + (bx * R) / sinH, cy = vy + (by * R) / sinH;
      const a1x = vx + r1.ux * td - cx, a1y = vy + r1.uy * td - cy, a2x = vx + r2.ux * td - cx, a2y = vy + r2.uy * td - cy;
      const q1 = [Math.floor(r1.k / ID), r1.k % ID], q2 = [Math.floor(r2.k / ID), r2.k % ID], inner = q1.find((q) => q2.includes(q));
      if (inner === undefined) continue;
      const turn = a1x * a2y - a1y * a2x < 0 ? -1 : 1;
      this.fillets.push({ x: cx, y: cy, R, bx: -bx, by: -by, a1x, a1y, a2x, a2y, turn, reach: R / sinH + 40, inner, outer: [...q1, ...q2].find((q) => q !== inner), key: r1.k, key2: r2.k });
    }
    if (this.fillets.length) this.tileSouks();
  }

  /** Points every `step` px along bend f's arc at `radius` from its middle, from its first end to its second: [[x, y, ux, uy]] (u: outwards). */
  arc(f, radius, step) {
    const out = [], n = 400; // (between its end directions, normalised: no trigonometry, so every browser agrees)
    let len = 0, last = null;
    for (let k = 0; k <= n; k++) {
      const ux0 = f.a1x + ((f.a2x - f.a1x) * k) / n, uy0 = f.a1y + ((f.a2y - f.a1y) * k) / n, l = Math.sqrt(ux0 * ux0 + uy0 * uy0);
      const ux = ux0 / l, uy = uy0 / l, x = f.x + ux * radius, y = f.y + uy * radius;
      if (last) len += Math.sqrt((x - last[0]) * (x - last[0]) + (y - last[1]) * (y - last[1]));
      if (!last || len >= step) { out.push([x, y, ux, uy]); len = 0; }
      last = [x, y];
    }
    return out;
  }

  /** The bridge whose deck holds (x, y) (in the river), and how far along the river from its middle: [index, offset] or null. */
  bridgeAt(x, y) {
    for (let b = 0; b < this.bridges.length; b++) {
      const r = this.bridges[b], dx = x - r.x, dy = y - r.y, along = dx * r.tx + dy * r.ty;
      if (Math.abs(along) < SPAN && Math.abs(dy * r.tx - dx * r.ty) < r.half) return [b, along];
    }
    return null;
  }

  /**
   * Make house `id` a small zone (a `look` from ZONE_SIZE) if there's room for it: true if
   * so. Each has a layout of its own, from its id: a little larger or smaller, a wider
   * street or a forecourt on one side, plots of its own width, each side lined with
   * separate plots, a row sharing walls or left open, sometimes a lane leading straight
   * to it, and a lane behind its plots or not. If that doesn't fit, a compact layout.
   */
  addZone(id, look, size = null) {
    const B = this.blocks, h = (k) => hs(id, 40 + k), [w0, h0] = size || ZONE_SIZE[look];
    const w = size ? w0 : w0 + 4 * ((h(0) % 3) - 1), hgt = size ? h0 : w0 === h0 ? w : h0 + 4 * ((h(1) % 3) - 1);
    for (const compact of [false, true]) {
      const ring = [RING, RING, RING, RING], front = h(2) % 4;
      const sides = [0, 1, 2, 3].map((s) => (compact ? 'plots' : ['plots', 'plots', 'plots', 'plots', 'row', 'row', 'row', 'open', 'open'][h(3 + s) % 9]));
      const axis = [false, false, false, false];
      if (!compact) {
        if (h(7) % 4 === 0) ring.fill(RING + 2); // a wider street all round
        if (look !== 'square' && h(8) % 3 === 0) { ring[front] = RING + 8 + (h(9) % 6); sides[front] = 'row'; } // a forecourt, with shops round it
        for (let s = 1; sides.filter((m) => m === 'open').length > 2; s++) sides[(front + s) % 4] = 'plots';
        const a = [0, 1, 2, 3].map((s) => (front + 2 + s) % 4).find((s) => sides[s] === 'plots');
        if (a !== undefined && h(10) % 3 === 0) { axis[a] = true; if (sides[(a + 2) % 4] === 'plots' && h(11) % 2) axis[(a + 2) % 4] = true; }
      }
      const z = framed({
        x: Math.round(B.sx[id]), y: Math.round(B.sy[id]), w, h: hgt, look, id,
        plot: compact ? 14 : [14, 16, 18, 20, 22][h(12) % 5], ring, sides, axis, back: compact || h(13) % 4 !== 0,
      });
      if (this.fits(z)) { this.zones.push(z); return true; }
    }
    return false;
  }

  /**
   * Is there room for zone z: its plots inside the rampart and clear of every other
   * zone's, and the zone, its street and the plots' fronts clear of the water, the green
   * garden, the grand bridge and the souks (a souk may run behind the plots)?
   */
  fits(z) {
    const r = z.pad, x0 = z.rx0 - r, x1 = z.rx1 + r, y0 = z.ry0 - r, y1 = z.ry1 + r;
    if (x0 < 4 || y0 < 4 || x1 > N - 4 || y1 > N - 4) return false;
    for (const o of this.zones) {
      if (x0 < o.rx1 + o.pad && x1 > o.rx0 - o.pad && y0 < o.ry1 + o.pad && y1 > o.ry0 - o.pad) return false;
    }
    const ws = {}, Dn = {}, g = this.grand, c = 12;
    for (let y = z.ry0 - c; y <= z.ry1 + c; y += 3) {
      for (let x = z.rx0 - c; x <= z.rx1 + c; x += 3) {
        if (this.waterDist(x, y) < 2 || this.gardenDist(x, y) < GARDEN_BAND - c) return false; // (clear of the rows round the garden)
        if ((x - g.x) * (x - g.x) + (y - g.y) * (y - g.y) < 50 * 50) return false;
        this.soukSpace(x, y, ws);
        const D = nearest(this.districts, ws.x, ws.y, Dn);
        if (D.d2 - D.d1 < SOUK_W + 1) return false;
      }
    }
    return true;
  }

  /** The zone whose rectangle (or, with `street`, whose rectangle and street) holds (x, y), or null. */
  zoneAt(x, y, street) {
    for (const z of this.tiles[Math.floor(y / FADE_TILE) * (N / FADE_TILE) + Math.floor(x / FADE_TILE)]) {
      if (street ? x > z.rx0 && x < z.rx1 && y > z.ry0 && y < z.ry1 : Math.abs(x - z.x) < z.w / 2 && Math.abs(y - z.y) < z.h / 2) return z;
    }
    return null;
  }

  /** How much the lanes bend at (x, y): 0 among a zone's plots, rising to 1 over FADE beyond them. */
  fadeAt(x, y) {
    let f = 1;
    for (const z of this.tiles[Math.floor(y / FADE_TILE) * (N / FADE_TILE) + Math.floor(x / FADE_TILE)]) {
      const t = (around(z, x, y) - z.reach) / FADE;
      if (t < 1) f = Math.min(f, t <= 0 ? 0 : t * t * (3 - 2 * t));
    }
    return f;
  }

  build() {
    this.nameHouses();
    const Bn = {}, Dn = {}, wl = {}, ws = {}, count = new Map(), stats = new Map();
    const streetQuarter = new Map(); // house pair → quarter it was first seen in
    const soukKeys = new Set(), squareIds = new Set();
    const S = this.blocks, Q = this.districts, gb = this.grand, G = this.garden;
    const gardenOf = new Int16Array(N * N).fill(-1); // the garden each pixel belongs to, for its hedge
    const street = (k, q) => { if (!streetQuarter.has(k)) streetQuarter.set(k, q); };
    // Where names and icons go: lanes, souks, bridges, squares, landmarks, and houses with an icon.
    const labelKey = (p) => {
      const [kind, a] = unpack(p);
      return kind === KIND.HOUSE ? (PLACES[this.use[a]].icon ? pack(KIND.HOUSE, this.use[a] === 'parking' ? S.rep[a] : a) : null) : kind === KIND.LANDMARK ? pack(KIND.LANDMARK, a)
        : kind === KIND.RIVER || kind === KIND.QUAY || kind === KIND.RAMPART || kind === KIND.GATE || kind === KIND.RING ? null : p;
    };
    // How far a pixel is from the border between its two nearest houses: the same for every lane's width.
    const gap = (b) => {
      if (b.i2 < 0) return Infinity;
      const dx = S.sx[b.i2] - S.sx[b.i1], dy = S.sy[b.i2] - S.sy[b.i1];
      return (b.d2 * b.d2 - b.d1 * b.d1) / (2 * Math.sqrt(dx * dx + dy * dy));
    };
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = y * N + x, px = x + 0.5, py = y + 0.5;
        this.soukSpace(px, py, ws);
        const D = nearest(Q, ws.x, ws.y, Dn), soukGap = D.d2 - D.d1, wet = this.water[i], toW = this.toWater[i], toG = this.toGarden[i];
        const band = toG < GARDEN_BAND || toW < RIVER_BAND, q = this.joined(this.quarterHere(D, px, py), band), parcel = q * 2 + this.side[i];
        // The lanes run straight among the plots round the zones and along the souks and
        // quays, and bend into curves beyond them.
        const qx = Q.sx[D.i2] - Q.sx[D.i1], qy = Q.sy[D.i2] - Q.sy[D.i1];
        const soukD = (D.d2 * D.d2 - D.d1 * D.d1) / (2 * Math.sqrt(qx * qx + qy * qy));
        const f = Math.min(this.fadeAt(px, py), smooth((soukD - SOUK_BAND) / FADE), smooth((toW - this.waterBand(toG)) / FADE), smooth((toG - GARDEN_BAND) / FADE));
        // The house here, or the lane: a house never spans a souk or the river, so only those in
        // this parcel count. Whether it is in a plot (or the lane round one) is decided where the
        // pixel is, so the plots' walls are straight; otherwise it is in an ordinary house, found
        // where the pixel is bent to, so their lanes wind.
        let B = null;
        if (f < 1) {
          B = nearestB(S, px, py, Bn, parcel);
          if (B.i1 < 0) B = nearestB(S, px, py, Bn, parcel, 7, 3); // (a sliver of a quarter with no house of its own close by)
          const k1 = S.kind[B.i1], k2 = B.i2 < 0 ? -1 : S.kind[B.i2];
          if (!(k1 === PLOTS || (k2 === PLOTS && gap(B) < LANE_W / 2))) B = null;
          else { wl.x = px; wl.y = py; }
        }
        if (!B) {
          bend(px, py, BEND_LANES, wl);
          wl.x = px + f * (wl.x - px); wl.y = py + f * (wl.y - py);
          B = nearestB(S, wl.x, wl.y, Bn, parcel, 1 << HOUSES, f < 1 ? 2 : 1);
          if (B.i1 < 0) B = nearestB(S, wl.x, wl.y, Bn, parcel, (1 << HOUSES) | (1 << PLOTS), 3);
        }
        // A sliver of a quarter cut off by the river or the garden with no house of its own
        // is part of the street beside it (or, far from both, of the nearest house).
        const pocket = B.i1 < 0 && Math.min(toW, toG) < 24;
        if (B.i1 < 0 && !pocket) B = nearestB(S, wl.x, wl.y, Bn, -1, (1 << HOUSES) | (1 << PLOTS), 3);
        const back = !pocket && S.kind[B.i1] + (B.i2 < 0 ? -1 : S.kind[B.i2]) === PLOTS + BEHIND && gap(B) < LANE_W / 2; // the lane behind a row of plots
        const laneGap = gap(B), g = S.group[B.i1];
        const party = !back && B.i2 >= 0 && g >= 0 && S.kind[B.i2] === S.kind[B.i1] && S.group[B.i2] === g; // shops in a row, and houses in a block, share walls
        const ra = S.rep[B.i1], rb = B.i2 < 0 ? OPEN : S.rep[B.i2];
        const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
        const gx = px - gb.x, gy = py - gb.y, along = gx * gb.tx + gy * gb.ty, across = gy * gb.tx - gx * gb.ty;
        let p, m, z, b, sk;
        if (edge < RAMPART) {
          const gi = this.gateIndex(x, y);
          if (Math.abs(this.along(x, y, gi) - this.gates[gi].at) < this.gates[gi].half) { p = pack(KIND.GATE, gi); m = M.GATE; }
          else { p = pack(KIND.RAMPART, gi); m = M.RAMPART; }
        } else if (Math.abs(along) < BRIDGE_HALF && Math.abs(across) < gb.half && (wet || toW <= QUAY + 2)) {
          // The grand bridge, straight on along its souk over the river, with a parapet along each side.
          p = pack(KIND.LANDMARK, BRIDGE_LM); m = Math.abs(along) > BRIDGE_HALF - 1.5 ? M.GRAND_EDGE : M.GRAND;
        } else if (wet) {
          const bank = this.toLand[i] < 2;
          if ((b = this.bridgeAt(px, py))) {
            p = pack(KIND.BRIDGE, b[0]); m = Math.abs(b[1]) > SPAN - 1.4 ? M.PARAPET : M.BRIDGE;
            soukKeys.add(this.bridges[b[0]].key);
          } else if (wet === 2) { // the green garden's sea
            p = pack(KIND.LANDMARK, TN_LM, G.sub[this.gardenIndex(x, y)]); m = bank ? M.BANK : M.RIVER;
          } else {
            p = pack(KIND.RIVER, this.side[i]); m = bank ? M.BANK : M.RIVER;
          }
        } else if (toG === 0) { // the green garden
          const k = this.gardenIndex(x, y);
          p = pack(KIND.LANDMARK, TN_LM, G.sub[k]); m = G.mat[k];
        } else if (toW > QUAY && toG > GARDEN_ROAD && this.entranceAt(px, py) >= 0) { // a square before one of its gates, on its alley, or its car park
          const k = this.entranceAt(px, py), e = this.entrances[k];
          if (e.park) { p = pack(KIND.RING, TN_LM, 1 + k); m = this.carParkMaterial(e, px, py); } else { p = pack(KIND.RING, TN_LM); m = M.PLAZA; }
        } else if (toG <= GARDEN_ROAD) { // the alley round it: its edge
          p = pack(KIND.RING, TN_LM); m = M.LANE;
        } else if (toW <= QUAY && (b = this.bridgeAt(px, py))) { // a bridge's deck over the quay, onto its souk
          p = pack(KIND.BRIDGE, b[0]); m = Math.abs(b[1]) > SPAN - 1.4 ? M.PARAPET : M.BRIDGE;
        } else if (toW <= QUAY) {
          p = pack(KIND.QUAY, this.side[i]); m = M.QUAY;
        } else if ((z = this.zoneAt(px, py, false))) {
          // Inside a zone.
          if (z.landmark !== undefined) { p = pack(KIND.LANDMARK, z.landmark); m = this.landmarkMaterial(LANDMARKS[z.landmark], px, py); }
          else if (z.look === 'square') { p = pack(KIND.SQUARE, z.id); m = this.zoneMaterial(z, px, py); squareIds.add(z.id); }
          else { p = pack(KIND.HOUSE, z.id, OPEN); m = this.zoneMaterial(z, px, py); street(pairKey(z.id, OPEN), D.i1); }
        } else if ((z = this.zoneAt(px, py, true))) {
          // The street or lane around it (a square's is part of the square), and a forecourt paved.
          if (z.landmark !== undefined) { p = pack(KIND.RING, z.landmark); m = M.LANE; }
          else if (z.look === 'square') { p = pack(KIND.SQUARE, z.id); m = M.PLAZA; squareIds.add(z.id); }
          else {
            p = pack(KIND.LANE, z.id, OPEN); street(pairKey(z.id, OPEN), D.i1);
            const ox = Math.abs(px - z.x) - z.w / 2, oy = Math.abs(py - z.y) - z.h / 2, side = ox > oy ? (px < z.x ? 3 : 1) : py < z.y ? 0 : 2;
            m = z.ring[side] > RING + 2 && Math.max(ox, oy) > RING ? M.PLAZA : M.LANE;
          }
        } else if (this.sabilMap[i]) { // a little round square where souks meet, its fountain in the middle
          const f = this.sabils[this.sabilMap[i] - 1], dx = px - f.x, dy = py - f.y;
          p = pack(KIND.SABIL, this.sabilMap[i] - 1); m = near(dx, dy, 2.5) ? M.WATER : near(dx, dy, 3.8) ? M.ACCENT : M.PLAZA;
        } else if ((sk = this.soukHere(D, band, px, py)) >= 0) {
          p = pack(KIND.SOUK, Math.floor(sk / ID), sk % ID); m = M.SOUK;
          soukKeys.add(sk);
        } else if (pocket) {
          if (toW < toG) { p = pack(KIND.QUAY, this.side[i]); m = M.QUAY; } else { p = pack(KIND.RING, TN_LM); m = M.LANE; }
        } else if (back || (laneGap < LANE_W / 2 && !party)) {
          p = pack(KIND.LANE, Math.min(ra, rb), Math.max(ra, rb)); m = M.LANE;
          street(pairKey(ra, rb), D.i1);
        } else {
          // A house, known by the lane (or row) its part here is nearest; where it shares a
          // wall with its neighbour in a row of shops, by the souk or quay the row faces.
          const fr = this.front.get(B.i1), other = party || B.i2 < 0 ? OPEN : rb;
          p = pack(KIND.HOUSE, B.i1, other);
          if (this.use[B.i1] === 'parking') m = this.parkingMaterial(B.i1, px, py);
          else if (this.use[B.i1] === 'jnina') { // a garden fills its cell: beds, trees and a fountain at its heart
            const dx = wl.x - S.sx[B.i1], dy = wl.y - S.sy[B.i1];
            m = near(dx, dy, 2.5) ? M.WATER : near(dx, dy, 4.5) ? M.PATH : grid(wl.x, wl.y, 5, 2) ? M.TREE : M.GRASS;
            gardenOf[i] = B.i1;
          } else m = M.HOUSE;
          if (other === OPEN && fr) { if (fr.souk !== undefined) soukKeys.add(fr.souk); }
          else street(pairKey(ra, other), D.i1);
        }
        const n = (count.get(p) || 0) + 1;
        count.set(p, n);
        this.place[i] = p;
        this.number[i] = n;
        this.mat[i] = m;
        this.quarterOf[i] = z ? z.parcel >> 1 : q; // (a zone, and the street round it, in its own quarter)
        const key = labelKey(p);
        if (key !== null) {
          let s = stats.get(key);
          if (!s) stats.set(key, (s = { x: 0, y: 0, n: 0 }));
          s.x += px; s.y += py; s.n++;
        }
      }
    }
    // A lane running along a quay with only a sliver of houses between them (too shallow to
    // live in) is the same street: the sliver, and the lane beside it, are paved into the quay,
    // which widens there to take it. (A lane meeting the quay head on keeps its mouth.)
    const tw = this.toWater, kindOf = (i) => Math.floor(this.place[i] / (ID * ID));
    const towards = (i, up) => { // the neighbour furthest from the water (up), or nearest it
      let best = i;
      for (const j of [i - N - 1, i - N, i - N + 1, i - 1, i + 1, i + N - 1, i + N, i + N + 1]) if (up ? tw[j] > tw[best] : tw[j] < tw[best]) best = j;
      return best;
    };
    const inner = (i) => { const x = i % N; return x > 0 && x < N - 1 && i > N && i < N * (N - 1); };
    const sliver = new Uint8Array(N * N), paved = [], beside = new Map(); // a lane → the sliver between it and the quay
    for (let i = 0; i < N * N; i++) {
      if (tw[i] <= QUAY || tw[i] > QUAY + SLIVER || !inner(i) || kindOf(i) !== KIND.HOUSE || (this.mat[i] !== M.HOUSE && this.mat[i] !== M.SEAM) || this.zoneById.has(Math.floor(this.place[i] / ID) % ID)) continue;
      for (let j = i, s = 0; s < SLIVER && inner(j); s++) {
        j = towards(j, true);
        if (kindOf(j) === KIND.LANE) { if (tw[j] <= QUAY + SLIVER + 1) (beside.get(this.place[j]) || beside.set(this.place[j], []).get(this.place[j])).push(i); break; }
        if (kindOf(j) !== KIND.HOUSE) break;
      }
    }
    for (const list of beside.values()) { // (only where the lane runs more along the quay than out from it: not where one meets it)
      let gx = 0, gy = 0, a0 = Infinity, a1 = -Infinity, deep = 0;
      for (const i of list) { const dx = tw[i + 1] - tw[i - 1], dy = tw[i + N] - tw[i - N], l = Math.sqrt(dx * dx + dy * dy) || 1; gx += dx / l; gy += dy / l; }
      for (const i of list) { const x = i % N, y = (i - x) / N, a = y * gx - x * gy; a0 = Math.min(a0, a); a1 = Math.max(a1, a); deep = Math.max(deep, tw[i] - QUAY); }
      if (a1 - a0 <= deep * Math.sqrt(gx * gx + gy * gy)) continue;
      for (const i of list) if (!sliver[i]) { sliver[i] = 1; paved.push(i); }
    }
    for (let i = 0; i < N * N; i++) {
      if (kindOf(i) !== KIND.LANE || tw[i] > QUAY + SLIVER + LANE_W + 1 || !inner(i)) continue;
      for (let j = towards(i, false), s = 0; s < SLIVER + 4 && tw[j] > QUAY && inner(j); j = towards(j, false), s++) if (sliver[j]) { paved.push(i); break; }
    }
    const pave = (i) => {
      const old = labelKey(this.place[i]), s = old !== null && stats.get(old);
      if (s) { s.x -= (i % N) + 0.5; s.y -= Math.floor(i / N) + 0.5; if (!--s.n) stats.delete(old); }
      const p = pack(KIND.QUAY, this.side[i]), n = (count.get(p) || 0) + 1;
      count.set(p, n);
      this.place[i] = p; this.number[i] = n; this.mat[i] = M.QUAY; sliver[i] = 2;
    };
    paved.forEach(pave);
    // (and the ends of the lanes left at its edge, and the odd pixel of house left among it)
    const loose = [];
    for (let i = 0; i < N * N; i++) {
      if (tw[i] > QUAY && tw[i] <= QUAY + SLIVER + LANE_W + 2 && inner(i) && (kindOf(i) === KIND.LANE || (kindOf(i) === KIND.HOUSE && (this.mat[i] === M.HOUSE || this.mat[i] === M.SEAM)
        && !this.zoneById.has(Math.floor(this.place[i] / ID) % ID)))) loose.push(i);
    }
    for (let round = 0, more = paved.length > 0; more; round++) {
      more = false;
      const now = loose.filter((i) => {
        if (kindOf(i) === KIND.QUAY) return false;
        let q = 0, by = false;
        for (const j of [i - N - 1, i - N, i - N + 1, i - 1, i + 1, i + N - 1, i + N, i + N + 1]) { q += kindOf(j) === KIND.QUAY; by ||= sliver[j] === 2; }
        return by && (q >= 5 || (round < 3 && kindOf(i) === KIND.LANE));
      });
      now.forEach(pave);
      more = now.length > 0;
    }
    // A house with no street at its door is reached, as in any medina, by a dead-end passage
    // through its block: 2 m wide, from its door to the nearest street, under the block's own
    // name (the one its inner houses take).
    const open = new Set([KIND.LANE, KIND.SOUK, KIND.SQUARE, KIND.RING, KIND.QUAY, KIND.SABIL, KIND.GATE, KIND.BRIDGE]);
    const kindAt = (i) => Math.floor(this.place[i] / (ID * ID)), idAt = (i) => Math.floor(this.place[i] / ID) % ID;
    const nbrs = (i) => { const x = i % N; return [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i >= N ? i - N : -1, i < N * (N - 1) ? i + N : -1]; };
    const doors = new Map(); // a house → whether a street is at its door
    for (let i = 0; i < N * N; i++) {
      if (kindAt(i) !== KIND.HOUSE) continue;
      const a = idAt(i);
      if (this.zoneById.has(a) || doors.get(a)) continue;
      doors.set(a, nbrs(i).some((j) => j >= 0 && open.has(kindAt(j))));
    }
    const shut = new Map(); // each house with no street at its door → its pixels
    for (const [a, reached] of doors) if (!reached) shut.set(a, []);
    for (let i = 0; i < N * N; i++) if (kindAt(i) === KIND.HOUSE && shut.has(idAt(i))) shut.get(idAt(i)).push(i);
    for (const [a, own] of [...shut].sort((p, q) => p[0] - q[0])) {
      const g = S.group[a], from = new Map(own.map((i) => [i, -1])), queue = [...own];
      let end = -1;
      for (let q = 0; q < queue.length && end < 0; q++) { // out through the neighbours in its block to a street
        for (const j of nbrs(queue[q])) {
          if (j < 0 || from.has(j)) continue;
          if (open.has(kindAt(j))) { end = queue[q]; break; }
          if (kindAt(j) !== KIND.HOUSE || g < 0 || S.group[idAt(j)] !== g) continue;
          from.set(j, queue[q]); queue.push(j);
        }
      }
      const p = pack(KIND.LANE, S.rep[a], OPEN);
      for (let i = end; i >= 0 && idAt(i) !== a; i = from.get(i)) {
        const prev = from.get(i), side = prev >= 0 && Math.abs(prev - i) === 1 ? N : 1; // (and the pixel beside it, across the way)
        for (const j of [i, i + side]) {
          if (j >= N * N || kindAt(j) !== KIND.HOUSE || idAt(j) === a || S.group[idAt(j)] !== g) continue;
          const n = (count.get(p) || 0) + 1;
          count.set(p, n);
          this.place[j] = p; this.number[j] = n; this.mat[j] = M.LANE;
          const st = stats.get(p) || stats.set(p, { x: 0, y: 0, n: 0 }).get(p);
          st.x += (j % N) + 0.5; st.y += Math.floor(j / N) + 0.5; st.n++;
        }
      }
      street(pairKey(S.rep[a], OPEN), this.quarterOf[end >= 0 ? end : 0]);
    }

    // A hedge along the edge of every garden, following its alleys; and a party wall
    // between neighbours in a row of shops or houses.
    const owner = (i) => (Math.floor(this.place[i] / (ID * ID)) === KIND.HOUSE ? Math.floor(this.place[i] / ID) % ID : -1);
    for (let i = 0; i < N * N; i++) {
      const id = gardenOf[i], x = i % N;
      if (id >= 0) {
        if ((x > 0 && gardenOf[i - 1] !== id) || (x < N - 1 && gardenOf[i + 1] !== id) || gardenOf[i - N] !== id || gardenOf[i + N] !== id) this.mat[i] = M.TREE;
      } else if (this.mat[i] === M.HOUSE && x < N - 1 && i < N * (N - 1)) {
        const a = owner(i), g = a < 0 ? -1 : S.group[a];
        if (g < 0) continue;
        for (const j of [i + 1, i + N]) { const b = owner(j); if (b >= 0 && b !== a && S.group[b] === g) this.mat[i] = M.SEAM; }
      }
    }

    // Each gate's way in: a lane straight on from the threshold to the nearest main street (or,
    // failing one within reach, the nearest street of any kind), part of the gate.
    const main = new Set([KIND.SOUK, KIND.SQUARE, KIND.RING, KIND.QUAY, KIND.SABIL]), street2 = new Set([...main, KIND.LANE]);
    this.gates.forEach((g, gi) => {
      const [x0, y0, dx, dy] = g.side === 0 ? [g.at, RAMPART, 0, 1] : g.side === 1 ? [N - 1 - RAMPART, g.at, -1, 0] : g.side === 2 ? [g.at, N - 1 - RAMPART, 0, -1] : [RAMPART, g.at, 1, 0];
      const reach = (kinds) => { let len = 0; while (len < 90 && !kinds.has(Math.floor(this.place[(y0 + dy * len) * N + x0 + dx * len] / (ID * ID)))) len++; return len; };
      let len = reach(main);
      if (len >= 90) len = reach(street2);
      if (len >= 90) return;
      const p = pack(KIND.GATE, gi);
      for (let k = 0; k < len; k++) {
        for (let w = -1; w <= 1; w++) {
          const i = (y0 + dy * k + dx * w) * N + x0 + dx * k + dy * w;
          if (this.place[i] === p) continue;
          const n = (count.get(p) || 0) + 1;
          count.set(p, n);
          this.place[i] = p; this.number[i] = n; this.mat[i] = M.LANE;
        }
      }
    });

    // House numbers: along each lane its houses numbered 1, 2, 3…, so no two share an address.
    const onLane = new Map();
    for (const p of count.keys()) {
      const [kind, a, b] = unpack(p);
      if (kind !== KIND.HOUSE || (b === OPEN && this.front.has(a))) continue;
      const k = pairKey(S.rep[a] ?? a, b), list = onLane.get(k) || [];
      onLane.set(k, list);
      list.push(p);
    }
    this.houseNo = new Map();
    for (const list of onLane.values()) list.sort((x, y) => x - y).forEach((p, n) => this.houseNo.set(p, n + 1));

    // Lane names: unique within each quarter, so "lane + quarter" is never ambiguous.
    this.streets = new Map();
    const byQuarter = new Map();
    for (const [k, q] of [...streetQuarter].sort((a, b) => a[0] - b[0])) {
      const list = byQuarter.get(q) || [];
      byQuarter.set(q, list);
      this.streets.set(k, { quarter: q, name: (list.length * 37 + q * 11) % LANE_NAMES });
      list.push(k);
      if (list.length > LANE_NAMES) throw new Error('Medina: too many lanes in one quarter for unique names');
    }
    // Souks and squares: unique across the whole medina.
    this.souks = new Map([...soukKeys].sort((a, b) => a - b).map((k, n) => [k, n]));
    if (this.souks.size > TRADES.length * SOUK_QUALIFIERS.length) throw new Error('Medina: too many souks for unique names');
    this.squares = new Map([...squareIds].sort((a, b) => a - b).map((id, n) => [id, (n * 7) % WORDS.length]));
    if (this.squares.size > WORDS.length) throw new Error('Medina: too many squares for unique names');

    this.labels = this.makeLabels(stats);
    this.markLife();
    this.walk = this.walkable();
    // Bridge decks over the water: drawn over the boats, which pass under them.
    const decks = [];
    for (let i = 0; i < N * N; i++) {
      const p = this.place[i], kind = Math.floor(p / (ID * ID));
      if (this.water[i] && (kind === KIND.BRIDGE || (kind === KIND.LANDMARK && Math.floor(p / ID) % ID === BRIDGE_LM))) decks.push(i);
    }
    this.decks = Int32Array.from(decks);
    this.voyages = this.charts();
  }

  /**
   * Material of car park plot `id` at (x, y): bays 2.5 × 5 m square to the souk, cars
   * nosing in off it (the souk is the aisle, as on an old town's main street), and a
   * strip of trees behind them.
   */
  parkingMaterial(id, x, y) {
    const S = this.blocks, f = this.front.get(id), dx = x - S.sx[id], dy = y - S.sy[id];
    const n = dx * f.nx + dy * f.ny + SOUK_PLOT / 2 - 0.5, t = dy * f.nx - dx * f.ny; // in from the souk's edge, and along it
    if (n >= 5) return grid(t, n, 5, 2) ? M.TREE : M.GRASS;
    return (t + 1000) % 2.5 < 1 ? M.COURT : M.PLAZA; // the bays' lines
  }

  /** The square (or car park) before one of the green garden's gates at (x, y): its index in this.entrances, or -1. */
  entranceAt(x, y) {
    return this.entrances.findIndex((e) => {
      const c = (x - e.x) * e.nx + (y - e.y) * e.ny, a = (x - e.x) * e.ny - (y - e.y) * e.nx;
      return c < e.depth && Math.abs(a) < e.half && c > -2;
    });
  }

  /**
   * Material of the green garden's car park (entrance e) at (x, y): a drive straight to the
   * gate between rows of bays 2.5 × 5 m, and trees along its sides, as in the garden.
   */
  carParkMaterial(e, x, y) {
    const c = (x - e.x) * e.nx + (y - e.y) * e.ny, a = Math.abs((x - e.x) * e.ny - (y - e.y) * e.nx);
    if (c < 2 || c > e.depth - 4) return M.PLAZA; // the ends, where it meets the alley and the souks
    if (a >= 8) return grid(c, a - 8, 4, 2) ? M.TREE : M.GRASS;
    return a < 3 || (c + 1000) % 2.5 >= 1 ? M.PLAZA : M.COURT; // the drive, and the bays' lines
  }

  /** Material of a pixel at (x, y) inside small zone z: a regular plan for each kind of place. */
  zoneMaterial(z, x, y) {
    const dx = x - z.x, dy = y - z.y, hw = z.w / 2, hh = z.h / 2;
    const ax = Math.abs(dx), ay = Math.abs(dy), edge = ax > hw - 1 || ay > hh - 1;
    switch (z.look) {
      case 'malaab': // a fenced sandpit with a roundabout
        if (edge) return M.WALL;
        return near(dx, dy, hw * 0.55 + 1.2) && !near(dx, dy, hw * 0.55 - 0.5) ? M.AWNING : M.SAND;
      case 'square': // a round fountain basin on a paved square
        if (near(dx, dy, 3)) return M.WATER;
        if (near(dx, dy, 5)) return M.ACCENT;
        return edge ? M.ACCENT : M.COURT;
      case 'masjed': // a square prayer hall with a dome, and a square minaret at one corner
        if (dx >= hw - 5 && dy <= -hh + 5) return M.ACCENT;
        if (near(dx, dy + 1, hw * 0.45 + 1) && !near(dx, dy + 1, hw * 0.45 - 0.5)) return M.ACCENT;
        return M.SHRINE;
      case 'medrsa': { // classrooms round an arcaded courtyard
        const cw = hw * 0.5, ch = hh * 0.5;
        if (ax < cw && ay < ch) return ax > cw - 1.5 || ay > ch - 1.5 ? M.ACCENT : M.COURT;
        return !edge && ay > ch && Math.floor(ax + 4) % 8 === 0 ? M.WALL : M.SHRINE;
      }
      case 'helipad': { // marked as ICAO's rules have it, for a helicopter about 12 m across its rotor
        const r = Math.sqrt(dx * dx + dy * dy), hy = dy - 0.5;
        if (edge) return (Math.floor(dx + hw) + Math.floor(dy + hh)) % 8 < 2 ? M.ACCENT : M.COURT; // the safety area's lit edge
        if (Math.max(ax, ay) >= 11.5 && Math.max(ax, ay) < 12.5) return Math.floor(Math.min(ax, ay) + 0.5) % 4 < 2 ? M.COURT : M.PLAZA; // the FATO, dashed (24 m)
        if (Math.max(ax, ay) >= 6.5 && Math.max(ax, ay) < 7.5) return M.COURT; // the touchdown and lift-off area (14 m)
        if (r >= 3 && r < 4) return M.COURT; // the touchdown circle, 6 m across inside
        if ((ax >= 1 && ax < 2 && Math.abs(hy) < 2.5) || (ax < 2 && Math.abs(hy) < 0.5)) return M.COURT; // the H, 4 × 5 m
        return M.PLAZA;
      }
      case 'pitch': { // a full-size pitch marked out as the rules say, its goals in the metre of grass round it
        const lx = hw - 1, ly = hh - 1, gx = lx - ax, r = Math.sqrt(dx * dx + dy * dy), spot = Math.sqrt((gx - 11) * (gx - 11) + dy * dy);
        if (ax >= lx) return ay < 3.7 ? M.WALL : M.GRASS;
        if (ay >= ly) return M.GRASS;
        const line = gx < 1 || ay >= ly - 1 || ax < 0.5 || (r >= 8.65 && r < 9.65) || r < 0.8 // touch, goal and halfway lines, the centre circle and spot
          || (gx >= 16 && gx < 17 && ay < 20.15) || (gx < 16.5 && ay >= 19.65 && ay < 20.65) // the penalty area
          || (gx >= 5 && gx < 6 && ay < 9.15) || (gx < 5.5 && ay >= 8.65 && ay < 9.65) // the goal area
          || spot < 0.8 || (spot >= 8.65 && spot < 9.65 && gx > 16.5); // the penalty spot and arc
        return line ? M.COURT : M.GRASS;
      }
      case 'university': { // symmetric about its axis: the gate through the south range, a planted quad, the domed library facing it across the quad, a lecture theatre either side
        const d = 18; // the ranges' depth
        if (dy > 0 && ax < 2.5 && ay > hh - d - 1) return M.PATH; // the gate, through the south range
        if (edge) return M.WALL;
        if (ax < hw - d && ay < hh - d) { // the quad
          if (ax > hw - d - 1.5 || ay > hh - d - 1.5) return M.ACCENT; // its arcade
          if (near(dx, dy, 2.5)) return M.WATER;
          if (near(dx, dy, 5) || ax < 1.2 || ay < 1.2) return M.PATH;
          return grid(ax + 3.5, ay + 3.5, 7, 2) ? M.TREE : M.GRASS;
        }
        const lib = Math.sqrt(dx * dx + (dy + hh - d / 2) * (dy + hh - d / 2)), th = Math.sqrt((ax - hw + d - 1) * (ax - hw + d - 1) + dy * dy);
        if (lib < d / 2 - 1) return lib > d / 2 - 2.5 ? M.ACCENT : M.COURT; // the library's dome
        if (ax > hw - d && ay < hh - d && th < d - 3) return Math.floor(th) % 3 ? M.STONE : M.COURT; // the lecture theatres' tiers, rising outwards from their stage on the quad
        return Math.floor((ay > hh - d ? ax : ay >= d - 3 ? ay : 0) + 6) % 12 === 0 ? M.WALL : M.SHRINE; // rooms (beyond the theatres)
      }
      default:
        return M.HOUSE;
    }
  }

  /** Material of a landmark pixel at (x, y): a regular plan inside a wall, one per look. */
  landmarkMaterial(l, x, y) {
    const dx = x - l.x, dy = y - l.y, hw = l.w / 2, hh = l.h / 2;
    const ax = Math.abs(dx), ay = Math.abs(dy), u = dx + hw, v = dy + hh; // u, v from the top-left corner
    if (ax > hw - 2 || ay > hh - 2) return M.WALL;
    switch (l.look) {
      case 'mosque': { // a courtyard with a fountain to the north, its minaret on the far wall, the prayer hall south
        if (ax < 5 && v < 13) return M.ACCENT; // the minaret
        const top = 14, bot = hh - 2;
        if (v >= top && v < bot && ax < hw - 10) {
          if (near(dx, v - (top + bot) / 2, 3)) return M.WATER;
          return v < top + 1 || v >= bot - 1 || ax >= hw - 11 ? M.ACCENT : M.COURT; // arcades round the courtyard
        }
        const domeY = hh - 16; // the dome over the prayer hall
        if (near(dx, dy - domeY, 10)) return near(dx, dy - domeY, 8) ? M.COURT : M.ACCENT;
        return v > hh && grid(u, v, 6, 1) ? M.WALL : M.STONE; // columns
      }
      case 'kasbah': { // corner towers, thick walls, four courtyards
        if ((ax > hw - 14) && (ay > hh - 14)) return M.ACCENT;
        if (ax < 2 || ay < 2) return M.WALL;
        const cx = hw / 2, cy = hh / 2;
        return Math.abs(ax - cx) < cx - 9 && Math.abs(ay - cy) < cy - 9 ? M.COURT : M.STONE;
      }
      case 'palace': // rooms round a garden courtyard, with a cross of pools
        if (ax < hw - 14 && ay < hh - 14) {
          if (ax > hw - 16 || ay > hh - 16) return M.ACCENT; // the arcade
          if ((ax < 2.5 && ay < hh - 20) || (ay < 2.5 && ax < hw - 22)) return M.WATER;
          return grid(u, v, 6, 2) ? M.TREE : M.GRASS;
        }
        return Math.floor(u) % 12 === 0 || Math.floor(v) % 12 === 0 ? M.WALL : M.STONE;
      case 'market': // stalls under striped awnings, between straight aisles
        if (ax < 2 || ay < 2 || Math.abs(ax - hw / 2) < 1.5) return M.PATH;
        return Math.floor(v) % 6 < 3 ? M.AWNING : M.STONE;
      case 'garden': // a chahar bagh: four beds, paths round and across, a fountain in the middle
        if (near(dx, dy, 4)) return M.WATER;
        if (near(dx, dy, 8)) return M.PATH;
        if (ax < 2 || ay < 2 || ax > hw - 6 || ay > hh - 6) return M.PATH;
        return grid(u, v, 6, 2) ? M.TREE : M.GRASS;
      case 'olives': // trees in neat rows, either side of a track
        if (ax < 2) return M.PATH;
        return grid(u - 2, v - 4, 8, 3) ? M.ROW : M.GRASS;
      case 'palms': { // staggered palms on sand
        const col = Math.floor((u - 4) / 10);
        return u > 4 && grid(u - 4, v - 4 + (col % 2) * 5, 10, 3) ? M.TREE : M.SAND;
      }
      default:
        return M.STONE;
    }
  }

  /** What sub-place `b` of the green garden is, and what one pixel of it is called (and whether that is a name of its own, kept as written). */
  gardenPlace(b) {
    if (b >= TN_AMENITY_AT) { const k = b - TN_AMENITY_AT, A = TN_AMENITY[TUNISIA.amenities[k][0]]; return A.own ? [amenityName(k).t, A.unit, true] : [`the ${A.e} ${amenityName(k).t}`, A.unit]; }
    if (b >= TN_FOUNTAIN) { const st = statue(b - TN_FOUNTAIN); return st ? [`the statue of ${st.who}`, 'stone'] : [`the fountain ${fountainName(b - TN_FOUNTAIN)}`, 'basin stone']; }
    if (b >= TN_PATH) return [this.garden.pathNames[b - TN_PATH], 'pebble'];
    if (b >= TN_POND) return [`the pond ${pondName(b - TN_POND)}`, 'ripple'];
    return TN_LANDS[b];
  }

  /**
   * Every named place, for searching the map, built when first asked for:
   * { entries: [{ id, t, a, e, kind, icon, x, y, box: [x0, y0, x1, y1], parts, quarter }], placeOf }.
   * kind is what it is ('Landmarks', 'Gates', 'Souks', 'Quarters', 'Mosques', 'Shops'…: search.js
   * arranges them); x, y its middle; placeOf the entry
   * each pixel belongs to (-1 for none), and parts the entries a place's highlight takes
   * in (the green garden, its amenities too). quarter is the quarter a house, square or
   * fountain is in (and for a quarter itself, area: true: its pixels are its quarterOf);
   * a gate has the side of the wall it is in, a souk its trade { t, a, e }.
   */
  directory() {
    if (this.dir) return this.dir;
    const S = this.blocks, entries = [], groups = new Map(), placeOf = new Int32Array(N * N).fill(-1);
    const shopKind = { qahwa: 'Cafés', mataam: 'Restaurants', hanout: 'Shops', attar: 'Shops', hammas: 'Shops', koucha: 'Shops', maktba: 'Shops',
      masjed: 'Mosques', medrsa: 'Schools', malaab: 'Playgrounds', parking: 'Car parks', hammam: 'Baths', jnina: 'Gardens',
      university: 'Landmarks', pitch: 'Landmarks', helipad: 'Landmarks' };
    const entryFor = (key, make) => {
      let g = groups.get(key);
      if (!g) { g = { id: entries.length, n: 0, sx: 0, sy: 0, box: [N, N, 0, 0], ...make() }; groups.set(key, g); entries.push(g); }
      return g;
    };
    const quarters = new Map();
    for (let i = 0; i < N * N; i++) {
      const [kind, a, b] = unpack(this.place[i]);
      let g = null;
      if (kind === KIND.LANDMARK && a === TN_LM && b >= TN_FOUNTAIN && b < TN_AMENITY_AT && statue(b - TN_FOUNTAIN)) {
        const st = statue(b - TN_FOUNTAIN);
        g = entryFor(`t${b}`, () => ({ t: st.t, a: st.a, e: st.e, kind: 'In the green garden', icon: 'statue' }));
      } else if (kind === KIND.LANDMARK && a === TN_LM && b >= TN_AMENITY_AT) {
        const k = b - TN_AMENITY_AT, T = TN_AMENITY[TUNISIA.amenities[k][0]], nm = amenityName(k);
        g = entryFor(`a${k}`, () => ({ t: nm.t, a: nm.a, e: T.e, kind: 'In the green garden', icon: T.icon }));
      } else if (kind === KIND.LANDMARK) {
        const l = LANDMARKS[a];
        g = entryFor(`l${a}`, () => ({ t: l.t, a: l.a, e: l.e, kind: 'Landmarks', icon: l.look }));
      } else if (kind === KIND.GATE) {
        const gt = this.gates[a];
        g = entryFor(`g${a}`, () => ({ t: gt.t, a: gt.a, e: gt.e, kind: 'Gates', icon: 'gate', side: gt.side }));
      } else if (kind === KIND.BRIDGE) {
        const k = this.soukName(this.bridges[a].key);
        g = entryFor(`b${a}`, () => ({ t: `Qantret ${k.trade.t}${k.qual.t}`, a: `قنطرة ${k.trade.a}${k.qual.a}`, e: 'bridge over the river', kind: 'Bridges', icon: 'bridge' }));
      } else if (kind === KIND.SOUK) {
        const k = this.soukName(pairKey(a, b));
        g = entryFor(`s${pairKey(a, b)}`, () => ({ t: k.t, a: k.a, e: k.e, kind: 'Souks', icon: null, trade: { t: `Souk ${k.trade.t}`, a: `سوق ${k.trade.a}`, e: `Market of ${k.trade.e}` } }));
      } else if (kind === KIND.RING && b) {
        g = entryFor(`p${b}`, () => ({ ...TN_PARK, kind: 'Car parks', icon: 'parking' }));
      } else if (kind === KIND.SABIL) {
        const w = WORDS[(a * 19 + 5) % WORDS.length];
        g = entryFor(`f${a}`, () => ({ t: `Sabil ${w.t}`, a: `سبيل ${w.a}`, e: 'public fountain', kind: 'Squares and fountains', icon: 'fountain' }));
      } else if (kind === KIND.SQUARE) {
        const w = WORDS[this.squares.get(a) ?? 0];
        g = entryFor(`q${a}`, () => ({ t: `Rahbet ${w.t}`, a: `رحبة ${w.a}`, e: 'square with a fountain', kind: 'Squares and fountains', icon: 'fountain' }));
      } else if (kind === KIND.HOUSE && PLACES[this.use[a]].icon && shopKind[this.use[a]] && !this.saleShops().has(a)) {
        const id = this.use[a] === 'parking' ? S.rep[a] : a, bld = this.building(id);
        g = entryFor(`h${id}`, () => ({ t: bld.t, a: bld.a, e: bld.e, kind: shopKind[this.use[a]], icon: bld.icon }));
      }
      const x = i % N, y = (i - x) / N;
      if (kind === KIND.HOUSE) { const q = this.quarterOf[i], c = quarters.get(q) || quarters.set(q, [0, 0, 0]).get(q); c[0] += x; c[1] += y; c[2]++; }
      if (!g) continue;
      placeOf[i] = g.id;
      g.n++; g.sx += x; g.sy += y;
      if (kind === KIND.HOUSE || kind === KIND.SABIL || kind === KIND.SQUARE) (g.qs ??= new Map()).set(this.quarterOf[i], (g.qs?.get(this.quarterOf[i]) || 0) + 1);
      g.box[0] = Math.min(g.box[0], x); g.box[1] = Math.min(g.box[1], y); g.box[2] = Math.max(g.box[2], x); g.box[3] = Math.max(g.box[3], y);
    }
    for (const g of entries) {
      g.x = g.sx / g.n + 0.5; g.y = g.sy / g.n + 0.5; g.parts = [g.id];
      if (g.qs) { g.quarter = [...g.qs].sort((p, r) => r[1] - p[1] || p[0] - r[0])[0][0]; delete g.qs; } // the quarter most of it is in
    }
    const garden = groups.get(`l${TN_LM}`);
    if (garden) for (const g of entries) if (g.kind === 'In the green garden') { garden.parts.push(g.id); g.box.forEach((v, k) => { garden.box[k] = k < 2 ? Math.min(garden.box[k], v) : Math.max(garden.box[k], v); }); }
    for (const [q, [sx, sy, n]] of [...quarters].sort((p, r) => p[0] - r[0])) {
      if (n < 500) continue;
      const box = [N, N, 0, 0];
      for (let i = 0; i < N * N; i++) {
        if (this.quarterOf[i] !== q || unpack(this.place[i])[0] !== KIND.HOUSE) continue;
        const x = i % N, y = (i - x) / N;
        box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
      }
      entries.push({ id: entries.length, ...this.quarter(q), e: 'quarter of the medina', kind: 'Quarters', icon: null, x: sx / n + 0.5, y: sy / n + 0.5, box, quarter: q, area: true, parts: [] });
    }
    this.dir = { entries, placeOf };
    return this.dir;
  }

  /**
   * A place from directory() as a mask to lay over the map, in colour [r, g, b]:
   * { canvas, x0, y0 } (its box, a pixel of the wall to a pixel of the canvas).
   */
  maskOf(entry, rgb) {
    const { placeOf } = this.directory(), [x0, y0, x1, y1] = entry.box, w = x1 - x0 + 1, h = y1 - y0 + 1;
    const img = new ImageData(w, h), d = img.data, parts = new Set(entry.parts), own = entry.cells && new Set(entry.cells);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * N + x;
        const inside = own ? own.has(i) : entry.area ? this.quarterOf[i] === entry.quarter && unpack(this.place[i])[0] !== KIND.RIVER : parts.has(placeOf[i]);
        if (!inside) continue;
        const o = ((y - y0) * w + (x - x0)) * 4;
        d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').putImageData(img, 0, 0);
    return { canvas, x0, y0 };
  }

  /**
   * A name for every house, shop, café and the rest, its own among those of its kind (and
   * unlike any other place's, the garden's cafés among them): each kind's
   * places in a scrambled order, taking houseName(0), houseName(1)… in turn.
   */
  nameHouses() {
    const S = this.blocks, byUse = new Map(), taken = new Set();
    for (let k = 0; k < TUNISIA.amenities.length; k++) taken.add(amenityName(k).t);
    for (const l of LANDMARKS) taken.add(l.t);
    for (let id = 0; id < S.sx.length; id++) {
      const u = this.use[id];
      if (!S.alive[id] && !this.zoneById.has(id)) continue; // (no house there)
      if (['masjed', 'pitch', 'helipad', 'university', 'square'].includes(u) || (u === 'parking' && S.rep[id] !== id)) continue;
      (byUse.get(u) || byUse.set(u, []).get(u)).push(id);
    }
    this.names = new Map();
    for (const [u, ids] of [...byUse].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const off = hs(ids.length, u.length, 71) % 997;
      let k = 0;
      for (const id of ids.sort((a, b) => hs(a, 16) - hs(b, 16) || a - b)) {
        let w;
        do w = houseName(k++, off); while (taken.has(`${PLACES[u].t} ${w.t}`));
        this.names.set(id, w);
      }
    }
  }

  /** The map as an RGBA image in one of the looks (see STYLES); cached. */
  paint(look, when = {}) {
    const key = `${look} ${when.season || ''} ${when.market ? 'market' : ''} ${when.ramadan ? 'ramadan' : ''}`;
    let out = this.painted.get(key);
    if (out) return out;
    const st = STYLES[look], { mat, quarterOf } = this, tones = st.houseTones;
    out = new Uint8ClampedArray(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      const m = mat[i], c = m === M.HOUSE && tones ? tones[hs(quarterOf[i], 3) % tones.length] : st.c[m];
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
    }
    const dim = { day: 1, dusk: 0.78, evening: 0.42, night: 0.2 }[look];
    const put = (i, c, k = dim) => { out[i * 4] = c[0] * k; out[i * 4 + 1] = c[1] * k; out[i * 4 + 2] = c[2] * k; };
    // The seasons in the plantings: blossom in spring, ripe wheat in summer, dates and
    // olives in autumn, oranges in winter.
    if (when.season) {
      for (let i = 0; i < N * N; i++) {
        const life = this.life[i];
        if (!life) continue;
        const m = mat[i], x = i % N, y = (i - x) / N, alt = (x + y) % 2 === 0;
        switch (`${when.season} ${life}`) {
          case 'spring 1': put(i, [252, 250, 242]); break; // orange blossom
          case 'spring 5': if (alt) put(i, [236, 160, 186]); break; // trees in flower
          case 'spring 2': case 'winter 2': if (m === M.SAND) put(i, st.c[M.GRASS], 1); break; // young wheat
          case 'summer 2': put(i, m === M.ROW ? [196, 156, 70] : [226, 190, 96]); break; // ripe wheat
          case 'autumn 2': put(i, m === M.ROW ? [140, 104, 70] : [168, 128, 88]); break; // ploughed
          case 'autumn 3': if (x % 2 === 0) put(i, [84, 70, 96]); break; // olives to pick
          case 'autumn 4': if (alt) put(i, [176, 104, 48]); break; // dates
          case 'winter 1': if (alt) put(i, [236, 142, 40]); break; // oranges
          default:
        }
      }
    }
    // Market day: stalls under awnings all along the weekly market's souk.
    if (when.market) {
      const colours = [st.c[M.AWNING], [230, 190, 90], [90, 150, 205]];
      for (const i of this.stalls) { const x = i % N, y = (i - x) / N; put(i, colours[Math.floor((x + y) / 3) % 3], look === 'day' ? 1 : dim * 1.4); }
    }
    // After dark, lanterns along the souks and quays and at the fountains, squares and
    // gates; in Ramadan, strings of coloured lights across the souks too.
    const glow = { dusk: 0.3, evening: 0.6, night: 0.85 }[look] || 0;
    const light = (x0, y0, r, c, k) => {
      for (let y = Math.max(0, Math.floor(y0 - r)); y <= Math.min(N - 1, Math.ceil(y0 + r)); y++) {
        for (let x = Math.max(0, Math.floor(x0 - r)); x <= Math.min(N - 1, Math.ceil(x0 + r)); x++) {
          const d = Math.sqrt((x + 0.5 - x0) * (x + 0.5 - x0) + (y + 0.5 - y0) * (y + 0.5 - y0)) / r;
          if (d >= 1) continue;
          const f = k * (1 - d) * (1 - d), o = (y * N + x) * 4;
          out[o] += c[0] * f; out[o + 1] += c[1] * f; out[o + 2] += c[2] * f;
        }
      }
    };
    if (glow) {
      for (const [x, y] of this.lanterns) light(x, y, 6, [255, 190, 110], glow);
      if (when.ramadan) {
        const colours = [[255, 90, 90], [255, 214, 90], [110, 225, 130], [120, 170, 255]];
        this.festoons.forEach(([x, y], n) => light(x, y, 2.6, colours[n % 4], glow * 1.4));
      }
    }
    this.painted.set(key, out);
    return out;
  }

  /**
   * What grows where, for the seasons (life: 1 orange trees, 2 wheat, 3 olive trees, 4
   * palms, 5 trees that flower), and the weekly market's stalls along its souk's edges.
   */
  markLife() {
    const life = (this.life = new Uint8Array(N * N)), stalls = [];
    const look = (a) => LANDMARKS[a]?.look;
    // the weekly market: the souk passing nearest the grand market
    const market = LANDMARKS.find((l) => l.look === 'market');
    let marketSouk = -1, best = Infinity;
    for (const [k, line] of this.soukLines) {
      if (this.absorbed.has(k)) continue;
      for (const [x, y] of line) { const d = (x - market.x) * (x - market.x) + (y - market.y) * (y - market.y); if (d < best) { best = d; marketSouk = k; } }
    }
    for (let i = 0; i < N * N; i++) {
      const p = this.place[i], kind = Math.floor(p / (ID * ID)), a = Math.floor(p / ID) % ID, b = p % ID, m = this.mat[i];
      if (kind === KIND.LANDMARK && a === TN_LM && b < TN_PATH) {
        life[i] = b === TN_L.oranges && m === M.ROW ? 1 : b === TN_L.wheat ? 2 : b === TN_L.olives && m === M.ROW ? 3 : (b === TN_L.palms || b === TN_L.island || b === TN_L.islet) && m === M.TREE ? 4 : 0;
      } else if (kind === KIND.LANDMARK) {
        const l = look(a);
        life[i] = l === 'olives' && m === M.ROW ? 3 : l === 'palms' && m === M.TREE ? 4 : (l === 'garden' || l === 'palace') && m === M.TREE ? 5 : 0;
      } else if (kind === KIND.HOUSE && this.use[a] === 'jnina' && m === M.TREE) life[i] = 5;
      else if (kind === KIND.SOUK && pairKey(a, b) === marketSouk) {
        const x = i % N, edge = [i - 1, i + 1, i - N, i + N].some((j) => j >= 0 && j < N * N && Math.floor(this.place[j] / (ID * ID)) !== KIND.SOUK);
        if (edge && x > 0 && x < N - 1) stalls.push(i);
      }
    }
    this.stalls = stalls;
    this.marketSouk = marketSouk;
    // Lanterns: along the souks and quays, at the fountains, squares and gates.
    const lanterns = [], festoons = [];
    const along = (line, step, out, test) => {
      let run = 0;
      for (let k = 1; k < line.length; k++) {
        const [x, y] = line[k], dx = x - line[k - 1][0], dy = y - line[k - 1][1];
        run += Math.sqrt(dx * dx + dy * dy);
        if (run < step) continue;
        run = 0;
        if (x > 2 && y > 2 && x < N - 2 && y < N - 2 && test(this.place[Math.floor(y) * N + Math.floor(x)])) out.push([x, y]);
      }
    };
    const isSouk = (p) => Math.floor(p / (ID * ID)) === KIND.SOUK;
    for (const [k, line] of this.soukLines) {
      if (this.absorbed.get(k) === 'all') continue;
      along(line, 16, lanterns, isSouk);
      along(line, 6, festoons, isSouk);
    }
    for (const line of this.rivers) {
      for (const side of [-1, 1]) {
        const off = line.map(([x, y], k) => { const a2 = line[Math.max(0, k - 2)], b2 = line[Math.min(line.length - 1, k + 2)], dx = b2[0] - a2[0], dy = b2[1] - a2[1], l = Math.sqrt(dx * dx + dy * dy) || 1; return [x - (dy / l) * side * (RIVER_HALF + 2), y + (dx / l) * side * (RIVER_HALF + 2)]; });
        along(off, 22, lanterns, (p) => Math.floor(p / (ID * ID)) === KIND.QUAY);
      }
    }
    for (const f of this.sabils) for (const [dx, dy] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) lanterns.push([f.x + dx, f.y + dy]);
    for (const z of this.zones) if (z.look === 'square') for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lanterns.push([z.x + (dx * z.w) / 2, z.y + (dy * z.h) / 2]);
    for (const g of this.gates) lanterns.push(g.side === 0 ? [g.at, 6] : g.side === 1 ? [N - 6, g.at] : g.side === 2 ? [g.at, N - 6] : [6, g.at]);
    this.lanterns = lanterns;
    this.festoons = festoons;
  }

  /** Which pixels a walker can go along: lanes, souks, quays, squares, bridges, gates, car parks, and the garden's paths and amenities. */
  walkable() {
    const walk = new Uint8Array(N * N);
    const ok = new Set([KIND.LANE, KIND.SOUK, KIND.BRIDGE, KIND.SQUARE, KIND.GATE, KIND.RING, KIND.QUAY, KIND.SABIL]);
    for (let i = 0; i < N * N; i++) {
      const p = this.place[i], kind = Math.floor(p / (ID * ID)), a = Math.floor(p / ID) % ID, b = p % ID;
      walk[i] = ok.has(kind) || (kind === KIND.LANDMARK && (a === BRIDGE_LM || (a === TN_LM && b >= TN_PATH)))
        || (kind === KIND.HOUSE && this.use[a] === 'parking') ? 1 : 0;
    }
    return walk;
  }

  /**
   * The way on foot from (x0, y0) to (x1, y1), along the lanes and souks (A* over the
   * walkable pixels, from the nearest one to each end): { pts: [[x, y], …] (pixel
   * centres, thinned), metres, streets (the main ones passed, in order) } or null.
   */
  route(x0, y0, x1, y1) {
    const W = this.walk, nearestWalk = (x, y) => {
      for (let r = 0; r <= 80; r++) {
        let best = -1, bd = Infinity;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const X = x + dx, Y = y + dy, d = dx * dx + dy * dy;
            if (X >= 0 && Y >= 0 && X < N && Y < N && W[Y * N + X] && d < bd) { bd = d; best = Y * N + X; }
          }
        }
        if (best >= 0) return best;
      }
      return -1;
    };
    const s = nearestWalk(x0, y0), g = nearestWalk(x1, y1);
    if (s < 0 || g < 0) return null;
    const gx = g % N, gy = (g - gx) / N, h = (i) => { const dx = Math.abs((i % N) - gx), dy = Math.abs(Math.floor(i / N) - gy); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
    const cost = new Float64Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), heap = [], hf = [];
    const push = (i, f) => { // a binary heap of pixels by f
      heap.push(i); hf.push(f);
      let k = heap.length - 1;
      while (k > 0) { const pk = (k - 1) >> 1; if (hf[pk] <= hf[k]) break; [heap[pk], heap[k]] = [heap[k], heap[pk]]; [hf[pk], hf[k]] = [hf[k], hf[pk]]; k = pk; }
    };
    const pop = () => {
      const top = heap[0], li = heap.pop(), lf = hf.pop();
      if (heap.length) {
        heap[0] = li; hf[0] = lf;
        for (let k = 0; ;) {
          const l = 2 * k + 1, r = l + 1;
          let m = k;
          if (l < heap.length && hf[l] < hf[m]) m = l;
          if (r < heap.length && hf[r] < hf[m]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]]; [hf[m], hf[k]] = [hf[k], hf[m]]; k = m;
        }
      }
      return top;
    };
    cost[s] = 0; push(s, h(s));
    const steps = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
    while (heap.length) {
      const i = pop();
      if (i === g) break;
      if (done[i]) continue; // (already reached by a shorter way)
      done[i] = 1;
      const x = i % N, y = (i - x) / N;
      for (const [dx, dy, c] of steps) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
        const j = Y * N + X;
        if (!W[j] || (dx && dy && (!W[y * N + X] || !W[Y * N + x]))) continue; // (no cutting corners)
        const nc = cost[i] + c;
        if (nc < cost[j]) { cost[j] = nc; from[j] = i; push(j, nc + h(j)); }
      }
    }
    if (from[g] < 0 && g !== s) return null;
    const path = [];
    for (let i = g; i >= 0; i = i === s ? -1 : from[i]) path.push(i);
    path.reverse();
    const streets = [];
    for (const i of path) {
      const p = this.place[i], [kind, a, b] = unpack(p);
      const named = kind === KIND.LANE && this.laneNames?.has(pairKey(a, b)); // (a lane a grand shop has named)
      if (!named && kind !== KIND.SOUK && kind !== KIND.QUAY && kind !== KIND.RING && kind !== KIND.BRIDGE) continue;
      const t = this.address(i % N, Math.floor(i / N)).title;
      if (streets[streets.length - 1] !== t) streets.push(t);
    }
    const pts = path.filter((_, k) => k % 3 === 0 || k === path.length - 1).map((i) => [(i % N) + 0.5, Math.floor(i / N) + 0.5]);
    return { pts, metres: Math.round(cost[g]), streets: [...new Set(streets)] };
  }

  /**
   * Where boats go: a ferry calling at the green garden's piers along its coast (through
   * its sea), and feluccas up and down the river: [{ kind, pts, speed (px a second), boats }].
   */
  charts() {
    const voyages = [], water = this.water;
    // A ferry berths alongside a pier's landing, parallel to it, on whichever side its whole
    // hull has water under it (the garden's sea is too narrow to come in bow first).
    const { L: FL, W: FW } = BOAT.ferry, wet = (x, y) => water[Math.floor(y) * N + Math.floor(x)];
    const afloat = (x, y, hx, hy) => { // the hull at (x, y) heading (hx, hy): all in the water?
      for (let a = -FL / 2; a <= FL / 2; a += 1) for (let c = -FW / 2; c <= FW / 2; c += 1) if (!wet(x + hx * a - hy * c, y + hy * a + hx * c)) return false;
      return true;
    };
    const piers = this.garden.amenities.filter((A) => A.kind === 'ferry').map((A) => {
      const [ux, uy] = A.dir;
      for (const side of [1, -1]) {
        const along = 20 - FL / 2 + 1, off = 4 + FW / 2 + 0.8; // (the landing is 8 m across, out to 20 m)
        const x = A.cx + ux * along - uy * off * side, y = A.cy + uy * along + ux * off * side;
        if (afloat(x, y, ux, uy)) return { i: Math.floor(y) * N + Math.floor(x), head: [ux, uy] };
      }
      return null;
    }).filter(Boolean).sort((a, b) => Math.floor(a.i / N) - Math.floor(b.i / N)); // north to south along the coast
    const sail = (s, g) => { // the shortest way by water that keeps off the shore (mid-channel)
      const cost = new Float64Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), heap = [[0, s]];
      cost[s] = 0;
      const shore = (j) => 1 + 12 / Math.max(1, this.toLand[j]); // dearer close to land
      while (heap.length) {
        let k = 0;
        for (let n = 1; n < heap.length; n++) if (heap[n][0] < heap[k][0]) k = n; // (few open at once: a plain scan will do)
        const [c, i] = heap[k];
        heap[k] = heap[heap.length - 1]; heap.pop();
        if (i === g) break;
        if (c > cost[i]) continue;
        const x = i % N;
        for (const [j, step] of [[i - 1, 1], [i + 1, 1], [i - N, 1], [i + N, 1], [i - N - 1, 1.4142], [i - N + 1, 1.4142], [i + N - 1, 1.4142], [i + N + 1, 1.4142]]) {
          if (j < 0 || j >= N * N || !water[j] || Math.abs((j % N) - x) > 1) continue;
          const nc = c + step * shore(j);
          if (nc < cost[j]) { cost[j] = nc; from[j] = i; heap.push([nc, j]); }
        }
      }
      if (from[g] < 0) return [];
      const out = [];
      for (let i = g; i !== s; i = from[i]) out.push(i);
      out.push(s);
      return out.reverse().filter((_, k, all) => k % 4 === 0 || k === all.length - 1).map((i) => [(i % N) + 0.5, Math.floor(i / N) + 0.5]);
    };
    // Two ferry lines, the northern piers and the southern (so no two ferries share a pier):
    // pier to pier along the coast and back, waiting at each (about 18 km/h).
    for (const line of [piers.slice(0, Math.ceil(piers.length / 2)), piers.slice(Math.ceil(piers.length / 2))]) {
      const legs = [];
      const heads = [];
      for (let k = 1; k < line.length; k++) { const leg = sail(line[k - 1].i, line[k].i); if (leg.length > 1) { legs.push(leg); heads.push([line[k - 1].head, line[k].head]); } }
      if (legs.length) voyages.push({ kind: 'ferry', legs, heads, speed: 5, dwell: 8, boats: 1, lane: 0 });
    }
    // Feluccas: up and down the river, each in a lane of its own, on the river itself (not
    // the garden's sea, where the ferry runs), turning well before the wall.
    this.rivers.forEach((L, r) => {
      for (const side of [-1, 1]) {
        const pts = L.map(([x, y], k) => {
          const a = L[Math.max(0, k - 3)], b = L[Math.min(L.length - 1, k + 3)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
          return [x - (dy / l) * side * 6, y + (dx / l) * side * 6]; // (clear of the ferries' mid-channel course)
        }).filter(([x, y]) => x > 30 && x < N - 30 && water[Math.floor(y) * N + Math.floor(x)] === 1 && this.gardenDist(x, y) > SEA_W + 10).filter((_, k) => k % 3 === 0);
        if (pts.length > 10) voyages.push({ kind: 'felucca', legs: [pts], speed: 2 + 0.25 * (2 * r + (side > 0 ? 1 : 0)), dwell: 6, boats: 1, lane: 0 });
      }
    });
    return voyages;
  }

  /**
   * Where the boats are at time t (ms): [{ kind, x, y, dx, dy }]. Each sails its legs out
   * and back at its speed, waits at the end of each leg, and keeps to the right of its
   * way by its lane (so boats meeting on one course pass side by side), coming alongside
   * at the ends to dock.
   */
  boatsAt(t) {
    const out = [];
    for (const v of this.voyages) {
      if (!v.plan) {
        const legs = [...v.legs, ...v.legs.slice().reverse().map((L) => L.slice().reverse())];
        const heads = v.heads && [...v.heads, ...v.heads.slice().reverse().map(([a, b]) => [b, a])];
        v.plan = legs.map((pts, n) => {
          const at = [0];
          for (let k = 1; k < pts.length; k++) at.push(at[k - 1] + Math.sqrt((pts[k][0] - pts[k - 1][0]) ** 2 + (pts[k][1] - pts[k - 1][1]) ** 2));
          return { pts, at, len: at[at.length - 1], heads: heads?.[n] };
        });
        v.cycle = v.plan.reduce((sum, L) => sum + L.len / v.speed + v.dwell, 0);
      }
      for (let b = 0; b < v.boats; b++) {
        let s = (t / 1000 + (b * v.cycle) / v.boats) % v.cycle;
        for (const L of v.plan) {
          const go = L.len / v.speed;
          if (s >= go + v.dwell) { s -= go + v.dwell; continue; }
          const d = Math.min(s, go) * v.speed;
          let k = 1;
          while (k < L.pts.length - 1 && L.at[k] < d) k++;
          const [ax, ay] = L.pts[k - 1], [bx, by] = L.pts[k], f = Math.min(1, (d - L.at[k - 1]) / (L.at[k] - L.at[k - 1] || 1));
          const l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1;
          let dx = (bx - ax) / l, dy = (by - ay) / l;
          const lane = v.lane * Math.min(1, d / 15, (L.len - d) / 15); // (alongside the pier to dock)
          const x = ax + (bx - ax) * f - dy * lane, y = ay + (by - ay) * f + dx * lane;
          if (L.heads) { // coming round to lie alongside the pier over the last 12 m, and away from it over the first
            // (the ferries are double-ended, as small river ferries are: they reverse out rather than turn)
            for (const [h, w] of [[L.heads[0], 1 - d / 12], [L.heads[1], 1 - (L.len - d) / 12]]) {
              if (w <= 0) continue;
              const sg = dx * h[0] + dy * h[1] < 0 ? -1 : 1, k2 = Math.min(1, w);
              const hx = dx * (1 - k2) + h[0] * sg * k2, hy = dy * (1 - k2) + h[1] * sg * k2, hl = Math.sqrt(hx * hx + hy * hy) || 1;
              dx = hx / hl; dy = hy / hl;
            }
          }
          out.push({ kind: v.kind, x, y, dx, dy, ...BOAT[v.kind] });
          break;
        }
      }
    }
    return out;
  }

  /** Which gate's stretch of rampart (x, y) is on (the nearest gate on the nearest side). */
  gateIndex(x, y) {
    const d = [y, N - 1 - x, N - 1 - y, x];
    let side = 0;
    for (let s = 1; s < 4; s++) if (d[s] < d[side]) side = s;
    const along = (side === 0 || side === 2 ? x : y) + 0.5;
    let best = -1;
    this.gates.forEach((g, gi) => { if (g.side === side && (best < 0 || Math.abs(g.at - along) < Math.abs(this.gates[best].at - along))) best = gi; });
    return best;
  }

  along(x, y, gi) { const side = this.gates[gi].side; return side === 0 || side === 2 ? x + 0.5 : y + 0.5; }

  /**
   * The gates: wherever a souk meets the rampart (a main street always leads to a gate),
   * each of the eight old gates on the souk that meets the wall nearest it (within 80 px;
   * else where it was, a lane leading in), and a gate of its own named for every other
   * souk that does, at least GATE_GAP from the next; a souk that would meet the wall closer
   * than that gives way all along instead. Each is wide enough for its souk however it
   * meets the wall: this.gates = [{ side, at, half, t, a, e }], in order round the wall.
   */
  placeGates() {
    const meets = []; // [side, at, half] where a souk crosses the wall's inner face
    const edge = (x, y) => Math.min(x, y, N - x, N - y);
    for (const [key, line] of [...this.soukLines].sort((a, b) => a[0] - b[0])) {
      if (this.absorbed.has(key)) continue;
      for (let s = 1; s < line.length; s++) {
        const [ax, ay] = line[s - 1], [bx, by] = line[s];
        if ((edge(ax, ay) < RAMPART + 1) === (edge(bx, by) < RAMPART + 1)) continue;
        const [x, y] = edge(ax, ay) < edge(bx, by) ? [ax, ay] : [bx, by], d = [y, N - x, N - y, x];
        const side = d.indexOf(Math.min(...d)), at = side === 0 || side === 2 ? x : y;
        if (at < 12 || at > N - 12) continue; // (not into a corner)
        const dx = bx - ax, dy = by - ay, l = Math.sqrt(dx * dx + dy * dy) || 1, square = Math.abs(side === 0 || side === 2 ? dy : dx) / l; // cos of its angle to the wall's normal
        meets.push({ side, at, half: Math.max(GATE_HALF, SOUK_W / 2 / Math.max(0.5, square) + 1), key });
      }
    }
    const taken = new Set(), used = new Set();
    this.gates = GATES.map((g) => {
      const m = meets.filter((c) => c.side === g.side && !taken.has(c) && Math.abs(c.at - g.at) < 80).sort((a, b) => Math.abs(a.at - g.at) - Math.abs(b.at - g.at))[0];
      if (m) taken.add(m);
      used.add(g.t);
      return { ...g, at: m ? Math.round(m.at) : g.at, half: m ? m.half : GATE_HALF };
    });
    for (const c of meets) {
      if (taken.has(c)) continue;
      if (this.gates.some((g) => g.side === c.side && Math.abs(g.at - c.at) < GATE_GAP)) { this.absorbed.set(c.key, 'all'); continue; }
      let n = hs(c.key, 23) % WORDS.length;
      while (used.has(`Bab ${WORDS[n].t}`)) n = (n + 1) % WORDS.length;
      const w = WORDS[n];
      used.add(`Bab ${w.t}`);
      this.gates.push({ side: c.side, at: Math.round(c.at), half: c.half, t: `Bab ${w.t}`, a: `باب ${w.a}`, e: `Gate of ${w.e}` });
    }
    this.gates.sort((a, b) => a.side - b.side || a.at - b.at);
  }

  quarterWord(id) { return WORDS[(id * 29 + 7) % WORDS.length]; } // 29 is coprime with 51: every quarter gets its own word

  quarter(id) {
    const w = this.quarterWord(id);
    return { t: `Houmet ${w.t}`, a: `حومة ${w.a}`, e: `Quarter of ${w.e}` };
  }

  /** Lane k's name: its own, or (named by a grand shop: setOwners) the shop's. */
  laneName(k) {
    const s = this.streets.get(k);
    const n = s ? s.name : 0, own = this.laneNames?.get(k);
    const type = LANE_TYPES[n % LANE_TYPES.length], w = own ? { t: own, a: own, e: own } : WORDS[Math.floor(n / LANE_TYPES.length)];
    return { t: `${type.t} ${w.t}`, a: `${type.a} ${w.a}`, e: `${type.e} of ${w.e}`, quarter: s ? s.quarter : 0 };
  }

  /** The lanes nearest shop `sh` (from saleShops), within 40 pixels of it: their keys, nearest first. */
  lanesNear(sh) {
    const R = 40, near = new Map();
    for (let y = Math.max(0, sh.y - R); y < Math.min(N, sh.y + sh.h + R); y++) {
      for (let x = Math.max(0, sh.x - R); x < Math.min(N, sh.x + sh.w + R); x++) {
        const [kind, a, b] = unpack(this.place[y * N + x]);
        if (kind !== KIND.LANE) continue;
        const d = Math.hypot(Math.max(sh.x - x, 0, x - (sh.x + sh.w - 1)), Math.max(sh.y - y, 0, y - (sh.y + sh.h - 1))), k = pairKey(a, b);
        if (!near.has(k) || d < near.get(k)) near.set(k, d);
      }
    }
    return [...near].sort((p, r) => p[1] - r[1] || p[0] - r[0]).map(([k]) => k);
  }

  /** The lane shop `id` names (a grand shop's naming right), as laneName gives it, or null. */
  laneNamedBy(id) {
    const k = this.namedLanes?.get(id);
    return k === undefined ? null : this.laneName(k);
  }

  soukName(k) {
    const n = this.souks.get(k) ?? 0;
    const tr = TRADES[n % TRADES.length], q = SOUK_QUALIFIERS[Math.floor(n / TRADES.length)];
    return { t: `Souk ${tr.t}${q.t}`, a: `سوق ${tr.a}${q.a}`, e: `${q.e ? `The ${q.e} market` : 'Market'} of ${tr.e}`, trade: tr, qual: q };
  }

  /** What house cell `id` is, and its name: { t, a, e, unit, icon }. */
  building(id) {
    const pl = PLACES[this.use[id]];
    if (this.saleShops().has(id)) { // a shop for sale: its own name once claimed (setOwners)
      const o = this.owners?.get(id);
      return o ? { t: o.name, a: '', e: SHOP_CATEGORIES[o.category]?.[0] || '', unit: 'floor tile', icon: SHOP_CATEGORIES[o.category]?.[1] || 'shop' }
        : { t: 'Shop for sale', a: 'محل للبيع', e: '', unit: 'floor tile', icon: 'sale' };
    }
    if (['pitch', 'helipad', 'university'].includes(this.use[id])) return { t: pl.t, a: pl.a, e: pl.e, unit: pl.unit, icon: pl.icon }; // the only ones
    // A quarter's mosque takes the quarter's name; a car park its row's; other places a name of their own (nameHouses).
    const w = this.use[id] === 'masjed' ? this.quarterWord(this.masjedQuarter.get(id))
      : this.names.get(this.use[id] === 'parking' ? this.blocks.rep[id] : id) || WORDS[hs(id, 16) % WORDS.length];
    return { t: `${pl.t} ${w.t}`, a: `${pl.a} ${w.a}`, e: pl.e, unit: pl.unit, icon: pl.icon };
  }

  /** The shop (or café, restaurant…) at pixel (x, y): its house id, or -1. */
  shopAt(x, y) {
    const [kind, a] = unpack(this.place[y * N + x]);
    return kind === KIND.HOUSE && SHOP_USES.has(this.use[a]) ? a : -1;
  }

  /**
   * The shops for sale: those whose plots fill nine tenths or more of the rectangle round them
   * (square to the map). Each is claimed whole but for its walls, the ring of its pixels along
   * its edge, which stay the map's: { id, cells (its inside, in order), walls, core { x, y, w, h }
   * (the largest rectangle inside it: the full price), rest (its other inside pixels: the
   * lower price), x, y, w, h (the box round its inside) }.
   */
  saleShops() {
    if (this.sale) return this.sale;
    this.sale = new Map();
    for (let id = 0; id < this.use.length; id++) {
      if (!SHOP_USES.has(this.use[id])) continue;
      const cells = this.shopCells(id);
      if (!cells.length) continue;
      const box = (list) => {
        let x0 = N, y0 = N, x1 = -1, y1 = -1;
        for (const i of list) { const x = i % N, y = (i - x) / N; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
      };
      const b = box(cells);
      if (cells.length < SALE_FILL * b.w * b.h) continue;
      const own = new Set(cells), inside = [], walls = [];
      for (const i of cells) (own.has(i - 1) && own.has(i + 1) && own.has(i - N) && own.has(i + N) ? inside : walls).push(i);
      if (inside.length < 4) continue;
      const ib = box(inside), core = largestRect(new Set(inside), ib);
      this.sale.set(id, { id, cells: inside, walls, core, rest: inside.length - core.w * core.h, ...ib });
    }
    return this.sale;
  }

  /**
   * Who has the shops for sale that are claimed: [[shop id, name, category, url, , colour, ,
   * featured], …] (from the server, in the order they were bought). Each grand shop names
   * the nearest lane no earlier one has: in addresses, labels and walking directions.
   */
  setOwners(list) {
    this.owners = new Map((list || []).map(([id, name, category, url, , color, , featured]) => [id, { name, category, url, color, featured: !!featured }]));
    this.biz = null;
    this.laneNames = new Map();
    this.namedLanes = new Map();
    for (const [id, o] of this.owners) {
      const sh = this.saleShops().get(id);
      if (!sh || !TIERS[tierOf(sh.cells.length)].names) continue;
      const k = this.lanesNear(sh).find((key) => !this.laneNames.has(key));
      if (k === undefined) continue;
      this.laneNames.set(k, o.name);
      this.namedLanes.set(id, k);
    }
    for (const l of this.labels.lanes) if (l.key !== undefined) l.t = this.laneName(l.key).t;
    for (const p of this.labels.places) {
      if (p.sale === undefined) continue;
      const o = this.owners.get(p.sale), cat = SHOP_CATEGORIES[o?.category];
      Object.assign(p, o ? { t: o.name, a: '', e: cat?.[0] || '', icon: cat?.[1] || 'shop', url: o.url } : { ...SALE_LABEL(this.sale.get(p.sale)), url: null });
    }
  }

  /**
   * The claimed shops, as places for the search's directory (kind 'Businesses'): like
   * directory()'s entries, with `shop` (its id) and `cells` (all of it, for its mask).
   */
  businesses() {
    if (this.biz) return this.biz;
    this.biz = [];
    for (const [id, o] of this.owners || []) {
      const sh = this.saleShops().get(id), cat = SHOP_CATEGORIES[o.category];
      if (!sh) continue;
      const reach = reachOf(sh.cells.length, o.featured), lane = this.laneNamedBy(id);
      const cells = [...sh.cells, ...sh.walls], box = [N, N, 0, 0];
      for (const i of cells) { const x = i % N, y = (i - x) / N; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
      this.biz.push({
        id: `biz${id}`, shop: id, t: o.name, a: '', e: cat?.[0] || 'business', kind: 'Businesses', icon: cat?.[1] || 'shop', color: o.color,
        rank: TIERS[reach].rank, note: lane ? `names ${lane.t}` : null, // (the grand and featured first in the list)
        x: sh.core.x + sh.core.w / 2, y: sh.core.y + sh.core.h / 2, box, cells, parts: [],
        quarter: this.quarterOf[sh.cells[0]],
      });
    }
    return this.biz;
  }

  /** The pixels (y * N + x, in order) of shop `id`: all of it, the whole plot claimed at once. */
  shopCells(id) {
    if (!this.shopIndex) {
      this.shopIndex = new Map();
      for (let i = 0; i < N * N; i++) {
        const [kind, a] = unpack(this.place[i]);
        if (kind === KIND.HOUSE && SHOP_USES.has(this.use[a])) (this.shopIndex.get(a) || this.shopIndex.set(a, []).get(a)).push(i);
      }
    }
    return this.shopIndex.get(id) || [];
  }

  /**
   * The address of pixel (x, y):
   *   { kind, title, ar, gloss, detail, place, quarter: { t, a }, text }
   * e.g. title "7 Zenqet el-Qamar", ar "7 زنقة القمر", gloss "Alley of the moon",
   *      detail "Qahwet el-Fell, table 23", place "café", quarter "Houmet el-Yasmin".
   */
  address(x, y) {
    const i = y * N + x, p = this.place[i], n = this.number[i];
    const [kind, a, b] = unpack(p);
    let title, ar, gloss, detail, place = '', q, door = null, own = false;
    const here = () => this.quarter(this.quarterOf[i]);
    const cap = (s) => s[0].toUpperCase() + s.slice(1);
    switch (kind) {
      case KIND.HOUSE: {
        // On the lane by it, or (for the shops and houses in a row) on the souk or quay it faces.
        const fr = b === OPEN ? this.front.get(a) : null, bld = this.building(a);
        const st = !fr ? this.laneName(pairKey(this.blocks.rep[a], b)) : fr.souk !== undefined ? this.soukName(fr.souk) : fr.ring !== undefined ? LANDMARKS[fr.ring].ring : QUAY_NAME;
        const num = fr ? fr.num : this.houseNo.get(p);
        title = `${num} ${st.t}`; ar = `${num} ${st.a}`; gloss = st.e; // number first, as on Tunisian addresses
        detail = `${bld.t}, ${bld.unit} ${n}`; place = bld.e; q = fr ? here() : this.quarter(st.quarter);
        // a front door of its own, for a house (not a mosque, school, pitch or the like)
        if (!['masjed', 'medrsa', 'malaab', 'pitch', 'helipad', 'university', 'parking'].includes(this.use[a])) door = { seed: a, num };
        break;
      }
      case KIND.LANDMARK: {
        const l = LANDMARKS[a], [where, unit, mine] = b ? this.gardenPlace(b) : [null, l.unit];
        own = !!mine;
        title = l.t; ar = l.a; gloss = l.e; detail = where ? `${where}, ${unit} ${n}` : `${cap(unit)} ${n}`; place = 'landmark'; q = here();
        break;
      }
      case KIND.RING: {
        const r = b ? TN_PARK : LANDMARKS[a].ring;
        title = r.t; ar = r.a; gloss = r.e; detail = b ? `Bay ${n}` : `Cobblestone ${n}`; if (b) place = 'car park'; q = here();
        break;
      }
      case KIND.LANE: {
        const lane = this.laneName(pairKey(a, b));
        title = lane.t; ar = lane.a; gloss = lane.e; detail = `Cobblestone ${n}`; q = this.quarter(lane.quarter);
        break;
      }
      case KIND.SOUK: {
        const s = this.soukName(pairKey(a, b));
        title = s.t; ar = s.a; gloss = s.e; detail = `Stall ${n}`; place = 'market street'; q = here();
        break;
      }
      case KIND.BRIDGE: {
        const s = this.soukName(this.bridges[a].key);
        title = `Qantret ${s.trade.t}${s.qual.t}`; ar = `قنطرة ${s.trade.a}${s.qual.a}`; gloss = `Bridge of ${s.trade.e}`;
        detail = `Stone ${n}`; place = 'bridge'; q = here();
        break;
      }
      case KIND.RIVER:
        title = 'Oued en-Nour'; ar = 'واد النور'; gloss = 'River of light';
        detail = `Mooring ${n}, ${a === 0 ? 'north' : 'south'} bank`; place = 'river'; q = here();
        break;
      case KIND.QUAY:
        title = QUAY_NAME.t; ar = QUAY_NAME.a; gloss = QUAY_NAME.e;
        detail = `Cobblestone ${n}, ${a === 0 ? 'north' : 'south'} bank`; place = 'quay'; q = here();
        break;
      case KIND.SABIL: {
        const w = WORDS[(a * 19 + 5) % WORDS.length]; // (19 shares no factor with the 51 words: each fountain its own)
        title = `Sabil ${w.t}`; ar = `سبيل ${w.a}`; gloss = `Public fountain of ${w.e}`; detail = `Stone ${n}`; place = 'public fountain'; q = here();
        break;
      }
      case KIND.SQUARE: {
        const w = WORDS[this.squares.get(a) ?? 0];
        title = `Rahbet ${w.t}`; ar = `رحبة ${w.a}`; gloss = `Square of ${w.e}`; detail = `Tile ${n}`; place = 'square'; q = here();
        break;
      }
      case KIND.RAMPART:
        title = 'Sour el-Medina'; ar = 'سور المدينة'; gloss = 'The city wall';
        detail = `Stone ${n}, by ${this.gates[a].t}`; place = 'rampart'; q = here();
        break;
      case KIND.GATE:
        title = this.gates[a].t; ar = this.gates[a].a; gloss = this.gates[a].e; detail = `Threshold ${n}`; place = 'gate'; q = here();
        break;
      default:
        return null;
    }
    const d = kind === KIND.HOUSE || own ? detail : detail[0].toLowerCase() + detail.slice(1); // "…, stall 4", but "…, Dar el-Fell"
    return { kind, title, ar, gloss, detail, place, quarter: q, door, text: `${title}, ${d}, ${q.t}` };
  }

  /**
   * Where to write names and draw icons: at a pixel of each lane or souk near its
   * middle, turned along it (from the spread of its pixels nearby); everything else at
   * its middle.
   */
  makeLabels(stats) {
    const best = new Map(); // place → [distance², i] of its pixel nearest its centroid
    for (let i = 0; i < N * N; i++) {
      const p = this.place[i], kind = Math.floor(p / (ID * ID));
      if (kind !== KIND.LANE && kind !== KIND.SOUK) continue;
      const s = stats.get(p), x = (i % N) + 0.5, y = Math.floor(i / N) + 0.5;
      const d = (x - s.x / s.n) ** 2 + (y - s.y / s.n) ** 2, b = best.get(p);
      if (!b || d < b[0]) best.set(p, [d, i]);
    }
    const lanes = [], souks = [], places = [], landmarks = [], bridges = [], squares = [];
    for (const [p, s] of stats) {
      const [kind, a, b] = unpack(p), cx = s.x / s.n, cy = s.y / s.n;
      if (kind === KIND.LANE || kind === KIND.SOUK) {
        if (s.n < (kind === KIND.LANE ? 40 : 80)) continue;
        const i = best.get(p)[1], x = i % N, y = Math.floor(i / N), r = kind === KIND.LANE ? 16 : 28;
        // Direction of the street around (x, y): the main axis of its pixels within r.
        let n = 0, mx = 0, my = 0, sxx = 0, syy = 0, sxy = 0;
        for (let yy = Math.max(0, y - r); yy <= Math.min(N - 1, y + r); yy++) {
          for (let xx = Math.max(0, x - r); xx <= Math.min(N - 1, x + r); xx++) {
            if (this.place[yy * N + xx] !== p) continue;
            n++; mx += xx; my += yy; sxx += xx * xx; syy += yy * yy; sxy += xx * yy;
          }
        }
        mx /= n; my /= n;
        let ang = 0.5 * Math.atan2(2 * (sxy / n - mx * my), (sxx / n - mx * mx) - (syy / n - my * my));
        if (ang > Math.PI / 2) ang -= Math.PI;
        if (ang < -Math.PI / 2) ang += Math.PI;
        const len = s.n / (kind === KIND.LANE ? LANE_W : SOUK_W);
        if (kind === KIND.LANE) lanes.push({ x: x + 0.5, y: y + 0.5, ang, len, t: this.laneName(pairKey(a, b)).t, key: pairKey(a, b) });
        else { const k = this.soukName(pairKey(a, b)); souks.push({ x: x + 0.5, y: y + 0.5, ang, len, t: k.t, a: k.a }); }
      } else if (kind === KIND.LANDMARK) {
        const l = LANDMARKS[a];
        const at = l.w || a === TN_LM; // (the green garden's name goes where its x and y say)
        landmarks.push({ x: at ? l.x : cx, y: at ? l.y : cy, t: l.t, a: l.a, e: l.e, icon: l.look });
        // The street around it, named along its top side.
        if (l.ring && l.w) lanes.push({ x: l.x, y: l.y - l.h / 2 - RING / 2, ang: 0, len: l.w, t: l.ring.t });
      } else if (kind === KIND.BRIDGE) {
        const k = this.soukName(this.bridges[a].key);
        if (s.n > 30) bridges.push({ x: cx, y: cy, t: `Qantret ${k.trade.t}${k.qual.t}`, a: `قنطرة ${k.trade.a}${k.qual.a}`, e: 'bridge over the river' });
      } else if (kind === KIND.SABIL) {
        const f = this.sabils[a], w = WORDS[(a * 19 + 5) % WORDS.length];
        places.push({ x: f.x, y: f.y, t: `Sabil ${w.t}`, a: `سبيل ${w.a}`, e: 'public fountain', icon: 'fountain', size: 14 });
      } else if (kind === KIND.SQUARE) {
        const z = this.zoneById.get(a), w = WORDS[this.squares.get(a) ?? 0];
        squares.push({ x: z.x, y: z.y, t: `Rahbet ${w.t}`, a: `رحبة ${w.a}`, e: 'square with a fountain' });
      } else if (kind === KIND.HOUSE && s.n > 20 && PLACES[this.use[a]].icon && !this.saleShops().has(a)) {
        const bld = this.building(a), z = this.zoneById.get(a); // zones: at their middle
        places.push({ x: z ? z.x : cx, y: z ? z.y : cy, t: bld.t, a: bld.a, e: bld.e, icon: bld.icon, size: Math.sqrt(s.n), mosque: bld.icon === 'masjed' });
      }
    }
    // the shops for sale (each its own, once claimed: see setOwners), at the middle of the rectangle inside
    for (const sh of this.saleShops().values()) places.push({ x: sh.core.x + sh.core.w / 2, y: sh.core.y + sh.core.h / 2, ...SALE_LABEL(sh), size: sh.w, sale: sh.id });
    // the green garden's car park, and its amenities, with the shops, cafés and the rest
    for (const e of this.entrances) if (e.park) places.push({ x: e.x + (e.nx * e.depth) / 2, y: e.y + (e.ny * e.depth) / 2, ...TN_PARK, icon: 'parking', size: Math.sqrt(2 * e.half * e.depth) });
    TUNISIA.towns.forEach((P, c) => { const st = statue(c), [x, y] = tnAt(P); if (st) places.push({ x, y, t: st.t, a: st.a, e: st.e, icon: 'statue', size: 16 }); });
    for (const A of this.garden.amenities) {
      const T = TN_AMENITY[A.kind], at = A.kind === 'ferry' ? [A.cx + A.dir[0] * 6, A.cy + A.dir[1] * 6] : [A.cx, A.cy];
      places.push({ x: at[0], y: at[1], t: amenityName(A.n).t, a: amenityName(A.n).a, e: T.e, icon: T.icon, size: A.wide || 16 });
    }
    const quarters = [];
    const qs = new Map(); // quarter centroids, from their houses
    for (let i = 0; i < N * N; i += 7) {
      if (Math.floor(this.place[i] / (ID * ID)) !== KIND.HOUSE) continue;
      const q = this.quarterOf[i], s = qs.get(q) || { x: 0, y: 0, n: 0 };
      s.x += i % N; s.y += Math.floor(i / N); s.n++;
      qs.set(q, s);
    }
    for (const [id, s] of qs) {
      if (s.n < 500) continue;
      const x = s.x / s.n, y = s.y / s.n;
      if (x < 50 || x > 950 || y < 50 || y > 950 || this.waterDist(x, y) < 30 || this.gardenDist(x, y) < 20) continue;
      if (landmarkAt(x, y, 30) >= 0 || this.zones.some((z) => around(z, x, y) < 20)) continue; // (not over a landmark or a zone)
      quarters.push({ x, y, ...this.quarter(id) });
    }
    // the river's name along its middle, twice to the west and once to the east (never upside down)
    const river = [[0, 0.3], [0, 0.72], [1, 0.5]].map(([r, t]) => {
      const f = this.riverFrame(r, Math.floor(this.rivers[r].length * t));
      return { x: f.x, y: f.y, ang: Math.atan2(f.tx < 0 ? -f.ty : f.ty, Math.abs(f.tx)) };
    });
    return { lanes, souks, quarters, places, landmarks, bridges, squares, river, gates: this.gates };
  }
}

let shared = null;
/** The medina, built on first use (under a second) and shared afterwards. */
export function getMedina() { return (shared ??= new Medina()); }
export function medinaReady() { return !!shared; }

/**
 * Show the address of pixel (x, y) in an .addr element (see index.html): name and
 * Arabic on one line (the English meaning as a tooltip), then house or place and quarter.
 */
export function renderAddress(box, x, y) {
  const a = getMedina().address(x, y);
  box.querySelector('.addr-t').textContent = a.title;
  const ar = box.querySelector('.addr-ar');
  ar.textContent = a.ar;
  ar.title = a.gloss;
  box.querySelector('.addr-detail').textContent = `${a.detail}${a.kind === KIND.HOUSE && a.place && a.place !== 'house' ? ` (${a.place})` : ''} · ${a.quarter.t}`;
  const d = box.querySelector('.addr-door'); // its front door, if it has one
  if (d) {
    d.hidden = !a.door;
    d.innerHTML = a.door ? door(a.door.seed, document.documentElement.dataset.look || 'day', a.door.num, true) : '';
  }
  box.hidden = false;
  return a;
}

// ---------------------------------------------------------------- icons

// Line drawings in a -1…1 box, stroked in the look's icon colour.
const ICONS = {
  mosque(c) { // the Great Mosque: a dome and a square minaret
    c.moveTo(-0.85, 0.7); c.lineTo(0.35, 0.7); c.moveTo(-0.7, 0.7); c.lineTo(-0.7, 0.15); c.arc(-0.25, 0.15, 0.45, Math.PI, 0); c.lineTo(0.2, 0.7);
    c.moveTo(0.45, 0.7); c.lineTo(0.45, -0.6); c.lineTo(0.75, -0.6); c.lineTo(0.75, 0.7);
    c.moveTo(0.52, -0.6); c.lineTo(0.52, -0.85); c.lineTo(0.68, -0.85); c.lineTo(0.68, -0.6);
  },
  masjed(c) { // a square Tunisian minaret
    c.moveTo(-0.28, 0.75); c.lineTo(-0.28, -0.45); c.lineTo(0.28, -0.45); c.lineTo(0.28, 0.75); c.closePath();
    c.moveTo(-0.16, -0.45); c.lineTo(-0.16, -0.8); c.lineTo(0.16, -0.8); c.lineTo(0.16, -0.45); c.moveTo(-0.28, 0.05); c.lineTo(0.28, 0.05);
  },
  market(c) { // an awning
    c.moveTo(-0.85, -0.3); c.lineTo(-0.6, -0.75); c.lineTo(0.6, -0.75); c.lineTo(0.85, -0.3);
    for (let k = 0; k < 4; k++) { const x = -0.85 + k * 0.425; c.moveTo(x, -0.3); c.arc(x + 0.2125, -0.3, 0.2125, Math.PI, 0, true); }
    c.moveTo(-0.7, -0.1); c.lineTo(-0.7, 0.75); c.moveTo(0.7, -0.1); c.lineTo(0.7, 0.75); c.moveTo(-0.85, 0.75); c.lineTo(0.85, 0.75);
  },
  cafe(c) {
    c.moveTo(-0.55, -0.15); c.lineTo(-0.45, 0.6); c.lineTo(0.3, 0.6); c.lineTo(0.4, -0.15); c.closePath();
    c.moveTo(0.4, 0.02); c.arc(0.5, 0.18, 0.18, -Math.PI / 2, Math.PI / 2);
    c.moveTo(-0.2, -0.35); c.quadraticCurveTo(-0.35, -0.55, -0.2, -0.8); c.moveTo(0.1, -0.35); c.quadraticCurveTo(-0.05, -0.55, 0.1, -0.8);
  },
  restaurant(c) { // fork and knife
    c.moveTo(-0.35, 0.8); c.lineTo(-0.35, -0.8); c.moveTo(-0.55, -0.8); c.lineTo(-0.55, -0.35); c.quadraticCurveTo(-0.35, -0.15, -0.15, -0.35); c.lineTo(-0.15, -0.8);
    c.moveTo(0.4, 0.8); c.lineTo(0.4, -0.8); c.quadraticCurveTo(0.75, -0.4, 0.4, 0);
  },
  shop(c) { c.rect(-0.55, -0.25, 1.1, 1); c.moveTo(-0.28, -0.25); c.arc(0, -0.25, 0.28, Math.PI, 0); },
  bakery(c) { // a round loaf
    c.moveTo(0.65, 0.1); c.arc(0, 0.1, 0.65, 0, Math.PI * 2);
    c.moveTo(-0.35, -0.2); c.lineTo(-0.15, 0.35); c.moveTo(0, -0.3); c.lineTo(0.2, 0.3); c.moveTo(0.3, -0.2); c.lineTo(0.42, 0.15);
  },
  spice(c) { c.moveTo(-0.4, -0.35); c.lineTo(-0.52, 0.75); c.lineTo(0.52, 0.75); c.lineTo(0.4, -0.35); c.closePath(); c.rect(-0.3, -0.7, 0.6, 0.35); },
  cone(c) { // a paper cone of roasted nuts
    c.moveTo(-0.55, -0.45); c.lineTo(0, 0.8); c.lineTo(0.55, -0.45); c.closePath();
    for (const [x, y] of [[-0.25, -0.62], [0.05, -0.7], [0.3, -0.6]]) { c.moveTo(x + 0.12, y); c.arc(x, y, 0.12, 0, Math.PI * 2); }
  },
  book(c) {
    c.moveTo(0, -0.5); c.lineTo(-0.8, -0.68); c.lineTo(-0.8, 0.55); c.lineTo(0, 0.72); c.lineTo(0.8, 0.55); c.lineTo(0.8, -0.68); c.closePath();
    c.moveTo(0, -0.5); c.lineTo(0, 0.72);
  },
  hammam(c) { // a dome with steam
    c.moveTo(-0.75, 0.7); c.lineTo(0.75, 0.7); c.moveTo(-0.6, 0.7); c.arc(0, 0.7, 0.6, Math.PI, 0);
    for (const x of [-0.3, 0, 0.3]) { c.moveTo(x, -0.3); c.quadraticCurveTo(x - 0.15, -0.5, x, -0.7); }
  },
  school(c) { // a slate on legs
    c.rect(-0.75, -0.6, 1.5, 1); c.moveTo(-0.5, -0.3); c.lineTo(0.3, -0.3); c.moveTo(-0.5, 0); c.lineTo(0.1, 0);
    c.moveTo(-0.4, 0.4); c.lineTo(-0.55, 0.85); c.moveTo(0.4, 0.4); c.lineTo(0.55, 0.85);
  },
  tree(c) { c.moveTo(0.55, -0.2); c.arc(0, -0.2, 0.55, 0, Math.PI * 2); c.moveTo(0, 0.35); c.lineTo(0, 0.85); },
  garden(c) { // two trees and a fountain
    c.moveTo(-0.17, -0.25); c.arc(-0.45, -0.25, 0.28, 0, Math.PI * 2); c.moveTo(0.73, -0.35); c.arc(0.45, -0.35, 0.28, 0, Math.PI * 2);
    c.moveTo(-0.45, 0.03); c.lineTo(-0.45, 0.6); c.moveTo(0.45, -0.07); c.lineTo(0.45, 0.6); c.moveTo(-0.85, 0.6); c.lineTo(0.85, 0.6);
    c.moveTo(0.12, 0.35); c.arc(0, 0.35, 0.12, 0, Math.PI * 2);
  },
  olives(c) { // an olive branch
    c.moveTo(-0.75, 0.65); c.quadraticCurveTo(0, 0.1, 0.75, -0.65);
    for (const t of [-0.45, -0.1, 0.25]) { c.moveTo(t + 0.28, -t * 0.9 - 0.12); c.ellipse(t + 0.12, -t * 0.9 - 0.12, 0.16, 0.08, -0.8, 0, Math.PI * 2); }
  },
  palms(c) {
    c.moveTo(0, 0.85); c.quadraticCurveTo(0.18, 0.2, 0, -0.35);
    c.moveTo(0, -0.35); c.quadraticCurveTo(-0.4, -0.7, -0.8, -0.3); c.moveTo(0, -0.35); c.quadraticCurveTo(0.4, -0.7, 0.8, -0.3);
    c.moveTo(0, -0.35); c.quadraticCurveTo(-0.25, -0.85, -0.45, -0.85); c.moveTo(0, -0.35); c.quadraticCurveTo(0.25, -0.85, 0.45, -0.85);
  },
  tunisia(c) { // the green garden's outline
    const pts = [[-0.2, -0.8], [0.07, -0.88], [0.16, -0.76], [0.31, -0.83], [0.22, -0.66], [0.32, -0.43], [0.25, -0.24], [0.12, -0.02],
      [0.42, 0.16], [0.25, 0.46], [0, 0.9], [-0.43, 0.09], [-0.34, -0.15], [-0.26, -0.38], [-0.24, -0.61]];
    pts.forEach(([x, y], k) => (k ? c.lineTo(x * 1.3, y) : c.moveTo(x * 1.3, y)));
    c.closePath();
  },
  ball(c) { // a football
    c.moveTo(0.75, 0); c.arc(0, 0, 0.75, 0, Math.PI * 2);
    c.moveTo(-0.22, -0.3); c.lineTo(0.22, -0.3); c.lineTo(0.36, 0.1); c.lineTo(0, 0.36); c.lineTo(-0.36, 0.1); c.closePath();
    c.moveTo(0, 0.36); c.lineTo(0, 0.75); c.moveTo(0.36, 0.1); c.lineTo(0.7, 0.25); c.moveTo(-0.36, 0.1); c.lineTo(-0.7, 0.25);
    c.moveTo(0.22, -0.3); c.lineTo(0.4, -0.62); c.moveTo(-0.22, -0.3); c.lineTo(-0.4, -0.62);
  },
  music(c) { // a note
    c.moveTo(-0.15, 0.55); c.arc(-0.38, 0.55, 0.23, 0, Math.PI * 2); c.moveTo(-0.15, 0.55); c.lineTo(-0.15, -0.75); c.lineTo(0.55, -0.55); c.lineTo(0.55, 0.35);
    c.moveTo(0.78, 0.35); c.arc(0.55, 0.35, 0.23, 0, Math.PI * 2); c.moveTo(-0.15, -0.4); c.lineTo(0.55, -0.2);
  },
  ferry(c) { // a little boat on the water
    c.moveTo(-0.8, 0.1); c.lineTo(0.8, 0.1); c.lineTo(0.5, 0.5); c.lineTo(-0.5, 0.5); c.closePath();
    c.moveTo(-0.3, 0.1); c.lineTo(-0.3, -0.3); c.lineTo(0.35, -0.3); c.lineTo(0.35, 0.1); c.moveTo(0, -0.3); c.lineTo(0, -0.7);
    c.moveTo(-0.85, 0.8); c.quadraticCurveTo(-0.6, 0.65, -0.4, 0.8); c.quadraticCurveTo(-0.2, 0.95, 0, 0.8); c.quadraticCurveTo(0.2, 0.65, 0.4, 0.8); c.quadraticCurveTo(0.6, 0.95, 0.85, 0.8);
  },
  heli(c) { // a helicopter
    c.moveTo(0.35, 0.05); c.ellipse(-0.05, 0.05, 0.4, 0.28, 0, 0, Math.PI * 2);
    c.moveTo(0.35, 0); c.lineTo(0.85, -0.15); c.lineTo(0.85, 0.15); c.moveTo(-0.85, -0.45); c.lineTo(0.75, -0.45); c.moveTo(-0.05, -0.45); c.lineTo(-0.05, -0.23);
    c.moveTo(-0.4, 0.45); c.lineTo(-0.4, 0.62); c.moveTo(0.25, 0.45); c.lineTo(0.25, 0.62); c.moveTo(-0.6, 0.62); c.lineTo(0.45, 0.62);
  },
  uni(c) { // a graduate's cap
    c.moveTo(0, -0.7); c.lineTo(0.85, -0.3); c.lineTo(0, 0.1); c.lineTo(-0.85, -0.3); c.closePath();
    c.moveTo(-0.5, -0.12); c.lineTo(-0.5, 0.35); c.quadraticCurveTo(0, 0.7, 0.5, 0.35); c.lineTo(0.5, -0.12);
    c.moveTo(0.85, -0.3); c.lineTo(0.85, 0.45); c.moveTo(0.85, 0.45); c.arc(0.85, 0.5, 0.07, 0, Math.PI * 2);
  },
  compass(c) { // a drawing compass over a set square
    c.moveTo(-0.8, 0.8); c.lineTo(0.8, 0.8); c.lineTo(-0.8, -0.2); c.closePath();
    c.moveTo(0.1, -0.62); c.arc(0, -0.62, 0.1, 0, Math.PI * 2); c.moveTo(-0.05, -0.52); c.lineTo(-0.45, 0.45); c.moveTo(0.05, -0.52); c.lineTo(0.45, 0.45); c.moveTo(0, -0.72); c.lineTo(0, -0.9);
  },
  flask(c) { // a laboratory flask
    c.moveTo(-0.2, -0.8); c.lineTo(0.2, -0.8); c.moveTo(-0.15, -0.8); c.lineTo(-0.15, -0.2); c.lineTo(-0.65, 0.7); c.lineTo(0.65, 0.7); c.lineTo(0.15, -0.2); c.lineTo(0.15, -0.8);
    c.moveTo(-0.42, 0.28); c.lineTo(0.42, 0.28);
  },
  laptop(c) { // a laptop
    c.moveTo(-0.6, -0.55); c.lineTo(0.6, -0.55); c.lineTo(0.6, 0.3); c.lineTo(-0.6, 0.3); c.closePath();
    c.moveTo(-0.85, 0.45); c.lineTo(0.85, 0.45); c.lineTo(0.7, 0.7); c.lineTo(-0.7, 0.7); c.closePath();
  },
  statue(c) { // a figure on a plinth
    c.moveTo(-0.55, 0.85); c.lineTo(0.55, 0.85); c.lineTo(0.45, 0.45); c.lineTo(-0.45, 0.45); c.closePath();
    c.moveTo(0.17, -0.62); c.arc(0, -0.62, 0.17, 0, Math.PI * 2);
    c.moveTo(0, -0.42); c.lineTo(0, 0.05); c.moveTo(-0.3, -0.25); c.lineTo(0, -0.32); c.lineTo(0.35, -0.5);
    c.moveTo(-0.2, 0.45); c.lineTo(0, 0.05); c.lineTo(0.2, 0.45);
  },
  sale(c) { // a price tag
    c.moveTo(-0.8, -0.1); c.lineTo(-0.1, -0.8); c.lineTo(0.75, -0.8); c.lineTo(0.75, 0.05); c.lineTo(0.05, 0.75); c.closePath();
    c.moveTo(0.5, -0.5); c.arc(0.38, -0.5, 0.12, 0, Math.PI * 2);
  },
  parking(c) { // a P on a sign
    c.moveTo(-0.6, -0.75); c.lineTo(0.6, -0.75); c.lineTo(0.6, 0.75); c.lineTo(-0.6, 0.75); c.closePath();
    c.moveTo(-0.2, 0.45); c.lineTo(-0.2, -0.45); c.lineTo(0.12, -0.45); c.quadraticCurveTo(0.4, -0.45, 0.4, -0.18); c.quadraticCurveTo(0.4, 0.08, 0.12, 0.08); c.lineTo(-0.2, 0.08);
  },
  play(c) { // a swing
    c.moveTo(-0.75, 0.8); c.lineTo(-0.45, -0.6); c.lineTo(0.45, -0.6); c.lineTo(0.75, 0.8);
    c.moveTo(-0.18, -0.6); c.lineTo(-0.18, 0.3); c.moveTo(0.18, -0.6); c.lineTo(0.18, 0.3); c.moveTo(-0.3, 0.3); c.lineTo(0.3, 0.3);
  },
  kasbah(c) { // a crenellated tower
    c.moveTo(-0.6, 0.8); c.lineTo(-0.6, -0.45); c.lineTo(-0.42, -0.45); c.lineTo(-0.42, -0.75); c.lineTo(-0.14, -0.75); c.lineTo(-0.14, -0.45);
    c.lineTo(0.14, -0.45); c.lineTo(0.14, -0.75); c.lineTo(0.42, -0.75); c.lineTo(0.42, -0.45); c.lineTo(0.6, -0.45); c.lineTo(0.6, 0.8); c.closePath();
    c.moveTo(-0.18, 0.8); c.lineTo(-0.18, 0.35); c.arc(0, 0.35, 0.18, Math.PI, 0); c.lineTo(0.18, 0.8);
  },
  palace(c) { // a dome over a horseshoe arch
    c.rect(-0.75, -0.15, 1.5, 0.95); c.moveTo(0.35, -0.15); c.arc(0, -0.15, 0.35, 0, Math.PI, true);
    c.moveTo(-0.2, 0.8); c.lineTo(-0.2, 0.35); c.arc(0, 0.3, 0.22, Math.PI * 0.8, Math.PI * 0.2); c.lineTo(0.2, 0.8);
  },
  bridge(c) {
    c.moveTo(-0.9, -0.2); c.lineTo(0.9, -0.2); c.moveTo(-0.9, 0.05); c.lineTo(0.9, 0.05);
    c.moveTo(-0.85, 0.7); c.arc(-0.45, 0.7, 0.4, Math.PI, 0); c.arc(0.4, 0.7, 0.4, Math.PI, 0);
  },
  fountain(c) {
    c.moveTo(-0.65, 0.25); c.quadraticCurveTo(0, 0.95, 0.65, 0.25); c.closePath(); c.moveTo(0, 0.25); c.lineTo(0, -0.45);
    c.moveTo(0, -0.45); c.quadraticCurveTo(-0.35, -0.6, -0.45, -0.15); c.moveTo(0, -0.45); c.quadraticCurveTo(0.35, -0.6, 0.45, -0.15);
  },
  gate(c) { // a horseshoe arch
    c.moveTo(-0.45, 0.8); c.lineTo(-0.45, 0.05); c.arc(0, -0.05, 0.5, Math.PI * 0.8, Math.PI * 0.2); c.lineTo(0.45, 0.8);
    c.moveTo(-0.75, 0.8); c.lineTo(0.75, 0.8);
  },
};

/** One icon, centred at (x, y) with radius r: in a medallion, or bare if the look has none. */
/** A map icon on a canvas of its own, `px` css px across, in a look's colours: for lists beside the map. */
export function iconCanvas(key, look = 'day', px = 22) {
  const c = document.createElement('canvas'), dpr = (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1;
  c.width = c.height = Math.round(px * dpr);
  c.style.width = c.style.height = `${px}px`;
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  if (ICONS[key]) drawIcon(ctx, STYLES[look] || STYLES.day, key, px / 2, px / 2, px / 2 - 1);
  return c;
}

/** Icon `key` in a disc of radius r at (x, y), in a look's style (or colours ic { bg, ring, fg } of its own). */
export function drawIcon(ctx, st, key, x, y, r, alpha = 1, ic = st.icon) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (ic.bg) {
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = ic.bg; ctx.fill();
    ctx.lineWidth = 1.25; ctx.strokeStyle = ic.ring; ctx.stroke();
  }
  const g = ic.bg ? r * 0.62 : r * 0.9;
  ctx.scale(g, g);
  ctx.beginPath();
  ICONS[key](ctx);
  ctx.lineWidth = (ic.bg ? 1.5 : 1.3) / g * Math.max(1, r / 9);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = ic.fg;
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- drawing names and icons

const ramp = (s, a0, a1, b0, b1) =>
  Math.max(0, Math.min(1, (s - a0) / (a1 - a0), (b1 - s) / (b1 - b0)));

function text(ctx, str, x, y, ang, alpha, fill) {
  ctx.save();
  ctx.translate(x, y);
  if (ang) ctx.rotate(ang);
  ctx.globalAlpha = alpha;
  ctx.strokeText(str, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillText(str, 0, 0);
  ctx.restore();
}

/**
 * Icons and names on the map, each within its own zoom range: landmarks from afar,
 * quarters, mosques and bridges a little closer, souks and the river, then shops,
 * cafés and the rest, with lane names and place names once they fit. The gates sit
 * just outside the wall's edge. Drawn under the photos, like the map itself, and
 * faded out before photos sharpen. `look` is one of STYLES.
 */
/**
 * The icon on the map at screen point (px, py), at the viewer's zoom, exactly as
 * drawMapLabels() draws them (the nearest if several): { icon, t, a, e } or null.
 */
/** Whether place p is big enough on screen, at zoom s, for its icon (radius r): a shop's comes as you zoom in on the souk. */
const fits = (p, s, r) => p.size * s >= 3 * r;

export function labelAt(v, m, px, py) {
  const s = v.scale, L = m.labels;
  let best = null;
  const test = (items, alpha, r, dy, icon) => {
    if (alpha < 0.3) return;
    for (const it of items) {
      const dx = px - v.sx(it.x), d2 = py - v.sy(it.y) - dy, e = dx * dx + d2 * d2;
      if (e <= r * r && (!best || e < best[0])) best = [e, { icon: icon || it.icon, t: it.t, a: it.a, e: it.e, sale: it.sale, url: it.url }];
    }
  };
  const rl = Math.min(20, 8 + s * 2.4), rm = Math.min(13, 5 + s * 1.2), rp = Math.min(12, 5 + s * 1.1);
  test(L.landmarks, ramp(s, 0.4, 0.7, 20, 36), rl, -rl * 0.4);
  test(L.places.filter((p) => p.mosque), ramp(s, 1.2, 1.8, 40, 60), rm, 0, 'masjed');
  test(L.bridges, ramp(s, 1.2, 1.8, 40, 60), rm, 0, 'bridge');
  test(L.places.filter((p) => !p.mosque && fits(p, s, rp)), ramp(s, 2, 3, 40, 60), rp, 0);
  test(L.squares, ramp(s, 2, 3, 40, 60), rp * 0.9, 0, 'fountain');
  return best && best[1];
}

export function drawMapLabels(ctx, v, m, font, look) {
  const st = STYLES[look], s = v.scale, vis = v.visibleCells(), L = m.labels;
  const inView = (x, y, pad) => x > vis.x0 - pad && x < vis.x1 + pad && y > vis.y0 - pad && y < vis.y1 + pad;
  const gold = v.theme.accent(0.85);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = st.halo;

  // Shops, cafés, schools… and squares' fountains.
  let a = ramp(s, 2, 3, 40, 60);
  if (a > 0) {
    const r = Math.min(12, 5 + s * 1.1);
    for (const p of L.places) if (!p.mosque && fits(p, s, r) && inView(p.x, p.y, 10)) drawIcon(ctx, st, p.icon, v.sx(p.x), v.sy(p.y), r, a);
    for (const q of L.squares) if (inView(q.x, q.y, 10)) drawIcon(ctx, st, 'fountain', v.sx(q.x), v.sy(q.y), r * 0.9, a);
  }
  // Quarter mosques and souk bridges.
  a = ramp(s, 1.2, 1.8, 40, 60);
  if (a > 0) {
    const r = Math.min(13, 5 + s * 1.2);
    for (const p of L.places) if (p.mosque && inView(p.x, p.y, 10)) drawIcon(ctx, st, 'masjed', v.sx(p.x), v.sy(p.y), r, a);
    for (const b of L.bridges) if (inView(b.x, b.y, 10)) drawIcon(ctx, st, 'bridge', v.sx(b.x), v.sy(b.y), r, a);
  }

  a = ramp(s, 1.1, 1.8, 14, 24);
  if (a > 0) {
    const size = Math.round(Math.min(20, 11 + s * 1.2));
    for (const q of L.quarters) {
      if (!inView(q.x, q.y, 60)) continue;
      const x = v.sx(q.x), y = v.sy(q.y);
      ctx.font = `italic ${size}px ${font}`;
      text(ctx, q.t, x, y - size * 0.45, 0, a * 0.85, st.ar);
      ctx.font = `${Math.round(size * 0.85)}px ${font}`;
      text(ctx, q.a, x, y + size * 0.65, 0, a * 0.7, st.ar);
    }
  }

  a = ramp(s, 2.2, 3.5, 36, 56);
  if (a > 0) {
    ctx.font = `${Math.round(Math.min(15, 9 + s * 0.6))}px ${font}`;
    for (const k of L.souks) {
      if (!inView(k.x, k.y, 40)) continue;
      const str = `${k.t}  ·  ${k.a}`;
      if (k.len * s < ctx.measureText(str).width + 24) continue;
      text(ctx, str, v.sx(k.x), v.sy(k.y), k.ang, a * 0.9, st.souk);
    }
    ctx.font = `italic ${Math.round(Math.min(18, 10 + s))}px ${font}`;
    for (const r of L.river) {
      if (inView(r.x, r.y, 60)) text(ctx, 'Oued en-Nour  ·  واد النور', v.sx(r.x), v.sy(r.y), r.ang, a * 0.85, st.river);
    }
  }

  a = ramp(s, 6, 9, 36, 56);
  if (a > 0) {
    ctx.font = `${Math.round(Math.min(13, 8 + s * 0.3))}px ${font}`;
    for (const l of L.lanes) {
      if (!inView(l.x, l.y, 20) || l.len * s < ctx.measureText(l.t).width + 16) continue;
      text(ctx, l.t, v.sx(l.x), v.sy(l.y), l.ang, a * 0.8, st.lane);
    }
    const size = Math.round(Math.min(13, 8 + s * 0.3)), r = Math.min(12, 5 + s * 1.1);
    for (const p of L.places) {
      if (!inView(p.x, p.y, 20)) continue;
      ctx.font = `italic ${size}px ${font}`;
      if (p.size * s < ctx.measureText(p.t).width) continue;
      const x = v.sx(p.x), y = v.sy(p.y) + r + 4;
      text(ctx, p.t, x, y + size * 0.6, 0, a * 0.95, st.text);
      ctx.font = `${Math.round(size * 0.85)}px ${font}`;
      text(ctx, p.e, x, y + size * 1.7, 0, a * 0.75, st.ar);
    }
  }

  // Landmarks: an icon and a name, from the whole-wall view on.
  a = ramp(s, 0.4, 0.7, 20, 36);
  if (a > 0) {
    const size = Math.round(Math.min(22, 11 + s * 1.4)), r = Math.min(20, 8 + s * 2.4);
    for (const l of L.landmarks) {
      if (!inView(l.x, l.y, 80)) continue;
      const x = v.sx(l.x), y = v.sy(l.y);
      drawIcon(ctx, st, l.icon, x, y - r * 0.4, r, a);
      ctx.font = `${size}px ${font}`;
      text(ctx, l.t, x, y + r * 0.6 + size * 0.6, 0, a * 0.95, st.text);
      ctx.font = `${Math.round(size * 0.85)}px ${font}`;
      text(ctx, l.a, x, y + r * 0.6 + size * 1.7, 0, a * 0.8, st.ar);
    }
  }

  // Gates sit just outside the wall, on the page around it, readable at every zoom.
  // The page follows the look too (data-look in app.css), so its halo suits it.
  ctx.font = `italic 12px ${font}`;
  ctx.strokeStyle = st.halo;
  for (const g of L.gates) {
    const pos = (g.side === 0 || g.side === 2) ? [g.at, g.side === 0 ? 0 : N] : [g.side === 3 ? 0 : N, g.at];
    const off = 12;
    const x = v.sx(pos[0]) + (g.side === 1 ? off : g.side === 3 ? -off : 0);
    const y = v.sy(pos[1]) + (g.side === 0 ? -off : g.side === 2 ? off : 0);
    const ang = g.side === 1 ? Math.PI / 2 : g.side === 3 ? -Math.PI / 2 : 0;
    text(ctx, `${g.t}  ${g.a}`, x, y, ang, 0.75, gold);
  }
  ctx.restore();
}
