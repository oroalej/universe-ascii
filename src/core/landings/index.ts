import { marsLandings } from '@/core/landings/mars.ts';
import { moonLandings } from '@/core/landings/moon.ts';
import { farLandings, venusLandings } from '@/core/landings/others.ts';
import type { LandingSite } from '@/core/landings/types.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

export type { LandingSite } from '@/core/landings/types.ts';

/** Every landing in one piece on a body of the catalogue, up to December 2026. */
export const landingSites: readonly LandingSite[] = [
  ...moonLandings,
  ...marsLandings,
  ...venusLandings,
  ...farLandings,
];

const byId = new Map(landingSites.map((site) => [site.id, site]));
const byBody = new Map<string, LandingSite[]>();
for (const site of landingSites) {
  const others = byBody.get(site.body);
  if (others) others.push(site);
  else byBody.set(site.body, [site]);
}

/** Returns undefined for unknown ids, which can arrive through URLs. */
export const landingById = (id: string): LandingSite | undefined => byId.get(id);

/** The landings on one body, oldest first. */
export const landingsOn = (bodyId: string): readonly LandingSite[] => byBody.get(bodyId) ?? [];

/** False when only the day is known. */
export const hasTimeOfDay = ({ landed }: LandingSite): boolean => landed.includes('T');

/** The moment of touchdown, TDB days since J2000. Noon where only the day is known. */
export const touchdownTdb = (site: LandingSite): number =>
  utcMsToTdb(Date.parse(hasTimeOfDay(site) ? site.landed : `${site.landed}T12:00Z`));
