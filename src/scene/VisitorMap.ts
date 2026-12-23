import {
  type BufferGeometry,
  DoubleSide,
  Group,
  LineSegments,
  Mesh,
  Points,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { Simulation } from '@/app/Simulation.ts';
import { datesOn, knownPath, nearestPoint, type VisitorPath } from '@/app/visitorPaths.ts';
import { visitorInView } from '@/app/visitors.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { addScaled, cross, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import { type VisitorId, VISITORS } from '@/core/visitors/index.ts';
import {
  dateFragment,
  dateVertex,
  dropFragment,
  dropVertex,
  pathFragment,
  pathVertex,
  sightLineFragment,
  sightLineVertex,
} from '@/render/shaders/visitors.ts';
import { Coma, COMET_COLORS } from '@/scene/CometTail.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial, OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { PlaceMark } from '@/scene/PlaceMark.ts';
import { sampleDensity } from '@/scene/screenSize.ts';
import {
  eventsInView,
  ghostInView,
  MOST,
  type Line,
  type LineKind,
  pushInView,
  rulerInView,
  sightsInView,
  skyMarksInView,
  spotsInView,
} from '@/scene/visitorMarks.ts';

/** Half the width of a path and of its shadow, CSS pixels. */
const HALF_WIDTH = { path: 1.7, floor: 0.9, sight: 1.2 };
/** Sizes of the dates, CSS pixels: days, months, years and decades. */
const BEAD = [3.2, 4.2, 5.4, 6.4];
/** Dates show from this many CSS pixels between them on, and fully from the second number on. */
const ROOM = { dates: [16, 30], drops: [7, 14] } as const;
/** So close, the path would only be a stripe across the picture, km from the camera. */
const TOO_CLOSE = { from: 2e4, to: 3e6 };

/** Numbers that only fit into 64 bits, as two of 32. */
function halves(values: readonly number[]): { high: Float32Array; low: Float32Array } {
  const high = Float32Array.from(values);
  return { high, low: Float32Array.from(values, (value, i) => value - high[i]) };
}

const placeUniforms = () => ({
  ...{ uCameraHigh: new Vector3(), uCameraLow: new Vector3(), uNow: 0, uStrength: 0 },
});
type Placed = { uCameraHigh: Vec3; uCameraLow: Vec3; uNow: number; uStrength: number };

/** Days are counted from here, so that they fit into 32 bits. */
const dayZero = (path: VisitorPath): number => path.days[Math.floor(path.days.length / 2)];

function ribbonOf(path: VisitorPath): BufferGeometry {
  const { days, places, velocities } = path;
  const twice = <T>(list: readonly T[]): T[] => list.flatMap((one) => [one, one]);
  const { high, low } = halves(twice(places).flat());
  const slowest = Math.min(...velocities.map(length));
  const corners = days.slice(1).flatMap((_, i) => {
    const at = 2 * i;
    return [at, at + 1, at + 2, at + 2, at + 1, at + 3];
  });
  return geometryOf(
    {
      // Only three.js wants it.
      position: [new Float32Array(high.length), 3],
      aHigh: [high, 3],
      aLow: [low, 3],
      aDay: [twice(days.map((day) => day - dayZero(path))), 1],
      aAlong: [twice(velocities.map((v) => normalize([0, 0, 0], v))).flat(), 3],
      aSpeed: [twice(velocities.map((v) => length(v) / slowest)), 1],
      aIndex: [twice(days.map((_, i) => i)), 1],
      aSide: [days.flatMap(() => [-1, 1]), 1],
    },
    corners,
  );
}

const ribbonMaterial = (color: Readonly<Vec3>, flat: boolean) =>
  new GlowMaterial({
    vertexShader: pathVertex,
    fragmentShader: pathFragment,
    side: DoubleSide,
    uniforms: {
      ...placeUniforms(),
      ...{ uBody: new Vector3(), uNearest: -1, uWidth: 1e-3, uFlat: flat ? 1 : 0 },
      ...{ uColor: new Vector3(...color), uGlow: 1 },
    },
  });

const spacedUniforms = () => ({ ...placeUniforms(), uRoom: new Vector2() });
const dateMaterial = (color: Readonly<Vec3>) =>
  new GlowMaterial({
    vertexShader: dateVertex,
    fragmentShader: dateFragment,
    uniforms: { ...spacedUniforms(), uColor: new Vector3(...color), uDensity: 1 },
  });

class Dates extends Points<BufferGeometry, ReturnType<typeof dateMaterial>> {
  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.set({ uDensity: sampleDensity(renderer) });
  }
}

