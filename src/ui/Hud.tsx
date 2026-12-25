import { use, useCallback, useEffect, useRef, useState } from 'react';
import {
  focusBody,
  showOverview,
  showSizes,
  showStarMap,
  toggleMotion,
  toggleTour,
} from '@/app/actions.ts';
import { STEPS, STORIES } from '@/app/placeViews.ts';
import { formatView, type SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { speedIndex } from '@/app/speeds.ts';
import { stepOf } from '@/app/whereabouts.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { useSettings } from '@/state/settings.ts';
import { CardFrame } from '@/ui/Card.tsx';
import { DisplayMenu } from '@/ui/DisplayMenu.tsx';
import { Inspector } from '@/ui/Inspector.tsx';
import { CloseMenu, Menu } from '@/ui/Menu.tsx';
import { SearchBox } from '@/ui/SearchBox.tsx';
import { SizeBar } from '@/ui/SizeBar.tsx';
import { StepList } from '@/ui/StepList.tsx';
import { TimeBar } from '@/ui/TimeBar.tsx';
import { UpcomingAlone } from '@/ui/Upcoming.tsx';
import { useKeyboard } from '@/ui/useKeyboard.ts';
import { useLive } from '@/ui/useLive.ts';

/** The list of places, and the card about the one in view. */
type Side = 'left' | 'right';
const WIDE_SCREEN = '(min-width: 1000px)';

/** From near to far. The lit step follows the camera as it zooms out. */
function Ladder({ onGo }: { onGo: () => void }) {
  const simulation = useLive();
  const step = stepOf(simulation);
  const inStory = step === 'stories';
  return (
    <>
      <nav className="ladder" aria-label="From near to far">
        {STEPS.map(({ id, label, go }) => (
          <button
            key={id}
            type="button"
            aria-current={(id === step && 'true') || undefined}
            onClick={() => {
              go(simulation);
              onGo();
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <button
        type="button"
        className="button"
        aria-pressed={inStory}
        onClick={() => {
          if (!inStory) STORIES[0].go(simulation);
          onGo();
        }}
      >
        Stories
      </button>
    </>
  );
}

function Share({ onCopyLink, onCopyFrame }: Record<'onCopyLink' | 'onCopyFrame', () => void>) {
  const close = use(CloseMenu);
  const copying = (copy: () => void) => () => {
    copy();
    close();
  };
  return (
    <>
      <button type="button" className="button" onClick={copying(onCopyLink)}>
        Copy link
      </button>
      <button type="button" className="button" onClick={copying(onCopyFrame)}>
        Copy as text
      </button>
    </>
  );
}

function sharedBirthday({ birthday }: Simulation): SharedView['birthday'] {
  const { birth, seconds } = birthday;
  const { utcMs, city, timeKnown, example } = birth;
  return { born: example ? null : utcMs, city: city?.id ?? null, timeKnown, seconds };
}

export function Hud() {
  const simulation = useSimulation();
  const sizeId = useSettings((state) => state.size);
  const size = sizeId && sizeEntry(sizeId);
  // Wide screens start with both side panels; small ones show the scene first.
  const [open, setOpen] = useState<ReadonlySet<Side>>(
    () => new Set(window.matchMedia(WIDE_SCREEN).matches ? (['left', 'right'] as const) : []),
  );
  const [hidden, setHidden] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  /** The side that a button just opened or closed. */
  const toggled = useRef<Side | null>(null);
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
    const { rig, clock, drift, galaxyTime, mergerTime, meetingTime } = simulation;
    const { coreTime, spiralTime } = simulation;
    const { focusId, siteId, weatherId, star, size, cosmos } = useSettings.getState();
    const { motion, trueLength, galaxy, merger, meeting, kilonova } = useSettings.getState();
    const { life, moonStory, fall, tide, earth, birthday, reach, seenFrom, look } =
      useSettings.getState();
    const { points, trip, apophis, collision, mission, visitor, voyage } = useSettings.getState();
    const hash = formatView({
      // Some stories move the clock. The link has the date that it goes back to.
      tdb: simulation.reach.held?.tdb ?? simulation.clockStory?.dateBefore ?? clock.tdb,
      focus: size ?? star ?? focusId,
      place: cosmos,
      site: siteId,
      weather: weatherId,
      look,
      points,
      distance: rig.distance,
      ...simulation.navigator.sharedAngles,
      motion,
      trueLength,
      // Zoomed out from the Sun, it still looks at the Sun.
      galaxy: galaxy && rig.focusId !== 'sun',
      life: life ? { star: simulation.life.story.id, age: simulation.life.age } : null,
      mission,
      reach: reach && { part: reach, seconds: simulation.reach.seconds },
      seenFrom,
      moonStory: moonStory ? simulation.moonTime.moment : null,
      kilonovaSeconds: kilonova ? simulation.kilonova.moment : null,
      fall: fall && { view: fall, seconds: simulation.fallTime.seconds },
      tide: tide && { id: tide, day: simulation.tides.moment },
      collision: collision && { id: collision, seconds: simulation.collision.seconds },
      earth: earth ? simulation.earth.shared : null,
      birthday: birthday ? sharedBirthday(simulation) : null,
      trip: trip && { choice: trip, seconds: simulation.trip.seconds },
      voyage: voyage ? simulation.voyage.seconds : null,
      apophis: apophis ? simulation.apophis.seconds : null,
      visitor: visitor && { id: visitor, seconds: simulation.visitors.seconds },
      mergerSeconds: merger ? mergerTime.seconds : null,
      meeting: meeting ? meetingTime.outcome.id : null,
      years: meeting
        ? meetingTime.myr * 1e6
        : ([drift, galaxyTime, coreTime, spiralTime].find(({ active }) => active)?.years ?? 0),
    });
    window.history.replaceState(null, '', hash);
    void copy(window.location.href, 'Copied a link to this view.');
  };

  const show = (side: Side) =>
    setOpen((current) => {
      if (current.has(side)) return current;
      // On small screens only one panel fits at all.
      return new Set(window.matchMedia(WIDE_SCREEN).matches ? [...current, side] : [side]);
    });

  const toggle = (side: Side) => {
    toggled.current = side;
    if (open.has(side)) setOpen(new Set([...open].filter((other) => other !== side)));
    else show(side);
  };
  /** The pressed button is gone, so hand the focus to the one that undoes it. */
  useEffect(() => {
    document.querySelector<HTMLElement>(`[data-toggles='${toggled.current}']`)?.focus();
    toggled.current = null;
  }, [open]);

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
    '/': () => search.current?.focus(),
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
      <>
        <button type="button" className="button show-controls" onClick={() => setHidden(false)}>
          Show controls
        </button>
        <UpcomingAlone />
      </>
    );
  }

  return (
    <div className="hud">
      <header className="masthead">
        <h1>Universe ASCII</h1>
        <Ladder onGo={() => show('left')} />
        <SearchBox input={search} />
        <DisplayMenu onHide={() => setHidden(true)} />
        <Menu label="Share">
          <Share onCopyLink={copyLink} onCopyFrame={copyFrame} />
        </Menu>
      </header>

      {open.has('left') ? (
        <StepList onClose={() => toggle('left')} />
      ) : (
        <button
          type="button"
          className="button reopen reopen-left"
          data-toggles="left"
          onClick={() => toggle('left')}
        >
          Show list
        </button>
      )}
      {open.has('right') ? (
        <CardFrame value={() => toggle('right')}>
          <Inspector />
        </CardFrame>
      ) : (
        <button
          type="button"
          className="button reopen reopen-right"
          data-toggles="right"
          onClick={() => toggle('right')}
        >
          Show details
        </button>
      )}

      {size ? <SizeBar chosen={size} /> : <TimeBar />}
      <p className="toast" role="status">
        {message}
      </p>
    </div>
  );
}
