import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  advanceTour,
  applyView,
  focusBody,
  playSizes,
  toggleTour,
  visitLife,
  visitSize,
} from '@/app/actions.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import {
  fromLine,
  LINE_REACH_KM,
  locateSize,
  pictureScale,
  roundWidth,
  timesSun,
  widthInSuns,
} from '@/app/sizes.ts';
import { AU_KM } from '@/core/constants.ts';
import { distance, length } from '@/core/math/vec3.ts';
import {
  lapSeconds,
  placeInLine,
  roomOf,
  SHADOW_TO_HORIZON,
  sizeEntry,
  sizes,
  swallows,
} from '@/core/sizes/index.ts';
import { stars } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM, starPosition } from '@/core/stars/position.ts';
import { useSettings } from '@/state/settings.ts';
import published from './fixtures/sizes.json';

const entry = (id: string) => sizeEntry(id)!;

describe('sizes of stars and black holes', () => {
  it('are listed from small to large, each inside its own range', () => {
    const radii = sizes.map(({ radius }) => radius);
    expect(radii).toEqual([...radii].sort((a, b) => a - b));
    for (const { id, kind, range, mass, sources } of sizes) {
      expect(sources.length, id).toBeGreaterThan(0);
      const value = kind === 'black-hole' ? mass! : widthInSuns(entry(id));
      if (!range) continue;
      expect(value, id).toBeGreaterThan(range[0]);
      expect(value, id).toBeLessThan(range[1]);
    }
  });

  it('agree with the published light and temperature of each star', () => {
    for (const [id, luminosity] of Object.entries(published.luminosity)) {
      const { temperature } = entry(id);
      const radius = Math.sqrt(10 ** luminosity) * (5772 / temperature!) ** 2;
      expect(Math.abs(widthInSuns(entry(id)) / radius - 1), id).toBeLessThan(0.03);
    }
  });

  it('give black holes the published size', () => {
    for (const [id, au] of Object.entries(published.horizonAu)) {
      expect(Math.abs(entry(id).radius / AU_KM / au - 1), id).toBeLessThan(0.01);
    }
    for (const [id, { width, error, parsecs }] of Object.entries(published.rings)) {
      const shadow = (2 * SHADOW_TO_HORIZON * entry(id).radius) / AU_KM / parsecs;
      expect(Math.abs(shadow * 1e6 - width), id).toBeLessThan(error);
    }
    // 92 times the time that light needs for one gravitational radius, which is 4.93 µs per Sun.
    expect(lapSeconds(1)).toBeCloseTo(92.34 * 4.9255e-6, 6);
  });

  it('know which orbits fit inside', () => {
    expect(swallows(entry('size-betelgeuse').radius)).toBe('mars');
    expect(swallows(entry('size-woh-g64').radius)).toBe('jupiter');
    expect(swallows(entry('size-ton-618').radius)).toBe('neptune');
    expect(swallows(entry('size-sun').radius)).toBeNull();
  });

  it('are written with three figures', () => {
    expect(timesSun(widthInSuns(entry('size-betelgeuse')))).toBe('764 × Sun');
    expect(timesSun(widthInSuns(entry('size-earth')))).toBe('1/109 of the Sun');
    expect(timesSun(172_800)).toBe('173,000 × Sun');
  });
});

describe('the line-up', () => {
  it('has no two that touch, and room for all of it far from every star', () => {
    sizes.slice(1).forEach((next, i) => {
      const gap = placeInLine.get(next.id)! - placeInLine.get(sizes[i].id)!;
      expect(gap, next.id).toBeGreaterThan(roomOf(next) + roomOf(sizes[i]));
    });
    const last = locateSize(sizes.at(-1)!);
    expect(fromLine(last) + roomOf(sizes.at(-1)!)).toBeLessThan(LINE_REACH_KM[0]);
    expect(length(last)).toBeGreaterThan(LIGHT_YEAR_KM);
    const closest = Math.min(...stars.map((star) => distance(starPosition(star, 0), last)));
    expect(closest).toBeGreaterThan(LIGHT_YEAR_KM);
  });
});

const FRAME = 1 / 30;
const run = (simulation: Simulation, seconds: number, frame = FRAME) => {
  for (let t = 0; t < seconds; t += frame) {
    simulation.tick(frame);
    simulation.sizeViews.update(simulation.rig.position, 0.002);
    advanceTour(simulation, frame);
  }
};

