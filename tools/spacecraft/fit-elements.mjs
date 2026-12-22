/**
 * Turns JPL Horizons states of Earth satellites into SGP4 mean elements.
 *
 *   node tools/spacecraft/fit-elements.mjs            fit the states in horizons-samples.json
 *   node tools/spacecraft/fit-elements.mjs --fetch    first download states for today
 *
 * Writes src/core/ephemeris/spacecraft/elements.json. Horizons itself follows published two-line
 * elements for most of these, so a good fit lands within metres of its states.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { leastSquares } from '../satellites/fit.mjs';

const src = new URL('../../src/', import.meta.url).href;
registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier.startsWith('@/') ? src + specifier.slice(2) : specifier, context),
});
const { Sgp4Orbit } = await import(`${src}core/ephemeris/spacecraft/Sgp4Orbit.ts`);
const { applyTranspose, identity } = await import(`${src}core/math/mat3.ts`);
const { temeToIcrf } = await import(`${src}core/orientation/earth.ts`);
const { osculatingOrbit } = await import(`${src}core/physics/orbit.ts`);
const { tdbToUtcMs } = await import(`${src}core/time/scales.ts`);

const SAMPLES = new URL('./horizons-samples.json', import.meta.url);
const OUTPUT = new URL('../../src/core/ephemeris/spacecraft/elements.json', import.meta.url);
const EARTH_GM = 398600.4418;
const TAU = 2 * Math.PI;
const DEG = Math.PI / 180;
/** Below this many revolutions a day there is no air to speak of. */
const DRAG_ABOVE = 11;

const data = JSON.parse(readFileSync(SAMPLES, 'utf8'));
if (process.argv.includes('--fetch')) await download();

const elements = {};
for (const [id, { rows }] of Object.entries(data.spacecraft)) {
  const states = rows.map(([jd, x, y, z, u, v, w]) => ({
    tdb: jd - 2451545,
    position: [x, y, z],
    velocity: [u, v, w],
  }));
  const { best, errors } = fit(states);
  elements[id] = best;
  const worst = Math.max(...errors);
  console.log(
    `${id.padEnd(12)} worst ${worst.toFixed(3).padStart(9)} km` +
      `  ${best.meanMotion.toFixed(5)} rev/day  i ${best.inclination.toFixed(2)}` +
      `  e ${best.eccentricity.toFixed(5)}  B* ${best.bstar.toExponential(2)}`,
  );
}
writeFileSync(OUTPUT, `${JSON.stringify(elements, null, 2)}\n`);

/** Equinoctial variables stay well behaved for circular orbits and orbits along the equator. */
function toElements([n, h, k, p, q, longitude, drag], epoch) {
  const node = Math.atan2(p, q);
  const perigee = Math.atan2(h, k);
  const turn = (angle) => (((angle % TAU) + TAU) % TAU) / DEG;
  const round = (value, digits) => Number(value.toFixed(digits));
  return {
    epoch,
    meanMotion: round(n, 9),
    eccentricity: round(Math.hypot(h, k), 9),
    inclination: round((2 * Math.atan(Math.hypot(p, q))) / DEG, 7),
    ascendingNode: round(turn(node), 7),
    argumentOfPerigee: round(turn(perigee - node), 7),
    meanAnomaly: round(turn(longitude - perigee), 7),
    bstar: round(drag * 1e-4, 9),
  };
}

