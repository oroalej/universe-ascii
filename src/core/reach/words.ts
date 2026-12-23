/** Times on the way of light, in words that fit on a map. */

/** With a large letter at the start. */
export const capitalised = (text: string): string => text[0].toUpperCase() + text.slice(1);

/** As many figures as asked for, with commas. */
export const figures = (value: number, digits: number): string =>
  Number(value.toPrecision(digits)).toLocaleString('en-US');

/** "4.25 years", "26,700 years", "2.54 million years": three figures, or fewer for what is only roughly known. */
export function yearsText(years: number, digits = 3): string {
  if (years >= 999.5e6) return `${figures(years / 1e9, digits)} billion years`;
  if (years >= 999.5e3) return `${figures(years / 1e6, digits)} million years`;
  return counted(figures(years, years >= 99.5 || years < 9.95 ? digits : 2), 'year');
}
/** "1 day", "1.4 days" */
const counted = (count: string, what: string): string =>
  `${count} ${what}${count === '1' ? '' : 's'}`;

/** Two whole units: "8 min 19 s". The second one is left out when it is nothing. */
const pair = (total: number, per: number, [large, small]: readonly [string, string]): string => {
  const whole = Math.round(total);
  const rest = whole % per;
  return `${Math.floor(whole / per)} ${large}${rest ? ` ${rest} ${small}` : ''}`;
};
const DAY = 86_400;
const YEAR = 365.25 * DAY;

/** How long light has been on its way, or will be: "1.28 s", "8 min 19 s", "4 h 2 min", "12 days", "4.25 years". */
export function flightText(seconds: number): string {
  if (seconds === Infinity) return 'never';
  if (seconds < 59.95) return `${seconds < 9.995 ? seconds.toFixed(2) : seconds.toFixed(1)} s`;
  if (seconds < 3599.5) return pair(seconds, 60, ['min', 's']);
  if (seconds < DAY - 30) return pair(seconds / 60, 60, ['h', 'min']);
  if (seconds < 99.5 * DAY) {
    return counted(figures(seconds / DAY, seconds < 9.95 * DAY ? 2 : 3), 'day');
  }
  if (seconds < 0.995 * YEAR) return `${Math.round(seconds / DAY)} days`;
  return yearsText(seconds / YEAR);
}

/** Further back than this, years are counted from today instead of from the calendar. */
const CALENDAR = 7000;

/** When something was: "1492", "AD 79", "2600 BC", "11,700 years ago". */
export function whenText(ago: number, today: number): string {
  if (ago >= CALENDAR) return `${yearsText(ago)} ago`;
  const year = Math.floor(today - ago);
  // Nobody knows a year that long ago from the distance of a star.
  if (year < 1) return `${Math.max(1, Math.round((1 - year) / 100) * 100)} BC`;
  return year < 1000 ? `AD ${year}` : String(year);
}
