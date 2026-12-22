import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Line,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { gmOf, systemGm } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { sub, type Vec3 } from '@/core/math/vec3.ts';
import { osculatingOrbit, type OsculatingOrbit } from '@/core/physics/orbit.ts';
import { orbitFragment, orbitVertex } from '@/render/shaders/lines.ts';
import { useSettings } from '@/state/settings.ts';

const HALF_POINTS = 512;

/** Eccentric anomaly offsets from -pi to pi, packed closely around the body for smooth close-ups. */
const orbitGeometry = (() => {
  const offsets: number[] = [];
  for (let i = -HALF_POINTS; i <= HALF_POINTS; i++) {
    const u = i / HALF_POINTS;
    offsets.push(Math.PI * Math.sign(u) * (0.35 * Math.abs(u) + 0.65 * Math.abs(u) ** 3));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('aOffset', new Float32BufferAttribute(offsets, 1));
  // Three.js takes the vertex count from "position", which the shader does not use.
  geometry.setAttribute('position', new Float32BufferAttribute(offsets.length * 3, 3));
  return geometry;
})();

/** GM that governs the relative motion of a body and the thing it orbits. */
function orbitGm(body: BodyDefinition): number {
  if (body.kind === 'moon' && body.parent) return gmOf(body.parent) + gmOf(body.id);
  return gmOf('sun') + systemGm(body.id);
}

/**
 * The ellipse the body follows at this instant, from its actual position and velocity.
 * Planets use their system's centre of mass, which does not wobble with every orbit of a moon.
 */
export function currentOrbit(simulation: Simulation, body: BodyDefinition): OsculatingOrbit | null {
  if (!body.parent) return null;
  const { tdb } = simulation.snapshot;
  const center = simulation.snapshot.get(body.parent);
  const own = createState();
  const found =
    body.kind === 'moon'
      ? copyState(simulation.snapshot.get(body.id), own)
      : simulation.system.barycenterStateAt(body.id, tdb, own);
  if (!center || !found) return null;
  sub(own.position, own.position, center.position);
  sub(own.velocity, own.velocity, center.velocity);
  return osculatingOrbit(own, orbitGm(body));
}

function copyState(from: StateVector | undefined, to: StateVector): boolean {
  if (!from) return false;
  to.position = [...from.position];
  to.velocity = [...from.velocity];
  return true;
}

const scratch: Vec3 = [0, 0, 0];
const setEcliptic = (out: Vector3, icrf: Readonly<Vec3>) =>
  out.set(...apply(scratch, ICRF_TO_ECLIPTIC, icrf));

/**
 * Next to a planet, the orbits of everything else are only distant lines across the view. They
 * fade as the camera gets close compared with the size of the orbit.
 */
function nearness(view: BodyView, focusId: string, semiMajorAxis: number, zoom: number): number {
  const { id, kind, parent } = view.body;
  const local = id === focusId || (kind === 'moon' && parent === focusId);
  if (local) return 1;
  const floor = kind === 'planet' ? 0.12 : 0;
  return Math.min(1, Math.max(floor, (zoom * 6) / semiMajorAxis));
}

function strength(view: BodyView, focusId: string): number {
  const { kind, id, parent } = view.body;
  const focused = id === focusId ? 1.35 : 1;
  switch (kind) {
    case 'planet':
      return 0.8 * focused;
    case 'moon':
      return (parent === focusId || id === focusId ? 0.5 : 0.3) * focused * view.presence;
    default:
      return (id === focusId ? 0.7 : 0.17) * focused;
  }
}

export function OrbitLine({ id }: { id: string }) {
  const simulation = useSimulation();
  const line = useMemo(() => {
    const color = simulation.views.get(id)?.body.appearance.color ?? [1, 1, 1];
    const material = new ShaderMaterial({
      vertexShader: orbitVertex,
      fragmentShader: orbitFragment,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uBody: { value: new Vector3() },
        uMajor: { value: new Vector3() },
        uMinor: { value: new Vector3() },
        uAnomaly: { value: 0 },
        uColor: { value: new Vector3(...color) },
        uStrength: { value: 0 },
      },
    });
    const object = new Line(orbitGeometry, material);
    object.frustumCulled = false;
    object.renderOrder = 1;
    return object;
  }, [id, simulation]);

  useFrame(() => {
    const view = simulation.views.get(id);
    const { toggles, motion, focusId } = useSettings.getState();
    // Moving with the Sun, a planet's path is no longer a closed ellipse; trails replace it.
    const hidden = !toggles.orbits || (motion !== null && view?.body.kind !== 'moon');
    line.visible = false;
    if (!view?.available || hidden || view.presence === 0) return;
    const orbit = currentOrbit(simulation, view.body);
    if (!orbit) return;
    line.visible = true;
    const { uniforms } = line.material as ShaderMaterial;
    uniforms.uBody.value.set(...view.local);
    setEcliptic(uniforms.uMajor.value, orbit.major);
    setEcliptic(uniforms.uMinor.value, orbit.minor);
    uniforms.uAnomaly.value = orbit.eccentricAnomaly;
    uniforms.uStrength.value =
      strength(view, focusId) *
      nearness(view, focusId, orbit.semiMajorAxis, simulation.rig.distance);
  });

  return <primitive object={line} />;
}
