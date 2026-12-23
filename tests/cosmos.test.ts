import { readFile } from 'node:fs/promises';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyView,
  focusBody,
  followZoom,
  visitCosmicView,
  visitCosmos,
  visitGalaxy,
  visitMerger,
} from '@/app/actions.ts';
import { cosmosParts, magnification, scaleOf } from '@/app/cosmosParts.ts';
import { GALACTIC_TO_ECLIPTIC, galaxyParts } from '@/app/galaxy.ts';
import { formatView, parseView } from '@/app/shareLink.ts';
import { GALAXY_CENTER } from '@/app/galaxy.ts';
import { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DEG } from '@/core/constants.ts';
import {
  ageAt,
  distanceTo,
  HORIZON_MPC,
  LAST_SCATTERING,
  lightTravelTime,
  MPC_KM,
  OLDEST_LIGHT_MPC,
  redshiftAt,
} from '@/core/cosmos/cosmology.ts';
import { clusterStars, distantGalaxies, galaxyStars } from '@/core/cosmos/exampleStars.ts';
import {
  bulgeOf,
  decodeGalaxies,
  type Galaxy,
  idOf,
  isDisc,
  lookOf,
  poseOf,
} from '@/core/cosmos/galaxies.ts';
import { LISTED } from '@/core/cosmos/galaxyLooks.ts';
import { clearUnder, drawOtherGalaxy, layPicture, MAP_REACH } from '@/core/cosmos/galaxyMaps.ts';
import { farObjects, MLY_PER_MPC, quasars, superclusters } from '@/core/cosmos/landmarks.ts';
import { drawNebula, FULLEST } from '@/core/cosmos/nebulaShapes.ts';
import { nebulae } from '@/core/cosmos/nebulae.ts';
import {
  columnsOf,
  discToPicture,
  frameOf,
  pictures,
  pictureUrl,
  stopAt,
} from '@/core/cosmos/pictures.ts';
import { fixedPlaces, galaxyPlace } from '@/core/cosmos/places.ts';
import { bestView, discAxes, placeOnSky, skyAt, viewAxes } from '@/core/cosmos/sky.ts';
import { globularClusters } from '@/core/galaxy/globularClusters.ts';
import { ECLIPTIC_TO_ICRF } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { distance, dot, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { cosmicLabels, cosmicMarks, MILKY_WAY_LABEL, pickCosmic } from '@/scene/cosmicMarks.ts';
import { useSettings } from '@/state/settings.ts';
import published from './fixtures/cosmos.json' with { type: 'json' };

const NOW = calendarToTdb(2026, 12, 22);
const SQUARE_DEGREES = (4 * Math.PI) / DEG ** 2;

/** Galactic longitude and latitude of a direction on ecliptic axes, degrees. */
function galactic(place: Readonly<Vec3>): [number, number] {
  const [x, y, z] = normalize(
    [0, 0, 0],
    applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, [...place]),
  );
  return [((Math.atan2(y, x) / DEG) % 360) + (y < 0 ? 360 : 0), Math.asin(z) / DEG];
}
const separation = ([l1, b1]: number[], [l2, b2]: number[]): number => {
  const toward = (l: number, b: number): Vec3 => [
    Math.cos(b * DEG) * Math.cos(l * DEG),
    Math.cos(b * DEG) * Math.sin(l * DEG),
    Math.sin(b * DEG),
  ];
  return Math.acos(Math.min(1, dot(toward(l1, b1), toward(l2, b2)))) / DEG;
};
const column = (m: Mat3, i: number): Vec3 => [m[i], m[i + 3], m[i + 6]];
function finish<T>(work: Generator<void, T, void>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

let galaxies: Galaxy[];
const galaxy = (name: string): Galaxy => galaxies.find(({ names }) => names[0] === name)!;
beforeAll(async () => {
  const data = await readFile('public/data/cosmos/galaxies.bin');
  const names = JSON.parse(await readFile('public/data/cosmos/galaxy-names.json', 'utf8'));
  galaxies = decodeGalaxies(new Uint8Array(data).buffer, names);
});

describe('the growing universe', () => {
  it('has the published age, and the oldest light at the published distance', () => {
    // Planck Collaboration 2020, A&A 641, A6, table 2: 13.787 ± 0.020 billion years, and r* / 1000.
    expect(Math.abs(ageAt(0) - 13.787)).toBeLessThan(0.02);
    expect(Math.abs(OLDEST_LIGHT_MPC - 13_869.6)).toBeLessThan(30);
    expect(ageAt(LAST_SCATTERING) * 1e6).toBeGreaterThan(360);
    expect(ageAt(LAST_SCATTERING) * 1e6).toBeLessThan(385);
    // About 46.5 billion light-years to the edge.
    expect((HORIZON_MPC * MLY_PER_MPC) / 1000).toBeCloseTo(46.2, 0);
  });

  it('knows how far away the first galaxies are', () => {
    // Naidu et al. 2025 on MoM-z14: 280 million years after the start.
    expect(ageAt(14.44) * 1000).toBeGreaterThan(275);
    expect(ageAt(14.44) * 1000).toBeLessThan(290);
    expect(redshiftAt(distanceTo(7.085))).toBeCloseTo(7.085, 3);
    // Close by, the light needs a year for each light-year.
    expect(lightTravelTime(0.001) * 1000).toBeCloseTo(distanceTo(0.001) * MLY_PER_MPC, 1);
    for (const { distance: mpc } of [...farObjects, ...quasars]) {
      expect(mpc).toBeLessThan(OLDEST_LIGHT_MPC);
    }
  });
});

describe('places', () => {
  it.each(published.galaxies as [string, number, number, number][])(
    'puts %s where the literature does',
    (name, l, b, kpc) => {
      const { position } = galaxy(name);
      expect(separation(galactic(position), [l, b])).toBeLessThan(0.6);
      // Distances from 2007 and older were up to a fifth off.
      expect(length(position) * 1000).toBeGreaterThan(kpc * 0.8);
      expect(length(position) * 1000).toBeLessThan(kpc * 1.28);
    },
  );

  it.each(published.nebulae as [string, number, number][])(
    'puts the %s nebula where the literature does',
    (id, l, b) => {
      const place = fixedPlaces.find((other) => other.id === id)!;
      expect(separation(galactic(place.position), [l, b])).toBeLessThan(0.5);
    },
  );

  it('agrees with the measured globular clusters of the Milky Way', () => {
    // Two lists that do not depend on each other: OpenNGC with Harris 2010, and Baumgardt 2023.
    const pairs = [
      ['omega-centauri', 'Omega Cen'],
      ['47-tucanae', '47 Tuc'],
    ] as const;
    for (const [id, name] of pairs) {
      const { position } = fixedPlaces.find((place) => place.id === id)!;
      const [x, y, z] = globularClusters.find((cluster) => cluster.name === name)!.position;
      const fromSun: Vec3 = [x + SUN_GALACTIC_RADIUS_KPC, y, z];
      const mine = applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, [...position]);
      scale(mine, mine, 1000 / MPC_KM);
      expect(distance(mine, fromSun) / length(fromSun)).toBeLessThan(0.12);
    }
  });

  it('gives everything an id of its own', () => {
    const ids = [...fixedPlaces.map(({ id }) => id), ...galaxies.map(({ id }) => id)];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9-]+$/);
      expect(bodyById(id) ?? starPlace(id)).toBeUndefined();
    }
  });

  it('says nothing twice about a nebula', () => {
    // The card starts with these for all of them.
    const given = ['Distance', 'Width', 'Also called'];
    for (const { id, facts } of nebulae) {
      const labels = [...given, ...facts.map(([label]) => label)];
      expect(new Set(labels).size, id).toBe(labels.length);
    }
  });

  it('names a source for every nebula and landmark', () => {
    for (const { sources, story } of [...nebulae, ...superclusters, ...farObjects]) {
      expect(sources.length).toBeGreaterThan(0);
      expect(story.length).toBeGreaterThan(20);
    }
  });
});

