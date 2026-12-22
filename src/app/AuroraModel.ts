import { dataUrl, fetchBinary, fetchJson } from '@/app/data.ts';
import { ActivityRecord, type AuroraIndex, TYPICAL_KP } from '@/core/physics/aurora.ts';
import { calendarToTdb } from '@/core/time/index.ts';

export interface AuroraData {
  index: AuroraIndex;
  /** Unit vectors on magnetic axes, scaled to 16 bits, for every place of every epoch. */
  maps: Int16Array;
  record: ActivityRecord;
}

/** The record of magnetic storms and the maps of the Earth's magnetic field, once they arrived. */
export class AuroraModel {
  data: AuroraData | null = null;
  private asked = false;

  /** Starts the download on the first call; later calls cost nothing. */
  load(): void {
    if (this.asked) return;
    this.asked = true;
    Promise.all([
      fetchJson<AuroraIndex>(dataUrl('aurora/index.json')),
      fetchBinary(dataUrl('aurora/magnetic.bin')),
      fetchBinary(dataUrl('aurora/kp.bin')),
    ])
      .then(([index, maps, thirds]) => {
        const [year, month, day] = index.activity.start.split('-').map(Number);
        const record = new ActivityRecord(calendarToTdb(year, month, day), new Uint8Array(thirds));
        this.data = { index, maps: new Int16Array(maps), record };
      })
      .catch((error: unknown) => console.warn('Could not load the aurora data', error));
  }

  /** The published level of the three hours around a date, or a typical one. */
  activityAt(tdb: number): { kp: number; measured: boolean } {
    const kp = this.data?.record.kpAt(tdb) ?? null;
    return { kp: kp ?? TYPICAL_KP, measured: kp !== null };
  }
}