describe('the tour', () => {
  let simulation: Simulation;
  beforeEach(async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const file = url.slice(url.indexOf('data/') + 5);
      return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
    });
    simulation = await Simulation.create(0);
  });
  afterEach(() => vi.unstubAllGlobals());

  // Coarse frames: the tour takes two minutes.
  it('goes from the Sun to the largest black hole and stops there', () => {
    playSizes(simulation);
    const seen = new Set<string>();
    for (let i = 0; i < 100 && simulation.sizeTour.playing; i++) {
      run(simulation, 2, 0.1);
      seen.add(useSettings.getState().size!);
      if (simulation.rig.flying) continue;
      // Nothing next to it pushes the camera away.
      const { position, distance: wanted, focusId } = simulation.rig;
      const away = distance(position, locateSize(entry(focusId)));
      expect(away / wanted, focusId).toBeCloseTo(1, 3);
    }
    const first = sizes.findIndex(({ id }) => id === 'size-sun');
    expect([...seen]).toEqual(sizes.slice(first).map(({ id }) => id));
    expect(simulation.sizeTour.playing).toBe(false);
  });

  it('waits while time is paused, and ends when somebody takes the camera', () => {
    playSizes(simulation);
    run(simulation, 9);
    simulation.clock.playing = false;
    const { size } = useSettings.getState();
    run(simulation, 12);
    expect(useSettings.getState().size).toBe(size);
    expect(simulation.sizeTour.playing).toBe(true);
    simulation.rig.rotate(0.1, 0);
    run(simulation, 1);
    expect(simulation.sizeTour.playing).toBe(false);
  });

  it('hides the map of the stars there, and lets go when a planet is chosen', () => {
    visitSize(simulation, sizes.at(-1)!, undefined, true);
    run(simulation, 0.1);
    expect(galaxyParts(simulation)).toMatchObject({ home: false, neighbours: 0 });
    expect(simulation.sizeViews.active).toBe(true);
    focusBody(simulation, 'earth');
    run(simulation, 12);
    expect(useSettings.getState()).toMatchObject({ size: null, focusId: 'earth' });
    expect(simulation.sizeViews.active).toBe(false);
    expect(galaxyParts(simulation).home).toBe(true);
  });

  it('can be shared as a link', () => {
    const view = { site: null, motion: null, trueLength: false, galaxy: false };
    const pose = { distance: 5e9, yaw: 1, pitch: 0.5 };
    const link = parseView(formatView({ ...view, ...pose, tdb: 0, focus: 'size-betelgeuse' }));
    applyView(simulation, link);
    run(simulation, 0.1);
    expect(useSettings.getState().size).toBe('size-betelgeuse');
    expect(simulation.rig.distance).toBeCloseTo(5e9, -3);
    expect(simulation.sizeTour.playing).toBe(false);
  });

  it('pauses and goes on from the bar', () => {
    playSizes(simulation, 'size-rigel');
    toggleTour(simulation);
    expect(simulation.sizeTour.playing).toBe(false);
    toggleTour(simulation);
    expect(simulation.sizeTour.playing).toBe(true);
    expect(useSettings.getState().size).toBe('size-rigel');
    visitSize(simulation, entry('size-ton-618'));
    toggleTour(simulation);
    expect(useSettings.getState().size).toBe('size-sun');
  });

  it('gives way to the life of the Sun, and the other way round', () => {
    playSizes(simulation);
    run(simulation, 1);
    visitLife(simulation);
    run(simulation, 0.1);
    expect(useSettings.getState()).toMatchObject({ size: null, life: true });
    expect(simulation.sizeTour.playing).toBe(false);
    simulation.sizeViews.update(locateSize(entry('size-sun')), 0.002, true);
    expect(simulation.sizeViews.active).toBe(false);
    visitSize(simulation, entry('size-sun'));
    expect(useSettings.getState()).toMatchObject({ size: 'size-sun', life: false });
  });

  it('have a scale bar with a round length', () => {
    for (const [most, length] of [
      [1, 1],
      [4.99, 2],
      [764, 500],
      [0.0173, 0.01],
    ]) {
      expect(roundWidth(most)).toBeCloseTo(length, 9);
    }
  });

  it('are measured by the legend as they are drawn', () => {
    simulation.aspect = 1.6;
    const height = 1000;
    // One character of 12 pixels.
    const markAngle = (2 * Math.tan(Math.PI / 8) * 12) / height;
    for (const id of ['size-sun', 'size-betelgeuse', 'size-ton-618']) {
      visitSize(simulation, entry(id), undefined, true);
      simulation.tick(0);
      simulation.sizeViews.update(simulation.rig.position, markAngle);
      const scale = pictureScale(simulation, height);
      const view = simulation.sizeViews.list.find((item) => item.entry.id === id)!;
      expect(widthInSuns(entry(id)) / scale.pixel / (2 * 12 * view.pixels), id).toBeCloseTo(1, 6);
      if (id === 'size-sun') expect(scale.sunEnlarged).toBe(1);
      else expect(scale.sunEnlarged, id).toBeGreaterThan(10);
    }
  });
});