describe('the list of galaxies', () => {
  it('is complete and believable', () => {
    expect(galaxies.length).toBe(9986);
    for (const { position, width, magnitude, ratio, positionAngle } of galaxies) {
      expect(length(position)).toBeGreaterThan(0.02);
      expect(length(position)).toBeLessThan(800);
      expect(width).toBeGreaterThan(0.05);
      expect(width).toBeLessThan(400);
      expect(magnitude).toBeGreaterThan(-23.4);
      expect(ratio).toBeLessThanOrEqual(1);
      expect(positionAngle).toBeLessThanOrEqual(180);
    }
    // Every galaxy that the panel offers is in there.
    for (const name of LISTED.flatMap(([, names]) => names)) expect(galaxy(name)).toBeDefined();
  });

  it('has two ring galaxies that the catalogue leaves out', () => {
    // RC3 has 57.69 kpc for the Cartwheel. Hoag's Object: 182 Mpc, NED; radius 29 arcseconds, Finkelman et al. 2011.
    const [cartwheel, hoag] = [galaxy('Cartwheel Galaxy'), galaxy("Hoag's Object")];
    expect(cartwheel.width / 57.69).toBeCloseTo(1, 1);
    expect(length(hoag.position) / 182).toBeCloseTo(1, 1);
    expect(hoag.width / (182_000 * 58 * (DEG / 3600))).toBeCloseTo(1, 1);
    expect(galaxyPlace(hoag).id).toBe('hoags-object');
  });

  it('is empty where the dust of the Milky Way hides the sky', () => {
    const latitudes = galaxies
      .filter(({ position }) => length(position) > 20)
      .map(({ position }) => Math.abs(galactic(position)[1]));
    const crowding = (from: number, to: number): number => {
      const area = SQUARE_DEGREES * (Math.sin(to * DEG) - Math.sin(from * DEG));
      return latitudes.filter((b) => b >= from && b < to).length / area;
    };
    expect(crowding(0, 8)).toBeLessThan(0.25 * crowding(40, 90));
  });

  it('gathers the Virgo Cluster in one place', () => {
    const virgo = fixedPlaces.find(({ id }) => id === 'virgo-cluster')!;
    const middle = virgo.position.map((km) => km / MPC_KM) as Vec3;
    const close = galaxies.filter(({ position }) => distance(position, middle) < 3);
    expect(close.length).toBeGreaterThan(60);
    expect(distance(galaxy('NGC 4486').position, middle)).toBeLessThan(2);
  });
});

