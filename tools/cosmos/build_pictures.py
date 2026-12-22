"""Turn pictures of the Webb telescope so that north is up, and take the stars out of them.

    build_pictures.py <folder with the pictures>

The pictures come from https://esawebb.org/images/<name>/ (ESA/Webb, CC BY 4.0). Where they lie on the sky
is in the files themselves, as Astronomy Visualization Metadata.
"""

import json
import math
import re
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parents[2]
OUT = HERE / "public" / "data" / "cosmos" / "pictures"
LIST = HERE / "src" / "core" / "cosmos" / "pictures.json"
# Width of the finished pictures, and of those that the stars are taken out of.
SIZE, WORK = 1024, 1600

GAS = "The gas and dust in the middle are a real picture in infrared light, shown in colours that we can see."
ARMS = "The inner part is a real picture in infrared light, shown in colours that we can see."
PHANGS = "NASA, ESA, CSA, STScI, J. Lee (STScI), T. Williams (Oxford), PHANGS Team"
# Place: name of the picture, what it shows, credit.
PICTURES = {
    "pillars": ("pillarsofcreation_composite", GAS, "NASA, ESA, CSA, STScI, J. DePasquale (STScI), A. Pagan (STScI), A. M. Koekemoer (STScI)"),
    "tarantula": ("weic2212a", GAS, "NASA, ESA, CSA, and STScI"),
    "crab": ("weic2326a", GAS, "NASA, ESA, CSA, STScI, T. Temim (Princeton University)"),
    "cassiopeia-a": ("weic2330a", GAS, "NASA, ESA, CSA, STScI, D. Milisavljevic (Purdue University), T. Temim (Princeton University), I. De Looze (University of Gent)"),
    "ring": ("weic2320b", GAS, "ESA/Webb, NASA, CSA, M. Barlow, N. Cox, R. Wesson"),
    "butterfly": ("weic2517d", GAS, "ESA/Webb, NASA & CSA, K. Noll, J. Kastner, M. Zamani (ESA/Webb)"),
    "ngc-628": ("weic2403c", ARMS, PHANGS),
    "ngc-1300": ("weic2403e", ARMS, PHANGS),
}
# Stars with long spikes, from the mirrors of the telescope: place and length as shares of the picture.
BRIGHT = {
    "pillarsofcreation_composite": [(0.649, 0.353, 0.05), (0.275, 0.675, 0.06)],
    "weic2212a": [(0.482, 0.466, 0.06), (0.971, 0.459, 0.05)],
    "weic2320b": [(0.882, 0.194, 0.17), (0.803, 0.953, 0.07), (0.155, 0.117, 0.05), (0.186, 0.73, 0.04)],
    "weic2330a": [(0.232, 0.97, 0.12), (0.302, 0.911, 0.06)],
}
# How close the camera stops, as a share of the usual distance, where the picture shows the middle only.
CLOSER = {"tarantula": 0.4, "pillars": 0.8, "ngc-628": 0.6, "ngc-1300": 0.7}
# How bright the made-up gas around a picture is, and how wide its soft edge is, as a share of its height.
USUAL = (0.3, 0.12)
EDGES = {
    "tarantula": (0.1, 0.3),
    "pillars": (0.3, 0.2),
    # The discs go on around these.
    "ngc-628": (0.17, 0.25),
    "ngc-1300": (0.17, 0.25),
}


def sky_tags(path):
    """Place of a pixel on the sky, the pixel (from the lower left), degrees per pixel, size, rotation."""
    text = path.read_bytes()[:600_000].decode("latin1")

    def pair(tag):
        body = re.search(rf"Spatial\.{tag}>(.*?)</avm:Spatial\.{tag}", text, re.S)[1]
        return [float(v) for v in re.findall(r"<rdf:li>(.*?)</rdf:li>", body)]

    turn = float(re.search(r"Spatial\.Rotation(?:>|=\")([-\d.]+)", text)[1])
    return pair("ReferenceValue"), pair("ReferencePixel"), pair("Scale")[1], pair("ReferenceDimension"), turn


def offset(ra, dec, east, north):
    """The place that lies some degrees to the east and north, on the plane that touches the sky."""
    a, d, x, y = (math.radians(v) for v in (ra, dec, east, north))
    down = math.cos(d) - y * math.sin(d)
    there = a + math.atan2(x, down)
    return math.degrees(there), math.degrees(
        math.atan2(math.sin(d) + y * math.cos(d), math.hypot(x, down))
    )


def placed(path):
    """The picture, its middle [degrees], its width [arcminutes], and how far north is left of up [degrees]."""
    picture = Image.open(path).convert("RGB")
    (ra, dec), (px, py), scale, (w, h), turn = sky_tags(path)
    right, up, r = (w / 2 - px) * scale, (h / 2 - py) * scale, math.radians(turn)
    east = -right * math.cos(r) - up * math.sin(r)
    north = -right * math.sin(r) + up * math.cos(r)
    return picture, offset(ra, dec, east, north), w * scale * 60, turn


