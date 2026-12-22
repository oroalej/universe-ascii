# Solar wind

`python build_wind.py` turns the tables in `omni` into `src/core/physics/solarWindRecord.json`.

The tables come from NASA's OMNI 2 archive (King & Papitashvili 2005, JGR 110, A02104), read on 22 December 2026
through [OMNIWeb](https://omniweb.gsfc.nasa.gov/form/dx1.html):

- `pressure-yearly.txt`: average pressure of the solar wind for every year since 1964, nPa. 2026 runs to 15 December.
- `*-hourly.txt`: every hour from 21 October to 16 November 2026, one turn of the Sun as seen from the Earth. Pressure in
  nPa, north-south magnetic field in nT (GSM), and the direction the wind blows to in degrees (longitude towards the
  side the Earth comes from, latitude towards the north). Each line starts with the day of the year.
- `daily-averages.txt`: the archive's own averages of those days. The script checks the hours against them.

To use another stretch, replace the hourly and daily tables, and `START` and `FIRST_DAY` in the script.
