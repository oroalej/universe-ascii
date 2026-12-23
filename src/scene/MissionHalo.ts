import { Mesh } from 'three';
import { haloFragment } from '@/render/shaders/halo.ts';
import { coronaVertex } from '@/render/shaders/sun.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { coronaQuad } from '@/scene/starMaterials.ts';

/** How far from the Sun it is drawn, as the sine of the angle. */
const REACH = 0.42;
const STRENGTH = 2.6;
/** It comes and goes at this pace, per second. */
const PACE = 1.6;

/**
 * The corona of the Sun and the dust around it, which show as a halo when the Moon hides the Sun: the crews of Apollo 11
 * and Artemis II both saw that.
 */
export class MissionHalo extends SceneLayer {
  readonly object = alwaysDrawn(
    new Mesh(
      coronaQuad,
      new GlowMaterial({
        vertexShader: coronaVertex,
        fragmentShader: haloFragment,
        uniforms: { uSize: 1, uDisc: 0.01, uStrength: 0 },
      }),
    ),
    -4,
  );
  private strength = 0;

  update({ delta }: FrameState): void {
    const { object, simulation } = this;
    const { mission, flight, views } = simulation;
    const sun = views.get('sun');
    const near = mission.active && mission.stage.center === 'moon' && sun?.available;
    const wanted = near ? 1 - flight.sunSeen : 0;
    this.strength = near
      ? this.strength + (wanted - this.strength) * (1 - Math.exp(-PACE * delta))
      : 0;
    object.visible = this.strength > 0.01;
    if (!object.visible || !sun) return;
    const away = Math.hypot(...sun.local);
    object.position.set(...sun.local);
    object.material.set({
      ...{ uSize: REACH * away, uStrength: STRENGTH * this.strength },
      uDisc: sun.body.radius.mean / (REACH * away),
    });
  }
}