def blurred(values, radius):
    """A soft blur of single-precision numbers, which Pillow cannot do."""
    if radius > 6:
        # Wide blurs do not need every pixel.
        h, w = values.shape
        small = Image.fromarray(values.astype(np.float32)).resize((w // 4, h // 4), Image.BOX)
        wide = Image.fromarray(blurred(np.asarray(small), radius / 4))
        return np.asarray(wide.resize((w, h), Image.BILINEAR))
    reach = math.ceil(3 * radius)
    weights = np.exp(-0.5 * (np.arange(-reach, reach + 1) / radius) ** 2, dtype=np.float32)
    weights /= weights.sum()
    for _ in range(2):
        padded = np.pad(values, ((reach, reach), (0, 0)), mode="edge")
        rows = len(values)
        values = sum(weight * padded[i : i + rows] for i, weight in enumerate(weights)).T
    return values


def star_mask(light):
    """Where there are round bright spots. Threads of gas are bright too, but only bend one way."""
    mask = np.zeros(light.shape, bool)
    for radius, least in ((1.2, 9), (2.4, 9), (5, 11)):
        smooth = blurred(light, radius)
        dy, dx = np.gradient(smooth)
        dyy, dxy = np.gradient(dy)
        _, dxx = np.gradient(dx)
        middle, spread = (dxx + dyy) / 2, np.hypot((dxx - dyy) / 2, dxy)
        # The weaker of the two bends, in steps of brightness over the width of the spot.
        weaker = -(middle + spread) * radius**2
        spots = Image.fromarray(np.uint8(255 * (weaker > least)))
        size = 2 * round(1.9 * radius) + 1
        mask |= np.asarray(spots.filter(ImageFilter.MaxFilter(size))) > 0
    return mask


def spikes(shape, stars):
    """Six long rays and two short ones around each bright star."""
    mask = Image.new("L", shape[::-1])
    draw = ImageDraw.Draw(mask)
    wide = shape[1]
    for x, y, length in stars:
        cx, cy, reach = x * wide, y * shape[0], length * wide
        core = 0.012 * wide + 0.1 * min(reach, 0.2 * wide)
        draw.ellipse((cx - core, cy - core, cx + core, cy + core), fill=255)
        for angle, share in ((30, 1), (90, 1), (150, 1), (0, 0.4)):
            dx, dy = (share * reach * f(math.radians(angle)) for f in (math.cos, math.sin))
            thick = round(max(8, 0.03 * reach))
            draw.line((cx - dx, cy - dy, cx + dx, cy + dy), fill=255, width=thick)
    return np.asarray(mask) > 0


def without_stars(picture, name):
    """Fills the place of the stars with what is around them."""
    rgb = np.asarray(picture, np.float32)
    light = rgb.mean(axis=2)
    hidden = spikes(light.shape, BRIGHT.get(name, [])) | star_mask(light)
    filled = np.where(hidden[..., None], 0, rgb)
    known = (~hidden).astype(np.float32)
    result, still = filled.copy(), hidden.copy()
    for radius in (2, 4, 8, 16, 32):
        weight = blurred(known, radius)
        good = still & (weight > 0.12)
        for channel in range(3):
            result[..., channel][good] = (blurred(filled[..., channel], radius) / np.maximum(weight, 1e-6))[good]
        still &= ~good
    soft = Image.fromarray(np.uint8(255 * hidden)).filter(ImageFilter.GaussianBlur(1))
    clean = Image.fromarray(np.uint8(np.clip(result, 0, 255)))
    return Image.composite(clean, picture, soft.point(lambda v: min(255, 2 * v)))


def north_up(picture, width, turn, edge):
    """The picture on a square with north up, whose alpha fades out towards the edges, and its width."""
    w, h = picture.size
    r = math.radians(turn)
    cos, sin = abs(math.cos(r)), abs(math.sin(r))
    side = max(cos * w + sin * h, sin * w + cos * h)
    x, y = np.meshgrid(np.arange(w) + 0.5, np.arange(h) + 0.5)
    rim = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / (edge * min(w, h))
    fade = np.clip(rim, 0, 1)
    shown = picture.copy()
    shown.putalpha(Image.fromarray(np.uint8(255 * fade * fade * (3 - 2 * fade))))
    square = Image.new("RGBA", (round(side), round(side)))
    square.paste(shown, ((square.width - w) // 2, (square.height - h) // 2))
    # Turning to the right brings a north that is left of up to the top.
    return square.rotate(-turn, Image.BICUBIC).resize((SIZE, SIZE), Image.LANCZOS), width * side / w


def build(task):
    folder, (place, (name, shows, credit)) = task
    picture, (ra, dec), width, turn = placed(Path(folder) / f"{name}.jpg")
    picture.thumbnail((WORK, WORK), Image.LANCZOS)
    outside, edge = EDGES.get(place, USUAL)
    square, side = north_up(without_stars(picture, name), width, turn, edge)
    square.save(OUT / f"{name}.webp", quality=80, method=6)
    # The colour of its light as a whole, for the shape around it.
    rgba = np.asarray(square, float)
    weight = rgba[..., 3:]
    if place.startswith("ngc"):
        # Not that of the middle, where the stars are.
        y, x = np.indices((SIZE, SIZE)) / SIZE - 0.5
        weight = weight * np.hypot(x, y)[..., None] ** 4
    tint = (rgba[..., :3] ** 2 * weight).sum(axis=(0, 1))
    around = [round(float(v), 2) for v in tint / tint.max()]
    frame = {"file": name, "ra": round(ra, 5), "dec": round(dec, 5), "width": round(side, 3)}
    return place, {**frame, "around": around, "outside": outside, "closer": CLOSER.get(place, 1), "shows": shows, "credit": credit}


def main(folder):
    OUT.mkdir(parents=True, exist_ok=True)
    with Pool() as pool:
        listed = dict(pool.map(build, [(folder, item) for item in PICTURES.items()], chunksize=1))
    LIST.write_text(json.dumps(listed, indent=2, ensure_ascii=False) + "\n")
    print(f"{len(listed)} pictures")


if __name__ == "__main__":
    main(sys.argv[1])
