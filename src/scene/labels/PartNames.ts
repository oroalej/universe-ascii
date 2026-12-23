import { streamStrengths } from '@/app/meteors.ts';
import { windView } from '@/app/winds.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { cometMarks, locateCometMarks } from '@/scene/cometMarks.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';
import { locateStreamMarks, streamMarks } from '@/scene/streamMarks.ts';
import { locateWindMarks, windMarks } from '@/scene/windMarks.ts';

/** Names of parts of something large. Each goes to the first of its places that has room. */
abstract class PartNames extends NameGroup {
  protected abstract readonly marks: readonly { id: string }[];

  /** For each of the marks, where its name may go, relative to the camera, best first. */
  protected abstract locate(view: View): readonly (readonly Vec3[])[];

  place(view: View): void {
    this.locate(view).forEach((positions, index) => {
      positions.some((position) => {
        const at = this.board.project(...position);
        return at && this.board.place(this.marks[index].id, at.x + 8, at.y);
      });
    });
  }
}

export class CometNames extends PartNames {
  protected readonly marks = cometMarks;

  protected locate({ atRest }: View): Vec3[][] {
    return locateCometMarks(this.simulation, atRest);
  }
}

export class WindNames extends PartNames {
  protected readonly marks = windMarks;

  protected locate({ atRest, settings }: View): Vec3[][] {
    const winds = windView(this.simulation, atRest && settings.toggles.solarWind);
    return locateWindMarks(this.simulation, winds).map((at) => (at ? [at] : []));
  }
}

export class StreamNames extends PartNames {
  protected readonly marks = streamMarks;

  protected locate({ atRest, settings }: View): Vec3[][] {
    const shown = atRest && settings.toggles.skyLights && !settings.spiral;
    return locateStreamMarks(this.simulation, streamStrengths(this.simulation, shown));
  }
}
