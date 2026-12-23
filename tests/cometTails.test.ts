import { beforeAll, describe, expect, it } from 'vitest';
import type { ActiveComet } from '@/app/comets.ts';
import { AU_KM, DEG, GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, cross, distance, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { coast } from '@/core/physics/coast.ts';
import {
  BETAS,
  type CometActivity,
  cometActivity,
  type CometId,
  cometState,
  dustAge,
  dustPlaces,
  fanReach,
  fanShare,
  flareAt,
  gasPlace,
  lagAngle,
  nearestPerihelion,
  WIND_SPEED,
} from '@/core/physics/cometTails.ts';
import { calendarToTdb, formatUtc } from '@/core/time/index.ts';
import { createTailGrains, fillDust, fillFan, fillGas } from '@/scene/cometGrains.ts';
import { loadStore } from './loadStore.ts';

const comets = Object.keys(cometActivity) as CometId[];
let store: EphemerisStore;
beforeAll(async () => {
  store = await loadStore();
  await store.loadPaths();
});

/** A comet from the Sun, and the Sun from the Earth. */
async function cometOn(id: CometId, tdb: number) {
  await store.loadPlanets(tdb);
  const [own, sun, earth] = [createState(), createState(), createState()];
  store.stateAt(id, tdb, own);
  store.stateAt('sun', tdb, sun);
  store.stateAt('earth-moon-barycenter', tdb, earth);
  const orbit: StateVector = {
    position: sub([0, 0, 0], own.position, sun.position),
    velocity: sub([0, 0, 0], own.velocity, sun.velocity),
  };
  const now = cometState(cometActivity[id], orbit);
  const comet: ActiveComet = { orbit, now };
  /** Angle on the sky of the Earth between the head and a place near it, degrees. */
  const seen = (offset: Vec3): number => {
    const head = sub([0, 0, 0], own.position, earth.position);
    const end = add([0, 0, 0], head, offset);
    return Math.acos(dot(head, end) / (length(head) * length(end))) / DEG;
  };
  return { ...comet, comet, seen };
}

const gasTailOf = ({ orbit, now }: ActiveComet, tdb: number): Vec3 =>
  gasPlace(orbit, tdb, now.gasTail / WIND_SPEED / SECONDS_PER_DAY);

describe('coasting around the Sun', () => {
  const start: StateVector = { position: [AU_KM, 0, 1e7], velocity: [-12, 31, 4] };

  /** The same in many small steps (velocity Verlet). */
  function inSteps(mu: number, seconds: number): Vec3 {
    const steps = 20_000;
    const dt = seconds / steps;
    const p = [...start.position];
    const v = [...start.velocity];
    const pull = () => p.map((value) => (-mu * value) / Math.hypot(...p) ** 3);
    let a = pull();
    for (let i = 0; i < steps; i++) {
      for (let k = 0; k < 3; k++) p[k] += v[k] * dt + (a[k] * dt * dt) / 2;
      const next = pull();
      for (let k = 0; k < 3; k++) v[k] += ((a[k] + next[k]) * dt) / 2;
      a = next;
    }
    return p as Vec3;
  }

  it('gives the same as small steps, for a pull, no force at all, and a push', () => {
    for (const share of [1, 0.4, 0, -0.15, -2]) {
      for (const days of [-90, 40, 200]) {
        const seconds = days * SECONDS_PER_DAY;
        const { position } = coast(start, share * GM_SUN, seconds);
        const miss = distance(position, inSteps(share * GM_SUN, seconds));
        expect(miss, `${share} for ${days} days`).toBeLessThan(200);
      }
    }
  });

  it('comes back to where it started', () => {
    const there = coast(start, GM_SUN, 5e6);
    expect(distance(coast(there, GM_SUN, -5e6).position, start.position)).toBeLessThan(0.01);
  });
});

describe('passages by the Sun', () => {
  it('are where the paths come closest', async () => {
    for (const id of comets) {
      for (const tdb of cometActivity[id].perihelia) {
        const { orbit } = await cometOn(id, tdb);
        // At that moment it moves exactly sideways.
        const outward = dot(orbit.position, orbit.velocity) / length(orbit.position);
        expect(Math.abs(outward), `${id} on ${formatUtc(tdb)}`).toBeLessThan(0.02);
      }
    }
  });

  it('match the published dates', () => {
    const day = (id: CometId, year: number) =>
      formatUtc(nearestPerihelion(cometActivity[id], calendarToTdb(year, 6, 1))).slice(0, 10);
    expect(day('halley', 1910)).toBe('1910-04-20');
    expect(day('halley', 1986)).toBe('1986-02-09');
    expect(day('halley', 2061)).toBe('2061-07-28');
    expect(day('hale-bopp', 1997)).toBe('1997-04-01');
    expect(day('churyumov-gerasimenko', 2015)).toBe('2015-08-13');
    expect(day('encke', 2027)).toBe('2027-02-10');
  });
});

describe('Hale-Bopp on 1 April 1997', () => {
  const tdb = calendarToTdb(1997, 4, 1);

  it('has a gas tail about as long as observed: 20 degrees, or 150 million km', async () => {
    const { comet, seen, now } = await cometOn('hale-bopp', tdb);
    const tail = gasTailOf(comet, tdb);
    // The formula is good to about 30 percent.
    expect(length(tail) / 1.5e8).toBeGreaterThan(0.7);
    expect(length(tail) / 1.5e8).toBeLessThan(1.4);
    expect(seen(tail)).toBeGreaterThan(16);
    expect(seen(tail)).toBeLessThan(26);
    // Around 1e31 molecules a second, or 300 tons.
    expect(now.water / 3e5).toBeGreaterThan(0.6);
    expect(now.water / 3e5).toBeLessThan(1.6);
  });

  it('has a dust tail of 20 to 22 degrees that lags far behind the gas', async () => {
    const { orbit, now, seen, comet } = await cometOn('hale-bopp', tdb);
    const age = dustAge(now.dustTail, now.distance);
    const [{ offset }] = dustPlaces(orbit, age, [BETAS.largest]);
    expect(seen(offset)).toBeGreaterThan(15);
    expect(seen(offset)).toBeLessThan(28);
    expect(lagAngle(orbit, offset)).toBeGreaterThan(2 * lagAngle(orbit, gasTailOf(comet, tdb)));
  });
});

describe('Halley in 1986', () => {
  it('has a gas tail in line with the pictures of ESO', async () => {
    // At least 22 million km on 22 February, and at least 50 million on the 27th.
    const first = await cometOn('halley', calendarToTdb(1986, 2, 22));
    const second = await cometOn('halley', calendarToTdb(1986, 2, 27));
    expect(first.now.distance * AU_KM).toBeGreaterThan(95e6);
    expect(first.now.distance * AU_KM).toBeLessThan(101e6);
    expect(first.now.gasTail).toBeGreaterThan(22e6);
    expect(second.now.gasTail).toBeGreaterThan(0.65 * 50e6);
  });

  it('sleeps far out, where it is today', async () => {
    const { now } = await cometOn('halley', calendarToTdb(2026, 12, 22));
    expect(now).toMatchObject({ awake: 0, gasTail: 0, dustTail: 0, coma: 0, water: 0 });
  });
});

describe('both tails', () => {
  it('point away from the Sun and trail behind the comet', async () => {
    for (const id of comets) {
      const perihelion = nearestPerihelion(cometActivity[id], calendarToTdb(2000, 1, 1));
      for (const days of [-40, -10, 0, 10, 40]) {
        const tdb = perihelion + days;
        const { orbit, now, comet } = await cometOn(id, tdb);
        const normal = cross([0, 0, 0], orbit.position, orbit.velocity);
        const ahead = normalize([0, 0, 0], cross([0, 0, 0], normal, orbit.position));
        const dust = dustPlaces(orbit, dustAge(3e7, now.distance), [0.05, 0.3, 1]);
        const gas = gasTailOf({ ...comet, now: { ...now, gasTail: 3e7 } }, tdb);
        expect(lagAngle(orbit, gas) / DEG).toBeLessThan(16);
        expect(dot(gas, ahead)).toBeLessThan(0);
        for (const { offset } of dust) {
          expect(dot(offset, orbit.position), `${id} ${days}`).toBeGreaterThan(0);
          expect(dot(offset, ahead)).toBeLessThan(0);
        }
      }
    }
  });

  it('grow on the way in, and only where they were seen', async () => {
    for (const id of comets) {
      const perihelion = nearestPerihelion(cometActivity[id], calendarToTdb(2000, 1, 1));
      const early = (await cometOn(id, perihelion - 150)).now;
      const late = (await cometOn(id, perihelion - 5)).now;
      const { gasTail, dustTail } = cometActivity[id];
      expect(late.gasTail > 1.5 * early.gasTail).toBe(gasTail);
      expect(late.dustTail > 1.5 * early.dustTail).toBe(dustTail);
    }
  });

  it('are made of dots with a sensible place, size and light', async () => {
    const tdb = calendarToTdb(1997, 3, 20);
    const { comet, now } = await cometOn('hale-bopp', tdb);
    const [gas, dust] = [createTailGrains(400), createTailGrains(400)];
    fillGas(gas, comet, tdb, 0);
    fillDust(dust, comet, tdb);
    for (const { position, size, light, count } of [gas, dust]) {
      for (let i = 0; i < count; i++) {
        const far = Math.hypot(...position.subarray(i * 3, i * 3 + 3));
        expect(size[i]).toBeGreaterThan(0);
        expect(light[i]).toBeGreaterThanOrEqual(0);
        if (far > 1.15 * now.gasTail) expect(light[i]).toBeLessThan(1e-3);
      }
      expect(Math.max(...light)).toBeGreaterThan(0);
    }
  });
});

describe('the comets from other stars', () => {
  it('Borisov has a tail of 100,000 to 600,000 km near the Sun, and flares up in March 2020', async () => {
    const { now } = await cometOn('borisov', calendarToTdb(2019, 11, 24));
    expect(now.dustTail).toBeGreaterThan(1e5);
    expect(now.dustTail).toBeLessThan(6e5);
    expect(now.gasTail).toBe(0);
    const activity: CometActivity = cometActivity.borisov;
    expect(flareAt(activity, calendarToTdb(2020, 3, 1))).toBe(0);
    expect(flareAt(activity, calendarToTdb(2020, 3, 9))).toBeCloseTo(0.7, 1);
    expect(flareAt(activity, calendarToTdb(2020, 6, 1))).toBeLessThan(0.01);
  });

  it('the dust of 3I/ATLAS stands towards the Sun in July 2025, and behind it in autumn', async () => {
    const activity: CometActivity = cometActivity['atlas-3i'];
    expect(fanShare(activity, calendarToTdb(2025, 7, 21))).toBe(1);
    expect(fanShare(activity, calendarToTdb(2025, 10, 1))).toBe(0);
    const { comet } = await cometOn('atlas-3i', calendarToTdb(2025, 7, 21));
    const grains = createTailGrains(300);
    fillFan(grains, comet, activity.fan!);
    const sunward = apply([0, 0, 0], ICRF_TO_ECLIPTIC, comet.orbit.position).map((x) => -x) as Vec3;
    let [ahead, all] = [0, 0];
    for (let i = 0; i < grains.count; i++) {
      const place = [...grains.position.slice(3 * i, 3 * i + 3)] as Vec3;
      expect(length(place)).toBeLessThan(3 * fanReach(activity.fan!, comet.now.distance));
      if (dot(place, sunward) > 0) ahead += grains.light[i];
      all += grains.light[i];
    }
    // Most of the light. The rest has been turned around by now.
    expect(ahead / all).toBeGreaterThan(0.75);
  });

  it('3I/ATLAS has a tail of 5 to 12 million km in November 2025', async () => {
    const { now } = await cometOn('atlas-3i', calendarToTdb(2025, 11, 10));
    expect(now.gasTail).toBeGreaterThan(5e6);
    expect(now.gasTail).toBeLessThan(12e6);
  });
});
