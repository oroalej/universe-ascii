import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  type Material,
  Mesh,
  type PerspectiveCamera,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { cometNow } from '@/app/comets.ts';
import { MARKS_PER_CHARACTER } from '@/app/BodyViews.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { ramp } from '@/app/winds.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { cometActivity, type CometId } from '@/core/physics/cometTails.ts';
import { comaFragment, comaVertex, tailFragment, tailVertex } from '@/render/shaders/comets.ts';
import { createTailGrains, fillDust, fillGas } from '@/scene/cometGrains.ts';
import { useSettings } from '@/state/settings.ts';

/**
 * Ionised carbon monoxide glows blue, and dust reflects the light of the Sun. Around the nucleus,
 * carbon vapour adds some green.
 */
const COLORS: Record<'gas' | 'dust' | 'coma' | 'dustyComa', Vec3> = {
  gas: [0.34, 0.62, 1.35],
  dust: [1.2, 0.98, 0.68],
  coma: [0.6, 1.05, 0.85],
  dustyComa: [1.02, 1, 0.76],
};
const GRAINS = { gas: 1300, dust: 2600 };
/** How bright a tail is drawn. True ones are far too faint to see next to the Sun. */
const LIGHT = { gas: 0.085, dust: 0.32 };
/** Days per second at which gusts of the wind can still be followed, and at which they blur. */
const GUSTS = [1.5, 5] as const;
/** Smallest size in characters at which it is worth drawing. */
const SMALLEST = 0.3;

const canvas = new Vector2();

function createTail(count: number, color: Vec3) {
  const grains = createTailGrains(count);
  const geometry = new BufferGeometry();
  const attribute = (values: Float32Array, size: number) =>
    new BufferAttribute(values, size).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', attribute(grains.position, 3));
  geometry.setAttribute('aSize', attribute(grains.size, 1));
  geometry.setAttribute('aLight', attribute(grains.light, 1));
  const points = new Points(geometry, glow(tailVertex, tailFragment, color));
  points.material.uniforms.uLength = { value: 1 };
  points.material.uniforms.uPixels = { value: 1 };
  points.frustumCulled = false;
  points.renderOrder = 1;
  points.onBeforeRender = (renderer, _, camera) => {
    const height = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(canvas).y;
    const { projectionMatrix } = camera as PerspectiveCamera;
    points.material.uniforms.uPixels.value = (projectionMatrix.elements[5] * height) / 2;
  };
  return { points, grains };
}

const glow = (vertexShader: string, fragmentShader: string, color: Vec3) =>
  new ShaderMaterial({
    ...{ vertexShader, fragmentShader },
    ...{ blending: AdditiveBlending, transparent: true, depthWrite: false },
    uniforms: {
      uHead: { value: new Vector3() },
      uColor: { value: new Vector3(...color) },
      uStrength: { value: 0 },
    },
  });

function createComa(color: Vec3) {
  const mesh = new Mesh(new PlaneGeometry(2, 2), glow(comaVertex, comaFragment, color));
  mesh.material.uniforms.uRadius = { value: 1 };
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

function set(material: Material, head: Readonly<Vec3>, values: Record<string, number>): void {
  const { uniforms } = material as ShaderMaterial;
  uniforms.uHead.value.set(...head);
  for (const [name, value] of Object.entries(values)) uniforms[name].value = value;
}

/** The glowing head of a comet and its two tails, while it is close enough to the Sun. */
export function CometTail({ id }: { id: CometId }) {
  const simulation = useSimulation();
  const parts = useMemo(
    () => ({
      coma: createComa(COLORS[cometActivity[id].dustTail ? 'dustyComa' : 'coma']),
      gas: createTail(GRAINS.gas, COLORS.gas),
      dust: createTail(GRAINS.dust, COLORS.dust),
      drawn: { tdb: Number.NaN, calm: 0 },
    }),
    [id],
  );

  useFrame(({ size, camera }) => {
    const { coma, gas, dust, drawn } = parts;
    coma.visible = gas.points.visible = dust.points.visible = false;
    const view = simulation.views.get(id);
    if (!view?.available) return;
    const comet = cometNow(simulation, id);
    if (!comet || comet.now.awake === 0) return;
    const { now } = comet;
    const character = useSettings.getState().fontPx;
    const pixels = ((camera as PerspectiveCamera).projectionMatrix.elements[5] * size.height) / 2;
    const smallest = (SMALLEST * character * view.cameraDistance) / pixels;
    const extent = Math.max(now.gasTail, now.dustTail, now.coma);
    if (extent < smallest) return;

    // Faint comets are drawn dimmer, but by far less than they are.
    const light = now.awake * (0.6 + 0.4 * ramp(extent, [1e5, 4e7]));
    // From inside, the haze around the nucleus is too thin to see.
    const outside = ramp(view.cameraDistance / now.coma, [0.05, 0.8]);
    coma.visible = outside > 0;
    const mark = (character / MARKS_PER_CHARACTER) * (view.cameraDistance / pixels);
    set(coma.material, view.local, {
      uRadius: Math.max(now.coma / 2, 2.5 * mark),
      uStrength: light * outside,
    });

    const { clock } = simulation;
    const speed = clock.playing ? Math.abs(clock.rate) / SECONDS_PER_DAY : 0;
    const calm = ramp(speed, GUSTS);
    const { tdb } = simulation.snapshot;
    const changed = drawn.tdb !== tdb || drawn.calm !== calm;
    for (const [tail, length, strength] of [
      [gas, now.gasTail, LIGHT.gas],
      [dust, now.dustTail, LIGHT.dust],
    ] as const) {
      if (length < smallest) continue;
      tail.points.visible = true;
      set(tail.points.material, view.local, { uLength: length, uStrength: strength * light });
    }
    if (!changed) return;
    drawn.tdb = tdb;
    drawn.calm = calm;
    if (now.gasTail) fillGas(gas.grains, comet, tdb, calm);
    if (now.dustTail) fillDust(dust.grains, comet, tdb);
    for (const { points } of [gas, dust]) {
      for (const attribute of Object.values(points.geometry.attributes)) {
        (attribute as BufferAttribute).needsUpdate = true;
      }
    }
  });

  return (
    <>
      <primitive object={parts.dust.points} />
      <primitive object={parts.gas.points} />
      <primitive object={parts.coma} />
    </>
  );
}
