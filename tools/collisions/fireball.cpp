// The fireball of a piece of comet Shoemaker-Levy 9: gas that moves in the air of Jupiter, in three dimensions.
//
//   g++ -O3 -march=native -ffast-math -fopenmp -o /tmp/fireball fireball.cpp
//   /tmp/fireball <folder for the frames> [cells across, 192] [energy in J] [last second]
//
// A piece falls in along a line at 45 degrees and leaves its energy in the air on the way, as in the runs of Boslough,
// Crawford and others in 1994 and 1995. The hot tunnel bursts, and the gas shoots back up the way on which the piece came.
// Euler's equations for an ideal gas: MUSCL-Hancock steps with an HLLC solver, one direction after the other. What is
// solved for is the difference from air at rest, so that calm air stays calm. The box starts with small cells, and doubles
// them each time the blast reaches its edge.
//
// Axes: x back along the ground to where the piece came from, y aside, z up from the cloud tops. Units: km, s, and masses in
// 1e9 kg, so that a density of 1 is 1 kg/m3 and a pressure of 1 is 1 MPa.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <omp.h>
#include <string>
#include <vector>
using std::max;
using std::min;
using std::vector;

constexpr int VARS = 8;
enum { RHO, U, V, W, P, FIRE, CLOUD, DEPTH };
constexpr double GAMMA = 1.3;
constexpr double PULL = 0.0255;  // km/s2 near 44 degrees south
constexpr double GAS = 8.314462 / 2.3e-3 * 1e-6;  // km2/s2/K, for 2.3 g/mol
constexpr float HOTTEST = 40000 * (float)GAS;  // where the shock in front of the piece is hottest: Crawford 1996
constexpr double SPEED = 60.4;  // km/s
constexpr double TOP_PRESSURE = 0.05;  // MPa at the cloud tops: half a bar

int nx, ny, nz;
double dx, low[3];
vector<float> q[VARS];
vector<double> rho0, p0;       // calm air at the middle of each layer
vector<double> rhoEdge, pEdge; // and at the lower side of it

inline size_t at(int i, int j, int k) { return (size_t)k * nx * ny + (size_t)j * nx + i; }

/** Temperature of calm air, K: Galileo probe, Seiff et al. 1998, simplified. */
double warmth(double z) {
  if (z < 0) return 120 - 2.0 * z;
  double t = 120 - 10 * min(1.0, z / 20);
  if (z > 35) t += 50 * min(1.0, (z - 35) / 60);
  return t;
}
/** Pressure of calm air at a height, by steps of 100 m. */
double calmPressure(double z) {
  static vector<double> up, down;
  if (up.empty()) {
    double p = log(TOP_PRESSURE);
    for (int i = 0; i <= 60000; i++) { up.push_back(p); p -= 0.1 * PULL / (GAS * warmth(0.1 * (i + 0.5))); }
    p = log(TOP_PRESSURE);
    for (int i = 0; i <= 4000; i++) { down.push_back(p); p += 0.1 * PULL / (GAS * warmth(-0.1 * (i + 0.5))); }
  }
  const auto& list = z >= 0 ? up : down;
  double at = min(fabs(z) * 10, (double)list.size() - 1.001);
  int i = (int)at;
  return exp(list[i] + (list[i + 1] - list[i]) * (at - i));
}
// So thin that it does not matter, but not nothing.
constexpr double LEAST = 3e-9;
void calmAir() {
  rho0.resize(nz + 4); p0.resize(nz + 4); rhoEdge.resize(nz + 5); pEdge.resize(nz + 5);
  auto density = [](double z, double p) { return p / (GAS * warmth(z)); };
  for (int k = -2; k < nz + 2; k++) {
    double z = low[2] + (k + 0.5) * dx;
    double p = calmPressure(z);
    p0[k + 2] = p + LEAST * 0.4; rho0[k + 2] = density(z, p) + LEAST;
  }
  for (int k = -2; k <= nz + 2; k++) {
    double z = low[2] + k * dx;
    double p = calmPressure(z);
    pEdge[k + 2] = p + LEAST * 0.4; rhoEdge[k + 2] = density(z, p) + LEAST;
  }
}

