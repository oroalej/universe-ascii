import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyView } from '@/app/actions.ts';
import { axesFor, FALL_POSES, type FallPicture } from '@/app/fall.ts';
import { FALL_VIEWS } from '@/app/placeViews.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { visitFall } from '@/app/visits/fall.ts';
import { DEG, TAU } from '@/core/constants.ts';
import { GRAVITATIONAL_SECONDS } from '@/core/galaxy/sagittariusA.ts';
import {
  arrivalAngle,
  CRITICAL_MISS,
  darkRadius,
  deflection,
  edgeOfDark,
  energyAt,
  falling,
  hovering,
  lightTable,
  rayFrom,
  shiftAt,
  shiftFromFaller,
  sourceAngle,
  type Watcher,
} from '@/core/gravity/bentLight.ts';
import { centreStars } from '@/core/gravity/centreSky.ts';
import {
  FALL_SECONDS,
  placeAfter,
  secondsLeft,
  seenAt,
  seenPlace,
  START_RADIUS,
  theirs,
  yours,
} from '@/core/gravity/fallStory.ts';
import {
  behindPace,
  fallInto,
  hoverPace,
  outwardLight,
  PERSON,
  radiusAt,
  secondsBefore,
  tideOn,
  timeLeft,
} from '@/core/gravity/freeFall.ts';
import { distance, length } from '@/core/math/vec3.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import {
  fallMarks,
  locateFallMarks,
  MOST_LIGHTS,
  farLights,
  besideYou,
} from '@/scene/fallMarks.ts';
import { useSettings } from '@/state/settings.ts';

const published = JSON.parse(readFileSync('tests/fixtures/black-hole-fall.json', 'utf8'));

