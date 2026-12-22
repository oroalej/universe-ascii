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
import { currentOrbit } from '@/app/orbits.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { isSatellite } from '@/core/bodies/index.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { orbitFragment, orbitVertex } from '@/render/shaders/lines.ts';
import { useSettings } from '@/state/settings.ts';

const HALF_POINTS = 512;

/** Eccentric anomaly offsets from -pi to pi, packed closely around the body for smooth close-ups. */
export const orbitGeometry = (() => {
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

/** An ellipse that is brightest behind the body on it. Its uniforms say where it is. */
export function createOrbitLine(color: Readonly<Vec3>): Line<BufferGeometry, ShaderMaterial> {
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
  const line = new Line(orbitGeometry, material);
  line.frustumCulled = false;
  line.renderOrder = 1;
  return line;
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
  const local = id === focusId || isSatellite(view.body) || (kind === 'moon' && parent === focusId);
  if (local) return 1;
  const floor = kind === 'planet' ? 0.12 : 0;
  return Math.min(1, Math.max(floor, (zoom * 6) / semiMajorAxis));
}

function strength(view: BodyView, focusId: string): number {
  const { kind, id, parent, spacecraft } = view.body;
  const focused = id === focusId ? 1.35 : 1;
  switch (kind) {
    case 'planet':
      return focused;
    case 'moon':
      return (parent === focusId || id === focusId ? 0.5 : 0.3) * focused * view.presence;
    case 'spacecraft':
      if (id === focusId) return 0.8;
      if (spacecraft?.role === 'station') return 0.42 * view.presence;
      return (isSatellite(view.body) ? 0.13 : 0.3) * view.presence;
    default:
      return (id === focusId ? 0.7 : 0.26) * focused;
  }
}

export function OrbitLine({ id }: { id: string }) {
  const simulation = useSimulation();
  const line = useMemo(
    () => createOrbitLine(simulation.views.get(id)?.body.appearance.color ?? [1, 1, 1]),
    [id, simulation],
  );

  useFrame(() => {
    const view = simulation.views.get(id);
    const { toggles, motion, focusId } = useSettings.getState();
    // Moving through space, a path is no longer a closed ellipse; trails replace it.
    const subject = simulation.paths?.subject;
    const system = typeof subject === 'object' ? subject.system : null;
    const trailed = view?.body.kind === 'moon' ? view.body.parent === system : motion !== null;
    const hidden = !toggles.orbits || trailed;
    line.visible = false;
    if (!view?.available || hidden || view.presence === 0) return;
    const orbit = currentOrbit(simulation, view.body);
    if (!orbit) return;
    line.visible = true;
    const { uniforms } = line.material;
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
