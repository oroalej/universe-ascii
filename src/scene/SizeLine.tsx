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
  Vector2,
  Vector3,
} from 'three';
import { detailNow } from '@/app/detail.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { LINE_SUN, type SizeView } from '@/app/sizes.ts';
import { ramp } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, DEG, TAU } from '@/core/constants.ts';
import { sub, type Vec3 } from '@/core/math/vec3.ts';
import { planetOrbits, type SizeEntry } from '@/core/sizes/index.ts';
import { noiseVolume } from '@/render/noiseVolume.ts';
import { dotVertex, holeVertex } from '@/render/shaders/blackHole.ts';
import { bodyVertex } from '@/render/shaders/body.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { aroundFragment, giantFragment } from '@/render/shaders/giants.ts';
import { sizeHoleFragment } from '@/render/shaders/sizeHoles.ts';
import { mapLineFragment, mapLineVertex } from '@/render/shaders/stars.ts';
import { coronaVertex } from '@/render/shaders/sun.ts';
import { createBodyMaterial } from '@/scene/BodyMesh.tsx';
import { unitSphere } from '@/scene/spheres.ts';
import { keepSize } from '@/scene/createMark.ts';
import { CORONA_RADII, coronaQuad, starColors, SUN_COLORS } from '@/scene/starMaterials.ts';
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
/** Strength of the light around a star. All of them at full strength would fill the sky. */
const GLOW = { focus: 0.6, other: 0.2 };
/** Turns of a planet per second. */
const PLANET_SPIN = 0.03;
/** Light falls on the planets from the front left. */
const LAMP: Readonly<Vec3> = [-0.62, -0.72, 0.32];
/**
 * Angle between our line of sight and the axis of the gas. Only that of M87* was measured, from its jet:
 * Lu et al. 2023. For Sagittarius A* more than 50 degrees is unlikely. The others are examples.
 */
const GAS_TILTS: Record<string, number> = {
  'size-gaia-bh3': 68,
  'size-sagittarius-a': 32,
  'size-andromeda': 52,
  'size-m87': 17,
  'size-cosmic-horseshoe': 60,
  'size-ton-618': 70,
};
/** Quasars shine because a dense flat disc feeds them. Only M87* has a jet that was seen this close to it. */
const THIN_DISCS = ['size-ton-618'];
const JETS = ['size-m87'];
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

/** How a star looks from close by. */
interface Looks {
  /** Large bubbles along the radius, small ones inside each, and how much they stand out. */
  bubbles: number;
  finer: number;
  contrast: number;
  /** Dust in front of it, 0 to 1. */
  dust?: number;
  /** Brightness of the clumps in its atmosphere, and how many radii of the star they reach. */
  clumps?: readonly [strength: number, reach: number];
  wind?: number;
  arm?: number;
}

/**
 * Red supergiants have a few bubbles of 400 to 500 Suns, with granules of 50 to 100 inside: Chiavassa et
 * al. 2009. Hot stars do not boil, and only show faint spots.
 */
const LOOKS: Record<string, Looks> = {
  // Bubbles of 30,000 km, the supergranules: Rieutord & Rincon 2010. The smaller ones do not show.
  [LINE_SUN]: { bubbles: 23, finer: 2.5, contrast: 0.5, clumps: [0.5, 1.35] },
  'size-sirius': { bubbles: 9, finer: 2.5, contrast: 0.16 },
  // Its wind of 3,150 km/s is full of lumps: Brands et al. 2022.
  'size-r136a1': { bubbles: 5, finer: 2.6, contrast: 0.42, wind: 1.7 },
  'size-aldebaran': { bubbles: 6.5, finer: 2.8, contrast: 0.8, clumps: [0.25, 1.3] },
  // Its wind has one arm, which reaches 1.25 to 3 radii: Chesneau et al. 2014.
  'size-rigel': { bubbles: 5, finer: 2.6, contrast: 0.36, arm: 0.5 },
  // Clumps of gas out to 1.7 radii: Ohnaka et al. 2017.
  'size-antares': { bubbles: 2.4, finer: 3.4, contrast: 0.95, clumps: [0.6, 1.7] },
  'size-betelgeuse': { bubbles: 2.1, finer: 3.6, contrast: 0.88, clumps: [0.6, 1.8] },
  'size-vy-canis-majoris': {
    ...{ bubbles: 2.3, finer: 4, contrast: 1 },
    ...{ dust: 0.75, clumps: [1.1, 3] },
  },
  'size-woh-g64': { bubbles: 2.2, finer: 4.2, contrast: 1, dust: 0.45, clumps: [0.9, 2.6] },
};

function createStarLook(entry: SizeEntry) {
  const looks = LOOKS[entry.id];
  const isSun = entry.id === LINE_SUN;
  const { disc: tones, corona: light } = isSun ? SUN_COLORS : starColors(entry.temperature!);
  const disc = new ShaderMaterial({
    defines: isSun ? { MAP: 1 } : {},
    vertexShader: bodyVertex,
    fragmentShader: giantFragment,
    uniforms: {
      uNoise: { value: noiseVolume() },
      uTime: { value: 0 },
      uRadii: { value: new Vector3(1, 1, 1) },
      uFlat: { value: 0 },
      uCool: { value: new Vector3(...tones.cool) },
      uHot: { value: new Vector3(...tones.hot) },
      uBubbles: { value: looks.bubbles },
      uFiner: { value: looks.finer },
      uContrast: { value: looks.contrast },
      uDust: { value: looks.dust ?? 0 },
      uMap: { value: null },
      uHasMap: { value: false },
      uMapLod: { value: 0 },
    },
  });
  const corona = new ShaderMaterial({
    vertexShader: coronaVertex,
    fragmentShader: aroundFragment,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uNoise: { value: noiseVolume() },
      uTime: { value: 0 },
      uSize: { value: 1 },
      uStrength: { value: 1 },
      uDisc: { value: 1 / CORONA_RADII },
      uCool: { value: new Vector3(...light.cool) },
      uHot: { value: new Vector3(...light.hot) },
      uClumps: { value: new Vector2(...(looks.clumps ?? [0, 2])) },
      uWind: { value: looks.wind ?? 0 },
      uArm: { value: looks.arm ?? 0 },
    },
  });
  return { disc, corona };
}

function createStar(view: SizeView): Piece {
  const { entry } = view;
  const isSun = entry.id === LINE_SUN;
  const materials = createStarLook(entry);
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
  const { id } = view.entry;
  const tilt = GAS_TILTS[id] * DEG;
  const hole = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      defines: {
        ...(THIN_DISCS.includes(id) && { THIN: 1 }),
        ...(JETS.includes(id) && { JET: 1 }),
      },
      vertexShader: holeVertex,
      fragmentShader: sizeHoleFragment,
      uniforms: {
        uNoise: { value: null },
        uEye: { value: new Vector3() },
        uAxis: { value: new Vector3(0, -Math.cos(tilt), Math.sin(tilt)) },
        uSide: { value: new Vector3(1, 0, 0) },
        uTime: { value: 0 },
        uStrength: { value: 1 },
        uStride: { value: 1 },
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
      uniforms.uNoise.value ??= noiseVolume();
      uniforms.uEye.value.set(...view.local).multiplyScalar(-1 / gravitational);
      uniforms.uTime.value = seconds * GAS_PACE;
      uniforms.uStride.value = 1 / detailNow().steps;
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
