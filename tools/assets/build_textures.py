"""Shrink surface maps to compact WebP files.

All maps are equirectangular with longitude 0 in the middle and north up. Relief maps hold surface
slopes: red = east, green = north, 0.5 = flat.

    build_textures.py <stellarium-textures> <three-globe-img> <qt3d-solarsystemscope> <wakusei-textures> <chikyu-textures> <astraeus-textures>
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

OUT = Path(__file__).resolve().parents[2] / "public" / "data" / "textures"

# Stellarium's maps are 512 pixels wide. They stay in use where the sharper maps we found are not
# observations: wakusei-planets fills gaps in Io, Europa, Ganymede, Callisto, Titan, Ceres, Pluto,
# Charon and the moons of Uranus with generated terrain.
STELLARIUM = "deimos uranus ganymede callisto miranda ariel umbriel titania oberon charon ceres".split()

# Name: (file, colour saturation). Solar System Scope's colours are stronger than photographs.
SOLAR_SYSTEM_SCOPE = {
    "mercury": ("mercurymap.jpg", 0.75),
    "mars": ("marsmap2k.jpg", 0.85),
    "jupiter": ("jupitermap.jpg", 1.0),
    "saturn": ("saturnmap.jpg", 1.0),
    "neptune": ("neptunemap.jpg", 0.5),
    "moon": ("moonmap2k.jpg", 1.0),
    "sun": ("sunmap.jpg", 1.0),
}
RELIEF = {
    "mercury": "mercurynormal.jpg",
    "earth": "earthnormal2k.jpg",
    "moon": "moonnormal2k.jpg",
    "mars": "marsnormal2k.jpg",
}

# Triton's published map has strongly enhanced colours.
WAKUSEI = {"phobos": 1.0, "mimas": 1.0, "enceladus": 1.0, "tethys": 1.0, "dione": 1.0, "rhea": 1.0,
           "iapetus": 1.0, "vesta": 1.0, "triton": 0.7}


def save(image, name, width=None, saturation=1.0, quality=82):
    if width and width < image.width:
        image = image.resize((width, width // 2), Image.Resampling.LANCZOS)
    if saturation != 1.0:
        image = ImageEnhance.Color(image).enhance(saturation)
    image.save(OUT / f"{name}.webp", quality=quality, method=6)


def city_lights(image):
    """Red = city lights, green = their glow in the air, both without the blue moonlit ground."""
    red, _, blue = np.moveaxis(np.asarray(image.convert("RGB"), dtype=np.float32), 2, 0)
    # The ground is bluish and the lights are yellow, so red without its share of blue is light.
    # What is left of the red deserts stays below 6.
    light = np.clip((red - 0.52 * blue - 6) / 107, 0, 1)
    # Blur across the date line, where the left and right edges meet.
    margin = 32
    around = Image.fromarray(np.uint8(np.pad(light, ((0, 0), (margin, margin)), "wrap") * 255))
    glow = np.asarray(around.filter(ImageFilter.GaussianBlur(5)), dtype=np.float32)[:, margin:-margin]
    # The power lifts small towns, which would otherwise be lost between two big ones.
    bands = light**0.6 * 255, np.minimum(glow * 2.2, 255), np.zeros_like(light)
    return Image.fromarray(np.uint8(np.dstack(bands)))


def half_turn(pixels):
    """Moves longitude 0 from the left edge to the middle."""
    return np.roll(pixels, pixels.shape[1] // 2, axis=1)


def paint_gaps(pixels, gaps):
    """Gives the parts that no spacecraft photographed the plain mean colour of the rest."""
    painted = pixels.copy()
    painted[gaps] = pixels[~gaps].mean(axis=0)
    # JPEG blurs the edge of the black parts, so a thin line along it is mixed from both sides.
    edge = Image.fromarray(np.uint8(gaps * 255)).filter(ImageFilter.MaxFilter(5))
    soft = np.asarray(edge.filter(ImageFilter.GaussianBlur(1.5)), dtype=np.float32)[..., None] / 255
    return painted * (1 - soft) + pixels[~gaps].mean(axis=0) * soft


def as_image(pixels):
    return Image.fromarray(np.uint8(np.clip(np.rint(pixels), 0, 255)))


def europa(astraeus, stellarium):
    """The sharp mosaic is grey, so its colours come from the older, softer map."""
    grey = Image.open(astraeus / "europa-2k.jpg").convert("L")
    grey = half_turn(np.asarray(grey, dtype=np.float32))[..., None]
    soft = Image.open(stellarium / "europa.png").convert("RGB").resize(grey.shape[1::-1], Image.Resampling.BICUBIC)
    colour = np.asarray(soft.filter(ImageFilter.GaussianBlur(12)), dtype=np.float32)
    colour /= colour.mean(axis=2, keepdims=True)
    # Black only occurs beyond 78 degrees south, where there are no pictures.
    gaps = grey[..., 0] < 12
    gaps[:900] = False
    return as_image(paint_gaps(grey * colour, gaps))


def titan(astraeus, stellarium):
    """The ground in infrared light, in the orange of the haze above it."""
    # The map was cut out of a labelled picture and still has a thin black frame.
    ground = Image.open(astraeus / "titan-4k.jpg").convert("L").crop((11, 12, 4084, 2047))
    ground = half_turn(np.asarray(ground.resize((2048, 1024), Image.Resampling.LANCZOS), dtype=np.float32))
    haze = np.asarray(Image.open(stellarium / "titan.png").convert("RGB"), dtype=np.float32).mean(axis=(0, 1))
    return as_image(ground[..., None] * haze / haze.max())


def pluto(astraeus):
    image = Image.open(astraeus / "pluto-4k.jpg").convert("RGB").resize((2048, 1024), Image.Resampling.LANCZOS)
    pixels = half_turn(np.asarray(image, dtype=np.float32))
    # The far south was in its long polar night when New Horizons came by.
    gaps = pixels.max(axis=2) < 14
    gaps[:640] = False
    pixels = paint_gaps(pixels, gaps)
    # The app spreads faint colour differences up to 2.6 times. These are strong already, and would turn
    # ice that is merely less red than the rest cyan. Shrunk by as much, they come out as published.
    grey = pixels.mean(axis=2, keepdims=True)
    cast = grey * (pixels.mean(axis=(0, 1)) / pixels.mean())
    return as_image(cast + (pixels - cast) / 2.6)


def main():
    stellarium, globe, scope, wakusei, chikyu, astraeus = map(Path, sys.argv[1:7])
    for name in STELLARIUM:
        save(Image.open(stellarium / f"{name}.png").convert("RGB"), name)
    for name, (file, saturation) in SOLAR_SYSTEM_SCOPE.items():
        save(Image.open(scope / file).convert("RGB"), name, saturation=saturation)
    for name, saturation in WAKUSEI.items():
        save(Image.open(wakusei / f"{name}-1024.webp").convert("RGB"), name, saturation=saturation, quality=86)
    save(Image.open(astraeus / "io-2k.jpg").convert("RGB"), "io")
    save(europa(astraeus, stellarium), "europa")
    save(titan(astraeus, stellarium), "titan")
    save(pluto(astraeus), "pluto")
    for name, file in RELIEF.items():
        east, north, up = Image.open(scope / file).convert("RGB").split()
        # A constant third channel compresses to nothing; the shader does not need it.
        save(Image.merge("RGB", (east, north, up.point(lambda _: 128))), f"{name}-relief", quality=80)

    # This map has south at the top: Maxwell Montes, at 65 N 3 E, is near the bottom.
    venus = Image.open(scope / "venusmap.jpg").convert("RGB").transpose(Image.Transpose.ROTATE_180)
    save(venus, "venus")
    # Red = cloud cover, green = open water, which reflects the Sun.
    clouds = Image.open(scope / "earthcloudmapspec.jpg").convert("L")
    water = Image.open(scope / "earthspec2k.jpg").convert("L").resize(clouds.size)
    save(Image.merge("RGB", (clouds, water, Image.new("L", clouds.size))), "earth-clouds", quality=78)

    save(Image.open(globe / "earth-blue-marble.jpg").convert("RGB"), "earth", 2048)
    save(city_lights(Image.open(chikyu / "night-2048.webp")), "earth-night", quality=80)
    save(Image.open(stellarium / "milkyway.png").convert("RGB"), "milky-way", quality=75)
    # One row of pixels from 74,794 to 137,035 km, with opacity as alpha.
    Image.open(wakusei / "saturn-ring-2048.webp").convert("RGBA").save(OUT / "saturn-rings.webp", lossless=True)


if __name__ == "__main__":
    main()
