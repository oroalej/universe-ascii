/**
 * Generates the coefficient tables in src/core/ephemeris/satellites/data/.
 *
 *   node tools/satellites/extract-tables.mjs <planetsephems dir> <astronomy.js>
 *
 * Inputs (all under the MIT licence; the notices are copied into the output):
 *  - marssat.c, tass17.c, gust86.c by Johannes Gajdosik, as shipped in Stellarium
 *    23.4 under src/core/planetsephems/
 *  - astronomy.js 2.1.19 from the npm package `astronomy-engine` by Don Cross,
 *    for the L1.2 Galilean theory. Stellarium's own l12.c is GPL and is not used.
 *
 * Every theory is rewritten into the same shape (see EquinoctialTheory.ts), which
 * only takes trigonometric identities and linear combinations of phases:
 *  - marssat gives the longitude as cosines: cos(x) = sin(x + pi/2)
 *  - tass17 gives the mean motion as aam * (1 + series): multiplied out
 *  - gust86 writes its arguments as integer combinations of linear angles:
 *    collapsed to one phase and one frequency per term
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [cDir, astronomyJs] = process.argv.slice(2);
if (!cDir || !astronomyJs) {
  console.error('usage: extract-tables.mjs <planetsephems dir> <astronomy.js>');
  process.exit(1);
}
const outDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../src/core/ephemeris/satellites/data',
);
mkdirSync(outDir, { recursive: true });

const NUMBER = /[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/g;
const numbers = (text) => (text.match(NUMBER) ?? []).map(Number);
const chunk = (list, size) =>
  Array.from({ length: list.length / size }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Body of `<name>[..] = { ... };` */
function initialiser(source, name) {
  const match = new RegExp(`\\b${name}\\[[^\\]]*\\]\\s*=\\s*\\{([\\s\\S]*?)\\};`).exec(source);
  if (!match) throw new Error(`table ${name} not found`);
  return match[1];
}

/** The leading comment of a file, which holds the copyright and permission notice. */
function leadingComment(source) {
  return /\/\*[\s\S]*?\*\//.exec(source)[0].replace(/[ \t]+$/gm, '');
}

// ---------------------------------------------------------------- MarsSat 1.0

function extractMars(source) {
  const bodies = initialiser(source, 'mars_sat_bodies');
  return ['phobos', 'deimos'].map((name) => {
    const block = new RegExp(`"${name}",([\\s\\S]*?)\\{\\s*\\{mars_sat`, 'i').exec(bodies);
    if (!block) throw new Error(name);
    const [gm, rate, acceleration, ...constants] = numbers(block[1]);
    const table = (k) => chunk(numbers(initialiser(source, `mars_sat_${name}_${k}`)), 3);
    const groups = [0, 1, 2, 3].map((k) => [
      {
        terms: table(k).flatMap(([phase, frequency, amplitude]) => [
          amplitude,
          k === 1 ? phase + Math.PI / 2 : phase,
          frequency,
        ]),
      },
    ]);
    return {
      name,
      gm,
      sizeElement: 'semiMajorAxis',
      constants,
      longitudeRate: rate,
      longitudeAcceleration: acceleration,
      series: groups,
    };
  });
}

// ------------------------------------------------------------------- TASS 1.7

