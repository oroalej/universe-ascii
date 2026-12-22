import { useFrame } from '@react-three/fiber';
import { useMemo, useState } from 'react';
import {
  AdditiveBlending,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  RingGeometry,
  ShaderMaterial,
} from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { starAxes, type StarPlaceView, type StarSystemView } from '@/app/StarViews.ts';
import { AU_KM } from '@/core/constants.ts';
import { identity, type Mat3 } from '@/core/math/mat3.ts';
import { sub } from '@/core/math/vec3.ts';
import type { StarPlace } from '@/core/stars/catalogue.ts';
import { habitableZone } from '@/core/stars/light.ts';
import {
  type Ellipse,
  partnerAnomaly,
  partnerEllipse,
  planetAnomaly,
  planetEllipse,
} from '@/core/stars/position.ts';
import { zoneFragment, zoneVertex } from '@/render/shaders/stars.ts';
import { createBodyMaterial } from '@/scene/BodyMesh.tsx';
import { unitSphere } from '@/scene/spheres.ts';
import { exoplanetLook } from '@/scene/exoplanetLook.ts';
import { createOrbitLine } from '@/scene/OrbitLine.tsx';
import {
  CORONA_RADII,
  coronaQuad,
  createStarMaterials,
  drawnStarColor,
  starColors,
} from '@/scene/starMaterials.ts';
import { useSettings } from '@/state/settings.ts';

type Update = (simulation: Simulation, seconds: number) => void;

const asMatrix4 = ([a, b, c, d, e, f, g, h, i]: Mat3): Matrix4 =>
  new Matrix4().set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1);

/** How strongly the belt where water could be liquid is filled in. */
const ZONE_LIGHT = 0.2;

/** Builds a system once; `update` then moves everything in it. */
function createSystem(system: StarSystemView): { group: Group; updates: Update[] } {
  const { star, bodies } = system;
  const group = new Group();
  const updates: Update[] = [];
  const axes = starAxes(star) ?? identity();
  const turn = asMatrix4(axes);
  for (const view of bodies) {
    const { planet } = view.place;
    updates.push(planet ? addPlanet(group, view, system, turn) : addStar(group, view, turn));
    if (view !== bodies[0]) updates.push(addOrbit(group, view, system));
  }
  const zone = star.planets && habitableZone(star);
  if (zone) {
    const { inner, outer } = zone;
    const mesh = new Mesh(
      new RingGeometry(inner / outer, 1, 128, 1),
      new ShaderMaterial({
        vertexShader: zoneVertex,
        fragmentShader: zoneFragment,
        uniforms: { uInner: { value: inner / outer }, uStrength: { value: 0 } },
        blending: AdditiveBlending,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    );
    mesh.quaternion.setFromRotationMatrix(turn);
    mesh.scale.setScalar(outer * AU_KM);
    mesh.frustumCulled = false;
    group.add(mesh);
    updates.push((simulation) => {
      const { toggles } = useSettings.getState();
      mesh.visible = toggles.orbits;
      mesh.position.set(...bodies[0].local);
      // Next to a planet it would only be a wall of green.
      const near = simulation.rig.distance / (outer * AU_KM);
      mesh.material.uniforms.uStrength.value =
        ZONE_LIGHT * Math.min(1, Math.max(0, near * 1.6 - 0.5));
    });
  }
  return { group, updates };
}

function addStar(group: Group, view: StarPlaceView, turn: Matrix4): Update {
  const { star, partner } = view.place;
  const kelvin = partner ? star.double!.star.temperature : star.temperature;
  const materials = createStarMaterials(starColors(kelvin));
  const disc = new Mesh(unitSphere, materials.disc);
  const corona = new Mesh(coronaQuad, materials.corona);
  disc.quaternion.setFromRotationMatrix(turn);
  corona.renderOrder = 3;
  for (const mesh of [disc, corona]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return (_, seconds) => {
    disc.visible = corona.visible = view.presence > 0;
    disc.position.set(...view.local);
    corona.position.set(...view.local);
    disc.scale.setScalar(view.drawRadius);
    materials.disc.uniforms.uRadii.value.setScalar(view.drawRadius);
    materials.disc.uniforms.uFlat.value = Math.min(1, Math.max(0, (14 - view.pixels) / 8));
    materials.disc.uniforms.uTime.value = seconds;
    materials.corona.uniforms.uTime.value = seconds;
    materials.corona.uniforms.uSize.value = view.drawRadius * CORONA_RADII;
  };
}

function addPlanet(
  group: Group,
  view: StarPlaceView,
  { star, bodies }: StarSystemView,
  turn: Matrix4,
): Update {
  const mesh = new Mesh(unitSphere, createBodyMaterial(exoplanetLook(star, view.place.planet!)));
  mesh.quaternion.setFromRotationMatrix(turn);
  mesh.frustumCulled = false;
  group.add(mesh);
  const { uniforms } = mesh.material;
  const [sun] = bodies;
  return () => {
    mesh.visible = view.presence > 0;
    mesh.position.set(...view.local);
    mesh.scale.setScalar(view.drawRadius);
    uniforms.uRadii.value.setScalar(view.drawRadius);
    uniforms.uSunPosition.value.set(...sub([0, 0, 0], sun.position, view.position));
    uniforms.uSunRadius.value = sun.radius;
    uniforms.uPresence.value = view.presence;
  };
}

function orbitOf({ star, planet }: StarPlace, tdb: number): { path: Ellipse; anomaly: number } {
  if (planet) {
    return { path: planetEllipse(star, planet), anomaly: planetAnomaly(star, planet, tdb) };
  }
  const { orbit } = star.double!;
  return { path: partnerEllipse(star, orbit), anomaly: partnerAnomaly(orbit, tdb) };
}

function addOrbit(group: Group, view: StarPlaceView, { star }: StarSystemView): Update {
  const { place } = view;
  const { planet } = place;
  const color = planet
    ? exoplanetLook(star, planet).color
    : drawnStarColor(star.double!.star.temperature);
  const line = createOrbitLine([color[0], color[1], color[2]]);
  group.add(line);
  const { path } = orbitOf(place, 0);
  const { uniforms } = line.material;
  uniforms.uMajor.value.set(...path.major);
  uniforms.uMinor.value.set(...path.minor);
  const size = Math.hypot(...path.major);
  return (simulation) => {
    const { toggles, star: focus } = useSettings.getState();
    line.visible = toggles.orbits && view.presence > 0;
    if (!line.visible) return;
    uniforms.uBody.value.set(...view.local);
    uniforms.uAnomaly.value = orbitOf(place, simulation.clock.tdb).anomaly;
    // Planets that later work casts doubt on get a fainter path.
    const light = focus === place.id ? 1.35 : planet?.disputed ? 0.4 : 1;
    const nearness = Math.min(1, Math.max(0.12, (simulation.rig.distance * 6) / size));
    uniforms.uStrength.value = light * view.presence * (focus === place.id ? 1 : nearness);
  };
}

/** The star that the camera is at, with its planets or its partner. */
export function StarSystem() {
  const simulation = useSimulation();
  const [system, setSystem] = useState<StarSystemView | null>(null);
  const drawn = useMemo(() => system && createSystem(system), [system]);

  useFrame(({ clock }) => {
    const { current } = simulation.starViews;
    if (current !== system) setSystem(current);
    if (!drawn) return;
    drawn.group.visible = current === system;
    if (drawn.group.visible) {
      for (const update of drawn.updates) update(simulation, clock.elapsedTime);
    }
  });

  return drawn && <primitive object={drawn.group} />;
}