/** Steps along one line. `calm*` is zero for the two level directions. */
struct Line {
  int n = 0;
  vector<float> v[VARS], left[VARS], right[VARS], flux[VARS], star;
  void size(int count) {
    n = count;
    for (int a = 0; a < VARS; a++) { v[a].resize(n + 4); left[a].resize(n + 4); right[a].resize(n + 4); flux[a].resize(n + 5); }
    star.resize(n + 5);
  }
};

inline float limited(float a, float b) {
  // Monotonized central.
  float c = 0.5f * (a + b);
  float m = min(min(2 * fabsf(a), 2 * fabsf(b)), fabsf(c));
  return a * b > 0 ? copysignf(m, c) : 0.f;
}

/** @param main which speed points along the line */
void sweep(Line& l, int main, double dt, bool vertical, const float* base_r, const float* base_p, const float* edge_r, const float* edge_p) {
  const int n = l.n;
  const float h = (float)(dt / dx), g = (float)GAMMA;
  const int one = main, two = main == U ? V : U, three = main == W ? V : W;
  // Slopes of what differs from calm air.
  for (int a = 0; a < VARS; a++) {
    float *v = l.v[a].data(), *L = l.left[a].data(), *R = l.right[a].data();
    const float* base = vertical && a == RHO ? base_r : vertical && a == P ? base_p : nullptr;
    const float* edge = vertical && a == RHO ? edge_r : vertical && a == P ? edge_p : nullptr;
    if (base) {
#pragma omp simd
      for (int i = 1; i < n + 3; i++) {
        float d = v[i] - base[i];
        float s = 0.5f * limited(d - (v[i - 1] - base[i - 1]), (v[i + 1] - base[i + 1]) - d);
        L[i] = max(edge[i] + d - s, 0.02f * v[i]);
        R[i] = max(edge[i + 1] + d + s, 0.02f * v[i]);
      }
    } else {
#pragma omp simd
      for (int i = 1; i < n + 3; i++) {
        float s = 0.5f * limited(v[i] - v[i - 1], v[i + 1] - v[i]);
        L[i] = v[i] - s;
        R[i] = v[i] + s;
      }
    }
  }
  // Half a step ahead.
  {
    float *r = l.v[RHO].data(), *u = l.v[one].data(), *p = l.v[P].data();
    float *rL = l.left[RHO].data(), *rR = l.right[RHO].data(), *uL = l.left[one].data(), *uR = l.right[one].data(), *pL = l.left[P].data(), *pR = l.right[P].data();
#pragma omp simd
    for (int i = 1; i < n + 3; i++) {
      float dr = rR[i] - rL[i], du = uR[i] - uL[i], dp = pR[i] - pL[i];
      float push = dp;
      if (vertical) push = dp - (edge_p[i + 1] - edge_p[i]) * (r[i] / base_r[i]);
      float half = 0.5f * h;
      float cr = -half * (u[i] * dr + r[i] * du);
      float cu = -half * (u[i] * du + push / r[i]);
      float cp = -half * (u[i] * dp + g * p[i] * du);
      rL[i] = max(rL[i] + cr, 0.05f * r[i]); rR[i] = max(rR[i] + cr, 0.05f * r[i]);
      uL[i] += cu; uR[i] += cu;
      pL[i] = max(pL[i] + cp, 0.05f * p[i]); pR[i] = max(pR[i] + cp, 0.05f * p[i]);
    }
    for (int a : {two, three, (int)FIRE, (int)CLOUD, (int)DEPTH}) {
      float *L = l.left[a].data(), *R = l.right[a].data();
#pragma omp simd
      for (int i = 1; i < n + 3; i++) { float c = -0.5f * h * u[i] * (R[i] - L[i]); L[i] += c; R[i] += c; }
    }
  }
  // HLLC. Edge i lies between cells i-1 and i.
  float *fr = l.flux[RHO].data(), *fu = l.flux[one].data(), *fp = l.flux[P].data(), *fa = l.flux[two].data(), *fb = l.flux[three].data(), *star = l.star.data();
#pragma omp simd
  for (int i = 2; i < n + 3; i++) {
    float r1 = l.right[RHO][i - 1], u1 = l.right[one][i - 1], p1 = l.right[P][i - 1];
    float r2 = l.left[RHO][i], u2 = l.left[one][i], p2 = l.left[P][i];
    float c1 = sqrtf(g * p1 / r1), c2 = sqrtf(g * p2 / r2);
    float s1 = min(u1 - c1, u2 - c2), s2 = max(u1 + c1, u2 + c2);
    float m1 = r1 * (s1 - u1), m2 = r2 * (s2 - u2);
    float mid = (p2 - p1 + m1 * u1 - m2 * u2) / (m1 - m2 + 1e-30f);
    // In nearly empty space rounding could push it out of the fan.
    mid = min(max(mid, s1 + 1e-3f * (s2 - s1)), s2 - 1e-3f * (s2 - s1));
    float a1 = l.right[two][i - 1], b1 = l.right[three][i - 1], a2 = l.left[two][i], b2 = l.left[three][i];
    float e1 = p1 / (g - 1) + 0.5f * r1 * (u1 * u1 + a1 * a1 + b1 * b1);
    float e2 = p2 / (g - 1) + 0.5f * r2 * (u2 * u2 + a2 * a2 + b2 * b2);
    bool fromLeft = mid >= 0;
    float r = fromLeft ? r1 : r2, u = fromLeft ? u1 : u2, p = fromLeft ? p1 : p2, e = fromLeft ? e1 : e2, s = fromLeft ? s1 : s2;
    float a = fromLeft ? a1 : a2, b = fromLeft ? b1 : b2;
    bool inside = fromLeft ? s1 < 0 : s2 > 0;
    float d = r * (s - u) / (s - mid + (fromLeft ? -1e-20f : 1e-20f));
    float es = d * (e / r + (mid - u) * (mid + p / (r * (s - u + (fromLeft ? -1e-20f : 1e-20f)))));
    float k = inside ? s : 0.f;
    fr[i] = r * u + k * (d - r);
    fu[i] = r * u * u + p + k * (d * mid - r * u);
    fa[i] = r * u * a + k * (d - r) * a;
    fb[i] = r * u * b + k * (d - r) * b;
    fp[i] = u * (e + p) + k * (es - e);
    star[i] = fr[i];
  }
  for (int a : {(int)FIRE, (int)CLOUD, (int)DEPTH}) {
    float *f = l.flux[a].data(), *L = l.left[a].data(), *R = l.right[a].data();
#pragma omp simd
    for (int i = 2; i < n + 3; i++) f[i] = star[i] * (star[i] > 0 ? R[i - 1] : L[i]);
  }
  // On to the new values.
  float *r = l.v[RHO].data(), *u = l.v[one].data(), *a = l.v[two].data(), *b = l.v[three].data(), *p = l.v[P].data();
  float *t1 = l.v[FIRE].data(), *t2 = l.v[CLOUD].data(), *t3 = l.v[DEPTH].data();
  float *f1 = l.flux[FIRE].data(), *f2 = l.flux[CLOUD].data(), *f3 = l.flux[DEPTH].data();
#pragma omp simd
  for (int i = 2; i < n + 2; i++) {
    float old = r[i];
    float e = p[i] / (g - 1) + 0.5f * old * (u[i] * u[i] + a[i] * a[i] + b[i] * b[i]);
    float now = old - h * (fr[i + 1] - fr[i]);
    now = max(now, (float)LEAST * 0.5f);
    float mu = old * u[i] - h * (fu[i + 1] - fu[i]);
    float ma = old * a[i] - h * (fa[i + 1] - fa[i]);
    float mb = old * b[i] - h * (fb[i + 1] - fb[i]);
    e -= h * (fp[i + 1] - fp[i]);
    if (vertical) {
      // The pull on calm air is what its own pressure holds up.
      float pull = (edge_p[i + 1] - edge_p[i]) * h;
      float extra = pull * 0.5f * (old + now) / base_r[i];
      mu += extra;
      e += extra * 0.5f * (u[i] + mu / now);
    }
    float c1 = (old * t1[i] - h * (f1[i + 1] - f1[i])) / now;
    float c2 = (old * t2[i] - h * (f2[i + 1] - f2[i])) / now;
    float c3 = (old * t3[i] - h * (f3[i + 1] - f3[i])) / now;
    // Nothing here is faster than this, except by rounding.
    float nu = min(max(mu / now, -40.f), 40.f), na = min(max(ma / now, -40.f), 40.f), nb = min(max(mb / now, -40.f), 40.f);
    float heat = (e - 0.5f * now * (nu * nu + na * na + nb * nb)) * (g - 1);
    float cold = p[i] * powf(now / old, g);
    // Nearly empty, or so fast that heat is lost in rounding: as if it had only been squeezed.
    heat = heat > 0.02f * cold ? min(heat, now * HOTTEST) : 0.5f * cold;
    r[i] = now; u[i] = nu; a[i] = na; b[i] = nb; p[i] = max(heat, (float)LEAST * 1e-3f);
    t1[i] = min(max(c1, 0.f), 1e6f); t2[i] = min(max(c2, 0.f), 1.f); t3[i] = c3;
  }
}

