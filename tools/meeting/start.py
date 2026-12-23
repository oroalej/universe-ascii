"""Builds the Milky Way and Andromeda out of particles, at one moment on their way to each other. See README.md.

start.py TIME TRACK OUT SCALE, in the folder with the program `nbody`. TRACK is from `orbits`, and SCALE makes
the number of particles smaller for a quick try.
"""

import subprocess
import sys

import numpy as np

G = 4.30091e-6  # kpc (km/s)^2 per solar mass
CRITICAL = 127.4  # critical density of the universe, solar masses per kpc^3
SOFT = 0.35  # kpc, as in nbody.c
rng = np.random.default_rng(7)

# Masses in Suns and lengths in kpc. `stability` is the Q of Toomre: discs above 1 do not fall to pieces.
# Gas is thin in the middle and thickest at the root of `hole` times `length`. It ends at `edge`.
MILKY_WAY = {
    "concentration": 10,
    "disc": {"mass": 3.5e10, "length": 2.6, "height": 0.3, "count": 56000},
    "bulge": {"mass": 1.5e10, "length": 0.55, "count": 24000},
    "gas": {"mass": 1.22e10, "length": 7, "hole": 4, "edge": 25, "height": 0.1, "count": 32000},
    "halo": {"count": 170000},
    "stability": 1.3,
    "spin": [0, 0, -1.0],
}
ANDROMEDA = {
    "concentration": 15,
    "disc": {"mass": 7e10, "length": 5.3, "height": 0.5, "count": 80000},
    "bulge": {"mass": 3.75e10, "length": 0.6, "count": 42000},
    "gas": {"mass": 1.05e10, "length": 6, "hole": 17, "edge": 30, "height": 0.1, "count": 28000},
    "halo": {"count": 190000},
    "stability": 1.3,
    "spin": [-0.412, -0.767, -0.492],
}


PARTS = ("disc", "bulge", "gas", "halo")


def integrate(values, over):
    """Running sum by the trapezoidal rule."""
    return np.concatenate([[0], np.cumsum(0.5 * (values[1:] + values[:-1]) * np.diff(over))])


def directions(count):
    z, angle = rng.uniform(-1, 1, count), rng.uniform(0, 2 * np.pi, count)
    flat = np.sqrt(1 - z * z)
    return np.stack([flat * np.cos(angle), flat * np.sin(angle), z], 1)


def energies(density, psi):
    """How many stars have each energy in a round group that keeps its shape: Eddington 1916."""
    p, q = psi[::-1], density[::-1]
    energy = np.geomspace(p[0] * 1.0001, p[-1], 500)
    slope = np.gradient(q, p)
    u = np.linspace(0, 1, 1500)
    # With psi = E (1 - u^2) the integral has no singular end.
    integral = [
        np.trapezoid(np.interp(e * (1 - u * u), p, slope, left=0) * 2 * np.sqrt(e), u) for e in energy
    ]
    return energy, np.maximum(np.gradient(integral, energy) / (np.sqrt(8) * np.pi**2), 0)


def draw_round(r, density, inside, psi, count, edge):
    """Places and velocities in a halo or a bulge."""
    within = r <= edge
    radius = np.interp(rng.uniform(0, 1, count) * inside[within][-1], inside[within], r[within])
    energy, number = energies(density, psi)
    depth = np.interp(radius, r, psi)
    share = np.linspace(0, 1, 200)
    grid = np.geomspace(depth.min(), depth.max(), 300)
    most = np.array(
        [np.max(np.interp(p * (1 - share**2), energy, number, left=0) * share**2) for p in grid]
    )
    # The very outermost have no energy to spare, and stay at rest.
    speed, todo = np.zeros(count), np.flatnonzero(np.interp(depth, grid, most) > 1e-9 * most.max())
    while len(todo):
        part, p = rng.uniform(0, 1, len(todo)), depth[todo]
        chance = np.interp(p * (1 - part * part), energy, number, left=0) * part * part
        taken = rng.uniform(0, 1.05, len(todo)) * np.interp(p, grid, most) < chance
        speed[todo[taken]] = part[taken] * np.sqrt(2 * p[taken])
        todo = todo[~taken]
    return radius[:, None] * directions(count), speed[:, None] * directions(count)


def disc_places(length, height, count):
    u = np.linspace(0, 7, 3000)
    inside = 1 - (1 + u) * np.exp(-u)
    radius = np.interp(rng.uniform(0, inside[-1], count), inside, u) * length
    angle = rng.uniform(0, 2 * np.pi, count)
    z = height * np.arctanh(rng.uniform(-0.999, 0.999, count))
    return radius, angle, np.stack([radius * np.cos(angle), radius * np.sin(angle), z], 1)


