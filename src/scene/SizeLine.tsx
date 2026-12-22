import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  CustomBlending,
  Float32BufferAttribute,
  Group,
  LineSegments,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { LINE_SUN, type SizeView } from '@/app/sizes.ts';
import { ramp } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, DEG, TAU } from '@/core/constants.ts';
import { sub, type Vec3 } from '@/core/math/vec3.ts';
import { planetOrbits } from '@/core/sizes/index.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { dotVertex, holeFragment, holeVertex } from '@/render/shaders/blackHole.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { mapLineFragment, mapLineVertex } from '@/render/shaders/stars.ts';
import { createBodyMaterial, unitSphere } from '@/scene/BodyMesh.tsx';
import { keepSize } from '@/scene/createMark.ts';
import {
  CORONA_RADII,
  coronaQuad,
  createStarMaterials,
  starColors,
  SUN_COLORS,
} from '@/scene/starMaterials.ts';
import { surfaceMap } from '@/scene/textures.ts';

interface Frame {
  simulation: Simulation;
  /** Real time that goes by while the clock runs. */
  seconds: number;
  /** Since the last frame, whether or not the clock runs. */
  delta: number;
  /** Units of the scene per km. */
  unit: number;
}
interface Piece {
  objects: readonly (Mesh | LineSegments | Points)[];
  update: (frame: Frame) => void;
}

/** The camera is this many units away from what it looks at, whatever its size. */
const VIEW_UNITS = 1e4;
/** Something this small on the screen, in marks, is left out. */
const VANISHES = 0.6;
/** Supergiants have only a few bubbles of hot gas: Chiavassa et al. 2009, López Ariste et al. 2018. */
const SUPERGIANT = { suns: 60, grain: 0.24 };
/** Strength of the light around a star. All of them at full strength would fill the sky. */
const GLOW = { focus: 0.6, other: 0.2 };
/** Turns of a planet per second. */
const PLANET_SPIN = 0.03;
/** Light falls on the planets from the front left. */
const LAMP: Readonly<Vec3> = [-0.62, -0.72, 0.32];
/** Tilt of the gas around a black hole, seen from the front. Few were measured. */
const GAS_TILT = 32 * DEG;
/** Gravitational radii per light-travel time that the gas advances in a second of real time. */
const GAS_PACE = 9;
/**
 * The gas around the next larger black hole would fill the sky, so it only lights up from this far
 * away, in radii of the hole.
 */
const GAS_SHOWS = [7, 14];
/** Tilt of the solar system towards the camera, so that the orbits are open circles. */
const ORBITS_TILT = 58 * DEG;
const RING_STEPS = 220;

function createStar(view: SizeView): Piece {
  const { entry } = view;
  const isSun = entry.id === LINE_SUN;
  const colors = isSun ? SUN_COLORS : starColors(entry.temperature!);
  const suns = entry.radius / SUN_RADIUS_KM;
  const materials = createStarMaterials(colors, suns > SUPERGIANT.suns ? SUPERGIANT.grain : 1);
  // The line sorts itself from back to front, see `order`.
  Object.assign(materials.disc, { transparent: true, depthTest: false, depthWrite: false });
  materials.corona.depthTest = false;
  const disc = new Mesh(unitSphere, materials.disc);
  const corona = new Mesh(coronaQuad, materials.corona);
  return {
    objects: [corona, disc],
    update: ({ seconds, delta, unit, simulation }) => {
      const size = view.drawRadius * unit;
      disc.scale.setScalar(size);
      const { uniforms } = materials.disc;
      uniforms.uRadii.value.setScalar(size);
      uniforms.uFlat.value = Math.min(1, Math.max(0, (14 - view.pixels) / 8));
      uniforms.uTime.value = seconds;
      const { uStrength } = materials.corona.uniforms;
      const glow = simulation.rig.focusId === entry.id ? GLOW.focus : GLOW.other;
      uStrength.value += (glow - uStrength.value) * Math.min(1, 3 * delta);
      materials.corona.uniforms.uTime.value = seconds;
      materials.corona.uniforms.uSize.value = size * CORONA_RADII;
      const map = isSun ? surfaceMap(bodyById('sun')!.appearance.texture!) : null;
      if (map) {
        uniforms.uMap.value = map.texture;
        uniforms.uHasMap.value = true;
        uniforms.uMapLod.value = levelOf(map.width, view, simulation);
      }
    },
  };
}

