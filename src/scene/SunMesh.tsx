import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Matrix4,
  type Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { identity, multiply } from '@/core/math/mat3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { bodyVertex } from '@/render/shaders/body.ts';
import { coronaFragment, coronaVertex, sunFragment } from '@/render/shaders/sun.ts';
import { unitSphere } from '@/scene/BodyMesh.tsx';
import { surfaceMap } from '@/scene/textures.ts';

const quad = new PlaneGeometry(2, 2);
/** Corona half-size in drawn solar radii. */
const CORONA_RADII = 6;
const turn = new Matrix4();

export function SunMesh() {
  const simulation = useSimulation();
  const disc = useRef<Mesh>(null);
  const corona = useRef<Mesh>(null);
  const discMaterial = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: bodyVertex,
        fragmentShader: sunFragment,
        uniforms: {
          uTime: { value: 0 },
          uRadii: { value: new Vector3(1, 1, 1) },
          uMap: { value: null },
          uHasMap: { value: false },
          uMapLod: { value: 0 },
        },
      }),
    [],
  );
  const coronaMaterial = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: coronaVertex,
        fragmentShader: coronaFragment,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uSize: { value: 1 }, uDisc: { value: 1 / CORONA_RADII } },
      }),
    [],
  );

  useFrame(({ clock }) => {
    const view = simulation.views.get('sun');
    if (!view || !disc.current || !corona.current) return;
    disc.current.visible = corona.current.visible = view.available;
    const r = view.drawRadius;
    disc.current.position.set(...view.local);
    disc.current.scale.setScalar(r);
    corona.current.position.set(...view.local);
    discMaterial.uniforms.uRadii.value.setScalar(r);
    const { rotation, appearance } = view.body;
    if (rotation && !Number.isNaN(simulation.snapshot.tdb)) {
      const m = multiply(
        ICRF_TO_ECLIPTIC,
        bodyToIcrf(rotation, simulation.snapshot.tdb, identity()),
      );
      turn.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
      disc.current.quaternion.setFromRotationMatrix(turn);
    }
    const map = appearance.texture ? surfaceMap(appearance.texture) : null;
    if (map) {
      discMaterial.uniforms.uMap.value = map.texture;
      discMaterial.uniforms.uHasMap.value = true;
      discMaterial.uniforms.uMapLod.value = Math.max(
        0,
        Math.log2(map.width / (2 * Math.PI * view.pixels * simulation.views.samplesPerMark)),
      );
    }
    // Surface texture and corona shimmer in real time; they are decoration, not measured data.
    discMaterial.uniforms.uTime.value = clock.elapsedTime;
    coronaMaterial.uniforms.uTime.value = clock.elapsedTime;
    coronaMaterial.uniforms.uSize.value = r * CORONA_RADII;
  });

  return (
    <>
      <mesh ref={disc} geometry={unitSphere} material={discMaterial} frustumCulled={false} />
      <mesh
        ref={corona}
        geometry={quad}
        material={coronaMaterial}
        frustumCulled={false}
        renderOrder={3}
      />
    </>
  );
}