/** The way of one visitor, with dates on it and its height above the plane of the planets. */
class VisitorWay extends Group {
  private readonly ribbon: Mesh<BufferGeometry, ReturnType<typeof ribbonMaterial>>;
  private readonly floor: Mesh<BufferGeometry, ReturnType<typeof ribbonMaterial>>;
  private readonly dates: Dates;
  private readonly drops;
  private readonly zero: number;

  constructor(
    private readonly simulation: Simulation,
    private readonly visitor: VisitorId,
    private readonly path: VisitorPath,
  ) {
    super();
    const color = PATH_COLORS[visitor];
    this.zero = dayZero(path);
    const geometry = ribbonOf(path);
    this.ribbon = alwaysDrawn(new Mesh(geometry, ribbonMaterial(color, false)), 1);
    this.floor = alwaysDrawn(new Mesh(geometry, ribbonMaterial(color, true)), 1);
    const marks = datesOn(simulation, visitor);
    const place = halves(marks.flatMap((mark) => mark.place));
    this.dates = alwaysDrawn(
      new Dates(
        geometryOf({
          position: [new Float32Array(place.high.length), 3],
          ...{ aHigh: [place.high, 3], aLow: [place.low, 3] },
          aDay: [marks.map(({ tdb }) => tdb - this.zero), 1],
          aGap: [marks.map(({ gap }) => gap), 1],
          aSize: [marks.map(({ rank }) => BEAD[rank]), 1],
        }),
        dateMaterial(color),
      ),
      2,
    );
    const ends = halves(marks.flatMap((mark) => [...mark.place, ...mark.place]));
    this.drops = alwaysDrawn(
      new LineSegments(
        geometryOf({
          position: [new Float32Array(ends.high.length), 3],
          ...{ aHigh: [ends.high, 3], aLow: [ends.low, 3] },
          aDay: [marks.flatMap(({ tdb }) => [tdb - this.zero, tdb - this.zero]), 1],
          aStep: [marks.flatMap(({ step: [x, y] }) => [x, y, 0, x, y, 0]), 3],
          aFoot: [marks.flatMap(() => [0, 1]), 1],
        }),
        new GlowMaterial({
          vertexShader: dropVertex,
          fragmentShader: dropFragment,
          uniforms: spacedUniforms(),
        }),
      ),
      1,
    );
    this.add(this.ribbon, this.floor, this.dates, this.drops);
  }

  /** @param pixel angle of a CSS pixel in the middle of the picture, radians */
  update(pixel: number, strength: number, alone: boolean): void {
    const { rig, snapshot, views } = this.simulation;
    const view = views.get(this.visitor);
    this.visible = strength > 0 && view?.available === true;
    if (!view || !this.visible) return;
    const camera = halves(rig.position);
    const placed: Placed = {
      uCameraHigh: [...camera.high] as Vec3,
      uCameraLow: [...camera.low] as Vec3,
      uNow: snapshot.tdb - this.zero,
      uStrength: strength,
    };
    const speed = length(this.path.velocities[nearestPoint(this.path, snapshot.tdb)]);
    const ribbon = {
      ...placed,
      uBody: view.local,
      uNearest: nearestPoint(this.path, snapshot.tdb),
      // The part that shines is always as long on the screen.
      uGlow: (0.16 * view.cameraDistance) / (speed * SECONDS_PER_DAY),
    };
    this.ribbon.material.set({ ...ribbon, uWidth: HALF_WIDTH.path * pixel });
    this.floor.material.set({ ...ribbon, uWidth: HALF_WIDTH.floor * pixel });
    const room = ([from, to]: readonly [number, number]) => [from * pixel, to * pixel];
    this.dates.material.set({ ...placed, uRoom: room(ROOM.dates) });
    this.drops.material.set({ ...placed, uRoom: room(ROOM.drops) });
    this.floor.visible = this.drops.visible = alone;
  }
}

/** Bright, and easy to tell apart. */
const PATH_COLORS = Object.fromEntries(
  VISITORS.map((id) => {
    const { color } = bodyById(id)!.appearance;
    return [id, color];
  }),
) as Record<VisitorId, Readonly<Vec3>>;
PATH_COLORS.oumuamua = [1, 0.55, 0.28];
PATH_COLORS.borisov = [0.35, 0.8, 1];
PATH_COLORS['atlas-3i'] = [0.5, 1, 0.5];

/** Lines of sight, the ruler and the push. */
const LINES = MOST.sights + 2;
/** In the order of the shader. */
const KINDS: readonly LineKind[] = ['length', 'light', 'push'];

/** Lines between two bodies, in front of everything. */
class Sights extends Mesh<
  LiveGeometry<'position' | 'aShare' | 'aLight' | 'aKind'>,
  OverlayMaterial<{ uTime: number }>