describe('which way things face', () => {
  it('knows east and north on the sky', () => {
    // At right ascension 0 and declination 0, east is towards 6 hours and north towards the pole.
    const place = applyTranspose([0, 0, 0], ECLIPTIC_TO_ICRF, [1, 0, 0]);
    const { east, north, toUs } = skyAt(place);
    const icrf = (v: Vec3) => apply([0, 0, 0], ECLIPTIC_TO_ICRF, v);
    icrf(east).forEach((v, i) => expect(v).toBeCloseTo([0, 1, 0][i], 6));
    icrf(north).forEach((v, i) => expect(v).toBeCloseTo([0, 0, 1][i], 6));
    icrf(toUs).forEach((v, i) => expect(v).toBeCloseTo([-1, 0, 0][i], 6));
    // The camera sees north up and east on the left, as we do.
    const axes = viewAxes(place);
    expect(dot(column(axes, 2), north)).toBeCloseTo(1);
    expect(dot(column(axes, 1), east)).toBeCloseTo(-1);
  });

  it('has the north-western side of Andromeda closest to us', () => {
    // Iye et al. 2024, arXiv 2407.05737.
    const { position } = galaxy('NGC 224');
    const pose = poseOf(galaxy('NGC 224'));
    const axes = discAxes(position, pose);
    const { east, north, toUs } = skyAt(position);
    const [along, across, pole] = [0, 1, 2].map((i) => column(axes, i));
    const near = scale([0, 0, 0], across, Math.sign(dot(across, toUs)));
    expect(dot(near, north)).toBeGreaterThan(0);
    expect(dot(near, east)).toBeLessThan(0);
    expect(Math.atan2(dot(along, east), dot(along, north)) / DEG).toBeCloseTo(35);
    expect(Math.acos(Math.abs(dot(pole, toUs))) / DEG).toBeCloseTo(71);
  });

  it('turns only discs that show too little of their arms', () => {
    for (const name of ['NGC 224', 'NGC 4594', 'NGC 5194']) {
      const { position } = galaxy(name);
      const pose = poseOf(galaxy(name));
      const { yaw, pitch } = bestView(position, pose);
      const { east, north, toUs } = skyAt(position);
      const from = [0, 1, 2].map(
        (i) =>
          Math.cos(pitch) * (Math.cos(yaw) * toUs[i] - Math.sin(yaw) * east[i]) +
          Math.sin(pitch) * north[i],
      ) as Vec3;
      const pole = column(discAxes(position, pose), 2);
      const seen = Math.acos(Math.abs(dot(pole, from))) / DEG;
      if (name === 'NGC 224') expect(seen).toBeCloseTo(56);
      else expect(seen).toBeCloseTo(pose.inclination);
    }
  });
});

