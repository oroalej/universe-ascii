import { EDGE_VIEW } from '@/app/sceneSettings.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { stepOf } from '@/app/whereabouts.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { type ToggleId, useSettings } from '@/state/settings.ts';

/** The switches that change something in the view of the moment, in the order of the menu. */
export function layersInView(simulation: Simulation): ToggleId[] {
  const settings = useSettings.getState();
  const { life, moonStory, kilonova, tide, birthday, earth, fall, reach, merger, meeting } =
    settings;
  const { collision, mission, visitor, motion, star, focusId, trip } = settings;
  const step = stepOf(simulation);
  const nearEarth = focusId === 'earth' || bodyById(focusId)?.parent === 'earth';
  const clouds = nearEarth ? (['clouds'] as const) : [];
  if (life) return ['orbits', 'labels', 'solarWind', 'strongColors'];
  if (mission) return ['orbits', 'labels', ...clouds, 'strongColors'];
  if (moonStory || kilonova || meeting || tide || reach || collision)
    return ['orbits', 'labels', 'strongColors'];
  if (earth) return ['clouds', 'labels', 'strongColors'];
  if (birthday) {
    return [
      'orbits',
      'labels',
      'asteroids',
      'satellites',
      'clouds',
      'constellations',
      'strongColors',
    ];
  }
  if (trip) {
    // The road ends where the solar wind does, but on the way there it would only be in the way.
    const edge = simulation.rig.distance > EDGE_VIEW ? (['solarWind'] as const) : [];
    return ['orbits', 'labels', 'asteroids', 'clouds', ...edge, 'constellations', 'strongColors'];
  }
  if (settings.apophis) return ['orbits', 'labels', 'clouds', 'strongColors'];
  if (settings.voyage) return ['labels', 'strongColors'];
  if (visitor) return ['orbits', 'labels', 'asteroids', 'strongColors'];
  if (fall) return ['labels', 'strongColors'];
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