> {
  constructor() {
    const corners = Array.from({ length: LINES }, (_, i) => 4 * i).flatMap((i) => [
      ...[i, i + 1, i + 2],
      ...[i + 2, i + 1, i + 3],
    ]);
    super(
      LiveGeometry.ofSize(LINES * 4, { position: 3, aShare: 1, aLight: 1, aKind: 1 }, corners),
      new OverlayMaterial({
        vertexShader: sightLineVertex,
        fragmentShader: sightLineFragment,
        side: DoubleSide,
        uniforms: { uTime: 0 },
      }),
    );
    alwaysDrawn(this, 3);
  }

  show(lines: readonly Line[], half: number, elapsed: number): void {
    const { position, aShare, aLight, aKind } = this.geometry.attributes;
    lines.forEach(({ from, to, shown, kind }, line) => {
      const along = sub([0, 0, 0], to, from);
      [from, to].forEach((end, i) => {
        const side = normalize([0, 0, 0], cross([0, 0, 0], along, end));
        for (const [k, sign] of [-1, 1].entries()) {
          const at = 4 * line + 2 * i + k;
          position.setXYZ(at, ...addScaled([0, 0, 0], end, side, sign * half * length(end)));
          aShare.setX(at, i);
          aLight.setX(at, shown);
          aKind.setX(at, KINDS.indexOf(kind));
        }
      });
    });
    this.visible = lines.length > 0;
    this.geometry.setDrawRange(0, 6 * lines.length);
    this.geometry.send();
    this.material.set({ uTime: elapsed });
  }
}

const EVENT: Readonly<Vec3> = [1, 1, 1];
const GHOST: Readonly<Vec3> = [0.75, 0.55, 1];
const SKY: Readonly<Vec3> = [1, 0.9, 0.5];
/** How bright the nucleus of Borisov and the second spot are drawn, next to the haze of a comet. */
const SPOT_LIGHT = 1.4;

/** Shows rings at as many places as there are. */
function ringAt(rings: readonly PlaceMark[], places: readonly Readonly<Vec3>[]): void {
  rings.forEach((ring, i) => {
    ring.visible = i < places.length;
    if (ring.visible) ring.position.set(...(places[i] as Vec3));
  });
}

/** What the story of the visitors from other stars draws around them. */
export class VisitorMap extends SceneLayer {
  readonly object = new Group();
  private readonly ways = new Map<VisitorId, VisitorWay>();
  private readonly sights = new Sights();
  private readonly events = Array.from({ length: MOST.events }, () => new PlaceMark(EVENT, 11, 4));
  private readonly ghost = new PlaceMark(GHOST, 15, 4);
  private readonly spots = [new Coma(COMET_COLORS.dustyComa), new Coma(COMET_COLORS.dustyComa)];
  private readonly sky = [new PlaceMark(SKY, 19, 4), new PlaceMark(SKY, 19, 4)];

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.add(this.sights, ...this.events, this.ghost, ...this.sky, ...this.spots);
  }

  update({ size, camera, elapsed }: FrameState): void {
    const { simulation, object, ways } = this;
    object.visible = simulation.visitors.active;
    if (!object.visible) return;
    const pixel = 2 / (camera.projectionMatrix.elements[5] * size.height);
    const alone = visitorInView(simulation);
    for (const id of VISITORS) {
      let way = ways.get(id);
      const shown = alone === null || alone === id;
      if (!way && shown) {
        const path = knownPath(simulation, id);
        if (!path) continue;
        way = new VisitorWay(simulation, id, path);
        ways.set(id, way);
        object.add(way);
      }
      const away = simulation.views.get(id)?.cameraDistance ?? 0;
      const { from, to } = TOO_CLOSE;
      const room = ramp(Math.log(away), Math.log(from), Math.log(to));
      way?.update(pixel, shown ? 0.12 + 0.88 * room : 0, alone !== null);
    }
    const others = [rulerInView(simulation), pushInView(simulation)];
    const lines = [...sightsInView(simulation), ...others.filter((line) => line !== null)];
    this.sights.show(lines, HALF_WIDTH.sight * pixel, elapsed);
    ringAt(
      this.events,
      eventsInView(simulation).map(({ at }) => at),
    );
    const spots = spotsInView(simulation);
    this.spots.forEach((spot, i) => {
      spot.visible = i < spots.length;
      if (!spot.visible) return;
      const { at, away, radius, shown } = spots[i];
      const uStrength = SPOT_LIGHT * shown;
      spot.material.set({ uHead: at, uRadius: radius, uAway: away, uStrength });
    });
    const ghost = ghostInView(simulation);
    ringAt([this.ghost], ghost ? [ghost] : []);
    ringAt(
      this.sky,
      skyMarksInView(simulation).map(({ at }) => at),
    );
  }
}
