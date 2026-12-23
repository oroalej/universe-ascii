import {
  BackSide,
  BoxGeometry,
  DataTexture,
  Group,
  LinearFilter,
  LineSegments,
  Mesh,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  SphereGeometry,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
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
  KINDS,
  TABLE,
} from '@/core/physics/radiationBelts.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import {
  anomalyFragment,
  anomalyVertex,
  beltFragment,
  beltVertex,
  particleFragment,
  particleVertex,
  spiralVertex,
} from '@/render/shaders/radiation.ts';
import { geometryOf, joinLines } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

/** Seconds in which the belts appear. */
const APPEARS = 1.4;
/** Seconds in which they are cut open after that. */
const OPENS = 1.8;
/** Particles that are drawn, half of them electrons, and the points in the tail of each. */
const PARTICLES = 2600;
const TAIL = 7;
/** Seconds that an example takes at least for one turn around the planet, or the eye could not follow. */
const FASTEST_TURN = 11;
/** Seconds for a swing from pole to pole and back. It really takes less than ten seconds, mostly much less. */
const SWING = 5;
/** Latitudes at which particles turn back. */
const LOWEST_TURN = 4 * DEG;
const HIGHEST_TURN = 58 * DEG;

/** Points on the way of a single particle, and how often it circles its field line on the way. */
const WAY_POINTS = 900;
const CIRCLES = 34;
/** Width of its circles in distances from the magnet. In truth they are too small to see. */
const CIRCLE_WIDTH = 0.045;
const SPIRALS = 4;

/** The South Atlantic Anomaly moves west by this much in a year: SPENVIS, Radiation belts. */
const ANOMALY_DRIFT = -0.3 / 360;
/** Around the date of the map, in years, for which that is known. */
const ANOMALY_YEARS = 60;

/** Numbers that look random, but are the same on every visit. */
const mixed = (index: number, step: number): number => (index * step) % 1;