/** How blurred a map should be, so that a pixel of it is about as large as one on the screen. */
const levelOf = (width: number, { pixels }: SizeView, { views }: Simulation): number =>
  Math.max(0, Math.log2(width / (TAU * Math.max(1, pixels) * views.samplesPerMark)));

function createPlanet(view: SizeView): Piece {
  const { appearance } = bodyById(view.entry.id.replace('size-', ''))!;
  const material = createBodyMaterial(appearance);
  Object.assign(material, { transparent: true, depthTest: false, depthWrite: false });
  const mesh = new Mesh(unitSphere, material);
  const { uniforms } = material;
  return {
    objects: [mesh],
    update: ({ seconds, unit, simulation }) => {
      const size = view.entry.radius * unit;
      mesh.scale.setScalar(size);
      mesh.rotation.z = seconds * PLANET_SPIN * TAU;
      uniforms.uRadii.value.setScalar(size);
      uniforms.uSunPosition.value.set(...LAMP).multiplyScalar(2e4 * size);
      uniforms.uSunRadius.value = 100 * size;
      const map = appearance.texture ? surfaceMap(appearance.texture) : null;
      if (map) {
        uniforms.uMap.value = map.texture;
        uniforms.uHasMap.value = true;
        uniforms.uMapGain.value = map.gain;
        uniforms.uMapMean.value = map.mean;
        uniforms.uMapContrast.value = map.contrast;
        uniforms.uMapTint.value.set(...map.tint);
        uniforms.uMapChroma.value = map.chroma;
        uniforms.uMapLod.value = levelOf(map.width, view, simulation);
      }
      const clouds = appearance.cloudTexture ? surfaceMap(appearance.cloudTexture) : null;
      if (clouds) {
        uniforms.uCloudMap.value = clouds.texture;
        uniforms.uHasCloudMap.value = true;
      }
    },
  };
}

function createHole(view: SizeView): Piece {
  const hole = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      defines: { IN_FRONT: 1 },
      vertexShader: holeVertex,
      fragmentShader: holeFragment,
      uniforms: {
        uEye: { value: new Vector3() },
        uAxis: { value: new Vector3(0, -Math.cos(GAS_TILT), Math.sin(GAS_TILT)) },
        uSide: { value: new Vector3(1, 0, 0) },
        uTime: { value: 0 },
        uStrength: { value: 1 },
      },
      // The light of the gas is added, and the hole covers what is behind it.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  // Lengths in the shader are in gravitational radii: half of the radius of the horizon.
  const gravitational = view.entry.radius / 2;
  return {
    objects: [hole],
    update: ({ seconds, delta, simulation }) => {
      const { uniforms } = hole.material;
      uniforms.uEye.value.set(...view.local).multiplyScalar(-1 / gravitational);
      uniforms.uTime.value = seconds * GAS_PACE;
      const away = view.cameraDistance / view.entry.radius;
      const lit = simulation.rig.focusId === view.entry.id ? 1 : ramp(away, GAS_SHOWS);
      uniforms.uStrength.value += (lit - uniforms.uStrength.value) * Math.min(1, 3 * delta);
    },
  };
}

