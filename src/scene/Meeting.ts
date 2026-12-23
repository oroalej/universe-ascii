import {
  BufferAttribute,
  type BufferGeometry,
  Group,
  Line,
  NormalBlending,
  Points,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { GALACTIC_TO_ECLIPTIC } from '@/app/galaxy.ts';
import { meetingStars, meetingView, type MeetingView } from '@/app/meeting.ts';
import { DEG } from '@/core/constants.ts';
import {
  armAngle,
  framesAt,
  isOne,
  memberAt,
  MEMBERS,
  outcomes,
  type OutcomeId,
  SPEED_REACH,
  starAt,
  starFrames,
  STAR_COUNT,
  type StarPart,
  type StarTracks,
} from '@/core/galaxy/meeting.ts';
import { DISCS, smallGalaxyStars } from '@/core/galaxy/meetingDiscs.ts';
import { createRandom } from '@/core/math/noise.ts';
import { length, scale, type Vec3 } from '@/core/math/vec3.ts';
import {
  MEMBER_COUNT,
  meetingPathFragment,
  meetingPathVertex,
  meetingStarFragment,
  meetingStarVertex,
} from '@/render/shaders/meeting.ts';
import { MapLines } from '@/scene/MapLines.ts';
import {
  EXAMPLE_SUN,
  isSimulated,
  meetingRings,
  onRing,
  ringStrength,
} from '@/scene/meetingMarks.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { OverlayMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { PlaceMark } from '@/scene/PlaceMark.ts';
import { largerPoints, sampleDensity } from '@/scene/screenSize.ts';

/** Colours to tell the galaxies apart, and the size of a star in each part. */
const LOOKS: Record<StarPart | 'triangulum' | 'lmc', { color: Readonly<Vec3>; size: number }> = {
  suns: { color: [1.0, 0.95, 0.3], size: 1.9 },
  mwDisc: { color: [0.32, 0.58, 1.0], size: 1.2 },
  mwBulge: { color: [0.8, 0.9, 1.0], size: 1.2 },
  m31Disc: { color: [1.0, 0.64, 0.28], size: 1.2 },
  m31Bulge: { color: [1.0, 0.84, 0.6], size: 1.2 },
  triangulum: { color: [1.0, 0.38, 0.78], size: 1.2 },
  lmc: { color: [0.35, 0.95, 0.65], size: 1.2 },
};
/** Widths of the glow around each star that stands for all those between them, kpc, and its light. */
const GLOW = { width: 5.5, light: 0.014 };
const PATH_COLORS: readonly Readonly<Vec3>[] = [
  [0.3, 0.55, 1.0],
  [1.0, 0.55, 0.22],
  [0.7, 0.28, 0.55],
  [0.25, 0.65, 0.45],
];
const vectors = (): Vector3[] => Array.from({ length: MEMBER_COUNT }, () => new Vector3());

/** What the shaders of all stars share: where the galaxies are, and how far they have turned. */
const createShared = () =>
  new SceneMaterial({
    uniforms: {
      uCentres: vectors(),
      uSpins: DISCS.map(({ spin }) => new Vector3(...spin)),
      uAngles: new Array<number>(MEMBER_COUNT).fill(0),
      uLights: new Array<number>(MEMBER_COUNT).fill(1),
      uShare: 0,
      uReach: 0,
    },
  });
type Shared = ReturnType<typeof createShared>;

const createStarMaterial = (shared: Shared, glow: number, unit: number, first: Vector3[]) =>
  new OverlayMaterial({
    vertexShader: meetingStarVertex,
    fragmentShader: meetingStarFragment,
    blending: NormalBlending,
    uniforms: {
      ...{ uStrength: 1, uLarger: 1, uPixels: 1, uGlow: glow },
      ...{ uUnit: unit, uFirst: first, uSimulated: 0 },
    },
  }).borrow(shared);

/** Stars, or the glow around them, which is as wide as it would be out there. */
class MeetingPoints extends Points<BufferGeometry, ReturnType<typeof createStarMaterial>> {
  override onBeforeRender(renderer: WebGLRenderer): void {
    const { uLarger, uPixels } = this.material.uniforms;
    uLarger.value = largerPoints(renderer);
    const height = sampleDensity(renderer) * renderer.domElement.clientHeight;
    uPixels.value = height / 2 / Math.tan((FIELD_OF_VIEW * DEG) / 2);
  }
}

/** Colours, sizes and members for a number of stars that look alike, each a little different. */
function lookAlike(parts: readonly (readonly [keyof typeof LOOKS, number, number])[]) {
  const random = createRandom(5);
  const [colors, sizes, members]: number[][] = [[], [], []];
  for (const [part, count, member] of parts) {
    const { color, size } = LOOKS[part];
    for (let i = 0; i < count; i++) {
      const light = part === 'suns' ? 1 : 0.35 + 0.65 * random();
      colors.push(...color.map((value) => value * light));
      sizes.push(size);
      members.push(member);
    }
  }
  return { colors, sizes, members };
}

/** The order in which stars are drawn over each other: neither galaxy may hide the other one. */
function mixed(count: number): number[] {
  const random = createRandom(9);
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [order[i], order[other]] = [order[other], order[i]];
  }
  return order;
}