void pass(int way, double dt) {
  const int n = way == 0 ? nx : way == 1 ? ny : nz;
  vector<float> br, bp, er, ep;
  if (way == 2) { br.assign(rho0.begin(), rho0.end()); bp.assign(p0.begin(), p0.end()); er.assign(rhoEdge.begin(), rhoEdge.end()); ep.assign(pEdge.begin(), pEdge.end()); }
  const int outer = way == 2 ? ny : nz, inner = way == 0 ? ny : nx;
  const size_t step = way == 0 ? 1 : way == 1 ? nx : (size_t)nx * ny;
#pragma omp parallel
  {
    Line l; l.size(n);
#pragma omp for schedule(dynamic, 2)
    for (int o = 0; o < outer; o++) for (int m = 0; m < inner; m++) {
      size_t first = way == 0 ? at(0, m, o) : way == 1 ? at(m, 0, o) : at(m, o, 0);
      for (int a = 0; a < VARS; a++) { float* v = l.v[a].data(); const float* from = q[a].data() + first; for (int i = 0; i < n; i++) v[i + 2] = from[i * step]; }
      // Open sides. Below, the air goes on.
      for (int a = 0; a < VARS; a++) { float* v = l.v[a].data(); v[0] = v[1] = v[2]; v[n + 2] = v[n + 3] = v[n + 1]; }
      if (way == 2) for (int i : {0, 1, n + 2, n + 3}) { int near = i < 2 ? 2 : n + 1; l.v[RHO][i] = max(br[i] + (l.v[RHO][near] - br[near]) * (i < 2 ? 1.f : br[i] / br[near]), 0.2f * br[i]); l.v[P][i] = max(bp[i] + (l.v[P][near] - bp[near]) * (i < 2 ? 1.f : bp[i] / bp[near]), 0.2f * bp[i]); }
      if (way == 2) for (int i : {0, 1}) l.v[W][i] = min(0.f, l.v[W][2]);
      sweep(l, way == 0 ? U : way == 1 ? V : W, dt, way == 2, br.data(), bp.data(), er.data(), ep.data());
      for (int a = 0; a < VARS; a++) { const float* v = l.v[a].data(); float* to = q[a].data() + first; for (int i = 0; i < n; i++) to[i * step] = v[i + 2]; }
    }
  }
}

