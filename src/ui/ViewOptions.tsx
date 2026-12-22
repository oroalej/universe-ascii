import { useSettings, FONT_SIZES, type ToggleId } from '@/state/settings.ts';
import { Panel } from '@/ui/Panel.tsx';

const TOGGLES: readonly { id: ToggleId; label: string }[] = [
  { id: 'orbits', label: 'Orbits' },
  { id: 'labels', label: 'Names' },
  { id: 'asteroids', label: 'Asteroids' },
  { id: 'satellites', label: 'Satellites and probes' },
  { id: 'solarWind', label: 'Solar wind and its edges' },
  { id: 'magnetism', label: 'Magnetic fields' },
  { id: 'solarSpiral', label: 'Magnetic spiral of the Sun' },
  { id: 'auroras', label: 'Auroras' },
  { id: 'meteors', label: 'Meteor showers' },
  { id: 'constellations', label: 'Constellation lines' },
  { id: 'milkyWay', label: 'Milky Way' },
  { id: 'clouds', label: 'Clouds on Earth' },
  { id: 'strongColors', label: 'Stronger colours' },
  { id: 'largeBodies', label: 'Enlarge small bodies' },
];

interface ViewOptionsProps {
  onClose: () => void;
  onCopyFrame: () => void;
  onCopyLink: () => void;
  onHide: () => void;
}

export function ViewOptions({ onClose, onCopyFrame, onCopyLink, onHide }: ViewOptionsProps) {
  const { toggles, toggle, fontPx, setFontPx } = useSettings();

  return (
    <Panel title="View" side="left" onClose={onClose}>
      <fieldset>
        <legend>Show</legend>
        {TOGGLES.map(({ id, label }) => (
          <label key={id} className="check">
            <input type="checkbox" checked={toggles[id]} onChange={() => toggle(id)} />
            <span className="mark" aria-hidden="true" />
            {label}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Character size</legend>
        <div className="button-row">
          {FONT_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className="button"
              aria-pressed={fontPx === size}
              onClick={() => setFontPx(size)}
            >
              {size}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="button-row">
        <button type="button" className="button" onClick={onCopyFrame}>
          Copy as text
        </button>
        <button type="button" className="button" onClick={onCopyLink}>
          Copy link
        </button>
        <button type="button" className="button" onClick={onHide}>
          Hide controls
        </button>
      </div>

      <details>
        <summary>Keyboard shortcuts</summary>
        <dl className="facts">
          <Shortcut keys="Space" action="Play or pause" />
          <Shortcut keys=", ." action="Slower, faster" />
          <Shortcut keys="R" action="Reverse time" />
          <Shortcut keys="N" action="Jump to now" />
          <Shortcut keys="1 2 3 4" action="Inner, outer, Earth, heliosphere" />
          <Shortcut keys="M" action="Motion through space" />
          <Shortcut keys="O L A S" action="Orbits, names, asteroids, spacecraft" />
          <Shortcut keys="W F U E" action="Solar wind, magnetic fields, auroras, meteors" />
          <Shortcut keys="+ − arrows" action="Move the camera" />
          <Shortcut keys="H" action="Hide controls" />
        </dl>
      </details>

      <p className="note">
        <a href={`${import.meta.env.BASE_URL}credits.html`}>Data, images and licences</a>
      </p>
    </Panel>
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
