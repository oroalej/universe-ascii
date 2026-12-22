import { describe, expect, it } from 'vitest';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, DEG, GM_SUN } from '@/core/constants.ts';
import { GALACTIC_TO_ICRF } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance, dot, type Vec3 } from '@/core/math/vec3.ts';
import { osculatingOrbit } from '@/core/physics/orbit.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';
import { axialTilt, rotationPeriodDays } from '@/core/physics/spin.ts';

describe('osculatingOrbit', () => {
  it('recovers an ellipse from its state at any point', () => {
    const a = 1.7 * AU_KM;
    const e = 0.6;
    const n = Math.sqrt(GM_SUN / a ** 3);
    for (const anomaly of [0, 0.4, 2, Math.PI, -2.5]) {
      const rate = n / (1 - e * Math.cos(anomaly));
      const b = a * Math.sqrt(1 - e * e);
      const position: Vec3 = [a * (Math.cos(anomaly) - e), b * Math.sin(anomaly), 0];
      const velocity: Vec3 = [-a * Math.sin(anomaly) * rate, b * Math.cos(anomaly) * rate, 0];
      const orbit = osculatingOrbit({ position, velocity }, GM_SUN)!;
      expect(orbit.semiMajorAxis / a).toBeCloseTo(1, 10);
      expect(orbit.eccentricity).toBeCloseTo(e, 10);
      expect(orbit.major[0] / a).toBeCloseTo(1, 8);
      const rebuilt = [0, 1, 2].map(
        (i) =>
          orbit.center[i] +
          orbit.major[i] * Math.cos(orbit.eccentricAnomaly) +
          orbit.minor[i] * Math.sin(orbit.eccentricAnomaly),
      ) as Vec3;
      expect(distance(rebuilt, position)).toBeLessThan(1e-3);
    }
  });

  it('gives a year for a circular orbit at 1 au', () => {
    const speed = Math.sqrt(GM_SUN / AU_KM);
    const orbit = osculatingOrbit({ position: [AU_KM, 0, 0], velocity: [0, speed, 0] }, GM_SUN)!;
    expect(orbit.periodDays).toBeCloseTo(365.2569, 3);
  });

  it('rejects unbound motion', () => {
    expect(osculatingOrbit({ position: [AU_KM, 0, 0], velocity: [0, 50, 0] }, GM_SUN)).toBeNull();
  });
});

describe('motion of the Sun', () => {
  it('uses galactic axes that point at the galactic centre and pole', () => {
    // IAU 1958 definition carried to J2000: centre 17h45m37.2s -28.936 deg, pole 12h51m26.3s +27.128 deg.
    const [cx, cy, cz] = apply([0, 0, 0], GALACTIC_TO_ICRF, [1, 0, 0]);
    expect(Math.atan2(cy, cx) / DEG + 360).toBeCloseTo(266.405, 2);
    expect(Math.asin(cz) / DEG).toBeCloseTo(-28.936, 2);
    const [px, py, pz] = apply([0, 0, 0], GALACTIC_TO_ICRF, [0, 0, 1]);
    expect(Math.atan2(py, px) / DEG + 360).toBeCloseTo(192.859, 2);
    expect(Math.asin(pz) / DEG).toBeCloseTo(27.128, 2);
  });

  it('heads for the solar apex in Hercules, about 18 km/s against nearby stars', () => {
    const lsr = motionFrames.find((frame) => frame.id === 'lsr')!;
    expect(lsr.speed).toBeCloseTo(18.05, 1);
    const [x, y, z] = lsr.velocity;
    const ra = (Math.atan2(y, x) / DEG + 360) % 360;
    expect(ra).toBeGreaterThan(250);
    expect(ra).toBeLessThan(285);
    expect(Math.asin(z / lsr.speed) / DEG).toBeGreaterThan(20);
  });

  it('moves towards Leo and Crater against the cosmic background', () => {
    const cmb = motionFrames.find((frame) => frame.id === 'cmb')!;
    // Planck 2018 dipole: RA 167.94, Dec -6.94.
    const target: Vec3 = [
      Math.cos(-6.944 * DEG) * Math.cos(167.942 * DEG),
      Math.cos(-6.944 * DEG) * Math.sin(167.942 * DEG),
      Math.sin(-6.944 * DEG),
    ];
    expect(dot(cmb.velocity, target) / cmb.speed).toBeGreaterThan(0.99999);
  });
});

describe('spin', () => {
  const eclipticNorth: Vec3 = [0, -Math.sin(23.4392911 * DEG), Math.cos(23.4392911 * DEG)];

  it('gives the familiar axial tilts', () => {
    const tilt = (id: string) => axialTilt(bodyById(id)!.rotation!, 0, eclipticNorth);
    expect(tilt('earth')).toBeCloseTo(23.44, 1);
    // Measured from the ecliptic here, so a degree or two away from the usual orbit-based values.
    expect(tilt('venus')).toBeGreaterThan(175);
    expect(tilt('uranus')).toBeGreaterThan(96);
    expect(tilt('uranus')).toBeLessThan(99);
  });

  it('knows which bodies turn backwards', () => {
    expect(rotationPeriodDays(bodyById('venus')!.rotation!)).toBeCloseTo(-243.02, 1);
    expect(rotationPeriodDays(bodyById('mars')!.rotation!) * 24).toBeCloseTo(24.623, 2);
  });
});
