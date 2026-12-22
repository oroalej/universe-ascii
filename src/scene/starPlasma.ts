import {
  AdditiveBlending,
  BackSide,
  type Group,
  Mesh,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { axesAt } from '@/app/eruptions.ts';
import { DEG, TAU } from '@/core/constants.ts';
import { apply } from '@/core/math/mat3.ts';
import { dot, length, type Vec3 } from '@/core/math/vec3.ts';
import { chance } from '@/core/physics/solarField.ts';
import { ramp } from '@/core/stars/starLife.ts';
import type { Plasma } from '@/core/stars/plasma.ts';
import { shellVertex, windFragment } from '@/render/shaders/life.ts';
import { unitSphere } from '@/scene/BodyMesh.tsx';
import {
  createFlare,
  createLoops,
  createProminence,
  place,
  setUniforms,
} from '@/scene/plasmaMeshes.ts';

/**
 * Plasma above the surface of a star of any age. The story runs far too fast to show one eruption after
 * another, so these are examples that run on their own time: only how many there are, and how large they get,
 * follows from the age of the star.
 */

const MOST = { arcs: 14, regions: 9, flares: 5 };
/** Seconds on screen, shortest and longest. */
const LASTS = { arcs: [10, 19], regions: [13, 24], clouds: [13, 17] };
/** Seconds between two flares of one place, on the calmest and on the wildest star. */
const FLARE_EVERY = [22, 4.5];
/** Seconds in which a flare lights up, and in which it fades to a third. */
const FLARE = { rise: 0.25, fade: 0.9 };
/** How far out a wind is drawn, in radii of the star. */
const REACH = 7;
/** Sizes compared with the Sun from which on a supergiant throws out clouds. Betelgeuse has about 760. */
const THROWS = [300, 600];
/** Marks across the radius of a star from which on there is room for details. */
const ROOM = [10, 24];

/** How busy a star looks: 0.4 for the Sun today, 1 for a hundred times as active, 0 for a twentieth. */
const bustle = (activity: number): number =>
  activity > 0 ? Math.min(1, Math.max(0, 0.4 + 0.3 * Math.log10(activity))) : 0;

interface Turn {
  /** Changes with every turn: for places and shapes. */
  seed: number;
  /** 0 to 1 */
  share: number;
}

/** One thing after another takes a slot, each for as long as that slot lasts. */
function turnOf(slot: number, seconds: number, [shortest, longest]: readonly number[]): Turn {
  const lasts = shortest + (longest - shortest) * chance(slot, 1.7);
  const turns = seconds / lasts + chance(slot, 4.1);
  return { seed: (Math.floor(turns) % 500) * 31 + slot, share: turns % 1 };
}

const siteOf = (seed: number) => ({
  latitude: (chance(seed, 2.9) < 0.5 ? -1 : 1) * (6 + 42 * chance(seed, 5.3)) * DEG,
  longitude: TAU * chance(seed, 3.7),
});

function createWind(group: Group) {
  const clouds = [0, 1, 2].map(() => new Vector4());
  const mesh = new Mesh(
    unitSphere,
    new ShaderMaterial({
      vertexShader: shellVertex,
      fragmentShader: windFragment,
      side: BackSide,
      blending: AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uCenter: { value: new Vector3() },
        uReach: { value: REACH },
        uFast: { value: 0 },
        uSlow: { value: 0 },
        uThrown: { value: 0 },
        uTime: { value: 0 },
        uTint: { value: new Vector3() },
        uClouds: { value: clouds },
      },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  group.add(mesh);
  return { mesh, clouds };
}

interface StarPlace {
  /** Middle of the star relative to the camera, and its radius, both as drawn. */
  local: Vec3;
  size: number;
  /** Radius in marks. */
  pixels: number;
  /** Compared with the Sun. */
  radius: number;
  light: number;
  tint: Readonly<Vec3>;
}

export function createStarPlasma(group: Group) {
  const arcs = Array.from({ length: MOST.arcs }, createProminence);
  const regions = Array.from({ length: MOST.regions }, createLoops);
  const flares = Array.from({ length: MOST.flares }, createFlare);
  group.add(...arcs, ...regions, ...flares.map((flare) => flare.group));
  const wind = createWind(group);

  function updateSurface(level: number, clear: number, star: StarPlace, seconds: number): void {
    const { local, size } = star;
    /** The last one to fit is only partly there, so that none appears at once. */
    const shown = (slot: number, most: number): number =>
      clear * Math.min(1, Math.max(0, level * most - slot));

    arcs.forEach((mesh, slot) => {
      const strength = shown(slot, MOST.arcs);
      mesh.visible = strength > 0;
      if (!mesh.visible) return;
      const { seed, share } = turnOf(slot, seconds, LASTS.arcs);
      const wide = 0.12 + 0.3 * chance(seed, 4.9) * (0.7 + level);
      // Arches on young stars reach much further out than those of the Sun.
      const high = (0.06 + 0.13 * chance(seed, 6.7)) * (0.7 + 2.2 * level * level);
      const breaksFree = chance(seed, 8.3) < 0.55;
      const loose = breaksFree ? ramp(share, 0.62, 1) : 0;
      place(mesh.matrix, axesAt(siteOf(seed), (chance(seed, 9.1) - 0.5) * 2.4), size, local);
      mesh.matrixWorldNeedsUpdate = true;
      setUniforms(mesh.material, {
        uLength: wide,
        uHeight: high * (0.4 + 0.6 * ramp(share, 0, 0.3)),
        uLift: 1.9 * loose * loose,
        uSeed: seed % 10,
        uTime: seconds,
        uStrength:
          strength * ramp(share, 0, 0.12) * (breaksFree ? 1 - loose ** 2 : ramp(1 - share, 0, 0.2)),
        uRadius: size,
      });
      mesh.material.uniforms.uSun.value.set(...local);
    });

    regions.forEach((loops, slot) => {
      const strength = shown(slot, MOST.regions);
      loops.visible = strength > 0;
      if (!loops.visible) return;
      const { seed, share } = turnOf(slot + 40, seconds, LASTS.regions);
      place(loops.matrix, axesAt(siteOf(seed), (chance(seed, 9.1) - 0.5) * 1.2), size, local);
      loops.matrixWorldNeedsUpdate = true;
      setUniforms(loops.material, {
        uHeight: (0.07 + 0.08 * chance(seed, 6.7)) * (0.7 + 1.3 * level),
        uHeat: 0.25 + 0.4 * level,
        uLight: 0.6 * strength * ramp(share, 0, 0.15) * ramp(1 - share, 0, 0.15),
        uSeed: seed % 10,
        uTime: seconds * 0.4,
      });
    });

    const every = FLARE_EVERY[0] * (FLARE_EVERY[1] / FLARE_EVERY[0]) ** level;
    const { flow } = flareClock;
    flares.forEach(({ group: parts, ground, loops, glare }, slot) => {
      const { seed, share } = turnOf(slot + 80, flow, [1, 1.6]);
      const since = share * every * (1 + 0.6 * chance(slot + 80, 1.7));
      const light =
        since < FLARE.rise
          ? (since / FLARE.rise) ** 2
          : Math.exp((FLARE.rise - since) / FLARE.fade) * ramp(1 - share, 0, 0.1);
      const strength = (0.25 + 0.95 * chance(seed, 7.9) ** 2) * (0.45 + 0.75 * level);
      const there = clear * (level > 0 ? 1 : 0);
      const cooling = Math.exp(-since / 3) * ramp(1 - share, 0, 0.1);
      parts.visible = there * Math.max(light, cooling) > 0.01;
      if (!parts.visible) return;
      const axes = axesAt(siteOf(seed), (chance(seed, 9.1) - 0.5) * 1.2);
      for (const object of [ground, loops, glare]) {
        place(object.matrix, axes, size, local);
        object.matrixWorldNeedsUpdate = true;
      }
      // Hidden once the star itself is in the way.
      const facing = dot(apply([0, 0, 0], axes, [0, 1, 0]), local) / -length(local);
      const over = Math.min(1, Math.max(0, (facing + 0.3) / 0.3));
      setUniforms(glare.material, {
        uSize: size * (0.25 + 0.75 * strength),
        uLight: light * (0.4 + 0.9 * strength) * over * there,
        uSeed: seed % 10,
      });
      setUniforms(ground.material, {
        uSize: 0.08 + 0.16 * strength,
        uLight: light * (0.4 + strength) * there,
        uSpread: 1 - Math.exp(-since),
        uSeed: seed % 10,
      });
      setUniforms(loops.material, {
        uHeight: (0.06 + 0.24 * strength) * (0.4 + 0.6 * ramp(since, 0, 3)),
        uHeat: Math.exp(-since / 1.5),
        uLight: ramp(since, 0, 0.4) * cooling * there,
        uSeed: seed % 10,
        uTime: seconds,
      });
    });
  }

  function updateWind(plasma: Plasma, star: StarPlace, clear: number, seconds: number): void {
    const { local, size, radius, light, tint } = star;
    const { mesh, clouds } = wind;
    const { uniforms } = mesh.material;
    // Giants lose more the larger they are, and hot stars the brighter they are.
    const slow = plasma.slow * (0.25 + 0.75 * ramp(Math.log10(radius), 0.6, 2.2));
    const fast = plasma.fast * (0.2 + 0.8 * ramp(Math.log10(light), 2, 5.4));
    mesh.visible = clear * Math.max(slow, fast) > 0.01;
    if (!mesh.visible) return;
    mesh.position.set(...local);
    mesh.scale.setScalar(size * REACH);
    uniforms.uCenter.value.set(...local).divideScalar(size);
    uniforms.uSlow.value = 0.34 * slow * clear;
    uniforms.uFast.value = 0.46 * fast * clear;
    uniforms.uThrown.value = plasma.slow * ramp(radius, THROWS[0], THROWS[1]) * clear;
    uniforms.uTime.value = seconds;
    uniforms.uTint.value.set(...tint);
    clouds.forEach((cloud, slot) => {
      const { seed, share } = turnOf(slot + 120, seconds, LASTS.clouds);
      const [x, y, z] = apply([0, 0, 0], axesAt(siteOf(seed), 0), [0, 1, 0]);
      cloud.set(x, y, z, share);
    });
  }

  /** Runs faster on a star with many flares, without a jump when that changes. */
  const flareClock = { flow: 0, last: 0 };

  return {
    update(plasma: Plasma, star: StarPlace, shown: boolean, seconds: number): void {
      const clear = shown ? ramp(star.pixels, ROOM[0], ROOM[1]) : 0;
      const level = plasma.corona * bustle(plasma.activity);
      const every = FLARE_EVERY[0] * (FLARE_EVERY[1] / FLARE_EVERY[0]) ** level;
      flareClock.flow += Math.min(0.1, Math.max(0, seconds - flareClock.last)) / every;
      flareClock.last = seconds;
      updateSurface(level, clear, star, seconds);
      updateWind(plasma, star, clear, seconds);
    },
  };
}