abstract class StarCrowd {
  readonly group = new Group();
  protected abstract readonly points: readonly MeetingPoints[];

  light(strength: number): void {
    for (const { material } of this.points) {
      const glows = material.uniforms.uGlow.value > 0;
      material.set({ uStrength: glows ? strength * GLOW.light : strength });
    }
  }
}

/** The stars of both large galaxies, as simulated. */
class SimulatedStars extends StarCrowd {
  protected readonly points: readonly MeetingPoints[];
  private readonly geometry: BufferGeometry;
  /** Place and speed in every frame. The graphics card gets each of them once, when it is needed. */
  private readonly frames: readonly (readonly [BufferAttribute, BufferAttribute])[];
  private shown = -1;

  constructor(shared: Shared, { places, speeds }: StarTracks) {
    super();
    const { parts, placeUnit } = starFrames;
    const { colors, sizes, members } = lookAlike(
      (Object.keys(parts) as StarPart[]).map(
        (part) => [part, parts[part], part.startsWith('m31') ? 1 : 0] as const,
      ),
    );
    const size = STAR_COUNT * 4;
    this.frames = starFrames.times.map((_, i) => [
      new BufferAttribute(places.subarray(i * size, (i + 1) * size), 4),
      new BufferAttribute(speeds.subarray(i * size, (i + 1) * size), 4),
    ]);
    this.geometry = geometryOf({ aColor: [colors, 3], aSize: [sizes, 1], aMember: [members, 1] });
    this.geometry.setIndex(mixed(STAR_COUNT));
    this.show(0);
    const first = vectors();
    for (const member of [0, 1]) {
      first[member].set(...memberAt('merge', member, starFrames.times[0]));
    }
    this.points = [GLOW.width, 0].map((glow, i) =>
      alwaysDrawn(
        new MeetingPoints(this.geometry, createStarMaterial(shared, glow, placeUnit, first)),
        8 + i,
      ),
    );
    this.group.add(...this.points);
  }

  /** Whether they follow the simulation, or only turn with their galaxy. */
  simulate(on: boolean): void {
    for (const { material } of this.points) material.set({ uSimulated: on ? 1 : 0 });
  }

  /** Puts a frame and the next one in place. */
  show(from: number): void {
    if (from === this.shown) return;
    this.shown = from;
    const { geometry, frames } = this;
    const [now, next] = [frames[from], frames[from + 1]];
    geometry.setAttribute('position', now[0]);
    geometry.setAttribute('aSpeed', now[1]);
    geometry.setAttribute('aTo', next[0]);
    geometry.setAttribute('aToSpeed', next[1]);
  }
}

/** The Triangulum Galaxy and the Large Magellanic Cloud. */
class SmallGalaxies extends StarCrowd {
  protected readonly points: readonly MeetingPoints[];

  constructor(shared: Shared) {
    super();
    const { places, members } = smallGalaxyStars();
    const countOf = (member: number) => members.filter((other) => other === member).length;
    const { colors, sizes } = lookAlike([
      ['triangulum', countOf(2), 2],
      ['lmc', countOf(3), 3],
    ]);
    const still = new Array<number>(members.length * 4).fill(0);
    const geometry = geometryOf({
      ...{ position: [places, 3], aColor: [colors, 3], aSize: [sizes, 1], aMember: [members, 1] },
      ...{ aTo: [still, 4], aSpeed: [still, 4], aToSpeed: [still, 4] },
    });
    this.points = [GLOW.width / 2, 0].map((glow, i) =>
      alwaysDrawn(
        new MeetingPoints(geometry, createStarMaterial(shared, glow, 1, vectors())),
        8 + i,
      ),
    );
    this.group.add(...this.points);
  }
}

