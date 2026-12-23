import {
  BackSide,
  BoxGeometry,
  CustomBlending,
  Group,
  IcosahedronGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector3,
} from 'three';
import { alongTrack, type CometTracks, groundAxes } from '@/app/collisions/comet.ts';
import { GROUND, type Strike } from '@/app/collisions/cometLook.ts';
import type { CollisionView } from '@/app/collisions/index.ts';
import { detailNow } from '@/app/detail.ts';
import { fragments } from '@/core/collisions/comet.ts';
import { apply, applyTranspose, type Mat3, multiply } from '@/core/math/mat3.ts';
import { createRandom } from '@/core/math/noise.ts';
import { add, addScaled, cross, dot, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { wakeFragment, wakeVertex } from '@/render/shaders/fallingPiece.ts';
import { aroundGrains, createRocks } from '@/scene/collisions/rubble.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import type { FrameState } from '@/scene/parts/SceneLayer.ts';

const STEPS = 56;
/** Rocks of the pile, and smaller ones around each. */
const ROCKS = 150;
const FINER = 5;
/** Half the width of piece G, km: about 0.7 km across, from the heat that it gave off. */
const HALF = 0.36;
/** Seconds before the impact from which on the camera can see single rocks. */
const NEARS = -95;

/** Where rocks lie in the pile, how large they are, and how easily the air strips them off, 0 to 1. */
function pile() {
  const random = createRandom(94);
  const rocks = Array.from({ length: ROCKS }, () => {
    const far = Math.cbrt(random());
    const height = 2 * random() - 1;
    const turn = 2 * Math.PI * random();
    const flat = Math.sqrt(1 - height ** 2);
    const at: Vec3 = [far * flat * Math.cos(turn), far * flat * Math.sin(turn), far * height];
    return { at, radius: 0.035 + 0.12 * random() ** 2.4, loose: 0.35 * random() + 0.65 * far };
  });
  return rocks;
}

const createWake = () =>
  new GlowMaterial({
    vertexShader: wakeVertex,
    fragmentShader: wakeFragment,
    side: BackSide,
    depthTest: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      ...{ uFrom: new Vector3(), uTo: new Vector3(), uEye: new Vector3(), uRandom: randomVolume() },
      ...{ uWide: HALF, uAir: 0, uStreams: 0, uStrength: 0, uSteps: STEPS },
    },
  });

/** A piece of the comet on its last minute: a loose pile of rubble, and then a ball of fire with a wake. */
export class FallingPiece {
  readonly object = new Group();
  private readonly rocks = pile();
  private readonly grains = new Float32Array(4 * ROCKS);
  private readonly stone = createRocks({ TUMBLES: 1 });
  private readonly gravel = createRocks({ TUMBLES: 1, FINE: 1 });
  private readonly pile = new Group();
  private readonly parts;
  private readonly wake = handPlaced(new Mesh(new BoxGeometry(1, 1, 1), createWake()), 7);

  constructor() {
    const radii = Float32Array.from(this.rocks, ({ radius }) => radius);
    this.parts = [
      {
        ...aroundGrains(new IcosahedronGeometry(1, 2), this.grains, radii, 1),
        material: this.stone,
      },
      {
        ...aroundGrains(new IcosahedronGeometry(1, 1), this.grains, radii, FINER),
        material: this.gravel,
      },
    ];
    this.pile.matrixAutoUpdate = false;
    for (const { geometry, material } of this.parts) {
      // After the clouds, which cover everything.
      material.transparent = true;
      this.pile.add(handPlaced(new Mesh(geometry, material), 6));
    }
    this.object.add(this.pile, this.wake);
  }

