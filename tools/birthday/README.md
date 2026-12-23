# Your birthday in space

`build_birthday.py` writes two files:

- `src/core/birthday/constellations.json`: the borders and names of the 88 constellations.
- `public/data/birthday/cities.json`: 6,301 cities with their country, place and time zone. The app loads them when
  somebody opens the story.

## Sources

- **Borders:** Roman 1987, "Identification of a constellation from a position", PASP 99, 695 (CDS VI/42): 357 lines of
  constant declination for the equinox of 1875, after the borders of Delporte 1930. The file comes with
  [astropy](https://www.astropy.org) (BSD licence). It spells three names wrong, which the script corrects.
- **Cities:** [GeoNames](https://www.geonames.org), CC BY 4.0, from the PyPI package `geonamescache` 3.0.2. All cities
  with at least 100,000 people are in, and the largest one of each country and of each time zone.

## Rebuild

```sh
mkdir -p /tmp/ax /tmp/geo
pip download astropy geonamescache==3.0.2 --no-deps -d /tmp/wheels
unzip -q /tmp/wheels/astropy-*.whl 'astropy/coordinates/data/constellation*' -d /tmp/ax
unzip -q /tmp/wheels/geonamescache-*.whl -d /tmp/geo
python3 -I tools/birthday/build_birthday.py /tmp/ax/astropy/coordinates/data /tmp/geo/geonamescache/data
npx prettier --write src/core/birthday/constellations.json
```

## How the rest is worked out

Everything else is computed in the browser, in `src/core/birthday`:

- `sky.ts`, `moonPhase.ts`, `horizon.ts` and `eclipses.ts`: where everything stood, from the positions of JPL. Tests
  compare it with JPL Horizons (`tests/fixtures/horizons-birthday.json`) and with published phases and eclipses.
- `journeys.ts`: the distances. The Earth's speed is summed up 96 times a year, once for each frame of reference.
- `localTime.ts`: from local time to UTC, with the time zones that the browser knows.
- `ages.ts`, `birthdayStar.ts` and `milestones.ts`: ages on other planets, the star of the day, and what happened when.
- `story.ts`: the stages and what the clock shows in each.
