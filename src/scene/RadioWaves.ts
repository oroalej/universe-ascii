import {
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  LinearFilter,
  LineSegments,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
} from 'three';
import { ramp } from '@/app/winds.ts';
import { identity } from '@/core/math/mat3.ts';
import { lerp, scale, type Vec3 } from '@/core/math/vec3.ts';
import { messages } from '@/core/reach/messages.ts';
import { FIRST_RADIO, soundOf } from '@/core/reach/radio.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { beamFragment, beamVertex, wavesFragment, wavesVertex } from '@/render/shaders/reach.ts';
import { GlowingPoints } from '@/scene/GlowingPoints.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { beamsIn } from '@/scene/reachMarks.ts';
import { loadReachStars, type ReachStars } from '@/scene/reachStars.ts';

const AXES = identity();
const YEARS = { from: 1895, to: 2075, steps: 720 };

/** What most of the waves of a time were: long waves, television, radar and spaceflight, then digital. */
const ERAS: readonly (readonly [year: number, color: Vec3])[] = [
  [1900, [0.75, 0.2, 0.1]],
  [1930, [0.8, 0.34, 0.12]],
  [1940, [0.25, 0.75, 0.5]],
  [1955, [0.25, 0.85, 0.75]],
  [1970, [0.95, 0.7, 0.25]],
  [1990, [0.95, 0.6, 0.35]],
  [2005, [0.5, 0.55, 1.1]],
  [2075, [0.5, 0.55, 1.1]],
];
function colorOf(year: number): Vec3 {
  const next = ERAS.findIndex(([from]) => from > year);
  if (next <= 0) return [...ERAS[next === 0 ? 0 : ERAS.length - 1][1]];
  const [[from, before], [to, after]] = [ERAS[next - 1], ERAS[next]];
  return lerp([0, 0, 0], before, after, (year - from) / (to - from));
}

function createYears(): DataTexture {
  const { from, to, steps } = YEARS;
  const data = new Float32Array(steps * 4);
  for (let i = 0; i < steps; i++) {
    const year = from + ((i + 0.5) / steps) * (to - from);
    data.set([...colorOf(year), soundOf(year)], i * 4);
  }
  const texture = new DataTexture(data, steps, 1, RGBAFormat, FloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const createWaves = () =>
  new Mesh(
    new PlaneGeometry(2, 2),
    new OverlayMaterial({
      vertexShader: wavesVertex,
      fragmentShader: wavesFragment,
      side: DoubleSide,
      uniforms: {
        uYears: createYears(),
        uSpan: [YEARS.from, YEARS.to],
        uYear: 0,
        uReach: 1,
        uStrength: 1,
      },
    }),
  );

/** Light-years behind the front of a message over which its spark fades. */
const TAIL = 5;
/** For each message a line to its star, and the spark on it. */
const LINES = 2;
const BEAM: Readonly<Vec3> = [1.1, 0.95, 0.45];

class Beams extends LineSegments<
  LiveGeometry<'position' | 'aLight'>,
  OverlayMaterial<{ uStrength: number }>
> {
  constructor() {
    super(
      LiveGeometry.ofSize(messages.length * LINES * 2, { position: 3, aLight: 4 }),
      new OverlayMaterial({
        vertexShader: beamVertex,
        fragmentShader: beamFragment,
        uniforms: { uStrength: 1 },
      }),
    );
    handPlaced(this, 22);
  }

  /** @param reach light-years that fit into the picture, so that sparks stay long enough to see */
  follow(beams: ReturnType<typeof beamsIn>, reach: number): void {
    const { position, aLight } = this.geometry.attributes;
    let count = 0;
    const point = (towards: Vec3, away: number, light: number) => {
      position.setXYZ(count, ...scale([0, 0, 0], towards, away));
      aLight.setXYZW(count++, ...BEAM, light);
    };
    for (const { towards, reached, distance, years } of beams) {
      if (years < 0) continue;
      const over = Math.max(0, 1 - (years - distance) / 12);
      const fades = years < distance ? 1 : over;
      point(towards, 0, 0.02 * fades);
      point(towards, Math.min(distance, 3 * reach), 0.12 * fades);
      point(towards, Math.max(0, reached - Math.max(TAIL, 0.05 * reach)), 0);
      point(towards, reached, 1.1 * fades);
    }
    this.geometry.send(count);
  }
}

/** Heads of the messages on their way. */
const createHeads = () =>
  handPlaced(
    new GlowingPoints(
      {
        positions: new Float32Array(messages.length * 3),
        colors: new Float32Array(messages.flatMap(() => [1.3, 1.15, 0.7])),
        sizes: new Float32Array(messages.map(() => 5)),
      },
      24,
    ),
    24,
  );

/** Light-years of the camera from the Earth between which the stars of the neighbourhood are drawn. */
const STARS = { appear: [1, 6], vanish: [2500, 12_000] };

/** Our radio waves between the stars, and the stars that light up as light or radio gets to them. */
export class RadioWaves extends SceneLayer {
  private readonly waves = handPlaced(createWaves(), 16);
  private readonly beams = new Beams();
  private readonly heads = createHeads();
  private stars: ReachStars | null = null;
  private loading = false;
  readonly object = new Group().add(this.waves, this.beams, this.heads);

  update(): void {
    const { simulation, object, waves, beams, heads } = this;
    const view = simulation.reachView;
    object.visible = view !== null;
    if (!view) return;
    const { id, km, center, unit, plane } = view;
    const at = scale([0, 0, 0], center, 1 / unit);
    const lightYear = LIGHT_YEAR_KM / unit;
    this.showStars(id === 'radio' ? view.escaped : km, unit, at);

    const radio = id === 'radio';
    for (const part of [waves, beams, heads]) part.visible = radio && km > 0;
    if (!radio || km <= 0) return;
    const { value: year } = simulation.reach;
    const reach = year - FIRST_RADIO;
    place(waves, plane, km / unit, at);
    waves.material.set({ uYear: year, uReach: reach, uStrength: 0.8 });

    const list = beamsIn(simulation);
    beams.follow(list, 1 / lightYear);
    const places = heads.geometry.getAttribute('position');
    const flying = list.filter(({ years, distance }) => years > 0 && years < distance);
    flying.forEach(({ towards, reached }, i) => {
      places.setXYZ(i, ...scale([0, 0, 0], towards, reached));
    });
    places.needsUpdate = true;
    heads.geometry.setDrawRange(0, flying.length);
    for (const part of [beams, heads]) place(part, AXES, lightYear, at);
  }

  private showStars(km: number, unit: number, at: Vec3): void {
    const zoom = unit / LIGHT_YEAR_KM;
    const strength = ramp(zoom, STARS.appear) * (1 - ramp(zoom, STARS.vanish));
    if (!this.loading) {
      this.loading = true;
      loadReachStars()
        .then((stars) => {
          this.stars = handPlaced(stars, 21);
          this.object.add(stars);
        })
        .catch((error: unknown) => console.warn('Could not load the stars', error));
    }
    const { stars } = this;
    if (!stars) return;
    stars.visible = strength > 0;
    if (!stars.visible) return;
    place(stars, AXES, LIGHT_YEAR_KM / unit, at);
    stars.material.set({ uReach: km / LIGHT_YEAR_KM, uStrength: strength });
  }
}
