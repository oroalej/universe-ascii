import { BufferGeometry, DoubleSide, Group, Mesh, RingGeometry } from 'three';
import type { Simulation } from '@/app/Simulation.ts';
import { starAxes, type StarPlaceView, type StarSystemView } from '@/app/StarViews.ts';
import { AU_KM } from '@/core/constants.ts';
import { identity, type Mat3 } from '@/core/math/mat3.ts';
import { length, sub } from '@/core/math/vec3.ts';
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
import { BodyMaterial } from '@/scene/BodyMaterial.ts';
import { EllipseLine } from '@/scene/EllipseLine.ts';
import { exoplanetLook } from '@/scene/exoplanetLook.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, turnTo } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { unitSphere } from '@/scene/spheres.ts';
import { flatness, Star } from '@/scene/Star.ts';
import { drawnStarColor, starColors } from '@/scene/starMaterials.ts';

/** How strongly the belt where water could be liquid is filled in. */
const ZONE_LIGHT = 0.2;

/** Something that belongs to a star other than the Sun, on the axes on which its planets go around. */
abstract class SystemPart extends SceneLayer {
  protected readonly system: StarSystemView;
  protected readonly axes: Mat3;

  constructor(simulation: Simulation, system: StarSystemView) {
    super(simulation);
    this.system = system;
    this.axes = starAxes(system.star) ?? identity();
  }
}

class StarOfSystem extends SystemPart {
  readonly object: Star;
  private readonly view: StarPlaceView;

  constructor(simulation: Simulation, system: StarSystemView, view: StarPlaceView) {
    super(simulation, system);
    const { star, partner } = view.place;
    this.view = view;
    this.object = new Star(starColors(partner ? star.double!.star.temperature : star.temperature));
    turnTo(this.object.disc, this.axes);
  }

  update({ elapsed }: FrameState): void {
    const { object: star, view } = this;
    star.visible = view.presence > 0;
    star.show(view.local, view.drawRadius, elapsed);
    star.disc.material.set({ uFlat: flatness(view.pixels) });
  }
}

class PlanetOfSystem extends SystemPart {
  readonly object: Mesh<BufferGeometry, BodyMaterial>;
  private readonly view: StarPlaceView;

  constructor(simulation: Simulation, system: StarSystemView, view: StarPlaceView) {
    super(simulation, system);
    this.view = view;
    const look = exoplanetLook(system.star, view.place.planet!);
    this.object = alwaysDrawn(
      new Mesh<BufferGeometry, BodyMaterial>(unitSphere, new BodyMaterial(look)),
    );
    turnTo(this.object, this.axes);
  }

  update(): void {
    const { object: mesh, view, system } = this;
    const { presence, drawRadius } = view;
    const [sun] = system.bodies;
    mesh.visible = presence > 0;
    mesh.position.set(...view.local);
    mesh.scale.setScalar(drawRadius);
    mesh.material.set({
      uRadii: [drawRadius, drawRadius, drawRadius],
      uSunPosition: sub([0, 0, 0], sun.position, view.position),
      uSunRadius: sun.radius,
      uPresence: presence,
    });
  }
}

function orbitOf({ star, planet }: StarPlace, tdb: number): { path: Ellipse; anomaly: number } {
  if (planet) {
    return { path: planetEllipse(star, planet), anomaly: planetAnomaly(star, planet, tdb) };
  }
  const { orbit } = star.double!;
  return { path: partnerEllipse(star, orbit), anomaly: partnerAnomaly(orbit, tdb) };
}

/** The path of a planet, or of the partner in a double star. */
class OrbitOfSystem extends SystemPart {
  readonly object: EllipseLine;
  private readonly view: StarPlaceView;
  private readonly size: number;

  constructor(simulation: Simulation, system: StarSystemView, view: StarPlaceView) {
    super(simulation, system);
    this.view = view;
    const { star } = system;
    const { planet } = view.place;
    this.object = new EllipseLine(
      planet ? exoplanetLook(star, planet).color : drawnStarColor(star.double!.star.temperature),
    );
    const { major, minor } = orbitOf(view.place, 0).path;
    this.object.material.set({ uMajor: major, uMinor: minor });
    this.size = length(major);
  }

  update(): void {
    const { simulation, object: line, view, size } = this;
    const { place: subject, presence, local } = view;
    const { toggles, star: focus } = this.settings;
    line.visible = toggles.orbits && presence > 0;
    if (!line.visible) return;
    const focused = focus === subject.id;
    // Planets that later work casts doubt on get a fainter path.
    const light = focused ? 1.35 : subject.planet?.disputed ? 0.4 : 1;
    const nearness = Math.min(1, Math.max(0.12, (simulation.rig.distance * 6) / size));
    line.material.set({
      uBody: local,
      uAnomaly: orbitOf(subject, simulation.clock.tdb).anomaly,
      uStrength: light * presence * (focused ? 1 : nearness),
    });
  }
}

/** The belt around a star where water could be liquid. */
class ZoneOfSystem extends SystemPart {
  readonly object: Mesh<RingGeometry, GlowMaterial<{ uInner: number; uStrength: number }>>;
  /** Km. */
  private readonly outer: number;

  constructor(
    simulation: Simulation,
    system: StarSystemView,
    { inner, outer }: Record<'inner' | 'outer', number>,
  ) {
    super(simulation, system);
    this.outer = outer * AU_KM;
    const material = new GlowMaterial({
      vertexShader: zoneVertex,
      fragmentShader: zoneFragment,
      uniforms: { uInner: inner / outer, uStrength: 0 },
      side: DoubleSide,
    });
    this.object = alwaysDrawn(new Mesh(new RingGeometry(inner / outer, 1, 128, 1), material));
    turnTo(this.object, this.axes);
    this.object.scale.setScalar(this.outer);
  }

  update(): void {
    const { simulation, object: mesh, system, outer } = this;
    mesh.visible = this.settings.toggles.orbits;
    mesh.position.set(...system.bodies[0].local);
    // Next to a planet it would only be a wall of green.
    const near = simulation.rig.distance / outer;
    mesh.material.set({ uStrength: ZONE_LIGHT * Math.min(1, Math.max(0, near * 1.6 - 0.5)) });
  }
}

function partsOf(simulation: Simulation, system: StarSystemView): SystemPart[] {
  const { star, bodies } = system;
  const parts = bodies.flatMap((view, index) => {
    const Kind = view.place.planet ? PlanetOfSystem : StarOfSystem;
    const body = new Kind(simulation, system, view);
    return index === 0 ? [body] : [body, new OrbitOfSystem(simulation, system, view)];
  });
  const zone = star.planets && habitableZone(star);
  return zone ? [...parts, new ZoneOfSystem(simulation, system, zone)] : parts;
}

/** The star that the camera is at, with its planets or its partner. */
export class StarSystem extends SceneLayer {
  readonly object = new Group();
  private system: StarSystemView | null = null;
  private parts: SystemPart[] = [];
  /** The systems visited so far, which are kept for the next visit. */
  private readonly built = new Map<StarSystemView, SystemPart[]>();

  update(frame: FrameState): void {
    const { simulation, object } = this;
    const { current } = simulation.starViews;
    if (current !== this.system) {
      this.system = current;
      this.parts = current ? this.build(current) : [];
      object.clear();
      for (const part of this.parts) object.add(part.object);
    }
    for (const part of this.parts) part.update(frame);
  }

  private build(system: StarSystemView): SystemPart[] {
    const parts = this.built.get(system) ?? partsOf(this.simulation, system);
    this.built.set(system, parts);
    return parts;
  }
}
