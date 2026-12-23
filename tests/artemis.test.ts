import { describe, expect, it } from 'vitest';
import { relativeTo } from '@/app/MissionFlight.ts';
import { dot, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { missionModel } from '@/scene/missionModels.ts';
import { Box3, Mesh } from 'three';
import { angleBetween, at, mission, useReplay } from './replay.ts';

const replay = useReplay();
const { goTo, heightOf, between } = replay;
const artemis = () => mission('artemis-2');

/** From one of its craft to another body, km. */
const towards = (id: string): Vec3 =>
  scale(
    [0, 0, 0],
    relativeTo(replay.simulation, replay.simulation.flight.list[0], id)!.position,
    -1,
  );

/** The moment between two others at which something turns, to within a second. */
async function when(from: string, to: string, turned: () => boolean): Promise<number> {
  let [low, high] = [at(from), at(to)];
  while ((high - low) * SECONDS_PER_DAY > 1) {
    const middle = (low + high) / 2;
    await goTo(artemis(), middle);
    if (turned()) high = middle;
    else low = middle;
  }
  return high;
}
const minutesFrom = (tdb: number, utc: string): number => Math.abs(tdb - at(utc)) * 1440;

/** The Earth behind the edge of the Moon, as seen from Orion. */
function earthHidden(): boolean {
  const [moon, earth] = [towards('moon'), towards('earth')];
  return angleBetween(moon, earth) < Math.asin(1737.4 / length(moon));
}

describe('Artemis II', () => {
  it('goes behind the Moon and comes back at the times that NASA gave', async () => {
    const set = await when('2026-04-06T22:30:00', '2026-04-06T22:55:00', earthHidden);
    expect(minutesFrom(set, '2026-04-06T22:41:00')).toBeLessThan(1.5);
    const rise = await when('2026-04-06T23:10:00', '2026-04-06T23:35:00', () => !earthHidden());
    expect(minutesFrom(rise, '2026-04-06T23:22:00')).toBeLessThan(1.5);
  });

  it('is as close to the Moon and as far from the Earth as was published', async () => {
    let [least, most] = [Infinity, 0];
    for (let minutes = 0; minutes < 30; minutes++) {
      await goTo(artemis(), at('2026-04-06T22:50:00') + minutes / 1440);
      least = Math.min(least, length(towards('moon')) - 1737.4);
      most = Math.max(most, length(towards('earth')) - 6378.1);
    }
    // 4,067 miles, and 252,756 miles.
    expect(Math.abs(least - 6545)).toBeLessThan(5);
    expect(Math.abs(most - 406_771)).toBeLessThan(15);
  });

  it('sees the Moon cover the Sun for almost an hour', async () => {
    const hidden = () => replay.simulation.flight.sunSeen === 0;
    const from = await when('2026-04-07T00:20:00', '2026-04-07T01:00:00', hidden);
    const to = await when('2026-04-07T01:00:00', '2026-04-07T01:50:00', () => !hidden());
    expect(Math.abs((to - from) * 1440 - 54)).toBeLessThan(2);
  });

  it('reaches orbit and comes back through the air as fast as was published', async () => {
    const { launch } = artemis();
    // The engines stop after 8 minutes and 1 second, at 27,228 feet per second.
    await goTo(artemis(), launch + 481 / SECONDS_PER_DAY);
    const climb = relativeTo(replay.simulation, replay.simulation.flight.list[0], 'earth')!;
    expect(Math.abs(length(climb.velocity) - 27_227.75 * 0.3048e-3)).toBeLessThan(0.05);
    const entry = await when(
      '2026-04-10T23:45:00',
      '2026-04-10T23:58:00',
      () => heightOf('artemis-2', 'earth') < 122,
    );
    expect(minutesFrom(entry, '2026-04-10T23:53:00')).toBeLessThan(1.5);
    await goTo(artemis(), entry);
    const fall = relativeTo(replay.simulation, replay.simulation.flight.list[0], 'earth')!;
    expect(length(fall.velocity)).toBeGreaterThan(10.9);
    expect(length(fall.velocity)).toBeLessThan(11.2);
    const down = dot(fall.position, fall.velocity) / length(fall.position) / length(fall.velocity);
    expect((Math.asin(down) * 180) / Math.PI).toBeCloseTo(-5.9, 0);
  });

  it('keeps the upper stage next to Orion while the crew flies by hand', async () => {
    const story = artemis();
    const from = story.stageStarts[story.stages.findIndex(({ id }) => id === 'by-hand')];
    let before = 0;
    for (let t = 1; t < 22; t += 0.5) {
      await goTo(story, story.dateAt(from + t));
      const { flight } = replay.simulation;
      if (!flight.get('icps')?.available) continue;
      const apart = between('artemis-2', 'icps');
      expect(apart, `${t} s`).toBeGreaterThan(0.008);
      if (before > 0) expect(apart / before, `${t} s`).toBeLessThan(6);
      before = apart;
    }
    expect(before).toBeGreaterThan(0);
  });

  it('has its craft in their published sizes', () => {
    const box = (look: Parameters<typeof missionModel>[0]) => {
      const { hull, panels } = missionModel(look).geometry;
      const all = new Box3();
      for (const part of [hull, panels]) if (part) all.expandByObject(new Mesh(part));
      return all.max.clone().sub(all.min);
    };
    // 322 feet high with its escape tower, and wings of 19 m from tip to tip.
    expect(Math.abs(box('sls').x - 98)).toBeLessThan(1.5);
    expect(Math.abs(box('orion-capsule').z - 5)).toBeLessThan(0.15);
  });

  it('floats where its path ends', async () => {
    const story = artemis();
    await goTo(story, story.end - 1 / SECONDS_PER_DAY);
    const view = replay.simulation.flight.whole(replay.simulation.mission.stage.craft)!;
    expect(view.available).toBe(true);
    expect(view.look).toBe('orion-afloat');
    expect(Math.abs(heightOf(view.craft.id, 'earth'))).toBeLessThan(0.01);
  });
});
