import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { type BodyView, MARKS_PER_CHARACTER } from '@/app/BodyViews.ts';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { galaxyParts, HEIGHT_FACTOR, locateInGalaxy } from '@/app/galaxy.ts';
import { landingMarks } from '@/app/landings.ts';
import { streamStrengths } from '@/app/meteors.ts';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { LINE_SUN } from '@/app/sizes.ts';
import { starAxes } from '@/app/StarViews.ts';
import type { PathView } from '@/app/paths.ts';
import { locateWeather } from '@/app/weather.ts';
import { windView } from '@/app/winds.ts';
import { bodyById, isSatellite } from '@/core/bodies/index.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { landingSites, type LandingSite } from '@/core/landings/index.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance, dot, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { SHADOW_TO_HORIZON } from '@/core/sizes/index.ts';
import { habitableZone } from '@/core/stars/light.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { cellSize } from '@/render/ascii/glyphAtlas.ts';
import { cometMarks, locateCometMarks } from '@/scene/cometMarks.ts';
import {
  cosmicLabels,
  cosmicMarks,
  MILKY_WAY_LABEL,
  pickCosmic,
  VISITED_LABEL,
} from '@/scene/cosmicMarks.ts';
import { locateFlare } from '@/scene/flareMark.ts';
import { galaxyMarks, sunPlaceAt } from '@/scene/galaxyMarks.ts';
import { locateEclipse } from '@/scene/eclipseMark.ts';
import { lifeMarks, locateLifeMarks } from '@/scene/lifeMarks.ts';
import { locatePlumeMarks, plumeMarks } from '@/scene/plumeMarks.ts';
import { locateMergerMarks, mergerMarks } from '@/scene/mergerMarks.ts';
import { byRank, isMinor, ringMarks, ZONE_LABEL } from '@/scene/starMarks.ts';
import { locateStreamMarks, streamMarks } from '@/scene/streamMarks.ts';
import { locateWindMarks, windMarks } from '@/scene/windMarks.ts';
import { useSettings } from '@/state/settings.ts';

export const APEX_LABEL = 'solar-apex';
export const ECLIPSE_LABEL = 'eclipse';
export const FLARE_LABEL = 'flare';
export const WEATHER_LABEL = 'weather';
/** Label text metrics in CSS pixels; keep in step with `.label` in styles.css. */
const LETTER_WIDTH = 7.3;
const LINE_HEIGHT = 16;
/** Camera heights over the plane of the Galaxy that still count as from the side, radians. */
const SIDE_VIEW = 0.3;
/** About half the width of the Moon's full shadow, which its name has to clear. */
const HALF_WIDTH_KM = 130;
/** Bodies smaller than this, in marks, are dots that hide nothing. */
const COVERING_PIXELS = 2;
/** From the middle of a landing mark to its name, CSS pixels. */
const LANDING_OFFSET = { usual: 9, chosen: 20 };

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const point = new Vector3();
const point3: Vec3 = [0, 0, 0];

