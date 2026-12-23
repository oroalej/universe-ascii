import { describe, expect, it } from 'vitest';
import { bodies, bodyById, childrenOf, gmOf, systemGm } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { G_KM3_KG_S2 } from '@/core/constants.ts';

function get(id: string): BodyDefinition {
  const body = bodyById(id);
  if (!body) throw new Error(`missing body ${id}`);
  return body;
}

/** Bulk density in g/cm^3 from GM and the mean radius. */
function density({ gm, radius }: BodyDefinition): number {
  if (gm === null) throw new Error('GM unknown');
  return gm / G_KM3_KG_S2 / ((4 / 3) * Math.PI * radius.mean ** 3) / 1e12;
}

describe('structure', () => {
  it('contains every requested body', () => {
    const expected =
      'sun mercury venus earth mars jupiter saturn uranus neptune pluto ceres eris haumea makemake ' +
      'quaoar sedna gonggong moon phobos deimos io europa ganymede callisto mimas enceladus tethys ' +
      'dione rhea titan hyperion iapetus miranda ariel umbriel titania oberon triton nereid proteus ' +
      'charon vesta pallas hygiea psyche eros apophis halley encke churyumov-gerasimenko hale-bopp ' +
      'achilles hektor patroclus eurybates eureka 2010-tk7 2020-xl5 ' +
      'oumuamua borisov atlas-3i';
    const natural = bodies.filter((b) => b.kind !== 'spacecraft');
    expect(natural.map((b) => b.id).sort()).toEqual(expected.split(' ').sort());
  });

  it('has unique ids and NAIF codes', () => {
    expect(new Set(bodies.map((b) => b.id)).size).toBe(bodies.length);
    expect(new Set(bodies.map((b) => b.naifId)).size).toBe(bodies.length);
  });

  it('lists every parent before its children', () => {
    const seen = new Set<string>();
    for (const { id, parent } of bodies) {
      if (parent === null) expect(id).toBe('sun');
      else expect(seen.has(parent), `${id} -> ${parent}`).toBe(true);
      seen.add(id);
    }
  });

  it('numbers moons after their planet, as NAIF does', () => {
    for (const moon of bodies.filter((b) => b.kind === 'moon')) {
      const parent = get(moon.parent ?? '');
      expect(Math.floor(moon.naifId / 100), moon.id).toBe(Math.floor(parent.naifId / 100));
    }
  });

  it('looks bodies up', () => {
    expect(bodyById('nope')).toBeUndefined();
    expect(childrenOf('mars').map((b) => b.id)).toEqual(['phobos', 'deimos']);
    expect(childrenOf('phobos')).toEqual([]);
    expect(gmOf('nereid')).toBe(0);
  });
});

describe.each(bodies.map((b) => [b.id, b] as const))('%s', (_id, body) => {
  it('has complete and sane fields', () => {
    expect(body.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(body.name).not.toBe('');
    expect(body.summary).toMatch(/^[A-Z0-9].*\.$/);
    expect(body.summary).not.toContain('\u2014');
    expect(body.sources.length).toBeGreaterThan(0);

    const { equatorial, polar, mean } = body.radius;
    expect(polar).toBeGreaterThan(0);
    expect(polar).toBeLessThanOrEqual(equatorial);
    expect(mean).toBeGreaterThanOrEqual(polar);
    expect(mean).toBeLessThanOrEqual(equatorial);

    const { color, texture, pattern, rings, note } = body.appearance;
    for (const channel of color) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(1);
    }
    if (texture) expect(texture).toMatch(/^[a-z-]+\.webp$/);
    else if (body.kind !== 'star') expect(pattern).toBeDefined();
    if (note) expect(note).toMatch(/^[A-Z].*\.$/);
    if (rings) expect(rings.outerRadius).toBeGreaterThan(rings.innerRadius);
  });
});

