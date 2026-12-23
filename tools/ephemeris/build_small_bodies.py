"""Build trajectories for dwarf planets, asteroids and comets.

Five large asteroids come straight from JPL's DE441 small-body kernel. The rest start from JPL SBDB
elements and are integrated with ASSIST, which uses the same force model as JPL's own small-body
integrator: Sun, planets, Moon, 16 massive asteroids, relativity, J2, and outgassing for comets.

The outgassing of Borisov and 3I/ATLAS is shifted in time against their distance from the Sun: it peaks
65 days before perihelion for one and 28 days after it for the other. ASSIST does not have that. `Delayed`
adds it, with the same bodies taken from ASSIST's ephemeris.
"""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import assist
import numpy as np
import rebound
from jplephem.spk import SPK

from common import J2000, de440, fit_adaptive, read_manifest, sb441, update_manifest, write_pack, year_to_tdb

AU_KM = 149597870.7
GM_SUN_AU_DAY = 132712440041.279419 * 86400**2 / AU_KM**3
C_AU_DAY = 299792.458 * 86400 / AU_KM
OBLIQUITY = np.radians(84381.448 / 3600)
TOLERANCE_KM = 1.0
KERNEL_BODIES = {"ceres": 2000001, "pallas": 2000002, "vesta": 2000004, "hygiea": 2000010, "psyche": 2000016}
KERNEL_YEARS = (1800, 2200)


def in_ellipse(body):
    """Position and velocity in the plane of a closed orbit, x towards perihelion."""
    mu, e = GM_SUN_AU_DAY, body["e"]
    a = body.get("a") or body["q"] / (1 - e)
    if "M" in body:
        mean = np.radians(body["M"])
    else:
        mean = np.sqrt(mu / a**3) * (body["epochJd"] - body["tpJd"])
    mean = (mean + np.pi) % (2 * np.pi) - np.pi
    anomaly = mean + np.sign(mean) * 0.85 * e
    for _ in range(200):
        step = (anomaly - e * np.sin(anomaly) - mean) / (1 - e * np.cos(anomaly))
        anomaly -= step
        if abs(step) < 1e-15:
            break
    b = np.sqrt(1 - e * e)
    rate = np.sqrt(mu / a**3) / (1 - e * np.cos(anomaly))
    p = np.array([a * (np.cos(anomaly) - e), a * b * np.sin(anomaly), 0])
    v = np.array([-a * np.sin(anomaly) * rate, a * b * np.cos(anomaly) * rate, 0])
    return p, v


def in_hyperbola(body):
    """The same for an orbit that never closes: a visitor from another star."""
    mu, e = GM_SUN_AU_DAY, body["e"]
    a = body["q"] / (e - 1)
    motion = np.sqrt(mu / a**3)
    mean = motion * (body["epochJd"] - body["tpJd"])
    anomaly = np.arcsinh(mean / e)
    for _ in range(200):
        step = (e * np.sinh(anomaly) - anomaly - mean) / (e * np.cosh(anomaly) - 1)
        anomaly -= step
        if abs(step) < 1e-15:
            break
    b = np.sqrt(e * e - 1)
    rate = motion / (e * np.cosh(anomaly) - 1)
    p = np.array([a * (e - np.cosh(anomaly)), a * b * np.sinh(anomaly), 0])
    v = np.array([-a * np.sinh(anomaly) * rate, a * b * np.cosh(anomaly) * rate, 0])
    return p, v


def heliocentric_state(body):
    """Osculating elements to position and velocity, ICRF, au and au/day, at the element epoch."""
    p, v = in_hyperbola(body) if body["e"] > 1 else in_ellipse(body)

    def rz(t):
        return np.array([[np.cos(t), -np.sin(t), 0], [np.sin(t), np.cos(t), 0], [0, 0, 1]])

    def rx(t):
        return np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]])

    r = rx(OBLIQUITY) @ rz(np.radians(body["node"])) @ rx(np.radians(body["i"])) @ rz(np.radians(body["peri"]))
    return r @ p, r @ v


