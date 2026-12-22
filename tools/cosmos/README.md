# Nebulae, star clusters, galaxies and pictures of them

Two scripts read the catalogue [OpenNGC](https://github.com/mattiaverga/OpenNGC) by Mattia Verga (CC BY-SA 4.0). They
need Python 3.10 and nothing else. The catalogue comes as a database in the package `pyongc`; version 1.2.2 was used.

```sh
pip download --no-deps pyongc==1.2.2 -d /tmp/ongc && unzip /tmp/ongc/pyongc-*.whl -d /tmp/ongc
python3 tools/cosmos/build_galaxies.py /tmp/ongc/pyongc/ongc.db
python3 tools/cosmos/build_star_clusters.py /tmp/ongc/pyongc/ongc.db
```

## Galaxies

`build_galaxies.py` writes `public/data/cosmos`: 9,986 galaxies with place, width, brightness, outline and type, and their
names. The layout is described in `src/core/cosmos/galaxies.ts`. Two ring galaxies that OpenNGC does not list come from
`rings.psv`. OpenNGC has directions and redshifts, but no distances.
They come from, in this order:

| Way        | Galaxies | How                                                                                                                  |
| ---------- | -------- | -------------------------------------------------------------------------------------------------------------------- |
| Measured   | 87       | `distances.psv` and `dwarfs.psv`                                                                                     |
| In a group | 903      | Close to a group in `groups.psv` or a cluster in `galaxyClusters.json` in the sky and in speed: the group's distance |
| Redshift   | 8,996    | Speed away from us, in a universe with the numbers of Planck 2020                                                    |

- Galaxies in a cluster fly around each other at up to 1,000 km/s and more. From their redshifts alone, a cluster would
  look like a long finger that points at us. So its members get the cluster's distance, and are spread in depth as widely
  as they are across the sky.
- The Sun's own motion is taken out: against the Local Group (Karachentsev & Makarov 1996) up to 1,500 km/s, against the
  cosmic background (Planck 2020) from 3,000 km/s on, and a mix in between.
- 557 galaxies are left out, because they have no distance, or a redshift that would make them brighter than any real
  galaxy (absolute magnitude −23.3), which means that it is wrong.

Keys in the lists:

| Key          | Source                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| pietrzynski  | Pietrzyński et al. 2019, Nature 567, 200                                                                                                                                                                                                                                                                                                                                                                     |
| nearest      | [List of nearest galaxies](https://en.wikipedia.org/wiki/List_of_nearest_galaxies), Wikipedia, which names the papers                                                                                                                                                                                                                                                                                        |
| mcquinn      | McQuinn et al. 2016, [arXiv 1606.04120](https://arxiv.org/abs/1606.04120)                                                                                                                                                                                                                                                                                                                                    |
| m104         | McQuinn et al. 2016, [arXiv 1610.03857](https://arxiv.org/abs/1610.03857)                                                                                                                                                                                                                                                                                                                                    |
| m101         | [Pinwheel Galaxy](https://en.wikipedia.org/wiki/Pinwheel_Galaxy), Wikipedia                                                                                                                                                                                                                                                                                                                                  |
| antennae     | Schweizer et al. 2008, AJ 136, 1482                                                                                                                                                                                                                                                                                                                                                                          |
| messier      | [Messier object](https://en.wikipedia.org/wiki/Messier_object), Wikipedia                                                                                                                                                                                                                                                                                                                                    |
| wikipedia    | The article of the same name                                                                                                                                                                                                                                                                                                                                                                                 |
| harris       | Harris 1996, AJ 112, 1487, 2010 edition                                                                                                                                                                                                                                                                                                                                                                      |
| `dwarfs.psv` | [Local Group table](https://www.icc.dur.ac.uk/~tt/Lectures/Galaxies/LocalGroup/Back/galaxies.html), Durham University                                                                                                                                                                                                                                                                                        |
| `rings.psv`  | Cartwheel: place, redshift, magnitude and width from its article on [Wikipedia](https://en.wikipedia.org/wiki/Cartwheel_Galaxy), after NED and RC3; outline measured on its picture. Hoag's Object: place and redshift from [Wikipedia](https://en.wikipedia.org/wiki/Hoag%27s_Object), after NED; width, tilt and brightness from Finkelman et al. 2011, [arXiv 1108.3079](https://arxiv.org/abs/1108.3079) |
| `groups.psv` | [Galaxy groups](https://www.icc.dur.ac.uk/~tt/Lectures/Galaxies/LocalGroup/Back/galaclus.html), R. Powell                                                                                                                                                                                                                                                                                                    |

## Star clusters

`build_star_clusters.py` writes `src/core/cosmos/starClusters.json`: 352 clusters with name, number, direction [degrees],
distance [parsecs], width [arcminutes], and whether it is a ball of old stars. Distances are the parallaxes in OpenNGC, or
those in `globulars.psv`. Clusters with less than 0.15 milliarcseconds are left out, because that is mostly error.

## Pictures

`build_pictures.py` takes pictures of [ESA/Webb](https://esawebb.org/copyright/),
[ESA/Hubble](https://esahubble.org/copyright/), [ESO](https://www.eso.org/public/outreach/copyright/) and
[NOIRLab](https://noirlab.edu/public/copyright/), all CC BY 4.0. It needs Pillow and NumPy. Save the size "Large JPEG" of
each as `<name>.jpg` in a folder, and pass the folder. Names of places after it build only those:

```sh
python3 tools/cosmos/build_pictures.py /tmp/pictures orion ngc-4594
```

| Place                    | Picture                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------- |
| Pillars of Creation      | [pillarsofcreation_composite](https://esawebb.org/images/pillarsofcreation_composite/) |
| Tarantula Nebula         | [weic2212a](https://esawebb.org/images/weic2212a/)                                     |
| Crab Nebula              | [weic2326a](https://esawebb.org/images/weic2326a/)                                     |
| Cassiopeia A             | [weic2330a](https://esawebb.org/images/weic2330a/)                                     |
| Ring Nebula              | [weic2320b](https://esawebb.org/images/weic2320b/)                                     |
| Butterfly Nebula         | [weic2517d](https://esawebb.org/images/weic2517d/)                                     |
| Southern Ring Nebula     | [weic2207b](https://esawebb.org/images/weic2207b/)                                     |
| Orion Nebula             | [heic0601a](https://esahubble.org/images/heic0601a/)                                   |
| Horsehead Nebula         | [eso0202a](https://www.eso.org/public/images/eso0202a/)                                |
| Helix Nebula             | [eso0907a](https://www.eso.org/public/images/eso0907a/)                                |
| Eagle Nebula             | [eso0926a](https://www.eso.org/public/images/eso0926a/)                                |
| Lagoon Nebula            | [eso0936a](https://www.eso.org/public/images/eso0936a/)                                |
| Trifid Nebula            | [eso0930a](https://www.eso.org/public/images/eso0930a/)                                |
| Carina Nebula            | [eso1250a](https://www.eso.org/public/images/eso1250a/)                                |
| Omega Nebula             | [eso0925a](https://www.eso.org/public/images/eso0925a/)                                |
| Flame Nebula             | [eso0949a](https://www.eso.org/public/images/eso0949a/)                                |
| Thor’s Helmet            | [eso1238a](https://www.eso.org/public/images/eso1238a/)                                |
| Rosette Nebula           | [noirlab2424a](https://noirlab.edu/public/images/noirlab2424a/)                        |
| North America Nebula     | [noao-n7000mosblock](https://noirlab.edu/public/images/noao-n7000mosblock/)            |
| Veil Nebula              | [noao1209a](https://noirlab.edu/public/images/noao1209a/)                              |
| Bubble Nebula            | [heic1608a](https://esahubble.org/images/heic1608a/)                                   |
| Cat’s Eye Nebula         | [heic0414a](https://esahubble.org/images/heic0414a/)                                   |
| Ant Nebula               | [heic0101a](https://esahubble.org/images/heic0101a/)                                   |
| Hourglass Nebula         | [opo9607a](https://esahubble.org/images/opo9607a/)                                     |
| Saturn Nebula            | [eso1731a](https://www.eso.org/public/images/eso1731a/)                                |
| Dumbbell Nebula          | [eso9846a](https://www.eso.org/public/images/eso9846a/)                                |
| Andromeda Galaxy         | [noao0001a](https://noirlab.edu/public/images/noao0001a/)                              |
| Sculptor Galaxy          | [eso0902a](https://www.eso.org/public/images/eso0902a/)                                |
| Triangulum Galaxy        | [eso1424a](https://www.eso.org/public/images/eso1424a/)                                |
| Phantom Galaxy           | [weic2403c](https://esawebb.org/images/weic2403c/)                                     |
| NGC 1232                 | [eso9845d](https://www.eso.org/public/images/eso9845d/)                                |
| NGC 1300                 | [opo0501a](https://esahubble.org/images/opo0501a/)                                     |
| Great Barred Spiral      | [iotw2127a](https://noirlab.edu/public/images/iotw2127a/)                              |
| Bode's Galaxy            | [heic0710a](https://esahubble.org/images/heic0710a/)                                   |
| Cigar Galaxy             | [heic0604a](https://esahubble.org/images/heic0604a/)                                   |
| Antennae Galaxies        | [heic0615a](https://esahubble.org/images/heic0615a/)                                   |
| M106                     | [heic1302a](https://esahubble.org/images/heic1302a/)                                   |
| Needle Galaxy            | [eso0525a](https://www.eso.org/public/images/eso0525a/)                                |
| Sombrero Galaxy          | [opo0328a](https://esahubble.org/images/opo0328a/)                                     |
| Black Eye Galaxy         | [opo0404a](https://esahubble.org/images/opo0404a/)                                     |
| Centaurus A              | [eso0903a](https://www.eso.org/public/images/eso0903a/)                                |
| Whirlpool Galaxy         | [heic0506a](https://esahubble.org/images/heic0506a/)                                   |
| NGC 5195                 | [heic0506a](https://esahubble.org/images/heic0506a/)                                   |
| Southern Pinwheel Galaxy | [eso0825a](https://www.eso.org/public/images/eso0825a/)                                |
| Pinwheel Galaxy          | [heic0602a](https://esahubble.org/images/heic0602a/)                                   |
| NGC 6744                 | [eso1118a](https://www.eso.org/public/images/eso1118a/)                                |
| Cartwheel Galaxy         | [weic2211a](https://esawebb.org/images/weic2211a/)                                     |
| Hoag's Object            | [opo0221a](https://esahubble.org/images/opo0221a/)                                     |

It reads the place, scale and turn on the sky from the tags in each file (Astronomy Visualization Metadata), takes the
stars out, raises the contrast so that it shows in characters, turns north up, fades the edges, and writes `public/data/cosmos/pictures` and `src/core/cosmos/pictures.json`.
Bright stars with spikes are listed in the script by hand. Every credit has to be shown word for word, as on the card.

The scale in the file of the Carina Nebula has the wrong sign, so only its size is used.

A galaxy that shows its disc gets its picture laid on that disc. One that we see from its side, or that has no disc,
gets it in the plane of our sky, and the drawn model takes over when you fly around it.

Left out: the Webb pictures of Orion, the Horsehead, the Helix and the Whirlpool Galaxy, because they show a small part
only, and the Eskimo Nebula, whose picture is no longer online.

Which way the arms wind was read from these pictures. For NGC 5194, NGC 628 and NGC 1300 it was measured as well: with
the tilt taken out, the dust follows a spiral of the one sense two to three times more closely than one of the other.
Where no paper names the near side, it follows from the winding and from the side that moves away from us, because the
arms trail.

## Lists without a script

They were typed in, or read page by page, in December 2026. All are in `src/core/cosmos`.

| File                  | Rows | Columns                                                                           | From                                                                                                                                                                                                                                         |
| --------------------- | ---- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `galaxyClusters.json` | 9    | name, direction [degrees], distance [Mpc], redshift against the cosmic background | [Atlas of the Universe](https://www.icc.dur.ac.uk/~tt/Lectures/Galaxies/LocalGroup/Back/nearsc.html) of R. Powell. Fornax: NGC 1399 in OpenNGC. Distances of Virgo and Fornax: Blakeslee et al. 2009, ApJ 694, 556; others from the redshift |
| `superclusters.json`  | 44   | name, direction [degrees], distance [millions of light-years], rich clusters      | [Atlas of the Universe](https://www.icc.dur.ac.uk/~tt/Lectures/Galaxies/LocalGroup/Back/superc.html) of R. Powell, after Zucca et al. 1993                                                                                                   |
| `quasars.json`        | 470  | direction [degrees], redshift                                                     | Véron-Cetty & Véron 1998, table `veronqsos.data` of the [German Virtual Observatory](https://dc.g-vo.org)                                                                                                                                    |
| `nebulae.ts`          | 26   | place, size, facts                                                                | Named with each nebula                                                                                                                                                                                                                       |
| `galaxyLooks.ts`      | 29   | tilt, winding and rings of galaxies                                               | Named with each galaxy                                                                                                                                                                                                                       |
| `landmarks.ts`        | 9    | a void, quasars, first galaxies                                                   | Named with each of them                                                                                                                                                                                                                      |