describe('drawing', () => {
  it('fills nebulae without touching the walls of their box', () => {
    for (const { id } of nebulae) {
      const size = 40;
      const { values } = finish(drawNebula(id, size));
      expect(values.some((value) => value > 40)).toBe(true);
      for (let i = 0; i < size * size; i++) {
        for (const cell of [i, size ** 3 - 1 - i]) {
          // Square roots are stored, so this is one percent of the full light.
          expect(Math.max(...values.slice(cell * 4, cell * 4 + 4))).toBeLessThan(26);
        }
      }
    }
  });

  it('gives late types more young stars, and round galaxies no disc', () => {
    const light = (channel: number, name: string): number => {
      const map = finish(drawOtherGalaxy(lookOf(galaxy(name)), 48));
      return map.filter((_, i) => i % 4 === channel).reduce((sum, value) => sum + value ** 2, 0);
    };
    expect(light(1, 'NGC 5457')).toBeGreaterThan(2 * light(1, 'NGC 4594'));
    expect(isDisc(galaxy('NGC 4486'))).toBe(false);
    expect(isDisc(galaxy('NGC 5194'))).toBe(true);
    expect(bulgeOf(galaxy('NGC 4594')).light).toBeGreaterThan(bulgeOf(galaxy('NGC 598')).light);
  });

  it('keeps example stars inside what they belong to', () => {
    const farthest = (positions: Float32Array): number => {
      let most = 0;
      for (let i = 0; i < positions.length; i += 3) {
        most = Math.max(most, Math.hypot(positions[i], positions[i + 1], positions[i + 2]));
      }
      return most;
    };
    expect(farthest(clusterStars(10, false, 3).positions)).toBeLessThan(40);
    expect(farthest(distantGalaxies(500, OLDEST_LIGHT_MPC, 2000).positions)).toBeLessThan(13_890);
    const look = lookOf(galaxy('NGC 5194'));
    const stars = galaxyStars(finish(drawOtherGalaxy(look, 48)), 48, { light: 1, radius: 0.04 }, 5);
    expect(farthest(stars.positions)).toBeLessThan(MAP_REACH * Math.SQRT2 + 0.2);
  });
});

