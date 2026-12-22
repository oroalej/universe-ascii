import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BackSide,
  ConeGeometry,
  DoubleSide,
  Group,
  Line,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  Vector3,
} from 'three';
import { type LifeView, shellView } from '@/app/life.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { cross, scale, type Vec3 } from '@/core/math/vec3.ts';
import {
  beamFragment,
  beamVertex,
  ringFragment,
  shellFragment,
  shellVertex,
} from '@/render/shaders/life.ts';
import { orbitVertex } from '@/render/shaders/lines.ts';
import { createBodyMaterial } from '@/scene/BodyMesh.tsx';
import { unitSphere } from '@/scene/spheres.ts';
import { orbitGeometry } from '@/scene/OrbitLine.tsx';
import {
  CORONA_RADII,
  coronaQuad,
  createStarMaterials,
  starColors,
} from '@/scene/starMaterials.ts';
import { createStarPlasma } from '@/scene/starPlasma.ts';
import { surfaceMap } from '@/scene/textures.ts';
import { SOLAR_TEMPERATURE, type StarKind } from '@/core/stars/starLife.ts';
import { useSettings } from '@/state/settings.ts';

/** The scene is drawn this many km deep: light-years would not fit into the depth of the picture. */
const DEEPEST_KM = 1e10;
const DOOMED: Readonly<Vec3> = [1, 0.25, 0.08];
/** Between these sizes in marks, the surface of a star gives way to an even dot. */
const DOT = { from: 14, over: 8 };
const flatness = (pixels: number): number =>
  Math.min(1, Math.max(0, (DOT.from - pixels) / DOT.over));

/**
 * A giant has a few huge cells where the Sun has millions: on the red giant π¹ Gruis one measures a quarter of
 * its width (Paladini et al. 2018, Nature 553, 310). A white dwarf shows none.
 */
const grainOf = (radius: number): number => Math.min(1, Math.max(0.2, radius ** -0.33));
/** How far a star outshines what is around it. Any brighter, and its plasma could not be seen. */
const haloOf = (radius: number): number => (radius < 0.5 ? 0.3 : 0.42);
const smoothnessOf = (radius: number): number => Math.min(1, Math.max(0, (0.06 - radius) / 0.03));

function createStar(group: Group, withCorona: boolean) {
  const materials = createStarMaterials(starColors(SOLAR_TEMPERATURE));
  const disc = new Mesh(unitSphere, materials.disc);
  const corona = new Mesh(coronaQuad, materials.corona);
  corona.renderOrder = 3;
  corona.visible = withCorona;
  for (const mesh of [disc, corona]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return {
    disc,
    corona,
    set(local: Vec3, size: number, flat: number, seconds: number) {
      disc.position.set(...local);
      corona.position.set(...local);
      disc.scale.setScalar(size);
      materials.disc.uniforms.uRadii.value.setScalar(size);
      materials.disc.uniforms.uFlat.value = Math.max(
        flat,
        0.45 * materials.disc.uniforms.uSmooth.value,
      );
      materials.disc.uniforms.uTime.value = seconds;
      materials.corona.uniforms.uTime.value = seconds;
      materials.corona.uniforms.uSize.value = size * CORONA_RADII;
    },
    look(kelvin: number, radius: number, kind: StarKind, strength: number) {
      const dimmed = (color: Readonly<Vec3>) => scale([0, 0, 0], color, strength);
      const { disc: surface, corona: light } = starColors(kelvin);
      materials.disc.uniforms.uCool.value.set(...dimmed(surface.cool));
      materials.disc.uniforms.uHot.value.set(...dimmed(surface.hot));
      materials.corona.uniforms.uCool.value.set(...dimmed(light.cool));
      materials.corona.uniforms.uHot.value.set(...dimmed(light.hot));
      materials.corona.uniforms.uStrength.value = kind === 'fireball' ? 0.8 : haloOf(radius);
      materials.disc.uniforms.uGrain.value = kind === 'fireball' ? 0.6 : grainOf(radius);
      materials.disc.uniforms.uSmooth.value = kind === 'fireball' ? 0.15 : smoothnessOf(radius);
    },
  };
}

function createRing(group: Group) {
  const line = new Line(
    orbitGeometry,
    new ShaderMaterial({
      vertexShader: orbitVertex,
      fragmentShader: ringFragment,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uBody: { value: new Vector3() },
        uMajor: { value: new Vector3() },
        uMinor: { value: new Vector3() },
        uAnomaly: { value: 0 },
        uColor: { value: new Vector3() },
        uStrength: { value: 0 },
      },
    }),
  );
  line.frustumCulled = false;
  line.renderOrder = 1;
  group.add(line);
  return line;
}

