import { useEffect, useState } from 'react';
import { toggleTour, visitSize } from '@/app/actions.ts';
import {
  LINE_SUN,
  neighbour,
  pictureScale,
  type PictureScale,
  roundWidth,
  threeFigures,
  timesSun,
  widthInSuns,
} from '@/app/sizes.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM } from '@/core/constants.ts';
import { type SizeEntry, sizes } from '@/core/sizes/index.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { useLive } from '@/ui/useLive.ts';

/** Longest scale bar, CSS pixels. */
const LONGEST_BAR = 230;
const EARTH_WIDTH_KM = 2 * bodyById('earth')!.radius.mean;

/** Follows the camera frame by frame, so that the bar grows and shrinks with the picture. */
function useScale(): PictureScale | null {
  const simulation = useSimulation();
  const [scale, setScale] = useState<PictureScale | null>(null);
  useEffect(() => {
    let request = 0;
    const follow = () => {
      const next = simulation.sizeViews.active
        ? pictureScale(simulation, window.innerHeight)
        : null;
      setScale((last) => {
        const still =
          last && next
            ? (Object.keys(next) as (keyof PictureScale)[]).every((key) => last[key] === next[key])
            : last === next;
        return still ? last : next;
      });
      request = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(request);
  }, [simulation]);
  return scale;
}

/** "100 Suns side by side" */
function inSuns(suns: number): string {
  if (suns < 0.9) return `1/${threeFigures(1 / suns)} of the Sun’s width`;
  return suns < 1.5 ? 'As wide as the Sun' : `${threeFigures(suns)} Suns side by side`;
}

function inKm(km: number): string {
  if (km >= 1e9) return `${threeFigures(km / 1e9)} billion km`;
  return km >= 1e6 ? `${threeFigures(km / 1e6)} million km` : `${threeFigures(km)} km`;
}

/** The same length in something that people know. */
function familiar(km: number): string {
  if (km >= 0.4 * AU_KM) return `${threeFigures(km / AU_KM)} × the way to the Sun`;
  const earths = km / EARTH_WIDTH_KM;
  return earths < 0.1
    ? `1/${threeFigures(1 / earths)} of the Earth’s width`
    : `${threeFigures(earths)} × the Earth’s width`;
}

/** All of the line-up, small to large, with the names of what is in the picture lit. */
function SizeScrubber({ chosen, scale }: { chosen: SizeEntry; scale: PictureScale | null }) {
  const simulation = useSimulation();
  const last = sizes.length - 1;
  return (
    <div className="scrubber size-scrubber">
      <input
        type="range"
        min={0}
        max={last}
        step={1}
        value={sizes.indexOf(chosen)}
        aria-label="Place in the line, from small to big"
        aria-valuetext={chosen.name}
        onChange={(event) => visitSize(simulation, sizes[Number(event.target.value)])}
      />
      <div className="scrubber-stages">
        {sizes.map((entry, i) => (
          <button
            key={entry.id}
            type="button"
            style={{ left: `${(i / last) * 100}%` }}
            title={entry.name}
            aria-current={(entry === chosen && 'step') || undefined}
            data-lit={(scale && i >= scale.first && i <= scale.last) || undefined}
            onClick={() => visitSize(simulation, entry)}
          >
            {entry.short ?? entry.name}
            <span>{entry.id === LINE_SUN ? '1' : shortRatio(widthInSuns(entry))}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const shortRatio = (suns: number): string =>
  suns < 0.5 ? `1/${threeFigures(1 / suns)}` : `${threeFigures(suns)} ×`;

/** What a length on the screen really measures. */
function Scale({ pixel }: PictureScale) {
  const suns = roundWidth(LONGEST_BAR * pixel);
  const km = suns * 2 * SUN_RADIUS_KM;
  return (
    <>
      <div className="scale-bar" style={{ width: suns / pixel }} />
      <p>{inSuns(suns)}</p>
      <p className="muted">
        {inKm(km)}, {familiar(km)}
      </p>
    </>
  );
}

function sunNote({ sunEnlarged, sunInView }: PictureScale): string {
  if (sunEnlarged < 1.05) return 'All at their true size';
  if (!sunInView) return 'The Sun is out of the picture';
  return `The Sun’s dot is ${threeFigures(sunEnlarged)} × too big`;
}

/** Stands in for the time bar at the line-up of sizes: the way along it, and the scale. */
export function SizeBar({ chosen }: { chosen: SizeEntry }) {
  const simulation = useLive();
  const scale = useScale();
  const { sizeTour } = simulation;
  const step = (to: SizeEntry | undefined, label: string) => (
    <button
      type="button"
      className="button"
      disabled={!to}
      onClick={() => to && visitSize(simulation, to)}
    >
      {label}
    </button>
  );
  return (
    <section className="time-bar time-bar-sizes" aria-label="Sizes">
      <SizeScrubber chosen={chosen} scale={scale} />
      <div className="size-title">
        <p className="date">
          {chosen.name}{' '}
          {chosen.id !== LINE_SUN && <span className="muted">{timesSun(widthInSuns(chosen))}</span>}
        </p>
        <p className="muted">{scale && sunNote(scale)}</p>
      </div>
      <div className="button-row">
        {step(neighbour(chosen.id, -1), 'Smaller')}
        <button type="button" className="button tour" onClick={() => toggleTour(simulation)}>
          {sizeTour.playing
            ? 'Pause the tour'
            : neighbour(chosen.id, 1)
              ? 'Play the tour'
              : 'Tour from the Sun'}
        </button>
        {step(neighbour(chosen.id, 1), 'Bigger')}
      </div>
      <div className="size-scale">{scale && <Scale {...scale} />}</div>
    </section>
  );
}
