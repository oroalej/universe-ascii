import { atlas, atlasEvents } from '@/core/visitors/atlas.ts';
import { borisov, borisovEvents } from '@/core/visitors/borisov.ts';
import { oumuamua, oumuamuaEvents } from '@/core/visitors/oumuamua.ts';
import { together } from '@/core/visitors/together.ts';
import type { PathEvent, Visit, VisitId, VisitorId } from '@/core/visitors/visit.ts';

export { skySigns } from '@/core/visitors/skySigns.ts';
export * from '@/core/visitors/visit.ts';

/** The whole story first, then each visitor by itself. */
export const visits: readonly Visit[] = [together, oumuamua, borisov, atlas];
export const visitById = (id: string | null): Visit =>
  visits.find((visit) => visit.id === id) ?? together;

export const pathEvents: Readonly<Record<VisitorId, readonly PathEvent[]>> = {
  oumuamua: oumuamuaEvents,
  borisov: borisovEvents,
  'atlas-3i': atlasEvents,
};

/** Whose path a part of the story follows. Null while it is about all of them. */
export const followed = (id: VisitId): VisitorId | null => (id === 'together' ? null : id);
