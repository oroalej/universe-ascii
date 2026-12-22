import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Matrix3,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
} from 'three';
import { dataUrl, fetchBinary } from '@/app/data.ts';
import { ECLIPTIC_TO_ICRF, ICRF_TO_ECLIPTIC, direction } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { starColor } from '@/core/math/starColor.ts';
import { skyFragment, skyVertex, starFragment, starVertex } from '@/render/shaders/points.ts';
import { surfaceMap } from '@/scene/textures.ts';
import { useSettings } from '@/state/settings.ts';

/**
 * Background objects never touch the depth buffer, so they have to be drawn before the bodies.
 * That only works while they count as opaque: three.js draws transparent objects last.
 */
const BACKGROUND = { depthTest: false, depthWrite: false, transparent: false } as const;

function useBinary(path: string): Float32Array | null {
  const [data, setData] = useState<Float32Array | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchBinary(dataUrl(path))
      .then((buffer) => {
        if (!cancelled) setData(new Float32Array(buffer));
      })
      .catch((error: unknown) => console.warn(`Could not load ${path}`, error));
    return () => {
      cancelled = true;
    };
  }, [path]);
  return data;
}

const eclipticDirection = (ra: number, dec: number) =>
  apply([0, 0, 0], ICRF_TO_ECLIPTIC, direction(ra, dec));

function createStars(data: Float32Array): Points {
  const positions: number[] = [];
  const colors: number[] = [];
  const magnitudes: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    positions.push(...eclipticDirection(data[i], data[i + 1]));
    magnitudes.push(data[i + 2]);
    colors.push(...starColor(data[i + 3]));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aMagnitude', new Float32BufferAttribute(magnitudes, 1));
  const points = new Points(
    geometry,
    new ShaderMaterial({ vertexShader: starVertex, fragmentShader: starFragment, ...BACKGROUND }),
  );
  points.renderOrder = -9;
  points.frustumCulled = false;
  return points;
}

/** Positions are unit vectors around the camera, which always sits at the origin. */
function createConstellations(data: Float32Array): LineSegments {
  const positions: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    for (const end of [0, 2]) {
      const p = eclipticDirection(data[i + end], data[i + end + 1]);
      positions.push(...p);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const lines = new LineSegments(
    geometry,
    new LineBasicMaterial({ color: 0x1d3350, ...BACKGROUND }),
  );
  lines.renderOrder = -8;
  lines.frustumCulled = false;
  return lines;
}

function createMilkyWay(): Mesh<SphereGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: BackSide,
    blending: AdditiveBlending,
    ...BACKGROUND,
    uniforms: {
      uMap: { value: null },
      uToEquatorial: { value: new Matrix3().set(...ECLIPTIC_TO_ICRF) },
    },
  });
  const mesh = new Mesh(new SphereGeometry(1, 48, 24), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export function Sky() {
  const starData = useBinary('sky/stars.bin');
  const constellationData = useBinary('sky/constellations.bin');
  const stars = useMemo(() => starData && createStars(starData), [starData]);
  const constellations = useMemo(
    () => constellationData && createConstellations(constellationData),
    [constellationData],
  );
  const milkyWay = useMemo(() => createMilkyWay(), []);
  const showConstellations = useSettings((s) => s.toggles.constellations);

  useFrame(() => {
    const map = surfaceMap('milky-way.webp');
    if (map) milkyWay.material.uniforms.uMap.value = map.texture;
    milkyWay.visible = map !== null && useSettings.getState().toggles.milkyWay;
  });

  return (
    <>
      <primitive object={milkyWay} />
      {stars && <primitive object={stars} />}
      {constellations && <primitive object={constellations} visible={showConstellations} />}
    </>
  );
}
