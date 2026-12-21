// The medina's calendar, from the visitor's own date: the season (the green garden's
// plantings follow it), the weekly market day, and Ramadan (lanterns strung across the
// souks at night). A `?date=YYYY-MM-DD` in the page's address shows another day.

/** The season in the northern hemisphere, by month: 'spring' (Mar–May), 'summer', 'autumn', 'winter'. */
export function seasonAt(date) {
  const m = date.getMonth();
  return m >= 2 && m <= 4 ? 'spring' : m >= 5 && m <= 7 ? 'summer' : m >= 8 && m <= 10 ? 'autumn' : 'winter';
}

/** Whether the date falls in Ramadan, by the tabular Islamic calendar (a day either way of the sighted moon). */
export function isRamadan(date) {
  // Julian day number of the date (at noon), then the Islamic month from the tabular calendar.
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  const jd = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  const l = jd - 1948440 + 10632, n = Math.floor((l - 1) / 10631), l2 = l - 10631 * n + 354;
  const j = Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719) + Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
  const l3 = l2 - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  return Math.floor((24 * l3) / 709) === 9; // the month
}

/** The weekly market (Souk el-Had) is on Sundays. */
export const isMarketDay = (date) => date.getDay() === 0;

/** The day the medina is showing: today, or the page's ?date= (for a look at another day). */
export function today() {
  const m = /[?&]date=(\d{4})-(\d{2})-(\d{2})/.exec(typeof location === 'undefined' ? '' : location.search);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date();
}

/** What the map shows for a date: { season, market, ramadan }. */
export const calendarAt = (date = today()) => ({ season: seasonAt(date), market: isMarketDay(date), ramadan: isRamadan(date) });
