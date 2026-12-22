import { useEffect, useState } from 'react';
import {
  pictureScale,
  type PictureScale,
  roundWidth,
  threeFigures,
  widthInSuns,
} from '@/app/sizes.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM } from '@/core/constants.ts';
import { sizeEntry, sizes } from '@/core/sizes/index.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { useSettings } from '@/state/settings.ts';

/** Longest scale bar, CSS pixels. */
const LONGEST_BAR = 230;
const EARTH_WIDTH_KM = 2 * bodyById('earth')!.radius.mean;

/** Follows the camera frame by frame, so that the bar grows and shrinks with the picture. */
function useScale(shown: boolean): PictureScale | null {
  const simulation = useSimulation();
  const [scale, setScale] = useState<PictureScale | null>(null);
  useEffect(() => {
    if (!shown) return;
    let request = 0;
    const follow = () => {
      const next = simulation.sizeViews.active
        ? pictureScale(simulation, window.innerWidth, window.innerHeight)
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
    return () => {
      cancelAnimationFrame(request);
      setScale(null);
    };
  }, [simulation, shown]);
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

/** Ends of the strip, in powers of ten of the Sun's width. */
const [FROM, TO] = [-4.3, 5.7];
const onStrip = (suns: number): number =>
  Math.min(100, Math.max(0, ((Math.log10(suns) - FROM) / (TO - FROM)) * 100));
const NUMBERS = [
  [1e-4, '1/10,000'],
  [1e-2, '1/100'],
  [1, 'Sun'],
  [1e2, '100 ×'],
  [1e4, '10,000 ×'],
] as const;

/** All sizes on one line, where each step is a hundred times wider than the one before. */
function Strip({ chosen, scale }: { chosen: string; scale: PictureScale }) {
  const left = onStrip(scale.smallest);
  const entry = sizeEntry(chosen);
  const place = entry ? onStrip(widthInSuns(entry)) : 0;
  return (
    <div className="size-strip">
      <div className="strip-plot">
        <span
          className="strip-window"
          style={{ left: `${left}%`, width: `${onStrip(scale.widest) - left}%` }}
        />
        <span className="strip-axis" />
        {sizes.map((item) => (
          <span
            key={item.id}
            className={`strip-mark${item.kind === 'black-hole' ? ' strip-hole' : ''}`}
            data-chosen={item.id === chosen || undefined}
            style={{ left: `${onStrip(widthInSuns(item))}%` }}
          />
        ))}
        {entry && (
          <span
            className="strip-name"
            style={{ left: `${place}%`, transform: `translateX(-${place}%)` }}
          >
            {entry.name}
          </span>
        )}
        {NUMBERS.map(([suns, label]) => (
          <span key={label} className="strip-number" style={{ left: `${onStrip(suns)}%` }}>
            {label}
          </span>
        ))}
      </div>
      <p className="muted">Each step: 100 × wider. Lit: in view now</p>
      <p className="muted">Up: stars, planets. Down: black holes</p>
    </div>
  );
}

/** How large the picture is while the camera is at the line-up of sizes. */
export function SizeLegend() {
  const chosen = useSettings((state) => state.size);
  const scale = useScale(chosen !== null);
  if (!chosen || !scale) return null;
  const bar = roundWidth(LONGEST_BAR * scale.pixel);
  const km = bar * 2 * SUN_RADIUS_KM;
  return (
    <section className="size-legend" aria-label="Scale">
      <div>
        <div className="scale-bar" style={{ width: bar / scale.pixel }} />
        <p>{inSuns(bar)}</p>
        <p className="muted">{inKm(km)}</p>
        <p className="muted">{familiar(km)}</p>
        <p className="muted">
          {scale.sunEnlarged < 1.05
            ? 'Everything is at its true size'
            : scale.sunInView
              ? `The Sun’s dot is ${threeFigures(scale.sunEnlarged)} × too big`
              : 'The Sun is out of the picture'}
        </p>
      </div>
      <Strip chosen={chosen} scale={scale} />
    </section>
  );
}
