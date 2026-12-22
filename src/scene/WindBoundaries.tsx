import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import { WindClock } from '@/app/WindClock.ts';
import {
  type ShieldedPlanet,
  shields,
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
  bowShockAt,
  MAGNETOPAUSE_FLARE,
  MAGNETOPAUSE_NOSE,
  magnetopauseAt,
  shieldAt,
  waveGrowth,
  wavePhase,
  wavesUntil,
} from '@/core/physics/magnetosphere.ts';
import { barePlanets } from '@/core/physics/planetFields.ts';
import {
  boundaryFragment,
  magnetopauseVertex,
  rippledVertex,
  steadyVertex,
} from '@/render/shaders/winds.ts';
import { useSettings } from '@/state/settings.ts';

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

type Boundary = Mesh<BufferGeometry, ShaderMaterial>;

/** Shape of a boundary that moves: how to draw it, and what changes from frame to frame. */
interface Moving {
  vertexShader: string;
  uniforms: Record<string, { value: unknown }>;
}

function boundary(geometry: BufferGeometry, look: Look, moving?: Moving): Boundary {
  const material = new ShaderMaterial({
    vertexShader: moving?.vertexShader ?? steadyVertex,
    fragmentShader: boundaryFragment,
    blending: AdditiveBlending,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new Vector3(...look.color) },
      uStrength: { value: 0 },
      uSharpness: { value: look.sharpness },
      uTail: { value: look.tail },
      ...moving?.uniforms,
    },
  });
  const mesh = new Mesh(geometry, material);
  mesh.userData.strength = look.strength;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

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
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A grid over the magnetopause down to `tail` on the axis. The shader puts it in place, so it only
 * holds where each point is by angle, and what the waves have done on their way there.
 */
function magnetopauseGrid(tail: number): BufferGeometry {
  const sectors = 128;
  const places: number[] = [];
  const crests: number[] = [];
  const faces: number[] = [];
  let [angle, run] = [1e-4, 0];
  for (let row = 0; magnetopauseAt(angle) * Math.cos(angle) > tail * 1.6; row++) {
    const r = magnetopauseAt(angle);
    // Distance along the edge for each radian: across, and outwards.
    const pace = r * Math.hypot(1, MAGNETOPAUSE_FLARE * Math.tan(angle / 2));
    const more = ((wavesUntil(run + 0.01) - wavesUntil(run)) / 0.01) * pace;
    for (let sector = 0; sector < sectors; sector++) {
      places.push(angle, (TAU * sector) / sectors);
      crests.push(wavesUntil(run), more, waveGrowth(run));
      if (row === 0) continue;
      const next = (sector + 1) % sectors;
      const [a, b] = [(row - 1) * sectors + sector, (row - 1) * sectors + next];
      faces.push(a, a + sectors, b, b, a + sectors, b + sectors);
    }
    // Enough points for every wave.
    const step = Math.max(0.5, Math.min(2, run / 40));
    angle += step / pace;
    run += step;
  }
  const geometry = new BufferGeometry();
  // Not used by the shader, but three.js counts the points by it.
  geometry.setAttribute('position', new Float32BufferAttribute((places.length / 2) * 3, 3));
  geometry.setAttribute('aPlace', new Float32BufferAttribute(places, 2));
  geometry.setAttribute('aCrests', new Float32BufferAttribute(crests, 3));
  geometry.setIndex(faces);
  return geometry;
}

function group(...meshes: Mesh[]): Group {
  const object = new Group();
  object.matrixAutoUpdate = false;
  object.visible = false;
  object.add(...meshes);
  return object;
}

/** An edge of the heliosphere that swells, shrinks and ripples with the date. */
const rippled = (edge: HeliosphereEdge, tail: number, look: Omit<Look, 'tail'>) =>
  boundary(
    around(usualEdges[edge], tail),
    { ...look, tail },
    {
      vertexShader: rippledVertex(RIPPLE_WAVES.length),
      uniforms: {
        uSize: { value: 1 },
        uHeight: { value: 0 },
        // On the axes of the geometry.
        uWaves: { value: RIPPLE_WAVES.map(([x, y, z]) => new Vector4(z, x, y, 0)) },
      },
    },
  );

function moveEdge({ material }: Boundary, edge: HeliosphereEdge, tdb: number): void {
  const { height, phases } = ripplesAt(edge, tdb);
  material.uniforms.uSize.value = sizeOf(edge, tdb);
  material.uniforms.uHeight.value = height;
  (material.uniforms.uWaves.value as Vector4[]).forEach((wave, i) => (wave.w = phases[i]));
}

/** Sizes in au. */
const heliosphere = () => {
  const everywhere = -1e4;
  // Gone where IBEX lost sight of it.
  const tail = -TAIL_SEEN_AU - 50;
  const shock = rippled('termination-shock', everywhere, {
    ...{ color: [1, 0.72, 0.3], strength: 0.5, sharpness: 3.2 },
  });
  const heliopause = rippled('heliopause', tail, {
    ...{ color: [0.42, 0.68, 1], strength: 0.75, sharpness: 2.6 },
  });
  // Dim, because it may not be there at all.
  const bowWave = boundary(around(bowWaveAt, -160), {
    ...{ color: [0.62, 0.42, 0.95], strength: 0.16, sharpness: 2.2, tail: -160 },
  });
  return { object: group(shock, heliopause, bowWave), shock, heliopause };
};

