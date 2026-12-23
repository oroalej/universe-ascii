import {
  BufferGeometry,
  DoubleSide,
  Group,
  Line,
  LineSegments,
  Mesh,
  Points,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { ReachView } from '@/app/reach.ts';
import { EVENT_HORIZON_MPC, MPC_KM } from '@/core/cosmos/cosmology.ts';
import { TAU } from '@/core/constants.ts';
import { identity } from '@/core/math/mat3.ts';
import { scale, type Vec3 } from '@/core/math/vec3.ts';
import {
  arrivalFragment,
  arrivalVertex,
  beamFragment,
  beamVertex,
  frontFragment,
  frontVertex,
  ringFragment,
  ringVertex,
  streakFragment,
  streakVertex,
} from '@/render/shaders/reach.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { MOST_RINGS, reachMarks, type ReachMark, reachRings } from '@/scene/reachMarks.ts';
import { largerPoints } from '@/scene/screenSize.ts';
import type { ReachId } from '@/state/settings.ts';

const AXES = identity();
const COLORS: Readonly<Record<ReachId, Readonly<Vec3>>> = {
  flash: [0.72, 0.9, 1.25],
  radio: [0.35, 0.95, 0.75],
  seen: [1.15, 0.78, 0.32],
};
const WEAK: Readonly<Vec3> = [0.6, 0.2, 0.12];
const LIMIT: Readonly<Vec3> = [1.1, 0.2, 0.12];

const ball = new SphereGeometry(1, 128, 80);

/** A thin shell of light around the Earth. */
export class Shell extends Mesh<SphereGeometry, ReturnType<typeof Shell.createMaterial>> {
  constructor(order: number) {
    super(ball, Shell.createMaterial());
    handPlaced(this, order);
  }

  private static createMaterial() {
    return new OverlayMaterial({
      vertexShader: frontVertex,
      fragmentShader: frontFragment,
      side: DoubleSide,
      uniforms: {
        uColor: new Vector3(),
        uStrength: 1,
        uTime: 0,
        uEye: new Vector3(),
        uFace: 0.2,
      },
    });
  }

  show(
    { center, unit }: ReachView,
    km: number,
    color: Readonly<Vec3>,
    { strength, face }: { strength: number; face: number },
    time: number,
  ): void {
    this.visible = km > 0 && strength > 0.005;
    if (!this.visible) return;
    place(this, AXES, km / unit, scale([0, 0, 0], center, 1 / unit));
    const uEye = scale([0, 0, 0], center, -1 / km);
    this.material.set({ uColor: color, uStrength: strength, uFace: face, uTime: time, uEye });
  }
}

const STREAKS = 1400;
/** Evenly over the whole ball, without rows: a Fibonacci sphere. */
function createStreaks() {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const position: number[] = [];
  const aStreak: number[] = [];
  for (let i = 0; i < STREAKS; i++) {
    const z = 1 - (2 * (i + 0.5)) / STREAKS;
    const wide = Math.sqrt(1 - z * z);
    const towards = [wide * Math.cos(golden * i), wide * Math.sin(golden * i), z];
    // The same numbers in every session.
    const [one, two] = [(i * 0.61803) % 1, (i * 0.75488) % 1];
    position.push(...towards, ...towards);
    aStreak.push(0, 0.05 + 0.2 * one * one, two, 1, 0.05 + 0.2 * one * one, two);
  }
  return new LineSegments(
    geometryOf({ position: [position, 3], aStreak: [aStreak, 3] }),
    new OverlayMaterial({
      vertexShader: streakVertex,
      fragmentShader: streakFragment,
      uniforms: { uColor: new Vector3(), uStrength: 1, uTime: 0 },
    }),
  );
}

const RING_STEPS = 360;
const circle = geometryOf({
  position: [
    Array.from({ length: RING_STEPS + 1 }, (_, i) => {
      const angle = (TAU * i) / RING_STEPS;
      return [Math.cos(angle), Math.sin(angle), 0];
    }).flat(),
    3,
  ],
});
const createRing = () =>
  handPlaced(
    new Line(
      circle,
      new OverlayMaterial({
        vertexShader: ringVertex,
        fragmentShader: ringFragment,
        uniforms: { uColor: new Vector3(), uStrength: 1 },
      }),
    ),
    18,
  );

/** Room for everything that `reachMarks` can hold. */
const MOST_MARKS = 40;

/** How wide the ring opens for what the story is about and for the rest, CSS pixels. */
const OPENS = { main: 62, others: 22 };

/** Opens a ring on the screen wherever the light arrives. */
class Arrivals extends Points<
  LiveGeometry<'position' | 'aAge' | 'aOpens'>,
  OverlayMaterial<{ uColor: Vector3; uLarger: number }>
> {
  constructor() {
    super(
      LiveGeometry.ofSize(MOST_MARKS, { position: 3, aAge: 1, aOpens: 1 }),
      new OverlayMaterial({
        vertexShader: arrivalVertex,
        fragmentShader: arrivalFragment,
        uniforms: { uColor: new Vector3(), uLarger: 1 },
      }),
    );
    alwaysDrawn(this, 23);
  }

  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.uniforms.uLarger.value = largerPoints(renderer);
  }

  follow(marks: readonly ReachMark[], unit: number, color: Readonly<Vec3>): void {
    const { position, aAge, aOpens } = this.geometry.attributes;
    marks.forEach(({ at: [x, y, z], age, rank }, i) => {
      position.setXYZ(i, x / unit, y / unit, z / unit);
      aAge.setX(i, age);
      aOpens.setX(i, rank < 1 ? OPENS.main : OPENS.others);
    });
    this.geometry.send(marks.length);
    this.material.set({ uColor: color });
  }
}

