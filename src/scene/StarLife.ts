import {
  BackSide,
  BufferGeometry,
  ConeGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three';
import { type LifeView, shellView } from '@/app/life.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { add, cross, scale, type Vec3 } from '@/core/math/vec3.ts';
import { SOLAR_TEMPERATURE, type StarKind } from '@/core/stars/starLife.ts';
import {
  beamFragment,
  beamVertex,
  ringFragment,
  shellFragment,
  shellVertex,
} from '@/render/shaders/life.ts';
import { BodyMaterial } from '@/scene/BodyMaterial.ts';
import { EllipseLine } from '@/scene/EllipseLine.ts';
import { GlowMaterial, OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { unitSphere } from '@/scene/spheres.ts';
import { flatness, Star } from '@/scene/Star.ts';
import { starColors } from '@/scene/starMaterials.ts';
import { StarPlasma } from '@/scene/starPlasma.ts';

/** The scene is drawn this many km deep: light-years would not fit into the depth of the picture. */
const DEEPEST_KM = 1e10;
const DOOMED: Readonly<Vec3> = [1, 0.25, 0.08];
/**
 * A giant has a few huge cells where the Sun has millions: on the red giant π¹ Gruis one measures a quarter of
 * its width (Paladini et al. 2018, Nature 553, 310). A white dwarf shows none.
 */
const grainOf = (radius: number): number => Math.min(1, Math.max(0.2, radius ** -0.33));
/** How far a star outshines what is around it. Any brighter, and its plasma could not be seen. */
const haloOf = (radius: number): number => (radius < 0.5 ? 0.3 : 0.42);
const smoothnessOf = (radius: number): number => Math.min(1, Math.max(0, (0.06 - radius) / 0.03));

/** A star whose looks change with its age. */
class AgingStar extends Star {
  /** @param flat how much of its surface gives way to an even dot */
  place(at: Readonly<Vec3>, size: number, flat: number, seconds: number): void {
    this.show(at, size, seconds);
    const { uFlat, uSmooth } = this.disc.material.uniforms;
    uFlat.value = Math.max(flat, 0.45 * uSmooth.value);
  }

  look(kelvin: number, radius: number, kind: StarKind, strength: number): void {
    const dimmed = (color: Readonly<Vec3>) => scale([0, 0, 0], color, strength);
    const { disc, corona } = starColors(kelvin);
    this.recolor({
      disc: { cool: dimmed(disc.cool), hot: dimmed(disc.hot) },
      corona: { cool: dimmed(corona.cool), hot: dimmed(corona.hot) },
    });
    const burning = kind === 'fireball';
    this.corona.material.set({ uStrength: burning ? 0.8 : haloOf(radius) });
    this.disc.material.set({
      uGrain: burning ? 0.6 : grainOf(radius),
      uSmooth: burning ? 0.15 : smoothnessOf(radius),
    });
  }
}

const createShellMaterial = () =>
  new OverlayMaterial({
    vertexShader: shellVertex,
    fragmentShader: shellFragment,
    side: BackSide,
    uniforms: {
      uCenter: new Vector3(),
      uStrength: 0,
      uGlow: 0,
      uWreck: 0,
      uPulsar: 0,
      uTime: 0,
    },
  });

/** From the spin of a neutron star to its beams, radians. A guess: it differs from one to the next. */
const BEAM_TILT = 0.7;
/** Turns per second here. The pulsar in the Crab Nebula turns 30 times per second. */
const BEAM_PACE = 0.22;
/** In radii of the star. */
const BEAM = { length: 26, width: 3.4 };

/** The two beams of a pulsar. */
class Beams extends Group {
  private readonly material = new GlowMaterial({
    vertexShader: beamVertex,
    fragmentShader: beamFragment,
    side: DoubleSide,
    forceSinglePass: true,
    uniforms: { uLength: BEAM.length, uStrength: 0 },
  });

  constructor() {
    super();
    const geometry = new ConeGeometry(BEAM.width, BEAM.length, 40, 1, true);
    // With the tip in the middle of the star.
    geometry.rotateX(Math.PI).translate(0, BEAM.length / 2, 0);
    for (const turn of [0, Math.PI]) {
      const beam = alwaysDrawn(new Mesh(geometry, this.material), 5);
      beam.rotation.x = Math.PI / 2 - BEAM_TILT + turn;
      this.add(beam);
    }
  }

  show(at: Readonly<Vec3>, size: number, strength: number, seconds: number): void {
    this.visible = strength > 0;
    if (!this.visible) return;
    this.position.set(...at);
    this.scale.setScalar(size);
    this.rotation.z = 2 * Math.PI * BEAM_PACE * seconds;
    this.material.set({ uStrength: strength });
  }
}

/** A world of today as a measure, lit from over the shoulder of the camera. */
class World extends Mesh<BufferGeometry, BodyMaterial> {
  private readonly texture?: string;

  constructor(id: 'jupiter' | 'earth' | 'phobos') {
    const { appearance } = bodyById(id)!;
    super(unitSphere, new BodyMaterial(appearance));
    this.texture = appearance.texture;
    alwaysDrawn(this);
  }

  /** @param pixels its radius in marks */
  show(
    at: Readonly<Vec3>,
    size: number,
    { rig, views }: Simulation,
    pixels: number,
    seconds: number,
  ): void {
    this.position.set(...at);
    this.scale.setScalar(size);
    // The pole of the sphere is on z, as is that of the ecliptic.
    this.rotation.z = seconds * 0.12;
    const left = cross([0, 0, 0], rig.backward, rig.up);
    const light = rig.backward.map((v, i) => 1e6 * (v + 0.8 * left[i] + 0.3 * rig.up[i]));
    this.material.set({ uRadii: [size, size, size], uSunPosition: light });
    this.material.showSurface(this.texture, pixels * views.samplesPerMark);
  }
}

/** A star at any age, in place of the solar system. */
export class StarLife extends SceneLayer {
  private readonly star = new AgingStar(starColors(SOLAR_TEMPERATURE));
  /** The Sun of today as a measure, without the light around it. */
  private readonly today = new AgingStar(starColors(SOLAR_TEMPERATURE));
  private readonly worlds = {
    jupiter: new World('jupiter'),
    earth: new World('earth'),
    phobos: new World('phobos'),
  };
  private readonly plasma = new StarPlasma();
  private readonly beams = new Beams();
  private readonly hole = alwaysDrawn(new Mesh(unitSphere, new MeshBasicMaterial({ color: 0 })));
  private readonly shell = alwaysDrawn(new Mesh(unitSphere, createShellMaterial()), 4);
  private readonly rings = new Map<string, EllipseLine>();
  readonly object = new Group();

  constructor(simulation: Simulation) {
    super(simulation);
    const { star, today, worlds, plasma, beams, hole, shell } = this;
    today.corona.visible = false;
    today.look(SOLAR_TEMPERATURE, 1, 'star', 1);
    this.object.add(star, today, ...Object.values(worlds), plasma, beams, hole, shell);
  }

  update({ elapsed }: FrameState): void {
    const { lifeView } = this.simulation;
    this.object.visible = lifeView !== null;
    if (!lifeView) return;
    // Shrinking everything by the same factor around the camera leaves the picture as it is.
    const zoom = Math.min(1, DEEPEST_KM / this.simulation.rig.distance);
    this.showStar(lifeView, zoom, elapsed);
    this.showCompanion(lifeView, zoom, elapsed);
    this.showOrbits(lifeView, zoom);
    this.showGas(lifeView, elapsed);
  }

  private showStar(view: LifeView, zoom: number, seconds: number): void {
    const { star, plasma, hole, beams } = this;
    const { state, kind, strength, local, pixels } = view;
    const at = scale([0, 0, 0], local, zoom);
    const size = view.drawRadius * zoom;
    const dark = kind === 'black-hole';
    star.visible = !dark && strength > 0;
    star.look(state.temperature, state.radius, kind, strength);
    star.place(at, size, flatness(pixels), seconds);
    plasma.update(
      view.plasma,
      {
        ...{ local: at, size, pixels, radius: state.radius, light: state.light },
        tint: starColors(state.temperature).corona.hot,
      },
      this.settings.toggles.solarWind,
      seconds,
    );
    hole.visible = dark;
    hole.position.set(...at);
    hole.scale.setScalar(size);
    // From far away the star is only a dot, larger than in reality.
    const beaming = kind === 'neutron-star' ? Math.min(1, Math.max(0, (pixels - 3) / 8)) : 0;
    beams.show(at, size, beaming, seconds);
  }

  private showCompanion(view: LifeView, zoom: number, seconds: number): void {
    const { simulation, today, worlds } = this;
    const { companion, drawRadius, pixels } = view;
    today.visible = companion?.id === 'sun';
    for (const [id, world] of Object.entries(worlds)) world.visible = companion?.id === id;
    if (!companion) return;
    const at = scale([0, 0, 0], companion.local, zoom);
    const size = companion.radius * zoom;
    const marks = (companion.radius / drawRadius) * pixels;
    if (companion.id === 'sun') today.place(at, size, flatness(marks), seconds);
    else worlds[companion.id].show(at, size, simulation, marks, seconds);
  }

  private showOrbits({ orbits, borrowed }: LifeView, zoom: number): void {
    const { rings, object } = this;
    for (const ring of rings.values()) ring.visible = false;
    if (!this.settings.toggles.orbits) return;
    const near = (place: Readonly<Vec3>): Vec3 => scale([0, 0, 0], place, zoom);
    for (const { id, color, center, major, minor, strength, doomed } of orbits) {
      let ring = rings.get(id);
      if (!ring) {
        ring = new EllipseLine(color, ringFragment);
        rings.set(id, ring);
        object.add(ring);
      }
      ring.visible = strength > 0;
      ring.material.set({
        uBody: near(add([0, 0, 0], center, major)),
        uMajor: near(major),
        uMinor: near(minor),
        uColor: doomed ? DOOMED : color,
        uStrength: (borrowed ? 0.5 : 0.85) * strength,
      });
    }
  }

  /** What the star has thrown off. */
  private showGas({ local }: LifeView, seconds: number): void {
    const { simulation, shell } = this;
    const gas = shellView(simulation);
    shell.visible = gas !== null;
    if (!gas) return;
    // It ignores depth, so it can have a scale of its own.
    const fit = DEEPEST_KM / Math.max(gas.radius, simulation.rig.distance);
    shell.position.set(...scale([0, 0, 0], local, fit));
    shell.scale.setScalar(gas.radius * fit * 1.02);
    shell.material.set({
      uCenter: scale([0, 0, 0], local, 1 / gas.radius),
      uStrength: 1.2 * gas.strength,
      uGlow: gas.glow,
      uWreck: gas.kind === 'wreck' ? 1 : 0,
      uPulsar: gas.pulsar,
      uTime: seconds,
    });
  }
}
