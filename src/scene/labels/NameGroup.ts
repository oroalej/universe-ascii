import type { CosmosParts } from '@/app/cosmosParts.ts';
import type { GalaxyParts } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { LabelBoard } from '@/scene/labels/LabelBoard.ts';
import type { Settings } from '@/state/settings.ts';

/** What decides which names make sense in a frame. */
export interface View {
  settings: Settings;
  /** Whether the solar system is only a point, or not in view at all. */
  outside: boolean;
  /** Names inside the solar system are on, and it is shown at rest. */
  atRest: boolean;
  galaxy: GalaxyParts;
  cosmos: CosmosParts;
}

/**
 * One kind of name. In every frame it places the names that make sense at the moment. `Names` holds
 * the order in which the kinds take their turn.
 */
export abstract class NameGroup {
  constructor(
    protected readonly simulation: Simulation,
    protected readonly board: LabelBoard,
  ) {}

  abstract place(view: View): void;
}
