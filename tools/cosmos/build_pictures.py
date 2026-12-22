"""Turn pictures of telescopes so that north is up, and take the stars out of them.

    build_pictures.py <folder with the pictures> [only these places]

The pictures come from ESA/Webb, ESA/Hubble, ESO and NOIRLab, all CC BY 4.0. Where they lie on the sky,
whom to credit and the address of their page is in the files themselves, as Astronomy Visualization
Metadata.
"""

import html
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
# Spots in a picture of a galaxy count as stars of our own where it is darker than this, from 0 to 255.
SKY = 50
# Here it is dark because of the dust.
DUSTY = ("opo0404a",)

INFRARED = "in infrared light, shown in colours that we can see"
VISIBLE = "in visible light"
FILTERED = (
    "in visible light. Filters let through the light of one kind of gas at a time, and each kind has a colour "
    "of its own"
)
MIXED = "in visible and infrared light"
PARTS = "in visible light, with dust seen in very short radio waves (orange) and hot gas seen in X-rays (blue)"
# Place: name of the picture, and the light it was taken in.
PICTURES = {
    "pillars": ("pillarsofcreation_composite", INFRARED),
    "tarantula": ("weic2212a", INFRARED),
    "crab": ("weic2326a", INFRARED),
    "cassiopeia-a": ("weic2330a", INFRARED),
    "ring": ("weic2320b", INFRARED),
    "butterfly": ("weic2517d", INFRARED),
    "southern-ring": ("weic2207b", INFRARED),
    "orion": ("heic0601a", VISIBLE),
    "horsehead": ("eso0202a", VISIBLE),
    "helix": ("eso0907a", VISIBLE),
    "eagle": ("eso0926a", VISIBLE),
    "lagoon": ("eso0936a", VISIBLE),
    "trifid": ("eso0930a", VISIBLE),
    "carina": ("eso1250a", VISIBLE),
    "omega": ("eso0925a", VISIBLE),
    "flame": ("eso0949a", INFRARED),
    "thors-helmet": ("eso1238a", VISIBLE),
    "rosette": ("noirlab2424a", FILTERED),
    "north-america": ("noao-n7000mosblock", VISIBLE),
    "veil": ("noao1209a", FILTERED),
    "bubble": ("heic1608a", FILTERED),
    "cats-eye": ("heic0414a", FILTERED),
    "ant": ("heic0101a", FILTERED),
    "hourglass": ("opo9607a", FILTERED),
    "saturn-nebula": ("eso1731a", FILTERED),
    "dumbbell": ("eso9846a", FILTERED),
    "ngc-224": ("noao0001a", VISIBLE),
    "ngc-253": ("eso0902a", VISIBLE),
    "ngc-598": ("eso1424a", VISIBLE),
    "ngc-628": ("weic2403c", INFRARED),
    "ngc-1232": ("eso9845d", VISIBLE),
    "ngc-1300": ("opo0501a", VISIBLE),
    "ngc-1365": ("iotw2127a", VISIBLE),
    "ngc-3031": ("heic0710a", MIXED),
    "ngc-3034": ("heic0604a", MIXED),
    "ngc-4038": ("heic0615a", VISIBLE),
    "ngc-4258": ("heic1302a", MIXED),
    "ngc-4565": ("eso0525a", VISIBLE),
    "ngc-4594": ("opo0328a", VISIBLE),
    "ngc-4826": ("opo0404a", VISIBLE),
    "ngc-5128": ("eso0903a", PARTS),
    "ngc-5194": ("heic0506a", VISIBLE),
    "ngc-5195": ("heic0506a", VISIBLE),
    "ngc-5236": ("eso0825a", VISIBLE),
    "ngc-5457": ("heic0602a", VISIBLE),
    "ngc-6744": ("eso1118a", VISIBLE),
    "cartwheel-galaxy": ("weic2211a", INFRARED),
    "hoags-object": ("opo0221a", VISIBLE),
}
# Who took a picture, by the start of its name.
TELESCOPES = {
    "weic": "the Webb telescope",
    "pillars": "the Webb telescope",
    "heic": "the Hubble telescope",
    "opo": "the Hubble telescope",
    "eso": "a telescope of ESO in Chile",
    "iotw": "a telescope of NOIRLab",
    "noirlab": "a telescope of NOIRLab",
    "noao": "a telescope of NOIRLab",
}
# Pictures of galaxies that we see nearly from the side, or that have no disc. They face us, and are not
# laid on the disc.
FACING = ("ngc-3034", "ngc-4038", "ngc-4565", "ngc-4594", "ngc-5128", "ngc-5195")
# Another galaxy that is in the picture as well.
COVERS = {"ngc-4038": "ngc-4039"}
GALAXIES = [place for place in PICTURES if place.startswith("ngc")] + ["cartwheel-galaxy", "hoags-object"]
# The part of a picture to use, as shares of its width and height: left, top, right, bottom.
PARTS_OF = {
    **{"flame": (0, 0, 1, 0.46), "north-america": (0, 0, 0.74, 1)},
    **{"ngc-5195": (0.7, 0.02, 1, 0.62), "ngc-5194": (0, 0, 0.8, 1)},
}
# What does not belong to the sky, as corners in shares of the picture. The first is left out, and the second
# filled with what is around it.
CUT = {"eso0902a": [(0.515, 0.47), (0.6, 0.0), (1.0, 0.0), (1.0, 0.42), (0.53, 0.5)]}
HIDDEN = {"eso0902a": [(0.495, 0.49), (0.515, 0.49), (0.515, 0.512), (0.495, 0.512)]}
# Stars in front of a wide smooth glow are taken out up to this brightness.
HALO = {"opo0328a": 105, "noao1209a": 22}
# So many stars that they touch: each pixel becomes one of the darker ones around it. How far around, in pixels,
# and the share of them that is darker still.
CROWDED = {"noao-n7000mosblock": (13, 0.25), "noao1209a": (5, 0.4)}
# How strong the colours of a picture with a cast are.
COLOR = {"noao0001a": 0.35}
# Share of a picture that is empty sky, percent. Pictures of galaxies always have some.
EMPTY = {"eso0525a": 55, "noao0001a": 25, "noao1209a": 60}
# Stars with six long spikes and two short ones, from the mirrors of the telescope: place and length as shares
# of the picture.
BRIGHT = {
    "pillarsofcreation_composite": [(0.649, 0.353, 0.05), (0.275, 0.675, 0.06)],
    "weic2212a": [(0.482, 0.466, 0.06), (0.971, 0.459, 0.05)],
    "weic2320b": [(0.882, 0.194, 0.17), (0.803, 0.953, 0.07), (0.155, 0.117, 0.05), (0.186, 0.73, 0.04)],
    "weic2330a": [(0.232, 0.97, 0.12), (0.302, 0.911, 0.06)],
}
# The same for four rays, up, down and to the sides.
CROSSED = {"opo0328a": [(0.846, 0.827, 0.15), (0.483, 0.236, 0.04)]}
# Large stars without spikes: place and radius as shares of the part that is used.
ROUND = {
    **{"eso0930a": [(0.896, 0.07, 0.11)], "eso0949a": [(0.812, 0.65, 0.075)]},
    **{"eso1238a": [(0.92, 0.7, 0.035)], "noao1209a": [(0.945, 0.615, 0.016)]},
}
# How close the camera stops, as a share of the usual distance, where the picture shows the middle only.
CLOSER = {
    **{"tarantula": 0.4, "pillars": 0.8, "orion": 0.42, "horsehead": 0.42},
    **{"eagle": 0.7, "trifid": 0.75, "carina": 0.5, "omega": 0.65},
    **{"ngc-224": 0.8, "ngc-628": 0.6, "ngc-1300": 0.8, "ngc-3034": 0.75},
    **{"ngc-3031": 0.85, "ngc-4038": 0.7, "ngc-4258": 0.6, "ngc-4565": 0.5, "ngc-4594": 0.75, "ngc-4826": 0.35},
    **{"ngc-5128": 0.7, "ngc-5194": 0.7, "ngc-5457": 0.65},
}
# How bright the made-up gas or disc around a picture is, and how wide its soft edge is, as a share of its
# height. Most pictures of galaxies show all of them.
USUAL, WHOLE = (0.3, 0.12), (0.06, 0.12)
EDGES = {
    "tarantula": (0.1, 0.3),
    "pillars": (0.3, 0.2),
    "horsehead": (0.45, 0.25),
    "orion": (0.15, 0.12),
    # Its brightest part is close to the edge.
    "veil": (0, 0.03),
    # The discs go on around these.
    "ngc-628": (0.17, 0.25),
    "ngc-224": (0.3, 0.12),
    "ngc-4565": (0.8, 0.25),
    "ngc-4826": (0.3, 0.25),
    "ngc-5195": (0.06, 0.45),
}
# Here the gas goes on beyond the picture, so it ends in a ragged round edge instead of a straight one.
# The number is where it ends, as a share of half the picture.
RAGGED = {
    **dict.fromkeys(("orion", "eagle", "trifid", "carina", "omega", "flame", "rosette", "north-america"), 1.02),
    **{"thors-helmet": 1.02, "lagoon": 0.84},
}
# A wide glow that goes on beyond the picture fades out in an oval. The number is how wide that edge is.
OVAL = {"ngc-4594": 0.45}
# How much the differences between places next to each other are raised, so that they show in characters.
CLEARER = 1.7
# These are dark between their brightest places: how much brighter those parts become.
LIGHTER = {"heic0601a": 1.7, "weic2212a": 1.6}


