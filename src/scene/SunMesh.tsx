import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, type Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodyVertex } from '@/render/shaders/body.ts';
import { coronaFragment, coronaVertex, sunFragment } from '@/render/shaders/sun.ts';
import { unitSphere } from '@/scene/BodyMesh.tsx';

const quad = new PlaneGeometry(2, 2);
/** Corona half-size in drawn solar radii. */
const CORONA_RADII = 6;

export function SunMesh() {
  const simulation = useSimulation();
  const disc = useRef<Mesh>(null);
  const corona = useRef<Mesh>(null);
  const discMaterial = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: bodyVertex,
        fragmentShader: sunFragment,
        uniforms: { uTime: { value: 0 }, uRadii: { value: new Vector3(1, 1, 1) } },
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