function createShell(group: Group) {
  const mesh = new Mesh(
    unitSphere,
    new ShaderMaterial({
      vertexShader: shellVertex,
      fragmentShader: shellFragment,
      side: BackSide,
      blending: AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uCenter: { value: new Vector3() },
        uStrength: { value: 0 },
        uGlow: { value: 0 },
        uWreck: { value: 0 },
        uPulsar: { value: 0 },
        uTime: { value: 0 },
      },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  group.add(mesh);
  return mesh;
}

/** From the spin of a neutron star to its beams, radians. A guess: it differs from one to the next. */
const BEAM_TILT = 0.7;
/** Turns per second here. The pulsar in the Crab Nebula turns 30 times per second. */
const BEAM_PACE = 0.22;
/** In radii of the star. */
const BEAM = { length: 26, width: 3.4 };

/** The two beams of a pulsar. */
function createBeams(group: Group) {
  const beams = new Group();
  const geometry = new ConeGeometry(BEAM.width, BEAM.length, 40, 1, true);
  // With the tip in the middle of the star.
  geometry.rotateX(Math.PI).translate(0, BEAM.length / 2, 0);
  const material = new ShaderMaterial({
    vertexShader: beamVertex,
    fragmentShader: beamFragment,
    side: DoubleSide,
    forceSinglePass: true,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    uniforms: { uLength: { value: BEAM.length }, uStrength: { value: 0 } },
  });
  for (const turn of [0, Math.PI]) {
    const beam = new Mesh(geometry, material);
    beam.frustumCulled = false;
    beam.renderOrder = 5;
    beam.rotation.x = Math.PI / 2 - BEAM_TILT + turn;
    beams.add(beam);
  }
  group.add(beams);
  return {
    beams,
    set(local: Vec3, size: number, strength: number, seconds: number) {
      beams.position.set(...local);
      beams.scale.setScalar(size);
      beams.rotation.z = 2 * Math.PI * BEAM_PACE * seconds;
      material.uniforms.uStrength.value = strength;
    },
  };
}

/** A world of today as a measure, lit from over the shoulder of the camera. */
function createWorld(group: Group, id: 'jupiter' | 'earth' | 'phobos') {
  const { appearance } = bodyById(id)!;
  const material = createBodyMaterial(appearance);
  const mesh = new Mesh(unitSphere, material);
  // The pole of the sphere is on z, as is that of the ecliptic.
  mesh.frustumCulled = false;
  group.add(mesh);
  return {
    mesh,
    set(local: Vec3, size: number, { rig, views }: Simulation, pixels: number, seconds: number) {
      mesh.position.set(...local);
      mesh.scale.setScalar(size);
      mesh.rotation.z = seconds * 0.12;
      const { uniforms } = material;
      uniforms.uRadii.value.setScalar(size);
      const left = cross([0, 0, 0], rig.backward, rig.up);
      const light = rig.backward.map((v, i) => 1e6 * (v + 0.8 * left[i] + 0.3 * rig.up[i]));
      uniforms.uSunPosition.value.set(...light);
      const map = surfaceMap(appearance.texture!);
      if (!map) return;
      uniforms.uMap.value = map.texture;
      uniforms.uHasMap.value = true;
      uniforms.uMapGain.value = map.gain;
      uniforms.uMapMean.value = map.mean;
      uniforms.uMapContrast.value = map.contrast;
      uniforms.uMapTint.value.set(...map.tint);
      uniforms.uMapChroma.value = map.chroma;
      uniforms.uMapLod.value = Math.max(
        0,
        Math.log2(map.width / (2 * Math.PI * pixels * views.samplesPerMark)),
      );
    },
  };
}

function createScene() {
  const group = new Group();
  const star = createStar(group, true);
  const today = createStar(group, false);
  const worlds = {
    jupiter: createWorld(group, 'jupiter'),
    earth: createWorld(group, 'earth'),
    phobos: createWorld(group, 'phobos'),
  };
  const plasma = createStarPlasma(group);
  const beams = createBeams(group);
  const hole = new Mesh(unitSphere, new MeshBasicMaterial({ color: 0 }));
  hole.frustumCulled = false;
  group.add(hole);
  const rings = new Map<string, ReturnType<typeof createRing>>();
  const shell = createShell(group);
  today.look(SOLAR_TEMPERATURE, 1, 'star', 1);

  const update = (simulation: Simulation, view: LifeView, seconds: number) => {
    const { state, kind, strength, local, drawRadius, pixels, companion, orbits, borrowed } = view;
    const { toggles } = useSettings.getState();
    // Shrinking everything by the same factor around the camera leaves the picture as it is.
    const zoom = Math.min(1, DEEPEST_KM / simulation.rig.distance);
    const near = (place: Readonly<Vec3>): Vec3 => scale([0, 0, 0], place, zoom);
    const perMark = drawRadius / pixels;

    const dark = kind === 'black-hole';
    star.disc.visible = star.corona.visible = !dark && strength > 0;
    star.look(state.temperature, state.radius, kind, strength);
    star.set(near(local), drawRadius * zoom, flatness(pixels), seconds);
    plasma.update(
      view.plasma,
      {
        ...{ local: near(local), size: drawRadius * zoom, pixels },
        ...{ radius: state.radius, light: state.light },
        tint: starColors(state.temperature).corona.hot,
      },
      toggles.solarWind,
      seconds,
    );
    hole.visible = dark;
    hole.position.set(...near(local));
    hole.scale.setScalar(drawRadius * zoom);
    // From far away the star is only a dot, larger than in reality.
    const beaming = kind === 'neutron-star' ? Math.min(1, Math.max(0, (pixels - 3) / 8)) : 0;
    beams.beams.visible = beaming > 0;
    if (beaming) beams.set(near(local), drawRadius * zoom, beaming, seconds);

    today.disc.visible = companion?.id === 'sun';
    for (const [id, { mesh }] of Object.entries(worlds)) mesh.visible = companion?.id === id;
    if (companion) {
      const size = companion.radius * zoom;
      const marks = companion.radius / perMark;
      if (companion.id === 'sun') today.set(near(companion.local), size, flatness(marks), seconds);
      else worlds[companion.id].set(near(companion.local), size, simulation, marks, seconds);
    }

    for (const ring of rings.values()) ring.visible = false;
    if (toggles.orbits) {
      for (const { id, color, center, major, minor, strength: shown, doomed } of orbits) {
        let ring = rings.get(id);
        if (!ring) rings.set(id, (ring = createRing(group)));
        ring.visible = shown > 0;
        const { uniforms } = ring.material;
        const start = near(center.map((v, i) => v + major[i]) as Vec3);
        uniforms.uBody.value.set(...start);
        uniforms.uMajor.value.set(...near(major));
        uniforms.uMinor.value.set(...near(minor));
        uniforms.uColor.value.set(...(doomed ? DOOMED : color));
        uniforms.uStrength.value = (borrowed ? 0.5 : 0.85) * shown;
      }
    }

    const gas = shellView(simulation);
    shell.visible = gas !== null;
    if (gas) {
      const { uniforms } = shell.material;
      // It ignores depth, so it can have a scale of its own.
      const fit = DEEPEST_KM / Math.max(gas.radius, simulation.rig.distance);
      shell.position.set(...scale([0, 0, 0], local, fit));
      shell.scale.setScalar(gas.radius * fit * 1.02);
      uniforms.uCenter.value.set(...scale([0, 0, 0], local, 1 / gas.radius));
      uniforms.uStrength.value = 1.2 * gas.strength;
      uniforms.uGlow.value = gas.glow;
      uniforms.uWreck.value = gas.kind === 'wreck' ? 1 : 0;
      uniforms.uPulsar.value = gas.pulsar;
      uniforms.uTime.value = seconds;
    }
  };
  return { group, update };
}

/** A star at any age, in place of the solar system. */
export function StarLife() {
  const simulation = useSimulation();
  const scene = useMemo(() => createScene(), []);
  useFrame(({ clock }) => {
    const { lifeView } = simulation;
    scene.group.visible = lifeView !== null;
    if (lifeView) scene.update(simulation, lifeView, clock.elapsedTime);
  });
  return <primitive object={scene.group} />;
}