def sky_tags(path):
    """Place of a pixel on the sky, the pixel (from the lower left), degrees per pixel, size, rotation."""
    text = path.read_bytes()[:600_000].decode("latin1")

    def pair(tag):
        body = re.search(rf"Spatial\.{tag}>(.*?)</avm:Spatial\.{tag}", text, re.S)[1]
        return [float(v) for v in re.findall(r"<rdf:li>(.*?)</rdf:li>", body)]

    turn = float(re.search(r"Spatial\.Rotation(?:>|=\")([-\d.]+)", text)[1])
    # One file has the wrong sign; north is up in it.
    return pair("ReferenceValue"), pair("ReferencePixel"), abs(pair("Scale")[1]), pair("ReferenceDimension"), turn


def label(path):
    """Whom to credit, word for word, and the address of the page of the picture."""
    text = path.read_bytes()[:600_000].decode("utf-8", "ignore")
    credit = html.unescape(re.search(r"photoshop:Credit(?:=\"|>)([^\"<]+)", text)[1])
    # Some lost the end of a line.
    credit = re.sub(r"(?<=AURA)(?=Image)", ". ", credit).removeprefix("Credit: ").strip()
    page = re.search(r"ReferenceURL(?:=\"|>)([^\"<]+)", text)[1]
    return credit, page.replace("www.spacetelescope.org", "esahubble.org")