function extractTass(source) {
  const bodies = initialiser(source, 'tass17bodies');
  const names = [...bodies.matchAll(/"([A-Z]+)"/g)].map((m) => m[1]);
  return names.map((name, index) => {
    const start = bodies.indexOf(`"${name}"`) + name.length + 2;
    const [gm, aam, ...s0] = numbers(bodies.slice(start, bodies.indexOf(`${name}_0`, start))).slice(
      0,
      8,
    );
    const series = [0, 1, 2, 3].map((k) => {
      const rows = initialiser(source, `${name}_${k}`).matchAll(
        /\{\{([^}]*)\},\s*(\d+),\s*(\w+)\}/g,
      );
      return [...rows].map(([, multiples, count, table]) => {
        const terms = numbers(initialiser(source, table));
        if (terms.length !== 3 * Number(count)) throw new Error(`${table}: wrong length`);
        if (k === 0) for (let i = 0; i < terms.length; i += 3) terms[i] *= aam;
        const longitudes = numbers(multiples).slice(0, 7);
        return longitudes.some((n) => n !== 0) ? { longitudes, terms } : { terms };
      });
    });
    // Only the first longitude group (long-period terms) feeds the other moons' arguments.
    if (index < 7 && series[1][0].longitudes) throw new Error(`${name}: unexpected first group`);
    return {
      name: name.toLowerCase(),
      gm,
      sizeElement: 'meanMotion',
      constants: [aam * (1 + s0[0]), ...s0.slice(1)],
      longitudeRate: aam,
      longitudeAcceleration: 0,
      series,
    };
  });
}

// --------------------------------------------------------------------- GUST86

function extractGust(source) {
  const perYear = Math.PI / (180 * 365.25);
  const plain = (name) => numbers(initialiser(source, name));
  // These two tables are written as `<degrees per year>*M_PI/(180*365.25)`.
  const degreesPerYear = (name) =>
    [...initialiser(source, name).matchAll(/([-\d.]+)\*M_PI/g)].map((m) => Number(m[1]) * perYear);
  const angles = {
    an: { rate: plain('fqn'), phase: plain('phn') },
    ae: { rate: degreesPerYear('fqe'), phase: plain('phe') },
    ai: { rate: degreesPerYear('fqi'), phase: plain('phi') },
  };
  const gm = numbers(initialiser(source, 'gust86_rmu'));

  /** Splits `- cos(an[0]*2. - an[1]) * 3e-5 + ... + t * rate - phase` into its parts. */
  function parse(body, element) {
    const match = new RegExp(`elem\\[${body}\\*6\\+${element}\\]\\s*=([^;]*);`).exec(source);
    let rest = match[1];
    const terms = [];
    const trig = /([-+]?)\s*(sin|cos)\(([^)]*)\)\s*\*\s*([-+]?[\d.]+(?:e[-+]?\d+)?)/g;
    for (const [, sign, , argument, value] of match[1].matchAll(trig)) {
      let phase = 0;
      let frequency = 0;
      const pieces = [
        ...argument.matchAll(/([-+]?)\s*(an|ae|ai)\[(\d)\](?:\s*\*\s*([-+]?[\d.]+))?/g),
      ];
      const leftover = argument
        .replace(/([-+]?)\s*(an|ae|ai)\[(\d)\](?:\s*\*\s*([-+]?[\d.]+))?/g, '')
        .trim();
      if (leftover || !pieces.length) throw new Error(`cannot parse argument: ${argument}`);
      for (const [, s, kind, i, n] of pieces) {
        const multiple = (s === '-' ? -1 : 1) * (n === undefined ? 1 : Number(n));
        phase += multiple * angles[kind].phase[i];
        frequency += multiple * angles[kind].rate[i];
      }
      terms.push([(sign === '-' ? -1 : 1) * Number(value), phase % (2 * Math.PI), frequency]);
    }
    rest = rest.replace(trig, '').trim();
    let rate = 0;
    rest = rest.replace(/\+\s*t\s*\*\s*([\d.]+)/, (_, r) => ((rate = Number(r)), ''));
    const constant = rest.trim() ? Number(rest.replace(/\s+/g, '')) : 0;
    if (Number.isNaN(constant)) throw new Error(`cannot parse constant: ${rest}`);
    return { terms, rate, constant };
  }

  return ['miranda', 'ariel', 'umbriel', 'titania', 'oberon'].map((name, body) => {
    const [n, l, k, h, q, p] = [0, 1, 2, 3, 4, 5].map((e) => parse(body, e));
    // K/H and Q/P must be the cosine and sine of the very same series.
    for (const [a, b] of [
      [k, h],
      [q, p],
    ]) {
      if (JSON.stringify(a.terms) !== JSON.stringify(b.terms)) throw new Error(`${name}: K/H, Q/P`);
    }
    return {
      name,
      gm: gm[body],
      sizeElement: 'meanMotion',
      constants: [n.constant, l.constant, 0, 0, 0, 0],
      longitudeRate: l.rate,
      longitudeAcceleration: 0,
      series: [n, l, k, q].map((s) => [{ terms: s.terms.flat() }]),
    };
  });
}

