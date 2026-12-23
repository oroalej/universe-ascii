import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatView, parseView } from '@/app/shareLink.ts';
import {
  advanceKilonova,
  EARTH_WAY,
  hostView,
  jetsAt,
  KILONOVA_AXES,
  KILONOVA_PLACE,
  kilonovaShot,
  kilonovaView,
} from '@/app/kilonova.ts';
import { Simulation } from '@/app/Simulation.ts';
import { focusBody, visitMerger } from '@/app/actions.ts';
import { visitKilonova, visitKilonovaStage } from '@/app/visits/kilonova.ts';
import { applyView } from '@/app/visits/sharedView.ts';
import { DEG, SPEED_OF_LIGHT_KMS, TAU } from '@/core/constants.ts';
import { spiralOf } from '@/core/gravity/inspiral.ts';
import { chirpOf } from '@/core/kilonova/chirp.ts';
import { CLOUD, DISTANCE_KM, EVENT, JET, SKY } from '@/core/kilonova/event.ts';
import {
  FILM,
  FRAME_BYTES,
  GRID,
  hottestAt,
  meanOf,
  readFilm,
  turnsAt,
} from '@/core/kilonova/film.ts';
import {
  afterglowAt,
  EDGE_SPEED,
  jetAside,
  lightAt,
  surfaceSpeed,
  warmthAt,
} from '@/core/kilonova/light.ts';
import {
  DAY,
  FILM_START,
  flashAt,
  kilonovaSteps,
  kilonovaStory,
  pairAt,
  shownAngle,
  slowedBy,
  startOf,
  stepAt,
  wavesPerSecond,
} from '@/core/kilonova/story.ts';
import { apply, transpose } from '@/core/math/mat3.ts';
import { dot, length } from '@/core/math/vec3.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { locateKilonovaMarks } from '@/scene/kilonovaMarks.ts';
import { useSettings } from '@/state/settings.ts';
import measured from './fixtures/kilonova.json';

const FRAME = 1 / 60;
const start = async () => Simulation.create(calendarToTdb(2026, 12, 23));
const arrive = (simulation: Simulation) => {
  simulation.tick(FRAME);
  while (simulation.rig.flying) simulation.tick(FRAME);
};

describe('two neutron stars that circle', () => {
  it('take as long to come together as LIGO followed them', () => {
    const { seconds, fromHertz } = measured.wave;
    const spiral = spiralOf(EVENT.masses, fromHertz);
    const lasts = spiral.whenApart(pairAt(FILM_START).distance);
    expect(Math.abs(lasts / seconds - 1)).toBeLessThan(0.06);
    // The formula of Peters 1964, without the corrections for high speeds, gives almost the same number of laps.
    const chirp = (1.46 * 1.27) ** 0.6 / 2.73 ** 0.2;
    const laps = (1 / 64 / Math.PI ** (8 / 3)) * (4.925491e-6 * chirp * fromHertz) ** (-5 / 3);
    expect(spiral.lapAt(lasts).angle / TAU / laps).toBeCloseTo(1, 1);
  });

  it('go over into the computed crash without a jump', () => {
    const [before, after] = [FILM_START - 1e-7, FILM_START + 1e-7].map(pairAt);
    expect(after.distance / before.distance).toBeCloseTo(1, 2);
    expect(Math.abs(after.angle - before.angle)).toBeLessThan(0.02);
    expect(after.pace / before.pace).toBeGreaterThan(0.85);
    expect(after.pace / before.pace).toBeLessThan(1.15);
  });

  it('sound higher and higher, up to about what full simulations give', () => {
    let last = 0;
    for (const time of [-60, -10, -1, -0.1, -0.01, FILM_START]) {
      expect(wavesPerSecond(time)).toBeGreaterThan(last);
      last = wavesPerSecond(time);
    }
    const { hertz, least } = measured.peak;
    expect(wavesPerSecond(0) / hertz).toBeGreaterThan(least);
    expect(wavesPerSecond(0) / hertz).toBeLessThan(1.1);
    const sound = chirpOf(8000);
    expect(Math.max(...sound)).toBeGreaterThan(0.5);
    expect(sound.every((v) => Math.abs(v) <= 1.0001)).toBe(true);
  });

  it('are never shown faster than the eye can follow', () => {
    const step = 0.05;
    let before = shownAngle(0);
    for (let at = step; at < startOf('crash') + 3; at += step) {
      const laps = (shownAngle(at) - before) / step / TAU;
      expect(laps).toBeGreaterThan(0);
      expect(laps).toBeLessThan(1.1);
      before = shownAngle(at);
    }
    expect(slowedBy(1)).toBeGreaterThan(100);
    expect(slowedBy(startOf('crash') + 1)).toBe(1);
  });
});

