import { beforeAll, describe, expect, it } from 'vitest';
import { bodyById } from '@/core/bodies/index.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { AU_KM, DEG, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { addScaled, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { subPoint } from '@/core/orientation/index.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { loadStore } from './loadStore.ts';

/**
 * End-to-end checks: ephemeris, time scales and Earth's rotation all have to be right at once
 * for a computed event to land where and when it was observed or predicted.
 */
let system: SolarSystem;
beforeAll(async () => {
  const store = await loadStore();
  system = new SolarSystem(store);
  for (const year of [2012, 2020, 2027, 2029]) await store.loadPlanets(calendarToTdb(year, 6, 1));
});

function positions(tdb: number, ...ids: string[]): Vec3[] {
  return ids.map((id) => {
    const state = createState();
    expect(system.stateAt(id, tdb, state)).toBe(true);
    return state.position;
  });
}

const angle = (a: Vec3, b: Vec3) => Math.acos(dot(a, b) / (length(a) * length(b))) / DEG;

describe('total solar eclipse of 2 August 2027', () => {
  // NASA: greatest eclipse 10:06:50 TD+UT, at 25.5 N, 33.2 E, https://eclipse.gsfc.nasa.gov
  it('puts the shadow axis near Luxor at greatest eclipse', () => {
    const tdb = calendarToTdb(2027, 8, 2, 10, 6, 50);
    const [sun, moon, earth] = positions(tdb, 'sun', 'moon', 'earth');
    const axis = normalize([0, 0, 0], sub([0, 0, 0], moon, sun));
    const start = sub([0, 0, 0], moon, earth);
    const body = bodyById('earth')!;
    const along = -dot(start, axis);
    const miss = length(addScaled([0, 0, 0], start, axis, along));
    expect(miss).toBeLessThan(body.radius.mean);
    const reach = along - Math.sqrt(body.radius.mean ** 2 - miss ** 2);
    const ground = addScaled([0, 0, 0], start, axis, reach);
    const { lat, lon } = subPoint(body.rotation!, tdb, ground);
    expect(Math.abs(lat - 25.5)).toBeLessThan(0.5);
    expect(Math.abs(lon - 33.2)).toBeLessThan(0.5);
  });
});

describe('other observed events', () => {
  it('sees Venus cross the Sun on 6 June 2012, closest at 01:29 UTC', () => {
    // Geocentric minimum separation 554.4 arcseconds.
    let best = { angle: Infinity, minute: 0 };
    for (let minute = -120; minute <= 120; minute++) {
      const tdb = calendarToTdb(2012, 6, 6, 1, 29) + minute / 1440;
      const [earth] = positions(tdb, 'earth');
      const [sun] = positions(tdb - AU_KM / SPEED_OF_LIGHT_KMS / 86_400, 'sun');
      const [venus] = positions(tdb - (0.2887 * AU_KM) / SPEED_OF_LIGHT_KMS / 86_400, 'venus');
      const separation = angle(sub([0, 0, 0], sun, earth), sub([0, 0, 0], venus, earth));
      if (separation < best.angle) best = { angle: separation, minute };
    }
    expect(Math.abs(best.angle * 3600 - 554.4)).toBeLessThan(3);
    expect(Math.abs(best.minute)).toBeLessThan(8);
  });

  it('shows Jupiter and Saturn 6.1 arcminutes apart on 21 December 2020', () => {
    const [earth, jupiter, saturn] = positions(
      calendarToTdb(2020, 12, 21, 18, 20),
      'earth',
      'jupiter',
      'saturn',
    );
    const separation = angle(sub([0, 0, 0], jupiter, earth), sub([0, 0, 0], saturn, earth)) * 60;
    expect(Math.abs(separation - 6.1)).toBeLessThan(0.3);
  });

  it('lines up Sun, Earth and Moon for the lunar eclipse of 26 June 2029', () => {
    const [sun, earth, moon] = positions(calendarToTdb(2029, 6, 26, 3, 22), 'sun', 'earth', 'moon');
    // The umbra is about 0.7 degrees in radius at the Moon; this eclipse is nearly central.
    expect(angle(sub([0, 0, 0], earth, sun), sub([0, 0, 0], moon, earth))).toBeLessThan(0.1);
  });
});
