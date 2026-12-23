import type { Simulation } from '@/app/Simulation.ts';
import { stepOf } from '@/app/whereabouts.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { type ToggleId, useSettings } from '@/state/settings.ts';

/** The switches that change something in the view of the moment, in the order of the menu. */
export function layersInView(simulation: Simulation): ToggleId[] {
  const { motion, life, mission, moonStory, kilonova, tide, merger, star, focusId } =
    useSettings.getState();
  const step = stepOf(simulation);
  if (life) return ['orbits', 'labels', 'solarWind', 'strongColors'];
  const nearEarth = focusId === 'earth' || bodyById(focusId)?.parent === 'earth';
  const clouds = nearEarth ? (['clouds'] as const) : [];
  if (mission) return ['orbits', 'labels', ...clouds, 'strongColors'];
  if (moonStory || kilonova || tide) return ['orbits', 'labels', 'strongColors'];
  if (merger || step !== 'solar') {
    return star ? ['orbits', 'labels', 'strongColors'] : ['labels', 'strongColors'];
  }
  // On the way through space, trails take the place of the orbits, and only what moves is drawn.
  const still: ToggleId[] = ['solarWind', 'magnetism', 'skyLights'];
  return [
    ...(motion !== null && focusId === 'sun' ? [] : (['orbits'] as const)),
    ...(['labels', 'asteroids', 'satellites'] as const),
    ...(motion === null ? still : []),
    ...clouds,
    ...(['constellations', 'strongColors'] as const),
  ];
}
