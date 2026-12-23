import {
  BufferGeometry,
  CustomBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MinEquation,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector3,
} from 'three';
import { type CraftView, PADS, relativeTo, ROCKS, sunlightOn } from '@/app/MissionFlight.ts';
import { followed } from '@/app/missionPath.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { uprightOn } from '@/app/starshipAttitude.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { groundRadius } from '@/core/bodies/shape.ts';
import { apply, applyTranspose, type Mat3, multiply, transpose } from '@/core/math/mat3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { type CraftLook, standsAt } from '@/core/missions/index.ts';
import { STARSHIP } from '@/core/missions/starship.ts';
import { addScaled, dot, length, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import { fireFragment, fireVertex } from '@/render/shaders/fire.ts';
import { shadowFragment, shadowVertex } from '@/render/shaders/spacecraft.ts';
import { CraftModel } from '@/scene/CraftModel.ts';
import { airLight } from '@/scene/MissionAir.ts';
import { type Dusty, EAGLE_DUST, LandingDust } from '@/scene/LandingDust.ts';
import {
  type Fire,
  type LoosePart,
  missionModel,
  type MissionModel,
  preparations,
} from '@/scene/missionModels.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

/** Fires grow and die down at this pace, per second. */
const FIRE_PACE = 5;
/** At this pace the middle of a craft moves to its new place after something came off. */
const SETTLES = 1.1;
/** Heights above the mean ground up to which the craft is in the middle of the view, and from which its parachute is, km. */
const PARACHUTE_KM: Partial<Record<CraftLook, { craft: number; parachute: number }>> = {
  parachutes: { craft: 0.25, parachute: 1 },
  'orion-mains': { craft: 0.25, parachute: 1 },
  'huygens-parachute': { craft: 15, parachute: 60 },
};
/** They must not rise out of the ground, or sink into it. */
const AT_REST: ReadonlySet<CraftLook> = new Set<CraftLook>([
  'huygens-landed',
  'afloat',
  'orion-afloat',
]);
/** The air thins out over this height, km. */
const AIR_KM = 16;
/** A craft that comes to rest in the shade gets dark at this pace, per second. */
const SHADES = 4;
/** Seconds between two steps of making the models of a mission. */
const PREPARES_EVERY = 0.15;
/** Shadows are drawn this far from the ground, m, and in km. */
const SHADOW = { above: 0.06, below: 0.4 };
/** What the ground looks like in them. On a comet the dust around it sends some light there, and on Mars the whole sky. */
const grey = (light: number): Vec3 => scale([0, 0, 0], [1.02, 1, 0.97], light);
const DARK = { moon: grey(0.05), comet: grey(0.07), mars: [0.3, 0.155, 0.085] } as const;
/** Bodies on which craft stand on level ground. */
const LEVEL: ReadonlySet<string> = new Set(['moon', 'mars']);
/** Sine of the height of the Sun below which shadows are too long to draw. At the pole of the Moon it is at 0.028. */
const LOWEST_SUN = 0.02;
/** The dust that engines raise on the Moon. When Eagle leaves, its lower half is in between. */
const RAISES_DUST: Partial<Record<CraftLook, Dusty>> = {
  eagle: { most: 1, ...EAGLE_DUST },
  'eagle-upper': { most: 0.4, ...EAGLE_DUST },
  // Its last engines are high up on its sides, so that less of it flies. How much is made up. Heights are of its middle.
  'moon-starship-landing': { most: 0.75, reach: 150, from: 120, full: 34 },
};
/** The Moon and the comet throw back little light, and the sunlit Earth a lot. */
const FILL = 0.2;

const fireGeometry = (() => {
  const tube = new CylinderGeometry(1, 1, 1, 28, 24, true).translate(0, 0.5, 0);
  // From the axis y to x, as the shader wants it.
  return tube.rotateZ(-Math.PI / 2);
})();

const createFireMaterial = () =>
  new GlowMaterial({
    // Their light adds up, and soot hides what is behind it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    vertexShader: fireVertex,
    fragmentShader: fireFragment,
    side: DoubleSide,
    uniforms: {
      ...{ uAt: 0, uWidth: 1, uLength: 1, uSpread: 1 },
      ...{ uColor: new Vector3(), uNose: 0, uPower: 0, uTime: 0, uSoot: 0, uRagged: 0, uEmpty: 0 },
    },
  });

/** One of the fires of a model. It still has to be told how strong it is. */
export function fireMesh({ at, width, length: far, spread, color, light, ...more }: Fire) {
  const { nose = 0, soot = 0, ragged = 0, aside } = more;
  const mesh = alwaysDrawn(new Mesh(fireGeometry, createFireMaterial()), 3);
  mesh.material.set({
    ...{ uAt: at, uWidth: width, uLength: far, uSpread: spread },
    uColor: scale([0, 0, 0], color, light),
    ...{ uNose: nose, uSoot: soot, uRagged: ragged },
  });
  if (aside) {
    mesh.position.set(...aside.from);
    mesh.rotation.y = aside.way;
  }
  return mesh;
}

const createShadowMaterial = () =>
  new SceneMaterial({
    vertexShader: shadowVertex,
    fragmentShader: shadowFragment,
    uniforms: { uGround: -1e9, uUpward: new Vector3(1, 0, 0), uLeft: new Vector3(...DARK.moon) },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    // The darker of the two, so that shadows on top of each other are no darker than one.
    blending: CustomBlending,
    blendEquation: MinEquation,
  });
/** For parts that move by themselves. */
const shadowMaterial = createShadowMaterial();

/** One look of a craft on the screen, with whatever comes off it. */
class Figure {
  readonly object = new Group();
  private readonly craft: CraftModel;
  private readonly fires: readonly ReturnType<typeof fireMesh>[];
  /** How wide each fire gets on the ground, and how much wider without air around it. */
  private readonly spreads: readonly (readonly [number, number])[];
  /** Seconds after the look began at which each of them starts and ends, and how long it takes to full power. */
  private readonly starts: readonly (readonly [from: number, until: number, grows: number])[];
  private readonly loose: readonly {
    mesh: Mesh;
    move: LoosePart['move'];
    shadow: Mesh | null;
    /** Its place among the fires. */
    glow: number;
  }[];
  /** Holds what has left the craft, turned as the craft was at that moment. */
  private readonly adrift = handPlaced(new Group());
  private left: { axes: Mat3; age: number } | null = null;
  private readonly shadow: Mesh<BufferGeometry, ReturnType<typeof createShadowMaterial>>;
  private readonly flat = new Matrix4();
  private power = 0;
  private shade = 1;
  private readonly ground: MissionModel['ground'];
  private readonly dust: LandingDust | null;

  constructor(look: CraftLook) {
    const { geometry, fires: own = [], loose = [], ground, dusty } = missionModel(look);
    const fires = [...own, ...loose.flatMap(({ glow }) => glow ?? [])];
    this.ground = ground;
    this.craft = new CraftModel(geometry, [1, 0.95, 0.85], dusty ? 0.055 : FILL, dusty);
    let glows = own.length;
    this.craft.model.add(this.adrift);
    this.loose = loose.map(({ geometry: part, move, casts, flat, glow, gone }) => {
      const mesh = this.craft.attach(part);
      if (gone) this.adrift.add(mesh);
      // Before the shadows that fall on it.
      if (flat) mesh.renderOrder = -1;
      const shadow = casts ? handPlaced(new Mesh(part, shadowMaterial), 1) : null;
      return { mesh, move, shadow, glow: glow ? glows++ : -1 };
    });
    this.spreads = fires.map(({ spread, unbound = 0 }) => [spread, unbound]);
    this.starts = fires.map(({ from = 0, until = 1e9, grows = 0.3 }) => [from, until, grows]);
    this.fires = fires.map((fire) => {
      const mesh = fireMesh(fire);
      this.craft.model.add(mesh);
      return mesh;
    });
    this.shadow = handPlaced(new Mesh(geometry.hull, createShadowMaterial()), 1);
    this.object.add(this.craft.object, this.shadow);
    this.dust = RAISES_DUST[look] ? new LandingDust(RAISES_DUST[look]) : null;
    if (this.dust) this.object.add(this.dust.object);
    for (const { shadow } of this.loose) if (shadow) this.object.add(shadow);
  }

  hide(): void {
    this.object.visible = false;
    this.power = 0;
    this.left = null;
  }

  /** @param shift where the place of the craft is on the axis of the model, m */
  show(
    simulation: Simulation,
    view: CraftView,
    shift: number,
    { delta, elapsed }: Pick<FrameState, 'delta' | 'elapsed'>,
  ): void {
    const sun = simulation.views.get('sun');
    const near = simulation.views.get(simulation.mission.stage.center);
    this.object.visible = false;
    if (!sun || !near) return;
    this.object.visible = true;
    const { axes, position, drawRadius, radius, pixels } = view;
    const enlargement = drawRadius / radius;
    const toSun = normalize([0, 0, 0], sub([0, 0, 0], sun.position, position));
    const up = normalize([0, 0, 0], sub([0, 0, 0], position, near.position));
    const local: Vec3 = [...view.local];
    if (axes) {
      const back = -shift * 1e-3 * enlargement;
      addScaled(local, local, [axes[0], axes[3], axes[6]], back);
    }
    const shade = standsAt(view.craft, simulation.snapshot.tdb)?.shade ?? 1;
    this.shade += (shade - this.shade) * (1 - Math.exp(-SHADES * delta));
    const sunlight = near === sun ? 1 : this.shade * sunlightOn(simulation, position, sun, near);
    // A bright ground fills the shadows, if it is close.
    const away = length(sub([0, 0, 0], position, near.position)) / near.body.radius.mean;
    const glow = near === sun ? 0 : Math.max(0, dot(up, toSun)) / away ** 2;
    this.craft.show({
      ...{ local, enlargement, drawRadius, pixels, axes, toSun, up, sunlight },
      earthlight: glow,
      ...airLight(near.body.id, (away - 1) * near.body.radius.mean, dot(up, toSun)),
      strength:
        pixels < 3 && (ROCKS.has(view.look) || PADS.has(view.look))
          ? 0
          : followed(simulation, view),
    });
    for (const { mesh, move } of this.loose) mesh.visible = move(mesh, view.age, elapsed);
    this.letGo(view, shift);
    const height = away * near.body.radius.mean - near.body.radius.mean;
    this.burn(view, 1 - Math.exp(-Math.max(0, height) / AIR_KM), { delta, elapsed });
    // The glow goes along with a part that burns up, and gets smaller with it, but does not turn.
    for (const { mesh, glow } of this.loose) {
      if (glow < 0) continue;
      const fire = this.fires[glow];
      fire.visible &&= mesh.visible;
      fire.position.copy(mesh.position);
      fire.scale.setScalar(Math.sqrt(mesh.scale.x));
    }
    this.cast(simulation, view, { toSun, sunlight, delta });
  }

  /** Turns back what no longer belongs to the craft, around the middle of that. */
  private letGo({ axes, age }: CraftView, shift: number): void {
    if (!axes) return;
    if (!this.left || age < this.left.age) this.left = { axes: [...axes], age };
    const back = multiply(transpose(axes), this.left.axes);
    const [a, b, c, d, e, f, g, h, i] = back;
    this.adrift.matrix.set(
      ...([a, b, c, shift - a * shift, d, e, f, -d * shift, g, h, i, -g * shift] as const),
      ...([0, 0, 0, 1] as const),
    );
    this.adrift.matrixWorldNeedsUpdate = true;
  }

  /** @param empty how little air is around it, 0 to 1 */
  private burn(
    { burning, age }: CraftView,
    empty: number,
    { delta, elapsed }: Pick<FrameState, 'delta' | 'elapsed'>,
  ): void {
    this.power += ((burning ? 1 : 0) - this.power) * (1 - Math.exp(-FIRE_PACE * delta));
    this.fires.forEach((fire, i) => {
      const [spread, unbound] = this.spreads[i];
      const [from, until, grows] = this.starts[i];
      const power =
        this.power * ramp(age, from - 0.05, from + grows) * (1 - ramp(age, until - grows, until));
      fire.visible = power > 0.01;
      fire.material.set({
        ...{ uPower: power, uTime: elapsed, uEmpty: empty },
        uSpread: spread + unbound * empty ** 2,
      });
    });
  }

  /** The shadow on level ground right below, and the dust that the engine raises there. */
  private cast(
    simulation: Simulation,
    view: CraftView,
    { toSun, sunlight, delta }: { toSun: Readonly<Vec3>; sunlight: number; delta: number },
  ): void {
    const { shadow, craft, flat, loose, dust, power } = this;
    shadow.visible = false;
    dust?.hide();
    for (const part of loose) if (part.shadow) part.shadow.visible = false;
    const below = this.groundBelow(simulation, view);
    if (!below || !craft.model.visible) return;
    const { up, height, upward } = below;
    const slant = dot(up, toSun);
    if (height > SHADOW.below || slant < LOWEST_SUN || sunlight === 0) return;
    const ground = addScaled([0, 0, 0], view.local, up, SHADOW.above * 1e-3 - height);
    dust?.show(ground, up, { height: height * 1e3, power, sunlight, delta });
    const level = dot(up, ground);
    const [a, b, c] = [0, 1, 2].map((row) =>
      [0, 1, 2].map((k) => (row === k ? 1 : 0) - (toSun[row] * up[k]) / slant),
    );
    const move = toSun.map((value) => (value * level) / slant);
    flat.set(...([...a, move[0], ...b, move[1], ...c, move[2], 0, 0, 0, 1] as Matrix4Row));
    shadow.matrix.multiplyMatrices(flat, craft.model.matrix);
    shadow.matrixWorldNeedsUpdate = true;
    shadow.visible = true;
    shadow.material.set({ uGround: -height * 1e3 - 0.02, uUpward: upward });
    const { center } = simulation.mission.stage;
    const uLeft = this.ground ? DARK.comet : DARK[center === 'mars' ? 'mars' : 'moon'];
    for (const { material } of [shadow, { material: shadowMaterial }]) material.set({ uLeft });
    for (const { mesh, shadow: own } of loose) {
      if (!own || !mesh.visible) continue;
      mesh.updateMatrix();
      own.matrix.multiplyMatrices(shadow.matrix, mesh.matrix);
      own.matrixWorldNeedsUpdate = true;
      own.visible = true;
    }
  }

  /** Level ground below it: its way up, also on the axes of the craft, and how far it is down there, km. */
  private groundBelow(
    simulation: Simulation,
    view: CraftView,
  ): { up: Vec3; upward: Readonly<Vec3>; height: number } | null {
    const { ground } = this;
    if (ground && view.axes) {
      const { normal, below } = ground;
      return { up: apply([0, 0, 0], view.axes, normal), upward: normal, height: below * 1e-3 };
    }
    const { center } = simulation.mission.stage;
    const body = bodyById(center);
    const own = relativeTo(simulation, view, center);
    if (!LEVEL.has(center) || !body || !own) return null;
    const { up } = uprightOn(simulation, center, own.position);
    const place = applyTranspose([0, 0, 0], bodyAxes(body, simulation.snapshot.tdb), own.position);
    const height = length(place) - groundRadius(body.radius, place);
    return { up, upward: [1, 0, 0], height };
  }
}

type Matrix4Row = Parameters<Matrix4['set']>;

/** The craft of the mission that is replayed. */
export class MissionCraft extends SceneLayer {
  readonly object = new Group();
  /** One for each look of each craft, as "craft look". */
  private readonly figures = new Map<string, Figure>();
  /** For each craft, its look in the last frame, and the place on its axis that was in the middle of the view, m. */
  private readonly last = new Map<string, { look: CraftLook; middle: number }>();
  /** The mission whose models are being made, and what is left to do. */
  private preparing: { id: string; steps: (() => void)[]; wait: number } | null = null;

  update({ delta, elapsed }: FrameState): void {
    const { simulation, figures, last } = this;
    this.prepare(delta);
    const { list } = simulation.flight;
    const shown = new Set<string>();
    for (const view of list) {
      if (!view.available) {
        last.delete(view.craft.id);
        continue;
      }
      const key = `${view.craft.id} ${view.look}`;
      let figure = figures.get(key);
      if (!figure) {
        figure = new Figure(view.look);
        figures.set(key, figure);
        this.object.add(figure.object);
      }
      figure.show(simulation, view, this.middleOf(view, delta), { delta, elapsed });
      shown.add(key);
    }
    for (const [key, figure] of figures) if (!shown.has(key)) figure.hide();
    if (list.length === 0) last.clear();
  }

  /** Makes one model after another while the first stage plays, and not when each of them comes into view. */
  private prepare(delta: number): void {
    const { active, story } = this.simulation.mission;
    if (!active) return;
    if (this.preparing?.id !== story.id) {
      this.preparing = { id: story.id, steps: preparations(story), wait: 0 };
    }
    const { preparing } = this;
    preparing.wait -= delta;
    if (preparing.wait > 0) return;
    preparing.wait = PREPARES_EVERY;
    preparing.steps.shift()?.();
  }

  /** When a stage falls off, what is left stays where it was, and only then moves to the middle of the view. */
  private middleOf(view: CraftView, delta: number): number {
    const { look, craft } = view;
    const before = this.last.get(craft.id);
    const wanted = missionModel(look).origin * this.roomBelow(view);
    const same =
      before && (before.look === look || (FAMILY[look] && FAMILY[look] === FAMILY[before.look]));
    const moved = before ? (STARTS_AT[before.look] ?? 0) - (STARTS_AT[look] ?? 0) : 0;
    const from = same && !AT_REST.has(look) ? before.middle + moved : wanted;
    const middle = from + (wanted - from) * (1 - Math.exp(-SETTLES * delta));
    this.last.set(craft.id, { look, middle });
    return middle;
  }

  /** What hangs from a parachute must not end up in the ground: 0 at a landing, 1 high above it. */
  private roomBelow({ look, position }: CraftView): number {
    const range = PARACHUTE_KM[look];
    if (!range) return 1;
    const { mission, views, snapshot } = this.simulation;
    const near = views.get(mission.stage.center);
    if (!near?.available) return 1;
    // Above the flattened ground.
    const place = sub([0, 0, 0], position, near.position);
    applyTranspose(place, bodyAxes(near.body, snapshot.tdb), place);
    const height = length(place) - groundRadius(near.body.radius, place);
    return Math.min(1, Math.max(0, (height - range.craft) / (range.parachute - range.craft)));
  }
}

/** Where on the axis of all of a rocket the upper part of it begins that is left, m. */
const STARTS_AT: Partial<Record<CraftLook, number>> = { 'moon-starship': STARSHIP.booster };

/** Looks that measure the same thing along x. */
const FAMILY: Partial<Record<CraftLook, string>> = {
  'saturn-v': 'saturn',
  'saturn-v-upper': 'saturn',
  'saturn-v-bare': 'saturn',
  'third-stage': 'saturn',
  turnaround: 'saturn',
  'apollo-stack': 'docked',
  'apollo-docked': 'docked',
  'apollo-reunited': 'docked',
  columbia: 'docked',
  eagle: 'eagle',
  'eagle-landed': 'eagle',
  'eagle-upper': 'eagle',
  sls: 'sls',
  'sls-core': 'sls',
  'sls-bare': 'sls',
  'icps-orion': 'sls',
  orion: 'sls',
  'orion-capsule': 'orion',
  'orion-burnt': 'orion',
  'orion-drogues': 'orion',
  'orion-mains': 'orion',
  capsule: 'capsule',
  drogues: 'capsule',
  parachutes: 'capsule',
  huygens: 'huygens',
  'huygens-parachute': 'huygens',
  'huygens-landed': 'huygens',
  'moon-stack': 'moon-starship',
  'moon-starship': 'moon-starship',
};
