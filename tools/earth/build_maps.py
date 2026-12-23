"""Builds public/data/earth from published reconstructions of the ancient Earth. See README.md for the files.

    python tools/earth/build_maps.py <folder with the unpacked downloads>

Each map is one grey picture. On top is the elevation. Below it lie five small fields side by side: temperature, how
moist the land is, ice, and how the ground moves until the next map, to the east and to the north. Under them are the
rivers and lakes, and beside these two more small fields: the warmest month and the rain.
"""

import glob
import json
import re
import sys
from multiprocessing import get_context
from pathlib import Path

import netCDF4
import numpy as np
import pygplates as pg
from PIL import Image
from scipy.ndimage import binary_opening, gaussian_filter, median_filter
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

from climate import Climate, runoff, thirst_of_air
from land import ROUND, flood, rivers, roughen, width_of

IN = Path(sys.argv[1])
OUT = Path(__file__).parents[2] / "public/data/earth"
CORE = Path(__file__).parents[2] / "src/core/earth"

WIDE, HIGH = 1440, 720
SMALL_W, SMALL_H = 288, 144
RIVERS_W, RIVERS_H = 720, 360
QUALITY = 74

# Elevation, km: the square root spends most of the 256 steps near the coast.
TALLEST = 6.5
# Temperature, degrees C.
COLDEST, HOTTEST = -60.0, 45.0
# How much colder it gets with height, degrees C per km.
LAPSE = 6.0
# Rain, mm a year.
WETTEST = 4000.0
# Motion until the next map, degrees.
FARTHEST = 16.0

# Under the ice of the Sturtian snowball the story changes from one plate model to the other.
JOIN = 690
OLDEST = 1800

ATLAS = next(IN.glob("atlas/Scotese*"))
MODEL = ATLAS / "PALEOMAP Global Plate Model"
CAO = IN / "cao/1.8Ga_model_GSF"
SIMULATIONS = IN / "climate/High_Resolution_Climate_Simulation_Dataset_540_Myr.nc"


def grid(wide, high):
    """Unit vectors of the middles of all cells, north on top, from 180 degrees west on."""
    lon = np.radians((np.arange(wide) + 0.5) / wide * 360 - 180)
    lat = np.radians(90 - (np.arange(high) + 0.5) / high * 180)
    lon, lat = np.meshgrid(lon, lat)
    return np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1), lon, lat


BIG, BIG_LON, BIG_LAT = grid(WIDE, HIGH)
LITTLE, LITTLE_LON, LITTLE_LAT = grid(SMALL_W, SMALL_H)
EAST = np.stack([-np.sin(LITTLE_LON), np.cos(LITTLE_LON), 0 * LITTLE_LON], -1)
NORTH = np.cross(LITTLE, EAST)


def shrink(field, wide, high):
    """Averages a field on a finer grid. Its columns may have to be cut to fit."""
    return np.asarray(Image.fromarray(field.astype(np.float32)).resize((wide, high), Image.BOX))


def look_up(field, at):
    """Values of a map at unit vectors, between the four closest cells."""
    high, wide = field.shape
    lon = np.arctan2(at[..., 1], at[..., 0])
    lat = np.arcsin(np.clip(at[..., 2], -1, 1))
    x = (lon / (2 * np.pi) + 0.5) * wide - 0.5
    y = (0.5 - lat / np.pi) * high - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    y1 = np.clip(y0 + 1, 0, high - 1)
    y0 = np.clip(y0, 0, high - 1)
    a, b = field[y0, x0 % wide], field[y0, (x0 + 1) % wide]
    c, d = field[y1, x0 % wide], field[y1, (x0 + 1) % wide]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


