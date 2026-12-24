"""Star streams around the Milky Way, for src/core/galaxy/starStreams.json.

    python tools/galaxy/build_streams.py <folder of galstreams 1.2.1>

galstreams (Mateu 2023, MNRAS 520, 5225, BSD-3-Clause) is unpacked from its archive on PyPI and only
read as data. Every stream is thinned to a few places, on galactic axes around the centre, in kpc.
Streams whose distance is not measured along their length are left out.
"""

import csv
import io
import json
import math
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'src/core/galaxy/starStreams.json'
# Distance of the Sun from the centre: src/core/physics/galacticOrbit.ts.
SUN_KPC = 8.275
# The Sun's own way through the Galaxy, km/s: src/core/physics/solarMotion.ts.
SUN_SPEED = (11.1, 245.8, 7.8)
KMS_PER_MOTION = 4.740470463
ICRF_TO_GALACTIC = (
    (-0.0548755604, -0.8734370902, -0.4838350155),
    (0.4941094279, -0.4448296300, 0.7469822445),
    (-0.8676661490, -0.1980763734, 0.4559837762),
)
MOST_PLACES = 24
DEGREES_PER_PLACE = 4

# Tracks without one that the package prefers, or whose preferred one has no distances along it.
INSTEAD = {'Jhelum-I21', 'M5-I21', 'NGC6101-I21'}
# In the place of a track that takes one over the parallax as the distance, and swings from 3 to 6 kpc.
INSTEAD |= {'Gjoll-I21', 'NGC3201-I21'}
ROUGH = {'NGC3201-P21'}
# The distances of these come from a model of their orbit or speed, or are one value for the whole arc.
MODELS = {'M5-G19', '20.0-1-M18', 'Corvus-M18', 'Aquarius-W11'}
# One distance for the whole arc in the package. Measured since, at the first and the last place [kpc]:
# Phoenix from Li et al. 2022, ApJ 928, 30, table 1; the others from RR Lyrae stars, arXiv 2604.10844.
DISTANCES = {
    'Elqui-S19': (45.74, 57.46),
    'Indus-S19': (15.12, 13.62),
    'Phoenix-S19': (18.31, 17.54),
    'Turranburra-S19': (23.63, 30.37),
}
# Drawn from the table below.
OWN = {'Sagittarius-A20'}

# The main stream of the Sagittarius dwarf galaxy, from its RR Lyrae stars: distance [kpc] at each
# angle along it [degrees, Belokurov et al. 2014]. Hernitschek et al. 2017, ApJ 850, 96, tables 4 and
# 5; from 275 to 355 degrees Ramos et al. 2020, A&A 638, A104. Its places are given for a Sun at `sun`.
SAGITTARIUS = json.loads((Path(__file__).parent / 'sagittarius_stream.json').read_text())


def table(path: Path) -> list[dict[str, str]]:
    lines = [line for line in path.read_text().splitlines() if not line.startswith('#')]
    return list(csv.DictReader(io.StringIO('\n'.join(lines))))


def turned(vector) -> list[float]:
    return [sum(row[i] * vector[i] for i in range(3)) for row in ICRF_TO_GALACTIC]


def dot(a, b) -> float:
    return sum(x * y for x, y in zip(a, b))


def place_and_speed(row: dict[str, str], known_away: bool):
    """Where a point of a track is, how it moves around the Galaxy, and the line of sight to it."""
    a, d = math.radians(float(row['ra'])), math.radians(float(row['dec']))
    toward = (math.cos(d) * math.cos(a), math.cos(d) * math.sin(a), math.sin(d))
    east = (-math.sin(a), math.cos(a), 0)
    north = (-math.sin(d) * math.cos(a), -math.sin(d) * math.sin(a), math.cos(d))
    distance = float(row['distance'])
    across = [KMS_PER_MOTION * distance * float(row[key] or 0) for key in ('pm_ra_cosdec', 'pm_dec')]
    away = float(row['radial_velocity'] or 0)
    speed = turned([away * t + across[0] * e + across[1] * n for t, e, n in zip(toward, east, north)])
    speed = [v + s for v, s in zip(speed, SUN_SPEED)]
    sight = turned(toward)
    if not known_away:
        along = dot(speed, sight)
        speed = [v - along * s for v, s in zip(speed, sight)]
    x, y, z = (distance * s for s in sight)
    return [x - SUN_KPC, y, z], speed, sight


