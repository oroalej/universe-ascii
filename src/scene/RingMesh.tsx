import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import type { RingSystem } from '@/core/bodies/types.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { sub } from '@/core/math/vec3.ts';
import { ringFragment, ringVertex } from '@/render/shaders/rings.ts';
import { surfaceMap } from '@/scene/textures.ts';

const SEGMENTS = 256;

/** x, y = unit direction; z = 0 at the inner edge and 1 at the outer edge. */
const annulus = (() => {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const angle = (i / SEGMENTS) * Math.PI * 2;
    positions.push(Math.cos(angle), Math.sin(angle), 0, Math.cos(angle), Math.sin(angle), 1);
    if (i < SEGMENTS) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
})();

interface RingMeshProps {
  view: BodyView;
  rings: RingSystem;
  attitude: { readonly matrix: Mat3 };
}

export function RingMesh({ view, rings, attitude }: RingMeshProps) {
  const simulation = useSimulation();
  const mesh = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: ringVertex,
        fragmentShader: ringFragment,
        side: DoubleSide,
        forceSinglePass: true,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uRingMap: { value: null },
          uHasRingMap: { value: false },
          uColor: { value: new Vector3(...rings.color) },
          uOpacity: { value: rings.opacity },
          uRingRadii: { value: new Vector2(rings.innerRadius, rings.outerRadius) },
          uNormal: { value: new Vector3(0, 0, 1) },
          uSunPosition: { value: new Vector3(1, 0, 0) },
          uSunRadius: { value: 1 },
          uPlanet: { value: new Vector4() },
          uPresence: { value: 1 },
        },
      }),
    [rings],
  );

  useFrame(() => {
    const object = mesh.current;
    const sun = simulation.views.get('sun');
    if (!object || !sun) return;
    const map = rings.texture ? surfaceMap(rings.texture) : null;
    object.visible = view.presence > 0 && (!rings.texture || map !== null);
    if (!object.visible) return;

    const m = attitude.matrix;
    const s = view.enlargement;
    const [x, y, z] = view.local;
    object.matrix.set(
      m[0] * s,
      m[1] * s,
      m[2] * s,
      x,
      m[3] * s,
      m[4] * s,
      m[5] * s,
      y,
      m[6] * s,
      m[7] * s,
      m[8] * s,
      z,
      0,
      0,
      0,
      1,
    );
    object.matrixWorldNeedsUpdate = true;
    const { uniforms } = material;
    if (map) {
      uniforms.uRingMap.value = map.texture;
      uniforms.uHasRingMap.value = true;
    }
    uniforms.uNormal.value.set(m[2], m[5], m[8]);
    uniforms.uSunPosition.value.set(...sub([0, 0, 0], sun.position, view.position));
    uniforms.uSunRadius.value = sun.body.radius.mean;
    // The planet itself is the only body that shades its rings noticeably.
    uniforms.uPlanet.value.set(0, 0, 0, view.body.radius.mean * s);
    uniforms.uPresence.value = view.presence;
  });

  return (
    <mesh
      ref={mesh}
      geometry={annulus}
      material={material}
      matrixAutoUpdate={false}
      frustumCulled={false}
      renderOrder={2}
    />
  );
}