double fastest() {
  double top = 0;
#pragma omp parallel for reduction(max : top)
  for (size_t i = 0; i < q[0].size(); i++) {
    float c = sqrtf((float)GAMMA * q[P][i] / q[RHO][i]);
    top = max(top, (double)(c + max(max(fabsf(q[U][i]), fabsf(q[V][i])), fabsf(q[W][i]))));
  }
  return top;
}

/** Numbers that look random, always the same ones. */
double chance(int seed) {
  unsigned x = (unsigned)seed * 2654435769u + 12345u;
  x ^= x >> 15; x *= 2246822519u; x ^= x >> 13; x *= 3266489917u; x ^= x >> 16;
  return x / 4294967296.0;
}
/** Smooth random values along a line, 0 to 1. */
double wavy(double s, int seed) {
  double f = floor(s); double t = s - f; t = t * t * (3 - 2 * t);
  return chance((int)f * 31 + seed) * (1 - t) + chance(((int)f + 1) * 31 + seed) * t;
}

double softened(double x, double y, double z) {
  double f[3] = {floor(x), floor(y), floor(z)}, r[3] = {x - f[0], y - f[1], z - f[2]}, sum = 0;
  for (double& one : r) one = one * one * (3 - 2 * one);
  for (int c = 0; c < 8; c++) {
    int a = c & 1, b = (c >> 1) & 1, d = c >> 2;
    sum += chance((int)(f[0] + a) * 73856093 ^ (int)(f[1] + b) * 19349663 ^ (int)(f[2] + d) * 83492791) * (a ? r[0] : 1 - r[0]) * (b ? r[1] : 1 - r[1]) * (d ? r[2] : 1 - r[2]);
  }
  return sum;
}
/** Differences in density of up to a seventh, close to the way of the piece. */
double lumps(double x, double y, double z) {
  double near = exp(-(y * y + pow(x - z, 2)) / (70 * 70));
  return near < 0.02 ? 0 : 0.3 * near * (0.5 * softened(x / 13, y / 13, z / 13) + 0.5 * softened(x / 5.5 + 9, y / 5.5, z / 5.5) - 0.5);
}

