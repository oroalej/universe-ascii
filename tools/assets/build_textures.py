"""Shrink surface maps to compact WebP files.

All maps are equirectangular with longitude 0 in the middle and north up.
"""

import sys
from pathlib import Path

from PIL import Image

SIZE = (512, 256)
MAPS = ("moon mercury mars phobos deimos jupiter saturn uranus neptune io europa ganymede callisto mimas "
        "enceladus tethys dione rhea titan miranda ariel umbriel titania oberon pluto charon ceres vesta").split()
OUT = Path(__file__).resolve().parents[2] / "public" / "data" / "textures"


def save(image, name, quality=82, size=SIZE):
    image = image.resize(size, Image.Resampling.LANCZOS)
    image.save(OUT / f"{name}.webp", quality=quality, method=6)


def find(directory, name):
    return next(p for p in (directory / f"{name}.png", directory / f"{name}.webp", directory / f"{name}.jpg") if p.exists())


def main():
    maps, globe = Path(sys.argv[1]), Path(sys.argv[2])
    for name in MAPS:
        save(Image.open(find(maps, name)).convert("RGB"), name)
    save(Image.open(globe / "earth-blue-marble.jpg").convert("RGB"), "earth", size=(1024, 512))
    save(Image.open(globe / "earth-night.jpg").convert("L"), "earth-night", size=(1024, 512))
    save(Image.open(maps / "milkyway.png").convert("RGB"), "milky-way", size=(1024, 512), quality=75)
    rings = Image.open(maps / "saturn_rings_radial.png").convert("RGBA")
    rings.resize((512, 1), Image.Resampling.LANCZOS).save(OUT / "saturn-rings.webp", lossless=True)


if __name__ == "__main__":
    main()