def disc_velocities(disc, stability, radius, angle, pull):
    """Nearly round orbits, with the spread that keeps a disc stable: Hernquist 1993, ApJS 86, 389."""
    length, count = disc["length"], len(radius)
    inward = -(pull[:, 0] * np.cos(angle) + pull[:, 1] * np.sin(angle))
    edges = np.concatenate([np.linspace(0, 2 * length, 17), np.linspace(2 * length, 7 * length, 16)[1:]])
    middles = 0.5 * (edges[1:] + edges[:-1])
    ring = np.digitize(radius, edges) - 1
    # Speed of a round orbit, squared, from the pull that the particles really feel.
    round2 = np.array(
        [np.mean((inward * radius)[ring == k]) if (ring == k).any() else np.nan for k in range(len(middles))]
    )
    known = ~np.isnan(round2)
    round2 = np.maximum(np.interp(middles, middles[known], round2[known]), 1)
    curve = np.polyfit(np.log(middles), np.log(round2), 6)

    def on_curve(q):
        return np.log(np.clip(q, middles[0], middles[-1]))

    def speed2(q):
        return np.exp(np.polyval(curve, on_curve(q)))

    def swing(q):
        """How often a star swings in and out during one lap, squared."""
        return np.clip(2 + np.polyval(np.polyder(curve), on_curve(q)), 1, 4)

    def surface(q):
        return disc["mass"] / (2 * np.pi * length**2) * np.exp(-q / length)

    r = np.maximum(radius, 0.15)
    v2, laps2 = speed2(r), swing(r)
    mark = 2.2 * length
    spread = stability * 3.36 * G * surface(mark) / np.sqrt(speed2(mark) / mark**2 * swing(mark))
    out = np.minimum(spread * np.exp(-(r - mark) / (2 * length)), 0.45 * np.sqrt(v2))
    up = np.sqrt(np.pi * G * surface(r) * disc["height"])
    around = out * np.sqrt(laps2) / 2
    mean = np.sqrt(np.maximum(v2 + out**2 * (1 - laps2 / 4 - r / length), 0.1 * v2))

    def scatter(width):
        return np.clip(rng.normal(0, 1, count), -2.5, 2.5) * width

    vr, vp, vz = scatter(out), mean + scatter(around), scatter(up)
    print("  round orbits at 8.1 kpc:", round(float(np.sqrt(speed2(8.12)))), "km/s")
    cos, sin = np.cos(angle), np.sin(angle)
    return np.stack([vr * cos - vp * sin, vr * sin + vp * cos, vz], 1)


def gas_places(gas, count):
    """McMillan 2017, eq. 4."""
    r = np.linspace(0.05, gas["edge"], 3000)
    inside = integrate(r * np.exp(-gas["hole"] / r - r / gas["length"]), r)
    radius = np.interp(rng.uniform(0, inside[-1], count), inside, r)
    angle = rng.uniform(0, 2 * np.pi, count)
    z = 2 * gas["height"] * np.arctanh(rng.uniform(-0.99, 0.99, count))
    return radius, angle, np.stack([radius * np.cos(angle), radius * np.sin(angle), z], 1)


