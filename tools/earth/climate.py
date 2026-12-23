"""Rain, warmth and sea ice of the ancient Earth, from the simulations of Li et al. 2022: one every 10 million years."""

import netCDF4
import numpy as np

# Maps are 288 by 144 cells, north on top, from 180 degrees west on.
WIDE, HIGH = 288, 144
# The sea freezes at this temperature, degrees C.
FREEZING = -1.8


def onto_map(field, lat):
    """From the grid of the model, whose rows and columns lie on the lines of 0 degrees, to the middles of cells."""
    field = np.roll(field, WIDE // 2, -1)
    field = (field + np.roll(field, -1, -1)) / 2
    middles = 90 - (np.arange(HIGH) + 0.5) / HIGH * 180
    row = np.interp(middles, lat, np.arange(len(lat)))
    low = np.floor(row).astype(int)
    share = (row - low)[:, None]
    return field[..., low, :] * (1 - share) + field[..., low + 1, :] * share


def dryness(warmth, rain, summer_share):
    """Rain against what a place needs not to be dry, by the rule of Köppen as Peel et al. 2007 put it: below 0.5 is
    desert, below 1 steppe. Warmth is the mean of the year in degrees C, rain in mm a year."""
    needs = 20 * warmth + np.where(summer_share > 0.7, 280, np.where(summer_share < 0.3, 0, 140))
    return rain / np.maximum(needs, 40)


class Climate:
    FIELDS = ("warmth", "warmest", "rain", "moisture", "frozen")

    def __init__(self, file):
        self.data = netCDF4.Dataset(file)
        self.lat = np.asarray(self.data["lat"][:], float)

    def at(self, age):
        """What the model gives for a multiple of ten million years up to 540."""
        index = 54 - age // 10
        monthly = lambda name: onto_map(np.asarray(self.data[name][index], float), self.lat)
        warmth, rain = monthly("T"), np.maximum(monthly("P"), 0)
        year = rain.sum(0)
        half = np.where(np.arange(HIGH)[:, None] < HIGH // 2, rain[3:9].sum(0), year - rain[3:9].sum(0))
        mean = warmth.mean(0)
        return {
            "warmth": mean,
            "warmest": warmth.max(0),
            "rain": year,
            "moisture": dryness(mean, year, half / np.maximum(year, 1)),
            "frozen": (warmth < FREEZING).mean(0),
        }


def thirst_of_air(warmth):
    """Water that could evaporate, mm a year (Holdridge 1947: 58.93 for every degree between 0 and 30)."""
    return 58.93 * np.clip(warmth, 0, 30)


def runoff(rain, could_evaporate):
    """What is left of the rain for the rivers, mm a year (Budyko 1974)."""
    phi = could_evaporate / np.maximum(rain, 1)
    safe = np.maximum(phi, 1e-6)
    share = np.sqrt(safe * np.tanh(1 / safe) * (1 - np.exp(-safe)))
    return rain * (1 - np.clip(share, 0, 1))
