import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import { HELIOSPHERE_AXES, solarWindAxes, windView } from '@/app/winds.ts';
import { AU_KM } from '@/core/constants.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { bowWaveAt, heliopauseAt, TERMINATION_SHOCK_AU } from '@/core/physics/heliosphere.ts';
import {
  BOW_SHOCK_NOSE,
  bowShockAt,
  EARTH_RADIUS_KM,
  magnetopauseAt,
} from '@/core/physics/magnetosphere.ts';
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

/** Turns an outline around the axis of the wind, which is y in the geometry. */
function boundary(outline: Vector2[], look: Look): Mesh<LatheGeometry, ShaderMaterial> {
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
  const mesh = new Mesh(new LatheGeometry(outline, 96), material);
  mesh.userData.strength = look.strength;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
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
const heliosphere = () =>
  group(
    boundary(
      polar(() => TERMINATION_SHOCK_AU, -1e4),
      { color: [1, 0.72, 0.3], strength: 0.5, sharpness: 3.2, tail: -1e4 },
    ),
    boundary(polar(heliopauseAt, -700), {
      ...{ color: [0.42, 0.68, 1], strength: 0.75, sharpness: 2.6, tail: -700 },
    }),
    // Dim, because it may not be there at all.
    boundary(polar(bowWaveAt, -160), {
      ...{ color: [0.62, 0.42, 0.95], strength: 0.16, sharpness: 2.2, tail: -160 },
    }),
  );

/** Sizes in radii of the Earth. */
const shield = () => {
  const bowShock = Array.from({ length: RINGS + 1 }, (_, i) => {
    const x = BOW_SHOCK_NOSE - 70 * (i / RINGS) ** 2;
    return new Vector2(Math.max(1e-6, bowShockAt(x)), x);
  });
  return group(
    boundary(polar(magnetopauseAt, -110), {
      ...{ color: [0.35, 0.8, 1], strength: 0.75, sharpness: 2.4, tail: -110 },
    }),
    boundary(bowShock, { color: [1, 0.52, 0.3], strength: 0.45, sharpness: 2.6, tail: -55 }),
  );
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
  for (const child of object.children as Mesh<LatheGeometry, ShaderMaterial>[]) {
    child.material.uniforms.uStrength.value = child.userData.strength * strength;
  }
}

/** The edges of the heliosphere, and the ones where the solar wind meets the Earth's magnetism. */
export function WindBoundaries() {
  const simulation = useSimulation();
  const edges = useMemo(() => heliosphere(), []);
  const earthShield = useMemo(() => shield(), []);

  useFrame(() => {
    const { toggles, motion } = useSettings.getState();
    const view = windView(simulation, toggles.solarWind && motion === null);
    const sun = simulation.views.get('sun');
    const earth = simulation.views.get('earth');
    setStrength(edges, view.heliosphere);
    if (edges.visible && sun) place(edges, HELIOSPHERE_AXES, AU_KM, sun.local);
    const axes = view.shield > 0 ? solarWindAxes(simulation) : null;
    setStrength(earthShield, axes ? view.shield : 0);
    if (axes && earth) place(earthShield, axes, EARTH_RADIUS_KM, earth.local);
  });

  return (
    <>
      <primitive object={edges} />
      <primitive object={earthShield} />
    </>
  );
}
