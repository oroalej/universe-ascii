# Bright stars for the story of our light

`src/core/reach/brightStars.json` lists the well-known stars that are beyond the map of nearby stars: name, right ascension and
declination in degrees (J2000), light-years, and magnitude, sorted by distance.

```sh
mkdir /tmp/hoshi && cd /tmp/hoshi
npm pack @johnmorrisdotca/hoshi-stars && tar xzf *.tgz
cd -
node tools/reach/build_bright_stars.mjs /tmp/hoshi/package
npm run format
```

- **Names, places, magnitudes:** the package hoshi-stars (MIT). The script only reads its table as text.
- **Distances:** `bright-stars.psv`, copied by hand from Wikipedia, List of brightest stars, in December 2026. Most go back to
  the Hipparcos satellite. Those of far and bright stars such as Deneb or Betelgeuse are uncertain by a tenth or more.
