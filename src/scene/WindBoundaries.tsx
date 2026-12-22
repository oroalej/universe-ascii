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
} from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import {
  type ShieldedPlanet,
  shields,
  shieldStrength,
  solarWindAxes,
  windView,
} from '@/app/winds.ts';
import { AU_KM, TAU } from '@/core/constants.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import type { SkyFunction } from '@/core/math/sky.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import {
  bowWaveAt,
  heliopauseAt,
  HELIOSPHERE_AXES,
  TAIL_SEEN_AU,
  terminationShockAt,
} from '@/core/physics/heliosphere.ts';
import {
  BOW_SHOCK_NOSE,
  bowShockAt,
  MAGNETOPAUSE_NOSE,
  magnetopauseAt,
} from '@/core/physics/magnetosphere.ts';
import { barePlanets } from '@/core/physics/planetFields.ts';
import { boundaryFragment, boundaryVertex } from '@/render/shaders/winds.ts';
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

function boundary(geometry: BufferGeometry, look: Look): Boundary {
  const material = new ShaderMaterial({
    vertexShader: boundaryVertex,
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

/** An outline given as the distance at each angle from the nose, down to `tail` on the axis. */
function polar(at: (angle: number) => number, tail: number): Vector2[] {
  const points: Vector2[] = [];
  for (let i = 0; i <= RINGS; i++) {
    const angle = (Math.PI * i) / RINGS;
    const r = at(angle);
    const along = r * Math.cos(angle);
    if (!Number.isFinite(r) || along < tail * 1.3) break;
    points.push(new Vector2(Math.max(1e-6, r * Math.sin(angle)), along));
  }
  return points;
}

function group(...meshes: Mesh[]): Group {
  const object = new Group();
  object.matrixAutoUpdate = false;
  object.visible = false;
  object.add(...meshes);
  return object;
}

/** Sizes in au. */
const heliosphere = () => {
  const everywhere = -1e4;
  // Gone where IBEX lost sight of it.
  const tail = -TAIL_SEEN_AU - 50;
  return group(
    boundary(around(terminationShockAt, everywhere), {
      ...{ color: [1, 0.72, 0.3], strength: 0.5, sharpness: 3.2, tail: everywhere },
    }),
    boundary(around(heliopauseAt, tail), {
      ...{ color: [0.42, 0.68, 1], strength: 0.75, sharpness: 2.6, tail },
    }),
    // Dim, because it may not be there at all.
    boundary(around(bowWaveAt, -160), {
      ...{ color: [0.62, 0.42, 0.95], strength: 0.16, sharpness: 2.2, tail: -160 },
    }),
  );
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
  if (nose === undefined) return group(front);
  const edge = boundary(turned(polar(magnetopauseAt, -110)), {
    ...{ color: [0.35, 0.8, 1], strength: 0.75, sharpness: 2.4, tail: -110 },
  });
  edge.scale.setScalar(nose / MAGNETOPAUSE_NOSE);
  return group(edge, front);
};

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
      (Object.keys(shields) as ShieldedPlanet[]).map((id) => ({ id, object: shield(shields[id]) })),
    [],
  );

  useFrame(() => {
    const { toggles, motion } = useSettings.getState();
    const shown = toggles.solarWind && motion === null;
    const view = windView(simulation, shown);
    const sun = simulation.views.get('sun');
    setStrength(edges, view.heliosphere);
    if (edges.visible && sun) place(edges, HELIOSPHERE_AXES, AU_KM, sun.local);
    for (const { id, object } of around) {
      const planet = simulation.views.get(id);
      const strength = shown ? shieldStrength(simulation, id) * (id in barePlanets ? BARE : 1) : 0;
      const axes = strength > 0 ? solarWindAxes(simulation, id) : null;
      setStrength(object, axes ? strength : 0);
      if (axes && planet) place(object, axes, planet.body.radius.equatorial, planet.local);
    }
  });

  return (
    <>
      <primitive object={edges} />
      {around.map(({ id, object }) => (
        <primitive key={id} object={object} />
      ))}
    </>
  );
}
