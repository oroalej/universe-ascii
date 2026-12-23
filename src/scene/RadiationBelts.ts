import {
  BackSide,
  BoxGeometry,
  CustomBlending,
  DataTexture,
  Group,
  LinearFilter,
  LineSegments,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  SphereGeometry,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { detailNow } from '@/app/detail.ts';
import {
  beltFrame,
  type BeltFrame,
  beltReach,
  type Example,
  EXAMPLES,
  exampleTimes,
  hasBelts,
} from '@/app/radiation.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { WindClock } from '@/app/WindClock.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { flattening } from '@/core/bodies/shape.ts';
import { DAYS_PER_JULIAN_YEAR, DEG, TAU } from '@/core/constants.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import {
  type BeltPlanet,
  type BeltTable,
  DECADES,
  fieldAlong,
  TABLE,
} from '@/core/physics/radiationBelts.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import {
  anomalyFragment,
  anomalyVertex,
  beltFragment,
  beltVertex,
  spiralFragment,
  spiralVertex,
} from '@/render/shaders/radiation.ts';
import { noiseVolume } from '@/render/noiseVolume.ts';
import { geometryOf, joinLines } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

/** Seconds in which the belts appear. */
const APPEARS = 1.4;
/** Seconds in which they are cut open after that. */
const OPENS = 1.8;
/** Seconds that an example takes at least for one turn around the planet, or the eye could not follow. */
const FASTEST_TURN = 11;
/** Seconds for a swing from pole to pole and back. It really takes less than ten seconds, mostly much less. */
const SWING = 5;

/** Steps through the belts along each line of sight. */
const STEPS = 36;

/** Points on the way of a single particle, and how often it circles its field line on the way. */
const WAY_POINTS = 900;
const CIRCLES = 34;
/** Width of its circles in distances from the magnet. In truth they are too small to see. */
const CIRCLE_WIDTH = 0.045;
const SPIRALS = 2;

/** The South Atlantic Anomaly moves west by this much in a year: SPENVIS, Radiation belts. */
const ANOMALY_DRIFT = -0.3 / 360;
/** Around the date of the map, in years, for which that is known. */
const ANOMALY_YEARS = 60;

