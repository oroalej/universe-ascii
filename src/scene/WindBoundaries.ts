import {
  BufferGeometry,
  DoubleSide,
  Group,
  type IUniform,
  LatheGeometry,
  Mesh,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { WindClock } from '@/app/WindClock.ts';
import {
  shieldedPlanets,
  shieldNow,
  shieldStrength,
  solarWindAxes,
  windView,
} from '@/app/winds.ts';
import { AU_KM, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import type { SkyFunction } from '@/core/math/sky.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import {
  bowWaveAt,
  HELIOSPHERE_AXES,
  type HeliosphereEdge,
  RIPPLE_WAVES,
  ripplesAt,
  sizeOf,
  TAIL_SEEN_AU,
  usualEdges,
} from '@/core/physics/heliosphere.ts';
import {
  BOW_SHOCK_NOSE,
  type Magnetopause,
  MAGNETOPAUSE_NOSE,
  magnetopauseAt,
  waveGrowth,
  wavePhase,
  type Waves,
  wavesUntil,
} from '@/core/physics/magnetosphere.ts';
import { isBare } from '@/core/physics/planetFields.ts';
import {
  type PlanetShield,
  planetWaves,
  type ShieldedPlanet,
  shockAt,
  usualShields,
} from '@/core/physics/planetShields.ts';
import {
  boundaryFragment,
  magnetopauseVertex,
  rippledVertex,
  steadyVertex,
} from '@/render/shaders/winds.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

interface Look {
  color: Vec3;
  strength: number;
  /** Higher draws a thinner rim. */
  sharpness: number;
  /** Where it has faded out, along the axis; negative is downwind. */
  tail: number;
}

const RINGS = 96;
/** A shock right in front of a planet would outshine everything that is inside. */
const BARE = 0.4;

const createMaterial = <U extends object>(look: Look, vertexShader: string, moving: U) =>
  new GlowMaterial({
    vertexShader,
    fragmentShader: boundaryFragment,
    side: DoubleSide,
    forceSinglePass: true,
    uniforms: {
      uColor: new Vector3(...look.color),
      uStrength: 0,
      uSharpness: look.sharpness,
      uTail: look.tail,
      ...moving,
    },
  });

/**
 * A surface where two winds or fields meet, drawn as a thin rim. With `moving`, a shader of its own puts
 * the surface in place, from uniforms that change with the date.
 */
class Boundary<U extends object = object> extends Mesh<
  BufferGeometry,
  ReturnType<typeof createMaterial<U>>
> {
  private readonly strength: number;

  constructor(
    geometry: BufferGeometry,
    look: Look,
    { vertexShader, uniforms }: { vertexShader: string; uniforms: U },
  ) {
    super(geometry, createMaterial(look, vertexShader, uniforms));
    this.strength = look.strength;
    alwaysDrawn(this, 1);
  }

  dim(strength: number): void {
    (this.material.uniforms.uStrength as IUniform<number>).value = this.strength * strength;
  }
}

/** For surfaces that keep their shape. */
const STILL = { vertexShader: steadyVertex, uniforms: {} };

/** Turns an outline around the axis of the wind, which is y in the geometry. */
const turned = (outline: Vector2[]) => new LatheGeometry(outline, 96);

/**
 * A surface of any shape around the Sun, open where it has gone past `tail` on the axis. The nose is
 * on y in the geometry, north on x and port on z, as in the turned ones.
 */
function around(edge: SkyFunction, tail: number): BufferGeometry {
  const sectors = 160;
  const positions: number[] = [];
  const faces: number[] = [];
  for (let ring = 0; ring <= RINGS; ring++) {
    const angle = (Math.PI * Math.min(RINGS - 0.01, Math.max(0.01, ring))) / RINGS;
    const row: number[] = [];
    let furthest = Infinity;
    for (let sector = 0; sector < sectors; sector++) {
      const turn = (TAU * sector) / sectors;
      const off = Math.sin(angle);
      const toward: Vec3 = [Math.cos(angle), off * Math.cos(turn), off * Math.sin(turn)];
      const r = edge(toward);
      row.push(r * toward[2], r * toward[0], r * toward[1]);
      furthest = Math.min(furthest, r * toward[0]);
    }
    if (furthest < tail * 1.6) break;
    positions.push(...row);
    if (ring === 0) continue;
    for (let sector = 0; sector < sectors; sector++) {
      const next = (sector + 1) % sectors;
      const [a, b] = [(ring - 1) * sectors + sector, (ring - 1) * sectors + next];
      faces.push(a, a + sectors, b, b, a + sectors, b + sectors);
    }
  }
  const geometry = geometryOf({ position: [positions, 3] }, faces);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A grid over the edge of a magnetic field down to `tail` on the axis. The shader puts it in place, so
 * it only holds where each point is by angle, and what the waves have done on their way there.
 */
function magnetopauseGrid(usual: Magnetopause, tail: number, waves?: Waves): BufferGeometry {
  const size = usual.nose / MAGNETOPAUSE_NOSE;
  const sectors = 128;
  const places: number[] = [];
  const crests: number[] = [];
  const faces: number[] = [];
  let [angle, run] = [1e-4, 0];
  for (let row = 0; magnetopauseAt(angle, usual) * Math.cos(angle) > tail * 1.6; row++) {
    const r = magnetopauseAt(angle, usual);
    // Distance along the edge for each radian: across, and outwards.
    const pace = r * Math.hypot(1, usual.flare * Math.tan(angle / 2));
    const crest = waves ? wavesUntil(run, waves) : 0;
    const aside = 0.001 * size;
    const more = waves ? ((wavesUntil(run + aside, waves) - crest) / aside) * pace : 0;
    const grown = waves ? waveGrowth(run, waves) : 0;
    for (let sector = 0; sector < sectors; sector++) {
      places.push(angle, (TAU * sector) / sectors);
      crests.push(crest, more, grown);
      if (row === 0) continue;
      const next = (sector + 1) % sectors;
      const [a, b] = [(row - 1) * sectors + sector, (row - 1) * sectors + next];
      faces.push(a, a + sectors, b, b, a + sectors, b + sectors);
    }
    // Enough points for every wave.
    const step = size * Math.max(0.5, Math.min(2, run / size / 40));
    angle += step / pace;
    run += step;
  }
  // Not used by the shader, but three.js counts the points by it.
  const position = new Float32Array((places.length / 2) * 3);
  return geometryOf({ position: [position, 3], aPlace: [places, 2], aCrests: [crests, 3] }, faces);
}

/** Surfaces around one body. Their geometry has the axis of the wind on y. */
abstract class Boundaries extends Group {
  constructor() {
    super();
    this.matrixAutoUpdate = false;
    this.visible = false;
  }

  /** @param strength 0 hides them */
  dim(strength: number): void {
    this.visible = strength > 0;
    for (const child of this.children as Boundary[]) child.dim(strength);
  }

  /** @param axes the first column points along the axis of the shapes */
  stand(axes: Readonly<Mat3>, size: number, at: Readonly<Vec3>): void {
    const [a, b, c, d, e, f, g, h, i] = axes;
    // Their x and z may lie any way round.
    place(this, [c, a, b, f, d, e, i, g, h], size, at);
  }
}

/** An edge of the heliosphere that swells, shrinks and ripples with the date. */
class RippledEdge extends Boundary<{ uSize: number; uHeight: number; uWaves: Vector4[] }> {
  private readonly edge: HeliosphereEdge;

  constructor(edge: HeliosphereEdge, look: Look) {
    super(around(usualEdges[edge], look.tail), look, {
      vertexShader: rippledVertex(RIPPLE_WAVES.length),
      uniforms: {
        uSize: 1,
        uHeight: 0,
        // On the axes of the geometry.
        uWaves: RIPPLE_WAVES.map(([x, y, z]) => new Vector4(z, x, y, 0)),
      },
    });
    this.edge = edge;
  }

  moveTo(tdb: number): void {
    const { height, phases } = ripplesAt(this.edge, tdb);
    const { uSize, uHeight, uWaves } = this.material.uniforms;
    uSize.value = sizeOf(this.edge, tdb);
    uHeight.value = height;
    uWaves.value.forEach((wave, i) => (wave.w = phases[i]));
  }
}

/** Sizes in au. */
class Heliosphere extends Boundaries {
  private readonly shock = new RippledEdge('termination-shock', {
    ...{ color: [1, 0.72, 0.3], strength: 0.5, sharpness: 3.2 },
    // All around the Sun.
    tail: -1e4,
  });
  private readonly heliopause = new RippledEdge('heliopause', {
    ...{ color: [0.42, 0.68, 1], strength: 0.75, sharpness: 2.6 },
    // Gone where IBEX lost sight of it.
    tail: -TAIL_SEEN_AU - 50,
  });
  /** Dim, because it may not be there at all. */
  private readonly bowWave = new Boundary(
    around(bowWaveAt, -160),
    { color: [0.62, 0.42, 0.95], strength: 0.16, sharpness: 2.2, tail: -160 },
    STILL,
  );

  constructor() {
    super();
    this.add(this.shock, this.heliopause, this.bowWave);
  }

  moveTo(tdb: number): void {
    this.shock.moveTo(tdb);
    this.heliopause.moveTo(tdb);
  }
}

const createFieldEdge = (id: ShieldedPlanet, usual: Magnetopause) => {
  const tail = (-110 * usual.nose) / MAGNETOPAUSE_NOSE;
  return new Boundary(
    magnetopauseGrid(usual, tail, planetWaves[id]),
    { color: [0.35, 0.8, 1], strength: 0.75, sharpness: 2.4, tail },
    {
      vertexShader: magnetopauseVertex,
      uniforms: {
        uNose: usual.nose,
        uFlare: usual.flare,
        uWaves: 0,
        uMorning: planetWaves[id]?.morning ?? 0,
        uPhase: 0,
      },
    },
  );
};

const createShock = (id: ShieldedPlanet) => {
  const { shock } = usualShields[id];
  const depth = (70 * shock) / BOW_SHOCK_NOSE;
  const outline = Array.from({ length: RINGS + 1 }, (_, i) => {
    const x = shock - depth * (i / RINGS) ** 2;
    return new Vector2(Math.max(1e-6, shockAt(id, x)), x);
  });
  const look: Look = {
    ...{ color: [1, 0.52, 0.3], strength: 0.45, sharpness: 2.6, tail: -0.8 * depth },
  };
  return new Boundary(turned(outline), look, STILL);
};

/** Seconds of watching between two waves at least, so that they can be followed by eye. */
const WAVE_SECONDS = 3.3;

/** Edge of a planet's magnetic field and the shock in front of it, in radii. Some only have a shock. */
class Shield extends Boundaries {
  readonly planet: ShieldedPlanet;
  readonly clock: WindClock;
  private readonly shock: Boundary;
  private readonly edge: ReturnType<typeof createFieldEdge> | null;

  constructor(id: ShieldedPlanet) {
    super();
    this.planet = id;
    const seconds = planetWaves[id]?.periodSeconds ?? 0;
    this.clock = new WindClock(seconds / WAVE_SECONDS / SECONDS_PER_DAY);
    const { edge } = usualShields[id];
    this.shock = createShock(id);
    this.edge = edge ? createFieldEdge(id, edge) : null;
    if (this.edge) this.add(this.edge);
    this.add(this.shock);
  }

  /** Fits the shapes to the wind of the moment. */
  fit(now: PlanetShield): void {
    const { planet, shock, edge, clock } = this;
    shock.scale.setScalar(now.shock / usualShields[planet].shock);
    if (!edge || !now.edge) return;
    edge.material.set({
      uNose: now.edge.nose,
      uFlare: now.edge.flare,
      uWaves: now.waves,
      uPhase: wavePhase(clock.days, planetWaves[planet]),
    });
  }
}

/** The edges of the heliosphere, and the ones where the solar wind meets the planets. */
export class WindBoundaries extends SceneLayer {
  private readonly heliosphere = new Heliosphere();
  private readonly shields = shieldedPlanets.map((id) => new Shield(id));
  readonly object = new Group().add(this.heliosphere, ...this.shields);

  update({ delta }: FrameState): void {
    const { simulation, heliosphere, shields } = this;
    const { toggles, motion } = this.settings;
    const shown = toggles.solarWind && motion === null;
    const sun = simulation.views.get('sun');
    heliosphere.dim(windView(simulation, shown).heliosphere);
    if (heliosphere.visible && sun) {
      heliosphere.moveTo(simulation.snapshot.tdb);
      heliosphere.stand(HELIOSPHERE_AXES, AU_KM, sun.local);
    }
    for (const shield of shields) {
      const { planet: id } = shield;
      shield.clock.update(simulation, delta);
      const planet = simulation.views.get(id);
      const strength = shown ? shieldStrength(simulation, id) * (isBare(id) ? BARE : 1) : 0;
      const axes = strength > 0 ? solarWindAxes(simulation, id) : null;
      const now = axes && shieldNow(simulation, id);
      shield.dim(now ? strength : 0);
      if (!axes || !now || !planet) continue;
      shield.fit(now);
      shield.stand(axes, planet.body.radius.equatorial, planet.local);
    }
  }
}
