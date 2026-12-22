# Life of the Sun

`build_life.py` writes `src/core/stars/sunLife.json`: age, light, radius and mass of the Sun, from one million years after
its birth until it is a cold white dwarf.

```sh
pip install cosmic-popsynth==4.3.6
python tools/life/build_life.py
```

The package COSMIC (MIT licence) holds the analytic tracks of Hurley, Pols & Tout 2000. It is only used here, not in the app.
Ages count from the start of steady hydrogen burning.

| Part                        | From                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------ |
| First 12 million years      | D'Antona & Mazzitelli 1994 at one million years; then light falls with age to the power of -2/3        |
| 0 to 8 billion years        | Bahcall, Pinsonneault & Basu 2001, tables of radius and light                                          |
| 10 billion years            | Schröder & Smith 2008, table 1                                                                         |
| 10.9 and 11.6 billion years | Sackmann, Boothroyd & Kraemer 1993, as quoted by R. Pogge                                              |
| Red giant                   | Shape of the Hurley track by the time left, stretched to the tip of Schröder & Smith                   |
| Helium in the core          | Start of Schröder & Smith, end of Sackmann et al., length of Miller Bertolami 2016, shape of the track |
| Second giant, pulses        | Lengths and four pulses of Miller Bertolami, size and light of Schröder & Smith                        |
| Bare core                   | Times of Miller Bertolami for 0.528 solar masses                                                       |
| White dwarf                 | Cooling ages of Renedo et al. 2010 for 0.525 solar masses, radius by equation 91 of Hurley et al.      |

## Choices

- The track gives 3.5 times today's light 567 million years before the tip, and the model of Sackmann et al. 2.75. The
  difference is blended out on the way to the tip, where the two agree within 2%.
- With lengths from another paper the second giant ends 12.310 billion years in. Schröder & Smith have 12.30.
- Estimated: how the pulses rise and fall, 1,500 times today's light where they begin, a greatest heat of 100,000 K, and the
  light between that moment and 170 million years later.
- The giant swallows Mercury 4.3, Venus 1.5 and the Earth 0.5 million years before it is largest (Schröder & Smith). These
  times are in `src/core/stars/sunLife.ts`.

Horizons does not cover any of this. `tests/sunLife.test.ts` checks the record against the model of Schröder & Smith, and
the white dwarf against the measured star 40 Eridani B.
