import {
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Line,
  Mesh,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { apexPlace } from '@/app/apophis.ts';
import type { ApophisMark } from '@/app/ApophisTime.ts';
import { type ApophisPath, apophisPath } from '@/app/apophisPath.ts';
import { magnitudeFrom } from '@/core/apophis/brightness.ts';
import { CITIES, DARK, seenFromCity } from '@/core/apophis/cities.ts';
import { APEX_PATH, apexAt, RAMSES_KM, ramsesFrom } from '@/core/apophis/escorts.ts';
import {
  EARTH_AXIS,
  EARTH_KM,
  FLYBY,
  GPS,
  passing,
  TV_SATELLITES_KM,
} from '@/core/apophis/flyby.ts';
import {
  ACROSS,
  ALONG,
  besideOf,
  CAPTURE_KM,
  cloudAt,
  findingAt,
  KNOWN,
  pathScores,
  REAL,
  RELIEF,
} from '@/core/apophis/scare.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { TumblingRotation } from '@/core/bodies/types.ts';
import { DEG, TAU } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, identity, type Mat3 } from '@/core/math/mat3.ts';
import {
  add,
  addScaled,
  cross,
  distance,
  dot,
  length,
  lerp,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { tumblingOf } from '@/core/orientation/tumbling.ts';
import type { OsculatingOrbit } from '@/core/physics/orbit.ts';
import { indexAt, ramp } from '@/core/stories/stages.ts';
import {
  possibleFragment,
  possibleVertex,
  seenFragment,
  seenVertex,
} from '@/render/shaders/apophis.ts';
import { spacecraftFragment, spacecraftVertex } from '@/render/shaders/spacecraft.ts';
import { osirisApex, ramses } from '@/scene/apophisCraft.ts';
import { apophisLook, type ApophisLook } from '@/scene/apophisLook.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { Strokes } from '@/scene/parts/Strokes.ts';
import type { SpacecraftGeometry } from '@/scene/spacecraftModels.ts';
import { unitSphere } from '@/scene/spheres.ts';

const GOLD: Readonly<Vec3> = [1, 0.8, 0.36];
const WHITE: Readonly<Vec3> = [0.85, 0.88, 0.95];
const STEEL: Readonly<Vec3> = [0.3, 0.42, 0.62];
const BLUE: Readonly<Vec3> = [0.35, 0.62, 1];
const GREY: Readonly<Vec3> = [0.62, 0.56, 0.5];
const TEAL: Readonly<Vec3> = [0.25, 0.85, 0.8];
const GREEN: Readonly<Vec3> = [0.45, 0.9, 0.5];
const RED: Readonly<Vec3> = [1, 0.22, 0.14];
const VIOLET: Readonly<Vec3> = [0.75, 0.55, 1];

const body = bodyById('apophis')!;
const tumbling = body.rotation as TumblingRotation;
const HOUR = 1 / 24;

/** One path for each, so that 1 of 5,000 is one line. */
const PATHS = 5000;
const POINTS = 44;

/** All paths that still fitted the measurements. */
class PossiblePaths extends Line<InstancedBufferGeometry, ReturnType<typeof possibleMaterial>> {
  constructor() {
    const geometry = new InstancedBufferGeometry();
    const along = Array.from({ length: POINTS }, (_, i) => [(2 * i) / (POINTS - 1) - 1, 0, 0]);
    geometry.setAttribute(
      'position',
      geometryOf({ position: [along.flat(), 3] }).getAttribute('position'),
    );
    geometry.setAttribute('aScore', new InstancedBufferAttribute(pathScores(PATHS), 2));
    geometry.instanceCount = PATHS;
    super(geometry, possibleMaterial());
    alwaysDrawn(this, 1);
  }
}
const possibleMaterial = () =>
  new GlowMaterial({
    vertexShader: possibleVertex,
    fragmentShader: possibleFragment,
    uniforms: {
      uEarth: new Vector3(),
      uInwards: new Vector3(...passing.inwards),
      uAlong: new Vector3(...ALONG),
      uAcross: new Vector3(...ACROSS),
      uCloud: new Vector4(),
      uPull: new Vector3(passing.gm / passing.speed ** 2, EARTH_KM, CAPTURE_KM),
      ...{ uReach: new Vector2(2.6e6, 3e4), uFlow: 0, uPacked: 1, uStrength: new Vector2() },
      ...{ uColor: new Vector3(0.42, 0.6, 0.95), uHitColor: new Vector3(...RED) },
    },
  });

const seenMaterial = () =>
  new GlowMaterial({
    vertexShader: seenVertex,
    fragmentShader: seenFragment,
    uniforms: {
      ...{ uTarget: new Vector3(), uSun: new Vector3(), uColor: new Vector3(0.3, 0.95, 0.75) },
      uDark: new Vector2(Math.sin(DARK.from * DEG), Math.sin(DARK.full * DEG)),
      uStrength: 1,
    },
  });

/** A probe next to Apophis, whose solar panels face the Sun. */
class Probe extends Group {
  private readonly hull = new SceneMaterial({
    vertexShader: spacecraftVertex,
    fragmentShader: spacecraftFragment,
    vertexColors: true,
    uniforms: {
      ...{ uSun: new Vector3(), uUp: new Vector3(), uSunlight: 1, uEarthlight: 0 },
      ...{ uFill: 0.16, uPresence: 1 },
    },
  });
  private readonly wings: Mesh;

  constructor({ hull, panels }: SpacecraftGeometry) {
    super();
    handPlaced(this);
    this.wings = alwaysDrawn(new Mesh(panels!, this.hull));
    this.add(alwaysDrawn(new Mesh(hull, this.hull)), this.wings);
  }

  /** @param at from the camera, km, and `away` from the asteroid */
  show(at: Readonly<Vec3>, away: Readonly<Vec3>, toSun: Readonly<Vec3>): void {
    // The panels turn about an axis that is square to the way to the Sun.
    const y = normalize([0, 0, 0], cross([0, 0, 0], away, toSun));
    const x = cross([0, 0, 0], y, away);
    const axes: Mat3 = [x[0], y[0], away[0], x[1], y[1], away[1], x[2], y[2], away[2]];
    place(this, axes, 1e-3, at);
    const sun = applyTranspose([0, 0, 0], axes, toSun);
    this.wings.rotation.y = Math.atan2(sun[0], sun[2]);
    this.hull.set({ uSun: toSun });
  }
}

/** Half the width of the Eiffel Tower at some heights, metres. */
const TOWER = [
  ...([
    [0, 62.5],
    [28, 45],
    [57, 33.5],
    [86, 25],
    [116, 18.5],
    [156, 12],
  ] as const),
  ...([
    [196, 8.4],
    [236, 6],
    [276, 4.6],
    [300, 2.6],
    [330, 0],
  ] as const),
] as const;
const FLOORS = [57, 116, 276];

/** What the story draws. It takes a while to build, so nobody has to wait for it who never opens the story. */
const build = () => ({
  strokes: new Strokes({ thin: 9000, wide: 3000 }),
  possible: new PossiblePaths(),
  seen: handPlaced(new Mesh(unitSphere, seenMaterial()), 2),
  ramses: new Probe(ramses()),
  apex: new Probe(osirisApex()),
});

/** Steps in one swing of its axis. */
const TRAIL_STEPS = 60;
/** Where its short axis has pointed. Places in between are kept, because working one out takes a while. */
class AxisTrail {
  private readonly kept = new Map<number, Vec3>();

  /** From one date to another: dates and unit vectors. */
  between(first: number, last: number): { date: number; way: Vec3 }[] {
    const spin = tumblingOf(tumbling);
    const each = spin.before.swingDays / TRAIL_STEPS;
    const pointing = (date: number): Vec3 => {
      const { axes } = spin.at(date);
      return [axes[2], axes[5], axes[8]];
    };
    const trail = [{ date: first, way: pointing(first) }];
    for (let i = Math.floor(first / each) + 1; i * each < last; i++) {
      let way = this.kept.get(i);
      if (!way) this.kept.set(i, (way = pointing(i * each)));
      trail.push({ date: i * each, way });
    }
    trail.push({ date: last, way: pointing(last) });
    return trail;
  }
}

/** The planned path of OSIRIS-APEX past the Earth, closer together around the time when it passes. */
const apexLine = (() => {
  let line: { tdb: number; place: Vec3 }[] | null = null;
  return () =>
    (line ??= Array.from({ length: 161 }, (_, i) => {
      const share = (2 * i) / 160 - 1;
      const date = APEX_PATH.closest + 3.6 * (0.03 * share + 0.97 * share ** 3);
      const tdb = Math.max(APEX_PATH.from + 0.02, Math.min(APEX_PATH.to, date));
      return { tdb, place: apexAt(tdb)! };
    }));
})();

/** Everything around Apophis that its story needs: paths, rings, satellites, probes and scales. */
export class Apophis extends SceneLayer {
  readonly object = new Group();
  /** Null until the story is opened for the first time. */
  private parts: ReturnType<typeof build> | null = null;
  private readonly trail = new AxisTrail();
  private flow = 0;

  update({ size, delta }: FrameState): void {
    const { simulation, object } = this;
    const { apophis, views } = simulation;
    const [own, earth, sun] = ['apophis', 'earth', 'sun'].map((id) => views.get(id));
    object.visible = apophis.active && !!own?.available && !!earth?.available && !!sun?.available;
    apophis.marks.length = 0;
    if (!object.visible || !own || !earth || !sun) return;
    if (!this.parts) object.add(...Object.values((this.parts = build())));
    const { strokes } = this;
    if (apophis.playing) this.flow = (this.flow + 0.22 * delta) % 1;
    const look = apophisLook(apophis.seconds);
    const scene: Scene = {
      ...{ look, own, earth, sun, tdb: simulation.snapshot.tdb },
      days: simulation.snapshot.tdb - FLYBY.closest,
      path: apophisPath(simulation),
      since: apophis.place.since,
      near: length(own.local),
    };
    strokes.begin((2 * Math.tan((FIELD_OF_VIEW * DEG) / 2)) / size.height);
    this.showTower(scene);
    this.showSpin(scene);
    this.showOrbits(scene);
    this.showWay(scene);
    this.showPossible(scene);
    this.showPath(scene);
    this.showRings(scene);
    this.showSatellites(scene);
    this.showSeen(scene);
    this.showProbes(scene);
    strokes.finish();
  }

  private get strokes(): Strokes {
    return this.parts!.strokes;
  }

  private mark(
    id: string,
    at: Readonly<Vec3>,
    text: string,
    more: Partial<ApophisMark> = {},
  ): void {
    this.simulation.apophis.marks.push({ id, at: [...at], text, ...more });
  }

  /** The Eiffel Tower next to it, for size. */
  private showTower({ look, own }: Scene): void {
    const { view } = this.simulation.apophis;
    if (look.tower <= 0 || !view) return;
    const { axes } = view;
    const [right, up] = [1, 2].map((i): Vec3 => [axes[i], axes[3 + i], axes[6 + i]]);
    const toUs: Vec3 = [axes[0], axes[3], axes[6]];
    const at = (x: number, y: number, z: number): Vec3 => {
      const turned = [0.86 * x - 0.5 * z, 0.5 * x + 0.86 * z];
      const out = addScaled([0, 0, 0], own.local, right, -0.545 + turned[0] / 1000);
      addScaled(out, out, up, (y - 165) / 1000);
      return addScaled(out, out, toUs, turned[1] / 1000);
    };
    const stroke = { color: GOLD, light: 0.75 * look.tower, width: 1.5 };
    const thin = { color: GOLD, light: 0.42 * look.tower };
    for (const [x, z] of [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ]) {
      this.strokes.through(
        TOWER.map(([y, half]) => at(x * half, y, z * half)),
        stroke,
      );
      // The lattice between two legs.
      const [nextX, nextZ] = [-z, x];
      const zigzag = TOWER.slice(0, -1).map(([y, half], i) =>
        i % 2 ? at(nextX * half, y, nextZ * half) : at(x * half, y, z * half),
      );
      this.strokes.through(zigzag, thin);
      for (const floor of FLOORS) {
        const [, half] = TOWER.find(([y]) => y === floor)!;
        const wide = half + 3;
        this.strokes.through(
          [at(x * wide, floor, z * wide), at(nextX * wide, floor, nextZ * wide)],
          stroke,
        );
      }
    }
    this.mark('tower', at(0, -22, 0), 'Eiffel Tower, 330 m', { center: true });
  }

  /** The axis that it swings around, and where its short axis has pointed in the last swing. */
  private showSpin({ look, own, tdb }: Scene): void {
    if (look.spin <= 0) return;
    const { before, after } = tumblingOf(tumbling);
    const { strokes, trail } = this;
    const from = (way: Readonly<Vec3>, km: number): Vec3 =>
      addScaled([0, 0, 0], own.local, way, km);
    /** Its way from one date to another, brighter towards the end. Returns where the axis points then. */
    const trace = (first: number, last: number, color: Readonly<Vec3>, light: number): Vec3 => {
      const points = trail.between(first, last);
      const share = (i: number) => (points[i].date - first) / (last - first);
      strokes.through(
        points.map(({ way }) => from(way, 0.4)),
        { color, light: (i) => light * (0.12 + 0.88 * share(i) ** 2) },
      );
      return points[points.length - 1].way;
    };
    /** Its short axis. The name is farther in than the tip, so that the time bar does not cover it. */
    const showAxis = (way: Readonly<Vec3>, color: Readonly<Vec3>) => {
      const line = [from(way, 0.17), from(way, 0.4)];
      strokes.through(line, { color, light: 0.8 * look.spin, width: 1.5 });
      this.mark('axis-own', from(way, 0.32), 'Its short axis', { by: [12, 0] });
    };
    const swing = before.swingDays;
    const changed = tdb > FLYBY.closest;
    if (!changed) {
      showAxis(trace(tdb - swing, tdb, TEAL, look.spin), TEAL);
      strokes.arrow(from(before.pole, -0.42), from(before.pole, 0.5), {
        ...{ color: WHITE, light: 0.7 * look.spin, width: 1.5 },
      });
      this.mark('axis-pole', from(before.pole, -0.42), 'It swings around this', { by: [12, 8] });
      return;
    }
    if (!after) return;
    trace(FLYBY.closest - swing, FLYBY.closest, STEEL, 0.9 * look.spin);
    // The nearer end is pulled harder.
    showAxis(trace(FLYBY.closest, tdb, GOLD, 1.1 * look.changed), GOLD);
    strokes.arrow(from(before.pole, -0.42), from(before.pole, 0.5), {
      ...{ color: STEEL, light: look.spin, width: 1.5 },
    });
    strokes.arrow(from(after.pole, -0.42), from(after.pole, 0.5), {
      ...{ color: GOLD, light: look.changed, width: 1.8 },
    });
    if (look.changed > 0.5) {
      // Both point down, and up there the names have room.
      this.mark('axis-new', from(after.pole, -0.42), 'Axis after', { by: [12, 0] });
      this.mark('axis-pole', from(before.pole, -0.42), 'Axis before', { by: [-104, 0] });
    }
  }

  /** Its way around the Sun close to it, while the camera flies from there to the whole orbit or back. */
  private showWay({ look, own, near }: Scene): void {
    const { snapshot } = this.simulation;
    const [body, sun] = [snapshot.get('apophis'), snapshot.get('sun')];
    const strength = 0.7 * look.way * NEXT_TO_IT(near) * (1 - FAR_FROM_IT(near));
    if (strength <= 0 || !body || !sun) return;
    const way = apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], body.velocity, sun.velocity));
    normalize(way, way);
    const points = Array.from({ length: 81 }, (_, i) => {
      const share = i / 40 - 1;
      return addScaled([0, 0, 0], own.local, way, 40 * near * share * Math.abs(share));
    });
    this.strokes.through(points, { color: GOLD, light: strength, width: 1.4 });
  }

  /** Around the Sun: the orbit of today, and later also the one after the flyby. */
  private showOrbits({ look, sun, path, days, near }: Scene): void {
    // Closer by, it would be seen to miss Apophis a little: all planets pull at it, too.
    const strength = Math.max(look.orbit, look.orbits) * FAR_FROM_IT(near);
    if (strength <= 0 || !path) return;
    const round = (
      orbit: OsculatingOrbit,
      color: Readonly<Vec3>,
      light: number,
      width?: number,
    ) => {
      const at = (anomaly: number): Vec3 => {
        const out = add([0, 0, 0], sun.local, orbit.center);
        addScaled(out, out, orbit.major, Math.cos(anomaly));
        return addScaled(out, out, orbit.minor, Math.sin(anomaly));
      };
      const points = Array.from({ length: 241 }, (_, i) => at((i / 240) * TAU));
      this.strokes.through(points, { color, light, width });
      // Its far end, where the name of the line has room.
      return at(Math.PI);
    };
    if (days < 0) {
      const far = round(path.before, GOLD, 0.8 * strength, 1.4);
      this.mark('orbit-old', far, 'Path of Apophis, 324 days');
      return;
    }
    const old = round(path.before, GREY, 0.8 * strength);
    const fresh = round(path.after, GOLD, 0.9 * strength, 1.4);
    this.mark('orbit-old', old, 'Before: 324 days');
    this.mark('orbit-new', fresh, 'After: 423 days');
  }

  /** The paths that were thought possible, and what part of them ends here. */
  private showPossible({ look, earth, since }: Scene): void {
    const { possible, strokes } = this.parts!;
    const { stage } = this.simulation.apophis.place;
    possible.visible = look.possible > 0;
    const told = stage.id === 'scare' ? since : stage.id === 'chase' ? 0 : 99;
    const cloud = cloudAt(told);
    if (possible.visible) {
      const pixel = strokes.pixelAngle * length(earth.local);
      possible.material.set({
        uEarth: earth.local,
        uCloud: [cloud.middle, cloud.spread, REAL.across, besideOf(cloud.spread)],
        uFlow: this.flow,
        uPacked: Math.max(0.5, (0.4 * PATHS * pixel) / cloud.spread),
        uStrength: [0.42 * look.possible, 1.1 * look.possible],
      });
    }
    if (look.target <= 0) return;
    // Whatever is aimed into this circle hits the Earth.
    const circle = ringAround(earth.local, passing.inwards, CAPTURE_KM, 72);
    strokes.through(circle, { color: RED, light: 0.8 * look.target });
    const line = (along: number, up = 0): Vec3 => {
      const at = addScaled([0, 0, 0], earth.local, ALONG, along);
      return addScaled(at, at, ACROSS, up);
    };
    const near = length(earth.local);
    const scaleOf = near > 700_000 ? 500_000 : 100_000;
    const reach = 3 * scaleOf;
    strokes.through([line(-reach), line(reach)], { color: STEEL, light: 0.5 * look.target });
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const half = 0.012 * near;
      strokes.through([line(i * scaleOf, -half), line(i * scaleOf, half)], {
        ...{ color: STEEL, light: 0.9 * look.target },
      });
      const km = `${((Math.abs(i) * scaleOf) / 1000).toLocaleString('en-US')},000 km`;
      if (Math.abs(i) < 3)
        this.mark(`tick-${i + 3}`, line(i * scaleOf, -2.4 * half), km, { center: true });
    }
    if (stage.id !== 'scare') return;
    const { oneIn } = findingAt(since);
    if (oneIn > 0)
      this.mark('hits', line(0, 0.03 * near), `1 in ${oneIn.toLocaleString('en-US')} hits`);
    // The red ones first have to leave.
    else if (since > RELIEF + 1) this.mark('hits', line(0, 0.03 * near), 'None hits');
    if (since < KNOWN + 1)
      this.mark(
        'possible',
        line(Math.min(cloud.middle, 640_000), 0.05 * near),
        '5,000 possible paths',
      );
  }

  /** The way that it really takes past the Earth. */
  private showPath({ look, earth, own, path, days, near }: Scene): void {
    if (!path || (look.path <= 0 && look.straight <= 0)) return;
    const { strokes } = this;
    const strength = look.path * NEXT_TO_IT(near);
    const at = (from: Readonly<Vec3>): Vec3 => add([0, 0, 0], earth.local, from);
    if (strength > 0) {
      const now = indexAt(path.days, days);
      const before = path.places.slice(0, now + 1).map(at);
      const after = path.places.slice(now + 1).map(at);
      const past = [...before.filter((place) => distance(place, own.local) > 0), own.local];
      strokes.through(past, {
        ...{ color: GOLD, width: 1.9 },
        light: (i) => strength * (0.35 + 0.65 * (i / past.length) ** 3),
      });
      strokes.through([own.local, ...after], { color: GOLD, light: 0.42 * strength });
    }
    if (look.straight > 0) {
      const count = 90;
      const line = Array.from({ length: count + 1 }, (_, i) =>
        at(path.straight(-2 + (14 * i) / count)),
      );
      strokes.through(line, {
        color: WHITE,
        light: 0.75 * look.straight,
        width: 1.3,
        dashed: true,
      });
      this.mark('straight', at(path.straight(Math.max(1, days * 0.7))), 'Without the Earth');
      // The angle between both ways, 27 degrees.
      const { outwards, inwards, bend } = passing;
      const radius = 0.55 * length(own.local) * 0.35;
      const arc = Array.from({ length: 25 }, (_, i) => {
        const part = i / 24;
        const way = lerp([0, 0, 0], inwards, outwards, part);
        return at(scale([0, 0, 0], normalize(way, way), radius));
      });
      strokes.through(arc, { color: TEAL, light: 0.9 * look.straight, width: 1.3 });
      this.mark('angle', arc[12], `${Math.round(bend / DEG)}°`);
    }
  }

  /** Circles for distances around the Earth, on the plane of its orbit. */
  private showRings({ look, earth, days }: Scene): void {
    if (look.rings > 0) {
      const radii = days < 1 ? [100_000, 200_000, 300_000] : [1_000_000, 2_000_000];
      for (const [i, km] of radii.entries()) {
        const circle = ringAround(earth.local, [0, 0, 1], km, 144);
        this.strokes.through(circle, { color: STEEL, light: 0.55 * look.rings, dashed: true });
        this.mark(`ring-${i}`, circle[103], `${km.toLocaleString('en-US')} km`, { center: true });
      }
    }
    if (look.apex <= 0) return;
    const { tdb } = this.simulation.snapshot;
    const planned = apexLine();
    const line = planned.map((point) => add([0, 0, 0], earth.local, point.place));
    this.strokes.through(line, {
      ...{ color: VIOLET, dashed: false },
      light: (i) => look.apex * (planned[i].tdb < tdb ? 0.95 : 0.4),
    });
    const place = apexAt(tdb);
    if (!place) return;
    const now = add([0, 0, 0], earth.local, place);
    this.cross(now, VIOLET, look.apex);
    // On its way in it is far below the picture, so there the name stands next to the line.
    const { rig } = this.simulation;
    const near = planned.findIndex((point) => length(point.place) < 0.13 * rig.distance);
    this.mark('apex', days < 0 && near >= 0 ? line[near] : now, 'OSIRIS-APEX', { by: [10, 0] });
  }

  /** The ring of TV satellites and those that tell us where we are, and how the path crosses them. */
  private showSatellites({ look, earth, own, path, days }: Scene): void {
    if (look.satellites <= 0) return;
    const { strokes } = this;
    // They turn together with the Earth.
    const turn = (days * 1.00273791 * TAU) % TAU;
    const [east, north] = sidesOf(EARTH_AXIS);
    const on = (km: number, angle: number, [a, b]: readonly [Vec3, Vec3] = [east, north]): Vec3 => {
      const out = addScaled([0, 0, 0], earth.local, a, km * Math.cos(angle));
      return addScaled(out, out, b, km * Math.sin(angle));
    };
    const ring = ringAround(earth.local, EARTH_AXIS, TV_SATELLITES_KM, 240);
    strokes.through(ring, { color: BLUE, light: 0.95 * look.satellites, width: 1.6 });
    for (let i = 0; i < 48; i++) {
      this.cross(on(TV_SATELLITES_KM, turn + (i * TAU) / 48), WHITE, 0.9 * look.satellites, 3);
    }
    // From next to Apophis, the ring is an arc across the view.
    const named = length(own.local) < 1000 ? this.highest(ring) : this.farthest(ring);
    this.mark('tv', named, 'TV satellites, 35,786 km up', { center: true, by: [0, -14] });
    for (let i = 0; i < GPS.rings; i++) {
      const node = onPlane(east, north, (i * TAU) / GPS.rings);
      const across = cross([0, 0, 0], EARTH_AXIS, node);
      const other = onPlane(across, EARTH_AXIS, GPS.tilt * DEG);
      const points = Array.from({ length: 97 }, (_, k) =>
        on(GPS.km, (k / 96) * TAU, [node, other]),
      );
      strokes.through(points, { color: GREEN, light: 0.26 * look.satellites });
      for (let k = 0; k < 4; k++) {
        const angle = 2 * turn + (k * TAU) / 4 + i * 0.7;
        this.cross(on(GPS.km, angle, [node, other]), GREEN, 0.8 * look.satellites, 3);
      }
      if (i === 1) this.mark('gps', points[30], 'GPS satellites', { by: [8, 0] });
    }
    if (look.stems <= 0 || !path) return;
    // From the path straight to the plane of the equator, every ten minutes.
    const foot = (from: Readonly<Vec3>): Vec3 =>
      addScaled([0, 0, 0], from, EARTH_AXIS, -dot(from, EARTH_AXIS));
    const at = (from: Readonly<Vec3>): Vec3 => add([0, 0, 0], earth.local, from);
    const feet: Vec3[] = [];
    for (let k = -15; k <= 9; k++) {
      const day = (k / 6) * HOUR;
      const from = passing.at(day);
      feet.push(at(foot(from)));
      const above = dot(from, EARTH_AXIS) > 0;
      const passed = day <= days ? 1 : 0.35;
      const light = 0.42 * look.stems * passed;
      strokes.through([at(from), at(foot(from))], { color: above ? GOLD : STEEL, light });
    }
    strokes.through(feet, { color: WHITE, light: 0.4 * look.stems, dashed: true });
    const here = sub([0, 0, 0], own.local, earth.local);
    strokes.through([own.local, at(foot(here))], {
      color: GOLD,
      light: 0.9 * look.stems,
      width: 1.5,
    });
    const crossing = at(passing.at(-1.553 * HOUR));
    this.cross(crossing, WHITE, look.stems, 7);
    this.mark('crossing', crossing, 'Crosses their plane', { by: [10, 10] });
    const height = length(here) - EARTH_KM;
    this.mark('apophis-height', own.local, `Apophis, ${roundKm(height)} km up`, {
      by: [12, 0],
      needed: true,
    });
  }

  /** From where on the Earth it can be seen, and right above which place it stands. */
  private showSeen({ look, earth, own, sun, tdb }: Scene): void {
    const { seen, strokes } = this.parts!;
    seen.visible = look.seen > 0;
    if (!seen.visible) return;
    const target = sub([0, 0, 0], own.local, earth.local);
    const toSun = sub([0, 0, 0], sun.local, earth.local);
    place(seen, identity(), EARTH_KM * 1.006, earth.local);
    seen.material.set({
      uTarget: scale([0, 0, 0], target, 1 / EARTH_KM),
      uSun: normalize([0, 0, 0], toSun),
      uStrength: look.seen,
    });
    const above = scale([0, 0, 0], target, (1.012 * EARTH_KM) / length(target));
    const ground = add([0, 0, 0], earth.local, above);
    const sight = Array.from({ length: 41 }, (_, i) =>
      lerp([0, 0, 0], ground, own.local, (i / 40) ** 2),
    );
    strokes.through(sight, { color: GOLD, light: 0.8 * look.seen });
    this.cross(ground, GOLD, look.seen, 8);
    const magnitude = magnitudeFrom(own.position, sun.position, earth.position);
    this.mark('below', ground, `Apophis overhead, magnitude ${magnitude.toFixed(1)}`, {
      by: [12, 0],
      needed: true,
    });
    const [x, y, z] = earth.local;
    for (const city of CITIES) {
      const { place: spot, up, altitude, seen: visible } = seenFromCity(city, tdb, target, toSun);
      // Only on the side that faces the camera.
      const from: Vec3 = [x + 1.01 * spot[0], y + 1.01 * spot[1], z + 1.01 * spot[2]];
      if (dot(up, from) > -0.25 * length(from)) continue;
      this.cross(from, visible ? WHITE : STEEL, look.seen, visible ? 5 : 4);
      const text = visible ? `${city.name}, ${Math.round(altitude)}° up` : city.name;
      if (visible) this.mark(`city-${city.id}`, from, text, { by: [8, 0] });
    }
  }

  private showProbes({ look, own, sun, tdb }: Scene): void {
    const { ramses: escort, apex, strokes } = this.parts!;
    const toSun = normalize([0, 0, 0], sub([0, 0, 0], sun.local, own.local));
    const nearby = length(own.local) < 60;
    escort.visible = nearby && tdb > RAMSES_STAY.from && tdb < RAMSES_STAY.to;
    if (escort.visible) {
      const from = ramsesFrom(toSun);
      const at = add([0, 0, 0], own.local, from);
      escort.show(at, normalize([0, 0, 0], from), toSun);
      if (look.escorted > 0) {
        this.mark('ramses', addScaled([0, 0, 0], at, this.simulation.rig.up, -0.0052), 'Ramses', {
          center: true,
        });
        // How far apart they are.
        const line = [0.0014, 0.93].map((share) => lerp([0, 0, 0], at, own.local, share));
        strokes.through(line, { color: STEEL, light: 0.5 * look.escorted });
        this.mark('gap', lerp([0, 0, 0], at, own.local, 0.003), `${RAMSES_KM} km`, { by: [0, 14] });
      }
    }
    apex.visible = nearby && look.visitor > 0;
    if (apex.visible) {
      const from = apexPlace(toSun, this.simulation.apophis.seconds);
      const at = add([0, 0, 0], own.local, from);
      apex.show(at, normalize([0, 0, 0], from), toSun);
      this.mark('apex', addScaled([0, 0, 0], at, this.simulation.rig.up, -0.0042), 'OSIRIS-APEX', {
        center: true,
      });
    }
  }

  /** A small cross that keeps its size on the screen, CSS pixels. */
  private cross(at: Readonly<Vec3>, color: Readonly<Vec3>, light: number, size = 6): void {
    const { rig } = this.simulation;
    const half = 0.5 * size * this.pixelAt(at);
    const right = cross([0, 0, 0], rig.up, rig.backward);
    for (const way of [right, rig.up]) {
      const ends = [-half, half].map((by) => addScaled([0, 0, 0], at, way, by));
      this.strokes.through(ends, { color, light, width: 1.8 });
    }
  }

  private pixelAt(at: Readonly<Vec3>): number {
    return this.strokes.pixelAngle * length(at);
  }

  /** The top of a ring that is in front of the camera, as it looks on the screen. */
  private highest(ring: readonly Vec3[]): Vec3 {
    const { up, backward } = this.simulation.rig;
    const heights = ring.map((at) => {
      const ahead = -dot(at, backward);
      return ahead > 0.2 * length(at) ? dot(at, up) / ahead : -Infinity;
    });
    const top = heights.indexOf(Math.max(...heights));
    // Between two points of the ring, so that the name does not jump from one to the next.
    const [before, after] = [heights[top - 1], heights[top + 1]].map((height) =>
      Number.isFinite(height) ? height : heights[top] - 1,
    );
    const bow = before + after - 2 * heights[top];
    const shift = bow === 0 ? 0 : (0.5 * (before - after)) / bow;
    const next = ring[top + Math.sign(shift)] ?? ring[top];
    return lerp([0, 0, 0], ring[top], next, Math.abs(shift));
  }

  /** The point of a ring that is farthest away. */
  private farthest(ring: readonly Vec3[]): Vec3 {
    return ring.reduce((best, at) => (length(at) > length(best) ? at : best));
  }
}

