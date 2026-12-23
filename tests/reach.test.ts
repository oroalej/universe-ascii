import { describe, expect, it } from 'vitest';
import { AU_KM } from '@/core/constants.ts';
import {
  billionYearsFrom,
  distanceAfter,
  distanceTo,
  EVENT_HORIZON_MPC,
  lightTravelTime,
  MPC_KM,
  reachOf,
  yearsToReach,
} from '@/core/cosmos/cosmology.ts';
import { broadcasts, soundOf, tellRadio } from '@/core/reach/radio.ts';
import { answerArrival, COUNTDOWN, flash, flashArrival, flashReach } from '@/core/reach/flash.ts';
import { agoOf, earthMoments, lookBack, momentBefore } from '@/core/reach/lookBack.ts';
import { messages } from '@/core/reach/messages.ts';
import { earthInTheirSky, mirrorFor } from '@/core/reach/sight.ts';
import { transitWatchers, transitWindow } from '@/core/reach/transits.ts';
import { stars } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import published from './fixtures/reach.json';

const TODAY = 2026.98;
const LY_PER_MPC = MPC_KM / LIGHT_YEAR_KM;

describe('light that leaves today', () => {
  it('never gets past the published horizon', () => {
    const { value, error } = published.eventHorizonBillionLightYears;
    expect(Math.abs((EVENT_HORIZON_MPC * LY_PER_MPC) / 1e9 - value)).toBeLessThan(error);
    expect(yearsToReach(EVENT_HORIZON_MPC * 1.01)).toBe(Infinity);
    expect(reachOf(1e4)).toBeCloseTo(EVENT_HORIZON_MPC, 6);
  });

  it('covers a light-year per year nearby, and comes back out of the sum', () => {
    expect(reachOf(1e-6) * LY_PER_MPC).toBeCloseTo(1000, 1);
    for (const years of [1e-3, 0.1, 3, 20, 80])
      expect(yearsToReach(reachOf(years)) / years).toBeCloseTo(1, 4);
  });

  it('took as long to us as the redshift says', () => {
    for (const redshift of [0.01, 0.1, 1, 7]) {
      const [mpc, years] = [distanceTo(redshift), lightTravelTime(redshift)];
      expect(distanceAfter(years) / mpc).toBeCloseTo(1, 4);
      expect(billionYearsFrom(mpc) / years).toBeCloseTo(1, 4);
    }
  });

  it('gets to the Moon and the Sun in time', () => {
    expect(flashArrival(384_400)).toBeCloseTo(1.282, 3);
    expect(flashArrival(AU_KM)).toBeCloseTo(499.005, 3);
    expect(answerArrival(384_400)).toBeCloseTo(2.564, 3);
    expect(flashReach(flashArrival(2.5e6 * LIGHT_YEAR_KM))).toBeCloseTo(2.5e6 * LIGHT_YEAR_KM, -14);
    // No jump where the growth of space sets in.
    const [before, after] = [0.999999, 1.000001].map((part) =>
      flashReach(part * flashArrival(0.9999999e6 * LIGHT_YEAR_KM)),
    );
    expect(after / before).toBeCloseTo(1, 4);
  });
});

const courses = [
  ['flash', flash],
  ['radio', tellRadio(TODAY)],
  ['look back', lookBack],
] as const;

describe('the stories', () => {
  it.each(courses)('never go back, and find any place again: %s', (_, course) => {
    let last = course.valueAt(0);
    for (let at = 0.1; at <= course.seconds; at += 0.1) {
      const value = course.valueAt(at);
      expect(value).toBeGreaterThanOrEqual(last);
      last = value;
    }
    for (const stage of course.stages) {
      const place = course.secondsAt(stage.start + (stage.end - stage.start) * 0.3);
      expect(course.stageAt(place).id).toBe(stage.id);
    }
  });

  it('start in real time', () => {
    const [one, two] = [1, 2].map((after) => flash.valueAt(COUNTDOWN + after));
    expect(one).toBeGreaterThan(0.99);
    expect(two - one).toBeLessThan(1.25);
    expect(flash.valueAt(COUNTDOWN)).toBeLessThan(0.03);
  });

  it('end where nothing new can be reached', () => {
    const end = flashReach(flash.valueAt(flash.seconds)) / MPC_KM;
    expect(end / EVENT_HORIZON_MPC).toBeGreaterThan(0.995);
  });
});

describe('messages to the stars', () => {
  it('arrive when the astronomers who sent them said', () => {
    for (const [id, year] of Object.entries(published.messageArrivals)) {
      const { arrives } = messages.find((message) => message.id === id)!;
      expect(Math.abs(arrives - year), id).toBeLessThan(1.6);
    }
  });

  it('have ids of their own, and places as far away as they say', () => {
    expect(new Set(messages.map(({ id }) => id)).size).toBe(messages.length);
    for (const { position, distance, id } of messages) {
      const reach = Math.hypot(...position) / LIGHT_YEAR_KM;
      expect(reach / distance, id).toBeCloseTo(1, 2);
    }
  });
});

describe('who sees the Earth pass in front of the Sun', () => {
  it.each(published.transitWindows)('agrees with the published years: $id', (window) => {
    const star = stars.find(({ id }) => id === window.id)!;
    const found = transitWindow(star, 2021)!;
    // Years from 2021. The paper has slightly other distances and speeds.
    const [from, to] = [found.from - 21, found.to - 21];
    expect(Math.abs(from - window.from)).toBeLessThan(Math.max(10, 0.04 * Math.abs(window.from)));
    expect(Math.abs(to - window.to)).toBeLessThan(Math.max(10, 0.04 * Math.abs(window.to)));
  });

  it('is only a small part of the stars', () => {
    const now = transitWatchers(TODAY).filter(({ from, to }) => from < 27 && to > 27);
    expect(now.length).toBeGreaterThan(1);
    expect(now.length).toBeLessThan(stars.length / 20);
  });
});

describe('what others see', () => {
  it('puts the moments of the Earth in order', () => {
    const past = earthMoments.map((moment) => agoOf(moment, TODAY));
    expect(past).toEqual([...past].sort((a, b) => a - b));
    expect(momentBefore(50, TODAY)!.id).toBe('moon');
    expect(momentBefore(65.2e6, TODAY)!.id).toBe('dinosaurs');
    expect(momentBefore(5e9, TODAY)).toBeNull();
  });

  it('needs a mirror as large as published', () => {
    const { widthMetres, lightYears, mirrorMetres } = published.mirror;
    const mirror = mirrorFor(widthMetres / 1000, lightYears * LIGHT_YEAR_KM) * 1000;
    expect(Math.abs(mirror / mirrorMetres - 1)).toBeLessThan(0.35);
  });

  it('shows half an Earth next to a Sun ten billion times as bright', () => {
    const { lit, apart, outshone } = earthInTheirSky(
      [AU_KM, 0, 0],
      [0, 1, 0],
      32.6156 * LIGHT_YEAR_KM,
    );
    expect(lit).toBeCloseTo(0.5, 6);
    expect(apart).toBeCloseTo(0.1, 3);
    expect(outshone / published.contrastAtQuadrature).toBeGreaterThan(0.6);
    expect(outshone / published.contrastAtQuadrature).toBeLessThan(1.4);
  });
});

describe('the radio bubble', () => {
  it('begins to leave with television', () => {
    expect(broadcasts.map(({ year }) => year)).toEqual(
      broadcasts.map(({ year }) => year).sort((a, b) => a - b),
    );
    expect(soundOf(1980)).toBe(1);
    expect(soundOf(1880)).toBe(0);
  });
});
