import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { dataUrl, fetchBinary, fetchJson } from '@/app/data.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { AU_KM, J2000_JD } from '@/core/constants.ts';
import { asteroidFragment, asteroidVertex } from '@/render/shaders/points.ts';
import { useSettings } from '@/state/settings.ts';

interface AsteroidIndex {
  epochJd: number;
  stride: number;
  groups: { name: string; offset: number; count: number }[];
}

const GROUP_COLORS: Readonly<Record<string, [number, number, number]>> = {
  'main belt': [0.95, 0.62, 0.36],
  'jupiter trojans': [0.72, 0.42, 0.34],
  'trans-neptunian': [0.38, 0.6, 0.95],
  centaurs: [0.85, 0.45, 0.62],
};
/** The main belt shifts towards this with distance from the Sun. */
const OUTER_BELT_COLOR: [number, number, number] = [0.45, 0.62, 0.78];
const DEFAULT_COLOR: [number, number, number] = [0.8, 0.6, 0.5];

export function AsteroidCloud() {
  const simulation = useSimulation();
  const [data, setData] = useState<{ index: AsteroidIndex; elements: Float32Array } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchJson<AsteroidIndex>(dataUrl('asteroids/index.json')),
      fetchBinary(dataUrl('asteroids/elements.bin')),
    ])
      .then(([index, buffer]) => {
        if (!cancelled) setData({ index, elements: new Float32Array(buffer) });
      })
      .catch((error: unknown) => console.warn('Could not load the asteroid catalogue', error));
    return () => {
      cancelled = true;
    };
  }, []);

  const clouds = useMemo(() => {
    if (!data) return [];
    const { index, elements } = data;
    return index.groups.map((group) => {
      const from = group.offset * index.stride;
      const slice = elements.subarray(from, from + group.count * index.stride);
      const buffer = new InterleavedBuffer(slice, index.stride);
      const geometry = new BufferGeometry();
      // "position" only sets the vertex count; the shader derives real positions from the orbit.
      geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0));
      geometry.setAttribute('aShape', new InterleavedBufferAttribute(buffer, 4, 0));
      geometry.setAttribute('aPhase', new InterleavedBufferAttribute(buffer, 4, 4));
      const color = GROUP_COLORS[group.name] ?? DEFAULT_COLOR;
      const material = new ShaderMaterial({
        vertexShader: asteroidVertex,
        fragmentShader: asteroidFragment,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uDays: { value: 0 },
          uSun: { value: new Vector3() },
          uKmPerAu: { value: AU_KM },
          uColor: { value: new Vector3(...color) },
          uOuterColor: {
            value: new Vector3(...(group.name === 'main belt' ? OUTER_BELT_COLOR : color)),
          },
          uStrength: { value: 0.6 },
        },
      });
      const points = new Points(geometry, material);
      points.frustumCulled = false;
      return { name: group.name, points, material };
    });
  }, [data]);

  useFrame(() => {
    const sun = simulation.views.get('sun');
    const visible = useSettings.getState().toggles.asteroids && (sun?.available ?? false);
    for (const { points, material } of clouds) {
      points.visible = visible;
      if (!visible || !sun || !data) continue;
      material.uniforms.uDays.value = simulation.snapshot.tdb + J2000_JD - data.index.epochJd;
      material.uniforms.uSun.value.set(...sun.local);
    }
  });

  return clouds.map(({ name, points }) => <primitive key={name} object={points} />);
}
