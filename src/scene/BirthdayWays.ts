import {
  BufferGeometry,
  DoubleSide,
  Group,
  Line,
  LineLoop,
  LineSegments,
  Mesh,
  Points,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { wayAt, type WayLook } from '@/app/birthday.ts';
import { birthSky } from '@/app/birthdaySky.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { turnsIn } from '@/core/birthday/journeys.ts';
import type { PlanetPath } from '@/core/birthday/planetPath.ts';
import type { BirthdayStory } from '@/core/birthday/story.ts';
import { TAU } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { addScaled, cross, dot, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import {
  barFragment,
  barVertex,
  beadFragment,
  beadVertex,
  sightFragment,
  sightVertex,
  turnFragment,
  turnVertex,
  wayFragment,
  wayVertex,
} from '@/render/shaders/birthday.ts';
import {
  barLayout,
  cityInView,
  cityPlace,
  HALF_WIDTH,
  knownBirthdays,
  numbered,
  sightLines,
} from '@/scene/birthdayMarks.ts';
import { wayOf } from '@/scene/birthdayPlace.ts';
import { ramp } from '@/core/stories/stages.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { GlowMaterial, OverlayMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { PlaceMark } from '@/scene/PlaceMark.ts';
import { sampleDensity } from '@/scene/screenSize.ts';

type Way = Pick<PlanetPath, 'places' | 'step' | 'count'>;

/** What the shaders need to put the past in its place. */
interface Course {
  uOrigin: Vec3;
  uWay: Vec3;
  uNow: number;
}

/** The way of one planet since the day of birth. */
class WayLine extends Line<BufferGeometry, GlowMaterial<ReturnType<typeof wayUniforms>>> {
  constructor(color: Readonly<Vec3>) {
    super(
      new BufferGeometry(),
      new GlowMaterial({
        vertexShader: wayVertex,
        fragmentShader: wayFragment,
        uniforms: wayUniforms(color),
      }),
    );
    alwaysDrawn(this, 1);
  }

  follow({ places, step, count }: Way): void {
    this.geometry.dispose();
    const days = Float32Array.from({ length: count }, (_, i) => i * step);
    this.geometry = geometryOf({ position: [places, 3], aDay: [days, 1] });
  }

  show(course: Course, strength: number, life = 0): void {
    this.visible = strength > 0;
    this.material.set({ ...course, uStrength: strength, uLife: life });
  }
}
const wayUniforms = (color: Readonly<Vec3>) => ({
  ...{ uOrigin: new Vector3(), uWay: new Vector3(), uNow: 0 },
  ...{ uColor: new Vector3(...color), uStrength: 1, uLife: 0 },
});

/** CSS pixels. */
const BEAD = { usual: 3.4, numbered: 6.5 };

/** One light for every birthday. */
class Beads extends Points<BufferGeometry, ReturnType<typeof beadMaterial>> {
  constructor() {
    super(new BufferGeometry(), beadMaterial());
    alwaysDrawn(this, 2);
  }

  follow(days: readonly number[], placeOn: (day: number) => Vec3, every: number): void {
    this.geometry.dispose();
    this.geometry = geometryOf({
      position: [days.flatMap(placeOn), 3],
      aDay: [[...days], 1],
      aSize: [days.map((_, age) => (age % every === 0 ? BEAD.numbered : BEAD.usual)), 1],
    });
  }

  override onBeforeRender(renderer: WebGLRenderer): void {
    this.material.set({ uDensity: sampleDensity(renderer) });
  }
}
const beadMaterial = () =>
  new GlowMaterial({
    vertexShader: beadVertex,
    fragmentShader: beadFragment,
    uniforms: {
      ...{ uOrigin: new Vector3(), uWay: new Vector3(), uNow: 0 },
      ...{ uStrength: 1, uDensity: 1 },
    },
  });

const TURN_POINTS = 144;
const MOST_TURNS = 5;
/** Each turn lies this much further out, and the first one starts a little above the ground. */
const LIFT = { first: 1.03, turn: 0.022 };

/** Half the height of the band, in radii of the Earth. */
const BAND = 0.009;

/** A band along the circle in which a latitude goes around the axis of the Earth. */
class TurnBand extends Mesh<BufferGeometry, ReturnType<typeof turnMaterial>> {
  constructor(color: Readonly<Vec3>) {
    const steps = Array.from({ length: TURN_POINTS * MOST_TURNS + 1 }, (_, i) => i);
    const corners = steps
      .slice(1)
      .flatMap((i) => [2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1]);
    super(
      geometryOf(
        {
          position: [new Float32Array(steps.length * 6), 3],
          aAngle: [steps.flatMap((i) => [i, i].map((n) => (n / TURN_POINTS) * TAU)), 1],
          aSide: [steps.flatMap(() => [-1, 1]), 1],
        },
        corners,
      ),
      turnMaterial(color),
    );
    alwaysDrawn(this, 1);
  }

  /** @param start from the centre of the Earth to where the way starts, km */
  show(center: Readonly<Vec3>, start: Readonly<Vec3>, axis: Readonly<Vec3>, angle: number): void {
    const height = dot(start, axis);
    const across = addScaled([0, 0, 0], start, axis, -height);
    scale(across, across, LIFT.first);
    this.material.set({
      uCenter: addScaled([0, 0, 0], center, axis, height),
      uAcross: across,
      uAhead: cross([0, 0, 0], axis, across),
      uHalf: scale([0, 0, 0], axis, BAND * length(start)),
      uNow: angle,
    });
  }
}
// It hides the ground behind it, which is brighter than any glow.
const turnMaterial = (color: Readonly<Vec3>) =>
  new SceneMaterial({
    vertexShader: turnVertex,
    fragmentShader: turnFragment,
    side: DoubleSide,
    uniforms: {
      ...{ uCenter: new Vector3(), uAcross: new Vector3(), uAhead: new Vector3() },
      ...{ uHalf: new Vector3(), uLift: LIFT.turn, uColor: new Vector3(...color), uNow: 0 },
    },
  });

const MOST_BARS = 16;

/** Straight lines of an even width on the screen. */
class Bars extends Mesh<LiveGeometry<'position' | 'aColor'>, OverlayMaterial> {
  private used = 0;

  constructor() {
    const corners = Array.from({ length: MOST_BARS }, (_, i) => i * 4).flatMap((i) => [
      ...[i, i + 1, i + 2],
      ...[i + 2, i + 1, i + 3],
    ]);
    super(
      LiveGeometry.ofSize(MOST_BARS * 4, { position: 3, aColor: 3 }, corners),
      new OverlayMaterial({
        vertexShader: barVertex,
        fragmentShader: barFragment,
        side: DoubleSide,
      }),
    );
    alwaysDrawn(this, 4);
  }

  begin(): void {
    this.used = 0;
  }

  /** @param half half the width, in distances from the camera */
  draw(from: Readonly<Vec3>, to: Readonly<Vec3>, color: Readonly<Vec3>, half: number): void {
    if (this.used >= MOST_BARS) return;
    const { position, aColor } = this.geometry.attributes;
    const along: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    [from, to].forEach((end, i) => {
      const side = cross([0, 0, 0], along, end);
      normalize(side, side);
      const width = half * length(end);
      for (const [k, sign] of [-1, 1].entries()) {
        const at = this.used * 4 + i * 2 + k;
        position.setXYZ(at, ...addScaled([0, 0, 0], end, side, sign * width));
        aColor.setXYZ(at, ...(color as Vec3));
      }
    });
    this.used++;
  }

  finish(): void {
    this.visible = this.used > 0;
    this.geometry.setDrawRange(0, this.used * 6);
    this.geometry.send();
  }
}

const YOU: Readonly<Vec3> = [1, 0.86, 0.4];
const EQUATOR: Readonly<Vec3> = [0.45, 0.85, 1];
const SIGHT: Readonly<Vec3> = [0.2, 0.34, 0.5];
const MOST_SIGHTS = 8;
const OUTLINE: Readonly<Vec3> = [0.55, 0.55, 0.6];
const OUTLINE_POINTS = 96;
/** Lit share of the Moon below which it has an outline. In step with birthdayFacts.tsx. */
const DARK = 0.1;

/** The city, the turns with the Earth, the ways of the planets and the straight lines at the end. */
export class BirthdayWays extends SceneLayer {
  private readonly own = new WayLine(YOU);
  private readonly others = new Map<string, WayLine>();
  private readonly beads = new Beads();
  private readonly turns = new TurnBand(YOU);
  private readonly equator = new TurnBand(EQUATOR);
  private readonly bars = new Bars();
  private readonly mark = new PlaceMark(YOU, 15, 5);
  private readonly sights = alwaysDrawn(
    new LineSegments(
      LiveGeometry.ofSize(MOST_SIGHTS * 2, { position: 3 }),
      new GlowMaterial({
        vertexShader: sightVertex,
        fragmentShader: sightFragment,
        uniforms: { uColor: new Vector3(...SIGHT), uStrength: 1 },
      }),
    ),
    1,
  );
  /** Around a Moon that is almost all dark. */
  private readonly outline = alwaysDrawn(
    new LineLoop(
      LiveGeometry.ofSize(OUTLINE_POINTS, { position: 3 }),
      new GlowMaterial({
        vertexShader: sightVertex,
        fragmentShader: sightFragment,
        uniforms: { uColor: new Vector3(...OUTLINE), uStrength: 1 },
      }),
    ),
    1,
  );
  readonly object = new Group();
  private told: BirthdayStory | null = null;

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.add(this.own, this.beads, this.turns, this.equator, this.bars, this.mark);
    this.object.add(this.sights, this.outline);
  }

  /** Takes over the ways of a new life, once they are known. */
  private follow(): boolean {
    const { birthday } = this.simulation;
    if (this.told === birthday.story) return true;
    if (!birthday.ready) return false;
    this.told = birthday.story;
    this.own.follow(birthday.life);
    for (const path of birthday.companions) {
      let line = this.others.get(path.id);
      if (!line) {
        line = new WayLine(bodyById(path.id)!.appearance.color);
        this.others.set(path.id, line);
        this.object.add(line);
      }
      line.follow(path);
    }
    const { story, life } = birthday;
    this.beads.follow(
      knownBirthdays(this.simulation),
      (day) => life.placeAt(story.born + day),
      numbered(story.years),
    );
    return true;
  }

  update(): void {
    const { birthday, rig } = this.simulation;
    this.object.visible = birthday.active;
    if (!birthday.active) return;
    const { id } = birthday.story.at(birthday.seconds).stage;
    const look = wayAt(birthday.story, birthday.seconds);
    const known = this.follow();
    // The ways only make sense from between the planets.
    const there = rig.focusId === 'birthday-path' ? 1 : 0;
    this.showWays(look, known ? there : 0);
    this.showTurns(id === 'turning' && rig.focusId === 'earth');
    this.showBars(id === 'straight' && known ? look : null);
    this.showMark(look, known);
    this.showOutline(id === 'moon');
    this.showSights((id === 'planets' && there === 1) || (id === 'turning' && rig.flying));
  }

  private showWays(look: WayLook, there: number): void {
    const { birthday, rig } = this.simulation;
    const { life, story } = birthday;
    const [x, y, z] = rig.position;
    const course: Course = { uOrigin: [-x, -y, -z], uWay: look.way, uNow: look.now };
    this.own.show(course, look.strength * there, story.days);
    // At the true length, birthdays are far closer together than the marks on the screen.
    this.beads.visible = this.own.visible && look.bars[0] === 0;
    this.beads.material.set({ ...course, uStrength: look.strength });
    for (const line of this.others.values()) line.show(course, 0.42 * look.companions * there);
    if (life.known === 0) this.beads.visible = false;
  }

  private showTurns(shown: boolean): void {
    const { simulation, turns, equator } = this;
    const { story, birth } = simulation.birthday;
    const start = shown ? cityPlace(simulation, story.born) : null;
    const view = simulation.views.get('earth');
    turns.visible = equator.visible = start !== null && view?.available === true;
    if (!start || !view) return;
    const axis = apply([0, 0, 0], ICRF_TO_ECLIPTIC, [0, 0, 1]);
    const angle = turnsIn(simulation.snapshot.tdb - story.born) * TAU;
    turns.show(view.local, start, axis, angle);
    const flat = addScaled([0, 0, 0], start, axis, -dot(start, axis));
    scale(flat, flat, bodyById('earth')!.radius.equatorial / length(flat));
    equator.show(view.local, flat, axis, angle);
    if (Math.abs(birth.city?.lat ?? 0) <= 20) equator.visible = false;
  }

  private showBars(look: WayLook | null): void {
    const { bars } = this;
    bars.begin();
    if (look && look.ruler > 0) {
      const layout = barLayout(this.simulation, look);
      for (const { top, bottom } of layout.ticks) {
        bars.draw(top, bottom, scale([0, 0, 0], [0.2, 0.25, 0.36], look.ruler), HALF_WIDTH / 4);
      }
      layout.bars.forEach(({ from, to, color, shown }) => {
        if (shown > 0)
          bars.draw(from, to, scale([0, 0, 0], color, Math.min(1, shown * 2)), HALF_WIDTH);
      });
    }
    bars.finish();
  }

  private showMark(look: WayLook, known: boolean): void {
    const { simulation, mark } = this;
    const { rig } = simulation;
    let at: Vec3 | null = null;
    if (rig.focusId === 'earth') at = cityInView(simulation, 1.02);
    else if (rig.focusId === 'birthday-path' && known && look.runner !== null) {
      at = wayOf(simulation, look)(look.runner);
    }
    mark.visible = at !== null;
    if (at) mark.position.set(...at);
  }

  private showOutline(shown: boolean): void {
    const { simulation, outline } = this;
    const moon = simulation.views.get('moon');
    const lit = shown ? (birthSky(simulation)?.moon.lit ?? 1) : 1;
    outline.visible = lit < DARK && moon?.available === true;
    if (!outline.visible || !moon) return;
    const { up, backward } = simulation.rig;
    const right = cross([0, 0, 0], up, backward);
    const { position } = outline.geometry.attributes;
    for (let i = 0; i < OUTLINE_POINTS; i++) {
      const angle = (i / OUTLINE_POINTS) * TAU;
      const at = addScaled([0, 0, 0], moon.local, up, Math.cos(angle) * moon.drawRadius * 1.02);
      position.setXYZ(i, ...addScaled(at, at, right, Math.sin(angle) * moon.drawRadius * 1.02));
    }
    outline.geometry.send(OUTLINE_POINTS);
  }

  private showSights(shown: boolean): void {
    this.sights.visible = shown;
    if (!shown) return;
    const { geometry } = this.sights;
    const lines = sightLines(this.simulation);
    // They end in the middle of the Earth, where they would be in the way.
    const away = this.simulation.views.get('earth')?.cameraDistance ?? 0;
    this.sights.material.set({ uStrength: ramp(Math.log10(away), 5, 6) });
    lines.flat().forEach((end, i) => geometry.attributes.position.setXYZ(i, ...end));
    geometry.send(lines.length * 2);
  }
}