class Plates:
    """The pieces of the crust of one model, as points that move with their plates."""

    def __init__(self, rotations, polygons, step):
        self.model = pg.RotationModel([str(file) for file in rotations])
        features = [f for file in polygons for f in pg.FeatureCollection(str(file))]
        n = round(360 / step)
        points, _, _ = grid(n, n // 2)
        rows = np.linspace(0, 1, n // 2)
        # As many points per area everywhere: fewer in each row towards the poles.
        keep = np.zeros(points.shape[:2], bool)
        for i, _ in enumerate(rows):
            across = max(1, int(n * np.hypot(*points[i, 0, :2])))
            keep[i, np.linspace(0, n - 1, across).astype(int)] = True
        points = points[keep]
        self.points, self.plates, self.since = [], [], []
        tree = cKDTree(points)
        for feature in features:
            begin, _ = feature.get_valid_time()
            plate = feature.get_reconstruction_plate_id()
            for shape in feature.get_all_geometries():
                if not isinstance(shape, pg.PolygonOnSphere):
                    if len(shape.get_points()) < 4:
                        continue
                    shape = pg.PolygonOnSphere(shape)
                corners = np.array([p.to_xyz() for p in shape])
                middle = corners.mean(0)
                middle /= np.linalg.norm(middle) or 1
                reach = np.sqrt(((corners - middle) ** 2).sum(1).max()) + 0.02
                near = [i for i in tree.query_ball_point(middle, reach)]
                inside = [i for i in near if shape.is_point_in_polygon(pg.PointOnSphere(*points[i]))]
                self.points.append(points[inside])
                self.plates.append(np.full(len(inside), plate))
                self.since.append(np.full(len(inside), min(begin, 1e5)))
        self.points = np.concatenate(self.points)
        self.plates = np.concatenate(self.plates)
        self.since = np.concatenate(self.since)

    def turn(self, plate, age):
        """Rotation matrix from today to an age."""
        rotation = self.model.get_rotation(float(age), int(plate), 0, 0)
        if rotation is None or rotation.represents_identity_rotation():
            return np.eye(3)
        lat, lon, angle = rotation.get_lat_lon_euler_pole_and_angle_degrees()
        lat, lon, angle = np.radians([lat, lon, angle])
        k = np.array([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])
        cross = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
        return np.eye(3) + np.sin(angle) * cross + (1 - np.cos(angle)) * cross @ cross

    def at(self, age):
        """Where the points are at an age, which of them exist, and the turns of their plates."""
        there = self.since >= age
        turns = {plate: self.turn(plate, age) for plate in np.unique(self.plates[there])}
        out = np.zeros_like(self.points)
        for plate, turn in turns.items():
            mine = there & (self.plates == plate)
            out[mine] = self.points[mine] @ turn.T
        return out, there, turns

    def home(self, age):
        """Where the ground of each cell lies today, and how close the edge of a plate is, 0 to 1."""
        points, there, turns = self.at(age)
        index = np.flatnonzero(there)
        coarse, _, _ = grid(WIDE // 2, HIGH // 2)
        _, nearest = cKDTree(points[index]).query(coarse.reshape(-1, 3))
        plates = self.plates[index[nearest]].reshape(HIGH // 2, WIDE // 2)
        plates = plates.repeat(2, 0).repeat(2, 1)
        out = BIG.copy()
        for plate, turn in turns.items():
            mine = plates == plate
            out[mine] = out[mine] @ turn
        edge = (plates != np.roll(plates, 1, 0)) | (plates != np.roll(plates, 1, 1))
        return out, np.clip(3 * gaussian_filter(edge.astype(float), 1.5, mode=ROUND), 0, 1)

    def motion(self, older, younger, solid=None):
        """How the ground moves between two ages, degrees to the east and to the north."""
        middle = (older + younger) / 2
        points, there, turns = self.at(middle)
        index = np.flatnonzero(there)
        gap, nearest = cKDTree(points[index]).query(LITTLE.reshape(-1, 3))
        plates = self.plates[index[nearest]]
        shift = np.zeros((len(plates), 3))
        flat = LITTLE.reshape(-1, 3)
        for plate, turn in turns.items():
            mine = plates == plate
            step = self.turn(plate, younger) @ self.turn(plate, older).T
            half = turn @ self.turn(plate, older).T
            before = flat[mine] @ half
            shift[mine] = before @ step.T - before
        shift = np.degrees(shift).reshape(*LITTLE.shape)
        known = (gap < np.radians(1.6)).reshape(LITTLE.shape[:2])
        if solid is not None:
            known &= solid
        # The sea in between is stretched evenly, or coasts would tear.
        spread = np.where(known[..., None], shift, 0)
        weight = known.astype(float)
        total, amount = spread.copy(), weight.copy()
        for size in (2, 4, 8, 16, 32):
            blurred = np.stack([gaussian_filter(spread[..., i], size, mode=ROUND) for i in range(3)], -1)
            share = gaussian_filter(weight, size, mode=ROUND)
            total += blurred * 0.02 ** np.log2(size)
            amount += share * 0.02 ** np.log2(size)
        out = total / np.maximum(amount, 1e-30)[..., None]
        return (out * EAST).sum(-1), (out * NORTH).sum(-1)


def noise(points, seed, size, octaves=5):
    """Smooth noise on the sphere, around 0 and up to about 1."""
    random = np.random.default_rng(seed)
    out = np.zeros(points.shape[:-1])
    weight, total = 1.0, 0.0
    for _ in range(octaves):
        # A sum of waves in many directions has no grid that could show.
        for _ in range(14):
            way = random.normal(size=3)
            way *= size * random.uniform(0.7, 1.4) / np.linalg.norm(way)
            out += weight * np.sin(points @ way + random.uniform(0, 2 * np.pi)) / np.sqrt(14)
        total += weight
        weight *= 0.55
        size *= 2.1
    return out * 1.6 / total


def estimated_rain(height_km, temperature):
    """How wet a place could be, 0 to 1, for ages before the first simulation. Winds carry water from the sea over the land and lose it,
    air rises at the equator and in the west winds, and a warm place needs more rain than a cold one. Warm air holds
    7% more water per degree, so in a warm age the rain gets further inland."""
    height = shrink(height_km, SMALL_W, SMALL_H)
    lat = np.degrees(LITTLE_LAT)
    sea = height < 0
    carried_in = np.zeros_like(height)
    cell_km = 40_000 / SMALL_W * np.cos(LITTLE_LAT)
    # Forests give much of their rain back to the wind, so it gets further in the wet tropics.
    mean = (temperature * np.cos(LITTLE_LAT)).sum() / np.cos(LITTLE_LAT).sum()
    vapour = np.clip(1.07 ** (mean - 14), 0.8, 1.7)
    reach = 1900 + 7500 * np.exp(-((lat / 15) ** 2)) + 2600 * np.exp(-(((np.abs(lat) - 58) / 14) ** 2))
    reach *= vapour
    for west in (True, False):
        # Blowing towards the west in the tropics, towards the east further out.
        order = range(SMALL_W - 1, -1, -1) if west else range(SMALL_W)
        carried = np.full(SMALL_H, 0.7)
        last = height[:, order[-1]]
        here = np.zeros_like(height)
        for _ in range(2):
            for i in order:
                climb = np.maximum(0, np.maximum(height[:, i], 0) - np.maximum(last, 0))
                lost = np.exp(-cell_km[:, i] / reach[:, i] - 0.35 * climb)
                fresh = 1 - np.exp(-cell_km[:, i] / 500)
                carried = np.where(sea[:, i], carried + (1 - carried) * fresh, carried * lost)
                here[:, i] = carried + 0.3 * np.minimum(climb, 1.5)
                last = height[:, i]
        share = np.clip((np.abs(lat) - 28) / 12, 0, 1)
        carried_in += here * (1 - share if west else share)
    # Summer monsoons reach the east coasts from the warm sea, and its damp air blows on towards the poles.
    near = gaussian_filter(sea.astype(float), (3, 5), mode=ROUND)
    to_the_east = np.roll(near, -7, 1)
    monsoon = 0.85 * to_the_east * np.exp(-(((np.abs(lat) - 28) / 13) ** 2))
    wide = gaussian_filter(sea.astype(float), (2, 7), mode=ROUND)
    warm_side = np.where(lat > 0, np.roll(wide, -9, 0), np.roll(wide, 9, 0))
    gulf = np.clip(np.roll(wide, -9, 1) + warm_side - 0.55, 0, 1) * np.exp(-(((np.abs(lat) - 38) / 11) ** 2))
    belts = 1.1 * np.exp(-((lat / 16) ** 4)) + 0.75 * np.exp(-(((np.abs(lat) - 56) / 19) ** 4)) + 0.08
    # Without ice at the poles, forests grew there.
    belts += 0.75 * np.clip((np.abs(lat) - 62) / 12, 0, 1) * np.clip((mean - 15) / 5, 0, 1)
    wet = carried_in * belts + monsoon + 0.6 * gulf
    wet *= vapour**0.5
    needs = 0.25 + 0.75 * np.clip((temperature + 5) / 30, 0, 1)
    return np.clip(gaussian_filter(wet / needs, 1.0, mode=ROUND) * 0.75, 0, 1)


def encode(height_km):
    return 127.5 + 127.5 * np.sign(height_km) * np.sqrt(np.minimum(1, np.abs(height_km) / TALLEST))


def save(name, height, water, climate, motion):
    east, north = motion
    # As if all land lay at the level of the sea, so that each ridge can be as cold as it is high.
    lift = LAPSE * np.maximum(shrink(height, SMALL_W, SMALL_H), 0)
    fields = [
        (climate["warmth"] + lift - COLDEST) / (HOTTEST - COLDEST) * 255,
        # Half of the steps for deserts and steppes.
        np.sqrt(np.clip(climate["moisture"] / 4, 0, 1)) * 255,
        climate["ice"] * 255,
        127.5 + 127.5 * east / FARTHEST,
        127.5 + 127.5 * north / FARTHEST,
    ]
    beside = np.zeros((RIVERS_H, WIDE - RIVERS_W))
    more = [
        (climate["warmest"] + lift - COLDEST) / (HOTTEST - COLDEST) * 255,
        np.sqrt(np.clip(climate["rain"] / WETTEST, 0, 1)) * 255,
    ]
    beside[:SMALL_H, : 2 * SMALL_W] = np.concatenate(more, 1)
    picture = np.concatenate([encode(height), np.concatenate(fields, 1), np.concatenate([water * 255, beside], 1)], 0)
    image = Image.fromarray(np.clip(np.round(picture), 0, 255).astype(np.uint8))
    file = OUT / f"{name}.webp"
    image.save(file, quality=QUALITY, method=6)
    return file.stat().st_size


# --- Hills, bays and rivers --------------------------------------------------------------------------------------


EASTWARD = np.stack([-np.sin(BIG_LON), np.cos(BIG_LON), 0 * BIG_LON], -1)
NORTHWARD = np.cross(BIG, EASTWARD)
SQUARE_KM = (40_030 / WIDE) ** 2 * np.cos(BIG_LAT)
# How far bays and capes of our own shift the smooth coasts of the maps, degrees.
BEND = 1.5


def patterns():
    """Hills, ridges and bends on the Earth of today. They move with their plates, so a ridge stays with its rock."""
    points, _, _ = grid(2160, 1080)
    first, second = (np.clip(1 - 1.7 * np.abs(noise(points, *how)), 0, 1) for how in ((33, 60, 3), (35, 120, 2)))
    return noise(points, 31, 60, 3), 0.6 * first + 0.4 * second, noise(points, 32, 24, 5), noise(points, 36, 24, 5)


def larger(field):
    """A small field on the grid of the heights."""
    wrapped = np.concatenate([field[:, -4:], field, field[:, :4]], 1).astype(np.float32)
    times = WIDE // SMALL_W
    high = np.asarray(Image.fromarray(wrapped).resize((wrapped.shape[1] * times, HIGH), Image.BICUBIC), float)
    return high[:, 4 * times : -4 * times]


def detailed(plates, age, height, pattern, bend=BEND):
    """A map with ridges, hills and bays that belong to the plates, and the same with only the bays."""
    home, seam = plates.home(age)
    hills, ridges, east, north = (look_up(field, home) for field in pattern)
    if bend:
        aside = EASTWARD * east[..., None] + NORTHWARD * north[..., None]
        asked = BIG + np.radians(bend) * (1 - seam)[..., None] * aside
        height = look_up(height, asked / np.linalg.norm(asked, axis=-1, keepdims=True))
    return roughen(height, hills, ridges, seam), height


def water_on(height, climate, smooth=None):
    """Rivers by how much water they carry, and lakes, 0 to 1. Also the flow in km3 a year."""
    warmth, rain = larger(climate["warmth"]), np.maximum(larger(climate["rain"]), 0)
    could = thirst_of_air(warmth)
    # In dry air a river loses water on its way. That a fiftieth of its cells is water is our guess.
    flow, deep = rivers(height, runoff(rain, could), 0.02 * np.maximum(could - rain, 0), SQUARE_KM)
    drawn = width_of(flow)
    line = np.where(drawn > 0, 0.3 + 0.7 * drawn, 0)
    if smooth is not None:
        # Lakes only in hollows of the published map, and where more water comes than goes.
        _, hollow = rivers(smooth, 0 * rain, 0 * rain, SQUARE_KM)
        wet = larger(climate["moisture"]) > 1
        line = np.maximum(line, np.clip((hollow - 0.1) / 0.1, 0, 1) * wet)
    line = gaussian_filter(line, 0.8, mode=ROUND) * 1.9
    return shrink(np.clip(line, 0, 1), RIVERS_W, RIVERS_H), flow


# --- 540 million years ago to today: Scotese & Wright 2018 ---------------------------------------------------------


def published():
    out = {}
    for file in IN.glob("dem6/*/*Ma.nc"):
        out[int(re.search(r"_(\d+)Ma\.nc$", file.name)[1])] = file
    return out


def elevation(file):
    data = netCDF4.Dataset(file)
    z = np.asarray(data["z"][:], float) / 1000
    if data["latitude"][0] < data["latitude"][-1]:
        z = z[::-1]
    return shrink(z[:, :-1], WIDE, HIGH)


def temperatures():
    """Yearly means, Scotese et al. 2021."""
    out = {}
    for file in IN.glob("temps/*.nc"):
        data = netCDF4.Dataset(file)
        name = next(v for v in data.variables if "tas" in v)
        t = np.asarray(data[name][:], float)
        if data["northing"][0] < data["northing"][-1]:
            t = t[::-1]
        out[int(file.name[:3])] = t[:, :-1]
    # That of 65 shows the cold after the impact, which the story draws itself.
    del out[65]
    return out


def between(maps, age):
    """The mean of the maps before and after an age, by how close they are."""
    ages = sorted(maps)
    older = min((a for a in ages if a >= age), default=ages[-1])
    younger = max((a for a in ages if a <= age), default=ages[0])
    if older == younger:
        return maps[older]
    share = (age - younger) / (older - younger)
    return maps[younger] * (1 - share) + maps[older] * share


def painted():
    """The pictures of the PaleoAtlas, by age."""
    out = {}
    for file in ATLAS.glob("*Rasters*/*.jpg"):
        out[int(re.search(r"_(\d+)\.jpg$", file.name)[1])] = file
    return out


def painted_ice(file):
    """White ground in a picture of the atlas, without the snow on narrow mountains."""
    image = Image.open(file).convert("RGB").resize((720, 360), Image.BOX)
    rgb = np.stack([median_filter(np.asarray(image, float)[..., i], 5) for i in range(3)], -1)
    light, dark = rgb.max(-1), rgb.min(-1)
    white = (light > 165) & (light - dark < 34)
    lat = np.abs(90 - (np.arange(360) + 0.5) / 2)[:, None]
    white &= lat > 30
    white = binary_opening(white, iterations=4)
    ice = gaussian_filter(white.astype(float), 1.5, mode=ROUND)
    return shrink(ice, SMALL_W, SMALL_H)


def painted_height(file):
    """Elevation from the colours of the atlas, for ages that have a picture but no numbers. Rough."""
    image = Image.open(file).convert("RGB").resize((WIDE, HIGH), Image.BOX)
    rgb = np.stack([median_filter(np.asarray(image, float)[..., i], 7) for i in range(3)], -1)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    light = rgb.max(-1)
    sea = (b > r + 18) & (b > g)
    white = (light > 165) & (light - rgb.min(-1) < 34)
    # From the dark blue of the deep to the pale blue of the shelves.
    depth = -4.2 + 4.1 * np.clip((g - 62) / 85, 0, 1)
    warm = np.clip((r - b) / 110, 0, 1)
    land = 0.15 + 2.2 * warm**1.5
    height = np.where(sea, depth, land)
    # What lies below the painted ice is unknown: level land.
    height = np.where(white, 0.3, height)
    return gaussian_filter(height, 1.6, mode=ROUND)


def carry(plates, field, start, age, places=BIG):
    """Moves a map from one age to another with its plates. Also how far each cell is from any of them, degrees."""
    points, there, _ = plates.at(age)
    index = np.flatnonzero(there)
    flat = places.reshape(-1, 3)
    gap, nearest = cKDTree(points[index]).query(flat)
    carrier = plates.plates[index[nearest]]
    source = flat.copy()
    for plate in np.unique(carrier):
        mine = carrier == plate
        source[mine] = flat[mine] @ (plates.turn(plate, age) @ plates.turn(plate, start).T)
    away = np.degrees(gap).reshape(places.shape[:2])
    return [look_up(one, source.reshape(places.shape)) for one in field], away


def carried_height(plates, height, start, age):
    if start == age:
        return height
    (moved,), away = carry(plates, [height], start, age)
    # Far from any continent there is only deep sea.
    far = np.clip((away - 2) / 4, 0, 1)
    return moved * (1 - far) + np.minimum(moved, -4) * far


def simulated(model, plates, age):
    """The climate of an age between two simulations: both move with the land, and are mixed by how close they are."""
    ages = sorted({age // 10 * 10, -(-age // 10) * 10})
    out = {name: 0 for name in Climate.FIELDS}
    for one in ages:
        share = 1 if len(ages) == 1 else 1 - abs(one - age) / 10
        fields = [*model.at(one).values()]
        if one != age:
            fields, _ = carry(plates, fields, one, age, LITTLE)
        for name, field in zip(Climate.FIELDS, fields):
            out[name] = out[name] + share * field
    return out


# --- 1.8 billion to 690 million years ago: Cao et al. 2024 ----------------------------------------------------------


class MadeUpLand:
    """The continents of the model, with heights and coasts of our own: nobody knows the real ones."""

    def __init__(self, plates):
        self.plates = plates
        points, own = plates.points, plates.plates
        edge = np.full(len(points), np.inf)
        whole = cKDTree(points)
        gaps, near = whole.query(points, k=9)
        margin = (own[near] != own[:, None]).any(1) | (gaps[:, -1] > np.radians(0.5) * 2.1)
        edge, _ = cKDTree(points[margin]).query(points)
        self.edge = np.degrees(edge)
        broad = noise(points, 11, 3.5)
        fine = noise(points, 12, 16, 6)
        ridge = np.clip(1 - 1.6 * np.abs(noise(points, 13, 9, 6)), 0, 1)
        belts = np.exp(-(((self.edge - 2.4) / 1.8) ** 2)) * np.clip(noise(points, 14, 2.5) + 0.35, 0, 1)
        inside = np.clip(self.edge / 3, 0, 1)
        self.height = -0.2 + 0.5 * broad + 0.55 * fine + 0.3 * inside + 3.2 * belts * ridge**2
        self.floor = noise(BIG, 15, 9) * 0.25
        # Bends the outlines, which are smooth in the model, into bays and capes.
        bend = np.stack([noise(BIG, seed, 11, 6) for seed in (21, 22, 23)], -1)
        self.asked = BIG + np.radians(1.5) * bend
        self.asked /= np.linalg.norm(self.asked, axis=-1, keepdims=True)

    def at(self, age):
        points, there, _ = self.plates.at(age)
        index = np.flatnonzero(there)
        gap, near = cKDTree(points[index]).query(self.asked.reshape(-1, 3), k=4)
        weight = 1 / (gap + 1e-3) ** 2
        height = (self.height[index[near]] * weight).sum(1) / weight.sum(1)
        away = np.degrees(gap[:, 0])
        land = np.clip(1 - (away - 0.4) / 2.2, 0, 1)
        land = (land * land * (3 - 2 * land)).reshape(HIGH, WIDE)
        height = np.minimum(height.reshape(HIGH, WIDE), 4)
        return height * land + (-4.1 + self.floor) * (1 - land)


def usual_climate(mean, contrast, height):
    """By latitude, height and winds, for ages without a simulation."""
    level = np.maximum(shrink(height, SMALL_W, SMALL_H), 0)
    warmth = mean + contrast * (1 / 3 - np.sin(LITTLE_LAT) ** 2) - LAPSE * level
    wet = estimated_rain(height, warmth)
    return {
        "warmth": warmth,
        "warmest": warmth + 12 * np.abs(np.sin(LITTLE_LAT)),
        "moisture": 3 * wet**1.5,
        "rain": 2000 * wet * np.clip((warmth + 15) / 40, 0.05, 1),
        "ice": 0 * warmth,
    }


def on_all_cores(work, jobs):
    """Runs a function that only this process knows in copies of it."""
    global task
    task = work
    with get_context("fork").Pool() as pool:
        return pool.map(run_task, jobs, chunksize=1)


def run_task(job):
    return task(job)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.*"):
        old.unlink()

    pattern = patterns()
    scotese = Plates([MODEL / "PALEOMAP_PlateModel.rot"], [MODEL / "PALEOMAP_PlatePolygons.gpml"], 0.5)
    print("points of the younger model", len(scotese.points), flush=True)
    dems, warm, pictures = published(), temperatures(), painted()
    # Those of 1 and 66 show the last ice age and the winter after the impact, which the story draws itself.
    ice = {age: painted_ice(file) for age, file in pictures.items() if age not in (1, 66)}
    keys = {age: painted_height(pictures[age]) for age in (600, 690)}
    keys[540] = elevation(dems[540])
    ages = [*range(JOIN, 540, -10), *range(540, -1, -5)]

    def young(pair):
        age, after = pair
        if age in dems:
            smooth = elevation(dems[age])
            climate = simulated(Climate(SIMULATIONS), scotese, age)
            land = shrink(smooth, SMALL_W, SMALL_H) > 0
            painted = between(ice, age)
            # Snow that no summer melts is ice too, and the sea freezes for a part of the year.
            snow = np.clip((1 - climate["warmest"]) / 3, 0, 1)
            climate["ice"] = np.where(land, np.maximum(painted, snow), climate["frozen"])
        else:
            above = min(a for a in keys if a >= age)
            below = max(a for a in keys if a <= age)
            share = (age - below) / max(1, above - below)
            smooth = carried_height(scotese, keys[below], below, age) * (1 - share)
            smooth += carried_height(scotese, keys[above], above, age) * share
            climate = usual_climate(15, 34, smooth)
        still = np.zeros((SMALL_H, SMALL_W))
        solid = shrink(smooth, SMALL_W, SMALL_H) > -1.6
        motion = (still, still) if after is None else scotese.motion(age, after, solid)
        # The coasts of the last ages are known well.
        height, smooth = detailed(scotese, age, smooth, pattern, BEND * min(1, age / 20))
        water, flow = water_on(height, climate, smooth)
        if age == 0:
            today(flow)
        return save(f"{age}", height, water, climate, motion)

    total = sum(on_all_cores(young, list(zip(ages, ages[1:] + [None]))))
    print("540 to today and before", total / 1e6, "MB", flush=True)

    cao = Plates(
        [CAO / "1000_0_rotfile.rot", CAO / "1800_1000_rotfile.rot"], [CAO / "shapes_continents.gpmlz"], 0.5
    )
    print("points of the older model", len(cao.points), flush=True)
    land = MadeUpLand(cao)
    ages = list(range(OLDEST, JOIN - 1, -10))
    # Turned around the axis so that most continents stay where they are at the join. Longitudes are free.
    drift = np.radians(offset(scotese, cao))
    shift = int(round(np.degrees(drift) / 360 * WIDE))
    roll = lambda field: np.roll(field, shift * field.shape[1] // WIDE, 1)

    def old(pair):
        age, after = pair
        height, _ = detailed(cao, age, land.at(age), pattern, 0)
        still = np.zeros((SMALL_H, SMALL_W))
        motion = (still, still) if after is None else cao.motion(age, after)
        climate = usual_climate(18, 30, height)
        water, _ = water_on(height, climate)
        climate = {name: roll(field) for name, field in climate.items()}
        return save(f"old-{age}", roll(height), roll(water), climate, tuple(map(roll, motion)))

    total = sum(on_all_cores(old, list(zip(ages, ages[1:] + [None]))))
    print("older", total / 1e6, "MB", flush=True)

    tracks(scotese, cao, np.degrees(drift))
    mean_temperatures(warm)
    ice_ages()
    tsunami(elevation(dems[65]))


def today(flow):
    """The largest rivers of the map of today, to compare with measured ones."""
    print("largest flows of today, km3 a year:")
    left = flow.copy()
    for _ in range(12):
        row, column = np.unravel_index(np.argmax(left), left.shape)
        lat, lon = np.degrees(BIG_LAT[row, column]), np.degrees(BIG_LON[row, column])
        print(f"  {left[row, column]:6.0f} at {lat:.0f}, {lon:.0f}")
        left[(np.abs(BIG_LAT - BIG_LAT[row, column]) < 0.12) & (np.abs(BIG_LON - BIG_LON[row, column]) < 0.16)] = 0


def offset(one, other):
    """Degrees by which the second model has to turn at the join."""
    east = 0j
    for plate, lat, lon in ((201, -10, -55), (701, -28, 25), (501, 18, 78), (801, -28, 125), (802, -75, 60)):
        spot = np.array(pg.PointOnSphere(lat, lon).to_xyz())
        a, b = one.turn(plate, JOIN) @ spot, other.turn(plate, JOIN) @ spot
        east += complex(a[0], a[1]) * complex(b[0], -b[1])
    print("turned by", np.degrees(np.angle(east)))
    return np.degrees(np.angle(east))


# Points that names and events hang on: plates of the younger and of the older model, and where that is today.
SPOTS = {
    "laurentia": (101, 101, 55, -95),
    "baltica": (302, 302, 60, 27),
    "siberia": (401, 401, 64, 105),
    "south-america": (201, 201, -10, -55),
    "africa": (701, 701, 2, 22),
    "india": (501, 501, 21, 79),
    "australia": (801, 801, -25, 133),
    "antarctica": (802, 802, -80, 70),
    "north-china": (601, 601, 38, 112),
    "siberian-traps": (401, 401, 64, 100),
    "atlantic-traps": (714, 714, 30, -7),
    "deccan": (501, 501, 19, 75),
    "chicxulub": (101, 101, 21.29, -89.54),
    "vredefort": (701, 701, -26.9, 27.4),
    "sudbury": (101, 101, 46.6, -81.2),
    "himalaya": (501, 501, 28, 85),
    "sahara": (714, 714, 23, 10),
    "somerset": (315, 315, 51.2, -3.4),
    "ellesmere": (101, 101, 78, -82),
    "ischigualasto": (201, 201, -30, -67),
    "patagonia": (201, 201, -43, -69),
    "white-sea": (302, 302, 65, 39),
    "bavaria": (302, 302, 49, 11),
    "victoria": (801, 801, -37, 146),
    "west-antarctica": (802, 802, -74, -107),
    "greenland": (102, 102, 72, -40),
    "arabia": (503, 503, 23, 46),
    "appalachians": (101, 101, 37, -81),
    "caledonides": (301, 302, 62, 9),
    "zechstein": (315, 315, 54, 9),
    "emeishan": (611, 6024, 27, 102),
    "karoo": (701, 77030, -29.5, 28),
    "ferrar": (802, 80121, -77, 162),
    "parana": (201, 201, -26, -53),
    "east-greenland": (102, 102, 70, -26),
    "ethiopia": (716, 77521, 10, 39),
    "columbia": (129, 1731, 46, -119),
    "franklin": (101, 101, 72, -110),
    "midcontinent-rift": (101, 101, 47.5, -88),
    "grenville": (101, 10105, 46.5, -75),
    "mozambique-belt": (709, 713, -5, 37),
    "acraman": (801, 801, -32, 135.45),
    "manicouagan": (101, 101, 51.4, -68.7),
    "morokweng": (701, 77030, -26.5, 23.5),
    "popigai": (401, 401, 71.7, 111.2),
    "chesapeake": (109, 109, 37.3, -76),
    "rockies": (133, 10101, 41, -108),
    "andes": (201, 201, -20, -67),
}


def tracks(scotese, cao, drift):
    """Where each spot was, every ten million years, degrees."""
    out = {}
    for name, (young, old, lat, lon) in SPOTS.items():
        spot = np.array(pg.PointOnSphere(lat, lon).to_xyz())
        rows = []
        for age in range(0, OLDEST + 1, 10):
            model, plate = (scotese, young) if age <= JOIN else (cao, old)
            x, y, z = model.turn(plate, age) @ spot
            east = np.degrees(np.arctan2(y, x)) + (0 if age <= JOIN else drift)
            rows.append([round((east + 180) % 360 - 180, 1), round(np.degrees(np.arcsin(z)), 1)])
        out[name] = rows
    (CORE / "tracks.json").write_text(json.dumps({"step": 10, "spots": out}, separators=(",", ":")))


def mean_temperatures(warm):
    """The mean of the whole Earth for each map of Scotese et al. 2021."""
    lat = np.radians(90 - np.arange(180) - 0.5)[:, None]
    weight = np.cos(lat) * np.ones((180, 360))
    rows = [[age, round(float((t * weight).sum() / weight.sum()), 1)] for age, t in sorted(warm.items())]
    (CORE / "climate.json").write_text(json.dumps(rows, separators=(",", ":")))
    print(rows)


def ice_ages():
    """Ice on land, every 2,500 years for the last 80,000: PaleoMIST 1.0. One sheet, with its thickness above and the
    lakes that it dams below."""
    data = netCDF4.Dataset(IN / "in/ice/reconstruction_1_degree.nc")

    def cells(name):
        """From the lines of the grid to the middles of cells, north on top."""
        field = np.nan_to_num(np.asarray(data[name][:], float))
        if data["lat"][0] < data["lat"][-1]:
            field = field[:, ::-1]
        field = np.roll(field[..., :-1], 180, -1) if data["lon"][0] >= 0 else field[..., :-1]
        field = (field[:, :-1] + field[:, 1:]) / 2
        return (field + np.roll(field, -1, -1)) / 2

    ice, top, bare = cells("ice_thickness"), cells("paleo_topography"), cells("base_topography")
    square_km = np.cos(np.radians(90 - np.arange(180) - 0.5))[:, None] * (111.2**2)
    print("ice, million km3:", [round(float((t * square_km).sum() / 1e3 / 1e6), 1) for t in ice])

    def dammed(top, bare, ice):
        """How deep water would stand in front of the ice, m, in hollows that would drain without it."""
        depth = flood(top, top < 0)[0] - top
        without = flood(bare, bare < 0)[0] - bare
        return np.where((ice < 10) & (top > 0) & (without < depth - 10), depth, 0)

    lakes = [dammed(*of) for of in zip(top, bare, ice)]
    print("lakes, 1000 km2:", [round(float(((lake > 15) * square_km).sum() / 1e3)) for lake in lakes])
    shares = [np.sqrt(np.clip(ice / 4000, 0, 1)), np.clip(np.array(lakes) / 40, 0, 1)]
    down, across = -(-len(ice) // 6), 6
    sheet = np.zeros((2 * down * 180, across * 360))
    for half, share in enumerate(shares):
        for i, field in enumerate(share):
            row, column = (half * down + i // across) * 180, i % across * 360
            sheet[row : row + 180, column : column + 360] = field
    Image.fromarray(np.round(sheet * 255).astype(np.uint8)).save(OUT / "ice-ages.webp", quality=82, method=6)
    print("years", list(np.asarray(data["time"][:])[:3]), "ice sheet file", (OUT / "ice-ages.webp").stat().st_size)


# --- The wave of the great impact ----------------------------------------------------------------------------------


def tsunami(height_km):
    """Hours until the wave of the impact reaches each place: the fastest way over water, at the speed of long waves,
    the root of g times the depth. The first 220 km take ten minutes, as in Range et al. 2022, for close to the crater the
    wave is far higher than the sea is deep."""
    wide, high = 720, 360
    height = shrink(height_km, wide, high)
    places, _, lat = grid(wide, high)
    rows = json.loads((CORE / "tracks.json").read_text())["spots"]["chicxulub"]
    # 66 million years ago, between two rows ten million years apart.
    lon, north = (np.radians(rows[6][k] * 0.4 + rows[7][k] * 0.6) for k in (0, 1))
    crater = np.array([np.cos(north) * np.cos(lon), np.cos(north) * np.sin(lon), np.sin(north)])
    away = np.arccos(np.clip(places @ crater, -1, 1)) * 6371
    sea = (height < -0.01) | (away < 60)
    speed = np.sqrt(9.81 * np.maximum(-height, 0.03) * 1000) * 3.6
    speed = np.where(away < 220, np.maximum(speed, 1320), speed).ravel()
    wet, flat, cells = sea.ravel(), places.reshape(-1, 3), np.arange(wide * high).reshape(high, wide)
    starts, ends, hours = [], [], []
    # To all neighbours up to four cells away, or the wave would have corners.
    for down in range(0, 5):
        for right in range(-4, 5):
            if np.gcd(down, right) != 1 or (down, right) <= (0, 0):
                continue
            one = cells[: high - down].ravel()
            two = np.roll(cells, -right, 1)[down:].ravel()
            half = np.roll(cells, -(right // 2), 1)[down // 2 : high - down + down // 2].ravel()
            open_ = wet[one] & wet[two] & wet[half]
            one, two, half = one[open_], two[open_], half[open_]
            km = np.linalg.norm(flat[one] - flat[two], axis=1) * 6371
            starts.append(one)
            ends.append(two)
            hours.append(km * (1 / speed[one] + 1 / speed[two] + 1 / speed[half]) / 3)
    size = wide * high
    ways = csr_matrix((np.concatenate(hours), (np.concatenate(starts), np.concatenate(ends))), (size, size))
    source = int(np.argmin(np.where(wet, away.ravel(), np.inf)))
    arrival = dijkstra(ways, directed=False, indices=source)
    share = lambda limit: (np.cos(lat).ravel() * (arrival < limit)).sum() / (np.cos(lat).ravel() * wet).sum()
    print("share of the sea after 1, 4, 24, 48 hours", [round(float(share(h)), 3) for h in (1, 4, 24, 48)])

    # Land takes the hour of the closest coast, so that the map can be blended up to the shore.
    known = np.isfinite(arrival)
    filled = arrival.copy()
    filled[~known] = arrival[known][cKDTree(flat[known]).query(flat[~known])[1]]
    picture = filled.reshape(high, wide)
    picture = np.where(sea, gaussian_filter(picture, 0.7, mode=ROUND), picture)
    # South first, as a graphics card counts rows.
    (OUT / "wave.bin").write_bytes(picture[::-1].astype("<f2").tobytes())

    # Where the front is for the name on it: as close as it gets to the way that the camera takes.
    camera = [(0, -62, 23), (0.4, -62, 18), (1.6, -66, 8), (5, -100, 0), (16, -172, -6), (48, -232, -4)]
    way = []
    for hour in np.geomspace(1 / 6, 46, 48):
        view = [np.radians(np.interp(np.log(hour + 0.1), [np.log(c[0] + 0.1) for c in camera], [c[k] for c in camera])) for k in (1, 2)]
        middle = np.array([np.cos(view[1]) * np.cos(view[0]), np.cos(view[1]) * np.sin(view[0]), np.sin(view[1])])
        front = known & (np.abs(arrival - hour) < 0.05 + 0.02 * hour)
        best = np.flatnonzero(front)[np.argmax(flat[front] @ middle)]
        x, y, z = flat[best]
        way.append([round(float(hour), 2), round(float(np.degrees(np.arctan2(y, x))), 1), round(float(np.degrees(np.arcsin(z))), 1)])
    (CORE / "wave.json").write_text(json.dumps(way, separators=(",", ":")))


if __name__ == "__main__":
    main()
