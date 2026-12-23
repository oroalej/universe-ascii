// Writes values of the app that the paths of the missions have to fit, for build_missions.py:
// where it has the moons of Saturn while Cassini was there, how the Moon was turned during Apollo 11,
// how the Earth was at each listed event and at the launch of Artemis II, where Huygens and Philae came down, and how
// the Earth, the Moon and Mars will be turned during the example flights of Starship. Run as `node tools/missions/app_values.mjs <folder>`.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

const MOONS = ['titan', 'rhea', 'iapetus', 'dione', 'tethys', 'enceladus', 'mimas'];
const TOUR = { first: 1630, last: 6468, step: 0.04 };
const MOON_STEP = 0.001;

const folder = process.argv[2];
const apollo = JSON.parse(readFileSync(new URL('apollo-11.json', import.meta.url), 'utf8'));
const artemis = JSON.parse(readFileSync(new URL('artemis-2.json', import.meta.url), 'utf8'));
const starship = JSON.parse(readFileSync(new URL('starship.json', import.meta.url), 'utf8'));
const landers = JSON.parse(readFileSync(new URL('landers.json', import.meta.url), 'utf8'));
const server = await createServer({ server: { middlewareMode: true }, logLevel: 'error' });
const load = (path) => server.ssrLoadModule(`/src/core/${path}`);
const { satelliteSources } = await load('ephemeris/satellites/index.ts');
const { utcMsToTdb } = await load('time/index.ts');
const { bodyToIcrf } = await load('orientation/index.ts');
const { bodyById } = await load('bodies/index.ts');
const { landingById, landingsOn } = await load('landings/index.ts');
const { groundPoint } = await load('orientation/index.ts');

const count = Math.round((TOUR.last - TOUR.first) / TOUR.step) + 1;
const values = new Float64Array(count * MOONS.length * 6);
const state = { position: [0, 0, 0], velocity: [0, 0, 0] };
let at = 0;
for (const moon of MOONS) {
  for (let i = 0; i < count; i++) {
    satelliteSources[moon].stateAt(TOUR.first + i * TOUR.step, state);
    values.set([...state.position, ...state.velocity], at);
    at += 6;
  }
}
writeFileSync(join(folder, 'saturn-moons.bin'), values);

const zero = utcMsToTdb(Date.parse(apollo.rangeZero));
const axes = (id, tdb) => [...bodyToIcrf(bodyById(id).rotation, tdb, [])];
const seconds = (get) => get.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
const moon = [];
for (let t = zero; t < zero + 9; t += MOON_STEP) moon.push(axes('moon', t));
// ICRF, from the centre of Saturn or of the comet.
const day = (utc) => utcMsToTdb(Date.parse(utc));
const turned = (id, tdb, [x, y, z]) => {
  const m = axes(id, tdb);
  return [0, 3, 6].map((i) => m[i] * x + m[i + 1] * y + m[i + 2] * z);
};
/** The middle of Philae, 1 m above the ground on its legs. */
const groundOf = ({ lat, lon, fromCentre }) => {
  const [a, b] = [lat, lon].map((degrees) => (degrees * Math.PI) / 180);
  return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)].map(
    (v) => v * (fromCentre + 0.001),
  );
};
const { huygens, philae } = landers;
const comet = 'churyumov-gerasimenko';
const arrival = day(huygens.arrived);
satelliteSources.titan.stateAt(arrival, state);
const titan = bodyById('titan').radius;
const ground = groundPoint(titan, landingById('huygens'));
const down = {
  huygens: {
    released: day(huygens.released),
    arrived: arrival,
    titan: { position: state.position, velocity: state.velocity, axes: axes('titan', arrival) },
    ground,
    altitude: huygens.altitude,
    fall: huygens.fall.map(([time, height]) => [day(time), height]),
  },
  philae: {
    released: day(philae.released),
    arrived: day(philae.arrived),
    place: turned(comet, day(philae.arrived), groundOf(philae)),
    stopped: day(philae.stopped),
    end: turned(comet, day(philae.stopped), groundOf(landingById('philae'))),
  },
};
/** Rows of a date and how a body is turned then, for so many days before and after a landing. */
const turning = (id, landing, before, after, step) =>
  Array.from({ length: Math.round((before + after) / step) + 1 }, (_, i) => {
    const tdb = day(landing) - before + i * step;
    return [tdb, ...axes(id, tdb)];
  });
const site = landingsOn('moon').find(({ id }) => id === 'apollo-11');
writeFileSync(
  join(folder, 'app.json'),
  JSON.stringify({
    tour: TOUR,
    zero,
    moon,
    moonStep: MOON_STEP,
    site: { lat: site.lat, lon: site.lon },
    down,
    artemis: { earth: axes('earth', day(artemis.liftoff)) },
    starship: {
      moon: {
        earth: turning('earth', starship.moon.touchdown, 9, 0.5, 0.05),
        moon: turning('moon', starship.moon.touchdown, 9, 0.5, 0.05),
      },
      mars: { mars: turning('mars', starship.mars.touchdown, 3, 3, 0.02) },
    },
    earth: apollo.earth.map(({ get }) => axes('earth', zero + seconds(get) / 86400)),
  }),
);
await server.close();
