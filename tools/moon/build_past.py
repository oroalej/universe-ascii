"""Draws where the dark seas of the Moon are, and when their lava came.

    python3 tools/moon/build_past.py

Reads public/data/textures/moon.webp and writes moon-past.webp next to it: red is the share of the ground under
lava, green when it came, from 1.1 (0) to 4.05 (255) billion years ago.

The seas are where today's map is dark. How old the lava of each may be comes from crater counts: Hiesinger et al.
2011, GSA Special Paper 477. In which order each sea filled up is an example: from its middle outwards, most of it
early on.
"""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_opening, distance_transform_edt, gaussian_filter, label

TEXTURES = Path(__file__).parents[2] / "public/data/textures"
WIDE, HIGH = 1024, 512
# Latitude, longitude east, and the oldest and youngest lava, billions of years.
SEAS = {
    "Procellarum": (18, -57, 3.93, 1.2),
    "Procellarum south": (-5, -45, 3.93, 1.6),
    "Imbrium": (33, -16, 3.57, 2.01),
    "Serenitatis": (28, 17, 3.81, 2.44),
    "Tranquillitatis": (8, 31, 4.0, 3.39),
    "Crisium": (17, 59, 3.61, 2.71),
    "Marginis": (13, 86, 3.88, 3.38),
    "Smythii": (-1, 87, 3.48, 3.14),
    "Australe": (-39, 93, 3.91, 3.08),
}
# For the seas whose numbers were not at hand: most lava came in this time.
USUAL = (3.8, 3.3)
OTHERS = {
    "Humorum": (-24, -39), "Nubium": (-21, -17), "Cognitum": (-10, -23), "Fecunditatis": (-8, 51),
    "Nectaris": (-15, 35), "Frigoris": (56, 1), "Frigoris west": (55, -35), "Vaporum": (13, 4), "Humboldtianum": (57, 81),
    "Moscoviense": (27, 148), "Orientale": (-20, -95), "Ingenii": (-34, 163), "Tsiolkovskiy": (-20, 129),
}
# Dark for another reason, or too far from any sea: kept as they are.
FAR_SIDE = {"Moscoviense": 8, "Ingenii": 7, "Tsiolkovskiy": 4, "Orientale": 9, "Australe": 17, "Humboldtianum": 7, "Smythii": 8}


def way(latitude, east):
    latitude, east = np.radians(latitude), np.radians(east)
    return np.array([np.cos(latitude) * np.cos(east), np.cos(latitude) * np.sin(east), np.sin(latitude)])


def main():
    picture = Image.open(TEXTURES / "moon.webp").convert("L").resize((WIDE, HIGH), Image.LANCZOS)
    light = np.asarray(picture, float) / 255
    east = ((np.arange(WIDE) + 0.5) / WIDE - 0.5) * 360
    north = (0.5 - (np.arange(HIGH) + 0.5) / HIGH) * 180
    east, north = np.meshgrid(east, north)
    ground = np.moveaxis(way(north, east), 0, -1)

    smooth = gaussian_filter(light, 2.2, mode=("nearest", "wrap"))
    limit = np.median(light) - 0.14
    dark = smooth < limit
    places = {**{name: values[:2] for name, values in SEAS.items()}, **OTHERS}
    allowed = (np.abs(east) < 88) & (north > -46) & (north < 66)
    for name, reach in FAR_SIDE.items():
        allowed |= ground @ way(*places[name]) > np.cos(np.radians(reach))
    dark = binary_opening(dark & allowed, iterations=2)
    regions, many = label(dark)
    sizes = np.bincount(regions.ravel())
    dark &= sizes[regions] > 90
    share = gaussian_filter(dark.astype(float), 1.6, mode=("nearest", "wrap"))

    names = list(places)
    rng = np.random.default_rng(20261223)
    hills = lambda wide: gaussian_filter(rng.standard_normal((HIGH, WIDE)), wide, mode=("nearest", "wrap"))
    # Borders between two seas that run into each other wind about.
    sway = np.stack([hills(9) for _ in range(3)], -1)
    near = np.argmax(np.stack([(ground + 2.6 * sway) @ way(*places[name]) for name in names]), 0)
    # Deep places fill first: far from the shore stands for deep.
    deep = distance_transform_edt(dark)
    patches = hills(11)
    patches = (patches - patches.min()) / np.ptp(patches)
    age = np.zeros_like(light)
    for index, name in enumerate(names):
        here = near == index
        oldest, youngest = SEAS[name][2:] if name in SEAS else USUAL
        most = deep[here & dark].max() if (here & dark).any() else 1
        order = 0.5 * (1 - np.minimum(1, deep / most)) + 0.5 * patches
        if "Procellarum" in name or name == "Imbrium":
            # The youngest lava lies in the west.
            order = 0.55 * order + 0.45 * np.clip((-east - 5) / 60, 0, 1)
        ranks = order[here & dark]
        if ranks.size == 0:
            continue
        rank = np.searchsorted(np.sort(ranks), order[here]) / ranks.size
        age[here] = oldest - (oldest - youngest) * rank**2.6
    # Beyond the shore, the age of the nearest lava, so that edges stay clean.
    nearest = distance_transform_edt(~dark, return_distances=False, return_indices=True)
    age = gaussian_filter(age[tuple(nearest)], 2.5, mode=("nearest", "wrap"))
    print(f"{100 * np.average(share, weights=np.cos(np.radians(north))):.1f}% under lava")
    out = np.stack([share, np.clip((age - 1.1) / 2.95, 0, 1), np.zeros_like(share)], -1)
    file = TEXTURES / "moon-past.webp"
    Image.fromarray((out * 255).round().astype(np.uint8)).save(file, lossless=True, quality=100, method=6)
    print(f"{file.stat().st_size / 1e3:.0f} kB")


main()
