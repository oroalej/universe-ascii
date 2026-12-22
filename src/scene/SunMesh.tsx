import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, type Mesh } from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { identity, multiply } from '@/core/math/mat3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { unitSphere } from '@/scene/BodyMesh.tsx';
import { CORONA_RADII, coronaQuad, createStarMaterials } from '@/scene/starMaterials.ts';
import { surfaceMap } from '@/scene/textures.ts';
import { useSettings } from '@/state/settings.ts';

const SUN_COLORS = {
  disc: { cool: [0.95, 0.32, 0.05], hot: [1, 0.86, 0.5] },
  corona: { cool: [1, 0.36, 0.06], hot: [1, 0.74, 0.34] },
} as const;
/** Glow of the corona while eruptions are watched. */
const DIMMED = 0.3;
const turn = new Matrix4();

export function SunMesh() {
  const simulation = useSimulation();
  const disc = useRef<Mesh>(null);
  const corona = useRef<Mesh>(null);
  const { disc: discMaterial, corona: coronaMaterial } = useMemo(
    () => createStarMaterials(SUN_COLORS),
    [],
  );

  useFrame(({ clock }, delta) => {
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
    // In front of its full glow, what the Sun throws out could hardly be seen.
    const { eruptions } = useSettings.getState();
    const { uStrength } = coronaMaterial.uniforms;
    uStrength.value += ((eruptions ? DIMMED : 1) - uStrength.value) * Math.min(1, 2 * delta);
    coronaMaterial.uniforms.uSize.value = r * CORONA_RADII;
  });

  return (
    <>
      <mesh ref={disc} geometry={unitSphere} material={discMaterial} frustumCulled={false} />
      <mesh
        ref={corona}
        geometry={coronaQuad}
        material={coronaMaterial}
        frustumCulled={false}
        renderOrder={3}
      />
    </>
  );
}
