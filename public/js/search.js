// The map's search box: the kinds of place in the medina, each opening (when clicked) to
// its places — the businesses (the shops claimed, by name and kind), the landmarks, the green garden, the gates, the bridges, the souks, the
// quarters, squares and fountains, mosques, schools, baths, gardens, car parks, cafés,
// restaurants and shops — or, as you type, just the kinds holding what matches, open.
// Every place in sight in the list has a dot on the map; the row under the pointer (or
// picked with the arrow keys) lights up its place, or all of a kind's, over their whole
// areas; clicking a place, or Enter, flies there.
import { getMedina, iconCanvas, medinaReady } from './medina.js';
import { $, el } from './util.js';

const MAX_PLACES = 300;  // a search's places shown at once (the rest by typing more)
const MAX_DOTS = 60;     // a closed kind's places dotted on the map, at most
// The kinds, in this order, each with its icon in the list
const KINDS = [['Businesses', 'shop'], ['Landmarks', 'mosque'], ['In the green garden', 'tunisia'], ['Gates', 'gate'], ['Bridges', 'bridge'], ['Souks', 'market'],
  ['Quarters', null], ['Squares and fountains', 'fountain'], ['Mosques', 'masjed'], ['Schools', 'school'], ['Playgrounds', 'play'],
  ['Baths', 'hammam'], ['Gardens', 'tree'], ['Car parks', 'parking'], ['Cafés', 'cafe'], ['Restaurants', 'restaurant'], ['Shops', 'shop']];

/** Text folded for matching: lower case, without accents, hyphens or apostrophes. */
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-'’]/g, ' ').toLowerCase();

/**
 * The kinds of place, each a branch { id, t, icon, kids } of its places, leaves { id, t,
 * a, sub, entry } by name. Each node gets its places and lights (what it lights up).
 */
function tree(entries) {
  const quarters = new Map(entries.filter((e) => e.area).map((q) => [q.quarter, q.t]));
  return KINDS.map(([kind, icon]) => {
    // (by name; the businesses the grand and featured first, then the shops, then the stalls)
    const kids = entries.filter((e) => e.kind === kind).sort((a, b) => (b.rank || 0) - (a.rank || 0) || a.t.localeCompare(b.t)).map((e) => ({
      id: `p${e.id}`, t: e.t, a: e.a, entry: e, places: [e], lights: [e],
      sub: (!e.area && quarters.has(e.quarter) ? `${e.e} in ${quarters.get(e.quarter)}` : e.e) + (e.note ? ` · ${e.note}` : ''), // (where it is, for those in a quarter)
    }));
    const places = kids.map((k) => k.entry);
    return { id: kind, t: kind, icon, kids, places, lights: places };
  }).filter((k) => k.kids.length);
}

export class MapSearch {
  /**
   * @param viewer   WallViewer (its marks show the places, its flyTo goes there)
   * @param onPick(entry)  called once the map has flown to a place picked from the list
   */
  constructor(viewer, { onPick }) {
    this.viewer = viewer;
    this.onPick = onPick;
    this.root = $('#map-search');
    this.input = $('#ms-input');
    this.list = $('#ms-list');
    this.roots = null;      // the tree (built once the map is)
    this.open = new Set();  // kinds opened by hand (with nothing typed)
    this.flip = new Set();  // kinds opened or closed by hand in a search (they start open)
    this.rows = [];         // [{ node, level, open }] in the list, in order
    this.active = -1;       // the row lit up
    this.masks = new Map();
    this.input.addEventListener('focus', () => this.show());
    this.input.addEventListener('input', () => { this.flip.clear(); this.show(true); });
    this.input.addEventListener('keydown', (e) => this.key(e));
    this.input.addEventListener('blur', () => setTimeout(() => { if (!this.root.contains(document.activeElement)) this.close(); }, 150));
    this.list.addEventListener('pointerover', (e) => { const row = e.target.closest('.ms-row'); if (row) this.light(+row.dataset.n, false); });
    this.list.addEventListener('pointerleave', () => this.light(-1, false));
    this.list.addEventListener('pointerdown', (e) => e.preventDefault()); // (keep the box focused)
    this.list.addEventListener('click', (e) => { const row = e.target.closest('.ms-row'); if (row) this.choose(+row.dataset.n); });
    // "/" jumps to the search box, as on many sites
    window.addEventListener('keydown', (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, select, dialog')) return;
      e.preventDefault();
      this.input.focus();
    });
  }