describe('masses', () => {
  // JPL SSD physical parameter tables, g/cm^3.
  it.each([
    ['mercury', 5.4289],
    ['venus', 5.243],
    ['earth', 5.5134],
    ['mars', 3.934],
    ['jupiter', 1.3262],
    ['saturn', 0.6871],
    ['uranus', 1.27],
    ['neptune', 1.638],
    ['pluto', 1.853],
  ])('%s matches its published bulk density within 1%%', (id, published) => {
    expect(Math.abs(density(get(id)) / published - 1)).toBeLessThan(0.01);
  });

  // JPL SSD for moons (Charon: Nimmo et al. 2017), the papers cited in the catalogue for the others.
  it.each([
    ['moon', 3.344],
    ['phobos', 1.872],
    ['deimos', 1.471],
    ['io', 3.5276],
    ['europa', 3.013],
    ['ganymede', 1.9416],
    ['callisto', 1.834],
    ['mimas', 1.1501],
    ['enceladus', 1.6097],
    ['tethys', 0.984],
    ['dione', 1.4781],
    ['rhea', 1.2372],
    ['titan', 1.8814],
    ['hyperion', 0.5386],
    ['iapetus', 1.0887],
    ['miranda', 1.178],
    ['ariel', 1.539],
    ['umbriel', 1.523],
    ['titania', 1.653],
    ['oberon', 1.664],
    ['triton', 2.0649],
    ['proteus', 1.0269],
    ['charon', 1.702],
    ['eris', 2.52],
    ['haumea', 1.885],
    ['makemake', 1.76],
    ['quaoar', 1.76],
    ['gonggong', 1.74],
    ['hygiea', 1.944],
    ['psyche', 4],
    ['churyumov-gerasimenko', 0.533],
  ])('%s matches its published bulk density within 5%%', (id, published) => {
    expect(Math.abs(density(get(id)) / published - 1)).toBeLessThan(0.05);
  });

  it('gives every measured solid body a physically plausible density', () => {
    for (const body of bodies) {
      if (body.gm === null || body.id === 'sun') continue;
      expect(density(body), body.id).toBeGreaterThan(0.4);
      expect(density(body), body.id).toBeLessThan(6);
    }
    expect(density(get('sun'))).toBeCloseTo(1.41, 2);
  });

  // JPL SSD equatorial gravity (GM / R^2, without the centrifugal part), m/s^2.
  it.each([
    ['mercury', 3.7],
    ['venus', 8.87],
    ['earth', 9.8],
    ['mars', 3.71],
    ['jupiter', 24.79],
    ['saturn', 10.44],
    ['uranus', 8.87],
    ['neptune', 11.15],
  ])('%s has the published surface gravity', (id, published) => {
    const body = get(id);
    const gravity = (gmOf(id) / body.radius.equatorial ** 2) * 1000;
    expect(Math.abs(gravity - published)).toBeLessThan(0.01);
  });

  it('adds up to the DE440 system values', () => {
    // BODY3_GM to BODY9_GM of gm_de440.tpc; small uncatalogued moons account for the rest.
    expect(systemGm('earth')).toBeCloseTo(403503.23562548019, 4);
    expect(Math.abs(systemGm('mars') / 42828.375815756102 - 1)).toBeLessThan(1e-7);
    expect(Math.abs(systemGm('jupiter') / 126712764.1 - 1)).toBeLessThan(1e-6);
    expect(Math.abs(systemGm('saturn') / 37940584.8418 - 1)).toBeLessThan(1e-6);
    expect(Math.abs(systemGm('uranus') / 5794556.4 - 1)).toBeLessThan(1e-5);
    expect(Math.abs(systemGm('neptune') / 6836527.10058 - 1)).toBeLessThan(1e-5);
    expect(Math.abs(systemGm('pluto') / 975.5 - 1)).toBeLessThan(1e-4);
  });
});

describe('rotation periods', () => {
  // Hours; JPL SSD and NASA fact sheets. Negative means retrograde.
  // Neptune: Karkoschka 2011, which WGCCRE 2015 adopts over the older 16.11 h radio period.
  it.each([
    ['venus', -243.018 * 24],
    ['mars', 1.02595676 * 24],
    ['jupiter', 0.41354 * 24],
    ['saturn', 0.44401 * 24],
    ['uranus', -0.71833 * 24],
    ['neptune', 15.9663],
    ['moon', 27.321661 * 24],
    ['triton', -5.876854 * 24],
    ['ceres', 9.07417],
    ['vesta', 5.34212766],
    ['pallas', 7.8132214],
    ['eros', 5.27],
    ['churyumov-gerasimenko', 12.4043],
  ])('%s', (id, hours) => {
    const { rotation } = get(id);
    if (rotation?.model !== 'iau') throw new Error('expected an IAU model');
    expect(Math.abs(((360 / rotation.w[1]) * 24) / hours - 1)).toBeLessThan(2e-3);
  });

  it('leaves chaotic and unknown spins null', () => {
    for (const id of ['hyperion', 'apophis', 'halley', 'nereid', 'sedna']) {
      expect(get(id).rotation, id).toBeNull();
    }
  });
});
