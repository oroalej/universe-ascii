import { afterEach, describe, expect, it } from 'vitest';
import { type Settings, useSettings } from '@/state/settings.ts';

const start = useSettings.getState();
afterEach(() => useSettings.setState(start, true));

describe('going to a place', () => {
  it('leaves nothing of the last view behind', () => {
    const { goTo } = useSettings.getState();
    goTo({ focusId: 'jupiter', weatherId: 'great-red-spot', motion: 'galaxy' });
    goTo({ focusId: 'io', eruptions: true, look: 'plumes' });
    const now: Partial<Settings> = { focusId: 'io', eruptions: true, look: 'plumes' };
    expect(useSettings.getState()).toEqual({ ...start, ...now });
    goTo({});
    expect(useSettings.getState()).toEqual(start);
  });

  it('keeps what the reader chose under Display', () => {
    const { goTo, setToggle, setFontPx } = useSettings.getState();
    setToggle('orbits', false);
    setFontPx(13);
    goTo({ galaxy: true });
    const { toggles, fontPx, galaxy } = useSettings.getState();
    expect([toggles.orbits, fontPx, galaxy]).toEqual([false, 13, true]);
  });
});