def offset(ra, dec, east, north):
    """The place that lies some degrees to the east and north, on the plane that touches the sky."""
    a, d, x, y = (math.radians(v) for v in (ra, dec, east, north))
    down = math.cos(d) - y * math.sin(d)
    there = a + math.atan2(x, down)
    return math.degrees(there), math.degrees(
        math.atan2(math.sin(d) + y * math.cos(d), math.hypot(x, down))
    )


def placed(path, part=(0, 0, 1, 1)):
    """Part of the picture, its middle [degrees], its width [arcminutes], and how far north is left of up [degrees]."""
    picture = Image.open(path).convert("RGB")
    (ra, dec), (px, py), scale, (w, h), turn = sky_tags(path)
    # Pixels count from the lower left.
    x, y, r = (part[0] + part[2]) / 2 * w, (1 - (part[1] + part[3]) / 2) * h, math.radians(turn)
    right, up = (x - px) * scale, (y - py) * scale
    east = -right * math.cos(r) - up * math.sin(r)
    north = -right * math.sin(r) + up * math.cos(r)
    box = [round(share * size) for share, size in zip(part, picture.size * 2)]
    return picture.crop(box), offset(ra, dec, east, north), (part[2] - part[0]) * w * scale * 60, turn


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
    for radius, least in ((1.2, 9), (2.4, 9), (5, 11), (10, 14)):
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


