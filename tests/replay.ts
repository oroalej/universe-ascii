import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, vi } from 'vitest';
import { relativeTo } from '@/app/MissionFlight.ts';
import { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { semiAxes } from '@/core/bodies/shape.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { distance, dot, length, type Vec3 } from '@/core/math/vec3.ts';
import { type Mission, missionById } from '@/core/missions/index.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { calendarToTdb, utcMsToTdb } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';

export const at = (utc: string): number => utcMsToTdb(Date.parse(`${utc}Z`));
export const mission = (id: string): Mission => missionById(id)!;

/** Radians. */
export const angleBetween = (a: Readonly<Vec3>, b: Readonly<Vec3>): number =>
  Math.acos(Math.max(-1, Math.min(1, dot(a, b) / length(a) / length(b))));

/** A simulation for each test, which can be put on any moment of a mission. */
export function useReplay() {
  const replay = {
    simulation: null as unknown as Simulation,

    /** Puts the replay on a date, with everything in its place. */
    async goTo(story: Mission, tdb: number): Promise<void> {
      const { store, mission: time, clock } = replay.simulation;
      await Promise.all([store.loadMission(story.id), store.loadPlanets(tdb), store.loadPaths()]);
      Object.assign(time, { story, active: true, playing: false });
      time.setDate(tdb);
      clock.set(tdb);
      clock.playing = false;
      replay.simulation.refresh();
    },

    /** Height above the ground of a round body, km. */
    heightOf(craft: string, on: string): number {
      const { simulation } = replay;
      const own = relativeTo(simulation, simulation.flight.get(craft)!, on)!;
      const body = bodyById(on)!;
      const axes = bodyAxes(body, simulation.snapshot.tdb);
      const place = applyTranspose([0, 0, 0], axes, own.position);
      const radii = semiAxes(body.radius);
      const share = Math.hypot(...place.map((value, i) => value / radii[i]));
      return length(own.position) * (1 - 1 / share);
    },

    /** Between two craft, km. */
    between(a: string, b: string): number {
      const { flight } = replay.simulation;
      return distance(flight.get(a)!.position, flight.get(b)!.position);
    },
  };
  beforeEach(async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const file = url.slice(url.indexOf('data/') + 5);
      return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
    });
    replay.simulation = await Simulation.create(calendarToTdb(2026, 12, 22));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    useSettings.setState({ mission: null });
  });
  return replay;
}
