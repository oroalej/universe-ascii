import { memo } from 'react';
import { focusBody } from '@/app/actions.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { allStarPlaces } from '@/core/stars/catalogue.ts';
import { ringMarks, ZONE_LABEL } from '@/scene/starMarks.ts';

type Register = (id: string) => (element: HTMLElement | null) => void;

/** Names of other stars and their planets, which the scene moves like those of the bodies. */
export const StarLabels = memo(function StarLabels({ register }: { register: Register }) {
  const simulation = useSimulation();
  return (
    <>
      {allStarPlaces.map(({ id, name, planet }) => (
        <button
          key={id}
          ref={register(id)}
          type="button"
          hidden
          tabIndex={-1}
          className={`label ${planet ? 'label-planet' : 'label-star'}`}
          onClick={() => focusBody(simulation, id)}
        >
          {name}
        </button>
      ))}
      {ringMarks.map(({ id, label }) => (
        <span key={id} ref={register(id)} hidden className="label label-apex">
          {label}
        </span>
      ))}
      <span ref={register(ZONE_LABEL)} hidden className="label label-apex">
        Water could be liquid here
      </span>
    </>
  );
});
