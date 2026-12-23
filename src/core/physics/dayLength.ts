/**
 * Time from one sunrise to the next, days. A body that spins the way it orbits has to turn a little
 * further to face the Sun again; one that spins backwards gets there sooner.
 * @param rotation sidereal rotation period, days
 * @param year length of the orbit around the Sun, days: for a moon, that of its planet
 * @param tilt angle between the spin and the orbit, degrees; above 90 the spin is backwards
 */
export function solarDay(rotation: number, year: number, tilt: number): number {
  const turns = 1 / Math.abs(rotation);
  const laps = 1 / Math.abs(year);
  return 1 / Math.abs(tilt > 90 ? turns + laps : turns - laps);
}
