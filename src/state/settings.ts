import { create } from 'zustand';
import type { MotionFrameId } from '@/core/physics/solarMotion.ts';

export type ToggleId =
  | 'orbits'
  | 'labels'
  | 'asteroids'
  | 'satellites'
  | 'solarWind'
  | 'magnetism'
  | 'solarSpiral'
  | 'auroras'
  | 'meteors'
  | 'milkyWay'
  | 'constellations'
  | 'largeBodies'
  | 'clouds'
  | 'strongColors';

export interface Settings {
  toggles: Record<ToggleId, boolean>;
  /** Null shows the solar system at rest; otherwise trails follow the Sun's motion in this frame. */
  motion: MotionFrameId | null;
  /** Draws the way forward at its real length, which makes most paths look straight. */
  trueLength: boolean;
  /** Shows the Sun's path around the Milky Way instead of the solar system. */
  galaxy: boolean;
  /** Character size in CSS pixels. */
  fontPx: number;
  focusId: string;
  toggle: (id: ToggleId) => void;
  setToggle: (id: ToggleId, value: boolean) => void;
  setMotion: (motion: MotionFrameId | null) => void;
  setTrueLength: (value: boolean) => void;
  setGalaxy: (value: boolean) => void;
  setFontPx: (fontPx: number) => void;
  /** Every trip to a body also leaves the view of the Galaxy. */
  setFocus: (id: string) => void;
}

export const FONT_SIZES = [6, 7, 8, 10, 13, 18] as const;

/** Small characters show more, but need a dense screen to stay readable. */
const defaultFontPx = (): number => ((globalThis.devicePixelRatio ?? 1) >= 1.5 ? 7 : 8);

export const useSettings = create<Settings>()((set) => ({
  toggles: {
    orbits: true,
    labels: true,
    asteroids: true,
    satellites: true,
    solarWind: true,
    magnetism: true,
    solarSpiral: false,
    auroras: true,
    meteors: true,
    milkyWay: true,
    constellations: false,
    largeBodies: false,
    clouds: true,
    strongColors: true,
  },
  motion: null,
  trueLength: false,
  galaxy: false,
  fontPx: defaultFontPx(),
  focusId: 'sun',
  toggle: (id) => set((s) => ({ toggles: { ...s.toggles, [id]: !s.toggles[id] } })),
  setToggle: (id, value) => set((s) => ({ toggles: { ...s.toggles, [id]: value } })),
  setMotion: (motion) => set({ motion }),
  setTrueLength: (trueLength) => set({ trueLength }),
  setGalaxy: (galaxy) => set({ galaxy }),
  setFontPx: (fontPx) => set({ fontPx }),
  setFocus: (focusId) => set({ focusId, galaxy: false }),
}));
