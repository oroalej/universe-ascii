import type { RootState } from '@react-three/fiber';
import type { Object3D } from 'three';
import type { Simulation } from '@/app/Simulation.ts';
import { type Settings, useSettings } from '@/state/settings.ts';

/** What a layer may need to know about the frame that is about to be drawn. */
export interface FrameState extends Pick<RootState, 'camera' | 'size'> {
  /** Seconds since the last frame. */
  delta: number;
  /** Seconds since the page was opened, for whatever shimmers without the clock. */
  elapsed: number;
}

/**
 * Something that is drawn: it builds its three.js objects once, and follows the simulation in every
 * frame. `Layer` puts it into the scene. Positions are relative to the camera, on ecliptic axes.
 */
export abstract class SceneLayer {
  abstract readonly object: Object3D;
  protected readonly simulation: Simulation;

  constructor(simulation: Simulation) {
    this.simulation = simulation;
  }

  /** Runs in every frame, also while nothing of the layer is in view. */
  abstract update(frame: FrameState): void;

  protected get settings(): Settings {
    return useSettings.getState();
  }

  /**
   * Whether there is room for winds, fields and dust, which nobody can see with their eyes: not while everything moves,
   * nor in the replay of a mission.
   */
  protected get roomForUnseen(): boolean {
    const { motion, mission } = this.settings;
    return motion === null && mission === null;
  }
}
