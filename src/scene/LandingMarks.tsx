import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  NormalBlending,
  Points,
  ShaderMaterial,
} from 'three';
import { landingMarks } from '@/app/landings.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { landingSites } from '@/core/landings/index.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { landingFragment, landingVertex } from '@/render/shaders/landings.ts';
import { sampleDensity } from '@/scene/createMark.ts';
import { useSettings } from '@/state/settings.ts';

const CREWED: Readonly<Vec3> = [1, 0.78, 0.2];
const ROBOT: Readonly<Vec3> = [0.25, 0.95, 1];
/** CSS pixels. */
const SIZE = 13;
const CHOSEN_SIZE = 34;

/** Marks where something from Earth came down. They keep their size on the screen. */
export function LandingMarks() {
  const simulation = useSimulation();
  const points = useMemo(() => {
    const geometry = new BufferGeometry();
    const attribute = (size: number) =>
      new BufferAttribute(new Float32Array(landingSites.length * size), size).setUsage(
        DynamicDrawUsage,
      );
    geometry.setAttribute('position', attribute(3));
    geometry.setAttribute('aColor', attribute(3));
    geometry.setAttribute('aSize', attribute(1));
    const material = new ShaderMaterial({
      vertexShader: landingVertex,
      fragmentShader: landingFragment,
      uniforms: { uDensity: { value: 1 } },
      blending: NormalBlending,
      transparent: true,
      // Sites behind the horizon are left out beforehand.
      depthTest: false,
      depthWrite: false,
    });
    const object = new Points(geometry, material);
    object.frustumCulled = false;
    object.renderOrder = 3;
    object.onBeforeRender = (renderer) => {
      material.uniforms.uDensity.value = sampleDensity(renderer);
    };
    return object;
  }, []);

  useFrame(() => {
    const marks = landingMarks(simulation);
    points.visible = marks.length > 0;
    if (!points.visible) return;
    const { siteId } = useSettings.getState();
    const { position, aColor, aSize } = points.geometry.attributes;
    marks.forEach(({ site, place, strength }, i) => {
      const [r, g, b] = site.crewed ? CREWED : ROBOT;
      position.setXYZ(i, ...place);
      aColor.setXYZ(i, r, g, b);
      aSize.setX(i, (site.id === siteId ? CHOSEN_SIZE : SIZE) * strength);
    });
    for (const attribute of [position, aColor, aSize]) attribute.needsUpdate = true;
    points.geometry.setDrawRange(0, marks.length);
  });

  return <primitive object={points} />;
}
