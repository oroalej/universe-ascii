import { AU_KM, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { formatUtc } from '@/core/time/index.ts';

const plain = (value: number, digits: number) =>
  value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** Keeps about four significant figures without switching notation. */
export function number(value: number): string {
  const size = Math.abs(value);
  if (size >= 1000) return plain(value, 0);
  if (size >= 100) return plain(value, 1);
  if (size >= 1) return plain(value, 2);
  return value === 0 ? '0' : value.toPrecision(3);
}

export function distance(km: number): string {
  if (km >= 0.05 * AU_KM) return `${plain(km / AU_KM, 4)} au`;
  return `${number(km)} km`;
}

/** "504 km", or "39.3 m" for the smallest bodies. */
export const width = (km: number): string =>
  km < 1 ? `${number(km * 1000)} m` : `${number(km)} km`;

export function lightTime(km: number): string {
  const seconds = km / SPEED_OF_LIGHT_KMS;
  if (seconds < 100) return `${number(seconds)} s`;
  if (seconds < 6000) return `${plain(seconds / 60, 1)} min`;
  return `${plain(seconds / 3600, 2)} h`;
}

/** "4.25 light-years" */
export const lightYears = (km: number): string => `${plain(km / LIGHT_YEAR_KM, 2)} light-years`;

const UNITS = [
  { size: 1e9, name: 'billion ' },
  { size: 1e6, name: 'million ' },
] as const;

/** "33.8 billion", "2.54 million" or "7,200": three significant figures. */
export function large(value: number, digits = 3): string {
  const unit = UNITS.find(({ size }) => value >= 0.9995 * size);
  if (unit)
    return `${Number((value / unit.size).toPrecision(digits)).toLocaleString('en-US')} ${unit.name}`.trim();
  return plain(Number(value.toPrecision(digits)), value < 10 ? 1 : 0);
}

/** "2.54 million light-years" */
export const farAway = (km: number): string => `${large(km / LIGHT_YEAR_KM)} light-years`;

export function duration(days: number): string {
  const size = Math.abs(days);
  if (size < 2) return `${plain(size * 24, 2)} h`;
  if (size < 1000) return `${plain(size, 2)} days`;
  return `${plain(size / 365.25, 2)} years`;
}

/** Two significant figures, for values that only give an idea. */
export function rough(value: number): string {
  if (value < 10) return plain(value, 1);
  const unit = 10 ** (Math.floor(Math.log10(value)) - 1);
  return plain(Math.round(value / unit) * unit, 0);
}

/** "450 million", for counts and distances that grow beyond everyday numbers. */
export function magnitude(value: number): string {
  if (value >= 1e9) return `${rough(value / 1e9)} billion`;
  if (value >= 1e6) return `${rough(value / 1e6)} million`;
  return value < 1000 ? rough(value) : plain(Number(value.toPrecision(3)), 0);
}

export function roughDuration(days: number): string {
  if (days < 2) return `${rough(days * 24)} hours`;
  if (days < 700) return `${rough(days)} days`;
  return `${rough(days / 365.25)} years`;
}

/** 5.972e24 -> "5.972 × 10^24", with a real superscript. */
export function scientific(value: number): string {
  const [mantissa, exponent] = value.toExponential(3).split('e');
  const digits = [...String(Number(exponent))].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)] ?? '⁻').join('');
  return `${mantissa} × 10${digits}`;
}

export const speed = (kmS: number): string => `${number(kmS)} km/s`;
export const degrees = (value: number): string => `${plain(value, 2)}°`;

export function errorSize(km: number): string {
  if (km < 1) return 'under 1 km';
  if (km < 1000) return `about ${Math.ceil(km)} km`;
  return `about ${plain(Math.ceil(km / 100) * 100, 0)} km`;
}