// ------------------------------------------------------------- L1.2 (truncated)

function extractL12(source) {
  const literal = /const JupiterMoonModel = (\[[\s\S]*?\n\]);/.exec(source)[1];
  const json = literal.replace(/\/\/.*$/gm, '').replace(/\b([a-z]+):/g, '"$1":');
  return JSON.parse(json).map((moon, i) => ({
    name: ['io', 'europa', 'ganymede', 'callisto'][i],
    gm: moon.mu,
    sizeElement: 'semiMajorAxis',
    constants: [0, moon.al[0], 0, 0, 0, 0],
    longitudeRate: moon.al[1],
    longitudeAcceleration: 0,
    series: [moon.a, moon.l, moon.z, moon.zeta].map((terms) => [{ terms: terms.flat() }]),
  }));
}

// -------------------------------------------------------------------- Printing

function printMoon(moon) {
  const rows = (terms) =>
    chunk(terms, 3)
      .map((t) => `            ${t.join(', ')},`)
      .join('\n');
  const group = (g) => {
    const multiples = g.longitudes ? `          longitudes: [${g.longitudes.join(', ')}],\n` : '';
    return `        {\n${multiples}          // prettier-ignore\n          terms: [\n${rows(g.terms)}\n          ],\n        },`;
  };
  return `  {
    name: '${moon.name}',
    gm: ${moon.gm},
    sizeElement: '${moon.sizeElement}',
    constants: [${moon.constants.join(', ')}],
    longitudeRate: ${moon.longitudeRate},
    longitudeAcceleration: ${moon.longitudeAcceleration},
    series: [
${moon.series.map((s) => `      [\n${s.map(group).join('\n')}\n      ],`).join('\n')}
    ],
  },`;
}

function write(file, constant, notice, moons) {
  const text = `// Generated by tools/satellites/extract-tables.mjs. Do not edit by hand.
${notice}

import type { EquinoctialMoon } from '../EquinoctialTheory.ts';

export const ${constant}: readonly EquinoctialMoon[] = [
${moons.map(printMoon).join('\n')}
];
`;
  writeFileSync(join(outDir, file), text);
  const count = moons
    .flatMap((m) => m.series.flat())
    .reduce((sum, g) => sum + g.terms.length / 3, 0);
  console.log(`${file}: ${moons.map((m) => m.name).join(', ')} (${count} terms)`);
}

const read = (file) => readFileSync(join(cDir, file), 'utf8');
const mars = read('marssat.c');
const tass = read('tass17.c');
const gust = read('gust86.c');
for (const [name, text] of Object.entries({ mars, tass, gust })) {
  if (!text.includes('Permission is hereby granted, free of charge')) {
    throw new Error(`${name}: MIT permission notice missing`);
  }
}
const engine = readFileSync(astronomyJs, 'utf8');

write('marsSatTables.ts', 'MARS_SAT_MOONS', leadingComment(mars), extractMars(mars));
write('tass17Tables.ts', 'TASS17_MOONS', leadingComment(tass), extractTass(tass));
write('gust86Tables.ts', 'GUST86_MOONS', leadingComment(gust), extractGust(gust));
write('l12Tables.ts', 'L12_MOONS', leadingComment(engine), extractL12(engine));
