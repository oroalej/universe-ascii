# Gravitational waves

`build_first_wave.py` writes `src/core/gravity/firstWave.json`: how far apart the two black holes of GW150914 were, how
they circled each other, and the wave that left them, once per G M / c³ (0.36 ms on arrival). It needs `lalsuite` and
takes a few seconds.

```sh
python tools/gravity/build_first_wave.py
```

LALSuite is GPL software. It only runs here, to compute numbers from a published model; none of its code is in this
repository.