def thinned(places: list, count: int) -> list[int]:
    """Indices of places that are spread evenly along a track."""
    lengths = [0.0]
    for a, b in zip(places, places[1:]):
        lengths.append(lengths[-1] + math.dist(a, b))
    wanted = [lengths[-1] * k / (count - 1) for k in range(count)]
    return [min(range(len(lengths)), key=lambda i: abs(lengths[i] - at)) for at in wanted]


def flow(points: list, chosen: list[int], known_away: bool) -> int:
    """Speed of the stars along the track, km/s: negative from its last place to its first."""
    speeds = []
    for a, b in zip(chosen, chosen[1:]):
        way = [q - p for p, q in zip(points[a][0], points[b][0])]
        _, speed, sight = points[(a + b) // 2]
        if not known_away:
            along = dot(way, sight)
            way = [w - along * s for w, s in zip(way, sight)]
        speeds.append(dot(speed, way) / (math.hypot(*way) or 1))
    return round(sum(speeds) / len(speeds))


def main(folder: Path) -> None:
    streams = []
    for line in (folder / 'lib/master_log.txt').read_text().splitlines():
        if not line.strip() or line.strip().startswith('#'):
            continue
        kind, preferred, track, name, reference, _, _, _, width, *_ = line.split()
        if track in MODELS | ROUGH | OWN or not (int(preferred) or track in INSTEAD):
            continue
        path = folder / f'tracks/track.{kind}.{name}.{reference}'
        summary = table(Path(f'{path}.summary.ecsv'))[0]
        rows = table(Path(f'{path}.ecsv'))
        if track in DISTANCES:
            start, end = DISTANCES[track]
            for i, row in enumerate(rows):
                row['distance'] = str(start + (end - start) * i / (len(rows) - 1))
        if len({round(float(row['distance']), 3) for row in rows}) == 1:
            continue
        flags = summary['InfoFlags']
        known_across, known_away = flags[2] == '1', flags[3] == '1'
        points = [place_and_speed(row, known_away) for row in rows]
        first, middle, last = (points[i][2] for i in (0, len(points) // 2, -1))
        angle = sum(math.degrees(math.acos(min(1, dot(a, b)))) for a, b in ((first, middle), (middle, last)))
        chosen = thinned([p for p, _, _ in points], max(5, min(MOST_PLACES, round(angle / DEGREES_PER_PLACE))))
        degrees = float(width)
        if degrees == -1:
            degrees = float(summary['width_phi2'])
        distance = sum(float(row['distance']) for row in rows) / len(rows)
        streams.append(
            {
                'name': name.replace('_', ' '),
                'track': track,
                'width': round(math.radians(degrees) * distance, 3) if degrees > 0 else None,
                'speed': flow(points, chosen, known_away) if known_across else None,
                'places': [[round(value, 2) for value in points[i][0]] for i in chosen],
            }
        )
    streams.sort(key=lambda stream: stream['name'].lower())
    shift = SAGITTARIUS.pop('sun') - SUN_KPC
    SAGITTARIUS['places'] = [[round(x + shift, 2), y, z] for x, y, z in SAGITTARIUS['places']]
    streams.insert(0, SAGITTARIUS)
    rows = ',\n'.join('  ' + json.dumps(stream) for stream in streams)
    OUT.write_text(f'[\n{rows}\n]\n')
    print(len(streams), 'streams')
    for stream in streams:
        print(stream['name'], stream['track'], stream['width'], stream['speed'], len(stream['places']))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