/**
 * Edge of a magnetic field and the shock in front of it, or only the shock. The shapes were measured
 * at the Earth. For other planets they are made as large as was found there.
 */
const shield = ({ nose, shock }: { nose?: number; shock: number }) => {
  const bowShock = Array.from({ length: RINGS + 1 }, (_, i) => {
    const x = BOW_SHOCK_NOSE - 70 * (i / RINGS) ** 2;
    return new Vector2(Math.max(1e-6, bowShockAt(x)), x);
  });
  const front = boundary(turned(bowShock), {
    ...{ color: [1, 0.52, 0.3], strength: 0.45, sharpness: 2.6, tail: -55 },
  });
  front.scale.setScalar(shock / BOW_SHOCK_NOSE);
  if (nose === undefined) return { object: group(front), front };
  const edge = boundary(
    magnetopauseGrid(-110),
    { color: [0.35, 0.8, 1], strength: 0.75, sharpness: 2.4, tail: -110 },
    {
      vertexShader: magnetopauseVertex,
      uniforms: {
        uNose: { value: MAGNETOPAUSE_NOSE },
        uFlare: { value: MAGNETOPAUSE_FLARE },
        uWaves: { value: 0 },
        uPhase: { value: 0 },
      },
    },
  );
  edge.scale.setScalar(nose / MAGNETOPAUSE_NOSE);
  return { object: group(edge, front), front, edge };
};

/** The shield of the Earth in the wind of the moment. No other planet has a record of its wind. */
function moveShield({ front, edge }: ReturnType<typeof shield>, tdb: number, days: number): void {
  const { nose, flare, size, waves } = shieldAt(tdb);
  front.scale.setScalar(size);
  if (!edge) return;
  const { uniforms } = edge.material;
  uniforms.uNose.value = nose;
  uniforms.uFlare.value = flare;
  uniforms.uWaves.value = waves;
  uniforms.uPhase.value = wavePhase(days);
}

/** Seconds of flight per second at most, so that the waves can be followed by eye. */
const WAVE_PACE = 60;

/** @param axes the first column points along the axis of the shapes */
function place(object: Group, axes: Readonly<Mat3>, scale: number, at: Readonly<Vec3>): void {
  const [a, b, c, d, e, f, g, h, i] = axes.map((value) => value * scale);
  // The geometry has its axis on y. Its x and z may lie any way round.
  object.matrix.set(...[c, a, b, at[0]], ...[f, d, e, at[1]], ...[i, g, h, at[2]], ...[0, 0, 0, 1]);
  object.matrixWorldNeedsUpdate = true;
}

function setStrength(object: Group, strength: number): void {
  object.visible = strength > 0;
  for (const child of object.children as Boundary[]) {
    child.material.uniforms.uStrength.value = child.userData.strength * strength;
  }
}

/** The edges of the heliosphere, and the ones where the solar wind meets the planets. */
export function WindBoundaries() {
  const simulation = useSimulation();
  const edges = useMemo(() => heliosphere(), []);
  const around = useMemo(
    () =>
      (Object.keys(shields) as ShieldedPlanet[]).map((id) => ({ id, parts: shield(shields[id]) })),
    [],
  );
  const waveClock = useMemo(() => new WindClock(WAVE_PACE / SECONDS_PER_DAY), []);

  useFrame((_, delta) => {
    const { tdb } = simulation.snapshot;
    waveClock.update(simulation, delta);
    const { toggles, motion } = useSettings.getState();
    const shown = toggles.solarWind && motion === null;
    const view = windView(simulation, shown);
    const sun = simulation.views.get('sun');
    setStrength(edges.object, view.heliosphere);
    if (edges.object.visible && sun) {
      moveEdge(edges.shock, 'termination-shock', tdb);
      moveEdge(edges.heliopause, 'heliopause', tdb);
      place(edges.object, HELIOSPHERE_AXES, AU_KM, sun.local);
    }
    for (const { id, parts } of around) {
      const { object } = parts;
      const planet = simulation.views.get(id);
      const strength = shown ? shieldStrength(simulation, id) * (id in barePlanets ? BARE : 1) : 0;
      const axes = strength > 0 ? solarWindAxes(simulation, id) : null;
      setStrength(object, axes ? strength : 0);
      if (!axes || !planet) continue;
      if (id === 'earth') moveShield(parts, tdb, waveClock.days);
      place(object, axes, planet.body.radius.equatorial, planet.local);
    }
  });

  return (
    <>
      <primitive object={edges.object} />
      {around.map(({ id, parts }) => (
        <primitive key={id} object={parts.object} />
      ))}
    </>
  );
}