class Integrated:
    """Barycentric positions in km for any array of dates, integrated outwards from the epoch."""

    def __init__(self, body, ephem):
        self.body, self.ephem = body, ephem
        self.epoch = body["epochJd"] - ephem.jd_ref
        if body.get("DT") and type(self) is Integrated:
            print(f"  {body['id']}: ASSIST has no DT (delayed outgassing); A1-A3 are used without it")

    def _run(self, times):
        out = np.empty((3, len(times)))
        sim = rebound.Simulation()
        sun = self.ephem.get_particle("sun", self.epoch)
        p, v = heliocentric_state(self.body)
        sim.add(x=p[0] + sun.x, y=p[1] + sun.y, z=p[2] + sun.z,
                vx=v[0] + sun.vx, vy=v[1] + sun.vy, vz=v[2] + sun.vz)
        sim.t = self.epoch
        # Apophis passes 38,000 km from Earth's centre in 2029. Rounding noise there would drive the
        # adaptive step towards zero; 86 seconds is still far below the hours-long encounter.
        sim.ri_ias15.min_dt = 1e-3
        extras = assist.Extras(sim, self.ephem)
        if "A1" in self.body:
            extras.particle_params = np.array([self.body["A1"], self.body["A2"], self.body.get("A3", 0.0)])
            law = self.body.get("g")
            if isinstance(law, dict):
                extras.alpha, extras.nk, extras.nm, extras.nn, extras.r0 = (law[k] for k in ("alpha", "nk", "nm", "nn", "r0"))
            elif law != "inverse-square":
                # Marsden, Sekanina & Yeomans (1973) water-ice sublimation law.
                extras.alpha, extras.nk, extras.nm, extras.nn, extras.r0 = 0.1112620426, 4.6142, 2.15, 5.093, 2.808
        # Adaptive steps inside IAS15; interpolation between them stays at machine precision.
        for i, t in enumerate(times):
            extras.integrate_or_interpolate(t)
            q = sim.particles[0]
            out[:, i] = (q.x, q.y, q.z)
        return out * AU_KM

    def __call__(self, times):
        times = np.asarray(times) + J2000 - self.ephem.jd_ref
        order = np.argsort(times)
        ordered = times[order]
        split = np.searchsorted(ordered, self.epoch)
        result = np.empty((3, len(times)))
        result[:, order[split:]] = self._run(ordered[split:])
        result[:, order[:split][::-1]] = self._run(ordered[:split][::-1])
        return result


def coasted(p, v, mu, days):
    """Where a two-body orbit of any shape has its body `days` later, by universal variables."""
    r0, u = np.linalg.norm(p), p @ v
    alpha, s = 2 * mu / r0 - v @ v, days / r0
    for _ in range(60):
        x = alpha * s * s
        if abs(x) < 1e-6:
            c0, c1, c2, c3 = 1 - x / 2, 1 - x / 6, 0.5 - x / 24, 1 / 6 - x / 120
        else:
            root = np.sqrt(abs(x))
            c0, c1 = (np.cos(root), np.sin(root) / root) if x > 0 else (np.cosh(root), np.sinh(root) / root)
            c2, c3 = (1 - c0) / x, (1 - c1) / x
        g1, g2, g3 = s * c1, s * s * c2, s**3 * c3
        miss = r0 * g1 + u * g2 + mu * g3 - days
        s -= miss / (r0 * c0 + u * g1 + mu * g2)
        if abs(miss) < 1e-10:
            break
    return (1 - mu * g2 / r0) * p + (days - mu * g3) * v


