"""The coast around the launch pad of Apollo 11, which the map of the whole Earth is too coarse for.

    build_coast.py <land-10m.json>

Natural Earth's land at 1:10 million, from the npm package world-atlas 2.0.2. Writes how far each place is from the
water, up to 4 km: above 128 is land. The square is 240 km wide, with the pad in the middle and north up.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[2] / "public" / "data" / "textures" / "cape-canaveral.webp"
PAD = (-80.6041, 28.6084)
WIDTH_KM = 240
SIZE = 640
# Drawn larger than it is saved, for smooth coasts.
FINE = 4
DEEPEST_KM = 4
# The coast in the data is a few hundred metres off, but the pad stood on land.
AROUND_PAD_KM = 0.9


def outlines(path):
    data = json.loads(Path(path).read_text())
    step, start = np.array(data["transform"]["scale"]), np.array(data["transform"]["translate"])
    arcs = [np.cumsum(np.array(arc), 0) * step + start for arc in data["arcs"]]
    for shape in data["objects"]["land"]["geometries"]:
        for polygon in shape["arcs"]:
            for i, ring in enumerate(polygon):
                yield i == 0, np.concatenate([arcs[a] if a >= 0 else arcs[~a][::-1] for a in ring])


def blurred_distance(land, reach):
    """Distance to the nearest place of the other kind, in pixels, up to `reach`."""
    inside = np.zeros(land.shape, np.float32)
    y, x = np.mgrid[-reach : reach + 1, -reach : reach + 1]
    offsets = sorted(zip(np.hypot(x, y).ravel(), x.ravel(), y.ravel()), reverse=True)
    padded = np.pad(land, reach, "edge")
    rows, columns = land.shape
    inside[:] = reach
    for far, dx, dy in offsets:
        if 0 < far <= reach:
            other = padded[reach + dy : reach + dy + rows, reach + dx : reach + dx + columns]
            inside[other != land] = far
    return np.where(land, inside, -inside)


def main():
    km = np.array([np.cos(np.radians(PAD[1])), -1]) * 111.2
    fine = SIZE * FINE
    image = Image.new("1", (fine, fine))
    draw = ImageDraw.Draw(image)
    for is_land, ring in outlines(sys.argv[1]):
        places = ((ring - PAD) * km / WIDTH_KM + 0.5) * fine
        if (np.abs(places - fine / 2) < fine).all(1).any():
            draw.polygon([tuple(p) for p in places], fill=int(is_land))
    land = np.asarray(image)
    pixel = WIDTH_KM / SIZE
    share = np.asarray(Image.fromarray(np.uint8(land) * 255).resize((SIZE, SIZE), Image.Resampling.BOX)) / 255
    far = blurred_distance(share > 0.5, round(DEEPEST_KM / pixel)) * pixel
    # Next to the coast the share of land in a pixel says more.
    far = np.where(np.abs(far) <= 1.5 * pixel, np.sign(far) * pixel * 0.5 + (share - 0.5) * pixel, far)
    y, x = np.mgrid[:SIZE, :SIZE] - (SIZE - 1) / 2
    far = np.maximum(far, AROUND_PAD_KM - np.hypot(x, y) * pixel)
    value = np.clip(128 + far / DEEPEST_KM * 127, 0, 255)
    Image.fromarray(np.uint8(value)).convert("RGB").save(OUT, quality=88, method=6)
    print(OUT.name, OUT.stat().st_size)


main()
