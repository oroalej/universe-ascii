import { useLive } from '@/ui/useLive.ts';

/** The mark of a mission that has not flown yet, such as next to its date. */
export const Upcoming = () => (
  <span className="badge">
    Upcoming<span className="badge-more">: not flown yet</span>
  </span>
);

/** The same mark while the controls are hidden, so that a picture without them does not mislead. */
export function UpcomingAlone() {
  const { mission } = useLive();
  if (!mission.active || !mission.story.planned) return null;
  return (
    <p className="upcoming-alone">
      <Upcoming />
    </p>
  );
}
