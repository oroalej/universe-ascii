import { describe, expect, it } from 'vitest';
import { attitude } from '@/app/missionAttitude.ts';
import { relativeTo } from '@/app/MissionFlight.ts';
import { DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { length, sub, type Vec3 } from '@/core/math/vec3.ts';
import {
  type Asteroid,
  asteroids,
  craterPlaces,
  groundOf,
  lutetia,
  passes,
  steins,
} from '@/core/missions/asteroids.ts';
import { missionModel } from '@/scene/missionModels.ts';
import { Mesh } from 'three';
import { angleBetween, at, mission, useReplay } from './replay.ts';

const replay = useReplay();
const { goTo, between } = replay;

/** Angle at an asteroid between the Sun and Rosetta, degrees. */
function phaseAngle(id: Asteroid['id']): number {
  const { flight, views } = replay.simulation;
  const place = flight.get(id)!.position;
  const sun = sub([0, 0, 0], views.get('sun')!.position, place);
  return angleBetween(sun, sub([0, 0, 0], flight.get('rosetta')!.position, place)) / DEG;
}
/** Latitude and longitude at which Rosetta is overhead, degrees. */
function below(id: Asteroid['id']): [number, number] {
  const { flight } = replay.simulation;
  const view = flight.get(id)!;
  const way = sub([0, 0, 0], flight.get('rosetta')!.position, view.position);
  const [x, y, z] = applyTranspose([0, 0, 0], attitude(replay.simulation, view)!, way);
  return [Math.asin(z / length(way)) / DEG, (Math.atan2(y, x) / DEG + 360) % 360];
}

describe('the asteroids that Rosetta passed', () => {
  it('are as far away and as fast as was measured', async () => {
    const published = [
      ['steins', '2008-09-05T18:38:20', 803, 1, 8.62],
      // With an error of 7.5 km (Wikipedia, "21 Lutetia").
      ['lutetia', '2010-07-10T15:44:57', 3168, 7.5, 15],
    ] as const;
    for (const [id, time, away, room, speed] of published) {
      let [least, when] = [Infinity, 0];
      for (let seconds = -60; seconds <= 60; seconds += 2) {
        await goTo(mission('rosetta'), at(time) + seconds / SECONDS_PER_DAY);
        const now = between(id, 'rosetta');
        if (now < least) [least, when] = [now, seconds];
      }
      expect(Math.abs(least - away), id).toBeLessThan(room);
      expect(Math.abs(when), id).toBeLessThan(6);
      expect(length(passes[id].speed), id).toBeCloseTo(speed, 1);
    }
  });

  it('are lit as they were on the pictures', async () => {
    // Lamy et al. 2010: 38 degrees on the way in, almost none at 18:36, 51 at the closest, and 141 on the way out.
    const seen = [
      ['2008-09-05T16:00:00', 38, 2],
      ['2008-09-05T18:36:20', 0, 2],
      ['2008-09-05T18:38:20', 51, 1.5],
      ['2008-09-05T21:30:00', 141, 2],
    ] as const;
    for (const [time, angle, room] of seen) {
      await goTo(mission('rosetta'), at(time));
      expect(Math.abs(phaseAngle('steins') - angle), time).toBeLessThan(room);
    }
  });

  it('show the sides that Rosetta saw', async () => {
    // Topaz was in the middle of the picture (ESA), and Rosetta flew over the north pole of Lutetia.
    await goTo(mission('rosetta'), at('2008-09-05T18:38:00'));
    const [latitude, longitude] = below('steins');
    expect(Math.abs(latitude + 7.7)).toBeLessThan(10);
    expect(Math.abs(((longitude + 180) % 360) - 180)).toBeLessThan(15);
    let north = -90;
    for (let minutes = -8; minutes <= 2; minutes += 0.5) {
      await goTo(mission('rosetta'), at('2010-07-10T15:44:57') + minutes / 1440);
      north = Math.max(north, below('lutetia')[0]);
    }
    expect(north).toBeGreaterThan(80);
  });

  it('have their measured sizes, and craters where they should be', () => {
    const sizes = [
      [steins, 6.67, 5.81, 4.47],
      [lutetia, 121, 101, 75],
    ] as const;
    for (const [asteroid, ...wanted] of sizes) {
      const { hull } = missionModel(asteroid.id).geometry;
      hull.computeBoundingBox();
      const box = new Mesh(hull).geometry.boundingBox!;
      const size = box.max.clone().sub(box.min).toArray();
      size.forEach((value, i) => {
        // Flat sides and craters take a little off.
        expect(value / 1000 / wanted[i], `${asteroid.id} ${i}`).toBeGreaterThan(0.86);
        expect(value / 1000 / wanted[i], `${asteroid.id} ${i}`).toBeLessThan(1.04);
      });
      for (const { at: place, latitude, longitude, name } of craterPlaces(asteroid)) {
        const [x, y, z] = place;
        // On a body that is not round, a place is not quite where its direction points in the round shape.
        expect(Math.abs(Math.asin(z / length(place)) / DEG - latitude), name).toBeLessThan(1.5);
        const turn = Math.atan2(y, x) / DEG - longitude;
        const aside = ((((turn + 180) % 360) + 360) % 360) - 180;
        expect(Math.abs(aside) * Math.cos(latitude * DEG), name).toBeLessThan(1.5);
      }
    }
  });

  it('are deeper inside of a crater than on its rim', () => {
    const [diamond] = craterPlaces(asteroids.steins);
    const ground = groundOf(asteroids.steins);
    expect(diamond.name).toBe('Diamond');
    const towards = diamond.at.map((value) => value / length(diamond.at)) as Vec3;
    expect(ground(towards).sunk).toBeGreaterThan(0.5);
  });
});

describe('the end of Cassini', () => {
  it('has its last signal where it was sent from, and breaks up at the heights that were predicted', async () => {
    const story = mission('cassini');
    // The signal took 83 minutes and reached the Earth at 11:55:46 UTC.
    const last = at('2017-09-15T10:32:20');
    const phase = story.craft[0].phases.at(-1)!;
    expect(phase.look).toBe('cassini-breaking');
    expect(Math.abs(phase.from - last) * 1440).toBeLessThan(2.5);
    const heights = [
      [0, 1900, 80],
      [130, 1100, 20],
      [204, 700, 20],
      [285, 350, 20],
    ] as const;
    for (const [seconds, height, room] of heights) {
      await goTo(story, phase.from + seconds / SECONDS_PER_DAY);
      const what = `after ${seconds} s`;
      expect(Math.abs(replay.heightOf('cassini', 'saturn') - height), what).toBeLessThan(room);
    }
  });

  it('loses one part after the other, until nothing is left', () => {
    const { loose = [] } = missionModel('cassini-breaking');
    const left = (seconds: number) =>
      loose.filter(({ move, geometry }) => move(new Mesh(geometry), seconds, 0)).length;
    expect(left(0)).toBe(loose.length);
    expect(left(230)).toBeLessThan(loose.length);
    expect(left(230)).toBeGreaterThan(6);
    expect(left(286)).toBe(0);
    // In one piece at first, whichever way it is turned.
    for (const { move, geometry } of loose) {
      const mesh = new Mesh(geometry);
      move(mesh, 0, 0);
      expect(mesh.position.length()).toBeLessThan(9);
    }
  });

  it('flies between Saturn and its rings', async () => {
    const story = mission('cassini');
    let [least, speed] = [Infinity, 0];
    for (let minutes = -20; minutes <= 20; minutes += 1) {
      await goTo(story, at('2017-04-26T09:01:00') + minutes / 1440);
      const height = replay.heightOf('cassini', 'saturn');
      if (height > least) continue;
      least = height;
      const own = relativeTo(replay.simulation, replay.simulation.flight.list[0], 'saturn')!;
      speed = length(own.velocity) * 3600;
    }
    // NASA: 3,000 km above the clouds, at 124,000 km/h.
    expect(Math.abs(least - 3000)).toBeLessThan(250);
    expect(Math.abs(speed / 124_000 - 1)).toBeLessThan(0.02);
  });
});