function createOrbits(): Piece {
  const positions: number[] = [];
  const lights: number[] = [];
  for (const { axis } of planetOrbits) {
    for (let i = 0; i < RING_STEPS; i++) {
      for (const step of [i, i + 1]) {
        const angle = (TAU * step) / RING_STEPS;
        positions.push(axis * Math.cos(angle), axis * Math.sin(angle), 0);
        lights.push(1);
      }
    }
  }
  const lines = new BufferGeometry();
  lines.setAttribute('position', new Float32BufferAttribute(positions, 3));
  lines.setAttribute('aLight', new Float32BufferAttribute(lights, 1));
  const overlay = {
    blending: AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  } as const;
  const circles = new LineSegments(
    lines,
    new ShaderMaterial({
      vertexShader: mapLineVertex,
      fragmentShader: mapLineFragment,
      uniforms: { uStrength: { value: 0.55 }, uColor: { value: new Vector3(0.45, 0.7, 1) } },
      ...overlay,
    }),
  );
  const bodies = ['sun', ...planetOrbits.map(({ id }) => id)];
  const dots = new BufferGeometry();
  const looks = bodies.map((id) => bodyById(id)!.appearance.color);
  dots.setAttribute('position', new Float32BufferAttribute(bodies.length * 3, 3));
  dots.setAttribute(
    'aColor',
    new Float32BufferAttribute(
      looks.flat().map((v) => 1.7 * v),
      3,
    ),
  );
  dots.setAttribute(
    'aSize',
    new Float32BufferAttribute(
      bodies.map((_, i) => (i ? 3.4 : 6)),
      1,
    ),
  );
  const planets = new Points(
    dots,
    new ShaderMaterial({
      vertexShader: dotVertex,
      fragmentShader: galaxyFragment,
      uniforms: { uStrength: { value: 1 }, uLarger: { value: 1 } },
      ...overlay,
    }),
  );
  keepSize(planets);
  return {
    objects: [circles, planets],
    update: ({ simulation, unit }) => {
      for (const object of [circles, planets]) {
        object.scale.setScalar(AU_KM * unit);
        object.rotation.x = ORBITS_TILT;
      }
      const sun = simulation.views.get('sun')!.position;
      const places = dots.getAttribute('position');
      planetOrbits.forEach(({ id, axis }, i) => {
        const [x, y] = sub([0, 0, 0], simulation.views.get(id)!.position, sun);
        const far = Math.hypot(x, y) || 1;
        places.setXYZ(i + 1, (axis * x) / far, (axis * y) / far, 0);
      });
      places.needsUpdate = true;
    },
  };
}

function createPiece(view: SizeView): Piece {
  switch (view.entry.kind) {
    case 'planet':
      return createPlanet(view);
    case 'black-hole':
      return createHole(view);
    case 'orbits':
      return createOrbits();
    default:
      return createStar(view);
  }
}

/**
 * Sorts round things that do not touch from back to front: the length of the line of sight that
 * just grazes each one.
 */
const order = ({ cameraDistance, entry }: SizeView): number =>
  cameraDistance ** 2 - entry.radius ** 2;

/** Planets, stars and black holes next to each other at their true sizes. */
export function SizeLine() {
  const simulation = useSimulation();
  const { group, pieces, frame } = useMemo(() => {
    const group = new Group();
    const pieces = simulation.sizeViews.list.map((view) => ({ view, ...createPiece(view) }));
    for (const { objects } of pieces) {
      for (const object of objects) {
        object.frustumCulled = false;
        group.add(object);
      }
    }
    return { group, pieces, frame: { simulation, seconds: 0, delta: 0, unit: 1 } };
  }, [simulation]);

  useFrame((_, delta) => {
    group.visible = simulation.sizeViews.active;
    if (!group.visible) return;
    frame.delta = delta;
    if (simulation.clock.playing) frame.seconds += delta;
    // From a planet to the largest black hole, sizes differ too much for one unit of length.
    frame.unit = VIEW_UNITS / simulation.rig.distance;
    const sorted = [...pieces].sort((a, b) => order(b.view) - order(a.view));
    sorted.forEach(({ view, objects, update }, rank) => {
      const shown = view.pixels > VANISHES || view.entry.id === LINE_SUN;
      // The dot that stands for the Sun must not get lost in the light of its neighbours.
      const dot = view.drawRadius > view.entry.radius;
      objects.forEach((object, i) => {
        object.visible = shown;
        object.renderOrder = 30 + 2 * (dot ? sorted.length : rank) + i;
        if (object instanceof Mesh && view.entry.kind === 'black-hole') return;
        const [x, y, z] = view.local;
        object.position.set(x * frame.unit, y * frame.unit, z * frame.unit);
      });
      if (shown) update(frame);
    });
  });

  return <primitive object={group} />;
}
