# Lives of stars

## The Sun

`build_life.py` writes `src/core/stars/sunLife.json`: age, light, radius and mass of the Sun, from the cloud
that it was born in until it is a cold white dwarf.

```sh
pip install cosmic-popsynth==4.3.6
python tools/life/build_life.py
python tools/life/build_others.py
rm fort.99 # left behind by COSMIC
npm run format
```

The package COSMIC (MIT licence) holds the analytic tracks of Hurley, Pols & Tout 2000. It is only used here, not in the app.
Ages count from the start of steady hydrogen burning.

| Part                        | From                                                                                                                                                                                |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cloud and growing star      | Fall of a cloud of 100,000 molecules/cm³; 0.16 and 0.54 million years of Evans et al. 2009; sizes between those of Kunitomo et al. 2017 and Hosokawa & Omukai 2009, light estimated |
| First 12 million years      | D'Antona & Mazzitelli 1994 at one million years; then light falls with age to the power of -2/3                                                                                     |
| 0 to 8 billion years        | Bahcall, Pinsonneault & Basu 2001, tables of radius and light                                                                                                                       |
| 10 billion years            | Schröder & Smith 2008, table 1                                                                                                                                                      |
| 10.9 and 11.6 billion years | Sackmann, Boothroyd & Kraemer 1993, as quoted by R. Pogge                                                                                                                           |
| Red giant                   | Shape of the Hurley track by the time left, stretched to the tip of Schröder & Smith                                                                                                |
| Helium in the core          | Start of Schröder & Smith, end of Sackmann et al., length of Miller Bertolami 2016, shape of the track                                                                              |
| Second giant, pulses        | Lengths and four pulses of Miller Bertolami, size and light of Schröder & Smith                                                                                                     |
| Bare core                   | Times of Miller Bertolami for 0.528 solar masses                                                                                                                                    |
| White dwarf                 | Cooling ages of Renedo et al. 2010 for 0.525 solar masses, radius by equation 91 of Hurley et al.                                                                                   |

### Choices

- The track gives 3.5 times today's light 567 million years before the tip, and the model of Sackmann et al. 2.75. The
  difference is blended out on the way to the tip, where the two agree within 2%.
- With lengths from another paper the second giant ends 12.310 billion years in. Schröder & Smith have 12.30.
- Estimated: how the pulses rise and fall, 1,500 times today's light where they begin, a greatest heat of 100,000 K, and the
  light between that moment and 170 million years later.
- The giant swallows Mercury 4.3, Venus 1.5 and the Earth 0.5 million years before it is largest (Schröder & Smith). These
  times are in `src/core/stars/sunLife.ts`.

Horizons does not cover any of this. `tests/sunLife.test.ts` checks the record against the model of Schröder & Smith, and
the white dwarf against the measured star 40 Eridani B.

## Three other stars

`build_others.py` writes `redDwarf.json` (0.1 solar masses), `heavyStar.json` (15) and `heaviestStar.json` (40), next to the
one of the Sun and in the same form. Ages count from birth, those
of the two heavy stars from the moment when all their mass is there.

| Part                               | From                                                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Red dwarf                          | Laughlin, Bodenheimer & Adams 1997: light and warmth at five moments                                                    |
| Before that                        | David et al. 2016, two stars 10.8 million years old, joined to that by powers of the age; earlier by the law of Hayashi |
| Birth of the heavy stars           | 300,000 years, Motte et al. 2018; mass, light and size on the way are estimated                                         |
| Its cooling at the end             | Mestel 1952: light falls with time to the power of -7/5, fitted to the last model of that paper                         |
| 15 and 40 Suns, life               | Hurley, Pols & Tout 2000, through COSMIC                                                                                |
| Coolest supergiants                | 3,450 K, type M5 of Levesque et al. 2005. The tracks go to 2,970 K, cooler than any that is seen                        |
| Mass of the 15 before the end      | 13.25 Suns, Ekström et al. 2012, table 2. The older winds of the tracks leave only 9                                    |
| Carbon to silicon                  | Woosley & Janka 2005, table 1 (15 Suns); Hirschi, Meynet & Maeder 2004, table 1 (40 Suns)                               |
| Explosion                          | Bersten, Benvenuto & Hamuy 2011, model of SN 1999em; day 43 from Dessart & Hillier 2006, table 2                        |
| Wreckage                           | Speed from the energy and mass above, then the law of Sedov for one atom per cubic centimetre                           |
| Neutron star                       | 12.33 km, Raaijmakers et al. 2021; warmth from the list of Potekhin et al. 2020                                         |
| Fall into the black hole, its size | Free fall from the last radius, and 2 G M / c²                                                                          |

### Choices

- The paper on red dwarfs does not say when the star is hottest. It follows from the hydrogen that is left and the light it
  has to feed: 6.01 trillion years. The paper has "somewhat more than 6 trillion" for the whole burning.
- Estimated: the hours after the blast breaks through the surface, and the warmth of the neutron star in its first year.
- All of the 40 Suns that are left, 10.8, fall into the black hole. Other models leave 12.8 or 14.0.
- In models, stars of up to 15 Suns always explode and those above 30 seldom do (Sukhbold et al. 2016).

`tests/otherLives.test.ts` checks the lengths of life against Ekström et al. and Hirschi et al., the light against Woosley &
Janka, the size and warmth of the explosion against the spectra of SN 1999em, and the neutron star against those in the sky.
