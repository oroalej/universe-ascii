import type { SatRec } from 'satellite.js';

/** Length of a step of SGP4, minutes. */
const STEP = 720;
/** What SGP4 calls a satellite that turns with the Earth, once a day. */
const ONCE_A_DAY = 1;
/** Longitudes of the lumps in the Earth's gravity, radians, and how often each comes around the equator: from SGP4. */
const LUMPS = [
  { size: 'del1', at: 0.13130908, times: 1 },
  { size: 'del2', at: 2.8843198, times: 2 },
  { size: 'del3', at: 0.37448087, times: 3 },
] as const;

/**
 * Remembers how the lumps of the Earth pull on a satellite that always stands over the same longitude. SGP4 adds that up
 * in steps of half a day from the date of its elements, all over again for every position. For a date ten years back
 * that took more time than all the rest of a frame. The steps are those of satellite.js (MIT).
 */
export class ResonanceSteps {
  /** Longitude and mean motion after each step, forwards and backwards. */
  private readonly forwards: number[];
  private readonly backwards: number[];

  constructor(private readonly record: SatRec) {
    this.forwards = [record.xlamo, record.no];
    this.backwards = [record.xlamo, record.no];
  }

  /** Lets SGP4 start from the last step before a time, in minutes from its elements. */
  resume(time: number): void {
    const { record } = this;
    if (record.method !== 'd' || record.irez !== ONCE_A_DAY || !Number.isFinite(time)) return;
    const [steps, step] = time > 0 ? [this.forwards, STEP] : [this.backwards, -STEP];
    const wanted = Math.floor(Math.abs(time) / STEP);
    for (let k = steps.length / 2 - 1; k < wanted; k++) {
      const [longitude, motion] = [steps[2 * k], steps[2 * k + 1]];
      const rate = motion + record.xfact;
      let [change, slope] = [0, 0];
      for (const { size, at, times } of LUMPS) {
        const angle = times * (longitude - at);
        change += record[size] * Math.sin(angle);
        slope += times * record[size] * Math.cos(angle);
      }
      steps.push(longitude + rate * step + (change * step ** 2) / 2);
      steps.push(motion + change * step + (slope * rate * step ** 2) / 2);
    }
    record.atime = wanted * step;
    record.xli = steps[2 * wanted];
    record.xni = steps[2 * wanted + 1];
  }
}
