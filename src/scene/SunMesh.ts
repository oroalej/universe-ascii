import { bodyAxes } from '@/core/orientation/index.ts';
import { turnTo } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { Star } from '@/scene/Star.ts';
import { SUN_COLORS } from '@/scene/starMaterials.ts';
import { levelOf, surfaceMap } from '@/scene/textures.ts';

/** Glow of the corona while eruptions are watched. */
const DIMMED = 0.3;

/** The Sun as it is today. */
export class SunMesh extends SceneLayer {
  readonly object = new Star(SUN_COLORS);
  private light = 1;

  update({ delta, elapsed }: FrameState): void {
    const { simulation, object: star } = this;
    const view = simulation.views.get('sun');
    if (!view) return;
    // Drawn larger than it is, it would look out from behind the Moon when that hides it.
    const seen = simulation.mission.active ? simulation.flight.sunSeen : 1;
    star.visible = view.available && view.presence > 0.5 && seen > 0;
    star.show(view.local, view.drawRadius, elapsed);
    const { tdb } = simulation.snapshot;
    if (!Number.isNaN(tdb)) turnTo(star.disc, bodyAxes(view.body, tdb));
    const { texture } = view.body.appearance;
    const map = texture ? surfaceMap(texture) : null;
    if (map) {
      const uMapLod = levelOf(map, view.pixels * simulation.views.samplesPerMark);
      star.disc.material.set({ uMap: map.texture, uHasMap: true, uMapLod });
    }
    // In front of its full glow, what the Sun throws out could hardly be seen.
    const { uStrength } = star.corona.material.uniforms;
    const wanted = this.settings.eruptions ? DIMMED : 1;
    this.light += (wanted - this.light) * Math.min(1, 2 * delta);
    uStrength.value = this.light * Math.max(0, 2 * view.presence - 1);
  }
}
