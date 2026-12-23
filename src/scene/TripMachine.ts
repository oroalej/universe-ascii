import { DoubleSide, Group, Mesh } from 'three';
import { lightOn, type MachineSight } from '@/app/tripView.ts';
import { length, scale } from '@/core/math/vec3.ts';
import type { MachineId } from '@/core/trip/machines.ts';
import { type Film, GO } from '@/core/trip/story.ts';
import { ramp } from '@/core/stories/stages.ts';
import { flameFragment, flameVertex } from '@/render/shaders/trip.ts';
import { CraftModel } from '@/scene/CraftModel.ts';
import { drawTrip, unitFor } from '@/scene/tripMarks.ts';
import { MACHINE_COLORS } from '@/scene/machines/colors.ts';
import type { MachineGeometry } from '@/scene/machines/shapes.ts';
import { MachineYard } from '@/scene/machines/yard.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

/** Light on the side away from the Sun, 0 to 1. Real pictures would show next to nothing there. */
const FILL = 0.24;
/** Smallest radius on the screen, in marks: the one that the camera is with, and one that it leaves. */
const SMALLEST = { chosen: 1.7, left: 1.3 };
const METRE = 1e-3;

const createFlame = (waves: number) =>
  new GlowMaterial({
    vertexShader: flameVertex,
    fragmentShader: flameFragment,
    vertexColors: true,
    side: DoubleSide,
    uniforms: { uStrength: 1, uTime: 0, uWaves: waves },
  });

/** A spacecraft that coasts burns its engines this long, as it leaves, seconds of the film. */
const PUSH = 2.6;
/** How strongly the engines burn: for the push at the start, or all the way at top speed. */
function fireAt({ way }: Film, seconds: number): number {
  const on = ramp(seconds, GO - 1.2, GO - 0.2);
  return way.coast ? on * (1 - ramp(seconds, GO + PUSH, GO + PUSH + 0.8)) : on;
}

/** One machine on the screen, with the fire that comes out of it. */
class MachineModel {
  readonly craft: CraftModel;
  private readonly flame: ReturnType<typeof createFlame> | null = null;
  private readonly fire: Mesh | null = null;

  constructor(id: MachineId, shape: MachineGeometry) {
    this.craft = new CraftModel(shape, MACHINE_COLORS[id], FILL);
    if (!shape.glow) return;
    this.flame = createFlame(2.6);
    this.fire = alwaysDrawn(new Mesh(shape.glow, this.flame), 2);
    this.craft.model.add(this.fire);
  }

  show(sight: MachineSight | null, layer: { elapsed: number; light: Light; unit: number }): void {
    const { craft, fire, flame } = this;
    if (!sight) return craft.show(null);
    const { markAngle, lit } = layer.light;
    const { axes, up, machine, chosen } = sight;
    const local = scale([0, 0, 0], sight.local, 1 / layer.unit);
    const away = length(local);
    const radius = (machine.size / 2) * METRE;
    const smallest = (chosen ? SMALLEST.chosen : SMALLEST.left) * markAngle * away;
    const drawRadius = Math.max(radius, smallest);
    craft.show({
      ...{ local, axes, up, drawRadius, strength: 1 },
      ...{ enlargement: drawRadius / radius, pixels: drawRadius / (away * markAngle) },
      ...lit(sight),
    });
    if (!fire || !flame) return;
    const hot = fireAt(sight.film, sight.at);
    fire.visible = hot > 0;
    flame.set({ uStrength: hot, uTime: layer.elapsed });
  }
}
interface Light {
  /** Angle of one mark in the middle of the picture, radians. */
  markAngle: number;
  lit: (sight: MachineSight) => ReturnType<typeof lightOn>;
}

/** The machine of the trip, as large as it is. From afar it is a dot. */
export class TripMachine extends SceneLayer {
  readonly object = new Group();
  private readonly shown = new Map<string, MachineModel>();

  private readonly yard = new MachineYard();

  /** Null while it is being built. */
  private machine(key: string, id: MachineId): MachineModel | null {
    const known = this.shown.get(key);
    const shape = known ? null : this.yard.get(id);
    if (!shape) return known ?? null;
    const made = new MachineModel(id, shape);
    this.shown.set(key, made);
    this.object.add(made.craft.object);
    return made;
  }

  update({ elapsed }: FrameState): void {
    const { simulation, object } = this;
    const { trip } = simulation;
    if (trip.active) this.yard.open(trip.machine.id);
    else this.yard.close();
    trip.waits = !this.yard.failed && this.yard.get(trip.machine.id) === null;
    object.visible = trip.active;
    if (!trip.active) return;
    const { sights } = drawTrip(simulation);
    const light: Light = {
      markAngle: simulation.markAngle,
      lit: (sight) => lightOn(sight, simulation),
    };
    const unit = unitFor(simulation);
    const drawn = new Set<string>();
    for (const sight of sights) {
      // While the camera leaves a machine, it may be in two places.
      const key = drawn.has(sight.machine.id) ? `${sight.machine.id}-again` : sight.machine.id;
      const machine = this.machine(key, sight.machine.id);
      if (!machine) continue;
      drawn.add(key);
      machine.show(sight, { elapsed, light, unit });
    }
    for (const [key, machine] of this.shown) {
      if (!drawn.has(key)) machine.craft.show(null);
    }
  }
}