function priority(view: BodyView, focusId: string): number {
  const { id, kind, parent, spacecraft } = view.body;
  if (id === focusId) return 0;
  if (kind === 'star') return 1;
  if (kind === 'planet') return 2;
  if (spacecraft)
    return { station: 2.5, probe: 2.6, telescope: 3.5 }[spacecraft.role as string] ?? 7;
  if (kind === 'moon') return parent === focusId ? 3 : 4;
  return kind === 'dwarf-planet' ? 5 : 6;
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Places the HTML names next to their bodies, on the character grid, without overlaps. */
export function LabelProjector() {
  const simulation = useSimulation();
  const size = useThree((state) => state.size);
  const pixelRatio = useThree((state) => state.viewport.dpr);

  useFrame(({ camera }) => {
    const {
      toggles,
      focusId,
      siteId,
      fontPx,
      galaxy,
      merger,
      spiral,
      motion,
      trueLength,
      eruptions,
    } = useSettings.getState();
    const { rig } = simulation;
    const cosmos = simulation.cosmos.place(rig.focusId);
    const { milkyWay, nebulae } = cosmosParts(simulation);
    const cell = cellSize(fontPx, pixelRatio);
    const cellWidth = cell.width / pixelRatio;
    const cellHeight = cell.height / pixelRatio;
    const markPx = cellHeight / MARKS_PER_CHARACTER;

    const project = (x: number, y: number, z: number) => {
      point.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      if (point.z >= 0) return null;
      const scale =
        size.height / 2 / Math.tan(((camera as { fov?: number }).fov ?? 45) * (Math.PI / 360));
      const sx = size.width / 2 + (point.x / -point.z) * scale;
      const sy = size.height / 2 - (point.y / -point.z) * scale;
      const inside = sx > -20 && sy > -20 && sx < size.width + 20 && sy < size.height + 20;
      return inside ? { x: sx, y: sy } : null;
    };

    const parts = galaxyParts(simulation);
    // Whether the solar system is only a point, or not in view at all.
    const outside = galaxy || merger || !parts.home;
    const moment = {
      tdb: simulation.snapshot.tdb,
      myr: simulation.galaxyTime.years / 1e6,
      height: trueLength ? 1 : HEIGHT_FACTOR,
    };
    for (const view of simulation.views.list) {
      const shown = view.available && (!outside || view.body.id === 'sun');
      view.screen = shown ? project(...view.local) : null;
    }

    // Millions of years from today, the Sun is elsewhere in the Galaxy.
    const sun = simulation.views.get('sun');
    if (sun && moment.myr !== 0) {
      const [x, y, z] = sunPlaceAt(moment.myr);
      const place = locateInGalaxy([x, y, z * moment.height]);
      sun.screen = project(...sub(point3, place, rig.position));
    }

    const placed: Box[] = [];
    /** Shows a name, unless another one is in the way. */
    const place = (id: string, x: number, y: number, required: boolean): boolean => {
      const element = simulation.labels.get(id);
      if (!element) return false;
      const left = Math.round(x / cellWidth) * cellWidth;
      const top = Math.round((y - LINE_HEIGHT / 2) / cellHeight) * cellHeight;
      const width = (element.textContent?.length ?? 0) * LETTER_WIDTH + 8;
      const box = { left, top, right: left + width, bottom: top + LINE_HEIGHT };
      const free = required || !placed.some((other) => overlaps(box, other));
      element.hidden = !free;
      if (!free) return false;
      placed.push(box);
      element.style.transform = `translate(${left}px, ${top}px)`;
      return true;
    };

    // Before the names of satellites, which would take its place.
    const eclipseName = simulation.labels.get(ECLIPSE_LABEL);
    if (eclipseName) eclipseName.hidden = true;
    const eclipse = toggles.labels && !outside && motion === null && locateEclipse(simulation);
    const eclipseAt = eclipse && project(...eclipse.at);
    if (eclipseName && eclipse && eclipseAt) {
      if (eclipseName.textContent !== eclipse.name) eclipseName.textContent = eclipse.name;
      const pixelsPerRadian = size.height / (FIELD_OF_VIEW * DEG);
      const outline = (HALF_WIDTH_KM / length(eclipse.at)) * pixelsPerRadian;
      place(ECLIPSE_LABEL, eclipseAt.x + outline + 10, eclipseAt.y, true);
    }

    const flareName = simulation.labels.get(FLARE_LABEL);
    if (flareName) flareName.hidden = true;
    const flare = eruptions && toggles.labels && toggles.solarWind && locateFlare(simulation);
    const flareAt = flare && project(...flare.at);
    if (flareName && flare && flareAt) {
      if (flareName.textContent !== flare.name) flareName.textContent = flare.name;
      place(FLARE_LABEL, flareAt.x + 14, flareAt.y, true);
    }

    const stormName = simulation.labels.get(WEATHER_LABEL);
    if (stormName) stormName.hidden = true;
    const storm = toggles.labels && !outside && motion === null && locateWeather(simulation);
    const stormAt = storm && project(...storm.at);
    if (stormName && storm && stormAt) {
      const pixelsPerRadian = size.height / (FIELD_OF_VIEW * DEG);
      const outline = (storm.radius / length(storm.at)) * pixelsPerRadian;
      place(WEATHER_LABEL, stormAt.x + outline + 10, stormAt.y, true);
    }

    if (outside) {
      const sunShown =
        !simulation.sizeViews.active &&
        ((parts.disc > 0.5 && milkyWay > 0.5 && !cosmos) || (toggles.labels && parts.sky > 0));
      for (const { body, screen } of simulation.views.list) {
        const element = simulation.labels.get(body.id);
        if (element) element.hidden = true;
        if (body.id !== 'sun' || !screen || !sunShown || simulation.life.active) continue;
        place('sun', screen.x + 16, screen.y, true);
      }
    }
    placeSizes(simulation, { project, place, markPx, shown: toggles.labels });
    const lifePlaces = locateLifeMarks(simulation, toggles.labels);
    for (const { id } of lifeMarks) {
      const element = simulation.labels.get(id);
      if (element) element.hidden = true;
      const mark = lifePlaces.get(id);
      const at = mark && project(...mark.at);
      if (!element || !mark || !at) continue;
      if (element.textContent !== mark.text) element.textContent = mark.text;
      place(id, at.x + 8, at.y, false);
    }
    placeStars(simulation, { project, place, markPx, shown: toggles.labels && !galaxy && !merger });
    const seenFrom = Math.abs(rig.pitch) > SIDE_VIEW ? 'above' : 'side';
    for (const { id, part, only = seenFrom, labelAt, position } of galaxyMarks) {
      const element = simulation.labels.get(id);
      if (element) element.hidden = true;
      if (!galaxy || milkyWay < 0.5 || nebulae > 0.5) continue;
      if (!toggles.labels || parts[part] < 0.6 || only !== seenFrom) continue;
      const absolute = position(moment);
      const at = absolute && project(...sub(point3, absolute, rig.position));
      if (!at) continue;
      const text = labelAt?.(moment.myr);
      if (element && text && element.textContent !== text) element.textContent = text;
      // Long names slide back in from the edge of a narrow screen.
      const room = size.width - (element?.textContent?.length ?? 0) * LETTER_WIDTH - 12;
      const offset = id.startsWith('galaxy-center') ? 26 : 10;
      place(id, at.x < size.width ? Math.min(at.x + offset, Math.max(4, room)) : at.x, at.y, false);
    }
    placeCosmos(simulation, project, place, size, toggles.labels);
    simulation.pickPlace = (x, y) => pickCosmic(simulation, project, x, y);
    const winds = windView(
      simulation,
      toggles.solarWind && toggles.labels && motion === null && !outside,
    );
    const streams = streamStrengths(
      simulation,
      toggles.skyLights && toggles.labels && motion === null && !spiral && !outside,
    );
    const marks = [...cometMarks, ...windMarks, ...streamMarks];
    const markPlaces = [
      ...locateCometMarks(simulation, toggles.labels && motion === null && !outside),
      ...locateWindMarks(simulation, winds).map((position) => (position ? [position] : [])),
      ...locateStreamMarks(simulation, streams),
    ];
    const placeMarks = () =>
      marks.forEach(({ id }, index) => {
        const element = simulation.labels.get(id);
        if (element) element.hidden = true;
        markPlaces[index].some((position) => {
          const at = project(...position);
          return at && place(id, at.x + 8, at.y, false);
        });
      });

    const placeLandings = () => {
      for (const { id } of landingSites) {
        const element = simulation.labels.get(id);
        if (element) element.hidden = true;
      }
      if (!toggles.labels) return;
      const rank = (site: LandingSite) => (site.id === siteId ? 0 : site.crewed ? 1 : 2);
      const marks = landingMarks(simulation).filter(({ strength }) => strength > 0.5);
      for (const { site, place: position } of marks.sort((a, b) => rank(a.site) - rank(b.site))) {
        const at = project(...position);
        const chosen = site.id === siteId;
        const offset = chosen ? LANDING_OFFSET.chosen : LANDING_OFFSET.usual;
        if (at) place(site.id, at.x + offset, at.y, chosen);
      }
    };

    const plumePlaces = locatePlumeMarks(
      simulation,
      toggles.skyLights && toggles.labels && motion === null && !outside,
    );
    const placePlumes = () => {
      for (const { id } of plumeMarks) {
        const element = simulation.labels.get(id);
        if (element) element.hidden = true;
        const position = plumePlaces.get(id);
        const at = position && project(...position);
        if (at) place(id, at.x + 12, at.y, false);
      }
    };

    const placeHoles = () => {
      const pixelsPerRadian = size.height / 2 / Math.tan((FIELD_OF_VIEW * DEG) / 2);
      const holes = locateMergerMarks(simulation, toggles.labels).map((mark) => ({
        ...mark,
        screen: project(...mark.at),
      }));
      for (const { id, at, radius, screen } of holes) {
        if (!screen) continue;
        const clear = (radius / length(at)) * pixelsPerRadian + 10;
        // Of two, each has its name on its own side.
        const left = holes.some((other) => (other.screen?.x ?? 0) > screen.x);
        const letters = simulation.labels.get(id)?.textContent?.length ?? 0;
        place(id, screen.x + (left ? -clear - letters * LETTER_WIDTH : clear), screen.y, false);
      }
    };

    for (const { id } of mergerMarks) {
      const element = simulation.labels.get(id);
      if (element) element.hidden = true;
    }
    placeLandings();
    placePlumes();
    if (outside) {
      placeMarks();
      placeHoles();
      placeApex(simulation, project, place);
      return;
    }

    const ordered = [...simulation.views.list].sort(
      (a, b) => priority(a, focusId) - priority(b, focusId),
    );
    for (const view of ordered) {
      const { id } = view.body;
      const visible =
        toggles.labels &&
        view.presence * view.steady > 0.5 &&
        isRelevant(view, focusId, simulation.rig.distance);
      if (!visible || !view.screen || isCovered(simulation, view)) {
        const element = simulation.labels.get(id);
        if (element) element.hidden = true;
        continue;
      }
      const offset = Math.min(view.pixels * markPx, size.width / 3) + 8;
      place(id, view.screen.x + offset, view.screen.y, id === focusId);
    }

    placeMarks();
    placeApex(simulation, project, place);
  });

  return null;
}

/** Names of nebulae, galaxies and everything further out. */
function placeCosmos(
  simulation: Simulation,
  project: Placing['project'],
  place: Placing['place'],
  { width, height }: { width: number; height: number },
  shown: boolean,
): void {
  for (const id of [...cosmicLabels, MILKY_WAY_LABEL, VISITED_LABEL]) {
    const element = simulation.labels.get(id);
    if (element) element.hidden = true;
  }
  if (!shown) return;
  for (const { id, name, offset, size, focus } of cosmicMarks(simulation)) {
    const element = simulation.labels.get(id);
    const at = project(...offset);
    if (!element || !at) continue;
    if (element.textContent !== name) element.textContent = name;
    // Below something large, and next to a dot.
    const radius = (size * height) / (FIELD_OF_VIEW * DEG);
    const small = radius < 14;
    const x = small ? at.x + 9 + radius : at.x - (name.length * LETTER_WIDTH) / 2;
    const y = small ? at.y : at.y + Math.min(radius + 10, height * 0.36);
    // Long names slide back in from the edge of the screen.
    const room = width - name.length * LETTER_WIDTH - 12;
    place(id, at.x < width ? Math.min(x, Math.max(4, room)) : x, y, focus);
  }
}

interface Placing {
  project: (x: number, y: number, z: number) => { x: number; y: number } | null;
  place: (id: string, x: number, y: number, required: boolean) => boolean;
  markPx: number;
  shown: boolean;
}

/** Gap between something in the line-up of sizes and the name below it, CSS pixels. */
const BELOW = 14;

/** Names in the line-up of sizes, below each one. What the camera looks at and the Sun come first. */
function placeSizes(simulation: Simulation, { project, place, markPx, shown }: Placing): void {
  const { sizeViews, rig, labels } = simulation;
  for (const view of sizeViews.list) {
    view.screen = null;
    const element = labels.get(view.entry.id);
    if (element) element.hidden = true;
  }
  if (!sizeViews.active) return;
  const rank = (id: string) => (id === rig.focusId ? 0 : id === LINE_SUN ? 1 : 2);
  const ordered = [...sizeViews.list].sort(
    (a, b) => rank(a.entry.id) - rank(b.entry.id) || b.pixels - a.pixels,
  );
  for (const view of ordered) {
    const { id, kind } = view.entry;
    const isSun = id === LINE_SUN;
    if (view.pixels < 1 && !isSun) continue;
    view.screen = project(...view.local);
    const element = labels.get(id);
    if (!view.screen || !element || !shown) continue;
    const tiny = isSun && view.drawRadius > view.entry.radius;
    const sunName = tiny ? 'Sun, enlarged' : 'Sun';
    if (isSun && element.textContent !== sunName) element.textContent = sunName;
    const dark = kind === 'black-hole' ? SHADOW_TO_HORIZON : kind === 'orbits' ? 0.62 : 1;
    const down = Math.max(view.pixels * dark, 1) * markPx + BELOW;
    const width = (element.textContent?.length ?? 0) * LETTER_WIDTH + 8;
    place(
      id,
      view.screen.x - (tiny ? LETTER_WIDTH : width / 2),
      view.screen.y + down,
      rank(id) < 2,
    );
  }
}

/** Most names on the map of nearby stars at once. */
const MOST_STAR_NAMES = 36;
/** How far away a star on the map may be to get a name, in distances of the camera from its focus. */
const NAMED_WITHIN = 2.2;
/** The map names dim stars once the view is this narrow, km. */
const CLOSE_MAP_KM = 14 * LIGHT_YEAR_KM;
/** Closer to the Sun than this, a dim star is named from further away. */
const PASSING_KM = 5 * LIGHT_YEAR_KM;
const namedLastFrame = new WeakMap<Simulation, Set<string>>();

/** Names of the system that the camera is at, and of the stars on the map. */
function placeStars(simulation: Simulation, { project, place, markPx, shown }: Placing): void {
  const { starViews, rig, labels } = simulation;
  const { star: focus, toggles } = useSettings.getState();
  const { home, neighbours } = galaxyParts(simulation);
  const last = namedLastFrame.get(simulation) ?? new Set();
  for (const id of last) {
    const element = labels.get(id);
    if (element) element.hidden = true;
  }
  const named = new Set<string>();
  namedLastFrame.set(simulation, named);
  for (const mapped of starViews.map) mapped.screen = null;
  const { current } = starViews;
  for (const view of current?.bodies ?? []) view.screen = null;
  if (home) return;
  const name = (id: string, x: number, y: number, required = false) => {
    if (shown && place(id, x, y, required)) named.add(id);
  };

  if (current) {
    const order = (id: string) => (id === focus ? 0 : id === current.star.id ? 1 : 2);
    const bodies = [...current.bodies].sort((a, b) => order(a.place.id) - order(b.place.id));
    for (const view of bodies) {
      const { id, planet } = view.place;
      const at = view.presence > 0.5 ? project(...view.local) : null;
      view.screen = at;
      // From next to a planet, the others are only specks.
      const speck = planet && view.cameraDistance > 400 * rig.distance;
      if (at && !speck)
        name(id, at.x + Math.min(view.pixels * markPx, 260) + 8, at.y, id === focus);
    }
    const zone = current.star.planets && habitableZone(current.star);
    if (zone && toggles.orbits) {
      const radius = ((zone.inner + zone.outer) / 2) * AU_KM;
      const width = radius / rig.distance;
      // In front of the star and to the right, whichever way the camera has turned.
      const angle = rig.yaw + 0.35;
      const place: Vec3 = [radius * Math.cos(angle), radius * Math.sin(angle), 0];
      const [x, y, z] = apply(place, starAxes(current.star)!, place);
      const [cx, cy, cz] = current.bodies[0].local;
      const at = width > 0.1 && width < 1.2 ? project(cx + x, cy + y, cz + z) : null;
      if (at) name(ZONE_LABEL, at.x, at.y);
    }
  }
  if (neighbours < 0.4) return;
  // The star next to the Sun comes first, and whoever passes by gets a name.
  const next = starViews.closest;
  const ranked = [next, ...starViews.map.filter((mapped) => mapped !== next).sort(byRank)];
  for (const mapped of ranked) {
    const { star, position } = mapped;
    if (star === current?.star) continue;
    const local = sub(point3, position, rig.position);
    mapped.screen = project(...local);
    if (!mapped.screen || named.size >= MOST_STAR_NAMES) continue;
    if (length(local) > NAMED_WITHIN * rig.distance) continue;
    const passing = length(position) < PASSING_KM;
    if (isMinor(star) && rig.distance > CLOSE_MAP_KM && !passing) continue;
    name(star.id, mapped.screen.x + 9, mapped.screen.y, mapped === next);
  }
  for (const { id, radius } of ringMarks) {
    const far = radius * LIGHT_YEAR_KM;
    const local = sub(point3, [0.62 * far, -0.785 * far, 0], rig.position);
    const at = project(...local);
    if (at) name(id, at.x + 4, at.y);
  }
}

/** Close to a planet, names of far-off asteroids and other planets' moons would only be clutter. */
function isRelevant(view: BodyView, focusId: string, zoom: number): boolean {
  const { id, kind, parent } = view.body;
  if (id === focusId || kind === 'star' || kind === 'planet') return true;
  if (kind === 'moon' && parent === focusId) return true;
  // Telescopes and probes are far apart, and matter only where one of them is close.
  const farOut = kind === 'spacecraft' && !isSatellite(view.body);
  return view.cameraDistance < zoom * (farOut ? 6 : 40);
}

/** True when another body lies across the line of sight. */
function isCovered(simulation: Simulation, view: BodyView): boolean {
  const { local, cameraDistance } = view;
  return simulation.views.list.some((other) => {
    if (other === view || other.presence === 0 || other.pixels < COVERING_PIXELS) return false;
    const along = dot(other.local, local) / cameraDistance ** 2;
    if (along <= 0 || along >= 1) return false;
    return distance(other.local, scale([0, 0, 0], local, along)) < other.drawRadius;
  });
}

function placeApex(
  simulation: Simulation,
  project: (x: number, y: number, z: number) => { x: number; y: number } | null,
  place: (id: string, x: number, y: number, required: boolean) => void,
): void {
  const element = simulation.labels.get(APEX_LABEL);
  const { paths } = simulation;
  if (!element) return;
  element.hidden = true;
  if (!paths) return;
  const lead = typeof paths.subject === 'object' ? paths.subject.system : 'sun';
  const text =
    lead === 'sun' ? 'The Sun is heading here' : `${bodyById(lead)?.name} is heading here`;
  if (element.textContent !== text) element.textContent = text;
  const screen = project(...apexPoint(simulation, paths));
  if (screen) place(APEX_LABEL, screen.x + 8, screen.y, false);
}

/** A point ahead of the Sun, or of the planet in view, along its motion, relative to the camera. */
export function apexPoint(simulation: Simulation, { subject, velocity }: PathView): Vec3 {
  const lead = simulation.views.get(typeof subject === 'object' ? subject.system : 'sun');
  const reach = (simulation.rig.distance * 0.32) / length(velocity);
  const [x, y, z] = lead?.local ?? [0, 0, 0];
  return [x + velocity[0] * reach, y + velocity[1] * reach, z + velocity[2] * reach];
}