describe('the computed crash', () => {
  it('is whole, and heats up when the stars touch', async () => {
    const file = readFileSync('public/data/kilonova/crash.bin');
    const film = await readFilm(new Uint8Array(file).buffer);
    expect(film.length).toBe(FILM.count * FRAME_BYTES);
    const mean = meanOf(film);
    // Densest in the middle, and next to nothing at the edge.
    expect(mean[0]).toBeGreaterThan(200);
    expect(mean[(GRID.away * GRID.high - 1) * 2]).toBeLessThan(10);
    expect(hottestAt(1)).toBeGreaterThan(2e10);
    expect(hottestAt(1)).toBeLessThan(1e12);
    expect(FILM.escapes).toBeLessThan(0.05);
    expect(FILM.escapeSpeed / SPEED_OF_LIGHT_KMS).toBeLessThan(EDGE_SPEED);
  });

  it('turns every ring onwards', () => {
    const turns = new Float32Array(GRID.away * 4);
    for (let ms = 1; ms < FILM.end; ms += 0.5) {
      turnsAt(ms, turns);
      for (let ring = 0; ring < 20; ring++) expect(turns[ring * 4 + 2]).toBeGreaterThan(0);
    }
  });
});

describe('the light of the cloud', () => {
  it('is as bright, warm and large as measured', () => {
    const { power, day, warmth } = measured.light;
    expect((lightAt(day) * 3.828e33) / power).toBeCloseTo(1, 1);
    for (const [at, kelvin] of warmth)
      expect(Math.abs(warmthAt(at) / kelvin - 1)).toBeLessThan(0.1);
    // Warmth, light and the speed of the glowing layer were measured apart from each other. They fit together.
    for (const at of [0.5, 1, 2, 4, 6]) {
      const radius = surfaceSpeed(at) * SPEED_OF_LIGHT_KMS * at * DAY;
      const shines = (radius / 695_700) ** 2 * (warmthAt(at) / 5772) ** 4;
      expect(shines / lightAt(at)).toBeGreaterThan(1 / 2.3);
      expect(shines / lightAt(at)).toBeLessThan(2.3);
    }
    expect(CLOUD.blue.mass + CLOUD.purple.mass + CLOUD.red.mass).toBeLessThan(0.1);
  });

  it('comes after the gamma rays', () => {
    const { delay } = EVENT.flash;
    expect(flashAt(delay - 0.2)).toBe(0);
    expect(flashAt(delay + 0.1)).toBeGreaterThan(0.8);
    expect(flashAt(delay + 4)).toBeLessThan(0.05);
  });
});

describe('the jet', () => {
  it('points past us by the measured angle', () => {
    const towards = SKY.away.map((v) => -v) as [number, number, number];
    const earth = apply([0, 0, 0], transpose(KILONOVA_AXES), towards);
    expect(Math.acos(earth[2]) / DEG).toBeCloseTo(JET.tilt, 6);
    expect(dot(earth, EARTH_WAY)).toBeCloseTo(1, 9);
  });

  it('is seen to move as radio telescopes measured it', () => {
    const { offsets, speed } = measured.jet;
    const milliarcsecond = (DISTANCE_KM * DEG) / 3.6e6;
    for (const { day, value, error } of offsets) {
      const seen = (jetAside(day) * DAY * SPEED_OF_LIGHT_KMS) / milliarcsecond;
      expect(Math.abs(seen - value) / error).toBeLessThan(2);
    }
    // Faster than light, as it seems.
    expect(Math.abs((jetAside(230) - jetAside(75)) / 155 - speed)).toBeLessThan(1);
    // The one that comes towards us seems far longer than the other.
    const [near, far] = jetsAt(230 * DAY);
    expect(near).toBeGreaterThan(5 * far);
  });

  it('glows brightest after five months', () => {
    const { day, microjansky } = measured.afterglow;
    expect(afterglowAt(day)).toBeCloseTo(microjansky, 0);
    expect(afterglowAt(day * 1.1)).toBeLessThan(microjansky);
    expect(afterglowAt(day * 0.9)).toBeLessThan(microjansky);
  });
});

