# Nebulae, star clusters, galaxies and pictures of them

Two scripts read the catalogue [OpenNGC](https://github.com/mattiaverga/OpenNGC) by Mattia Verga (CC BY-SA 4.0). They
need Python 3.10 and nothing else. The catalogue comes as a database in the package `pyongc`; version 1.2.2 was used.

```sh
pip download --no-deps pyongc==1.2.2 -d /tmp/ongc && unzip /tmp/ongc/pyongc-*.whl -d /tmp/ongc
python3 tools/cosmos/build_galaxies.py /tmp/ongc/pyongc/ongc.db
python3 tools/cosmos/build_star_clusters.py /tmp/ongc/pyongc/ongc.db
```

## Galaxies

`build_galaxies.py` writes `public/data/cosmos`: 9,984 galaxies with place, width, brightness, outline and type, and their
names. The layout is described in `src/core/cosmos/galaxies.ts`. OpenNGC has directions and redshifts, but no distances.
They come from, in this order:

| Way        | Galaxies | How                                                                                                                  |
| ---------- | -------- | -------------------------------------------------------------------------------------------------------------------- |
| Measured   | 84       | `distances.psv` and `dwarfs.psv`                                                                                     |
| In a group | 903      | Close to a group in `groups.psv` or a cluster in `galaxyClusters.json` in the sky and in speed: the group's distance |
| Redshift   | 8,983    | Speed away from us, in a universe with the numbers of Planck 2020                                                    |

- Galaxies in a cluster fly around each other at up to 1,000 km/s and more. From their redshifts alone, a cluster would
  look like a long finger that points at us. So its members get the cluster's distance, and are spread in depth as widely
  as they are across the sky.
- The Sun's own motion is taken out: against the Local Group (Karachentsev & Makarov 1996) up to 1,500 km/s, against the
  cosmic background (Planck 2020) from 3,000 km/s on, and a mix in between.
- 557 galaxies are left out, because they have no distance, or a redshift that would make them brighter than any real
  galaxy (absolute magnitude −23.3), which means that it is wrong.

Keys in the lists:

| Key          | Source                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------- |
| pietrzynski  | Pietrzyński et al. 2019, Nature 567, 200                                                                              |
| nearest      | [List of nearest galaxies](https://en.wikipedia.org/wiki/List_of_nearest_galaxies), Wikipedia, which names the papers |
| mcquinn      | McQuinn et al. 2016, [arXiv 1606.04120](https://arxiv.org/abs/1606.04120)                                             |
| m104         | McQuinn et al. 2016, [arXiv 1610.03857](https://arxiv.org/abs/1610.03857)                                             |
| m101         | [Pinwheel Galaxy](https://en.wikipedia.org/wiki/Pinwheel_Galaxy), Wikipedia                                           |
| messier      | [Messier object](https://en.wikipedia.org/wiki/Messier_object), Wikipedia                                             |
| wikipedia    | The article of the same name                                                                                          |
| harris       | Harris 1996, AJ 112, 1487, 2010 edition                                                                               |
| `dwarfs.psv` | [Local Group table](https://www.icc.dur.ac.uk/~tt/Lectures/Galaxies/LocalGroup/Back/galaxies.html), Durham University |
| `groups.psv` | [Galaxy groups](https://www.icc.dur.ac.uk/~tt/Lectures/Galaxies/LocalGroup/Back/galaclus.html), R. Powell             |

## Star clusters

`build_star_clusters.py` writes `src/core/cosmos/starClusters.json`: 352 clusters with name, number, direction [degrees],
distance [parsecs], width [arcminutes], and whether it is a ball of old stars. Distances are the parallaxes in OpenNGC, or
those in `globulars.psv`. Clusters with less than 0.15 milliarcseconds are left out, because that is mostly error.

## Pictures

`build_pictures.py` takes pictures of the Webb telescope from [esawebb.org](https://esawebb.org) (ESA/Webb,
[CC BY 4.0](https://esawebb.org/copyright/)). It needs Pillow and NumPy. Save the size "Large JPEG" of each as
`<name>.jpg` in a folder, and pass the folder:

| Place               | Picture                                                                                |
| ------------------- | -------------------------------------------------------------------------------------- |
| Pillars of Creation | [pillarsofcreation_composite](https://esawebb.org/images/pillarsofcreation_composite/) |
| Tarantula Nebula    | [weic2212a](https://esawebb.org/images/weic2212a/)                                     |
| Crab Nebula         | [weic2326a](https://esawebb.org/images/weic2326a/)                                     |
| Cassiopeia A        | [weic2330a](https://esawebb.org/images/weic2330a/)                                     |
| Ring Nebula         | [weic2320b](https://esawebb.org/images/weic2320b/)                                     |
| Butterfly Nebula    | [weic2517d](https://esawebb.org/images/weic2517d/)                                     |
| Phantom Galaxy      | [weic2403c](https://esawebb.org/images/weic2403c/)                                     |
| NGC 1300            | [weic2403e](https://esawebb.org/images/weic2403e/)                                     |

It reads the place, scale and turn on the sky from the tags in each file (Astronomy Visualization Metadata), takes the
stars out, turns north up, fades the edges, and writes `public/data/cosmos/pictures` and `src/core/cosmos/pictures.json`.
Bright stars with spikes are listed in the script by hand. Every credit has to be shown word for word, as in the Info panel.

Left out, because they show a small part only and did not blend with the rest: Orion, Horsehead, Helix and the Whirlpool
Galaxy. The picture of M83 has no place on the sky in its file.

Which way NGC 5194, NGC 628 and NGC 1300 wind was measured on these pictures: with the tilt taken out, the dust follows a
spiral of the one sense two to three times more closely than one of the other.

## Lists without a script

They were typed in, or read page by page, in December 2026. All are in `src/core/cosmos`.

| File                  | Rows | Columns                                                                           | From                                                                                                                                                                                                                                         |
| --------------------- | ---- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `galaxyClusters.json` | 9    | name, direction [degrees], distance [Mpc], redshift against the cosmic background | [Atlas of the Universe](https://www.icc.dur.ac.uk/~tt/Lectures/Galaxies/LocalGroup/Back/nearsc.html) of R. Powell. Fornax: NGC 1399 in OpenNGC. Distances of Virgo and Fornax: Blakeslee et al. 2009, ApJ 694, 556; others from the redshift |
| `superclusters.json`  | 44   | name, direction [degrees], distance [millions of light-years], rich clusters      | [Atlas of the Universe](https://www.icc.dur.ac.uk/~tt/Lectures/Galaxies/LocalGroup/Back/superc.html) of R. Powell, after Zucca et al. 1993                                                                                                   |
| `quasars.json`        | 470  | direction [degrees], redshift                                                     | Véron-Cetty & Véron 1998, table `veronqsos.data` of the [German Virtual Observatory](https://dc.g-vo.org)                                                                                                                                    |
| `nebulae.ts`          | 18   | place, size, facts                                                                | Named with each nebula                                                                                                                                                                                                                       |
| `galaxyLooks.ts`      | 32   | tilt, winding and rings of galaxies                                               | Named with each galaxy                                                                                                                                                                                                                       |
| `landmarks.ts`        | 9    | a void, quasars, first galaxies                                                   | Named with each of them                                                                                                                                                                                                                      |
