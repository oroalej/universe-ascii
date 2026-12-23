import { Group } from 'three';
import { MissionTrack } from '@/app/missionPath.ts';
import type { MissionId } from '@/core/missions/index.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { missionPathFragment } from '@/render/shaders/lines.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { TrailLine } from '@/scene/TrailLine.ts';

const COLORS: Readonly<Record<MissionId, Readonly<Vec3>>> = {
  'apollo-11': [0.55, 0.85, 1],
  cassini: [1, 0.8, 0.42],
  rosetta: [0.5, 0.86, 1],
  'artemis-2': [0.55, 0.85, 1],
  'starship-moon': [0.55, 0.85, 1],
  'starship-mars': [1, 0.66, 0.4],
};
/** For the landers, so that two paths next to each other can be told apart. */
const LANDER: Readonly<Vec3> = [1, 0.6, 0.35];
/** How bright the path stays long after the craft was there. Many loops around a planet add up. */
const LASTING = { usual: 0.38, many: 0.13 };
/** A stage with more points than this shows many loops. */
const MANY_POINTS = 2500;

/** The ways of the craft in the replay of a mission. */
export class MissionPath extends SceneLayer {
  readonly object = new Group();
  private story: MissionId | null = null;
  private ways: { track: MissionTrack; color: Readonly<Vec3>; line: TrailLine | null }[] = [];

  update(): void {
    const { simulation, object } = this;
    const { mission } = simulation;
    object.visible = mission.active && this.settings.toggles.orbits;
    if (!mission.active) {
      simulation.missionMarks = null;
      return;
    }
    const { story } = mission;
    if (this.story !== story.id) {
      this.story = story.id;
      object.clear();
      this.ways = story.craft.map((craft, i) => ({
        track: new MissionTrack(simulation, craft),
        color: i === 0 ? COLORS[story.id] : LANDER,
        line: null,
      }));
    }
    for (const way of this.ways) this.draw(way);
    simulation.missionMarks = this.ways[0].track.marks;
  }

  private draw(way: (typeof this.ways)[number]): void {
    const { track, color } = way;
    const there = track.update();
    const { points } = track;
    if (way.line && way.line.geometry.attributes.position.array !== points.positions) {
      way.line.geometry.dispose();
      this.object.remove(way.line);
      way.line = null;
    }
    if (!there) {
      if (way.line) way.line.visible = false;
      return;
    }
    if (!way.line) {
      way.line = new TrailLine(points, color, missionPathFragment, 1);
      this.object.add(way.line);
    }
    way.line.visible = track.left > 0;
    way.line.geometry.send(points.count);
    way.line.material.set({
      uSpan: track.fresh,
      uStrength: track.left,
      uLasting: points.count > MANY_POINTS ? LASTING.many : LASTING.usual,
    });
  }
}