interface Scene {
  look: ApophisLook;
  own: BodyView;
  earth: BodyView;
  sun: BodyView;
  tdb: number;
  days: number;
  path: ApophisPath | null;
  since: number;
  /** From the camera to Apophis, km. */
  near: number;
}

const fading = (from: number, to: number) => (km: number) =>
  ramp(Math.log(km), Math.log(from), Math.log(to));
/** Next to Apophis, its path would only be a bright bar across the view. */
const NEXT_TO_IT = fading(25, 500);
const FAR_FROM_IT = fading(8e5, 4e6);

/** Days on which Ramses is planned to be there: February to August 2029. */
const RAMSES_STAY = { from: FLYBY.closest - 60, to: FLYBY.closest + 140 };

const roundKm = (km: number): string => (Math.round(km / 100) * 100).toLocaleString('en-US');

/** Two directions on the plane across an axis. */
function sidesOf(axis: Readonly<Vec3>): readonly [Vec3, Vec3] {
  const start: Vec3 = Math.abs(axis[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const a = addScaled([0, 0, 0], start, axis, -dot(start, axis));
  normalize(a, a);
  return [a, cross([0, 0, 0], axis, a)];
}

/** The direction at an angle between two that are square to each other. */
const onPlane = (a: Readonly<Vec3>, b: Readonly<Vec3>, angle: number): Vec3 => {
  const out = scale([0, 0, 0], a, Math.cos(angle));
  return addScaled(out, out, b, Math.sin(angle));
};

function ringAround(
  middle: Readonly<Vec3>,
  axis: Readonly<Vec3>,
  km: number,
  steps: number,
): Vec3[] {
  const [a, b] = sidesOf(axis);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * TAU;
    const out = addScaled([0, 0, 0], middle, a, km * Math.cos(angle));
    return addScaled(out, out, b, km * Math.sin(angle));
  });
}
