import { BufferGeometry, Group, LineSegments, Vector3 } from 'three';
import { type FieldSource, fieldSources, fieldStrength } from '@/app/magnetism.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import type { FieldLine } from '@/core/physics/magneticField.ts';
import { fieldFragment, fieldVertex } from '@/render/shaders/magnetism.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { isUncluttered } from '@/state/settings.ts';

/** Time for working out lines in one frame: milliseconds, or a share of what a slow frame takes. */
const BUDGET = 4;
const SLOW_SHARE = 0.25;
/** Beads per second that pass a place on a line, whatever the clock does. */
const BEADS = 0.35;

const createMaterial = ({ id, reach }: FieldSource) =>
  new GlowMaterial({
    vertexShader: fieldVertex,
    fragmentShader: fieldFragment,
    uniforms: {
      uStrength: 0,
      uReach: reach,
      uTime: 0,
      uInward: new Vector3(...(id === 'sun' ? [0.45, 0.75, 1.3] : [0.25, 0.5, 1])),
      // The Sun's own glow is orange already.
      uOutward: new Vector3(...(id === 'sun' ? [1.5, 1.2, 0.8] : [1, 0.45, 0.2])),
      uSpacing: Math.max(0.5, reach / 4),
    },
  });

/** All lines in one geometry, with the pairs of points that belong together. */
function join(lines: readonly FieldLine[]): BufferGeometry {
  const total = lines.reduce((sum, { length }) => sum + length, 0);
  const position = new Float32Array(total * 3);
  const outward = new Float32Array(total);
  const along = new Float32Array(total);
  const pairs: number[] = [];
  let first = 0;
  for (const { points, length } of lines) {
    position.set(points, first * 3);
    let travelled = 0;
    for (let i = 0; i < length; i++) {
      const [a, b] = [Math.max(0, i - 1) * 3, Math.min(length - 1, i + 1) * 3];
      const step = [0, 1, 2].map((axis) => points[b + axis] - points[a + axis]);
      const here = points.subarray(i * 3, i * 3 + 3);
      const size = Math.hypot(...step) * Math.hypot(...here) || 1;
      outward[first + i] = (step[0] * here[0] + step[1] * here[1] + step[2] * here[2]) / size;
      if (i > 0) {
        travelled += Math.hypot(
          ...[0, 1, 2].map((axis) => points[i * 3 + axis] - points[i * 3 - 3 + axis]),
        );
        pairs.push(first + i - 1, first + i);
      }
      along[first + i] = travelled;
    }
    first += length;
  }
  return geometryOf({ position: [position, 3], aOutward: [outward, 1], aAlong: [along, 1] }, pairs);
}

/** The lines around one body. A field that changes with time gets new ones for every era. */
class BodyField {
  readonly source: FieldSource;
  readonly object: LineSegments<BufferGeometry, ReturnType<typeof createMaterial>>;
  /** The era that is on the screen, and the one that is being worked out. */
  private era = Number.NaN;
  private making: {
    era: number;
    lines: Generator<FieldLine, void, void>;
    done: FieldLine[];
  } | null = null;

  constructor(source: FieldSource) {
    this.source = source;
    this.object = handPlaced(new LineSegments(new BufferGeometry(), createMaterial(source)), 1);
    this.object.visible = false;
  }

  /** Works on the lines for a date for a few milliseconds. Returns whether there are any to show. */
  prepare(tdb: number, budget: number): boolean {
    const { source, object } = this;
    const era = source.era(tdb);
    if (era !== this.era && !this.making) {
      this.making = { era, lines: source.lines(tdb), done: [] };
    }
    if (this.making) {
      const { lines, done } = this.making;
      const end = performance.now() + budget;
      while (this.making && performance.now() < end) {
        const { value } = lines.next();
        if (value) {
          done.push(value);
          continue;
        }
        object.geometry.dispose();
        object.geometry = join(done);
        this.era = this.making.era;
        this.making = null;
      }
    }
    return !Number.isNaN(this.era);
  }
}

/** The magnetic fields of the Sun and the planets. */
export class FieldLines extends SceneLayer {
  private readonly all = fieldSources.map((source) => new BodyField(source));
  readonly object = new Group().add(...this.all.map(({ object }) => object));
  private beads = 0;

  update({ delta }: FrameState): void {
    const { simulation, all } = this;
    const { toggles, motion, eruptions, focusId, weatherId } = this.settings;
    const cleared = eruptions || isUncluttered(this.settings);
    const origin = bodyById(focusId)?.kind === 'moon' ? bodyById(focusId)?.parent : focusId;
    const { snapshot, clock } = simulation;
    if (clock.playing) this.beads += Math.min(delta, 0.1) * BEADS;
    const budget = Math.max(BUDGET, Math.min(100, SLOW_SHARE * delta * 1000));
    for (const field of all) {
      const { source, object } = field;
      const view = simulation.views.get(source.id);
      const hidden =
        !toggles.magnetism ||
        motion !== null ||
        (cleared && source.id === origin) ||
        weatherId !== null;
      const strength = hidden ? 0 : fieldStrength(simulation, source);
      object.visible = false;
      if (strength === 0 || !view?.body.rotation) continue;
      if (!field.prepare(snapshot.tdb, budget)) continue;
      object.visible = true;
      object.material.set({ uStrength: strength, uTime: this.beads });
      const k = source.radius * view.enlargement;
      const other = source.flipped ? -k : k;
      place(object, bodyAxes(view.body, snapshot.tdb), [k, other, other], view.local);
    }
  }
}
