import { create } from 'zustand';
import type { MotionFrameId } from '@/core/physics/solarMotion.ts';

export type ToggleId =
  | 'orbits'
  | 'labels'
  | 'asteroids'
  | 'satellites'
  | 'solarWind'
  | 'magnetism'
  | 'skyLights'
  | 'constellations'
  | 'clouds'
  | 'strongColors';

/**
 * A way to look at a place that the camera went to, and that nothing else here tells. Null is the
 * close-up, or wherever somebody moved the camera.
 */
export const LOOKS = [
  ...(['inner', 'outer', 'heliosphere'] as const),
  ...(['field', 'shield', 'spiral', 'eruptions', 'plumes', 'tails', 'eclipse', 'shower'] as const),
  ...(['above', 'side', 'stars', 'hole', 'nebulae'] as const),
  ...(['holes', 'waves'] as const),
] as const;
export type LookId = (typeof LOOKS)[number];

export interface Settings {
  toggles: Record<ToggleId, boolean>;
  /** Null shows the solar system at rest; otherwise trails follow the Sun's motion in this frame. */
  motion: MotionFrameId | null;
  /** Draws the way forward at its real length, which makes most paths look straight. */
  trueLength: boolean;
  /** Shows the Sun's path around the Milky Way instead of the solar system. */
  galaxy: boolean;
  /** Shows two black holes that collide, far outside the Milky Way. */
  merger: boolean;
  /** Draws the gas that may have been around them. */
  gas: boolean;
  /** Shows the Sun at any age, from its birth to its end, instead of the solar system today. */
  life: boolean;
  /** Shows how the Sun's field winds up between the planets. It hides the streams of meteors. */
  spiral: boolean;
  /**
   * Clears the lines of the magnetic field away from the Sun, or from the planet of a moon, to watch what
   * is thrown out.
   */
  eruptions: boolean;
  /** Character size in CSS pixels. */
  fontPx: number;
  /** Whether a slow computer gets less detail. */
  adapts: boolean;
  /** How much detail it gets at the moment, see app/detail.ts. 0 is everything. */
  level: number;
  focusId: string;
  /** Id of another star or of one of its planets, while the camera is there. */
  star: string | null;
  /** Id of what the camera looks at in the line-up of sizes, while it is there. */
  size: string | null;
  /** Id of a nebula, a galaxy or another place far outside, while the camera is there. */
  cosmos: string | null;
  /** A landing site on the body in focus that the camera stays above. */
  siteId: string | null;
  /** A storm that the camera turns with, see app/weather.ts. */
  weatherId: string | null;
  look: LookId | null;
  toggle: (id: ToggleId) => void;
  setToggle: (id: ToggleId, value: boolean) => void;
  setMotion: (motion: MotionFrameId | null) => void;
  setTrueLength: (value: boolean) => void;
  setGalaxy: (value: boolean) => void;
  setMerger: (value: boolean) => void;
  setGas: (value: boolean) => void;
  setLife: (value: boolean) => void;
  setSpiral: (value: boolean) => void;
  setEruptions: (value: boolean) => void;
  setWeather: (id: string | null) => void;
  setLook: (look: LookId | null) => void;
  setFontPx: (fontPx: number) => void;
  setAdapts: (adapts: boolean) => void;
  setLevel: (level: number) => void;
  /**
   * Every trip to a body also leaves the other stars, the line-up of sizes, the Galaxy, the colliding
   * black holes, the Sun's life, the spiral, the eruptions, the storms and the way it was looked at.
   */
  setFocus: (id: string, siteId?: string) => void;
  setStar: (id: string) => void;
  setSize: (id: string) => void;
  setCosmos: (id: string) => void;
}

/** Small characters show more, but need a dense screen to stay readable. */
const defaultFontPx = (): number => ((globalThis.devicePixelRatio ?? 1) >= 1.5 ? 7 : 8);

/** Character sizes on offer, in CSS pixels. */
export const CHARACTER_SIZES = [
  { label: 'Small', px: 6 },
  { label: 'Medium', px: defaultFontPx() },
  { label: 'Large', px: 13 },
] as const;

/** Somewhere outside the solar system. */
const AWAY = {
  focusId: 'sun',
  star: null,
  size: null,
  cosmos: null,
  siteId: null,
  weatherId: null,
  look: null,
  galaxy: false,
  merger: false,
  life: false,
  spiral: false,
  eruptions: false,
  motion: null,
} satisfies Partial<Settings>;

export const useSettings = create<Settings>()((set) => ({
  toggles: {
    orbits: true,
    labels: true,
    asteroids: true,
    satellites: true,
    solarWind: true,
    magnetism: true,
    skyLights: true,
    constellations: false,
    clouds: true,
    strongColors: true,
  },
  motion: null,
  trueLength: false,
  galaxy: false,
  merger: false,
  gas: true,
  life: false,
  spiral: false,
  eruptions: false,
  fontPx: CHARACTER_SIZES[1].px,
  adapts: true,
  level: 0,
  focusId: 'sun',
  star: null,
  size: null,
  cosmos: null,
  siteId: null,
  weatherId: null,
  look: null,
  toggle: (id) => set((s) => ({ toggles: { ...s.toggles, [id]: !s.toggles[id] } })),
  setToggle: (id, value) => set((s) => ({ toggles: { ...s.toggles, [id]: value } })),
  setMotion: (motion) => set({ motion }),
  setTrueLength: (trueLength) => set({ trueLength }),
  setGalaxy: (galaxy) => set({ galaxy }),
  setMerger: (merger) => set({ merger }),
  setGas: (gas) => set({ gas }),
  setLife: (life) => set({ life }),
  setSpiral: (spiral) => set({ spiral }),
  setEruptions: (eruptions) => set({ eruptions }),
  setWeather: (weatherId) => set({ weatherId }),
  setLook: (look) => set({ look }),
  setFontPx: (fontPx) => set({ fontPx }),
  setAdapts: (adapts) => set({ adapts }),
  setLevel: (level) => set({ level }),
  setFocus: (focusId, siteId) =>
    set({
      focusId,
      siteId: siteId ?? null,
      weatherId: null,
      look: null,
      star: null,
      size: null,
      cosmos: null,
      galaxy: false,
      merger: false,
      life: false,
      spiral: false,
      eruptions: false,
    }),
  setStar: (star) => set({ ...AWAY, star }),
  setSize: (size) => set({ ...AWAY, size }),
  setCosmos: (cosmos) => set({ ...AWAY, cosmos }),
}));
