import type { Simulation } from '@/app/Simulation.ts';
import { locateWeather } from '@/app/weather.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { locateEclipse } from '@/scene/eclipseMark.ts';
import { locateFlare } from '@/scene/flareMark.ts';
import { NameGroup, type View } from '@/scene/labels/NameGroup.ts';

export const ECLIPSE_LABEL = 'eclipse';
export const FLARE_LABEL = 'flare';
export const WEATHER_LABEL = 'weather';
/** About half the width of the Moon's full shadow, which its name has to clear. */
const HALF_WIDTH_KM = 130;

interface Event {
  /** Relative to the camera, km. */
  at: Vec3;
  /** Left out where the name is always the same. */
  name?: string;
  /** Of what the name has to clear, km. */
  radius?: number;
}

/** The name of something that happens at one place at a time. */
abstract class EventName extends NameGroup {
  protected abstract readonly id: string;
  /** From the outline of the event to its name, CSS pixels. */
  protected readonly gap: number = 10;

  protected abstract locate(simulation: Simulation, view: View): Event | null;

  place(view: View): void {
    const event = this.locate(this.simulation, view);
    const screen = event && this.board.project(...event.at);
    if (!screen) return;
    const { at, name, radius = 0 } = event;
    if (name) this.board.write(this.id, name);
    const outline = this.board.outlineOf(radius, at);
    this.board.place(this.id, screen.x + outline + this.gap, screen.y, true);
  }
}

export class EclipseName extends EventName {
  protected readonly id = ECLIPSE_LABEL;

  protected locate(simulation: Simulation, { atRest }: View): Event | null {
    const eclipse = atRest ? locateEclipse(simulation) : null;
    return eclipse && { ...eclipse, radius: HALF_WIDTH_KM };
  }
}

export class FlareName extends EventName {
  protected readonly id = FLARE_LABEL;
  protected override readonly gap = 14;

  protected locate(simulation: Simulation, { settings }: View): Event | null {
    const { eruptions, toggles } = settings;
    return eruptions && toggles.labels && toggles.solarWind ? locateFlare(simulation) : null;
  }
}

export class WeatherName extends EventName {
  protected readonly id = WEATHER_LABEL;

  protected locate(simulation: Simulation, { atRest }: View): Event | null {
    return atRest ? locateWeather(simulation) : null;
  }
}