const createPath = (outcome: OutcomeId, member: number) => {
  const end = Math.min(outcomes[outcome].ends[member], outcomes[outcome].end);
  const steps = Math.floor(end / 10);
  const times = Array.from({ length: steps + 1 }, (_, i) => i * 10);
  return alwaysDrawn(
    new Line(
      geometryOf({
        position: [times.flatMap((myr) => memberAt(outcome, member, myr)), 3],
        aTime: [times, 1],
      }),
      new OverlayMaterial({
        vertexShader: meetingPathVertex,
        fragmentShader: meetingPathFragment,
        uniforms: { uNow: 0, uStrength: 1, uColor: new Vector3(...PATH_COLORS[member]) },
      }),
    ),
    6,
  );
};

const RING_STEPS = 180;
const RING_COLOR: Readonly<Vec3> = [0.1, 0.24, 0.34];
function createRing(radius: number): MapLines {
  const places = Array.from({ length: RING_STEPS }, (_, i) =>
    [i, i + 1].flatMap((step) => onRing(radius, (2 * Math.PI * step) / RING_STEPS)),
  ).flat();
  return alwaysDrawn(
    new MapLines(places, new Array<number>(RING_STEPS * 2).fill(1), RING_COLOR),
    5,
  );
}

/** Years before it is part of another galaxy over which a small one fades, millions. */
const FADE_MYR = 150;

/** How the Milky Way and the Andromeda Galaxy may meet. */
export class Meeting extends SceneLayer {
  private readonly shared = createShared();
  private readonly small = new SmallGalaxies(this.shared);
  private stars: SimulatedStars | null = null;
  private readonly paths = (['merge', 'miss'] as const).map((outcome) => ({
    outcome,
    lines: MEMBERS.map((_, member) => createPath(outcome, member)),
  }));
  private readonly rings = meetingRings.map(({ radius }) => ({ radius, line: createRing(radius) }));
  private readonly between = alwaysDrawn(
    new MapLines([0, 0, 0, 0, 0, 0], [1, 1], [0.3, 0.3, 0.36]),
    5,
  );
  private readonly sun = new PlaceMark([2.4, 2.0, 0.6], 16, 10);
  readonly object = handPlaced(
    new Group().add(
      this.small.group,
      ...this.paths.flatMap(({ lines }) => lines),
      ...this.rings.map(({ line }) => line),
      this.between,
      this.sun,
    ),
  );

  update(): void {
    const { simulation, object } = this;
    const view = meetingView(simulation);
    object.visible = view !== null;
    if (!view) return;
    place(object, GALACTIC_TO_ECLIPTIC, 1, scale([0, 0, 0], view.eye, -1));
    this.moveStars(view);
    this.drawMap(view);
  }

  private moveStars(view: MeetingView): void {
    const { shared, small } = this;
    const { outcome, myr, strength } = view;
    const { uniforms } = shared;
    for (let member = 0; member < MEMBER_COUNT; member++) {
      uniforms.uCentres.value[member].set(...memberAt(outcome.id, member, myr));
      uniforms.uAngles.value[member] = armAngle(member, myr);
      const left = (outcome.ends[member] - myr) / FADE_MYR;
      uniforms.uLights.value[member] = Math.min(1, Math.max(0, left));
    }
    const simulated = isSimulated(view);
    const { from, share, span } = framesAt(myr);
    shared.set({ uShare: share, uReach: span * SPEED_REACH });
    small.light(strength);
    const tracks = meetingStars();
    if (!this.stars && tracks) {
      this.stars = new SimulatedStars(shared, tracks);
      this.object.add(this.stars.group);
    }
    this.stars?.show(simulated ? from : 0);
    this.stars?.simulate(simulated);
    this.stars?.light(strength);
    this.sun.visible = simulated && tracks !== null && this.settings.toggles.labels;
    if (this.sun.visible) this.sun.position.set(...starAt(tracks!, EXAMPLE_SUN, myr));
  }

  private drawMap(view: MeetingView): void {
    const { outcome, myr, strength, eye } = view;
    const shown = this.settings.toggles.orbits;
    for (const { outcome: own, lines } of this.paths) {
      for (const line of lines) {
        line.visible = shown && own === outcome.id;
        line.material.set({ uNow: myr, uStrength: 0.8 * strength });
      }
    }
    const away = length(eye);
    for (const { radius, line } of this.rings) {
      const light = ringStrength(radius, away);
      line.visible = shown && light > 0;
      line.material.set({ uStrength: strength * light });
    }
    this.between.visible = shown && !isOne(outcome, myr);
    if (!this.between.visible) return;
    const ends = this.between.geometry.getAttribute('position');
    ends.setXYZ(0, ...memberAt(outcome.id, 0, myr));
    ends.setXYZ(1, ...memberAt(outcome.id, 1, myr));
    ends.needsUpdate = true;
    this.between.material.set({ uStrength: strength });
  }
}