describe('pictures', () => {
  const entries = Object.entries(pictures).map(([id, picture]) => ({ id, picture: picture! }));
  const placeOf = (id: string) =>
    fixedPlaces.find((place) => place.id === id) ??
    galaxyPlace(galaxies.find((candidate) => candidate.id === id)!);

  it('have a file, a credit on the credits page, and lie on the place that they show', async () => {
    const page = (await readFile('public/credits.html', 'utf8')).replaceAll('&amp;', '&');
    for (const { id, picture } of entries) {
      expect((await readFile(`public/data/${pictureUrl(id)}`)).length).toBeGreaterThan(10_000);
      expect(page).toContain(`${picture.credit}: <a href="${picture.page}">`);
      const place = placeOf(id);
      const { east, north, half } = frameOf(picture, placeOnSky(place.position));
      expect(Math.hypot(east, north), id).toBeLessThan(0.5 * Math.min(half, place.radius));
      expect(stopAt(id), id).toBeGreaterThan(1.05);
    }
  });

  it('face us only where the disc of a galaxy cannot hold them', () => {
    for (const { id, picture } of entries) {
      const shown = galaxies.find((candidate) => candidate.id === id);
      if (!shown) {
        expect(picture.facing, id).toBe(false);
        expect(
          nebulae.some((nebula) => nebula.id === id),
          id,
        ).toBe(true);
      } else if (!picture.facing) {
        expect(isDisc(shown), id).toBe(true);
        expect(poseOf(shown).inclination, id).toBeLessThan(79);
      }
      if (picture.covers) expect(placeOf(picture.covers)).toBeDefined();
    }
    expect(pictures['ngc-4594']!.facing).toBe(true);
  });

  it('have east on the left and north at the top', () => {
    const ring = { ...pictures.ring!, ra: 10, dec: 60, width: 60 };
    const frame = frameOf(ring, { ra: 10 - 0.2, dec: 60 - 0.1, distance: 1000 });
    // A fifth of a degree of right ascension is half as wide at this declination.
    expect(frame.east).toBeCloseTo(1000 * 0.1 * DEG, 2);
    expect(frame.north).toBeCloseTo(1000 * 0.1 * DEG, 2);
    expect(frame.half).toBeCloseTo(1000 * 0.5 * DEG, 2);
    const axes = { along: [1, 0], across: [0, 1] } as const;
    const toPicture = discToPicture({ east: 0, north: 0, half: 2 }, 1, axes);
    expect(toPicture(1, 1)).toEqual([0.25, 0.25]);
  });

  it('puts a place on the disc of a galaxy where we see it', () => {
    const { position, width } = galaxy('NGC 1300');
    const picture = pictures['ngc-1300']!;
    const [axes, radius] = [discAxes(position, poseOf(galaxy('NGC 1300'))), width / 2000];
    const { east, north } = skyAt(position);
    const onSky = (axis: number): [number, number] => {
      const direction: Vec3 = [axes[axis], axes[axis + 3], axes[axis + 6]];
      return [dot(direction, east), dot(direction, north)];
    };
    const frame = frameOf(picture, placeOnSky(position));
    const toPicture = discToPicture(frame, radius, { along: onSky(0), across: onSky(1) });
    const at = position.map(
      (value, i) => value + radius * (0.3 * axes[3 * i] - 0.2 * axes[3 * i + 1]),
    ) as Vec3;
    const seen = placeOnSky(at);
    const [u, v] = toPicture(0.3, -0.2);
    const perWidth = 60 / picture.width;
    const cos = Math.cos(picture.dec * DEG);
    expect(u).toBeCloseTo(0.5 - (seen.ra - picture.ra) * cos * perWidth, 2);
    expect(v).toBeCloseTo(0.5 - (seen.dec - picture.dec) * perWidth, 2);
  });

  it('take the place of the drawn arms where they cover them', () => {
    // Covers the half of the disc with x above zero.
    const pixels = new Uint8ClampedArray([9, 8, 7, 255]);
    const toPicture = (x: number): [number, number] => [x > 0 ? 0.5 : -1, 0.5];
    const laid = finish(layPicture(8, { size: 1, pixels, toPicture }));
    expect([...laid.slice(0, 4)]).toEqual([0, 0, 0, 0]);
    expect([...laid.slice(28, 32)]).toEqual([9, 8, 7, 255]);
    const values = new Uint8Array(4 * 4 * 4).fill(100);
    const cleared = clearUnder(values, 4, laid, 8);
    expect([cleared[0], cleared[12]]).toEqual([100, 0]);
    // The map is needed again when the picture is far away.
    expect(values[12]).toBe(100);
  });

  it('find some depth for every line of sight', () => {
    const size = 24;
    const { values } = finish(drawNebula('ring', size));
    const columns = columnsOf(size, values, FULLEST, 3);
    expect(Math.min(...columns)).toBeGreaterThan(0);
    expect(Math.max(...columns)).toBeGreaterThan(20 * Math.min(...columns));
  });
});

