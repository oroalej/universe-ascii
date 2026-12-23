import { json2satrec, sgp4, type SatRec } from 'satellite.js';
import { DEG, TAU } from '@/core/constants.ts';
import type { StateVector, TrajectorySource } from '@/core/ephemeris/types.ts';
import { apply, identity } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { temeToIcrf } from '@/core/orientation/earth.ts';
import { tdbToUtcMs } from '@/core/time/scales.ts';
import { ResonanceSteps } from './ResonanceSteps.ts';

/** Mean orbital elements as published for every tracked satellite, for use with SGP4 only. */
export interface MeanElements {
  /** UTC, ISO 8601. */
  epoch: string;
  /** Revolutions per day. */
  meanMotion: number;
  eccentricity: number;
  /** Degrees. */
  inclination: number;
  ascendingNode: number;
  argumentOfPerigee: number;
  meanAnomaly: number;
  /** Air drag, per Earth radius. */
  bstar: number;
}

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_DAY = 1440;
/**
 * Air drag is only known around the epoch: the upper atmosphere swells and shrinks with the Sun,
 * and stations raise their orbits again. Further away than this the orbit keeps its size, where
 * SGP4 would let the station fall down, or climb without end going back.
 */
const DRAG_DAYS = 10;

/** One matrix per instant serves every spacecraft. */
const frame = { tdb: Number.NaN, matrix: identity() };

/** One set of elements, and the date from which SGP4 counts for them. */
interface Epoch {
  record: SatRec;
  steps: ResonanceSteps;
  epochMs: number;
}

/** A satellite of Earth on the standard SGP4 model, relative to the centre of the Earth. */
export class Sgp4Orbit implements TrajectorySource {
  private readonly near: Epoch;
  /** Drag-free orbits that take over before and after the time the drag is known for. */
  private readonly before: Epoch;
  private readonly after: Epoch;

  constructor(elements: MeanElements) {
    this.near = toEpoch(elements, Date.parse(elements.epoch));
    this.before = this.withoutDrag(elements, -DRAG_DAYS);
    this.after = this.withoutDrag(elements, DRAG_DAYS);
  }

  stateAt(tdb: number, out: StateVector): boolean {
    const utc = tdbToUtcMs(tdb);
    const { near, before, after } = this;
    const days = (utc - near.epochMs) / MS_PER_MINUTE / MINUTES_PER_DAY;
    const { record, steps, epochMs } = days < -DRAG_DAYS ? before : days > DRAG_DAYS ? after : near;

    const minutes = (utc - epochMs) / MS_PER_MINUTE;
    steps.resume(minutes);
    const result = sgp4(record, minutes);
    if (!result) return false;
    if (frame.tdb !== tdb) {
      temeToIcrf(tdb, frame.matrix);
      frame.tdb = tdb;
    }
    const { position: p, velocity: v } = result;
    apply(out.position, frame.matrix, [p.x, p.y, p.z] as Vec3);
    apply(out.velocity, frame.matrix, [v.x, v.y, v.z] as Vec3);
    return true;
  }

  /** The mean orbit `days` from the epoch, continued from there without drag. */
  private withoutDrag(elements: MeanElements, days: number): Epoch {
    const { near } = this;
    const epochMs = near.epochMs + days * MINUTES_PER_DAY * MS_PER_MINUTE;
    const mean = sgp4(near.record, days * MINUTES_PER_DAY)?.meanElements;
    if (!mean) return toEpoch({ ...elements, bstar: 0 }, near.epochMs);
    // SGP4 rescales the published mean motion on input; undo that for its own output.
    const published = elements.meanMotion / ((near.record.no * MINUTES_PER_DAY) / TAU);
    const continued = {
      epoch: new Date(epochMs).toISOString(),
      meanMotion: ((mean.nm * MINUTES_PER_DAY) / TAU) * published,
      eccentricity: mean.em,
      inclination: mean.im / DEG,
      ascendingNode: mean.Om / DEG,
      argumentOfPerigee: mean.om / DEG,
      meanAnomaly: mean.mm / DEG,
      bstar: 0,
    };
    return toEpoch(continued, epochMs);
  }
}

function toEpoch(elements: MeanElements, epochMs: number): Epoch {
  const record = toRecord(elements);
  return { record, steps: new ResonanceSteps(record), epochMs };
}

function toRecord(elements: MeanElements): SatRec {
  return json2satrec({
    OBJECT_NAME: '',
    OBJECT_ID: '',
    NORAD_CAT_ID: 0,
    EPOCH: elements.epoch.replace(/Z$/, ''),
    MEAN_MOTION: elements.meanMotion,
    ECCENTRICITY: elements.eccentricity,
    INCLINATION: elements.inclination,
    RA_OF_ASC_NODE: elements.ascendingNode,
    ARG_OF_PERICENTER: elements.argumentOfPerigee,
    MEAN_ANOMALY: elements.meanAnomaly,
    BSTAR: elements.bstar,
    MEAN_MOTION_DOT: 0,
    MEAN_MOTION_DDOT: 0,
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 0,
  });
}
