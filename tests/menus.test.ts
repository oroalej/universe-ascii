import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyView, focusBody, showStarMap, visitCosmos } from '@/app/actions.ts';
import { layersInView } from '@/app/layers.ts';
import {
  FALL_VIEWS,
  GALAXY_VIEWS,
  MERGER_VIEWS,
  MILKY_WAY_VIEWS,
  type PlaceView,
  SOLAR_SYSTEM_VIEWS,
  STEPS,
  STORIES,
  UNIVERSE_VIEWS,
  viewsOf,
} from '@/app/placeViews.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { Simulation } from '@/app/Simulation.ts';
import { currentView, isWholeSystem, stepOf } from '@/app/whereabouts.ts';
import { bodies, bodyById, childrenOf } from '@/core/bodies/index.ts';
import { bodyNotes } from '@/core/bodies/stories/index.ts';
import { clusterStories } from '@/core/cosmos/clusterStories.ts';
import { fixedPlaces } from '@/core/cosmos/places.ts';
import { stories } from '@/core/stars/stories.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';
import { pastEvents, upcomingEvents } from '@/ui/events.ts';
import { type PlaceRow, placesIn } from '@/ui/placeLists.ts';
import { search } from '@/ui/search.ts';

const NOW = calendarToTdb(2026, 12, 22);

let simulation: Simulation;
beforeEach(async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const file = url.slice(url.indexOf('data/') + 5);
    return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
  });
  simulation = await Simulation.create(NOW);
  settle();
});
afterEach(() => vi.unstubAllGlobals());

/** Until the camera has arrived. Time stands still, so no other data is needed. */
function settle(): void {
  simulation.clock.playing = false;
  for (let i = 0; i < 40; i++) simulation.tick(0.25);
}

describe('the steps from near to far', () => {
  it('each open a view that belongs to them', () => {
    for (const { id, go } of STEPS) {
      go(simulation);
      // At once, not only when the camera arrives.
      expect(stepOf(simulation), id).toBe(id);
      settle();
      expect(stepOf(simulation), id).toBe(id);
    }
    for (const { id, go } of STORIES) {
      go(simulation);
      settle();
      expect(stepOf(simulation), id).toBe('stories');
    }
  });

  it('follow the camera as it zooms out from the Sun', () => {
    focusBody(simulation, 'sun');
    settle();
    expect(isWholeSystem(simulation)).toBe(false);
    const passed: string[] = [];
    for (let i = 0; i < 400; i++) {
      simulation.rig.zoom(1.3);
      simulation.tick(0.25);
      const step = stepOf(simulation);
      if (passed.at(-1) !== step) passed.push(step);
    }
    expect(passed).toEqual(STEPS.map(({ id }) => id));
  });
});

describe('the views on a card', () => {
  const check = (views: readonly PlaceView[], place: string) => {
    for (const { id, go } of views) {
      go(simulation);
      settle();
      expect(currentView(simulation), `${place}: ${id}`).toBe(id);
    }
  };

  it('are marked as chosen', () => {
    check(SOLAR_SYSTEM_VIEWS, 'solar system');
    expect(isWholeSystem(simulation)).toBe(true);
    check(MILKY_WAY_VIEWS, 'Milky Way');
    check(GALAXY_VIEWS, 'galaxies');
    check(UNIVERSE_VIEWS, 'universe');
    check(MERGER_VIEWS, 'black holes');
    check(FALL_VIEWS, 'fall');
  });

  it('stay on the body they belong to', () => {
    for (const id of ['sun', 'earth', 'mars', 'jupiter', 'saturn', 'io', 'triton', 'halley']) {
      const views = viewsOf(bodyById(id)!);
      expect(views.length, id).toBeGreaterThan(1);
      check(views, id);
      expect(useSettings.getState().focusId).toBe(id);
      expect(isWholeSystem(simulation)).toBe(false);
    }
  });

  it('have an id of their own', () => {
    for (const body of bodies) {
      const ids = viewsOf(body).map(({ id }) => id);
      expect(new Set(ids).size, body.id).toBe(ids.length);
    }
  });

  it('are kept by links', () => {
    for (const { id, go } of [...viewsOf(bodyById('earth')!), ...SOLAR_SYSTEM_VIEWS]) {
      go(simulation);
      settle();
      const { focusId, look, motion } = useSettings.getState();
      const { distance, yaw, pitch } = simulation.rig;
      const link = formatView({
        ...{ tdb: NOW, focus: focusId, site: null, distance, yaw, pitch },
        ...{ motion, look, trueLength: false, galaxy: false },
      });
      focusBody(simulation, 'venus');
      applyView(simulation, parseView(link));
      settle();
      expect(currentView(simulation), id).toBe(id);
    }
  });
});

