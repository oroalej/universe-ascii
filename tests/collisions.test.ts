import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { siteOf } from '@/app/collisions/comet.ts';
import { seenFireball, hitSeconds } from '@/app/collisions/cometLook.ts';
import { impactSite } from '@/app/collisions/impactSite.ts';
import { groundOf, parseAsteroids } from '@/core/collisions/asteroidShapes.ts';
import { grainsAt, parseBreakUp } from '@/core/collisions/breakup.ts';
import {
  arrivals,
  BREAK_UP_ENDS,
  CLOSEST,
  cometStory,
  fragmentById,
  fragments,
  JUPITER,
} from '@/core/collisions/comet.ts';
import { CUBE_PASSES, DART_SPEED, dartStory, HERA } from '@/core/collisions/dart.ts';
import {
  AFTER,
  BEFORE,
  dimorphosAt,
  dimorphosAxes,
  directionTo,
  HIT_SITE,
} from '@/core/collisions/didymos.ts';
import { CRATER_RADIUS, holeAt, leavesAt, leavesWith } from '@/core/collisions/ejecta.ts';
import { fireballAt, parseFireball } from '@/core/collisions/fireball.ts';
import { collisionStories } from '@/core/collisions/index.ts';
import { endOf, parseTracks, placeOn, speedOn, startOf } from '@/core/collisions/tracks.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, transpose } from '@/core/math/mat3.ts';
import { distance, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { collisionMoment } from '@/ui/collisionFacts.tsx';
import published from './fixtures/collisions.json';
import horizons from './fixtures/horizons-collisions.json';

const read = (file: string): ArrayBuffer =>
  new Uint8Array(readFileSync(`public/data/collisions/${file}`)).buffer;
const [whole, ...pieces] = parseTracks(read('comet.bin'));
const [didymos, dart, cube, hera, heraNear] = parseTracks(read('dart.bin'));
const breakUp = parseBreakUp(read('breakup.bin'));
const [didymosShape, dimorphos] = parseAsteroids(read('asteroids.bin'));
const fireball = parseFireball(
  new Uint8Array(gunzipSync(readFileSync('public/data/collisions/fireball.bin'))).buffer,
);

const stories = Object.values(collisionStories);
const tdbOf = (jd: number) => jd - 2_451_545;
const utc = (date: string): number => {
  const [year, month, day, hour, minute, second] = date.split(/[-T:]/).map(Number);
  return calendarToTdb(year, month, day, hour, minute, second);
};
const angleBetween = (a: Readonly<Vec3>, b: Readonly<Vec3>): number =>
  (Math.acos(Math.min(1, dot(a, b) / length(a) / length(b))) * 180) / Math.PI;

describe('the clock of the collisions', () => {
  it.each(stories)('$id: never runs backwards, and goes through all stages', (story) => {
    let last = -Infinity;
    const seen = new Set<string>();
    for (let seconds = 0; seconds <= story.seconds; seconds += 0.02) {
      const moment = story.valueAt(seconds);
      expect(moment).toBeGreaterThan(last);
      last = moment;
      seen.add(story.stageAt(seconds).id);
    }
    expect([...seen]).toEqual(story.stages.map(({ id }) => id));
  });

  it('shows each piece of the comet at the moment when it hits', () => {
    fragments.forEach(({ hit }, i) =>
      expect(Math.abs(cometStory.valueAt(hitSeconds[i]) - hit) * SECONDS_PER_DAY).toBeLessThan(0.1),
    );
    const impact = dartStory.startOf('impact');
    expect(dartStory.valueAt(impact)).toBeLessThan(0);
    expect(dartStory.valueAt(dartStory.startOf('cone'))).toBeGreaterThan(0);
  });

  it('tells how long it is until the impact', () => {
    const at = (story: (typeof stories)[number], moment: number) =>
      collisionMoment({ story, moment, tdb: story.event + moment });
    expect(at(dartStory, -0.012 / SECONDS_PER_DAY)).toBe('12 milliseconds before the impact');
    expect(at(cometStory, fragmentById('A').hit - 1)).toContain('15 Jul 1994');
  });
});

describe('comet Shoemaker-Levy 9', () => {
  it('has the pieces that were seen to hit, in the order of the letters', () => {
    expect(arrivals).toHaveLength(21);
    expect(arrivals[0].id).toBe('A');
    expect(arrivals.at(-1)!.id).toBe('W');
    expect(fragments.map(({ hit }) => hit)).toEqual(
      fragments.map(({ hit }) => hit).sort((a, b) => a - b),
    );
    expect(pieces).toHaveLength(fragments.length);
  });

  it.each(arrivals.map((piece) => [piece.id, piece] as const))(
    'piece %s reaches the clouds where and when it was seen',
    (id, piece) => {
      const track = pieces[fragments.findIndex((one) => one.id === id)];
      const tdb = cometStory.event + piece.hit;
      const toJupiter = transpose(bodyAxes(JUPITER, tdb));
      const place = apply([0, 0, 0], ICRF_TO_ECLIPTIC, placeOn(track, piece.hit, [0, 0, 0]));
      const site = siteOf(piece);
      const there = apply([0, 0, 0], toJupiter, place);
      expect(angleBetween(there, site)).toBeLessThan(published.impacts.degrees);
      expect(Math.abs(length(there) - length(site))).toBeLessThan(200);
      // Light took 43 minutes to the Earth.
      const seen = utc(piece.seen);
      const delay = (seen - tdb) * 1440;
      expect(Math.abs(delay - published.impacts.lightMinutes)).toBeLessThan(0.6);
      const speed = length(speedOn(track, piece.hit, [0, 0, 0]));
      expect(speed).toBeGreaterThan(59);
      expect(speed).toBeLessThan(62);
    },
  );

  it('passed Jupiter as close as published, where it broke up', () => {
    const { nearest, farthest, jd } = published.pass;
    expect(CLOSEST.away).toBeGreaterThan(nearest);
    expect(CLOSEST.away).toBeLessThan(farthest);
    const at = placeOn(whole, CLOSEST.moment, [0, 0, 0]);
    expect(length(at)).toBeCloseTo(CLOSEST.away, -1);
    for (const hours of [-0.5, 0.5]) {
      expect(length(placeOn(whole, CLOSEST.moment + hours / 24, [0, 0, 0]))).toBeGreaterThan(
        CLOSEST.away,
      );
    }
    expect(Math.abs(CLOSEST.moment + cometStory.event - tdbOf(jd))).toBeLessThan(0.05);
    // Inside the distance at which Jupiter can tear loose rubble apart, and outside the planet.
    const { equatorial } = JUPITER.radius;
    expect(CLOSEST.away / equatorial).toBeGreaterThan(1.2);
    expect(CLOSEST.away / equatorial).toBeLessThan(2.5);
  });

  it('is compared with every kind of reference value', () => {
    for (const rows of [horizons.comet, horizons.around, horizons.cube, horizons.dimorphos]) {
      expect(rows.length).toBeGreaterThan(1);
    }
  });

  it.each(horizons.comet)('piece $id follows JPL Horizons on JD $jd', ({ id, jd, position }) => {
    const track = pieces[fragments.findIndex((one) => one.id === id)];
    const place = placeOn(track, tdbOf(jd) - cometStory.event, [0, 0, 0]);
    const off = distance(place, position as Vec3);
    expect(off / length(place)).toBeLessThan(5e-4);
  });

  it('turns from a round pile into a long stream', () => {
    const out = new Float32Array(4 * breakUp.count);
    const long = (hours: number) => {
      grainsAt(breakUp, hours, out);
      let most = 0;
      for (let i = 0; i < out.length; i += 4) {
        most = Math.max(most, Math.hypot(out[i], out[i + 1], out[i + 2]));
      }
      return most;
    };
    // About 1.5 km wide: Asphaug & Benz 1996.
    expect(long(-3)).toBeGreaterThan(0.7);
    expect(long(-3)).toBeLessThan(0.95);
    let last = long(0.5);
    for (let hours = 1; hours <= BREAK_UP_ENDS; hours += 1) {
      const now = long(hours);
      expect(now).toBeGreaterThan(last);
      last = now;
    }
    expect(last).toBeGreaterThan(50);
  });

  it('cools as fast as Galileo saw', () => {
    expect(seenFireball(0).kelvin).toBe(published.fireball.kelvin);
    let last = seenFireball(0);
    for (let seconds = 1; seconds < 200; seconds++) {
      const now = seenFireball(seconds);
      expect(now.kelvin).toBeLessThanOrEqual(last.kelvin);
      expect(now.km).toBeGreaterThanOrEqual(last.km);
      last = now;
    }
  });

  it.each(published.cooling.kelvin)(
    'has a computed fireball that is about as hot after %f s as Galileo saw',
    (seconds, kelvin) => {
      const { lights } = fireballAt(fireball, seconds)!;
      const all = lights.reduce((sum, light) => sum + light.share, 0);
      const mean = lights.reduce((sum, light) => sum + light.share * light.kelvin, 0) / all;
      expect(mean / kelvin).toBeGreaterThan(0.6);
      expect(mean / kelvin).toBeLessThan(1.6);
    },
  );

  it('throws the fireball as high as Hubble saw, and lets it fall back', () => {
    expect(fireballAt(fireball, 0.1)).toBeNull();
    // About 3000 km: Hammel 1996.
    expect(fireballAt(fireball, 400)!.to[2]).toBeGreaterThan(3000);
    expect(fireballAt(fireball, 1700)!.to[2]).toBeLessThan(0);
  });

  it('goes on smoothly after the last computed moment', () => {
    const ends = fireball.frames.at(-1)!.time;
    const [before, after] = [
      fireballAt(fireball, ends - 1e-3)!,
      fireballAt(fireball, ends + 1e-3)!,
    ];
    for (const side of ['from', 'to'] as const) {
      expect(distance(before[side], after[side])).toBeLessThan(1);
    }
    before.lights.forEach(({ at }, i) => {
      expect(distance(at, after.lights[i].at)).toBeLessThan(1);
    });
  });
});

describe('DART', () => {
  it('flies at the asteroid with the published speed, and hits the published place', () => {
    const before = -300 / SECONDS_PER_DAY;
    const speed = speedOn(dart, before, [0, 0, 0]);
    expect(distance(speed, DART_SPEED)).toBeLessThan(0.002);
    expect(length(DART_SPEED)).toBeCloseTo(published.dart.speed, 3);
    // From the middle of Dimorphos to the place, on its axes.
    const site = directionTo(HIT_SITE.lat, HIT_SITE.lon);
    const { away } = groundOf(dimorphos, site);
    const place = apply([0, 0, 0], dimorphosAxes(0), site);
    const end = sub([0, 0, 0], placeOn(dart, 0, [0, 0, 0]), dimorphosAt(0));
    expect(distance(end, place.map((x) => (x * away) / 1000) as Vec3)).toBeLessThan(0.02);
  });

  it.each(horizons.dimorphos)('Dimorphos on JD $jd', ({ jd, position, within }) => {
    const place = dimorphosAt(tdbOf(jd) - dartStory.event);
    expect(1000 * distance(place, position as Vec3)).toBeLessThan(within);
  });

  it('shortens the orbit by 33 minutes', () => {
    const shorter = (BEFORE.period - AFTER.period) * 1440;
    expect(Math.abs(shorter - published.dart.shorter)).toBeLessThan(0.3);
    // It is hit on its front side, against the way that it flies.
    const speed = sub([0, 0, 0], dimorphosAt(0), dimorphosAt(-1e-4));
    expect(dot(speed, DART_SPEED)).toBeLessThan(0);
  });

  it('keeps one side of Dimorphos towards Didymos until it is hit', () => {
    for (const moment of [-3.2, -1.7, -0.1]) {
      const [x, , , y, , , z] = dimorphosAxes(moment);
      const down = normalize([0, 0, 0], dimorphosAt(moment));
      expect(dot([x, y, z], down)).toBeCloseTo(-1, 6);
    }
  });

  it.each(horizons.around)('$id follows JPL Horizons on JD $jd', ({ id, jd, position, within }) => {
    const moment = tdbOf(jd) - dartStory.event;
    const around = placeOn(didymos, moment, [0, 0, 0]);
    const place = placeOn(id === 'hera' ? hera : dart, moment, [0, 0, 0]);
    // The way of DART is packed as seen from the asteroid.
    const at =
      id === 'didymos' ? around : id === 'dart' ? place.map((x, i) => x + around[i]) : place;
    expect(distance(at as Vec3, position as Vec3)).toBeLessThan(within);
  });

  it.each(horizons.cube)('LICIACube follows JPL Horizons on JD $jd', ({ jd, position }) => {
    const place = placeOn(cube, tdbOf(jd) - dartStory.event, [0, 0, 0]);
    expect(distance(place, position as Vec3)).toBeLessThan(1);
  });

  it('opens a hole from the middle, and the edge leaves last and slowest', () => {
    expect(holeAt(0)).toBe(0);
    expect(holeAt(60)).toBe(CRATER_RADIUS);
    let last = Infinity;
    for (let away = 0.5; away < CRATER_RADIUS; away += 0.5) {
      expect(holeAt(leavesAt(away))).toBeCloseTo(away, 6);
      const speed = leavesWith(away);
      expect(speed).toBeLessThan(last);
      expect(speed).toBeGreaterThan(0);
      last = speed;
    }
  });

  it('hits level ground between the two boulders that the solar arrays touch', () => {
    const way = directionTo(HIT_SITE.lat, HIT_SITE.lon);
    const { away, up } = groundOf(dimorphos, way);
    const at = way.map((share) => share * away) as Vec3;
    const { height, atabaque, bodhran } = impactSite({
      ...{ didymos: didymosShape, dimorphos, site: { at, up } },
    });
    expect(Math.abs(height(0, 0))).toBeLessThan(1);
    const [a, b] = [atabaque.at, bodhran.at];
    // On both sides, and both within the 18 metres from tip to tip.
    expect(a[0] * b[0] + a[1] * b[1]).toBeLessThan(0);
    for (const spot of [a, b]) expect(Math.hypot(spot[0], spot[1])).toBeLessThan(9);
  });

  it('is watched by LICIACube from the published distance', () => {
    const from = (seconds: number) =>
      distance(
        placeOn(cube, seconds / SECONDS_PER_DAY, [0, 0, 0]),
        dimorphosAt(seconds / SECONDS_PER_DAY),
      );
    const passes = CUBE_PASSES * SECONDS_PER_DAY;
    expect(Math.abs(from(passes) - published.cube.km)).toBeLessThan(2);
    expect(from(passes - 3)).toBeGreaterThan(from(passes));
    expect(from(passes + 3)).toBeGreaterThan(from(passes));
  });

  it('is visited by Hera, which passes Mars on the way', () => {
    expect(startOf(hera)).toBeLessThanOrEqual(HERA.leaves);
    expect(endOf(hera)).toBeGreaterThanOrEqual(HERA.there);
    expect(HERA.mars).toBeCloseTo(tdbOf(horizons.mars.jd) - dartStory.event, 4);
    // The way is kept to within 5,000 km. An hour earlier or later, Hera was 30,000 km from Mars.
    const fromMars = sub(
      [0, 0, 0],
      placeOn(hera, HERA.mars, [0, 0, 0]),
      horizons.mars.position as Vec3,
    );
    expect(length(fromMars)).toBeLessThan(2e4);
    const away = length(placeOn(heraNear, HERA.there, [0, 0, 0]));
    expect(away).toBeGreaterThan(5);
    expect(away).toBeLessThan(60);
  });
});
