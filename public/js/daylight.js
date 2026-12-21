// The medina's look follows the visitor's own clock: Sidi Bou Said white and blue by
// day, warm terracotta at dawn and dusk, gilded ink in the evening and fine lines late
// at night. Between two looks the map fades over about an hour and a half.
// A visitor can also pick a look themselves (remembered in this browser only).

// [hour, look]: the look holds between equal neighbours and fades between different ones.
const KEYS = [
  [0.5, 'night'], [4.5, 'night'], [6, 'dusk'], [7.5, 'day'], [17, 'day'],
  [18.5, 'dusk'], [20.5, 'evening'], [23.5, 'evening'], [24.5, 'night'],
];
export const MODES = ['auto', 'day', 'dusk', 'evening', 'night'];
const LABELS = { auto: 'follows your time of day', day: 'day', dusk: 'dawn and dusk', evening: 'evening', night: 'night' };
const STORE = 'mpp-daylight';

const smooth = (t) => t * t * (3 - 2 * t);

/** The look at a given time: { from, to, t } where t (0–1) is how far it has faded to `to`. */
export function lookAt(date = new Date()) {
  let h = date.getHours() + date.getMinutes() / 60;
  if (h < KEYS[0][0]) h += 24;
  for (let k = 0; k < KEYS.length - 1; k++) {
    const [h0, a] = KEYS[k], [h1, b] = KEYS[k + 1];
    if (h >= h0 && h < h1) return { from: a, to: b, t: a === b ? 0 : smooth((h - h0) / (h1 - h0)) };
  }
  return { from: 'night', to: 'night', t: 0 };
}

export class Daylight {
  /** @param onChange({ from, to, t }) called whenever the look changes */
  constructor(onChange) {
    this.onChange = onChange;
    this.mode = 'auto';
    try { if (MODES.includes(localStorage.getItem(STORE))) this.mode = localStorage.getItem(STORE); } catch { /* storage blocked */ }
    this.apply();
    setInterval(() => { if (this.mode === 'auto') this.apply(); }, 60_000);
  }

  get look() { return this.mode === 'auto' ? lookAt() : { from: this.mode, to: this.mode, t: 0 }; }

  /** The look that dominates right now (for names and icons, which don't fade). */
  get main() { const l = this.look; return l.t < 0.5 ? l.from : l.to; }

  get label() { return this.mode === 'auto' ? `Map light: ${LABELS.auto} (${LABELS[this.main]} now)` : `Map light: ${LABELS[this.mode]}`; }

  next() {
    this.mode = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length];
    try { localStorage.setItem(STORE, this.mode); } catch { /* storage blocked */ }
    this.apply();
  }

  apply() { this.onChange(this.look); }
}
