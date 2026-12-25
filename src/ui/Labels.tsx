import { memo } from 'react';
import { focusBody, visitGalaxy, visitLanding, visitWeather } from '@/app/actions.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { LINE_SUN, timesSun, widthInSuns } from '@/app/sizes.ts';
import { weatherById } from '@/app/weather.ts';
import { bodies } from '@/core/bodies/index.ts';
import { landingSites } from '@/core/landings/index.ts';
import { sizes } from '@/core/sizes/index.ts';
import { beltMarks } from '@/scene/beltMarks.ts';
import { apophisMarks } from '@/scene/apophisMarks.ts';
import { VOYAGE_COUNTER, voyageMarks } from '@/scene/voyageMarks.ts';
import { birthdayMarks, COUNTER } from '@/scene/birthdayMarks.ts';
import { collisionMarks } from '@/app/collisions/marks.ts';
import { cometMarks } from '@/scene/cometMarks.ts';
import { cosmicLabels, MILKY_WAY_LABEL, VISITED_LABEL } from '@/scene/cosmicMarks.ts';
import { earthMarks } from '@/scene/earthMarks.ts';
import { fallMarks } from '@/scene/fallMarks.ts';
import { galaxyMarks, nearMarks } from '@/scene/galaxyMarks.ts';
import { APEX_LABEL } from '@/scene/labels/ApexName.ts';
import { ECLIPSE_LABEL, FLARE_LABEL, WEATHER_LABEL } from '@/scene/labels/EventNames.ts';
import { meetingMarks } from '@/scene/meetingMarks.ts';
import { mergerMarks } from '@/scene/mergerMarks.ts';
import { kilonovaMarks } from '@/scene/kilonovaMarks.ts';
import { missionMarks } from '@/scene/missionMarks.ts';
import { HOME_LABEL, reachLabels } from '@/scene/labels/ReachNames.ts';
import { lifeMarks } from '@/scene/lifeMarks.ts';
import { moonStoryMarks } from '@/scene/moonStoryMarks.ts';
import { plumeMarks } from '@/scene/plumeMarks.ts';
import { pointMarks } from '@/scene/pointMarks.ts';
import { COUNTER as TRIP_COUNTER, tripMarks } from '@/scene/tripMarks.ts';
import { streamMarks } from '@/scene/streamMarks.ts';
import { tideMarks } from '@/scene/tideMarks.ts';
import { visitorMarks } from '@/scene/visitorMarks.ts';
import { windMarks } from '@/scene/windMarks.ts';
import { StarLabels } from '@/ui/StarLabels.tsx';

const redSpot = weatherById('great-red-spot')!;

/** Lines at the top of the picture, in larger letters. */
const COUNTERS: readonly string[] = [COUNTER, TRIP_COUNTER, VOYAGE_COUNTER];

/** Names of bodies. The scene moves these nodes directly, so React renders them only once. */
export const Labels = memo(function Labels() {
  const simulation = useSimulation();
  const register = (id: string) => (element: HTMLElement | null) => {
    if (element) simulation.labels.set(id, element);
    else simulation.labels.delete(id);
  };
  return (
    <div className="labels">
      {bodies.map((body) => (
        <button
          key={body.id}
          ref={register(body.id)}
          type="button"
          hidden
          // The body list offers the same action to keyboard users, in a stable order.
          tabIndex={-1}
          className={`label label-${body.kind}`}
          onClick={() => focusBody(simulation, body.id)}
        >
          {body.name}
        </button>
      ))}
      <StarLabels register={register} />
      {sizes.map((entry) => (
        <button
          key={entry.id}
          ref={register(entry.id)}
          type="button"
          hidden
          tabIndex={-1}
          className="label label-star"
          onClick={() => focusBody(simulation, entry.id)}
        >
          {entry.id === LINE_SUN ? entry.name : `${entry.name}, ${timesSun(widthInSuns(entry))}`}
        </button>
      ))}
      {landingSites.map((site) => (
        <button
          key={site.id}
          ref={register(site.id)}
          type="button"
          hidden
          tabIndex={-1}
          className={`label label-${site.crewed ? 'crewed' : 'landing'}`}
          onClick={() => visitLanding(simulation, site, 'now')}
        >
          {site.name}
        </button>
      ))}
      {cosmicLabels.map((id) => (
        <button
          key={id}
          ref={register(id)}
          type="button"
          hidden
          tabIndex={-1}
          className="label label-star"
          onClick={() => focusBody(simulation, id)}
        />
      ))}
      <button
        ref={register(MILKY_WAY_LABEL)}
        type="button"
        hidden
        tabIndex={-1}
        className="label label-star"
        onClick={() => visitGalaxy(simulation, 'above')}
      />
      <span ref={register(VISITED_LABEL)} hidden className="label label-star" />
      <span ref={register(APEX_LABEL)} hidden className="label label-apex">
        The Sun is heading here
      </span>
      <span ref={register(ECLIPSE_LABEL)} hidden className="label label-eclipse">
        Total eclipse
      </span>
      <span ref={register(FLARE_LABEL)} hidden className="label label-eclipse">
        Flare
      </span>
      <button
        ref={register(WEATHER_LABEL)}
        type="button"
        hidden
        tabIndex={-1}
        className="label label-landing"
        onClick={() => visitWeather(simulation, redSpot)}
      >
        {redSpot.name}
      </button>
      {reachLabels.places.map((id) => (
        <button
          key={id}
          ref={register(id)}
          type="button"
          hidden
          tabIndex={-1}
          className="label label-star"
          onClick={({ currentTarget }) => focusBody(simulation, currentTarget.dataset.place ?? '')}
        />
      ))}
      {reachLabels.rings.map((id) => (
        <span key={id} ref={register(id)} hidden className="label label-apex" />
      ))}
      <span ref={register(HOME_LABEL)} hidden className="label label-planet">
        Earth
      </span>
      {mergerMarks.map(({ id, label }) => (
        <span key={id} ref={register(id)} hidden className="label label-hole">
          {label}
        </span>
      ))}
      {apophisMarks.map(({ id }) => (
        <span key={id} ref={register(id)} hidden className="label label-apophis" />
      ))}
      {[...birthdayMarks, ...tripMarks, ...voyageMarks].map(({ id }) => (
        <span
          key={id}
          ref={register(id)}
          hidden
          className={`label label-birthday ${id.startsWith('voyage-') ? id : ''} ${COUNTERS.includes(id) ? 'label-counter' : ''}`}
        />
      ))}
      {[
        ...galaxyMarks,
        ...nearMarks,
        ...cometMarks,
        ...windMarks,
        ...streamMarks,
        ...plumeMarks,
        ...pointMarks,
        ...beltMarks,
        ...lifeMarks,
        ...missionMarks,
        ...meetingMarks,
        ...fallMarks,
        ...moonStoryMarks,
        ...kilonovaMarks,
        ...tideMarks,
        ...collisionMarks,
        ...earthMarks,
        ...visitorMarks,
      ].map(({ id, label }) => (
        <span key={id} ref={register(id)} hidden className="label label-apex">
          {label}
        </span>
      ))}
    </div>
  );
});
