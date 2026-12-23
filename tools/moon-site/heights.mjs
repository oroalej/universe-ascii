// The heights around the landing place at the south pole of the Moon, for build_site.py, and the directions of the Sun and
// the Earth there, from the functions of the app. Run as `node tools/moon-site/heights.mjs <folder>`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

const LANDING = '2028-09-11T06:00:00Z';
/** The light is worked out twice as finely as it is stored. */
const FINER = 2;

const folder = process.argv[2];
mkdirSync(folder, { recursive: true });
const server = await createServer({
  server: { middlewareMode: true, ws: false },
  logLevel: 'error',
});
const load = (path) => server.ssrLoadModule(path);
const { heightAt, LANDING_PLACE, SITE_GRID } = await load('/src/core/missions/southPole.ts');
const { SolarSystem } = await load('/src/core/ephemeris/SolarSystem.ts');
const { utcMsToTdb } = await load('/src/core/time/index.ts');
const { bodyToIcrf } = await load('/src/core/orientation/index.ts');
const { bodyById } = await load('/src/core/bodies/index.ts');
const { loadStore } = await load('/tests/loadStore.ts');

/** Unit vectors to the east, to the north and up, on the axes of the Moon. */
const [lat, lon] = [LANDING_PLACE.latitude, LANDING_PLACE.longitude].map(
  (v) => (v * Math.PI) / 180,
);
const axes = [
  [-Math.sin(lon), Math.cos(lon), 0],
  [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)],
  [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)],
];
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const tdb = utcMsToTdb(Date.parse(LANDING));
const store = await loadStore();
await store.loadPlanets(tdb);
const system = new SolarSystem(store);
const placeOf = (id) => {
  const state = { position: [0, 0, 0], velocity: [0, 0, 0] };
  if (!system.stateAt(id, tdb, state)) throw new Error(`No place for ${id}`);
  return state.position;
};
const moon = placeOf('moon');
const turned = [...bodyToIcrf(bodyById('moon').rotation, tdb, [])];
const { mean } = bodyById('moon').radius;
/** The direction of a body as seen from the landing place, and how far away it is. */
function seen(id) {
  const from = placeOf(id).map((value, i) => value - moon[i]);
  const fixed = [0, 1, 2].map((i) => dot([turned[i], turned[i + 3], turned[i + 6]], from));
  const way = fixed.map((value, i) => value - mean * axes[2][i]);
  const range = Math.hypot(...way);
  const to = axes.map((axis) => dot(axis, way) / range);
  const height = (Math.asin(to[2]) * 180) / Math.PI;
  const turn = ((Math.atan2(to[0], to[1]) * 180) / Math.PI + 360) % 360;
  console.log(`${id}: ${height.toFixed(3)} degrees high, ${turn.toFixed(2)} from north over east`);
  return { to, half: Math.asin(bodyById(id).radius.mean / range) };
}

/** The heights on rings around the place, one direction after the other for each of them, km. */
function heights(around, rings) {
  const out = new Float32Array(around * rings);
  const { from, to } = SITE_GRID;
  for (let ring = 0; ring < rings; ring++) {
    const away = from * (to / from) ** (ring / (rings - 1));
    for (let i = 0; i < around; i++) {
      const turn = (2 * Math.PI * i) / around;
      out[ring * around + i] = heightAt(Math.sin(turn) * away, Math.cos(turn) * away);
    }
  }
  return out;
}

const { around, rings, light } = SITE_GRID;
writeFileSync(join(folder, 'grid.f32'), heights(around, rings));
writeFileSync(join(folder, 'fine.f32'), heights(light * FINER, light * FINER));
writeFileSync(
  join(folder, 'site.json'),
  JSON.stringify({
    ...SITE_GRID,
    radius: mean,
    finer: FINER,
    sun: seen('sun'),
    earth: seen('earth'),
  }),
);
await server.close();