/** Seconds after which the line to a place that was reached has faded. */
const LINE_FADES = 5;

/** Straight lines from the Earth to what the light is on its way to, or has just reached. */
class Lines extends LineSegments<BufferGeometry, OverlayMaterial<{ uStrength: number }>> {
  private readonly ends = LiveGeometry.ofSize(MOST_MARKS * 2, { position: 3, aLight: 4 });

  constructor() {
    super(
      undefined,
      new OverlayMaterial({
        vertexShader: beamVertex,
        fragmentShader: beamFragment,
        uniforms: { uStrength: 1 },
      }),
    );
    this.geometry = this.ends;
    alwaysDrawn(this, 19);
  }

  follow(marks: readonly ReachMark[], { center, unit, id }: ReachView, color: Vec3): void {
    const { position, aLight } = this.ends.attributes;
    const [a, b, c] = center;
    let count = 0;
    for (const {
      joined,
      age,
      at: [x, y, z],
    } of marks) {
      if (!joined || age < 0) continue;
      const strength = id === 'seen' ? 0.3 : Math.exp(-age / LINE_FADES) * 0.6;
      position.setXYZ(count, a / unit, b / unit, c / unit);
      aLight.setXYZW(count++, ...color, strength * 0.15);
      position.setXYZ(count, x / unit, y / unit, z / unit);
      aLight.setXYZW(count++, ...color, strength);
    }
    this.ends.send(count);
  }
}

/** What the light of the Earth, or its radio, gets to: its front, rings to read distances from, and arrivals. */
export class ReachFront extends SceneLayer {
  private readonly front = new Shell(20);
  /** The first radio waves, which hardly got out, or the limit that no light gets past. */
  private readonly other = new Shell(17);
  private readonly streaks = handPlaced(createStreaks(), 21);
  private readonly rings = Array.from({ length: MOST_RINGS }, createRing);
  private readonly arrivals = new Arrivals();
  private readonly lines = new Lines();
  readonly object = new Group().add(
    ...[this.other, this.front, this.streaks, ...this.rings, this.arrivals, this.lines],
  );

  update({ elapsed }: FrameState): void {
    const { simulation, object, front, other, streaks, rings, arrivals, lines } = this;
    const view = simulation.reachView;
    object.visible = view !== null;
    if (!view) return;
    const { id, km, escaped, center, unit, plane } = view;
    const color = COLORS[id];
    const radio = id === 'radio';
    front.show(view, radio ? escaped : km, color, { strength: 0.9, face: 0.2 }, elapsed);
    if (radio) other.show(view, km, WEAK, { strength: 0.45, face: 0.05 }, elapsed);
    else {
      const limit = EVENT_HORIZON_MPC * MPC_KM;
      const near = id === 'flash' ? Math.min(1, Math.max(0, (km / limit - 0.06) / 0.3)) : 0;
      other.show(view, limit, LIMIT, { strength: 0.8 * near, face: 0.12 }, elapsed);
    }

    const at = scale([0, 0, 0], center, 1 / unit);
    streaks.visible = id === 'flash' && km > 0;
    if (streaks.visible) {
      place(streaks, AXES, km / unit, at);
      streaks.material.set({ uColor: color, uStrength: 0.8, uTime: elapsed });
    }

    const drawn = this.settings.toggles.orbits ? reachRings(simulation) : [];
    rings.forEach((ring, i) => {
      const shown = drawn[i];
      ring.visible = shown !== undefined;
      if (!shown) return;
      place(ring, plane, shown.km / unit, at);
      ring.material.set({ uColor: shown.color, uStrength: shown.strength });
    });

    const marks = reachMarks(simulation);
    arrivals.follow(marks, unit, color);
    lines.follow(marks, view, [...color]);
  }
}