  get isOpen() { return !this.list.hidden; }

  /** The shops claimed have changed: the businesses listed anew. */
  refresh() {
    this.roots = null;
    for (const k of [...this.masks.keys()]) if (String(k).startsWith('biz')) this.masks.delete(k);
    if (this.isOpen) this.show();
  }

  /** Show the kinds of place, those opened with their places; or (as something is typed) the kinds holding what matches, open. */
  show(fresh = false) {
    if (!medinaReady()) { this.list.replaceChildren(el('p', { class: 'ms-note', text: 'The map is still being drawn…' })); this.list.hidden = false; return; }
    this.roots ??= tree([...getMedina().directory().entries, ...getMedina().businesses()]);
    const words = fold(this.input.value.trim()).split(/\s+/).filter(Boolean);
    this.searching = words.length > 0;
    let budget = MAX_PLACES;
    this.more = 0;
    const match = (n) => { n.fold ??= fold(`${n.t} ${n.a || ''} ${n.sub || ''} ${n.entry?.kind || ''}`); return words.every((w) => n.fold.includes(w)); };
    // in a search, each kind with what matches in it (a kind whose own name matches, all of its places)
    const keep = (n) => {
      if (!n.kids) { if (!match(n)) return null; if (budget-- > 0) return n; this.more++; return null; }
      if (match(n)) return n;
      const kids = n.kids.map(keep).filter(Boolean);
      if (!kids.length) return null;
      const places = kids.flatMap((k) => k.places); // (only what was found: counted, dotted and lit up)
      return { ...n, kids, found: true, places, lights: places };
    };
    const shown = this.searching ? this.roots.map(keep).filter(Boolean) : this.roots;
    const isOpen = (n) => (this.searching ? !!n.found !== this.flip.has(n.id) : this.open.has(n.id));
    this.rows = [];
    const add = (n, level) => {
      const open = !!n.kids && isOpen(n);
      this.rows.push({ node: n, level, open });
      if (open) n.kids.forEach((k) => add(k, level + 1));
    };
    shown.forEach((n) => add(n, 1));
    const top = fresh ? 0 : this.list.scrollTop;
    this.render();
    this.list.scrollTop = top;
    this.list.hidden = false;
    this.input.setAttribute('aria-expanded', 'true');
    this.active = -1;
    // dots: every place in the list, and the places of a closed branch (if not too many)
    const dots = [];
    for (const { node, open } of this.rows) if (!open && node.places.length <= MAX_DOTS) for (const e of node.places) dots.push([e.x, e.y]);
    this.viewer.marks = { dots, lit: [] };
    this.viewer.invalidate();
  }

  render() {
    const look = document.documentElement.dataset.look || 'day';
    const rows = this.rows.map(({ node: n, level, open }, i) => {
      const branch = !!n.kids;
      const icon = branch ? (n.icon ? iconCanvas(n.icon, look, 22) : el('span', { class: 'ms-dot ms-quarter' })) : null; // (a kind's icon, on its row)
      icon?.classList.add('ms-icon');
      const count = `${n.places.length.toLocaleString()} ${n.places.length === 1 ? 'place' : 'places'}`;
      return el('div', {
        class: `ms-row${branch ? ' ms-branch' : ''}`, role: 'treeitem', id: `ms-${i}`, 'data-n': i, 'aria-level': level,
        'aria-expanded': branch ? String(open) : null, 'aria-selected': 'false', // (indented by its level: app.css)
      }, [
        branch ? el('span', { class: 'ms-caret', 'aria-hidden': 'true', text: open ? '▾' : '▸' }) : null,
        icon,
        el('span', { class: 'ms-text' }, [
          el('span', { class: 'ms-t', text: n.t }),
          branch || n.sub ? el('span', { class: 'ms-e', text: branch ? (n.sub ? `${n.sub} · ${count}` : count) : n.sub }) : null,
        ]),
        n.a ? el('span', { class: 'ms-ar', lang: 'ar', dir: 'rtl', text: n.a }) : null,
      ]);
    });
    if (!this.rows.length) rows.push(el('p', { class: 'ms-note', text: 'No place by that name. Try a souk, a gate, a café…' }));
    if (this.more > 0) rows.push(el('p', { class: 'ms-note', text: `and ${this.more.toLocaleString()} more: type more of the name` }));
    this.list.replaceChildren(...rows);
  }

