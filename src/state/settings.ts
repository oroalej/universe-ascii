import { create } from 'zustand';
import type { MotionFrameId } from '@/core/physics/solarMotion.ts';

export type ToggleId =
  'orbits' | 'labels' | 'asteroids' | 'milkyWay' | 'constellations' | 'largeBodies';

export interface Settings {
  toggles: Record<ToggleId, boolean>;
  /** Null shows the solar system at rest; otherwise trails follow the Sun's motion in this frame. */
  motion: MotionFrameId | null;
  /** Character size in CSS pixels. */
  fontPx: number;
  focusId: string;
  toggle: (id: ToggleId) => void;
  setToggle: (id: ToggleId, value: boolean) => void;
  setMotion: (motion: MotionFrameId | null) => void;
  setFontPx: (fontPx: number) => void;
  setFocus: (id: string) => void;
}

export const FONT_SIZES = [7, 9, 11, 14, 18] as const;

export const useSettings = create<Settings>()((set) => ({
  toggles: {
    orbits: true,
    labels: true,
    asteroids: true,
    milkyWay: true,
    constellations: false,
    largeBodies: false,
  },
  motion: null,
  fontPx: 9,
  focusId: 'sun',
  toggle: (id) => set((s) => ({ toggles: { ...s.toggles, [id]: !s.toggles[id] } })),
  setToggle: (id, value) => set((s) => ({ toggles: { ...s.toggles, [id]: value } })),
  setMotion: (motion) => set({ motion }),
  setFontPx: (fontPx) => set({ fontPx }),
  setFocus: (focusId) => set({ focusId }),
}));
