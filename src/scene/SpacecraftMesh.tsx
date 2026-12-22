import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import { orbitalAxes } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { cross, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';
import {
  spacecraftDotFragment,
  spacecraftFragment,
  spacecraftVertex,
} from '@/render/shaders/spacecraft.ts';
import { createSpacecraft } from '@/scene/spacecraftModels.ts';

/** Radius on screen, in marks, below which a model would only be a smudge. */
const MODEL_PIXELS = 3;
const KM_PER_METRE = 1e-3;
const dotGeometry = new SphereGeometry(1, 12, 8);

function createObjects({ body }: BodyView) {
  const { hull, panels } = createSpacecraft(body);
  const material = new ShaderMaterial({
    vertexShader: spacecraftVertex,
    fragmentShader: spacecraftFragment,
    vertexColors: true,
    uniforms: {
      uSun: { value: new Vector3() },
      uUp: { value: new Vector3() },
      uSunlight: { value: 1 },
      uEarthlight: { value: 1 },
      uPresence: { value: 1 },
    },
  });
  const model = new Group();
  model.matrixAutoUpdate = false;
  const wings = panels && new Mesh(panels, material);
  model.add(new Mesh(hull, material));
  if (wings) model.add(wings);
  const dotMaterial = new ShaderMaterial({
    vertexShader: spacecraftVertex,
    fragmentShader: spacecraftDotFragment,
    vertexColors: true,
    uniforms: {
      uColor: { value: new Vector3(...body.appearance.color) },
      uStrength: { value: 1 },
    },
  });
  const marker = new Mesh(dotGeometry, dotMaterial);
  model.traverse((object) => (object.frustumCulled = false));
  marker.frustumCulled = false;
  return { model, wings, material, marker, dotMaterial };
}

const unit = (v: Vec3): Vec3 => {
  const size = length(v) || 1;
  return [v[0] / size, v[1] / size, v[2] / size];
};

/**
 * Typical attitude, as the columns of a matrix. Nobody publishes where a telescope points in a
 * form the app could use, so those lie across the direction to the Sun, which they must avoid.
 */
function attitude(simulation: Simulation, { body }: BodyView, toSun: Vec3): Mat3 | null {
  const orbital = orbitalAxes(simulation, body);
  const points = body.spacecraft?.points;
  if (!orbital || points === 'earth') return orbital;
  const side = unit(cross([0, 0, 0], toSun, [0.31, 0.12, 0.94]));
  const third = cross([0, 0, 0], toSun, side);
  const [x, z] = points === 'sun' ? [toSun, third] : [side, toSun];
  const y = cross([0, 0, 0], z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** A man-made satellite: a dot from afar, and a simple model up close. */
export function SpacecraftMesh({ id }: { id: string }) {
  const simulation = useSimulation();
  const view = simulation.views.get(id);
  if (!view) throw new Error(`Unknown body ${id}`);
  const { model, wings, material, marker, dotMaterial } = useMemo(
    () => createObjects(view),
    [view],
  );

  useFrame(() => {
    const strength = view.presence * view.steady;
    const sun = simulation.views.get('sun');
    const earth = simulation.views.get('earth');
    model.visible = marker.visible = false;
    if (strength === 0 || !sun || !earth) return;

    const { position, local, enlargement } = view;
    const sunlight = sunlitFraction(
      position,
      sun.position,
      sun.body.radius.mean,
      earth.position,
      earth.body.radius.mean,
    );
    if (view.pixels < MODEL_PIXELS) {
      marker.visible = true;
      marker.position.set(...local);
      marker.scale.setScalar(view.drawRadius);
      dotMaterial.uniforms.uStrength.value = strength * (0.6 + 0.6 * sunlight);
      return;
    }

    const toSun = unit(sub([0, 0, 0], sun.position, position));
    const m = attitude(simulation, view, toSun);
    if (!m) return;
    model.visible = true;
    const s = KM_PER_METRE * enlargement;
    const [x, y, z] = local;
    model.matrix.set(
      ...[m[0] * s, m[1] * s, m[2] * s, x],
      ...[m[3] * s, m[4] * s, m[5] * s, y],
      ...[m[6] * s, m[7] * s, m[8] * s, z],
      ...[0, 0, 0, 1],
    );
    model.matrixWorldNeedsUpdate = true;
    const sunInside = applyTranspose([0, 0, 0], m, toSun);
    if (wings) wings.rotation.y = Math.atan2(sunInside[0], sunInside[2]);

    const up = unit(sub([0, 0, 0], position, earth.position));
    const { uniforms } = material;
    uniforms.uSun.value.set(...toSun);
    uniforms.uUp.value.set(...up);
    uniforms.uSunlight.value = sunlight;
    uniforms.uEarthlight.value = Math.max(0, dot(up, toSun));
    uniforms.uPresence.value = strength;
  });

  return (
    <>
      <primitive object={model} />
      <primitive object={marker} />
    </>
  );
}
