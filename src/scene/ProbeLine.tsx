import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Line,
  ShaderMaterial,
  Vector3,
} from 'three';
import { journeyOf, loopOf, type ProbePath } from '@/app/ProbePath.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM } from '@/core/constants.ts';
import { pathFragment, trailVertex } from '@/render/shaders/lines.ts';
import { useSettings } from '@/state/settings.ts';

/** The journeys of the Voyagers only make sense with the outer planets in view. */
const JOURNEY_VIEW = { from: 9 * AU_KM, to: 25 * AU_KM };

/** The way of a spacecraft that does not go around in an ellipse. */
export function ProbeLine({ id }: { id: string }) {
  const simulation = useSimulation();
  const line = useMemo(() => {
    const color = bodyById(id)?.appearance.color ?? [1, 1, 1];
    const material = new ShaderMaterial({
      vertexShader: trailVertex,
      fragmentShader: pathFragment,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSpan: { value: 1 },
        uColor: { value: new Vector3(...color) },
        uStrength: { value: 0 },
      },
    });
    const object = new Line(new BufferGeometry(), material);
    object.frustumCulled = false;
    object.renderOrder = 1;
    return object;
  }, [id]);
  const cache = useMemo<{ path: ProbePath | null }>(() => ({ path: null }), []);

  useFrame(() => {
    const view = simulation.views.get(id);
    const { toggles, motion, focusId } = useSettings.getState();
    line.visible = false;
    if (!view?.available || !toggles.orbits || motion !== null || view.presence === 0) return;
    const looping = view.body.spacecraft?.lagrangePoint !== undefined;
    const focused = id === focusId;
    const zoom = simulation.rig.distance;
    const { from, to } = JOURNEY_VIEW;
    const room =
      looping || focused
        ? 1
        : Math.min(1, Math.max(0, Math.log(zoom / from) / Math.log(to / from)));
    if (room === 0) return;

    const { geometry, material } = line;
    if (!cache.path) {
      cache.path = looping ? loopOf(simulation, id) : journeyOf(simulation, id);
      if (!cache.path) return;
      const { positions, ages, spanDays } = cache.path;
      const attribute = (values: Float32Array, size: number) =>
        new BufferAttribute(values, size).setUsage(DynamicDrawUsage);
      geometry.setAttribute('position', attribute(positions, 3));
      geometry.setAttribute('aAge', attribute(ages, 1));
      material.uniforms.uSpan.value = spanDays;
    }
    cache.path.update();
    geometry.setDrawRange(0, cache.path.count);
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('aAge').needsUpdate = true;
    material.uniforms.uStrength.value = (focused ? 0.9 : 0.5) * room * view.presence;
    line.visible = true;
  });

  return <primitive object={line} />;
}
