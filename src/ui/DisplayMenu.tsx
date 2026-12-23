import { layersInView } from '@/app/layers.ts';
import { CHARACTER_SIZES, type ToggleId, useSettings } from '@/state/settings.ts';
import { Menu } from '@/ui/Menu.tsx';
import { useLive } from '@/ui/useLive.ts';

const LAYER_NAMES: Record<ToggleId, string> = {
  orbits: 'Orbits',
  labels: 'Names',
  asteroids: 'Asteroids',
  satellites: 'Spacecraft, landing sites',
  solarWind: 'Solar wind, plasma bursts',
  magnetism: 'Magnetic fields',
  skyLights: 'Auroras, meteors, volcanoes',
  clouds: 'Clouds on Earth',
  constellations: 'Constellations',
  strongColors: 'Stronger colours',
};

/** How the scene is drawn. Only the switches that change something in it are there. */
export const DisplayMenu = ({ onHide }: { onHide: () => void }) => (
  <Menu label="Display">
    <Display onHide={onHide} />
  </Menu>
);

function Display({ onHide }: { onHide: () => void }) {
  const simulation = useLive();
  const { toggles, toggle, fontPx, setFontPx, adapts, setAdapts, level } = useSettings();
  return (
    <>
      <fieldset>
        <legend>Shown here</legend>
        {layersInView(simulation).map((id) => (
          <label key={id} className="check">
            <input type="checkbox" checked={toggles[id]} onChange={() => toggle(id)} />
            <span className="mark" aria-hidden="true" />
            {LAYER_NAMES[id]}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Characters</legend>
        <div className="button-row">
          {CHARACTER_SIZES.map(({ label, px }) => (
            <button
              key={label}
              type="button"
              className="button"
              aria-pressed={fontPx === px}
              onClick={() => setFontPx(px)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={adapts} onChange={() => setAdapts(!adapts)} />
          <span className="mark" aria-hidden="true" />
          Less detail when slow{level > 0 && ' (now)'}
        </label>
      </fieldset>

      <div className="button-row">
        <button type="button" className="button" onClick={onHide}>
          Hide menus
        </button>
      </div>

      <details>
        <summary>Keyboard shortcuts</summary>
        <dl className="facts">
          <Shortcut keys="/" action="Find anything" />
          <Shortcut keys="Space" action="Play or pause" />
          <Shortcut keys=", ." action="Slower, faster" />
          <Shortcut keys="R" action="Reverse time" />
          <Shortcut keys="N" action="Jump to now" />
          <Shortcut
            keys="1 2 3 4 5 6"
            action="Inner, outer, Earth, heliosphere, nearby stars, sizes"
          />
          <Shortcut keys="M" action="Paths through space" />
          <Shortcut keys="O L A S" action="Orbits, names, asteroids, spacecraft" />
          <Shortcut keys="W F U" action="Solar wind, magnetic fields, auroras and volcanoes" />
          <Shortcut keys="+ − arrows" action="Move the camera" />
          <Shortcut keys="H" action="Hide menus" />
        </dl>
      </details>

      <p className="note">
        <a href={`${import.meta.env.BASE_URL}credits.html`}>Data, images and licences</a>
      </p>
    </>
  );
}

function Shortcut({ keys, action }: { keys: string; action: string }) {
  return (
    <div>
      <dt>{keys}</dt>
      <dd>{action}</dd>
    </div>
  );
}
