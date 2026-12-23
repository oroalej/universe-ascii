import { Group, Vector3 } from 'three';
import {
  DRIFTING,
  earthBodyAxes,
  ECLIPSES,
  GATHERING,
  lapAt,
  MOLTEN,
  moonBodyAxes,
  type MoonView,
  NOW,
  shadowTip,
  shownSpin,
  turnedBack,
} from '@/app/moonStory.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { apply, identity, type Mat3, rotationZ } from '@/core/math/mat3.ts';
import { add, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { basins } from '@/core/moon/basins.ts';
import { BORN_AGO, EARTH_RADIUS, MOON_RADIUS } from '@/core/moon/drift.ts';
import { evidence, TABLE_RADIUS } from '@/core/moon/evidence.ts';
import { around } from '@/core/moon/record.ts';
import { birth, daysAt, moonStory, startOf } from '@/core/moon/story.ts';
import { smoothWay } from '@/core/stories/smoothWay.ts';
import { ramp } from '@/core/stories/stages.ts';
import { MapLines } from '@/scene/MapLines.ts';
import {
  Balls,
  cloudLayers,
  createBulge,
  createDust,
  createEjecta,
  createIncoming,
  Debris,
  GroundMap,
  loadBirth,
  YoungMoon,
  YoungWorld,
} from '@/scene/moonStoryParts.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { sphereFor } from '@/scene/spheres.ts';
import { levelOf, surfaceMap } from '@/scene/textures.ts';

const DISC = startOf('disc');
const CRUST = startOf('crust');
const BASINS = startOf('basins');
const LAVA = startOf('lava');
const THOUSAND = 1000;

/** Second of the story at a number of years after the collision. */
const after = (years: number): number => moonStory.secondsAt(daysAt(BORN_AGO - years));
const at = (ago: number): number => moonStory.secondsAt(daysAt(ago));

/** A value that passes smoothly through others at certain seconds of the story. */
const through = (points: readonly (readonly [seconds: number, value: number])[]) =>
  smoothWay(
    points.map(([seconds]) => seconds),
    points.map(([, value]) => value),
  );

/*
 * How the two worlds look at each second. What is known of it: rock vapour for some thousand years, a sea of magma
 * for about two million, then steam that rains out into an ocean (Zahnle et al. 2007). All shades are our choice.
 */
const EARTH = {
  /** Of its ground, thousands of kelvin. */
  warm: through([
    [GATHERING, 3],
    [MOLTEN, 2.5],
    [after(3000), 2.35],
    [after(3e5), 1.8],
    [after(2e6), 1.35],
    [after(9e6), 0.6],
  ]),
  vapour: through([
    [DISC - 5, 0],
    [DISC + 4, 0.8],
    [GATHERING + 4, 1],
    [after(700), 1],
    [after(4000), 0],
  ]),
  steam: through([
    [after(1500), 0],
    [after(1e5), 0.62],
    [after(3e6), 0.8],
    [at(4.35e9), 0.55],
    [at(3.8e9), 0.3],
    [NOW, 0.28],
  ]),
  sea: through([
    [after(2e6), 0],
    [after(1e7), 1],
  ]),
  land: through([
    [CRUST, 0.05],
    [DRIFTING, 0.35],
    [NOW, 1],
  ]),
  today: through([
    [NOW - 1, 0],
    [NOW + 7, 1],
  ]),
};
const MOON = {
  warm: through([
    [MOLTEN - 3, 2.5],
    [MOLTEN + 5, 2.15],
    [CRUST, 1.8],
    [BASINS, 1.5],
    [LAVA, 0.7],
  ]),
  skin: through([
    [MOLTEN - 3, 0.55],
    [MOLTEN + 6, 0.85],
    [CRUST, 1],
  ]),
  pale: through([
    [CRUST - 2.5, 0],
    [CRUST + 4, 0.55],
    [CRUST + 11, 0.94],
    [BASINS + 1, 1],
  ]),
  /** Craters from small rocks pile up all the while, until the ground looks as it does today. */
  known: through([
    [BASINS + 1, 0],
    [LAVA - 3, 0.6],
    [LAVA + 2, 1],
  ]),
};

/** The glow of what is seen fades within some hours after the second blow. */
const cooledAt = (hours: number): number => ramp(hours, 6.5, 12);

/** When each basin is struck, seconds of the story. */
export const STRUCK = basins.map(({ ago }) => at(ago));
const RAYS = { copernicus: at(0.8e9), tycho: at(0.108e9) };

/** Closer to the Earth than this, a loose heap of moon rock is torn apart, km: Kegerreis et al. 2022. */
export const ROCHE = 2.9 * EARTH_RADIUS;

const ORBIT_COLOR: Vec3 = [0.75, 0.78, 0.86];
const PAST_COLOR: Vec3 = [0.95, 0.68, 0.32];
/** Exaggerated: along the bulge and across it, in radii of the Earth. The real one is a metre high or less. */
export const BULGE = { along: 1.75, across: 1.12, ahead: 0.42 } as const;

/** Edges of a cone along x with its point at 0, from one x to another, and rings around it. */
function coneLines(from: number, to: number, rings: number, color: Vec3): MapLines {
  const positions: number[] = [];
  const point = (x: number, turn: number) =>
    positions.push(x, x * Math.cos(turn), x * Math.sin(turn));
  const line = (x: number, turn: number, x2: number, turn2: number) => {
    point(x, turn);
    point(x2, turn2);
  };
  const [edges, steps] = [12, 48];
  for (let k = 0; k < rings; k++) {
    const x = from + ((to - from) * k) / rings;
    const next = from + ((to - from) * (k + 1)) / rings;
    for (let i = 0; i < edges; i++) {
      const turn = (2 * Math.PI * i) / edges;
      line(x, turn, next, turn);
    }
    for (let i = 0; i < steps; i++)
      line(next, (2 * Math.PI * i) / steps, next, (2 * Math.PI * (i + 1)) / steps);
  }
  return new MapLines(positions, new Array<number>(positions.length / 3).fill(1), color);
}
/** A dashed line along x, from 0 to 1. */
function dashes(count: number, color: Vec3): MapLines {
  const ends = Array.from({ length: count }, (_, i) => [i / count, (i + 0.5) / count]).flat();
  return new MapLines(
    ends.flatMap((x) => [x, 0, 0]),
    ends.map(() => 1),
    color,
  );
}

/** The birth of the Moon, and everything that happened to it since. */
export class MoonStory extends SceneLayer {
  private readonly record = loadBirth();
  private ground: GroundMap | null = null;
  private readonly earth = new YoungWorld([0.34, 0.3, 0.28], 6.4);
  private readonly theia = new YoungWorld([0.44, 0.33, 0.27], 3.6);
  private readonly moon = new YoungMoon();
  private readonly debris = new Debris();
  private readonly balls = new Balls();
  private readonly clouds = cloudLayers();
  private readonly dust = createDust();
  private readonly ejecta = createEjecta();
  private readonly incoming = createIncoming();
  private readonly orbit = MapLines.circles([1], 256, ORBIT_COLOR);
  private readonly roche = MapLines.circles([1], 128, [1, 0.35, 0.2]);
  /** How far away the Moon was when old rocks were laid down. */
  private readonly past = evidence.map(() => MapLines.circles([1], 256, PAST_COLOR));
  private readonly bulge = createBulge();
  /** From the Earth to the Moon, and along the bulge. */
  private readonly pull = dashes(160, [0.85, 0.85, 0.9]);
  private readonly ahead = dashes(14, [0.3, 0.62, 1]);
  /** The full shadow of the Moon, and the half shadow around it. */
  private readonly umbra = coneLines(0.004, 1, 90, [0.5, 0.62, 1]);
  private readonly penumbra = coneLines(0.5, 1, 60, [0.62, 0.52, 0.38]);
  readonly object = new Group();

  constructor(simulation: Simulation) {
    super(simulation);
    const { moon, ejecta, incoming, object } = this;
    for (const points of [ejecta, incoming]) {
      const { uBasins, uSince } = moon.material.uniforms;
      Object.assign((points.material as typeof moon.material).uniforms, { uBasins, uSince });
    }
    const lines = [this.orbit, this.roche, ...this.past, this.pull, this.ahead];
    for (const line of [...lines, this.umbra, this.penumbra]) {
      handPlaced(line, 4);
      line.material.depthTest = true;
      object.add(line);
    }
    object.add(this.earth, this.theia, moon, this.bulge, this.debris.stream);
    object.add(this.debris.spray, this.debris.haze);
    object.add(this.balls.balls, this.balls.trails, ...this.clouds, this.dust);
    object.add(ejecta, incoming);
  }

  update({ camera }: FrameState): void {
    const { simulation, object } = this;
    const view = simulation.moonView;
    object.visible = view !== null;
    if (!view) return;
    const record = this.record();
    this.updateEarth(view);
    this.updateTheia(view);
    this.updateDebris(view);
    if (record) this.updateBalls(view);
    this.updateMoon(view);
    this.updateClouds(view);
    this.updateLines(view);
    const way = new Vector3(...view.sun).transformDirection(camera.matrixWorldInverse);
    this.balls.balls.material.set({ uSunView: way });
    this.debris.stream.material.set({ uSunView: way });
  }

  /** Radius of something on the screen, in samples of the picture. */
  private samples(radius: number, place_: Vec3, { markAngle }: MoonView): number {
    return (
      Math.max(1, radius / (markAngle * length(place_))) * this.simulation.views.samplesPerMark
    );
  }

  private updateEarth(view: MoonView): void {
    const { earth } = this;
    const { seconds, hours } = view;
    const record = this.record();
    const computed = record ? 1 - ramp(seconds, GATHERING + 1, GATHERING + 9) : 0;
    let axes = earthBodyAxes(view);
    if (record && computed > 0) {
      const { across, down } = record.head;
      this.ground ??= new GroundMap(across, down);
      const turned = this.ground.show(record, hours);
      if (seconds < GATHERING) axes = rotationZ(turned);
      earth.material.set({
        uSurface: this.ground,
        uNames: this.debris.patterns(record, hours),
      });
    } else if (seconds < GATHERING) {
      const { four, weights } = around([-1, 0, 2, birth.end], hours);
      axes = rotationZ(four.reduce((sum, k, i) => sum + weights[i] * [0, 0, 2.8, 12][k], 0));
    }
    const samples = this.samples(EARTH_RADIUS * view.swell, view.earth, view);
    earth.geometry = sphereFor(samples);
    place(earth, axes, THOUSAND * view.swell, view.earth);
    const vapour = EARTH.vapour(seconds);
    const sea = EARTH.sea(seconds);
    const { moon, sunAway, sunRadius } = shadowTip(view);
    const today = EARTH.today(seconds);
    earth.material.set({
      ...{
        uBent: computed,
        uComputed: computed,
        uRadius: 6.6 + (6.371 - 6.6) * ramp(seconds, GATHERING, MOLTEN + 5),
      },
      ...{
        uWarm: EARTH.warm(seconds),
        uCooled: cooledAt(hours),
        uVapour: vapour,
        uSteam: EARTH.steam(seconds),
      },
      ...{ uSea: sea, uLand: EARTH.land(seconds), uToday: today },
      ...{ uTime: seconds, uSun: view.sun, uSunRadius: sunRadius },
      uSunPosition: scale([0, 0, 0], view.sun, sunAway),
      uMoon: seconds > ECLIPSES ? [...moon, MOON_RADIUS] : [0, 0, 0, 0],
      uAir: vapour > 0.02 ? [1, 0.42, 0.14] : [0.4, 0.62, 1],
      uAirStrength: Math.max(0.75 * vapour, 0.7 * sea),
    });
    if (today > 0) {
      const map = surfaceMap('earth.webp');
      const clouds = surfaceMap('earth-clouds.webp');
      if (map) earth.material.set({ uMap: map.texture, uHasMap: true, uMapGain: map.gain });
      if (clouds) earth.material.set({ uCloudMap: clouds.texture, uHasCloudMap: true });
    }
  }

  private updateTheia(view: MoonView): void {
    const { theia } = this;
    const { hours, seconds } = view;
    theia.visible = hours < 0.03;
    if (!theia.visible) return;
    const spot = theiaSpot(hours);
    place(theia, identity(), THOUSAND, add([0, 0, 0], view.earth, spot));
    theia.material.set({
      uTime: seconds,
      uNamedAt: scale([0, 0, 0], theiaSpot(-0.1), 1 / THOUSAND),
      uSun: view.sun,
      uSunPosition: scale([0, 0, 0], view.sun, AU_KM),
    });
  }

  private updateDebris(view: MoonView): void {
    const { stream, spray, haze } = this.debris;
    const { hours, seconds } = view;
    const record = this.record();
    const there = record !== null && hours > record.head.moments[record.head.from];
    const strength = there ? 1 - ramp(seconds, GATHERING, GATHERING + 3.5) : 0;
    for (const part of [stream, spray, haze]) part.visible = strength > 0;
    if (!record || strength === 0) return;
    this.debris.show(record, hours);
    // While it fades it goes on around with the Earth.
    const axes = rotationZ(shownSpin(seconds) - shownSpin(Math.min(seconds, GATHERING)));
    const look = {
      uStrength: strength * ramp(hours, -0.12, -0.04),
      uOrigins: this.settings.origins ? 1 : 0,
      uCooled: cooledAt(hours),
    };
    const uThick = 1 - 0.45 * ramp(hours, 0.4, 1.2) - 0.53 * ramp(hours, 3, 10);
    for (const part of [stream, spray, haze]) place(part, axes, THOUSAND, view.earth);
    for (const points of [spray, haze]) points.material.set({ uSun: view.sun, uThick, ...look });
    stream.blobs.uVeil.value = Math.min(1, 1.3 * EARTH.vapour(seconds));
    stream.material.set({ uTime: seconds, ...look });
  }

  private updateBalls(view: MoonView): void {
    const { balls, trails } = this.balls;
    const { seconds, hours } = view;
    const strength =
      ramp(seconds, GATHERING - 0.02, GATHERING + 0.5) * (1 - ramp(seconds, MOLTEN, MOLTEN + 3));
    balls.visible = trails.visible = strength > 0 && this.record() !== null;
    if (!balls.visible) return;
    this.balls.show(this.record()!, Math.min(hours, birth.gathered));
    // What is left over goes on around the Earth with the Moon while it fades.
    const axes = rotationZ(turnedBack(seconds) + Math.max(0, view.lap - lapAt(MOLTEN)));
    place(balls, axes, THOUSAND, view.earth);
    place(trails, axes, THOUSAND, view.earth);
    balls.material.set({
      uStrength: strength,
      uWarm: 2.6 - 0.9 * ramp(seconds, GATHERING, MOLTEN),
    });
    // As far as a ball gets in a third of a day, or in a fifth of a second.
    const pace = moonStory.perSecond(seconds) * 24 * 0.12;
    trails.material.set({
      uTurn: (2 * Math.PI * Math.min(pace, 9)) / birth.moon.lap,
      uStrength: strength * ramp(seconds, GATHERING + 1, GATHERING + 4),
    });
  }

  private updateMoon(view: MoonView): void {
    const { moon, ejecta, incoming } = this;
    const { seconds, ago } = view;
    const record = this.record();
    const [x, y, z, size] = this.balls.moon;
    let spot = view.moon;
    let radius = MOON_RADIUS * view.swell;
    moon.visible = seconds > GATHERING && (seconds > MOLTEN - 1 || record !== null);
    if (moon.visible && record && size > 0 && seconds < MOLTEN + 3) {
      // From where the computed one is to the circle that the story goes on with.
      const share = ramp(seconds, MOLTEN - 1.5, MOLTEN + 1);
      const eased = share * share * (3 - 2 * share);
      const real = apply([0, 0, 0], rotationZ(turnedBack(seconds)), [x, y, z]);
      add(real, scale(real, real, THOUSAND), view.earth);
      if (seconds < MOLTEN)
        spot = real.map((value, k) => value + (view.moon[k] - value) * eased) as Vec3;
      radius =
        size * THOUSAND + (MOON_RADIUS - size * THOUSAND) * ramp(seconds, MOLTEN - 1, MOLTEN + 3);
    }
    ejecta.visible = incoming.visible = seconds > BASINS - 1 && seconds < LAVA + 4;
    if (!moon.visible) return;
    const axes = moonBodyAxes(view);
    const samples = this.samples(radius, spot, view);
    moon.geometry = sphereFor(samples);
    for (const object of [moon, ejecta, incoming]) place(object, axes, radius, spot);
    const { material } = moon;
    const map = surfaceMap('moon.webp');
    const relief = surfaceMap('moon-relief.webp');
    const past = surfaceMap('moon-past.webp');
    if (map && relief && past) {
      material.set({
        ...{ uMap: map.texture, uReliefMap: relief.texture, uPastMap: past.texture },
        ...{ uHasMaps: true, uMapLod: levelOf(map, samples) },
      });
    }
    const toEarth = normalize([0, 0, 0], add([0, 0, 0], view.earth, scale([0, 0, 0], spot, -1)));
    const near = Math.min(0.5, 9 * (EARTH_RADIUS / view.state.distance) ** 2);
    const glow =
      near * Math.max(0, 1 - EARTH.sea(seconds)) * Math.min(1, EARTH.warm(seconds) / 2.2);
    material.set({
      ...{ uAgo: ago / 1e9, uTime: seconds, uSun: view.sun },
      ...{ uWarm: MOON.warm(seconds), uSkin: MOON.skin(seconds), uPale: MOON.pale(seconds) },
      uKnown: MOON.known(seconds),
      uRays: [
        ramp(seconds, RAYS.copernicus, RAYS.copernicus + 0.4),
        ramp(seconds, RAYS.tycho, RAYS.tycho + 0.4),
      ],
      ...{ uEarthWay: toEarth, uEarthLight: [glow, 0.42 * glow, 0.16 * glow] },
    });
    material.uniforms.uToMoon.value.set(...transposed(axes));
    moon.strike(STRUCK.map((second) => seconds - second));
  }

  private updateClouds(view: MoonView): void {
    const { seconds, hours, lap } = view;
    const strength =
      ramp(hours, 7, 20) *
      (1 - ramp(seconds, GATHERING + 5, MOLTEN - 1)) *
      (this.record() ? 1 : 0.4);
    // The debris that the collision leaves goes around in real time, and is turned back after that.
    const covered = (2 * Math.PI * Math.min(hours, birth.gathered)) / 11.6;
    const cooled = ramp(seconds, GATHERING, MOLTEN);
    for (const cloud of this.clouds) {
      cloud.visible = strength > 0;
      if (!cloud.visible) continue;
      place(cloud, identity(), THOUSAND, view.earth);
      cloud.material.set({
        uStrength: 0.21 * strength,
        uWarm: 3.3 - 1.5 * cooled,
        uLap: seconds < GATHERING ? covered : lap,
        uEdges: [7.2, 44 - 14 * cooled],
      });
    }
    const { dust } = this;
    dust.visible = strength > 0;
    place(dust, identity(), THOUSAND, view.earth);
    dust.material.set({
      uStrength: strength * (1 - 0.6 * cooled),
      uWarm: 2.7 - 1.1 * cooled,
      uLap: seconds < GATHERING ? covered : lap,
      // The Moon sweeps up what is close to its orbit first.
      uSwept: 60 - 38 * cooled,
    });
  }

  private updateLines(view: MoonView): void {
    const { orbit, roche, past } = this;
    const { seconds, state, ago } = view;
    const { orbits } = this.settings.toggles;
    const out = ramp(this.simulation.rig.distance, 0.12 * state.distance, 0.8 * state.distance);
    orbit.visible = orbits && seconds > MOLTEN - 2 && out > 0;
    place(orbit, identity(), state.distance, view.earth);
    orbit.material.set({ uStrength: 0.45 * out * ramp(seconds, MOLTEN - 2, MOLTEN) });
    const near =
      ramp(seconds, GATHERING + 1, GATHERING + 3) * (1 - ramp(seconds, MOLTEN - 5, MOLTEN - 2));
    roche.visible = orbits && near > 0;
    place(roche, identity(), ROCHE, view.earth);
    roche.material.set({ uStrength: 0.8 * near });
    const wide =
      out * (1 - ramp(seconds, NOW + 1, NOW + 2.5)) * ramp(seconds, DRIFTING, DRIFTING + 4);
    past.forEach((circle, i) => {
      const { ago: then, away } = evidence[i];
      circle.visible = orbits && wide > 0 && ago < then;
      if (!circle.visible) return;
      place(circle, identity(), away[0] * TABLE_RADIUS, view.earth);
      const fresh = Math.max(0, 1 - (seconds - at(then)) / 2.5);
      circle.material.set({ uStrength: wide * (0.22 + 0.7 * fresh) });
    });

    this.updateTides(view);
    this.updateShadow(view);
  }

  private updateTides({ seconds, lap, earth, state }: MoonView): void {
    const { bulge, pull, ahead } = this;
    const strength = bulgeStrength(seconds);
    const { orbits } = this.settings.toggles;
    bulge.visible = pull.visible = ahead.visible = orbits && strength > 0;
    if (!bulge.visible) return;
    const swollen = (most: number) => EARTH_RADIUS * (1.02 + (most - 1.02) * strength);
    const wave = 1 + 0.012 * Math.sin(3 * seconds);
    const across = swollen(BULGE.across);
    const long = swollen(BULGE.along) * wave;
    place(bulge, rotationZ(lap + BULGE.ahead), [long, across, across], earth);
    bulge.material.set({ uStrength: strength });
    place(ahead, rotationZ(lap + BULGE.ahead), 1.7 * long, earth);
    place(pull, rotationZ(lap), state.distance, earth);
    ahead.material.set({ uStrength: 0.8 * strength });
    pull.material.set({ uStrength: 0.5 * strength });
  }

  private updateShadow(view: MoonView): void {
    const { umbra, penumbra } = this;
    const { seconds, lap, earth } = view;
    const strength = ramp(seconds, ECLIPSES + 0.5, ECLIPSES + 2.5);
    umbra.visible = penumbra.visible = this.settings.toggles.orbits && strength > 0;
    if (!umbra.visible) return;
    const along: Vec3 = [Math.cos(lap), Math.sin(lap), 0];
    const { tip, moon, apex } = shadowTip({ ...view, sun: along });
    const long = length(moon) - tip;
    const axes = rotationZ(lap);
    const at = (away: number) => add([0, 0, 0], earth, scale([0, 0, 0], along, away));
    place(umbra, axes, [long, MOON_RADIUS, MOON_RADIUS], at(tip));
    umbra.material.set({ uStrength: 0.85 * strength });
    // The half shadow gets wider on its way, and is followed to just behind the Earth.
    const far = apex + length(moon) + 3 * EARTH_RADIUS;
    const wide = (MOON_RADIUS * far) / apex;
    place(penumbra, axes, [-far, wide, wide], at(length(moon) + apex));
    penumbra.material.set({ uStrength: 0.3 * strength });
  }
}

/** How far the outline of the bulge has grown, 0 to 1. */
export const bulgeStrength = (seconds: number): number =>
  ramp(seconds, NOW + 14.5, NOW + 16.5) * (1 - ramp(seconds, ECLIPSES - 0.8, ECLIPSES + 0.8));

/** Follows a way that is known at a few hours, km from the Earth. */
const follow =
  (way: readonly (readonly number[])[]) =>
  (hours: number): Vec3 => {
    const times = way.map(([time]) => time);
    const { four, weights } = around(times, hours);
    return [1, 2, 3].map((axis) =>
      four.reduce((sum, i, k) => sum + weights[k] * way[i][axis], 0),
    ) as Vec3;
  };
/** Where Theia is before it falls apart, and after that the largest clump of what missed the Earth. */
export const theiaSpot = follow(birth.theiaWay);
export const clumpSpot = follow(birth.clumpWay);

const transposed = ([a, b, c, d, e, f, g, h, i]: Mat3): Mat3 => [a, d, g, b, e, h, c, f, i];
