import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  LineSegments,
  ShaderMaterial,
  Vector3,
} from 'three';
import { type FieldSource, fieldSources, fieldStrength } from '@/app/magnetism.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { identity, multiply } from '@/core/math/mat3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import type { FieldLine } from '@/core/physics/magneticField.ts';
import { fieldFragment, fieldVertex } from '@/render/shaders/magnetism.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { useSettings } from '@/state/settings.ts';

/** Time for working out lines in one frame: milliseconds, or a share of what a slow frame takes. */
const BUDGET = 4;
const SLOW_SHARE = 0.25;
/** Beads per second that pass a place on a line, whatever the clock does. */
const BEADS = 0.35;

interface Shown {
  source: FieldSource;
  object: LineSegments<BufferGeometry, ShaderMaterial>;
  /** The era that is on the screen, and the one that is being worked out. */
  era: number;
  making: { era: number; lines: Generator<FieldLine, void, void>; done: FieldLine[] } | null;
}

function createObject({ id, reach }: FieldSource): Shown['object'] {
  const material = new ShaderMaterial({
    vertexShader: fieldVertex,
    fragmentShader: fieldFragment,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uStrength: { value: 0 },
      uReach: { value: reach },
      uTime: { value: 0 },
      uInward: { value: new Vector3(...(id === 'sun' ? [0.45, 0.75, 1.3] : [0.25, 0.5, 1])) },
      // The Sun's own glow is orange already.
      uOutward: { value: new Vector3(...(id === 'sun' ? [1.5, 1.2, 0.8] : [1, 0.45, 0.2])) },
      uSpacing: { value: Math.max(0.5, reach / 4) },
    },
  });
  const object = new LineSegments(new BufferGeometry(), material);
  object.matrixAutoUpdate = false;
  object.frustumCulled = false;
  object.visible = false;
  object.renderOrder = 1;
  return object;
}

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
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('aOutward', new Float32BufferAttribute(outward, 1));
  geometry.setAttribute('aAlong', new Float32BufferAttribute(along, 1));
  geometry.setIndex(pairs);
  return geometry;
}

/** Works on the lines for a date for a few milliseconds, and shows them once they are complete. */
function prepare(shown: Shown, tdb: number, budget: number): void {
  const era = shown.source.era(tdb);
  if (era !== shown.era && !shown.making) {
    shown.making = { era, lines: shown.source.lines(tdb), done: [] };
  }
  const { making } = shown;
  if (!making) return;
  const end = performance.now() + budget;
  while (performance.now() < end) {
    const { value } = making.lines.next();
    if (value) {
      making.done.push(value);
      continue;
    }
    shown.object.geometry.dispose();
    shown.object.geometry = join(making.done);
    shown.era = making.era;
    shown.making = null;
    return;
  }
}

/** The magnetic fields of the Sun and the planets. */
export function FieldLines() {
  const simulation = useSimulation();
  const all = useMemo<Shown[]>(
    () =>
      fieldSources.map((source) => ({
        ...{ source, object: createObject(source), era: Number.NaN, making: null },
      })),
    [],
  );
  const time = useMemo(() => ({ beads: 0 }), []);

  useFrame((_, delta) => {
    const { toggles, motion, eruptions, focusId, weatherId } = useSettings.getState();
    const origin = bodyById(focusId)?.kind === 'moon' ? bodyById(focusId)?.parent : focusId;
    const { snapshot, clock } = simulation;
    if (clock.playing) time.beads += Math.min(delta, 0.1) * BEADS;
    const budget = Math.max(BUDGET, Math.min(100, SLOW_SHARE * delta * 1000));
    for (const shown of all) {
      const { source, object } = shown;
      const view = simulation.views.get(source.id);
      const hidden =
        !toggles.magnetism ||
        motion !== null ||
        (eruptions && source.id === origin) ||
        weatherId !== null;
      const strength = hidden ? 0 : fieldStrength(simulation, source);
      object.visible = false;
      if (strength === 0 || !view?.body.rotation) continue;
      prepare(shown, snapshot.tdb, budget);
      if (Number.isNaN(shown.era)) continue;
      object.visible = true;
      const { uniforms } = object.material;
      uniforms.uStrength.value = strength;
      uniforms.uTime.value = time.beads;
      const axes = bodyToIcrf(view.body.rotation, snapshot.tdb, identity());
      const m = multiply(ICRF_TO_ECLIPTIC, axes);
      const k = source.radius * view.enlargement;
      const other = source.flipped ? -k : k;
      const [x, y, z] = view.local;
      object.matrix.set(
        ...[m[0] * k, m[1] * other, m[2] * other, x],
        ...[m[3] * k, m[4] * other, m[5] * other, y],
        ...[m[6] * k, m[7] * other, m[8] * other, z],
        ...[0, 0, 0, 1],
      );
      object.matrixWorldNeedsUpdate = true;
    }
  });

  return (
    <>
      {all.map(({ source, object }) => (
        <primitive key={source.id} object={object} />
      ))}
    </>
  );
}