function fit(states) {
  const epoch = new Date(Math.round(tdbToUtcMs(states[0].tdb))).toISOString();
  const out = { position: [0, 0, 0], velocity: [0, 0, 0] };
  const residualsOn = (rows, drag) => (x) => {
    const orbit = new Sgp4Orbit(toElements(drag ? x : [...x, 0], epoch));
    return rows.flatMap(({ tdb, position, velocity }) => {
      if (!orbit.stateAt(tdb, out)) return Array(6).fill(1e6);
      // A thousand seconds make a velocity error count about as much as a position error.
      return [
        ...position.map((value, i) => out.position[i] - value),
        ...velocity.map((value, i) => (out.velocity[i] - value) * 1000),
      ];
    });
  };

  // Start from the ellipse of the first state, then let in the later ones one by one, so that the
  // number of whole turns in between is never in doubt.
  const m = temeToIcrf(states[0].tdb, identity());
  const orbit = osculatingOrbit(
    {
      position: applyTranspose([0, 0, 0], m, states[0].position),
      velocity: applyTranspose([0, 0, 0], m, states[0].velocity),
    },
    EARTH_GM,
  );
  const [nx, ny, nz] = orbit.normal;
  const node = Math.atan2(nx, -ny);
  const half = Math.tan(Math.acos(nz) / 2);
  const major = orbit.major.map((value) => value / orbit.semiMajorAxis);
  const alongNode = major[0] * Math.cos(node) + major[1] * Math.sin(node);
  const perigee = node + Math.atan2(major[2] / Math.sin(Math.acos(nz)), alongNode);
  const anomaly = orbit.eccentricAnomaly - orbit.eccentricity * Math.sin(orbit.eccentricAnomaly);
  let x = [
    1 / orbit.periodDays,
    orbit.eccentricity * Math.sin(perigee),
    orbit.eccentricity * Math.cos(perigee),
    half * Math.sin(node),
    half * Math.cos(node),
    anomaly + perigee,
  ];
  const steps = [1e-6, 1e-6, 1e-6, 1e-6, 1e-6, 1e-6];
  for (let count = 1; count <= states.length; count++) {
    x = leastSquares(residualsOn(states.slice(0, count), false), x, steps).x;
  }
  let drag = false;
  if (x[0] > DRAG_ABOVE) {
    drag = true;
    x = leastSquares(residualsOn(states, true), [...x, 1], [...steps, 1e-2]).x;
  }
  const best = toElements(drag ? x : [...x, 0], epoch);
  const residuals = residualsOn(states, drag)(x);
  const errors = states.map((_, i) => Math.hypot(...residuals.slice(6 * i, 6 * i + 3)));
  return { best, errors };
}

/** Replaces the states in horizons-samples.json by five states over the next two days. */
async function download() {
  const start = Math.floor(Date.now() / 86_400_000) * 86_400_000;
  const day = (offset) => new Date(start + offset * 86_400_000).toISOString().slice(0, 10);
  for (const [id, craft] of Object.entries(data.spacecraft)) {
    const query = {
      format: 'text',
      COMMAND: `'${craft.horizons}'`,
      OBJ_DATA: "'NO'",
      EPHEM_TYPE: "'VECTORS'",
      CENTER: "'500@399'",
      START_TIME: `'${day(0)}'`,
      STOP_TIME: `'${day(2)}'`,
      STEP_SIZE: "'12h'",
      REF_PLANE: "'FRAME'",
      VEC_TABLE: "'2'",
      CSV_FORMAT: "'YES'",
    };
    const response = await fetch(
      `https://ssd.jpl.nasa.gov/api/horizons.api?${new URLSearchParams(query)}`,
    );
    const rows = parseVectors(await response.text());
    if (rows.length === 0) {
      console.warn(`${id}: no current states, kept the old ones. It may have left its orbit.`);
      continue;
    }
    craft.rows = rows;
  }
  data.retrieved = day(0);
  const text = JSON.stringify(data, null, 2).replace(
    /\[\s+([-\d.e+,\s]+?)\s+\]/g,
    (_, list) => `[${list.replace(/\s+/g, ' ')}]`,
  );
  writeFileSync(SAMPLES, `${text}\n`);
}

/** Horizons lists states between $$SOE and $$EOE: JD, date, x, y, z, vx, vy, vz. */
function parseVectors(text) {
  const table = /\$\$SOE([\s\S]*?)\$\$EOE/.exec(text)?.[1] ?? '';
  return table
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split(',').map((field) => field.trim()))
    .map(([jd, , ...numbers]) => [jd, ...numbers.slice(0, 6)].map(Number));
}
