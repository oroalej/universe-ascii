import { useCallback, useRef, useState } from 'react';
import {
  focusBody,
  showOverview,
  showSizes,
  showStarMap,
  toggleMotion,
  toggleTour,
} from '@/app/actions.ts';
import { formatView } from '@/app/shareLink.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { speedIndex } from '@/app/speeds.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { useSettings } from '@/state/settings.ts';
import { Inspector } from '@/ui/Inspector.tsx';
import { Navigator } from '@/ui/Navigator.tsx';
import { SizeBar } from '@/ui/SizeBar.tsx';
import { TimeBar } from '@/ui/TimeBar.tsx';
import { useKeyboard } from '@/ui/useKeyboard.ts';
import { ViewOptions } from '@/ui/ViewOptions.tsx';

type PanelId = 'go' | 'view' | 'info';
/** These share the left edge. */
const LEFT_PANELS: readonly PanelId[] = ['go', 'view'];
const WIDE_SCREEN = '(min-width: 1000px)';

const PANELS: readonly { id: PanelId; label: string }[] = [
  { id: 'go', label: 'Go to' },
  { id: 'view', label: 'View' },
  { id: 'info', label: 'Info' },
];

export function Hud() {
  const simulation = useSimulation();
  const sizeId = useSettings((state) => state.size);
  const size = sizeId && sizeEntry(sizeId);
  // Wide screens start with both side panels; small ones show the scene first.
  const [open, setOpen] = useState<ReadonlySet<PanelId>>(
    () => new Set(window.matchMedia(WIDE_SCREEN).matches ? (['go', 'info'] as const) : []),
  );
  const [hidden, setHidden] = useState(false);
  const tabs = useRef<Partial<Record<PanelId, HTMLButtonElement | null>>>({});
  const [message, setMessage] = useState('');

  const say = useCallback((text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage((current) => (current === text ? '' : current)), 2600);
  }, []);

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      say(done);
    } catch {
      say('The browser blocked access to the clipboard.');
    }
  };

  const copyFrame = () => {
    const text = simulation.captureText?.();
    if (text) void copy(text, 'Copied this view as text.');
  };

  const copyLink = () => {
    const { rig, clock, drift, galaxyTime, mergerTime } = simulation;
    const { focusId, siteId, weatherId, star, size, cosmos } = useSettings.getState();
    const { motion, trueLength, galaxy, merger, life } = useSettings.getState();
    const hash = formatView({
      tdb: clock.tdb,
      focus: size ?? star ?? focusId,
      place: cosmos,
      site: siteId,
      weather: weatherId,
      distance: rig.distance,
      yaw: rig.yaw,
      pitch: rig.pitch,
      motion,
      trueLength,
      // Zoomed out from the Sun, it still looks at the Sun.
      galaxy: galaxy && rig.focusId !== 'sun',
      life: life ? { star: simulation.life.story.id, age: simulation.life.age } : null,
      mergerSeconds: merger ? mergerTime.seconds : null,
      years: [drift, galaxyTime].find(({ active }) => active)?.years ?? 0,
    });
    window.history.replaceState(null, '', hash);
    void copy(window.location.href, 'Copied a link to this view.');
  };

  const togglePanel = (id: PanelId) =>
    setOpen((current) => {
      const wide = window.matchMedia(WIDE_SCREEN).matches;
      const next = new Set(current);
      if (next.delete(id)) return next;
      // On small screens only one panel fits at all.
      if (!wide) next.clear();
      if (LEFT_PANELS.includes(id)) for (const other of LEFT_PANELS) next.delete(other);
      return next.add(id);
    });

  /** Closing removes the focused button, so hand the focus back to the tab that opened it. */
  const closePanel = (id: PanelId) => {
    togglePanel(id);
    tabs.current[id]?.focus();
  };

  const changeSpeed = (step: number) => {
    const { control, speeds } = simulation.time;
    const next = speedIndex(control.rate, speeds) + step;
    const { rate } = speeds[Math.min(speeds.length - 1, Math.max(0, next))];
    control.setRate(rate * (Math.sign(control.rate) || 1));
    simulation.notify();
  };

  const settings = useSettings.getState;
  useKeyboard({
    ' ': () => {
      if (settings().size) return toggleTour(simulation);
      simulation.time.control.togglePlaying();
      simulation.notify();
    },
    '.': () => changeSpeed(1),
    ',': () => changeSpeed(-1),
    r: () => {
      simulation.time.control.reverse();
      simulation.notify();
    },
    n: () => {
      simulation.time.control.now();
      simulation.notify();
    },
    o: () => settings().toggle('orbits'),
    l: () => settings().toggle('labels'),
    a: () => settings().toggle('asteroids'),
    s: () => settings().toggle('satellites'),
    w: () => settings().toggle('solarWind'),
    f: () => settings().toggle('magnetism'),
    u: () => settings().toggle('skyLights'),
    m: () => toggleMotion(simulation),
    h: () => setHidden((value) => !value),
    '1': () => showOverview(simulation, 'inner'),
    '2': () => showOverview(simulation, 'outer'),
    '3': () => focusBody(simulation, 'earth'),
    '4': () => showOverview(simulation, 'heliosphere'),
    '5': () => showStarMap(simulation),
    '6': () => showSizes(simulation),
    '+': () => simulation.rig.zoom(0.7),
    '=': () => simulation.rig.zoom(0.7),
    '-': () => simulation.rig.zoom(1 / 0.7),
    ArrowLeft: () => simulation.rig.rotate(-0.15, 0),
    ArrowRight: () => simulation.rig.rotate(0.15, 0),
    ArrowUp: () => simulation.rig.rotate(0, 0.12),
    ArrowDown: () => simulation.rig.rotate(0, -0.12),
  });

  if (hidden) {
    return (
      <button type="button" className="button show-controls" onClick={() => setHidden(false)}>
        Show controls
      </button>
    );
  }

  return (
    <div className="hud">
      <header className="masthead">
        <h1>Universe ASCII</h1>
        <nav className="panel-tabs" aria-label="Panels">
          {PANELS.map(({ id, label }) => (
            <button
              key={id}
              ref={(element) => {
                tabs.current[id] = element;
              }}
              type="button"
              className="button"
              aria-expanded={open.has(id)}
              onClick={() => togglePanel(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {open.has('go') && <Navigator onClose={() => closePanel('go')} />}
      {open.has('view') && (
        <ViewOptions
          onClose={() => closePanel('view')}
          onCopyFrame={copyFrame}
          onCopyLink={copyLink}
          onHide={() => setHidden(true)}
        />
      )}
      {open.has('info') && <Inspector onClose={() => closePanel('info')} />}

      {size ? <SizeBar chosen={size} /> : <TimeBar />}
      <p className="toast" role="status">
        {message}
      </p>
    </div>
  );
}