const smooth = (texture: DataTexture): DataTexture => {
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

const createGlow = (levels: DataTexture, reach: number, apart: boolean) =>
  new GlowMaterial({
    vertexShader: beltVertex,
    fragmentShader: beltFragment,
    uniforms: {
      ...{ uLevels: levels, uReach: reach, uCut: new Vector4(1, 0, 1, 0), uStrength: 0 },
      ...{ uEye: new Vector3(), uPlanet: new Vector3(), uSpin: new Vector3(), uFlat: 0 },
      uApart: apart ? 1 : 0,
      uDecades: new Vector2(DECADES.ions, DECADES.electrons),
    },
    side: BackSide,
    depthTest: false,
  });

const createParticles = (examples: readonly [Example, Example]) =>
  new GlowMaterial({
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    uniforms: {
      ...{ uTurns: new Vector2(), uTail: new Vector2(), uSwings: 0 },
      uUnits: new Vector2(examples[0].l, examples[1].l),
    },
  });

const createSpirals = () =>
  new GlowMaterial({
    vertexShader: spiralVertex,
    fragmentShader: particleFragment,
    uniforms: {
      uAround: Array<number>(SPIRALS).fill(0),
      uHeads: Array.from({ length: SPIRALS }, () => new Vector2()),
      uStrength: 0,
    },
  });

/** Distances with more particles where there are more, and some everywhere for belts that come later. */
function spread({ bytes, reach }: BeltTable, kind: 0 | 1, count: number): number[] {
  const weights = Array.from(
    { length: TABLE.shells },
    (_, i) => 0.004 + (bytes[i * 4 + kind] / 255) ** 2,
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const found: number[] = [];
  let [column, sum] = [0, weights[0]];
  for (let i = 0; i < count; i++) {
    const wanted = ((i + 0.5) / count) * total;
    while (sum < wanted && column < TABLE.shells - 1) sum += weights[++column];
    found.push(TABLE.from + ((reach - TABLE.from) * column) / (TABLE.shells - 1));
  }
  return found;
}

function particleShape(table: BeltTable) {
  const seeds = new Float32Array(PARTICLES * TAIL * 4);
  const parts = new Float32Array(PARTICLES * TAIL * 2);
  const distances = KINDS.map((_, kind) => spread(table, kind as 0 | 1, PARTICLES / 2));
  for (let i = 0; i < PARTICLES; i++) {
    const kind = i % 2;
    const n = (i - kind) / 2;
    const l = distances[kind][n];
    // Whatever goes further along its line hits the air.
    const deepest = Math.acos(Math.sqrt(Math.min(1, 1.1 / l)));
    const turnsBack = LOWEST_TURN + (HIGHEST_TURN - LOWEST_TURN) * mixed(i, 0.7548777) ** 1.6;
    const seed = [l, mixed(i, 0.6180339), mixed(i, 0.5698403), Math.min(deepest, turnsBack)];
    for (let j = 0; j < TAIL; j++) {
      seeds.set(seed, (i * TAIL + j) * 4);
      parts.set([kind, j / (TAIL - 1)], (i * TAIL + j) * 2);
    }
  }
  // three.js wants positions to count the points.
  const position = new Float32Array(PARTICLES * TAIL * 3);
  return geometryOf(
    { position: [position, 3], aSeed: [seeds, 4], aPart: [parts, 2] },
    joinLines(PARTICLES, TAIL),
  );
}

/** Two of each kind, one of them further out than the example. */
function spiralShape(examples: readonly [Example, Example]) {
  const position: number[] = [];
  const ways: number[] = [];
  for (let which = 0; which < SPIRALS; which++) {
    const { kind, l } = examples[which % 2];
    const highest = [30, 42, 24, 30][which] * DEG;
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
  private readonly particles: LineSegments<
    ReturnType<typeof geometryOf>,
    ReturnType<typeof createParticles>
  >;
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
    this.glow = handPlaced(new Mesh(box, createGlow(this.levels, reach, id !== 'earth')), 0);
    this.glow.material.set({ uFlat: 1 / (1 - flattening(bodyById(id)!.radius)) - 1 });
    const moving = createParticles(examples).borrow(this.glow.material);
    this.particles = handPlaced(new LineSegments(particleShape(table), moving), 2);
    this.spirals = handPlaced(new LineSegments(spiralShape(examples), createSpirals()), 2);
    this.object.add(this.glow, this.particles, this.spirals);
    const days = examples.map(
      (example) => exampleTimes(id, example, simulation.snapshot.tdb).around / 1440,
    );
    this.days = [days[0], days[1]];
    this.clocks = [new WindClock(days[0] / FASTEST_TURN), new WindClock(days[1] / FASTEST_TURN)];
    alwaysDrawn(this.object);
  }

  update(simulation: Simulation, { delta }: FrameState, wanted: boolean): void {
    const { id, glow, particles, spirals } = this;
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
    for (const object of [glow, particles, spirals]) {
      place(object, frame.axes, frame.size, frame.at);
    }
    const strength = this.shown * frame.near;
    this.show(frame, strength);
    this.move(simulation, delta, strength);
    if (id !== 'earth' || !radiation.anomaly) return;
    if (!this.anomaly) {
      this.anomaly = new Anomaly(radiation.anomaly);
      this.object.add(this.anomaly.object);
    }
    this.anomaly.update(simulation, strength);
  }

  private show({ eye, planet, spin, opening, facing }: BeltFrame, uStrength: number): void {
    this.glow.material.set({
      ...{ uEye: eye, uPlanet: planet, uSpin: spin, uStrength },
      uCut: [Math.cos(facing), Math.sin(facing), Math.cos(opening), Math.sin(opening)],
    });
  }

  /** Electrons go around the needle of a compass like the fingers of a right hand, and ions the other way. */
  private move(simulation: Simulation, delta: number, uStrength: number): void {
    const { clocks, days, particles, spirals } = this;
    for (const clock of clocks) clock.update(simulation, delta);
    const seconds = simulation.clock.playing ? Math.min(delta, 0.1) : 0;
    this.swings += seconds / SWING;
    const turns = [-clocks[0].days / days[0], clocks[1].days / days[1]];
    // A tail is as long as the way in this many seconds, at the usual speed.
    const tail = 0.45 / FASTEST_TURN;
    particles.material.set({ uTurns: turns, uTail: [-tail, tail], uSwings: this.swings });
    const { uAround, uHeads } = spirals.material.uniforms;
    const { singles } = simulation.radiation;
    for (let which = 0; which < SPIRALS; which++) {
      const around = TAU * (turns[which % 2] + [0.05, 0.55, 0.62, 0.12][which]);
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