describe('the lists of places', () => {
  const allRows = (rows: readonly PlaceRow[]): PlaceRow[] =>
    rows.flatMap((row) => [row, ...allRows(row.children)]);
  const listed = () =>
    (['solar', 'stars', 'milky-way', 'galaxies', 'universe'] as const).map((step) => ({
      step,
      rows: placesIn(step, simulation).flatMap((group) => allRows(group.rows)),
    }));

  it('hold every place once, in the step that a visit leads to', async () => {
    await simulation.cosmos.load();
    const rows = listed();
    const ids = rows.flatMap((part) => part.rows.map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const { id } of bodies) expect(ids).toContain(id);
    for (const { kind, id } of fixedPlaces) {
      if (kind === 'nebula' || kind === 'landmark') expect(ids).toContain(id);
    }
    for (const part of rows) {
      expect(part.rows.length).toBeGreaterThan(5);
      for (const row of part.rows) {
        row.go(simulation);
        expect(stepOf(simulation), row.name).toBe(part.step);
      }
    }
  });

  it('put moons below their planet', () => {
    const planets = placesIn('solar', simulation)[0].rows;
    const jupiter = planets.find(({ id }) => id === 'jupiter')!;
    expect(jupiter.children.map(({ id }) => id)).toEqual(childrenOf('jupiter').map(({ id }) => id));
    expect(jupiter.detail).toBe('4 moons');
  });
});

describe('the switches', () => {
  it('are only those that change something', () => {
    focusBody(simulation, 'mars');
    expect(layersInView(simulation)).not.toContain('clouds');
    focusBody(simulation, 'moon');
    expect(layersInView(simulation)).toContain('clouds');
    STEPS[0].go(simulation);
    expect(layersInView(simulation)).not.toContain('orbits');
    showStarMap(simulation);
    expect(layersInView(simulation)).toEqual(['labels', 'strongColors']);
    visitCosmos(simulation, fixedPlaces[0]);
    expect(layersInView(simulation)).toEqual(['labels', 'strongColors']);
  });
});

describe('events', () => {
  it('come soonest first, and each eclipse once', () => {
    const events = upcomingEvents(NOW);
    const dates = events.map(({ tdb }) => tdb);
    expect(dates).toEqual([...dates].sort((a, b) => a - b));
    expect(new Set(events.map(({ id }) => id)).size).toBe(events.length);
    const days = events.filter(({ kind }) => kind === 'eclipse').map(({ tdb }) => Math.round(tdb));
    expect(new Set(days).size).toBe(days.length);
    expect(days.length).toBeGreaterThanOrEqual(8);
    expect(events.filter(({ kind }) => kind === 'shower')).toHaveLength(13);
    expect(pastEvents(NOW).every(({ tdb }) => tdb < NOW)).toBe(true);
  });
});

describe('the search', () => {
  const first = (query: string) => {
    const [hit] = search(simulation, query, NOW);
    return hit && `${hit.title}, ${hit.what}`;
  };

  it('puts the best fit first', async () => {
    await simulation.cosmos.load();
    for (const [query, wanted] of [
      ['io', 'Io, Moon of Jupiter'],
      ['Jupiter', 'Jupiter, Planet'],
      ['halley', '1P/Halley, Comet'],
      ['jupiter field', 'Magnetic field, Jupiter'],
      ['m31', 'Andromeda Galaxy, Galaxy'],
      ['barnards star', 'Barnard’s Star, Star in Ophiuchus'],
      ['gliese 581', 'GJ 581, Star in Libra'],
      ['apollo 11', 'Apollo 11, Landing on the Moon'],
      ['loki', 'Io, Moon of Jupiter'],
      ['biggest', 'Biggest stars and black holes, Story'],
      ['life', 'Life of a star, Story'],
      ['milky way', 'Milky Way, All of it'],
      ['speed of light', 'How far our light gets, Story'],
      ['aliens', 'How far our light gets, Story'],
      ['radio bubble', 'First radio, Our radio'],
    ]) {
      expect(first(query)?.replaceAll("'", '’'), query).toBe(wanted);
    }
    expect(first('perseids')).toMatch(/^Perseids meteor shower, Event in/);
    expect(first('red spot')).toBe('Great Red Spot, Storm on Jupiter');
    expect(search(simulation, 'no such place', NOW)).toEqual([]);
    expect(search(simulation, '  ', NOW)).toEqual([]);
  });
});

describe('the places in the lists', () => {
  /** The story that the card of a place tells about it alone, and not about all of its kind. */
  function storyOf(id: string): string | undefined {
    const place = simulation.cosmos.place(id);
    if (place?.kind === 'nebula') return place.nebula.story;
    if (place?.kind === 'landmark') return place.landmark.story;
    if (place?.kind === 'galaxy') return place.galaxy.known?.story;
    return stories[id]?.text ?? clusterStories[id]?.text ?? bodyNotes[id]?.stories[0][1];
  }

  it('each have a story of their own', async () => {
    await simulation.cosmos.load();
    const rows = (['solar', 'stars', 'milky-way', 'galaxies', 'universe'] as const)
      .flatMap((step) => placesIn(step, simulation))
      // Little is known about most of the stars that are only listed for their planets.
      .filter(({ title }) => title !== 'With planets')
      .flatMap((group) => group.rows);
    expect(rows.length).toBeGreaterThan(200);
    const told = rows.map(({ id }) => storyOf(id));
    expect(rows.filter((_, i) => !told[i]).map(({ id }) => id)).toEqual([]);
    expect(new Set(told).size).toBe(told.length);
    for (const story of told) {
      expect(story).toMatch(/[.?”]$/);
      expect(story).not.toMatch(/\u2014/);
    }
  });
});
