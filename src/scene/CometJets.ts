import {
  type BufferGeometry,
  Group,
  type IUniform,
  Points,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { cometNow } from '@/app/comets.ts';
import { ramp } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { createRandom } from '@/core/math/noise.ts';
import { cross, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { jetVertex } from '@/render/shaders/jets.ts';
import { puffFragment } from '@/render/shaders/plumes.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { shapeGeometry } from '@/scene/shapes.ts';

const COMET = 'churyumov-gerasimenko';
const JETS = 74;
const GRAINS = 260;
/** Grains between the jets, everywhere on the day side. */
const LOOSE = 3200;
/** Speed of the dust, km/s: one jet had at least 8 m/s (Max Planck Institute for Solar System Research, 2015). */
const SPEED = 0.008;
/** How far out it is drawn, km, and seconds for that on the screen. */
const REACH = 26;
const FLIGHT = 16;
/** Water at which the jets are at their brightest, kg/s. */
const STRONGEST = 300;
/** Distances of the camera at which they fade, km. */
const FADES = [300, 1200] as const;

const createMaterial = () =>
  new GlowMaterial({
    vertexShader: jetVertex,
    fragmentShader: puffFragment,
    uniforms: {
      uSun: new Vector3(1, 0, 0),
      ...{ uHalfHeight: 1, uReach: REACH, uTurn: 0, uFlown: 0, uLight: 0 },
    },
  });

class Jets extends Points<BufferGeometry, ReturnType<typeof createMaterial>> {
  constructor(shape: BufferGeometry) {
    super(jetsFrom(shape), createMaterial());
    handPlaced(this, 2);
  }

  override onBeforeRender(renderer: WebGLRenderer): void {
    const { height } = renderer.getRenderTarget() ?? renderer.domElement;
    (this.material.uniforms.uHalfHeight as IUniform<number>).value = height / 2;
  }
}

/** Jets from places that are picked by chance, and always the same. */
function jetsFrom(shape: BufferGeometry): BufferGeometry {
  const random = createRandom(67);
  const bell = () => random() + random() + random() - 1.5;
  const { position, normal } = shape.attributes;
  const [grounds, ups, ways, seeds]: number[][] = [[], [], [], []];
  const add = (from: number, spread: number, light: number, stream: number) => {
    const up: Vec3 = [normal.getX(from), normal.getY(from), normal.getZ(from)];
    const east = normalize([0, 0, 0], cross([0, 0, 0], [0.1, 0.2, 1], up));
    const north = cross([0, 0, 0], up, east);
    const [lean, turn] = [spread * bell(), random() * TAU];
    const [a, b] = [lean * Math.cos(turn), lean * Math.sin(turn)];
    const way = up.map((value, k) => value + a * east[k] + b * north[k]) as Vec3;
    grounds.push(position.getX(from), position.getY(from), position.getZ(from));
    ups.push(...up);
    ways.push(...normalize([0, 0, 0], way));
    seeds.push(random(), spread, light, stream);
  };
  const anywhere = () => Math.floor(random() * position.count);
  for (let jet = 0; jet < JETS; jet++) {
    const from = anywhere();
    const [spread, light] = [0.022 + 0.04 * random(), 0.25 + 0.75 * random() ** 3];
    for (let i = 0; i < GRAINS; i++) add(from, spread, light, jet);
  }
  for (let i = 0; i < LOOSE; i++) add(anywhere(), 0.4, 0.05, i);
  return geometryOf({
    position: [grounds, 3],
    aUp: [ups, 3],
    aWay: [ways, 3],
    aSeed: [seeds, 4],
  });
}

/** Dust that streams out of the day side of comet 67P while the Sun warms it, for a camera next to it. */
export class CometJets extends SceneLayer {
  readonly object = new Group();
  private readonly body = bodyById(COMET)!;
  private jets: Jets | null = null;
  private flown = 0;

  update({ delta }: FrameState): void {
    const { simulation, body } = this;
    const { snapshot, clock } = simulation;
    this.object.visible = false;
    const view = simulation.views.get(COMET);
    const sun = simulation.views.get('sun');
    if (!view?.available || !sun?.available || view.cameraDistance > FADES[1]) return;
    const water = cometNow(simulation, COMET)?.now.water ?? 0;
    const shape = shapeGeometry(body.appearance.shape!);
    const { rotation } = body;
    if (water === 0 || !shape || rotation?.model !== 'iau') return;
    if (!this.jets) this.object.add((this.jets = new Jets(shape)));
    this.object.visible = true;
    // The speed on the screen is made up, because the true one would be a blur or stand still.
    if (clock.playing) this.flown = (this.flown + (Math.sign(clock.rate) * delta) / FLIGHT) % 1;
    const axes = bodyAxes(body, snapshot.tdb);
    const toSun = sub([0, 0, 0], sun.position, view.position);
    const near = 1 - ramp(view.cameraDistance, FADES);
    this.jets.material.set({
      uSun: applyTranspose([0, 0, 0], axes, scale(toSun, toSun, 1 / Math.hypot(...toSun))),
      uTurn: (rotation.w[1] * DEG) / SECONDS_PER_DAY / SPEED,
      uFlown: this.flown,
      uLight: 0.22 * near * Math.sqrt(Math.min(1, water / STRONGEST)),
    });
    place(this.jets, axes, [1, 1, 1], view.local);
  }
}
