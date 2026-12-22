# Auroras

`build_aurora.py` writes `public/data/aurora`:

- `magnetic.bin`: which direction each place on the Earth has on magnetic axes (AACGM-v2, at a height of 110 km),
  every 5 degrees and every 25 years from 1800 to 2025.
- `kp.bin`: the magnetic activity (Kp, in thirds) for every three hours since October 1957.
- `index.json`: sizes, dates, and the first terms of the Earth's field, which magnetic local time needs.

```sh
pip install aacgmv2==2.7.1 numpy
python tools/aurora/build_aurora.py SW-All.txt
```

`SW-All.txt` is CelesTrak's file from https://celestrak.org/SpaceData/. The version used here came with the PyPI
package `spaceweather` 0.4.2 and has measured values until 20 July 2025. A newer file extends the record; the
app needs no change. The Kp values are from GFZ Potsdam (Matzka et al. 2021, doi 10.5880/Kp.0001, CC BY 4.0).
