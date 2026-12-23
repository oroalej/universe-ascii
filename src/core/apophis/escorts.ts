import planned from '@/core/apophis/apex.json';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { cross, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { indexAt } from '@/core/stories/stages.ts';

/** The path that is planned for OSIRIS-APEX around the flyby, from the middle of the Earth. */
const rows = planned.rows.map(([tdb, x, y, z, vx, vy, vz]) => ({
  tdb,
  place: apply([0, 0, 0], ICRF_TO_ECLIPTIC, [x, y, z]),
  motion: apply([0, 0, 0], ICRF_TO_ECLIPTIC, [vx, vy, vz]),
}));
const dates = rows.map(({ tdb }) => tdb);
/** Its first and last date, and the one of the row closest to the Earth, TDB days since J2000. */
export const APEX_PATH = {
  from: dates[0],
  to: dates[dates.length - 1],
  closest: rows.reduce((a, b) => (length(b.place) < length(a.place) ? b : a)).tdb,
} as const;

/** Where OSIRIS-APEX is planned to be, from the Earth on ecliptic axes, km. Null outside those few days. */
export function apexAt(tdb: number): Vec3 | null {
  if (tdb < APEX_PATH.from || tdb > APEX_PATH.to) return null;
  const i = Math.min(rows.length - 2, indexAt(dates, tdb));
  const [a, b] = [rows[i], rows[i + 1]];
  const days = b.tdb - a.tdb;
  const t = (tdb - a.tdb) / days;
  const [t2, t3, size] = [t * t, t * t * t, days * SECONDS_PER_DAY];
  return [0, 1, 2].map(
    (k) =>
      (2 * t3 - 3 * t2 + 1) * a.place[k] +
      (t3 - 2 * t2 + t) * size * a.motion[k] +
      (3 * t2 - 2 * t3) * b.place[k] +
      (t3 - t2) * size * b.motion[k],
  ) as Vec3;
}

/** How far Ramses is to stay away on the day of the flyby, km. */
export const RAMSES_KM = 5;

/** OSIRIS-APEX close to the ground, in km from the middle of Apophis. Where it will be on which day is not known. */
export function apexFrom(toSun: Readonly<Vec3>, km: number): Vec3 {
  const east = cross([0, 0, 0], [0, 0, 1], toSun);
  normalize(east, east);
  const way: Vec3 = [0, 1, 2].map((i) => 0.66 * toSun[i] + 0.74 * east[i]) as Vec3;
  way[2] += 0.16;
  return scale([0, 0, 0], normalize(way, way), km);
}

/** Ramses keeps the Sun on one side of Apophis. On which one is not published, so this is an example. */
export function ramsesFrom(toSun: Readonly<Vec3>): Vec3 {
  const east = cross([0, 0, 0], [0, 0, 1], toSun);
  normalize(east, east);
  const way: Vec3 = [0, 1, 2].map((i) => 0.62 * toSun[i] - 0.75 * east[i]) as Vec3;
  way[2] += 0.12;
  return scale([0, 0, 0], normalize(way, way), RAMSES_KM);
}
