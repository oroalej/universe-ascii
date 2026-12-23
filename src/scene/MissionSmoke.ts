import { Group } from 'three';
import { type CraftView, PADS, relativeTo } from '@/app/MissionFlight.ts';
import { uprightOn } from '@/app/starshipAttitude.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { groundRadius } from '@/core/bodies/shape.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import {
  addScaled,
  cross,
  dot,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { type CraftLook, type Mission, standsAt } from '@/core/missions/index.ts';
import type { Rest } from '@/core/missions/Mission.ts';
import { PAD_HEIGHT } from '@/core/missions/launchPad.ts';
import {
  type AddPuff,
  ARTEMIS,
  type Climb,
  type Clouds,
  fallingIce,
  type Flame,
  flameAt,
  launchClouds,
  rotorWash,
  SATURN,
  type Shade,
  splashMist,
  type Start,
  vapour,
} from '@/core/missions/smoke.ts';
import { LAUNCH, MARS_LANDING, MIDDLE, STARSHIP, TOWER } from '@/core/missions/starship.ts';
import {
  deluge,
  DUST,
  marsDust,
  STARSHIP_CLOUDS,
  STARSHIP_START,
  venting,
} from '@/core/missions/starshipSmoke.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { ramp } from '@/core/stories/stages.ts';
import { Puffs } from '@/scene/Puffs.ts';
import { SmokeVolume } from '@/scene/SmokeVolume.ts';
import { Splashdown } from '@/scene/Splashdown.ts';
import { stirredSea } from '@/scene/stirredSea.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

const TONES: Readonly<Record<Shade, Readonly<Vec3>>> = {
  steam: [0.95, 0.95, 0.96],
  ice: [1, 1, 1],
  spray: [0.86, 0.93, 0.98],
};

/** Enough for the launch pad, where most of them are in view. */
const MOST = 900;
/** How the Sun and the sky light it. */
type Light = Readonly<Record<'sun' | 'sunlight' | 'skylight', Readonly<Vec3>>>;

/** What the flames shed on the smoke around them: that of a Saturn V, and that of methane. */
const FIRELIGHT: Readonly<Vec3> = [1, 0.62, 0.3];
const METHANE_LIGHT: Readonly<Vec3> = [1, 0.7, 0.62];
/** Light from the sky, which is dusty on Mars. */
const SKIES: Readonly<Record<string, Readonly<Vec3>>> = {
  earth: [0.32, 0.36, 0.43],
  mars: [0.4, 0.31, 0.23],
};

interface Launch {
  start: Start;
  clouds: Clouds;
  firelight: Readonly<Vec3>;
}
/** How the rockets that leave from each pad make their clouds. */
const LAUNCHES: Partial<Record<CraftLook, Launch>> = {
  'launch-tower': { start: SATURN, clouds: launchClouds(SATURN), firelight: FIRELIGHT },
  'mobile-launcher': { start: ARTEMIS, clouds: launchClouds(ARTEMIS), firelight: FIRELIGHT },
  'starship-tower': {
    ...{ start: STARSHIP_START, clouds: STARSHIP_CLOUDS, firelight: METHANE_LIGHT },
  },
};
/** Heights of a ship that lands on Mars are worked out once for so many moments, seconds. */
const DESCENT_EVERY = 0.5;
/** The climb is worked out once for so many moments, seconds. */
const CLIMB = { from: 0.65, every: 0.5, until: 170 };

const onGround = (rest: Rest | undefined): boolean => rest !== undefined && !rest.aloft;

/** Whatever billows, sprays or crumbles around the craft of a mission. */
export class MissionSmoke extends SceneLayer {
  readonly object = new Group();
  private readonly puffs = new Puffs(MOST);
  private climb: { revision: number; story: string; at: Climb } | null = null;
  private descent: { from: number; clouds: Clouds } | null = null;
  /** How far the ground is below the camera, km, where dust flies over it. */
  private dusty: number | null = null;
  private readonly clouds = new SmokeVolume();
  private readonly splash = new Splashdown();

  constructor(...args: ConstructorParameters<typeof SceneLayer>) {
    super(...args);
    this.object.add(this.puffs.object, this.clouds.object, this.splash.object);
  }

  update({ elapsed }: FrameState): void {
    const { simulation, puffs, clouds, splash } = this;
    const { mission, flight, views } = simulation;
    puffs.clear();
    clouds.hide();
    splash.hide();
    this.dusty = null;
    const sun = views.get('sun');
    const near = views.get(mission.stage.center);
    const main = flight.whole(mission.stage.craft);
    if (!mission.active || !sun || !near?.available || !main?.available) {
      puffs.object.visible = false;
      return;
    }
    const t = (mission.tdb - mission.story.launch) * SECONDS_PER_DAY;
    const up = normalize([0, 0, 0], sub([0, 0, 0], main.position, near.position));
    const toSun = normalize([0, 0, 0], sub([0, 0, 0], sun.position, near.position));
    const high = dot(up, toSun);
    const day = ramp(high, -0.03, 0.2);
    const dawn = ramp(high, -0.2, -0.05) * (1 - ramp(high, 0, 0.12));
    const light = {
      sun: toSun,
      sunlight: [0.98 * day, (0.6 + 0.34 * day) * day, (0.4 + 0.48 * day) * day] as const,
      skylight: scale(
        [0, 0, 0],
        SKIES[mission.stage.center] ?? SKIES.earth,
        0.35 + 0.65 * day + 1.2 * dawn,
      ),
    };
    for (const view of flight.list) {
      if (!view.available || !view.axes) continue;
      if (PADS.has(view.look)) this.launch(mission.story, view, t, light);
      if (view.look === 'starship-landing') this.dust(view, view.age, light);
      if (view.look === 'starship-landed')
        this.dust(view, MARS_LANDING.touchdown + view.age, light);
    }
    const sea = stirredSea(simulation, elapsed);
    if (sea) {
      const add = this.adderFor(sea.view);
      splashMist(sea.age, add);
      for (const helicopter of sea.helicopters) rotorWash(elapsed, helicopter, add);
      splash.show(sea, elapsed, light);
    }
    puffs.show({ ...light, up, ground: this.groundBelow(up) });
  }

  /** How far the ground is below the camera, km, if something stands on it. */
  private groundBelow(up: Readonly<Vec3>): number {
    if (this.dusty !== null) return this.dusty;
    const { mission, flight } = this.simulation;
    const { tdb } = mission;
    const stands = flight.list.find(
      ({ available, craft }) => available && onGround(standsAt(craft, tdb)),
    );
    if (!stands) return 1e9;
    // The older pads are raised, and the place of the tower of Starship is on the ground.
    const raised = PADS.has(stands.look) && stands.look !== 'starship-tower' ? PAD_HEIGHT : 0;
    return raised * 1e-3 - dot(stands.local, up);
  }

  private launch(story: Mission, tower: CraftView, t: number, light: Light): void {
    const { start, clouds, firelight } = LAUNCHES[tower.look]!;
    const add = this.adderFor(tower);
    vapour(t, start, add);
    const climb = this.climbOf(story, tower);
    if (climb) fallingIce(t, climb, start, add);
    let flame = climb && flameAt(t, climb, start);
    if (start === STARSHIP_START) {
      deluge(t, add);
      venting(t, add);
      if (t > LAUNCH.landingBurn[0] && t < LAUNCH.landingBurn[1]) flame = this.boosterFlame(tower);
    }
    this.clouds.show(t, tower, { start, clouds, climb, flame }, { ...light, firelight });
  }

  /** The flame of the booster when it comes back to the tower. */
  private boosterFlame(tower: CraftView): Flame | null {
    const booster = this.simulation.flight.list.find(({ look }) => look === 'super-heavy-landing');
    if (!booster?.available) return null;
    const at = sub([0, 0, 0], booster.local, tower.local);
    const [up, east, north] = applyTranspose(at, tower.axes!, at).map((value) => 1000 * value);
    const end = up - MIDDLE.booster;
    const below: Vec3 = [Math.max(TOWER.mount - 9, end - 45), east, north];
    return { from: [end, east, north], to: below, wide: [3, 6], strength: 0.7 };
  }

  /** The dust below a ship that lands on Mars, some s after its engines lit. */
  private dust(view: CraftView, t: number, light: Light): void {
    const { simulation } = this;
    const { center } = simulation.mission.stage;
    const own = relativeTo(simulation, view, center);
    if (t < MARS_LANDING.touchdown - DUST.before || t > DUST.settles || !own) return;
    const { up, north } = uprightOn(simulation, center, own.position);
    const east = cross([0, 0, 0], north, up);
    const height = this.heightOf(center, own.position, simulation.snapshot.tdb);
    const local = addScaled([0, 0, 0], view.local, up, -height);
    this.dusty = -dot(local, up);
    const axes = [0, 1, 2].flatMap((k) => [up[k], east[k], north[k]]) as unknown as Mat3;
    const clouds = this.descentOf(view, simulation.snapshot.tdb - t / SECONDS_PER_DAY);
    const engines = 1000 * height - STARSHIP.ship / 2;
    const flame: Flame | null =
      t < MARS_LANDING.touchdown
        ? {
            from: [engines, 0, 0],
            to: [Math.max(0, engines - 34), 0, 0],
            wide: [2, 4],
            strength: 0.6,
          }
        : null;
    this.clouds.show(
      t,
      { local, axes },
      { start: null, clouds, climb: null, flame },
      { ...light, firelight: METHANE_LIGHT },
    );
  }

  /** Above the flattened ground, km. */
  private heightOf(center: string, position: Readonly<Vec3>, tdb: number): number {
    const body = bodyById(center)!;
    const place = applyTranspose([0, 0, 0], bodyAxes(body, tdb), position);
    return length(place) - groundRadius(body.radius, place);
  }

  /** The dust of a landing, which follows from how high the engines were up to the touchdown. */
  private descentOf({ craft: { id } }: CraftView, lit: number): Clouds {
    const { store, mission } = this.simulation;
    const from = Math.round(lit * SECONDS_PER_DAY);
    if (this.descent?.from === from) return this.descent.clouds;
    const { center } = mission.stage;
    const down = lit + MARS_LANDING.touchdown / SECONDS_PER_DAY;
    const leg = store
      .flight(mission.story.id, id)
      .find(({ track, center: around }) => around === center && down - 1e-4 >= track.start);
    const state = createState();
    const heights: number[] = [];
    for (let before: number = DUST.before; before >= 0; before -= DESCENT_EVERY) {
      const tdb = Math.min(down - before / SECONDS_PER_DAY, leg?.track.end ?? 0);
      const known = leg?.track.stateAt(tdb, state);
      const place = apply([0, 0, 0], ICRF_TO_ECLIPTIC, state.position);
      // Without a path, as if it slowed down evenly.
      heights.push(known ? 1000 * this.heightOf(center, place, tdb) : 2 * before ** 2);
    }
    const last = heights[heights.length - 1];
    const clouds = marsDust((when) => {
      const place = (when - MARS_LANDING.touchdown + DUST.before) / DESCENT_EVERY;
      const i = Math.min(heights.length - 2, Math.max(0, Math.floor(place)));
      return heights[i] + (heights[i + 1] - heights[i]) * Math.min(1, place - i) - last;
    });
    this.descent = { from, clouds };
    return clouds;
  }

  /** Puts balls next to a craft, on its axes, m. */
  private adderFor({ local, axes }: CraftView): AddPuff {
    const place: Vec3 = [0, 0, 0];
    const from: Vec3 = [0, 0, 0];
    return (id, x, y, z, { radius, density, mist = false, shade = 'steam' }) => {
      from[0] = x * 1e-3;
      from[1] = y * 1e-3;
      from[2] = z * 1e-3;
      apply(place, axes!, from);
      for (let k = 0; k < 3; k++) place[k] += local[k];
      this.puffs.add(place, radius * 1e-3, {
        density,
        mist,
        seed: id * 0.7548,
        tone: TONES[shade],
      });
    };
  }

  /** Where the rocket was at each moment of its climb, as seen from the launch pad. */
  private climbOf(story: Mission, tower: CraftView): Climb | null {
    const { store, snapshot } = this.simulation;
    const { climb } = this;
    if (climb?.revision === store.revision && climb.story === story.id) return climb.at;
    const earth = bodyById('earth')!;
    const pad = relativeTo(this.simulation, tower, 'earth');
    if (!pad) return null;
    // On the axes of the turning Earth, where the pad stays where it is.
    const axes = bodyAxes(earth, snapshot.tdb);
    const foot = applyTranspose([0, 0, 0], axes, pad.position);
    const inside = [0, 1, 2].map((k) => {
      const column = [tower.axes![k], tower.axes![k + 3], tower.axes![k + 6]] as const;
      return applyTranspose([0, 0, 0], axes, column);
    });
    const site = [0, 1, 2].flatMap((row) => inside.map((column) => column[row])) as unknown as Mat3;
    const track = store.flight(story.id, story.craft[0].id)[0]?.track;
    if (!track) return null;
    const state = createState();
    const places: Vec3[] = [];
    for (let t = CLIMB.from; t <= CLIMB.until; t += CLIMB.every) {
      const tdb = story.launch + t / SECONDS_PER_DAY;
      if (!track.stateAt(tdb, state)) return null;
      const at = apply([0, 0, 0], ICRF_TO_ECLIPTIC, state.position);
      applyTranspose(at, bodyAxes(earth, tdb), at);
      sub(at, at, foot);
      places.push(scale(at, applyTranspose(at, site, at), 1000));
    }
    const at: Climb = (t) => {
      const place = Math.max(0, (t - CLIMB.from) / CLIMB.every);
      const i = Math.min(places.length - 2, Math.floor(place));
      const [a, b] = [places[i], places[i + 1]];
      const share = Math.min(1, place - i);
      const velocity = scale([0, 0, 0], sub([0, 0, 0], b, a), place === 0 ? 0 : 1 / CLIMB.every);
      return { place: a.map((value, k) => value + (b[k] - value) * share) as Vec3, velocity };
    };
    this.climb = { revision: store.revision, story: story.id, at };
    return at;
  }
}
