# How the code fits together

Things with a state of their own that change in every frame are classes. Sums are functions, and so are the
React components of the menus. What several places need is in one of the parts below, so look there first.

## Something new in the scene

Everything that is drawn extends `SceneLayer` (`src/scene/parts/SceneLayer.ts`). It builds its three.js objects once, in
`object`, and follows the simulation in `update`, which runs in every frame:

```ts
export class Ring extends SceneLayer {
  private readonly material = new GlowMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uStrength: 0 },
  });
  readonly object = alwaysDrawn(
    new Points(geometryOf({ position: [points, 3] }), this.material),
    1,
  );

  update(): void {
    const view = this.simulation.views.get('saturn');
    this.object.visible = view !== undefined && view.available;
    if (!view || !this.object.visible) return;
    this.object.position.set(...view.local);
    this.material.set({ uStrength: view.presence });
  }
}
```

`<Layer of={Ring} />` in `src/scene/Universe.tsx` puts it on the screen. A layer that exists once per body takes an `id`.

The shared parts in `src/scene/parts`:

- `materials.ts`: `SceneMaterial`, `GlowMaterial` for light that adds up, `OverlayMaterial` for marks on top of everything.
  `set` changes uniforms by name, with plain numbers and lists.
- `geometry.ts`: `geometryOf` for shapes that stay, `LiveGeometry` for those that are rewritten while they are shown.
- `placement.ts`: where an object is, how it is turned and when it is drawn.

Next to them in `src/scene` are whole objects to reuse: `Star`, `StarPlasma`, `PlanetRings`, `BodyMaterial`, `Grains`,
`Threads`, `EllipseLine`, `TrailLine`, `GlowingPoints`, `PlaceMark` and `MapLines`. `MeltStream` draws grains of melt as one flowing surface.

## A new kind of name

Extend `NameGroup` (`src/scene/labels`) and place each name on the `LabelBoard`. The board keeps names on the character
grid, stops them from covering each other, and hides those that nobody placed. The order of the list in `Names.ts` says who
gets the room first. The HTML element for a name is in `src/ui/Labels.tsx`.

## A new view

Every view is a function in `src/app/visits` that calls `visit` with the changes on the clock, the place, and the flight:

```ts
export function visitSpiral(simulation: Simulation): void {
  visit(simulation, {
    clock: { rate: SOLAR_FIELD_RATE, playing: true },
    place: { spiral: true, look: 'spiral' },
    fly: (navigator) => navigator.flyTo('sun', SPIRAL_VIEW),
  });
}
```

Whatever `place` leaves out goes back to the start, so no view can leave something of itself behind. A new way to look at a
place is one more field of `Place` in `src/state/settings.ts`. Menus import views from `src/app/actions.ts`.

`Navigator` (`src/app/Navigator.ts`) takes the camera from place to place, and `src/app/poses.ts` says where it stands by
default. `CameraRig` does the moving.

## A new clock

Extend `StoryTime` (`src/app/TimeControl.ts`) and return it from `time` in `src/app/Simulation.ts`. The time bar then
controls it.

A story with named parts extends `StagedTime` instead, such as `LifeTime` or `MissionTime`, and gets a slider with those parts. `tellStages` tells one stage after
the other, `tellCourse` lets one number, such as a year or a distance, move smoothly through all of them (both in
`src/core/stories`). Take camera distances from `smoothWay` or `wayThrough`, so that the camera does not stop at every point.
A story may leave out layers that hide what it is about: see `src/app/sceneSettings.ts`.
In `src/app/trip.ts` the whole picture follows from the choice and the second of the film. If the user picks something else,
the camera flies from the old picture to the new one.

A story that takes place in the solar system on other dates extends `ClockStory` (`src/app/ClockStory.ts`): it borrows the
clock and gives it back. Add it to `clockStory` in `Simulation.ts`, to `freeClock` and to `visit` (both in `src/app/visits`).
