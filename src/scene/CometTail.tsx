import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import { AU_KM } from '@/core/constants.ts';
import { distance, sub } from '@/core/math/vec3.ts';
import { cometFragment, cometVertex } from '@/render/shaders/points.ts';

const GRAINS = 900;
/** Water ice sublimates strongly inside roughly this distance, which is when tails appear. */
const ACTIVE_WITHIN_AU = 3;

/** Deterministic spread, so every tail looks the same on each visit. */
const grains = (() => {
  const values: number[] = [];
  for (let i = 0; i < GRAINS; i++) {
    const along = ((i * 0.618034) % 1) ** 1.6;
    const angle = i * 2.39996;
    const out = Math.sqrt((i * 0.754878) % 1);
    values.push(Math.cos(angle) * out, Math.sin(angle) * out, along);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(values, 3));
  return geometry;
})();

/**
 * An ion tail. Its direction is physical: the solar wind carries it straight away from the Sun.
 * Its length and brightness are illustrative, because real ones change from day to day.
 */
export function CometTail({ id }: { id: string }) {
  const simulation = useSimulation();
  const points = useMemo(() => {
    const object = new Points(
      grains,
      new ShaderMaterial({
        vertexShader: cometVertex,
        fragmentShader: cometFragment,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uHead: { value: new Vector3() },
          uAway: { value: new Vector3() },
          uSide: { value: new Vector3() },
          uUp: { value: new Vector3() },
          uStrength: { value: 0 },
        },
      }),
    );
    object.frustumCulled = false;
    object.renderOrder = 1;
    return object;
  }, []);

  useFrame(() => {
    const view = simulation.views.get(id);
    const sun = simulation.views.get('sun');
    points.visible = false;
    if (!view?.available || !sun?.available) return;
    const fromSun = distance(view.position, sun.position) / AU_KM;
    if (fromSun > ACTIVE_WITHIN_AU) return;
    points.visible = true;
    const activity = Math.min(1, (ACTIVE_WITHIN_AU - fromSun) / 2);
    const lengthKm = Math.min(0.6, 0.35 / fromSun) * activity * AU_KM;
    const { uniforms } = points.material;
    const away: Vector3 = uniforms.uAway.value;
    away.set(...sub([0, 0, 0], view.position, sun.position)).normalize();
    const side: Vector3 = uniforms.uSide.value;
    side
      .set(-away.y, away.x, 0)
      .normalize()
      .multiplyScalar(lengthKm * 0.07);
    uniforms.uUp.value.copy(away).cross(side);
    away.multiplyScalar(lengthKm);
    uniforms.uHead.value.set(...view.local);
    uniforms.uStrength.value = 0.55 * activity;
  });

  return <primitive object={points} />;
}
