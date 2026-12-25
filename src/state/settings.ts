import { create } from 'zustand';
import type { FallViewId } from '@/app/FallTime.ts';
import type { PointView } from '@/app/lagrange.ts';
import type { CollisionId } from '@/core/collisions/story.ts';
import type { MissionId } from '@/core/missions/index.ts';
import type { TripChoice } from '@/core/trip/choice.ts';
import type { MotionFrameId } from '@/core/physics/solarMotion.ts';
import type { TideId } from '@/core/tides/index.ts';
import type { VisitId } from '@/core/visitors/index.ts';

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
  ...(['points', 'belts'] as const),
  ...(['above', 'side', 'stars', 'hole', 'nebulae'] as const),
  ...(['core', 'mini-spiral', 'bubbles', 'streams'] as const),
  ...(['holes', 'waves'] as const),
  ...(['crash', 'telescopes'] as const),
  // A cut through a star, in the story of its life.
  ...(['inside'] as const),
] as const;
export type LookId = (typeof LOOKS)[number];

/** The parts of the story about how far our light and our radio waves reach. */
export type ReachId = 'flash' | 'radio' | 'seen';

/** Where the camera is, and how it looks at what is there. */
export interface Place {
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
  /** Null shows the solar system at rest; otherwise trails follow the Sun's motion in this frame. */
  motion: MotionFrameId | null;
  /** Shows the Sun's path around the Milky Way instead of the solar system. */
  galaxy: boolean;
  /** Shows two black holes that collide, far outside the Milky Way. */
  merger: boolean;
  /** Shows how the Milky Way and Andromeda may meet, billions of years from now. */
  meeting: boolean;
  /** Shows two neutron stars that collide, and what comes of it. */
  kilonova: boolean;
  /** Shows your fall into the black hole of the Milky Way, and from where. */
  fall: FallViewId | null;
  /** Shows the Sun at any age, from its birth to its end, instead of the solar system today. */
  life: boolean;
  /** The space mission that is replayed. */
  mission: MissionId | null;
  /** Shows the day somebody was born, and how far they have come since. */
  birthday: boolean;
  /** Shows how long this vehicle takes to this place. */
  trip: TripChoice | null;
  /** Tells how the asteroid Apophis passes the Earth in 2029. */
  apophis: boolean;
  /** Tells how the Milky Way, the Sun and the planets move through space at the same time. */
  voyage: boolean;
  /** Follows a flash of light, our radio waves, or what others see of us, from the Earth outwards. */
  reach: ReachId | null;
  /** Id of the star from which the camera looks back at the Earth, while it does. */
  seenFrom: string | null;
  /** Tells how the Moon was born and drifts away, far from the solar system of today. */
  moonStory: boolean;
  /** Shows a star or a moon that comes so close to something heavier that it is torn apart. */
  tide: TideId | null;
  /** Shows a comet or a spacecraft on its way to a collision that people watched. */
  collision: CollisionId | null;
  /** Shows the Earth as it was, from its birth on. */
  earth: boolean;
  /** Follows what came from other stars through the solar system: all of them, or one. */
  visitor: VisitId | null;
  /** Shows how the Sun's field winds up between the planets. It hides the streams of meteors. */
  spiral: boolean;
  /**
   * Clears the lines of the magnetic field away from the Sun, or from the planet of a moon, to watch what
   * is thrown out.
   */
  eruptions: boolean;
  /** Shows the Lagrange points of the body in focus: all of them, those next to it, or one. */
  points: PointView | null;
  /** Shows the particles that the magnetic field of the planet in focus holds, and hides its lines. */
  belts: boolean;
}

/** Whether the view is about something that the solar wind, the dust of comets and other lines would hide. */
export const isUncluttered = ({ points, belts }: Pick<Place, 'points' | 'belts'>): boolean =>
  points !== null || belts;

export interface Settings extends Place {
  toggles: Record<ToggleId, boolean>;
  /** Draws the way forward at its real length, which makes most paths look straight. */
  trueLength: boolean;
  /** Draws the gas that may have been around the black holes that collide. */
  gas: boolean;
  /** Colours the debris of the Moon's birth by the planet that it comes from. */
  origins: boolean;
  /** Character size in CSS pixels. */
  fontPx: number;
  /** Whether a slow computer gets less detail. */
  adapts: boolean;
  /** How much detail it gets at the moment, see app/detail.ts. 0 is everything. */
  level: number;
  toggle: (id: ToggleId) => void;
  setToggle: (id: ToggleId, value: boolean) => void;
  setMotion: (motion: MotionFrameId | null) => void;
  setTrueLength: (value: boolean) => void;
  setGalaxy: (value: boolean) => void;
  setGas: (value: boolean) => void;
  setOrigins: (value: boolean) => void;
  setLook: (look: LookId | null) => void;
  setFontPx: (fontPx: number) => void;
  setAdapts: (adapts: boolean) => void;
  setLevel: (level: number) => void;
  /** Goes to another place. Whatever is not given is reset, so that no view leaves a trace. */
  goTo: (place: Partial<Place>) => void;
}

/** Small characters show more, but need a dense screen to stay readable. */
const defaultFontPx = (): number => ((globalThis.devicePixelRatio ?? 1) >= 1.5 ? 7 : 8);

/** Character sizes on offer, in CSS pixels. */
export const CHARACTER_SIZES = [
  { label: 'Small', px: 6 },
  { label: 'Medium', px: defaultFontPx() },
  { label: 'Large', px: 13 },
] as const;

/** The solar system at rest. */
const START: Place = {
  focusId: 'sun',
  star: null,
  size: null,
  cosmos: null,
  siteId: null,
  weatherId: null,
  look: null,
  galaxy: false,
  merger: false,
  meeting: false,
  kilonova: false,
  fall: null,
  life: false,
  mission: null,
  birthday: false,
  trip: null,
  apophis: false,
  voyage: false,
  reach: null,
  seenFrom: null,
  moonStory: false,
  tide: null,
  collision: null,
  earth: false,
  visitor: null,
  spiral: false,
  eruptions: false,
  points: null,
  belts: false,
  motion: null,
};

export const useSettings = create<Settings>()((set) => ({
  ...START,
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
  trueLength: false,
  gas: true,
  origins: false,
  fontPx: CHARACTER_SIZES[1].px,
  adapts: true,
  level: 0,
  toggle: (id) => set((s) => ({ toggles: { ...s.toggles, [id]: !s.toggles[id] } })),
  setToggle: (id, value) => set((s) => ({ toggles: { ...s.toggles, [id]: value } })),
  setMotion: (motion) => set({ motion }),
  setTrueLength: (trueLength) => set({ trueLength }),
  setGalaxy: (galaxy) => set({ galaxy }),
  setGas: (gas) => set({ gas }),
  setOrigins: (origins) => set({ origins }),
  setLook: (look) => set({ look }),
  setFontPx: (fontPx) => set({ fontPx }),
  setAdapts: (adapts) => set({ adapts }),
  setLevel: (level) => set({ level }),
  goTo: (place) => set({ ...START, ...place }),
}));