/** "in 46 days". Something that has just begun is "now". */
export function timeUntil(days: number): string {
  if (days <= 0) return 'now';
  const count = (value: number, unit: string): string => {
    const whole = Math.max(1, Math.round(value));
    return `in ${whole} ${unit}${whole === 1 ? '' : 's'}`;
  };
  if (days < 23.5 / 24) return count(days * 24, 'hour');
  if (days < 60) return count(days, 'day');
  if (days < 23.5 * 30.44) return count(days / 30.44, 'month');
  return count(days / 365.25, 'year');
}

/** "Year 38,300", or "Year 76,500 BC". Within a century of the present, the year itself. */
export function farYear(year: number): string {
  if (year > 1800 && year < 2300) return `Year ${Math.floor(year)}`;
  const hundreds = Math.round(Math.abs(year) / 100) * 100;
  return `Year ${plain(hundreds, 0)}${year < 0 ? ' BC' : ''}`;
}

/** "in 120 million years", "45 million years ago", or "today". */
export function millionsAway(myr: number): string {
  const whole = Math.round(Math.abs(myr));
  if (whole === 0) return 'today';
  return myr > 0 ? `in ${whole} million years` : `${whole} million years ago`;
}

/** Three significant figures and a unit: "7.59 billion years", "143 million years", "500 years", "18 days". */
export function longTime(years: number): string {
  const size = Math.abs(years);
  const short = (value: number) => plain(value, value < 9.995 ? 2 : value < 99.95 ? 1 : 0);
  if (size >= 999.5e9) return `${short(size / 1e12)} trillion years`;
  if (size >= 999.5e6) return `${short(size / 1e9)} billion years`;
  if (size >= 999.5e3) return `${short(size / 1e6)} million years`;
  if (size >= 1.95) return `${rough(size)} years`;
  const days = size * 365.25;
  if (days >= 1.95) return `${rough(days)} days`;
  if (days * 24 >= 1.95) return `${rough(days * 24)} hours`;
  return `${rough(days * 1440)} minutes`;
}

/** The same for times of any length, down to "0.35 milliseconds". */
export function anyTime(years: number): string {
  const seconds = Math.abs(years) * 365.25 * 86_400;
  if (seconds >= 120) return longTime(years);
  const short = (value: number) => plain(value, value < 0.995 ? 2 : value < 9.95 ? 1 : 0);
  return seconds >= 0.1 ? `${short(seconds)} seconds` : `${short(seconds * 1000)} milliseconds`;
}

/** The same, from today: "in 7.59 billion years", "today". */
export function longTimeAway(years: number): string {
  if (Math.abs(years) < 5e6) return 'today';
  return years > 0 ? `in ${longTime(years)}` : `${longTime(years)} ago`;
}

export const capitalised = (text: string): string => text[0].toUpperCase() + text.slice(1);

/** "in 36,300 years", "79,800 years ago", or "today". */
export function yearsAway(years: number): string {
  if (Math.abs(years) < 50) return 'today';
  const text = `${plain(Math.round(Math.abs(years) / 100) * 100, 0)} years`;
  return years > 0 ? `in ${text}` : `${text} ago`;
}

/** "0.214 s before the crash" */
/** 0.004 -> "about 250 times slower". */
export function slowness(rate: number): string {
  const slower = 1 / Math.abs(rate);
  return slower < 1.05 ? 'real time' : `about ${rough(slower)} times slower`;
}

export function toCrash(seconds: number): string {
  const text = `${plain(Math.abs(seconds), 3)} s`;
  return `${text} ${seconds < 0 ? 'before' : 'after'} the crash`;
}

/** How much time a film shows in each second: "12 seconds / s", "3.4 hours / s", "24 days / s". */
export function filmPace(seconds: number): string {
  const size = Math.abs(seconds);
  const [unit, name] =
    size < 100
      ? [1, 'seconds']
      : size < 6000
        ? [60, 'minutes']
        : size < 172800
          ? [3600, 'hours']
          : [86400, 'days'];
  return `${rough(size / unit)} ${name} / s`;
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** "4 Jan 2027" */
export function date(tdb: number): string {
  const [year, month, day] = formatUtc(tdb).slice(0, 10).split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