describe('flying there', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', async (url: string) => {
      const file = url.slice(url.indexOf('data/') + 5);
      return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
    });
    useSettings.setState({ motion: null, galaxy: false, cosmos: null, focusId: 'sun' });
  });
  afterEach(() => vi.unstubAllGlobals());
  const arrive = (simulation: Simulation) => {
    for (let t = 0; t < 10; t += 1 / 30) simulation.tick(1 / 30);
  };

  it('gets to another galaxy and back without losing its way', async () => {
    const simulation = await Simulation.create(NOW);
    await simulation.cosmos.load();
    const place = simulation.cosmos.place('ngc-224')!;
    expect(place.name).toBe('Andromeda Galaxy');
    visitCosmos(simulation, place);
    let last = simulation.rig.distance;
    for (let t = 0; t < 10; t += 1 / 30) {
      simulation.tick(1 / 30);
      // Numbers of very different sizes meet here, which could make the camera jump.
      expect(simulation.rig.distance / last).toBeLessThan(6);
      expect(simulation.rig.distance / last).toBeGreaterThan(1 / 6);
      last = simulation.rig.distance;
    }
    expect(useSettings.getState()).toMatchObject({ cosmos: 'ngc-224', galaxy: false });
    expect(distance(simulation.rig.position, place.position) / simulation.rig.distance).toBeCloseTo(
      1,
      4,
    );
    expect(cosmosParts(simulation)).toMatchObject({ galaxies: 1, nebulae: 0, stars: 0 });
    focusBody(simulation, 'earth');
    arrive(simulation);
    expect(useSettings.getState()).toMatchObject({ cosmos: null, focusId: 'earth' });
    expect(galaxyParts(simulation).home).toBe(true);
    const earth = simulation.views.get('earth')!;
    expect(distance(simulation.rig.focusPosition, earth.position)).toBeLessThan(1);
  });

  it('shows one step after the other on the way out', async () => {
    const simulation = await Simulation.create(NOW);
    visitGalaxy(simulation, 'above');
    arrive(simulation);
    expect(scaleOf(simulation)).toBe('milky-way');
    expect(cosmosParts(simulation)).toMatchObject({ milkyWay: 1, web: 0, edge: 0, nebulae: 0 });
    for (const id of ['local-group', 'galaxies', 'superclusters', 'universe'] as const) {
      visitCosmicView(simulation, id);
      arrive(simulation);
      expect(scaleOf(simulation)).toBe(id);
      expect(simulation.rig.focusId).toBe(GALAXY_CENTER);
      expect(cosmosParts(simulation).milkyWay).toBe(0);
    }
    expect(magnification(simulation)).toBeCloseTo(2.2);
    expect(cosmosParts(simulation).edge).toBe(1);
  });

  it('stays among the closest stars while the life of the Sun is told', async () => {
    const simulation = await Simulation.create(NOW);
    simulation.life.active = true;
    simulation.navigator.flyTo('sun', { distance: 200 * MPC_KM }, true);
    expect(Object.values(cosmosParts(simulation)).every((part) => part === 0)).toBe(true);
    followZoom(simulation);
    expect(useSettings.getState().galaxy).toBe(false);
    expect(simulation.rig.maxDistance).toBeLessThan(MPC_KM);
  });

  it('leaves the colliding black holes their own sky, and shows galaxies on the way there', async () => {
    const simulation = await Simulation.create(NOW);
    visitMerger(simulation, 'holes');
    let most = 0;
    for (let i = 0; i < 600 && simulation.rig.flying; i++) {
      simulation.tick(0.05);
      most = Math.max(most, cosmosParts(simulation).galaxies);
    }
    simulation.tick(0.05);
    expect(most).toBe(1);
    expect(cosmosParts(simulation)).toMatchObject({ nebulae: 0, galaxies: 0, web: 0, edge: 0 });
    expect(useSettings.getState()).toMatchObject({ merger: true, cosmos: null });
    visitCosmicView(simulation, 'galaxies');
    expect(useSettings.getState().merger).toBe(false);
  });

  it('goes on from the Sun to everything there is when you zoom out', async () => {
    const simulation = await Simulation.create(NOW);
    focusBody(simulation, 'sun');
    arrive(simulation);
    followZoom(simulation);
    expect(useSettings.getState().galaxy).toBe(false);
    simulation.rig.zoom(1e30);
    arrive(simulation);
    followZoom(simulation);
    expect(useSettings.getState().galaxy).toBe(true);
    expect(simulation.rig.distance / MPC_KM).toBeGreaterThan(2 * OLDEST_LIGHT_MPC);
    simulation.rig.zoom(1e-30);
    arrive(simulation);
    followZoom(simulation);
    expect(useSettings.getState().galaxy).toBe(false);
  });

  it('opens a shared link, also before the list of galaxies is there', async () => {
    const simulation = await Simulation.create(NOW);
    const link = { tdb: NOW, focus: 'sun', site: null, motion: null, trueLength: false };
    const pose = { distance: 3e18, yaw: 0.5, pitch: 0.25, galaxy: false };
    const view = parseView(formatView({ ...link, ...pose, place: 'ngc-5194' }));
    expect(view).toMatchObject({ place: 'ngc-5194', distance: 3e18 });
    applyView(simulation, view);
    expect(simulation.rig.focusId).toBe(GALAXY_CENTER);
    await simulation.cosmos.load();
    await Promise.resolve();
    expect(simulation.rig.focusId).toBe('ngc-5194');
    expect(simulation.rig.distance).toBeCloseTo(3e18, -10);
    // Nothing is called this: it stays with our own group.
    applyView(simulation, { ...view, place: 'nowhere' });
    await Promise.resolve();
    expect(simulation.rig.focusId).toBe(GALAXY_CENTER);
    expect(parseView('#place=<script>').place).toBeNull();
  });

  it('finds places by any of their names', async () => {
    const { cosmos } = await Simulation.create(NOW);
    await cosmos.load();
    expect(cosmos.find('andromeda', 5)[0].id).toBe('ngc-224');
    expect(cosmos.find('M31', 5)[0].id).toBe('ngc-224');
    expect(cosmos.find('ngc 13', 5)[0].id).toBe('ngc-13');
    expect(cosmos.find('cats eye', 5)[0].id).toBe('cats-eye');
    expect(cosmos.find('ngc', 7)).toHaveLength(7);
  });

  it('names what is in view, and lets you click it', async () => {
    const simulation = await Simulation.create(NOW);
    await simulation.cosmos.load();
    const names = () => cosmicMarks(simulation).map(({ id }) => id);
    visitCosmicView(simulation, 'local-group');
    arrive(simulation);
    expect(names()).toEqual(expect.arrayContaining([MILKY_WAY_LABEL, 'ngc-224', 'ngc-598']));
    expect(names()).not.toContain('orion');
    visitCosmicView(simulation, 'superclusters');
    arrive(simulation);
    expect(names()).toContain('shapley-supercluster');
    expect(new Set(cosmicLabels).size).toBe(cosmicLabels.length);

    const orion = simulation.cosmos.place('orion')!;
    visitCosmos(simulation, orion);
    arrive(simulation);
    expect(names()[0]).toBe('orion');
    // A made-up screen on which only one place is drawn.
    const horsehead = simulation.cosmos.place('horsehead')!;
    const wanted = distance(horsehead.position, simulation.rig.position);
    const project = (...at: Vec3) =>
      Math.abs(length(at) / wanted - 1) < 1e-9 ? { x: 100, y: 100 } : null;
    expect(pickCosmic(simulation, project, 105, 100)).toBe('horsehead');
    expect(pickCosmic(simulation, project, 150, 100)).toBeNull();
  });

  it('has a place and a name for every galaxy', () => {
    for (const listed of galaxies.slice(0, 500)) {
      const place = galaxyPlace(listed);
      expect(place.name.length).toBeGreaterThan(1);
      expect(place.id).toBe(idOf(listed.names[0]));
      expect(place.radius).toBeGreaterThan(0);
    }
  });
});