describe('the story of the crash', () => {
  beforeEach(() => {
    useSettings.setState(useSettings.getInitialState());
    vi.stubGlobal(
      'fetch',
      async (url: string) =>
        new Response(new Uint8Array(await readFile(`public/${url.slice(url.indexOf('data/'))}`))),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('has steps in order, each with its own line', () => {
    const times = kilonovaSteps.map(({ time }) => time);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(new Set(kilonovaSteps.map(({ title }) => title)).size).toBe(times.length);
    for (const step of kilonovaSteps) expect(stepAt(step.time)).toBe(step);
    expect(times[times.length - 1]).toBeLessThan(kilonovaStory.momentAt(kilonovaStory.seconds));
  });

  it('never lets the camera jump', () => {
    const step = 0.05;
    let before = 0;
    for (let at = step; at < kilonovaStory.seconds; at += step) {
      const speed = Math.log10(kilonovaShot(at).distance / kilonovaShot(at - step).distance) / step;
      expect(Math.abs(speed), `${at}`).toBeLessThan(3.2);
      expect(Math.abs(speed - before), `${at}`).toBeLessThan(0.6);
      before = speed;
    }
  });

  it('plays to its end, with something to read in every part', async () => {
    const simulation = await start();
    visitKilonova(simulation);
    arrive(simulation);
    expect(simulation.rig.focusId).toBe(KILONOVA_PLACE);
    const { kilonova } = simulation;
    const shown = new Set<string>();
    // Twenty pictures per second are enough to see gaps.
    const step = 1 / 20;
    let seconds = 0;
    let quiet = 0;
    while (kilonova.playing && kilonova.seconds < kilonovaStory.seconds - step && seconds < 200) {
      advanceKilonova(simulation, step);
      simulation.tick(step);
      seconds += step;
      const marks = locateKilonovaMarks(simulation, true);
      quiet = marks.length ? 0 : quiet + step;
      expect(quiet, `${kilonova.seconds}`).toBeLessThan(2.5);
      for (const { id, at } of marks) {
        shown.add(id);
        expect(at.every(Number.isFinite), id).toBe(true);
      }
      expect(kilonovaView(simulation)?.strength).toBe(1);
    }
    expect(seconds).toBeCloseTo(kilonovaStory.seconds, 0);
    for (const id of ['heavier', 'touch', 'arm', 'disc', 'hole', 'jet', 'flash', 'red', 'near-end'])
      expect(shown, id).toContain(`kilonova-${id}`);
  });

  it('can be seen as a point of light in its galaxy', async () => {
    const simulation = await start();
    visitKilonova(simulation, 'telescopes');
    arrive(simulation);
    expect(kilonovaView(simulation)).toBeNull();
    expect(hostView(simulation)?.strength).toBe(1);
    // From where the camera is, the galaxy looks as it does from the Earth.
    const { offset } = hostView(simulation)!;
    expect(-dot(offset, SKY.away) / length(offset)).toBeGreaterThan(0.99);
    const names = locateKilonovaMarks(simulation, true).map(({ id }) => id);
    expect(names).toContain('kilonova-light');
    expect(names).toContain('kilonova-host');
    // The jet cannot be seen from there, so that stage goes back to the close view.
    visitKilonovaStage(simulation, 3);
    expect(useSettings.getState()).toMatchObject({ kilonova: true, look: 'crash' });
  });

  it('is kept by a link, and makes way for others', async () => {
    const simulation = await start();
    applyView(simulation, parseView('#view=neutron-stars&seconds=100000'));
    simulation.tick(FRAME);
    const { rig, clock, kilonova } = simulation;
    expect(rig.focusId).toBe(KILONOVA_PLACE);
    expect(kilonova.moment / 100_000).toBeCloseTo(1, 4);
    expect(kilonova.playing).toBe(false);
    const link = formatView({
      ...{ tdb: clock.tdb, focus: 'sun', site: null, motion: null },
      ...{ trueLength: false, galaxy: false, kilonovaSeconds: kilonova.moment },
      ...{ distance: rig.distance, yaw: rig.yaw, pitch: rig.pitch },
    });
    const view = parseView(link);
    expect(view.kilonova).toBe(true);
    expect(view.seconds! / 100_000).toBeCloseTo(1, 4);
    visitMerger(simulation, 'holes');
    expect(useSettings.getState()).toMatchObject({ kilonova: false, merger: true });
    visitKilonova(simulation);
    expect(useSettings.getState()).toMatchObject({ kilonova: true, merger: false });
    focusBody(simulation, 'mars');
    arrive(simulation);
    expect(useSettings.getState().kilonova).toBe(false);
    expect(kilonovaView(simulation)).toBeNull();
  });
});
