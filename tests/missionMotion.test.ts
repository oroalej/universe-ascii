import { Group, Matrix4, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { visitMission } from '@/app/actions.ts';
import { relativeTo } from '@/app/MissionFlight.ts';
import { groundSpeed } from '@/app/missionAttitude.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { axesAlong, column, Turning } from '@/app/Turning.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { type Mat3, multiply, transpose } from '@/core/math/mat3.ts';
import { add, distance, dot, length, sub } from '@/core/math/vec3.ts';
import { type MissionId, missions } from '@/core/missions/index.ts';
import { MissionCraft } from '@/scene/MissionCraft.ts';
import { angleBetween, mission, useReplay } from './replay.ts';

const replay = useReplay();
const { goTo, heightOf } = replay;
let simulation: Simulation;
beforeEach(() => {
  ({ simulation } = replay);
});
const DEG = Math.PI / 180;

/** Angle of the turn from one attitude to the other, degrees. */
function turnOf(from: Readonly<Mat3>, to: Readonly<Mat3>): number {
  const m = multiply(to, transpose(from));
  return Math.acos(Math.max(-1, Math.min(1, (m[0] + m[4] + m[8] - 1) / 2))) / DEG;
}

describe('the rockets', () => {
  it('climb straight up until they have cleared the tower, and lean only after that', async () => {
    for (const [id, pad, story] of [
      ['apollo-11', 'launch-tower', mission('apollo-11')],
      ['artemis-2', 'mobile-launcher', mission('artemis-2')],
      ['moon-starship', 'starship-tower', mission('starship-moon')],
    ] as const) {
      const tilts: number[] = [];
      const heights: number[] = [];
      for (const t of [0, 1, 2, 3, 4, 5, 6, 7, 8, 60, 120]) {
        await goTo(story, story.launch + t / SECONDS_PER_DAY);
        simulation.flight.updateCamera([0, 0, 0], 1e-3, 1);
        const rocket = simulation.flight.get(id)!;
        const { position } = relativeTo(simulation, rocket, 'earth')!;
        const tower = relativeTo(simulation, simulation.flight.get(pad)!, 'earth')!.position;
        const way = sub([0, 0, 0], position, tower);
        const up = dot(way, tower) / length(tower);
        heights.push(up);
        tilts.push(angleBetween(column(rocket.axes!, 0), position) / DEG);
        if (t > 8) continue;
        const aside = Math.sqrt(Math.max(0, dot(way, way) - up ** 2)) * 1000;
        expect(aside, `${id} at ${t} s, m`).toBeLessThan(1);
        expect(tilts.at(-1), `${id} at ${t} s, degrees`).toBeLessThan(1);
      }
      heights
        .slice(1)
        .forEach((height, i) => expect(height - heights[i], id).toBeGreaterThan(-1e-4));
      expect(heights[8] - heights[0]).toBeGreaterThan(0.03);
      expect(tilts[9]).toBeGreaterThan(5);
      expect(tilts[10]).toBeGreaterThan(tilts[9]);
    }
  });
});

describe('the capsules', () => {
  it('lose nearly all of their speed high up, and come down slowly on their parachutes', async () => {
    for (const [id, opens, splash, main] of [
      ['apollo-11', 'drogues', 'columbia-afloat', 'parachutes'],
      ['artemis-2', 'orion-drogues', 'integrity-afloat', 'orion-mains'],
    ] as const) {
      const story = mission(id);
      const start = story.stages.find((stage) => stage.id === 'splashdown')!.start;
      const down = story.craft[0].phases.find(({ look }) => look === opens)!.from;
      const end = story.craft.find((craft) => craft.id === splash)!.phases[0].from;
      // The main parachutes are full after 10 s.
      const full =
        story.craft[0].phases.find(({ look }) => look === main)!.from + 11 / SECONDS_PER_DAY;
      let fastest = 0;
      for (let tdb = start; tdb < end; tdb += 10 / SECONDS_PER_DAY) {
        await goTo(story, tdb);
        const craft = simulation.flight.get(id)!;
        const { position, velocity } = relativeTo(simulation, craft, 'earth')!;
        const speed = length(groundSpeed('earth', tdb, position, velocity));
        const height = heightOf(id, 'earth');
        const what = `${id}, ${((tdb - down) * SECONDS_PER_DAY).toFixed(0)} s after the parachutes`;
        fastest = Math.max(fastest, speed);
        if (height < 50) expect(speed, what).toBeLessThan(6);
        if (height < 25) expect(speed, what).toBeLessThan(1);
        if (tdb > down) expect(speed, what).toBeLessThan(0.2);
        if (tdb > full) expect(speed, what).toBeLessThan(0.013);
        expect(height, what).toBeGreaterThan(0);
      }
      expect(fastest, id).toBeGreaterThan(10.5);
    }
  });

  it('stay in the middle of the view while it goes down to the sea with them', async () => {
    const { rig, missionCamera } = simulation;
    for (const id of ['apollo-11', 'artemis-2']) {
      const story = mission(id);
      const { start } = story.stages.at(-1)!;
      await goTo(story, start - 1e-6);
      missionCamera.advance(0.01);
      rig.settle();
      simulation.tick(0.01);
      for (let t = 0; t < 8; t += 0.5) {
        await goTo(story, start + t / SECONDS_PER_DAY);
        missionCamera.advance(0.1);
        simulation.tick(0.1);
        const { position } = simulation.flight.get(id)!;
        expect(distance(rig.focusPosition, position), `${id}, ${t} s`).toBeLessThan(0.02);
      }
    }
  });
});

describe('a craft that turns', () => {
  const FRAME = 1 / 60;
  const EAST = axesAlong([1, 0, 0], [0, 0, 1]);

  it('takes its time when it has to point somewhere else, and gets there', () => {
    const turning = new Turning();
    turning.follow(EAST, FRAME);
    const west = axesAlong([-1, 0, 0], [0, 0, 1]);
    let before = turning.axes!;
    let half = 0;
    for (let t = 0; t < 6; t += FRAME) {
      const now = turning.follow(west, FRAME);
      expect(turnOf(before, now) / FRAME).toBeLessThan(85);
      if (turnOf(now, west) > 90) half = t;
      before = now;
    }
    expect(half).toBeGreaterThan(1);
    expect(turnOf(before, west)).toBeLessThan(0.5);
  });

  it('keeps up with a path that bends, however fast time goes by', () => {
    const turning = new Turning();
    for (let angle = 0; angle < 20; angle += 0.1) {
      const wanted = axesAlong([Math.cos(angle), Math.sin(angle), 0], [0, 0, 1]);
      expect(turnOf(turning.follow(wanted, FRAME), wanted)).toBeLessThan(0.01);
    }
  });

  it('stays as it is when its model is measured from the other end', () => {
    const turning = new Turning();
    turning.follow(EAST, FRAME);
    turning.swapEnds();
    expect(column(turning.axes!, 0)[0]).toBeCloseTo(-1);
    expect(column(turning.axes!, 2)[2]).toBeCloseTo(1);
  });

  it.each(missions)('never spins on the screen in $id', { timeout: 60_000 }, async (story) => {
    const step = 1 / 20;
    // These stand on ground that turns, or are the ground.
    const still = /launch|tower|abydos|sais|steins|lutetia|afloat|base|landed|tranquility/;
    await goTo(story, story.launch);
    visitMission(simulation, story);
    const { mission: time, missionCamera, flight, rig, store } = simulation;
    time.seek(0);
    time.playing = true;
    const last = new Map<string, { look: string; axes: Mat3; inside: Mat3 }>();
    for (let n = 0; time.seconds < story.seconds - 0.1 && n < 10_000; n++) {
      if (!store.hasPlanets(time.tdb)) await store.loadPlanets(time.tdb);
      missionCamera.advance(step);
      simulation.tick(step);
      if (n % 40 === 0) await new Promise((resolve) => setTimeout(resolve));
      flight.updateCamera(rig.position, 0.004, step);
      for (const view of flight.list) {
        const { craft, look, axes } = view;
        const own = view.available && relativeTo(simulation, view, time.stage.center);
        if (!own || !axes || still.test(look)) {
          last.delete(craft.id);
          continue;
        }
        // Seen from its own path, which bends with it.
        const inside = multiply(transpose(axesAlong(own.velocity, own.position)), axes);
        const before = last.get(craft.id);
        last.set(craft.id, { look, axes, inside });
        if (before?.look !== look || view.pixels < 4) continue;
        const turns = [turnOf(before.axes, axes), turnOf(before.inside, inside)];
        const speed = Math.min(...turns) / step;
        expect(speed, `${story.id}, ${look} at ${time.seconds.toFixed(1)} s`).toBeLessThan(120);
      }
    }
    expect(time.seconds).toBeGreaterThan(story.seconds - 1);
  });
});

describe('what a craft leaves behind', () => {
  it('goes its own way, and does not turn with the craft', async () => {
    const ways: [MissionId, string, number][] = [
      // The third stage of the Saturn V, one second and twenty minutes after the lander is pulled off it.
      ['apollo-11', 'apollo-docked', 1],
      // The service module of Orion.
      ['artemis-2', 'orion-capsule', 1],
    ];
    for (const [id, look, first] of ways) {
      const story = mission(id);
      const from = story.craft[0].phases.find((phase) => phase.look === look)!.from;
      const layer = new MissionCraft(simulation);
      const frame = { delta: 0.02, elapsed: 0 } as Parameters<MissionCraft['update']>[0];
      const pointsTo = async (seconds: number, turn: number): Promise<[Vector3, Vector3]> => {
        await goTo(story, from + seconds / SECONDS_PER_DAY);
        const { flight } = simulation;
        const view = flight.get(id)!;
        flight.updateCamera(add([0, 0, 0], view.position, [0.05, 0, 0]), 1e-3, 0.02);
        // The craft turns away, by whatever its attitude says and some more.
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        view.turning.axes = multiply([c, -s, 0, s, c, 0, 0, 0, 1], view.axes!);
        layer.update(frame);
        const along = ({ matrix }: { matrix: Matrix4 }) =>
          new Vector3(1, 0, 0).transformDirection(matrix);
        const model = layer.object.children[0].children[0].children[0];
        const adrift = model.children.find((child) => child instanceof Group)!;
        const whole = new Matrix4().multiplyMatrices(model.matrix, adrift.matrix);
        return [along(model), along({ matrix: whole })];
      };
      const [craftBefore, partBefore] = await pointsTo(first, 0);
      const [craftAfter, partAfter] = await pointsTo(first + 20, 1);
      expect(craftBefore.angleTo(craftAfter), id).toBeGreaterThan(0.5);
      expect(partBefore.angleTo(craftBefore), id).toBeLessThan(0.01);
      expect(partBefore.angleTo(partAfter), id).toBeLessThan(0.01);
    }
  });
});
