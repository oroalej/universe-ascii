import { Group } from 'three';
import { type CraftView, PADS, relativeTo } from '@/app/MissionFlight.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { dot, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import type { Mission } from '@/core/missions/index.ts';
import { PAD_HEIGHT } from '@/core/missions/launchPad.ts';
import {
  type AddPuff,
  ARTEMIS,
  type Climb,
  fallingIce,
  flameAt,
  rotorWash,
  SATURN,
  type Shade,
  splashMist,
  vapour,
} from '@/core/missions/smoke.ts';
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
const MOST = 600;
/** How the Sun and the sky light it. */
type Light = Readonly<Record<'sun' | 'sunlight' | 'skylight', Readonly<Vec3>>>;

/** What the flames shed on the smoke around them. */
const FIRELIGHT: Readonly<Vec3> = [1, 0.62, 0.3];
/** The climb is worked out once for so many moments, seconds. */
const CLIMB = { from: 0.65, every: 0.5, until: 170 };

/** Whatever billows, sprays or crumbles around the craft of a mission. */
export class MissionSmoke extends SceneLayer {
  readonly object = new Group();
  private readonly puffs = new Puffs(MOST);
  private climb: { revision: number; at: Climb } | null = null;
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
      skylight: scale([0, 0, 0], [0.32, 0.36, 0.43], 0.35 + 0.65 * day + 1.2 * dawn),
    };
    for (const view of flight.list) {
      if (!view.available || !view.axes) continue;
      if (PADS.has(view.look)) this.launch(mission.story, view, t, light);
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
    const { mission, flight } = this.simulation;
    const { tdb } = mission;
    const stands = flight.list.find(({ available, craft: { rest } }) => {
      return available && rest && !rest.aloft && tdb >= rest.from && tdb < rest.to;
    });
    if (!stands) return 1e9;
    return (PADS.has(stands.look) ? PAD_HEIGHT * 1e-3 : 0) - dot(stands.local, up);
  }

  private launch(story: Mission, tower: CraftView, t: number, light: Light): void {
    const add = this.adderFor(tower);
    const start = tower.look === 'launch-tower' ? SATURN : ARTEMIS;
    vapour(t, start, add);
    const climb = this.climbOf(story, tower);
    if (climb) fallingIce(t, climb, start, add);
    const flame = climb && flameAt(t, climb, start);
    this.clouds.show(t, tower, { start, climb, flame }, { ...light, firelight: FIRELIGHT });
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
    if (this.climb?.revision === store.revision) return this.climb.at;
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
    this.climb = { revision: store.revision, at };
    return at;
  }
}