def drawn_mask(shape, name):
    """What the lists name by hand."""
    mask = Image.new("L", shape[::-1])
    draw = ImageDraw.Draw(mask)
    wide = shape[1]
    if name in HIDDEN:
        draw.polygon([(x * wide, y * shape[0]) for x, y in HIDDEN[name]], fill=255)
    for x, y, radius in ROUND.get(name, []):
        cx, cy, reach = x * wide, y * shape[0], radius * wide
        draw.ellipse((cx - reach, cy - reach, cx + reach, cy + reach), fill=255)
    six, four = ((30, 1), (90, 1), (150, 1), (0, 0.4)), ((0, 1), (90, 1))
    bright = [(*star, six) for star in BRIGHT.get(name, [])] + [(*star, four) for star in CROSSED.get(name, [])]
    for x, y, length, rays in bright:
        cx, cy, reach = x * wide, y * shape[0], length * wide
        core = 0.012 * wide + 0.1 * min(reach, 0.2 * wide)
        draw.ellipse((cx - core, cy - core, cx + core, cy + core), fill=255)
        for angle, share in rays:
            dx, dy = (share * reach * f(math.radians(angle)) for f in (math.cos, math.sin))
            thick = round(max(8, 0.03 * reach))
            draw.line((cx - dx, cy - dy, cx + dx, cy + dy), fill=255, width=thick)
    return np.asarray(mask) > 0


def without_stars(picture, name, galaxy):
    """Fills the place of the stars with what is around them. Bright spots in a galaxy are part of it."""
    if name in CROWDED:
        around, share = CROWDED[name]
        picture = picture.filter(ImageFilter.RankFilter(around, round(share * around**2)))
    rgb = np.asarray(picture, np.float32)
    light = rgb.mean(axis=2)
    hidden = star_mask(light)
    if galaxy or name in HALO:
        hidden &= (blurred(light, 24) < HALO.get(name, SKY)) & (name not in DUSTY)
    hidden |= drawn_mask(light.shape, name)
    filled = np.where(hidden[..., None], 0, rgb)
    known = (~hidden).astype(np.float32)
    result, still = filled.copy(), hidden.copy()
    for radius in (2, 4, 8, 16, 32, 64, 128):
        weight = blurred(known, radius)
        good = still & (weight > 0.12)
        for channel in range(3):
            result[..., channel][good] = (blurred(filled[..., channel], radius) / np.maximum(weight, 1e-6))[good]
        still &= ~good
    soft = Image.fromarray(np.uint8(255 * hidden)).filter(ImageFilter.GaussianBlur(1))
    clean = Image.fromarray(np.uint8(np.clip(result, 0, 255)))
    return Image.composite(clean, picture, soft.point(lambda v: min(255, 2 * v)))


def clearer(picture, name, galaxy):
    """Raises the differences over small distances. For galaxies the sky becomes black, and the bright
    middle is held back."""
    rgb = np.asarray(picture, np.float32)
    if galaxy or name in EMPTY:
        rgb = np.maximum(0, rgb - 0.9 * np.percentile(rgb[::4, ::4], EMPTY.get(name, 6), axis=(0, 1)))
    grey = rgb.mean(axis=2, keepdims=True)
    rgb = grey + (rgb - grey) * COLOR.get(name, 1)
    light = rgb.mean(axis=2) + 1
    wide = blurred(light, 40)
    even = 90 * (wide / 90) ** 0.62 if galaxy else wide * LIGHTER.get(name, 1) ** (1 - np.minimum(1, wide / 200))
    raised = even * (light / wide) ** CLEARER
    if galaxy:
        raised *= 180 / np.percentile(raised[::4, ::4], 98)
    return Image.fromarray(np.uint8(np.clip(rgb * (raised / light)[..., None], 0, 255)))


