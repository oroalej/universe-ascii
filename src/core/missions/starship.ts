/**
 * Sizes of Starship and Super Heavy in version 3, m. SpaceX publishes the heights and the width. Everything smaller was
 * measured in pictures: spacecraft-models/starship, "Starship and Super Heavy dimensions".
 */
export const STARSHIP = {
  wide: 9,
  /** The ship, from the lower edge of its skirt to its nose. */
  ship: 52.1,
  /** Super Heavy, from the ends of its engines to the top of the open ring on which the ship stands. */
  booster: 72.3,
  /** Both on top of each other. */
  stack: 124.4,
} as const;

/** From the end of the booster to the middle of each, as the paths have them, m. */
export const MIDDLE = {
  stack: STARSHIP.stack / 2,
  booster: STARSHIP.booster / 2,
  ship: STARSHIP.booster + STARSHIP.ship / 2,
} as const;

/** The legs of a landed ship keep its skirt this far above the ground, m. */
export const LEGS = { moon: 3, mars: 1.6 } as const;

/**
 * The launch from pad 39A, in s after the lift-off, as SpaceX planned it for the 16th flight in December 2026:
 * spacex.com, "Starship's sixteenth flight test".
 */
export const LAUNCH = {
  /** The story begins so long before the lift-off, and with it the look of the tower. */
  countdown: 20,
  ignition: -3,
  staging: 140,
  /** The booster turns around, and flies back to the tower. */
  boostback: [145, 182],
  landingBurn: [364, 389],
  caught: 389,
} as const;

/**
 * The tower at pad 39A, m. x is up from the ground at the pad, and the middle of the launch mount is at y = z = 0. The
 * tower stands 1000 feet east of the Falcon 9 pad: spaceflightnow.com, 16 June 2022. The tanks for the propellants are
 * east of the trench, and those for the water behind the tower: nasaspaceflight.com, 23 July 2025. So the tower is taken
 * to be west of the mount, and the trench to go from north to south, which nobody has published.
 */
export const TOWER = {
  /** Where the launch mount stands, degrees. Good to some 50 m. */
  latitude: 28.608,
  longitude: -80.6008,
  /** From the mount to the tower, in degrees from north over east. The back of the ship looks that way. */
  azimuth: 270,
  /** The trench below the mount goes this way, and is open at both ends: degrees from north over east. */
  trench: 0,
  /**
   * The ends of the engines of the booster are so high above the ground before the start, and when the arms catch it.
   * Both are estimated: the mount is lower than the first one in Texas, which was about 20 m high.
   */
  mount: 14,
  caught: 24,
} as const;

/** The landing on the Moon, in s after the engines light in orbit around it. */
export const MOON_LANDING = {
  /** While the legs unfold. */
  legs: [500, 525],
  /** The engines high on its sides take over from those at its end, so that less dust is blown away. */
  upper: 555,
  touchdown: 600,
} as const;

/** The landing on Mars, in s after the engines light: it swings upright, and comes down on its tail. */
export const MARS_LANDING = {
  /** From the edge of the air, 125 km up, to the moment when the engines light, s. */
  fall: 416.4,
  upright: 5,
  touchdown: 40,
} as const;

/** Film seconds in which the bases grow are this many seconds of their stories. */
export const BASE_PACE = 20;