  close() {
    this.list.hidden = true;
    clearTimeout(this.glide);
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
    if (!this.keep) { this.viewer.marks = null; this.viewer.invalidate(); }
  }

  /** Light up the places of the n-th row on the map (-1: none); `scroll` brings the row into view. */
  light(n, scroll) {
    if (n === this.active) return;
    this.list.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
    this.active = n;
    clearTimeout(this.glide);
    const r = this.rows[n], marks = this.viewer.marks;
    if (!r || !marks) { if (marks) marks.lit = []; this.viewer.invalidate(); return; }
    const row = $(`#ms-${n}`);
    row.setAttribute('aria-selected', 'true');
    this.input.setAttribute('aria-activedescendant', row.id);
    if (scroll) row.scrollIntoView({ block: 'nearest' });
    const lights = r.node.lights;
    marks.lit = lights.map((e) => ({ ...this.mask(e), x: e.x, y: e.y }));
    this.viewer.invalidate();
    // Out of sight? Once the pointer (or the arrow keys) rests on it a moment, the map glides
    // to it, keeping its zoom, so it can be seen lit up beside the list.
    const box = lights.reduce((b, e) => [Math.min(b[0], e.box[0]), Math.min(b[1], e.box[1]), Math.max(b[2], e.box[2]), Math.max(b[3], e.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
    const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, vis = this.viewer.visibleCells(), pad = (vis.x1 - vis.x0) * 0.08;
    if (cx < vis.x0 + pad || cx > vis.x1 - pad || cy < vis.y0 + pad || cy > vis.y1 - pad) {
      this.glide = setTimeout(() => { if (this.active === n && this.isOpen) this.viewer.flyTo(cx, cy, this.viewer.scale, true, 450); }, 350);
    }
  }

  mask(e) {
    let m = this.masks.get(e.id);
    if (!m) { m = getMedina().maskOf(e, this.viewer.theme.accentRgb); this.masks.set(e.id, m); }
    return m;
  }

  /** Open or close the branch in row n, keeping it lit. */
  toggle(n) {
    const { node } = this.rows[n];
    if (!node.kids) return;
    const set = this.searching ? this.flip : this.open;
    if (set.has(node.id)) set.delete(node.id); else set.add(node.id);
    this.show();
    this.light(this.rows.findIndex((r) => r.node.id === node.id), true);
  }

  /** A row clicked (or Enter): a place is flown to; a kind opens or closes. */
  choose(n) {
    const r = this.rows[n];
    if (!r) return;
    if (r.node.kids) this.toggle(n); else this.pick(r.node.entry);
  }

  key(e) {
    const n = this.rows.length, r = this.rows[this.active];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.isOpen) this.show();
      if (n) this.light(this.active < 0 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (this.active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n, true);
    } else if (e.key === 'ArrowRight' && r?.node.kids) { // open it, or step into it
      e.preventDefault();
      if (!r.open) this.toggle(this.active); else this.light(this.active + 1, true);
    } else if (e.key === 'ArrowLeft' && r && (r.open || r.level > 1)) { // close it, or step out to its branch
      e.preventDefault();
      if (r.open) this.toggle(this.active);
      else { let p = this.active - 1; while (p >= 0 && this.rows[p].level >= r.level) p--; this.light(p, true); }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (this.active >= 0) this.choose(this.active);
      else { const first = this.rows.find((x) => !x.node.kids); if (first) this.pick(first.node.entry); } // (the first place found)
    } else if (e.key === 'Escape') {
      this.input.value = '';
      this.close();
      this.input.blur();
    }
  }

  /** Fly to a place, lit up, and keep it lit a few seconds after the list closes. */
  async pick(e) {
    const marks = { dots: [], lit: [{ ...this.mask(e), x: e.x, y: e.y }] };
    this.keep = true;
    this.input.blur();
    this.close();
    this.keep = false;
    this.viewer.marks = marks;
    const [x0, y0, x1, y1] = e.box;
    await this.viewer.focusRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, { maxScale: 12 });
    this.onPick?.(e);
    setTimeout(() => { if (this.viewer.marks === marks) { this.viewer.marks = null; this.viewer.invalidate(); } }, 6000);
  }
}