def gas_velocities(radius, angle, pull):
    """Round orbits: clouds that cross would run into each other."""
    round2 = -(pull[:, 0] * np.cos(angle) + pull[:, 1] * np.sin(angle)) * radius
    order = np.argsort(radius)
    window = max(20, len(radius) // 100)
    sums = np.concatenate([[0], np.cumsum(np.pad(round2[order], (window, window), "edge"))])
    smooth = np.empty(len(radius))
    smooth[order] = (sums[2 * window + 1 :] - sums[: -2 * window - 1]) / (2 * window + 1)
    speed = np.sqrt(np.maximum(smooth, 1))
    return np.stack([-speed * np.sin(angle), speed * np.cos(angle), np.zeros(len(radius))], 1)


def galaxy(mass, model, scale):
    """Masses, places and velocities of the disc, the bulge, the gas and the halo, and where each part begins."""
    disc, bulge, gas = model["disc"], model["bulge"], model["gas"]
    discs, bulges, clouds, halos = (int(model[part]["count"] * scale) for part in PARTS)
    dark = mass - disc["mass"] - bulge["mass"] - gas["mass"]
    r200 = np.cbrt(3 * mass / (4 * np.pi * 200 * CRITICAL))
    r = np.geomspace(1e-2, 3 * r200, 4000)
    x = r * model["concentration"] / r200
    # Navarro, Frenk & White 1996, faded out around r200.
    halo = 1 / (x * (1 + x) ** 2) / np.cosh(r / (0.9 * r200)) ** 2
    in_halo = integrate(halo * r**2, r) * 4 * np.pi
    halo, in_halo = halo * dark / in_halo[-1], in_halo * dark / in_halo[-1]
    # Hernquist 1990.
    a = bulge["length"]
    in_bulge = bulge["mass"] * r**2 / (r + a) ** 2
    ball = bulge["mass"] * a / (2 * np.pi * r * (r + a) ** 3)
    in_disc = disc["mass"] * (1 - (1 + r / disc["length"]) * np.exp(-r / disc["length"]))
    in_gas = integrate(np.where(r < gas["edge"], r * np.exp(-gas["hole"] / r - r / gas["length"]), 0), r)
    total = in_halo + in_bulge + in_disc + in_gas * gas["mass"] / in_gas[-1]
    pull = G * total / (r * r + SOFT**2)
    psi = integrate(pull[::-1], -r[::-1])[::-1] + G * total[-1] / r[-1]

    halo_x, halo_v = draw_round(r, halo, in_halo, psi, halos, 3 * r200)
    bulge_x, bulge_v = draw_round(r, ball, in_bulge, psi, bulges, 12)
    radius, angle, disc_x = disc_places(disc["length"], disc["height"], discs)
    gas_radius, gas_angle, gas_x = gas_places(gas, clouds)
    masses = np.concatenate(
        [
            np.full(discs, disc["mass"] / discs),
            np.full(bulges, bulge["mass"] / bulges),
            np.full(clouds, gas["mass"] / clouds),
            np.full(halos, dark / halos),
        ]
    )
    places = np.concatenate([disc_x, bulge_x, gas_x, halo_x])
    velocities = np.concatenate([np.zeros((discs, 3)), bulge_v, np.zeros((clouds, 3)), halo_v])
    # The first stars, the gas, the dark matter, and the end.
    begins = np.cumsum([0, discs + bulges, clouds, halos])
    write("still.bin", masses, places, velocities, begins[2], clouds)
    subprocess.check_call(["./nbody", "still.bin", "pull.bin"])
    felt = np.fromfile("pull.bin", "f4").reshape(-1, 3)
    velocities[:discs] = disc_velocities(disc, model["stability"], radius, angle, felt[:discs])
    floating = slice(begins[1], begins[2])
    velocities[floating] = gas_velocities(gas_radius, gas_angle, felt[floating])
    places -= np.average(places, 0, masses)
    velocities -= np.average(velocities, 0, masses)
    return masses, places, velocities, begins


def write(name, masses, places, velocities, stars, gas):
    with open(name, "wb") as file:
        np.array([len(masses), stars, gas], "i4").tofile(file)
        for column in (masses, *places.T, *velocities.T):
            column.astype("f4").tofile(file)


def turned(spin):
    """Columns are the axes of a disc that spins around `spin`."""
    axis = np.array(spin) / np.linalg.norm(spin)
    along = np.cross([0, 0, 1.0], axis)
    size = np.linalg.norm(along)
    along = along / size if size > 1e-6 else np.array([1.0, 0, 0])
    return np.stack([along, np.cross(axis, along), axis], 1)


def main():
    time, track, out, scale = float(sys.argv[1]), np.loadtxt(sys.argv[2]), sys.argv[3], float(sys.argv[4])
    row = track[np.argmin(abs(track[:, 0] - time))]
    states = row[1:].reshape(4, 8)[:2]
    place, velocity, mass = states[:, 1:4], states[:, 4:7], states[:, 7]
    place = place - np.average(place, 0, mass)
    velocity = velocity - np.average(velocity, 0, mass)
    parts = []
    for i, model in enumerate((MILKY_WAY, ANDROMEDA)):
        print(["Milky Way", "Andromeda"][i])
        masses, x, v, begins = galaxy(mass[i], model, scale)
        axes = turned(model["spin"])
        parts.append((masses, x @ axes.T + place[i], v @ axes.T + velocity[i], begins))
    # The stars of both come first, then the gas and the dark matter.
    pieces = [
        [column[begins[k] : begins[k + 1]] for column in columns] for k in range(3) for *columns, begins in parts
    ]
    clouds = sum(begins[2] - begins[1] for *_, begins in parts)
    stars = sum(begins[2] for *_, begins in parts)
    write(out, *(np.concatenate(columns) for columns in zip(*pieces)), stars, clouds)


if __name__ == "__main__":
    main()