  show(
    view: CollisionView,
    tracks: CometTracks,
    strike: Strike | null,
    axes: Mat3,
    sunward: Vec3,
    toView: FrameState['camera']['matrixWorldInverse'],
  ): void {
    const { object, pile, wake } = this;
    object.visible =
      strike !== null && !strike.slowed && strike.since > NEARS && strike.since < 0.25;
    if (!strike || !object.visible) return;
    const { piece, since, site } = strike;
    const local = multiply(axes, groundAxes(piece));
    const back = apply([0, 0, 0], local, piece.from);
    const middle = alongTrack(tracks.pieces[fragments.indexOf(piece)], view.moment);
    const high = length(sub([0, 0, 0], middle, apply([0, 0, 0], axes, site)));
    const at = view.seen(add([0, 0, 0], view.body('jupiter'), middle));
    const away = length(at);
    // Its own axes: along the horizon, aside, and back along its way.
    const x = cross([0, 0, 0], [local[2], local[5], local[8]], back);
    const long = length(x);
    scale(x, x, 1 / long);
    const y = cross([0, 0, 0], back, x);
    const own: Mat3 = [x[0], y[0], back[0], x[1], y[1], back[1], x[2], y[2], back[2]];
    const up = high * piece.from[2];

    // The Sun lights it until it falls into the shadow of the planet.
    const along = dot(middle, sunward);
    const over = length(addScaled([0, 0, 0], middle, sunward, -along)) - GROUND;
    const lit = along > 0 ? 1 : ramp(over, 0, 260);
    // Air gets denser by e times every 27 km here, and shines from about 300 km on.
    const air = ramp(up, 330, 70);
    const presses = ramp(up, 190, 15);
    this.grains.fill(0);
    this.rocks.forEach(({ at: [a, b, c], loose }, i) => {
      // The tide has drawn it out along its way. Then the air flattens it, and strips off what lies loose.
      const wide = HALF * (1 + 1.1 * presses);
      const deep = HALF * (2.3 - 1.7 * presses);
      const torn = Math.max(0, presses - 0.75 * (1 - loose)) ** 2 * loose;
      this.grains.set(
        [a * wide * (1 + 2 * torn), b * wide * (1 + 2 * torn), c * deep + 16 * torn, lit],
        4 * i,
      );
    });
    for (const { places } of this.parts) places.needsUpdate = true;
    pile.visible = away < 900;
    place(pile, own, 1, at);
    const inView = (way: Readonly<Vec3>) => new Vector3(...way).transformDirection(toView);
    for (const material of [this.stone, this.gravel]) {
      material.set({
        ...{ uSample: (2 * view.markAngle) / 3, uTurned: since, uLoose: 0.35, uSize: 1.3 },
        ...{ uSunView: inView(sunward), uPlanetView: inView(scale([0, 0, 0], middle, -1)) },
        ...{
          uPlanetshine: 0.05,
          uSky: 0.95,
          uFireView: inView(scale([0, 0, 0], back, -1)),
          uFire: 2.6 * air,
        },
        uStrength: 1,
      });
    }

    wake.visible = air > 0;
    if (!wake.visible) return;
    // Under the clouds it cannot be seen any more.
    const strength = 1 - ramp(since, 0.02, 0.25);
    // From afar it stays at least as large as a mark.
    const width = Math.max(HALF * (1.15 + 0.8 * presses), 0.75 * view.markAngle * away);
    const [from, to]: Vec3[] = [
      [-9.5 * width, -9.5 * width, -2 * width],
      [9.5 * width, 9.5 * width, 28 * width],
    ];
    const size: Vec3 = [19 * width, 19 * width, 30 * width];
    place(wake, own, size, addScaled([0, 0, 0], at, back, 13 * width));
    wake.material.set({
      ...{ uFrom: from, uTo: to, uWide: width, uAir: air, uStrength: strength },
      uEye: applyTranspose([0, 0, 0], own, scale([0, 0, 0], at, -1)),
      // Slower than in reality, or nothing of it could be seen.
      uStreams: 26 * width * since * (since > -3 ? 1 : 0.6),
      uSteps: Math.round(STEPS * detailNow().steps),
    });
  }
}
