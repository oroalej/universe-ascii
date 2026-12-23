"""Clouds of Jupiter from close by, for the ground around an impact: python clouds.py

Writes public/data/collisions/clouds.webp, a square that repeats without a seam: white is high.
Two-dimensional turbulence folds a tracer into filaments, as in the folded filamentary regions that Juno saw near the poles,
and small towers of cloud stand on the bright ones, some 50 km wide and high (JunoCam, 25 May 2017). It is an example: nobody
has pictures of the clouds at the site of piece G from close by.
"""

from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).parents[2] / "public/data/collisions/clouds.webp"
N, FINE = 512, 1024
SIDE = 1200  # km
rng = np.random.default_rng(7)

k1 = np.fft.fftfreq(N, 1 / N)
kx, ky = np.meshgrid(k1, np.fft.rfftfreq(N, 1 / N), indexing="xy")
kx, ky = np.meshgrid(np.fft.rfftfreq(N, 1 / N), k1)
k2 = kx**2 + ky**2
inverse = np.where(k2 > 0, 1 / np.maximum(k2, 1), 0)
keep = (np.maximum(abs(kx), abs(ky)) < N / 3).astype(float)
back = np.fft.irfft2


def band(low, high, size=N):
    k = np.fft.fftfreq(size, 1 / size)
    x, y = np.meshgrid(np.fft.rfftfreq(size, 1 / size), k)
    r = np.hypot(x, y)
    noise = np.fft.rfft2(rng.standard_normal((size, size)))
    field = np.fft.irfft2(noise * (r >= low) * (r < high) / np.maximum(r, 1))
    return field / field.std()


def turn(vort, tracer):
    psi = -vort * inverse
    u, v = back(-1j * ky * psi), back(1j * kx * psi)
    out = []
    for field in (vort, tracer):
        out.append(-np.fft.rfft2(u * back(1j * kx * field) + v * back(1j * ky * field)) * keep)
    return out, max(abs(u).max(), abs(v).max())


vort = np.fft.rfft2(9 * band(4, 14)) * keep
tracer = np.fft.rfft2(band(2, 7)) * keep
source = np.fft.rfft2(band(2, 9)) * keep
swirl = np.fft.rfft2(band(6, 16)) * keep
smooth = np.exp(-0.5 * (k2 / (N / 3) ** 2) ** 4)
time = 0.0
for step in range(1300):
    (a, b), fastest = turn(vort, tracer)
    dt = min(0.35 * (2 * np.pi / N) / fastest, 0.02)
    (c, d), _ = turn(vort + 0.5 * dt * a, tracer + 0.5 * dt * b)
    vort = (vort + dt * (c + 6 * swirl)) * smooth
    tracer = (tracer + dt * (d + 0.9 * source - 0.35 * tracer)) * smooth
    time += dt
print("turned", time, fastest)

big = np.zeros((FINE, FINE // 2 + 1), complex)
spectrum = np.fft.rfft2(back(tracer))
h = N // 2
big[:h, :h] = spectrum[:h, :h]
big[-h:, :h] = spectrum[-h:, :h]
threads = np.fft.irfft2(big) * 4
threads = (threads - threads.mean()) / threads.std()
rank = lambda field: np.argsort(np.argsort(field, axis=None)).reshape(field.shape) / field.size
level = rank(threads)

# Towers: heaps of small domes, in groups on the bright threads.
y, x = np.mgrid[0:FINE, 0:FINE]
groups = rank(band(5, 26, FINE) + 1.1 * threads)
heaps = np.zeros((FINE, FINE))
for many, low, high in ((900, 9, 18), (7000, 4, 9), (26000, 2, 4.5)):
    px, py = rng.integers(0, FINE, (2, many))
    chosen = groups[py, px] > 0.72 + 0.2 * rng.random(many)
    for cx, cy, r in zip(px[chosen], py[chosen], rng.uniform(low, high, chosen.sum())):
        reach = int(r) + 2
        ys, xs = np.arange(cy - reach, cy + reach + 1), np.arange(cx - reach, cx + reach + 1)
        dome = np.sqrt(np.maximum(0, 1 - ((ys[:, None] - cy) ** 2 + (xs[None] - cx) ** 2) / r**2)) * r
        part = np.ix_(ys % FINE, xs % FINE)
        base = 0.55 * heaps[part].max() if low < 9 else 0
        heaps[part] = np.maximum(heaps[part], np.where(dome > 0, base + dome, 0))
heaps /= heaps.max()
grain = band(60, 300, FINE)
steep = 1 / (1 + np.exp(-7 * (level - 0.42)))
height = 0.52 * steep + 0.1 * level + 0.42 * heaps + 0.022 * grain * steep
height = np.clip((height - height.min()) / (np.quantile(height, 0.9998) - height.min()), 0, 1)
# The middle is where the piece falls: neither a tower nor a gap.
waves = np.hypot(*np.meshgrid(np.fft.rfftfreq(FINE, 1 / FINE), np.fft.fftfreq(FINE, 1 / FINE)))
blurred = np.fft.irfft2(np.fft.rfft2(height) * np.exp(-0.5 * (waves / 12) ** 2))
cy, cx = np.unravel_index(np.argmin(abs(blurred - 0.45) + 0.3 * abs(np.hypot(*np.gradient(blurred)))), height.shape)
shift = (FINE // 2 - cy, FINE // 2 - cx)
height = np.roll(height, shift, (0, 1))
Image.fromarray(np.rint(255 * height).astype(np.uint8)).save(OUT, quality=88, method=6)
print(OUT.stat().st_size / 1e6, "MB")