class Delayed(Integrated):
    """
    Outgassing that follows the distance from the Sun `DT` days ago (Yeomans & Chodas 1989), falling
    with its square. A comet's ice needs time to warm up, so its thrust can peak after perihelion; a
    negative DT makes it peak before.
    """

    MASSES = 27  # Sun, planets, Moon and the 16 asteroids of ASSIST's ephemeris

    def _force(self, pointer):
        sim = pointer.contents
        q = sim.particles[0]
        x, v = np.array([q.x, q.y, q.z]), np.array([q.vx, q.vy, q.vz])
        pull = np.zeros(3)
        for k in range(self.MASSES):
            m = self.ephem.get_particle(k, sim.t)
            d = x - np.array([m.x, m.y, m.z])
            if k == 0:
                mu, r, w = m.m, d, v - np.array([m.vx, m.vy, m.vz])
            pull -= m.m * d / np.linalg.norm(d) ** 3
        far = np.linalg.norm(r)
        # Relativity of the Sun, in the same form as JPL's small-body integrator uses.
        pull += mu / (C_AU_DAY**2 * far**3) * ((4 * mu / far - w @ w) * r + 4 * (r @ w) * w)
        out = r / far
        normal = np.cross(r, w)
        normal /= np.linalg.norm(normal)
        thrust = self.body["A1"] * out + self.body["A2"] * np.cross(normal, out) + self.body["A3"] * normal
        felt = coasted(r, w, mu, -self.body["DT"])
        q.ax, q.ay, q.az = pull + thrust / (felt @ felt)

    def _run(self, times):
        out = np.empty((3, len(times)))
        sim = rebound.Simulation()
        sim.integrator = "ias15"
        sun = self.ephem.get_particle("sun", self.epoch)
        p, v = heliocentric_state(self.body)
        sim.add(x=p[0] + sun.x, y=p[1] + sun.y, z=p[2] + sun.z,
                vx=v[0] + sun.vx, vy=v[1] + sun.vy, vz=v[2] + sun.vz)
        sim.t = self.epoch
        sim.dt = -1.0 if len(times) and times[0] < self.epoch else 1.0
        sim.additional_forces = self._force
        sim.force_is_velocity_dependent = 1
        for i, t in enumerate(times):
            sim.integrate(t)
            q = sim.particles[0]
            out[:, i] = (q.x, q.y, q.z)
        return out * AU_KM


def integrated(body):
    ephem = assist.Ephem(de440(), sb441())
    if body["e"] <= 1 or not body.get("DT"):
        return Integrated(body, ephem)
    if body.get("g") != "inverse-square":
        raise ValueError(f"{body['id']}: `Delayed` only knows a thrust that falls with the square of the distance")
    return Delayed(body, ephem)


def kernel_sampler(target):
    pieces = [s for s in SPK.open(sb441()).segments if s.target == target]
    sun = next(s for s in SPK.open(de440()).segments if (s.center, s.target) == (0, 10))

    def sample(times):
        times, out = np.asarray(times), np.empty((3, len(times)))
        for s in pieces:
            inside = (times + J2000 >= s.start_jd) & (times + J2000 < s.end_jd)
            if inside.any():
                out[:, inside] = s.compute(J2000, times[inside])
        # The kernel is heliocentric. Barycentric tracks are smoother, so they need fewer segments.
        return out + sun.compute(J2000, times)

    return sample


def build(body_id):
    """Fit one body and write its file. Runs in a worker process."""
    if body_id in KERNEL_BODIES:
        sample, (first, last) = kernel_sampler(KERNEL_BODIES[body_id]), KERNEL_YEARS
        source = "JPL DE441 small-body kernel (sb441-n16)"
    else:
        body = next(b for b in load_config() if b["id"] == body_id)
        sample, first, last = integrated(body), body["from"], body["to"]
        tool = "REBOUND" if isinstance(sample, Delayed) else "ASSIST"
        source = f"JPL SBDB orbit {body['orbit']}, integrated with {tool}"
    start, end = year_to_tdb(first), year_to_tdb(last)
    breaks, coefficients, error = fit_adaptive(sample, start, end, 2048, 14, TOLERANCE_KM)
    entry = write_pack(f"{body_id}.bin", [(body_id, "ssb", breaks, coefficients)])
    size = (breaks.size + coefficients.size) * 8 // 1024
    print(f"{body_id}: {len(breaks) - 1} segments, {error:.2f} km, {size} KB", flush=True)
    return entry | {"source": source, "fromYear": first, "toYear": last}


def load_config():
    return json.loads((Path(__file__).parent / "small_bodies.json").read_text())["bodies"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", nargs="*", help="rebuild just these body ids")
    everything = [*KERNEL_BODIES, *(b["id"] for b in load_config())]
    selected = parser.parse_args().only or everything
    entries = {e["tracks"][0]["id"]: e for e in read_manifest().get("smallBodies", [])}
    with ProcessPoolExecutor(max_workers=4) as pool:
        for body_id, entry in zip(selected, pool.map(build, selected)):
            entries[body_id] = entry
    update_manifest("smallBodies", [entries[i] for i in everything if i in entries])


if __name__ == "__main__":
    main()
