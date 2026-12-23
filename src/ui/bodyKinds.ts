import { bodyById } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { isVisitor } from '@/core/visitors/index.ts';
import { roleLabel } from '@/ui/satelliteFacts.tsx';

const KINDS: Record<Exclude<BodyDefinition['kind'], 'spacecraft'>, string> = {
  star: 'Star',
  planet: 'Planet',
  'dwarf-planet': 'Dwarf planet',
  moon: 'Moon',
  asteroid: 'Asteroid',
  comet: 'Comet',
};

/** "Moon of Jupiter" */
export function kindText(body: BodyDefinition): string {
  if (body.kind === 'spacecraft') return roleLabel(body);
  if (isVisitor(body.id)) return `${body.kind === 'comet' ? 'Comet' : 'Object'} from another star`;
  const parent = body.kind === 'moon' && body.parent && bodyById(body.parent);
  return parent ? `${KINDS.moon} of ${parent.name}` : KINDS[body.kind];
}
