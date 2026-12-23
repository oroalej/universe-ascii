/** The places to choose from, the closest first. */

export const GOAL_KINDS = [
  { id: 'near', label: 'Around the Sun' },
  { id: 'far', label: 'Beyond the planets' },
] as const;

export const GOAL_IDS = [
  ...(['moon', 'venus', 'mars', 'mercury', 'sun'] as const),
  ...(['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const),
  ...(['edge', 'star', 'galaxy', 'all'] as const),
] as const;
export type GoalId = (typeof GOAL_IDS)[number];
/** What the camera only shows from afar. */
export type FarId = 'edge' | 'star' | 'galaxy' | 'all';
/** The bodies among them. */
export type NearId = Exclude<GoalId, FarId>;

export interface Goal {
  id: GoalId;
  kind: (typeof GOAL_KINDS)[number]['id'];
  name: string;
  /** As it stands in a sentence. */
  inText: string;
  /** Whether a spacecraft could coast there from the Earth. */
  coasts: boolean;
  /** Other words that find it. */
  also: string;
}

const planet = (id: NearId, name: string, also: string): Goal => ({
  ...{ id, kind: 'near', name, inText: name, coasts: true, also },
});
const beyond = (id: FarId, name: string, inText: string, also: string): Goal => ({
  ...{ id, kind: 'far', name, inText, coasts: false, also },
});

export const goals: readonly Goal[] = [
  { ...planet('moon', 'The Moon', 'lunar'), inText: 'the Moon' },
  planet('venus', 'Venus', ''),
  planet('mars', 'Mars', 'red planet'),
  planet('mercury', 'Mercury', ''),
  { ...planet('sun', 'The Sun', ''), inText: 'the Sun', coasts: false },
  planet('jupiter', 'Jupiter', ''),
  planet('saturn', 'Saturn', ''),
  planet('uranus', 'Uranus', ''),
  planet('neptune', 'Neptune', ''),
  // One push would have to make it so fast that it left the Sun for good.
  { ...planet('pluto', 'Pluto', 'dwarf planet'), coasts: false },
  beyond(
    ...(['edge', 'Edge of the solar wind', 'the edge of the solar wind'] as const),
    'heliopause interstellar space edge of the solar system',
  ),
  beyond('star', 'The next star', 'the next star', 'proxima centauri light-years'),
  beyond(
    ...(['galaxy', 'Middle of the Milky Way', 'the middle of the Milky Way'] as const),
    'centre center of our galaxy sagittarius',
  ),
  beyond('all', 'The oldest light', 'the oldest light', 'edge of the observable universe'),
];

const byId = new Map(goals.map((goal) => [goal.id, goal]));
export const goalById = (id: GoalId): Goal => byId.get(id)!;
export const isGoal = (id: string | null | undefined): id is GoalId => byId.has(id as GoalId);
export const isFar = (id: GoalId): id is FarId => goalById(id).kind === 'far';