/** Follows light backwards step by step, without the formulas of the app, and returns where it came from. */
function followed({ r, speed, scale }: Watcher, angle: number): number {
  const energy = scale * (1 + speed * Math.cos(angle));
  const swing = r * Math.sin(angle);
  let state = [0, r, 0, scale * (Math.cos(angle) + speed), Math.sin(angle)];
  // In the plane of the path, y is up. The pull on light is 3 h^2 / r^5.
  const change = ([, y, x, vy, vx]: number[]): number[] => {
    const pull = (-3 * swing * swing) / Math.hypot(x, y) ** 5;
    return [1, vy, vx, pull * y, pull * x];
  };
  const step = (from: number[], by: number[], share: number) =>
    from.map((v, i) => v + share * by[i]);
  while (Math.hypot(state[1], state[2]) < 1e7) {
    const size = (0.01 * Math.hypot(state[1], state[2])) / Math.hypot(state[3], state[4]);
    const a = change(state);
    const b = change(step(state, a, size / 2));
    const c = change(step(state, b, size / 2));
    const d = change(step(state, c, size));
    state = state.map((v, i) => v + (size / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
  }
  expect(Math.hypot(state[3], state[4])).toBeCloseTo(energy, 5);
  return Math.atan2(state[2], state[1]);
}

describe('light around a black hole', () => {
  it('leaves the dark disc as wide as published', () => {
    for (const [r, degrees] of published.darkRadius.degrees)
      expect(Math.abs(darkRadius(falling(r)) / DEG - degrees)).toBeLessThan(0.06);
    for (const [r, degrees] of published.darkWidth.degrees)
      expect(Math.abs((2 * darkRadius(falling(Math.max(r, 1e-6)))) / DEG - degrees)).toBeLessThan(
        0.3,
      );
    expect(CRITICAL_MISS).toBeCloseTo(published.criticalMiss.value, 6);
    // At the circle of light, half the sky is dark for somebody who hovers.
    expect(darkRadius(hovering(3)) / DEG).toBeCloseTo(90, 9);
  });

  it('bends as Einstein found, when it passes far away', () => {
    for (const miss of [1e3, 2e3])
      expect(deflection(miss)).toBeCloseTo(4 / miss + (15 * Math.PI) / (4 * miss * miss), 7);
  });

  it('comes from where a step by step calculation finds it', () => {
    const watchers = [
      falling(200),
      falling(20),
      falling(6),
      falling(2.5),
      falling(1.2),
      falling(0.3),
      hovering(10),
      falling(30, 0.4),
    ];
    for (const watcher of watchers) {
      for (const share of [0.05, 0.4, 0.8, 0.95]) {
        const angle = share * edgeOfDark(watcher);
        const source = sourceAngle(watcher, angle)!;
        const turned = followed(watcher, angle);
        expect(Math.cos(source - turned), `${watcher.r} ${share}`).toBeCloseTo(1, 9);
      }
      expect(sourceAngle(watcher, edgeOfDark(watcher) + 1e-6)).toBeNull();
    }
  });

  it('is the same in the table for the shaders', () => {
    for (const watcher of [falling(50), falling(5), falling(1.5), falling(0.05)]) {
      const table = lightTable(watcher);
      for (const source of [0.3, 1.5, 3, 4.5, 7]) {
        const angle = arrivalAngle(table, source);
        expect(Math.abs(sourceAngle(watcher, angle)! - source), `${watcher.r}`).toBeLessThan(0.03);
      }
      expect([...table.sources, ...table.images].every(Number.isFinite)).toBe(true);
    }
  });

  it('gets from the one who falls to a far camera, both ways around', () => {
    const watcher = hovering(60);
    for (const from of [2.05, 2.6, 4, 12, 40]) {
      for (const apart of [0.2, 1.4, 2.8, TAU - 1.4]) {
        const ray = rayFrom(from, apart, watcher);
        // Followed back from the camera, the light crosses that distance at that angle around the hole.
        const cos = Math.cos(ray.angle);
        const miss = (watcher.r * Math.sin(ray.angle)) / energyAt(watcher, cos);
        expect(miss).toBeCloseTo(ray.miss, 6);
        const shift = shiftFromFaller(from, ray, watcher);
        expect(shift).toBeGreaterThan(0);
        expect(shift).toBeLessThan(1.7);
      }
    }
    // Straight up, it is one minus the speed of the fall.
    const far = hovering(1e9);
    expect(shiftFromFaller(8, rayFrom(8, 1e-9, far), far)).toBeCloseTo(outwardLight(8), 6);
  });
});

describe('the fall', () => {
  it('takes as long as published', () => {
    expect(Math.abs(fallInto(1, 4.297e6).inside - published.insidePerSun.seconds)).toBeLessThan(
      1e-8,
    );
    expect(timeLeft(2)).toBeCloseTo(4 / 3, 12);
    expect(timeLeft(2)).toBeLessThan(published.insideSagittariusA.most);
    expect(radiusAt(timeLeft(7))).toBeCloseTo(7, 12);
    expect(FALL_SECONDS / 3600).toBeCloseTo(7.84, 2);
  });

  it('hurts when it was calculated to', () => {
    expect(Math.abs(secondsBefore(PERSON.hurts) - published.hurts.seconds)).toBeLessThan(2e-4);
  });

  it('stretches a ring of loose things and squeezes it, as the tide does', () => {
    // x'' = 4 x / (9 t^2) along the fall, and -2 x / (9 t^2) across, from rest.
    let [long, wide, longSpeed, wideSpeed] = [1, 1, 0, 0];
    const steps = 200_000;
    const step = 0.9 / steps;
    for (let i = 0; i < steps; i++) {
      const left = 1 - (i + 0.5) * step;
      longSpeed += ((4 * long) / (9 * left * left)) * step;
      wideSpeed -= ((2 * wide) / (9 * left * left)) * step;
      long += longSpeed * step;
      wide += wideSpeed * step;
    }
    expect(tideOn(0.1).long).toBeCloseTo(long, 3);
    expect(tideOn(0.1).wide).toBeCloseTo(wide, 3);
  });

  it('changes clocks as the theory says', () => {
    expect(hoverPace(8)).toBeCloseTo(Math.sqrt(0.75), 12);
    expect(behindPace(2)).toBe(0.5);
    expect(shiftAt(falling(2), 1)).toBeCloseTo(0.5, 12);
    expect(outwardLight(2)).toBe(0);
    // Close to the horizon, a far observer sees everything get slower by e in four G M / c^3.
    const early = seenAt(2.001);
    const later = early + published.fading.time * GRAVITATIONAL_SECONDS;
    expect(outwardLight(seenPlace(early)) / outwardLight(seenPlace(later))).toBeCloseTo(Math.E, 2);
    expect(seenPlace(seenAt(17))).toBeCloseTo(17, 6);
  });
});

describe('the story of the fall', () => {
  it.each([yours, theirs])('runs forward, without jumps in its pace: $id', (story) => {
    const step = 0.05;
    const place = (second: number) => {
      const moment = story.momentAt(second);
      return Math.log(story === yours ? placeAfter(-moment) : seenPlace(moment));
    };
    let [before, pace] = [place(0), 0];
    for (let second = step; second <= story.seconds; second += step) {
      const now = place(second);
      const speed = (now - before) / step;
      expect(now).toBeLessThanOrEqual(before);
      if (second > 2 * step) expect(Math.abs(speed - pace), `${second}`).toBeLessThan(0.12);
      [before, pace] = [now, speed];
    }
  });

  it('comes back to the same second from its moments', () => {
    for (const story of [yours, theirs]) {
      for (const second of [1, 20, 45])
        expect(story.secondsAt(story.momentAt(second))).toBeCloseTo(second, 5);
      story.stages.forEach((stage, i) => {
        expect(story.stageOf(story.stageStarts[i] + 0.01)).toBe(stage);
        expect(story.momentAt(story.stageStarts[i])).toBeCloseTo(stage.start, 4);
      });
    }
    expect(yours.momentAt(0)).toBeCloseTo(-secondsLeft(START_RADIUS), 6);
  });

  it('turns your eyes gently', () => {
    for (const view of ['eyes', 'tides'] as const) {
      const looking = (second: number) => {
        const axes = axesFor(view, second);
        return [axes[0], axes[3], axes[6]] as [number, number, number];
      };
      for (let second = 0; second < yours.seconds; second += 0.1)
        expect(distance(looking(second), looking(second + 0.1)) / 0.1).toBeLessThan(0.9);
    }
  });
});

describe('the sky at the middle of the Milky Way', () => {
  it('has the same example stars every time, in all directions', () => {
    const { positions, lights } = centreStars();
    expect(positions).toEqual(centreStars().positions);
    const mean = [0, 1, 2].map((k) =>
      positions.filter((_, i) => i % 3 === k).reduce((a, b) => a + b, 0),
    );
    expect(length(mean as [number, number, number]) / lights.length).toBeLessThan(0.03);
    expect(Math.min(...lights)).toBeGreaterThan(0);
  });
});

describe('visiting the fall', () => {
  const NOW = calendarToTdb(2026, 12, 22);
  let simulation: Simulation;
  beforeEach(async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const file = url.slice(url.indexOf('data/') + 5);
      return new Response(new Uint8Array(readFileSync(`public/data/${file}`)));
    });
    simulation = await Simulation.create(NOW);
    simulation.clock.playing = false;
  });
  afterEach(() => vi.unstubAllGlobals());

  /** Runs what the scene runs in every frame. */
  function run(seconds: number): FallPicture | null {
    for (let i = 0; i < seconds * 20; i++) {
      simulation.tick(0.05);
      simulation.fallTime.active = useSettings.getState().fall !== null;
      simulation.fallPicture = simulation.fallStage.update(simulation, 0.05);
    }
    return simulation.fallPicture;
  }

  it('starts at the top once the camera is there, and goes on when the view changes', () => {
    visitFall(simulation);
    run(1);
    expect(simulation.fallTime.seconds).toBe(0);
    run(20);
    expect(simulation.fallTime.seconds).toBeGreaterThan(0);
    simulation.fallTime.playing = false;
    simulation.fallTime.seek(20);
    const { radius } = simulation.fallTime;
    for (const { id, go } of FALL_VIEWS) {
      go(simulation);
      const picture = run(2)!;
      expect(picture.view).toBe(id);
      expect(picture.curtain).toBe(1);
      expect(picture.strength).toBe(1);
      expect(simulation.fallTime.radius).toBeCloseTo(radius, 3);
    }
  });

  it('names what is in view, and nothing else', () => {
    const known = new Set(fallMarks.map(({ id }) => id));
    for (const { id, go } of FALL_VIEWS) {
      go(simulation);
      run(25);
      const { story } = simulation.fallTime;
      simulation.fallTime.playing = false;
      for (let second = 0; second < story.seconds; second += 1.7) {
        simulation.fallTime.seek(second);
        run(0.05);
        const marks = locateFallMarks(simulation);
        const names = marks.map((mark) => mark.id);
        expect(new Set(names).size, `${id} ${second}`).toBe(names.length);
        for (const mark of marks) {
          expect(known, mark.id).toContain(mark.id);
          expect(mark.at.every(Number.isFinite), `${mark.id} ${second}`).toBe(true);
          expect(mark.text).not.toMatch(/NaN|undefined|Infinity/);
        }
        const picture = simulation.fallPicture!;
        if (id === 'far') {
          let count = 0;
          const used = farLights(simulation, picture, (_, at, color, size) => {
            count++;
            expect([...at, ...color, size].every(Number.isFinite)).toBe(true);
          });
          expect(used).toBe(count);
          expect(used).toBeLessThanOrEqual(MOST_LIGHTS);
        }
        if (id === 'tides') {
          const { arrows, ring, body } = besideYou(simulation, picture);
          expect([arrows, ring.long, ring.wide, body.long].every((value) => value > 0)).toBe(true);
        }
      }
    }
  });

  it('is kept by links', () => {
    for (const { id: view } of FALL_VIEWS) {
      const link = formatView({
        ...{ tdb: NOW, focus: 'sun', site: null, ...FALL_POSES.far },
        ...{ motion: null, trueLength: false, galaxy: false },
        fall: { view: view as 'eyes', seconds: 33.25 },
      });
      applyView(simulation, parseView(link));
      const picture = run(0.1)!;
      expect(picture.view).toBe(view);
      expect(simulation.fallTime.seconds).toBeCloseTo(33.25, 2);
      expect(simulation.fallTime.playing).toBe(false);
    }
  });

  it('stops at the end, and starts over from there', () => {
    const { fallTime } = simulation;
    applyView(simulation, parseView('#view=fall-eyes&seconds=101'));
    fallTime.playing = true;
    expect(run(3)!.curtain).toBe(0);
    expect(fallTime.playing).toBe(false);
    expect(fallTime.seconds).toBe(yours.seconds);
    fallTime.togglePlaying();
    expect(fallTime.seconds).toBe(0);
  });
});