def north_up(picture, place, width, turn, edge):
    """The picture on a square with north up, whose alpha fades out towards the edges, and its width."""
    w, h = picture.size
    r = math.radians(turn)
    cos, sin = abs(math.cos(r)), abs(math.sin(r))
    side = max(cos * w + sin * h, sin * w + cos * h)
    x, y = np.meshgrid(np.arange(w) + 0.5, np.arange(h) + 0.5)
    rim = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / (edge * min(w, h))
    if place in OVAL:
        rim = (1 - np.hypot(2 * x / w - 1, 2 * y / h - 1)) / OVAL[place]
    if place in RAGGED:
        noise = np.random.default_rng(7).random((h, w), np.float32)
        noise = sum(blurred(noise, size) / blurred(noise, size).std() for size in (30, 70))
        across, down = np.abs(2 * x / w - 1), np.abs(2 * y / h - 1)
        straight = np.clip(rim, 0, 1)
        rim = (RAGGED[place] - (across**2.8 + down**2.8) ** (1 / 2.8) + 0.05 * (noise - noise.mean())) / 0.34
        rim = np.minimum(rim, straight)
    fade = np.clip(rim, 0, 1)
    kept = Image.new("L", (w, h), 255)
    name = PICTURES[place][0]
    if name in CUT:
        ImageDraw.Draw(kept).polygon([(x * w, y * h) for x, y in CUT[name]], fill=0)
        kept = kept.filter(ImageFilter.GaussianBlur(w / 80))
    shown = picture.copy()
    shown.putalpha(Image.fromarray(np.uint8(fade * fade * (3 - 2 * fade) * np.asarray(kept))))
    square = Image.new("RGBA", (round(side), round(side)))
    square.paste(shown, ((square.width - w) // 2, (square.height - h) // 2))
    # Turning to the right brings a north that is left of up to the top.
    return square.rotate(-turn, Image.BICUBIC).resize((SIZE, SIZE), Image.LANCZOS), width * side / w


def build(task):
    folder, (place, (name, light)) = task
    path = Path(folder) / f"{name}.jpg"
    picture, (ra, dec), width, turn = placed(path, PARTS_OF.get(place, (0, 0, 1, 1)))
    picture.thumbnail((WORK, WORK), Image.LANCZOS)
    galaxy = place in GALAXIES
    outside, edge = EDGES.get(place, WHOLE if galaxy else USUAL)
    clean = clearer(without_stars(picture, name, galaxy), name, galaxy)
    square, side = north_up(clean, place, width, turn, edge)
    square.save(OUT / f"{place}.webp", quality=80, method=6)
    # The colour of its light as a whole, for the shape around it.
    rgba = np.asarray(square, float)
    weight = rgba[..., 3:]
    if galaxy:
        # Not that of the middle, where the stars are.
        y, x = np.indices((SIZE, SIZE)) / SIZE - 0.5
        weight = weight * np.hypot(x, y)[..., None] ** 4
    tint = (rgba[..., :3] ** 2 * weight).sum(axis=(0, 1))
    around = [round(float(v), 2) for v in tint / tint.max()]
    credit, page = label(path)
    return place, {
        **{"ra": round(ra, 5), "dec": round(dec, 5), "width": round(side, 3), "around": around},
        **{"outside": outside, "closer": CLOSER.get(place, 1), "facing": place in FACING, "light": light},
        **{"by": next(who for start, who in TELESCOPES.items() if name.startswith(start))},
        **({"covers": COVERS[place]} if place in COVERS else {}),
        **{"credit": credit, "page": page},
    }


def main(folder, *only):
    OUT.mkdir(parents=True, exist_ok=True)
    listed = json.loads(LIST.read_text()) if only else {}
    tasks = [(folder, item) for item in PICTURES.items() if not only or item[0] in only]
    with Pool() as pool:
        listed |= pool.map(build, tasks, chunksize=1)
    listed = {place: listed[place] for place in PICTURES if place in listed}
    LIST.write_text(json.dumps(listed, indent=2, ensure_ascii=False) + "\n")
    print(f"{len(tasks)} pictures")


if __name__ == "__main__":
    main(*sys.argv[1:])