/** Energy left per km of the way at a height, as a share of the whole. Most of it goes where the piece bursts. */
constexpr double BURST = -40;  // km: near 3 bars
double left(double z) {
  double deep = z < BURST ? exp(-pow((z - BURST) / 9, 2)) : exp(-pow((z - BURST) / 22, 2));
  double air = calmPressure(z) / calmPressure(BURST);
  return z < BURST ? deep : 0.86 * deep + 0.14 * min(1.0, air) + 0.0006 * exp(-max(0.0, z) / 90);
}

int main(int argc, char** argv) {
  const std::string out = argv[1];
  const int across = argc > 2 ? atoi(argv[2]) : 192;
  const double energy = (argc > 3 ? atof(argv[3]) : 1e20) * 1e-15;  // in 1e9 kg km2/s2
  const double ends = argc > 4 ? atof(argv[4]) : 150;
  nx = across; ny = across * 3 / 4 / 2 * 2; nz = across;
  dx = 268.8 / across;
  auto corner = [] { low[0] = -0.36 * nx * dx; low[1] = -0.5 * ny * dx; };
  corner();
  low[2] = -78;
  calmAir();
  const size_t cells = (size_t)nx * ny * nz;
  for (auto& one : q) one.assign(cells, 0.f);
  auto fill = [&](int i, int j, int k) {
    size_t c = at(i, j, k);
    double z = low[2] + (k + 0.5) * dx;
    q[RHO][c] = rho0[k + 2]; q[P][c] = p0[k + 2]; q[U][c] = q[V][c] = q[W][c] = q[FIRE][c] = 0;
    // The upper clouds, and from how deep the gas comes.
    // Air that is not quite even: warmer and cooler lumps, a few km wide.
    double uneven = z < 40 ? lumps(low[0] + i * dx, low[1] + j * dx, z) * min(1.0, (40 - z) / 30) : 0;
    q[RHO][c] *= 1 + uneven;
    q[CLOUD][c] = z < 0 && z > -30 ? 1 : 0; q[DEPTH][c] = min(z, 60.0);
  };
  for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) fill(i, j, k);

  double whole = 0;
  for (double z = -78; z < 400; z += 0.25) whole += left(z) * 0.25 * sqrt(2.0);

  // Seconds count from the moment at which the piece reaches the cloud tops.
  double t = -4.4;
  const double deepest = -62;
  vector<double> frames;
  for (double f = 0.25; f < ends * 1.0001; f *= 1.2) frames.push_back(f);
  size_t next = 0;
  int steps = 0;
  double began = omp_get_wtime();
  FILE* log = fopen((out + "/frames.txt").c_str(), "w");
  while (next < frames.size()) {
    double speed = fastest();
    double dt = min(0.42 * dx / speed, 0.03 * max(1.0, t));
    if (t < 1.2) dt = min(dt, 1.2 * dx / SPEED);
    dt = min(dt, frames[next] - t + 1e-9);
    // The piece leaves energy on the part of its way that it covers now.
    double from = -t * SPEED / sqrt(2.0), to = -(t + dt) * SPEED / sqrt(2.0);
    if (from > deepest) {
      const int parts = max(1, (int)ceil((from - to) / (0.4 * dx)));
      for (int part = 0; part < parts; part++) {
        double z = from + (to - from) * (part + 0.5) / parts;
        double lump = 0.35 + 1.3 * wavy(z / 7, 5) * (0.6 + 0.8 * wavy(z / 2.6, 9));
        double e = energy * left(z) / whole * sqrt(2.0) * (from - to) / parts * lump;
        // Pieces of the piece do not all fly on one line.
        double wide = max(1.7 * dx, 2.0 + (z < 0 ? 2.2 * min(1.0, -z / 40) : 0));
        double cx = z + 3.0 * (wavy(z / 9, 17) - 0.5), cy = 3.4 * (wavy(z / 8, 23) - 0.5);
        double sum = 0;
        int i0 = max(0, (int)((cx - 3 * wide - low[0]) / dx)), i1 = min(nx - 1, (int)((cx + 3 * wide - low[0]) / dx));
        int j0 = max(0, (int)((cy - 3 * wide - low[1]) / dx)), j1 = min(ny - 1, (int)((cy + 3 * wide - low[1]) / dx));
        int k0 = max(0, (int)((z - 3 * wide - low[2]) / dx)), k1 = min(nz - 1, (int)((z + 3 * wide - low[2]) / dx));
        auto share = [&](int i, int j, int k) {
          double x = low[0] + (i + 0.5) * dx - cx, y = low[1] + (j + 0.5) * dx - cy, h = low[2] + (k + 0.5) * dx - z;
          double r = (x * x + y * y + h * h) / (wide * wide);
          return r < 9 ? exp(-r) * (0.5 + chance(i * 73 + j * 179 + k * 283 + 7)) : 0;
        };
        for (int k = k0; k <= k1; k++) for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) sum += share(i, j, k);
        if (sum <= 0) continue;
        for (int k = k0; k <= k1; k++) for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
          double s = share(i, j, k); if (s <= 0) continue;
          size_t c = at(i, j, k);
          double de = e * s / sum / (dx * dx * dx);
          q[P][c] += (GAMMA - 1) * de;
          // What the piece is made of: twice its energy over the square of its speed.
          double dm = 2 * de / (SPEED * SPEED);
          double was = q[RHO][c], now = was + dm;
          for (int a : {(int)U, (int)V, (int)W, (int)CLOUD, (int)DEPTH}) q[a][c] *= was / now;
          // Hot air counts as fire, too, by how much of the energy it got.
          q[FIRE][c] = (q[FIRE][c] * was + dm * 1000 + was * min(1.0, de / (was * 40))) / now;
          q[RHO][c] = now;
        }
      }
    }
    if (steps % 2) { pass(2, dt); pass(1, dt); pass(0, dt); } else { pass(0, dt); pass(1, dt); pass(2, dt); }
    t += dt; steps++;
    if (steps % 50 == 0) { printf("step %d t %.3f dt %.4f fastest %.1f dx %.2f %.0f s\n", steps, t, dt, speed, dx, omp_get_wtime() - began); fflush(stdout); }

    if (t >= frames[next] - 1e-6) {
      char name[64]; snprintf(name, sizeof name, "/frame%02d.bin", (int)next);
      FILE* f = fopen((out + name).c_str(), "wb");
      // Every value of two by two by two cells.
      const int hx = nx / 2, hy = ny / 2, hz = nz / 2;
      vector<float> half((size_t)hx * hy * hz);
      for (int a = 0; a < VARS; a++) {
#pragma omp parallel for
        for (int k = 0; k < hz; k++) for (int j = 0; j < hy; j++) for (int i = 0; i < hx; i++) {
          double sum = 0, mass = 0;
          for (int c = 0; c < 8; c++) { size_t n = at(2 * i + (c & 1), 2 * j + ((c >> 1) & 1), 2 * k + (c >> 2)); double m = a == RHO || a == P ? 1 : q[RHO][n]; sum += m * q[a][n]; mass += m; }
          half[(size_t)k * hx * hy + (size_t)j * hx + i] = sum / mass;
        }
        fwrite(half.data(), 4, half.size(), f);
      }
      fclose(f);
      fprintf(log, "%.5f %.5f %d %d %d %.4f %.4f %.4f\n", t, 2 * dx, hx, hy, hz, low[0], low[1], low[2]); fflush(log);
      printf("frame %zu t %.2f steps %d %.0f s\n", next, t, steps, omp_get_wtime() - began); fflush(stdout);
      next++;
    }

    // Has the blast reached the edge? Then twice the size.
    bool full = false;
    if (steps % 5 == 0) {
      auto disturbed = [&](int i, int j, int k) { size_t c = at(i, j, k); return fabs(q[P][c] / p0[k + 2] - 1) > 0.15 || q[FIRE][c] > 1e-3; };
#pragma omp parallel for reduction(|| : full)
      for (int k = 0; k < nz; k++) {
        for (int j = 0; j < ny; j++) full = full || disturbed(4, j, k) || disturbed(nx - 5, j, k);
        for (int i = 0; i < nx; i++) full = full || disturbed(i, 4, k) || disturbed(i, ny - 5, k);
      }
      for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) full = full || disturbed(i, j, nz - 6);
    }
    if (full && t > 5) {
      double oldLow[3] = {low[0], low[1], low[2]}, old = dx;
      vector<float> before[VARS];
      for (int a = 0; a < VARS; a++) before[a].swap(q[a]);
      dx *= 2; corner(); low[2] = -78;
      calmAir();
      for (int a = 0; a < VARS; a++) q[a].assign(cells, 0.f);
#pragma omp parallel for
      for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) {
        fill(i, j, k);
        int a0 = (int)lround((low[0] + i * dx - oldLow[0]) / old), b0 = (int)lround((low[1] + j * dx - oldLow[1]) / old), c0 = (int)lround((low[2] + k * dx - oldLow[2]) / old);
        if (a0 < 0 || b0 < 0 || c0 < 0 || a0 + 1 >= nx || b0 + 1 >= ny || c0 + 1 >= nz) continue;
        double mass = 0, move[3] = {}, heat = 0, tr[3] = {};
        for (int c = 0; c < 8; c++) {
          size_t n = at(a0 + (c & 1), b0 + ((c >> 1) & 1), c0 + (c >> 2));
          double r = before[RHO][n], u = before[U][n], v = before[V][n], w = before[W][n];
          mass += r; move[0] += r * u; move[1] += r * v; move[2] += r * w;
          heat += before[P][n] / (GAMMA - 1) + 0.5 * r * (u * u + v * v + w * w);
          for (int d = 0; d < 3; d++) tr[d] += r * before[FIRE + d][n];
        }
        size_t n = at(i, j, k);
        double r = mass / 8, u = move[0] / mass, v = move[1] / mass, w = move[2] / mass;
        double p = (heat / 8 - 0.5 * r * (u * u + v * v + w * w)) * (GAMMA - 1);
        q[RHO][n] = r; q[U][n] = u; q[V][n] = v; q[W][n] = w; q[P][n] = max(p, 1e-12);
        for (int d = 0; d < 3; d++) q[FIRE + d][n] = tr[d] / mass;
      }
      // Calm layers have to be calm on the new cells, too.
#pragma omp parallel for
      for (int k = 0; k < nz; k++) for (size_t c = at(0, 0, k); c < at(0, 0, k) + (size_t)nx * ny; c++) {
        double near = fabs(q[U][c]) + fabs(q[V][c]) + fabs(q[W][c]);
        if (near < 2e-3 && q[FIRE][c] < 1e-6) { q[RHO][c] = rho0[k + 2]; q[P][c] = p0[k + 2]; q[U][c] = q[V][c] = q[W][c] = 0; }
      }
      printf("cells of %.2f km from %.2f s on\n", dx, t); fflush(stdout);
    }
  }
}