const smooth = (texture: DataTexture): DataTexture => {
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

const createGlow = (id: BeltPlanet, levels: DataTexture, reach: number) =>
  new GlowMaterial({
    vertexShader: beltVertex,
    fragmentShader: beltFragment,
    uniforms: {
      ...{ uLevels: levels, uReach: reach, uCut: new Vector4(1, 0, 1, 0), uStrength: 0 },
      ...{ uEye: new Vector3(), uPlanet: new Vector3(), uSpin: new Vector3(), uFlat: 0 },
      uDecades: new Vector2(DECADES.ions, DECADES.electrons),
      // Around the other planets both kinds fill the same space.
      uApart: id === 'earth' ? 0 : 1,
      uRadio: id === 'jupiter' ? 1 : 0,
      ...{ uSteps: STEPS, uEdge: 0, uNoise: noiseVolume(), uTurns: new Vector2() },
      uUnits: new Vector2(EXAMPLES[id][0].l, EXAMPLES[id][1].l),
    },
    side: BackSide,
    // They hide what is behind them.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthTest: false,
  });

const createSpirals = () =>
  new GlowMaterial({
    vertexShader: spiralVertex,
    fragmentShader: spiralFragment,
    uniforms: {
      uAround: Array<number>(SPIRALS).fill(0),
      uHeads: Array.from({ length: SPIRALS }, () => new Vector2()),
      uStrength: 0,
    },
  });

/** One of each kind. */
function spiralShape(examples: readonly [Example, Example]) {
  const position: number[] = [];
  const ways: number[] = [];
  for (let which = 0; which < SPIRALS; which++) {
    const { kind, l } = examples[which % 2];
    const highest = [30, 42][which] * DEG;
    const deepest = Math.acos(Math.sqrt(Math.min(1, 1.25 / l)));
    const turnsBack = Math.min(highest, deepest);
    const latitudeAt = (share: number) => turnsBack * Math.sin(Math.PI * (share - 0.5));
    const fields = Array.from({ length: WAY_POINTS }, (_, i) =>
      fieldAlong(latitudeAt(i / (WAY_POINTS - 1))),
    );
    const total = fields.reduce((sum, field) => sum + field, 0);
    let circled = 0;
    fields.forEach((field, i) => {
      const share = i / (WAY_POINTS - 1);
      const latitude = latitudeAt(share);
      // Stronger fields make faster and smaller circles.
      circled += (field / total) * CIRCLES * TAU * (kind === 'electrons' ? 1 : -1);
      const width = (l * CIRCLE_WIDTH) / Math.sqrt(field);
      const [c, s] = [Math.cos(latitude), Math.sin(latitude)];
      // Across the line, away from the planet.
      const lean = Math.atan2(3 * s * c, 1 - 3 * s * s);
      const r = l * c * c;
      const away = width * Math.cos(circled);
      position.push(
        r * c + away * Math.cos(lean),
        width * Math.sin(circled),
        r * s + away * Math.sin(lean),
      );
      ways.push(which, share, kind === 'electrons' ? 1 : 0);
    });
  }
  return geometryOf({ position: [position, 3], aWay: [ways, 3] }, joinLines(SPIRALS, WAY_POINTS));
}

/** The protons that satellites meet over South America and the Atlantic. */
class Anomaly {
  readonly object: Mesh<SphereGeometry, ReturnType<Anomaly['createMaterial']>>;
  private readonly made: number;
  private readonly height: number;

  constructor({ bytes, columns, rows, index }: NonNullable<Simulation['radiation']['anomaly']>) {
    const map = smooth(new DataTexture(bytes.slice(), columns, rows, RedFormat, UnsignedByteType));
    map.wrapS = RepeatWrapping;
    map.unpackAlignment = 1;
    const tens = 255 / index.stepsPerDecade;
    const most = bytes.reduce((a, b) => Math.max(a, b), 0) / index.stepsPerDecade;
    const [year, month, day] = index.anomaly.date.split('-').map(Number);
    this.made = calendarToTdb(year, month, day);
    this.height = index.anomaly.heightKm;
    const shape = new SphereGeometry(1, 64, 32).rotateX(Math.PI / 2);
    this.object = handPlaced(new Mesh(shape, this.createMaterial(map, tens, most)), 1);
  }

  private createMaterial(map: DataTexture, tens: number, most: number) {
    return new GlowMaterial({
      vertexShader: anomalyVertex,
      fragmentShader: anomalyFragment,
      uniforms: { uMap: map, uTens: tens, uMost: most, uShift: 0, uStrength: 0 },
    });
  }

  update(simulation: Simulation, strength: number): void {
    const view = simulation.views.get('earth')!;
    const { tdb } = simulation.snapshot;
    const { equatorial, polar } = view.body.radius;
    const years = (tdb - this.made) / DAYS_PER_JULIAN_YEAR;
    const drift = Math.min(ANOMALY_YEARS, Math.max(-ANOMALY_YEARS, years)) * ANOMALY_DRIFT;
    const wide = (equatorial + this.height) * view.enlargement;
    const high = (polar + this.height) * view.enlargement;
    place(this.object, bodyAxes(view.body, tdb), [wide, wide, high], view.local);
    this.object.material.set({ uStrength: strength, uShift: drift });
  }
}

/** The belts of one planet. */
class PlanetBelts {
  readonly object = new Group();
  private readonly levels: DataTexture;
  private readonly glow: Mesh<BoxGeometry, ReturnType<typeof createGlow>>;
  private readonly spirals: LineSegments<
    ReturnType<typeof geometryOf>,
    ReturnType<typeof createSpirals>
  >;
  private readonly clocks: readonly [WindClock, WindClock];
  private readonly days: readonly [number, number];
  private anomaly: Anomaly | null = null;
  private swings = 0;
  private version = 0;
  /** 0 when they are gone, 1 when they are there. */
  shown = 0;
  /** The same for the cut. */
  private cut = 0;

  constructor(
    simulation: Simulation,
    readonly id: BeltPlanet,
    table: BeltTable,
  ) {
    const examples = EXAMPLES[id];
    const { shells, latitudes } = TABLE;
    this.levels = smooth(
      new DataTexture(table.bytes, shells, latitudes, RGBAFormat, UnsignedByteType),
    );
    const reach = beltReach(id);
    const box = new BoxGeometry(2 * reach, 2 * reach, 2 * reach);
    this.glow = handPlaced(new Mesh(box, createGlow(id, this.levels, reach)), 0);
    this.glow.material.set({ uFlat: 1 / (1 - flattening(bodyById(id)!.radius)) - 1 });
    this.spirals = handPlaced(new LineSegments(spiralShape(examples), createSpirals()), 2);
    this.object.add(this.glow, this.spirals);
    const days = examples.map(
      (example) => exampleTimes(id, example, simulation.snapshot.tdb).around / 1440,
    );
    this.days = [days[0], days[1]];
    this.clocks = [new WindClock(days[0] / FASTEST_TURN), new WindClock(days[1] / FASTEST_TURN)];
    alwaysDrawn(this.object);
  }

  update(simulation: Simulation, { delta }: FrameState, wanted: boolean): void {
    const { id, glow, spirals } = this;
    const { tdb } = simulation.snapshot;
    const { radiation } = simulation;
    const near = (wanted || this.shown > 0) && beltFrame(simulation, id)?.near;
    const step = Math.min(delta, 0.1) / APPEARS;
    this.shown = Math.min(1, Math.max(0, this.shown + (wanted && near ? step : -2 * step)));
    this.object.visible = this.shown > 0;
    if (!this.object.visible) return;
    if (this.shown < step * 1.5) this.cut = 0;
    if (this.shown > 0.6) this.cut = Math.min(1, this.cut + Math.min(delta, 0.1) / OPENS);
    if (wanted) radiation.opened = this.cut * this.cut * (3 - 2 * this.cut);
    const frame = beltFrame(simulation, id);
    const table = radiation.tableOf(id, tdb);
    this.object.visible = frame !== null && table !== null;
    if (!frame || !table) return;
    if (table.version !== this.version) {
      this.version = table.version;
      this.levels.needsUpdate = true;
    }
    for (const object of [glow, spirals]) {
      place(object, frame.axes, frame.size, frame.at);
    }
    const strength = this.shown * frame.near;
    this.show(frame, strength);
    this.move(simulation, delta, strength);
    if (id !== 'earth') return;
    const edge = radiation.plasmaEdgeAt(tdb);
    // It only changes every three hours.
    radiation.edge += (edge - radiation.edge) * (this.cut === 0 ? 1 : Math.min(1, 3 * delta));
    glow.material.set({ uEdge: radiation.edge });
    if (!radiation.anomaly) return;
    if (!this.anomaly) {
      this.anomaly = new Anomaly(radiation.anomaly);
      this.object.add(this.anomaly.object);
    }
    this.anomaly.update(simulation, strength);
  }

  private show({ eye, planet, spin, opening, facing }: BeltFrame, uStrength: number): void {
    this.glow.material.set({
      ...{ uEye: eye, uPlanet: planet, uSpin: spin, uStrength },
      uSteps: Math.round(STEPS * detailNow().steps),
      uCut: [Math.cos(facing), Math.sin(facing), Math.cos(opening), Math.sin(opening)],
    });
  }

  /** Electrons go around the needle of a compass like the fingers of a right hand, and ions the other way. */
  private move(simulation: Simulation, delta: number, uStrength: number): void {
    const { clocks, days, spirals } = this;
    for (const clock of clocks) clock.update(simulation, delta);
    const seconds = simulation.clock.playing ? Math.min(delta, 0.1) : 0;
    this.swings += seconds / SWING;
    const turns = [-clocks[0].days / days[0], clocks[1].days / days[1]];
    this.glow.material.set({ uTurns: turns });
    const { uAround, uHeads } = spirals.material.uniforms;
    const { singles } = simulation.radiation;
    for (let which = 0; which < SPIRALS; which++) {
      const around = TAU * (turns[which % 2] + [0.05, 0.55][which]);
      uAround.value[which] = around;
      const { kind, l } = EXAMPLES[this.id][which % 2];
      singles[which] = { kind, place: [l * Math.cos(around), l * Math.sin(around), 0] };
      const swing = (this.swings / 2.4 + which * 0.27) % 1;
      uHeads.value[which].set(1 - Math.abs(1 - 2 * swing), swing < 0.5 ? 1 : -1);
    }
    spirals.material.set({ uStrength });
  }
}

/** Belts of fast particles that the magnetic fields of planets hold, cut open towards the camera. */
export class RadiationBelts extends SceneLayer {
  readonly object = new Group();
  private readonly planets = new Map<BeltPlanet, PlanetBelts>();

  update(frame: FrameState): void {
    const { simulation, planets } = this;
    const { belts, focusId, motion } = this.settings;
    const wanted = belts && motion === null && hasBelts(focusId) ? focusId : null;
    if (wanted) {
      simulation.radiation.load();
      const table = simulation.radiation.tableOf(wanted, simulation.snapshot.tdb);
      if (table && !planets.has(wanted)) {
        const planet = new PlanetBelts(simulation, wanted, table);
        planets.set(wanted, planet);
        this.object.add(planet.object);
      }
    }
    for (const [id, planet] of planets) planet.update(simulation, frame, id === wanted);
  }
}
