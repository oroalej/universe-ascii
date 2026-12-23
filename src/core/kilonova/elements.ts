/** An element that such crashes make, and how much of all of it on the Earth was made by adding neutrons fast. */
export interface HeavyElement {
  symbol: string;
  name: string;
  /**
   * Share of its atoms in the solar system from the fast capture of neutrons, percent: Prantzos et al. 2020, MNRAS
   * 491, 1832, table 4. Crashes of neutron stars are the only place where that was seen.
   */
  fast: number;
  /** Where it was found in the light of such a crash. */
  seen?: string;
}

export const heavyElements: readonly HeavyElement[] = [
  { symbol: 'Sr', name: 'Strontium', fast: 8, seen: 'in this cloud' },
  { symbol: 'Y', name: 'Yttrium', fast: 22, seen: 'in this cloud' },
  { symbol: 'Ag', name: 'Silver', fast: 79 },
  { symbol: 'Te', name: 'Tellurium', fast: 81, seen: 'after a burst in 2023' },
  { symbol: 'I', name: 'Iodine', fast: 97 },
  { symbol: 'Nd', name: 'Neodymium', fast: 39 },
  { symbol: 'Eu', name: 'Europium', fast: 95 },
  { symbol: 'Ir', name: 'Iridium', fast: 99 },
  { symbol: 'Pt', name: 'Platinum', fast: 92 },
  { symbol: 'Au', name: 'Gold', fast: 94 },
  { symbol: 'Th', name: 'Thorium', fast: 100 },
  { symbol: 'U', name: 'Uranium', fast: 100 },
];
