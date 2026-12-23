// Two young planets that hit each other: Theia and the Earth, as rock and iron that flow.
//
// Smoothed particle hydrodynamics (Monaghan 1992; Springel & Hernquist 2002 for a smoothing length that
// varies) and gravity from a tree. How rock and iron push back comes from the equation of state of Tillotson
// 1962, with the numbers for basalt and iron in Reinhardt & Stadel 2017, table A1.
// Units: 1000 km, 1000 s and 10^21 kg, so that speeds are in km/s, energies in MJ/kg, densities in g/cm3 and
// pressures in GPa.
//
//   g++ -O3 -march=native -mprefer-vector-width=512 -ffast-math -fopenmp -o impact impact.cpp
//   ./impact <particles> <mass of the Earth> <mass of Theia> <impact parameter> <speed> <hours> <folder>
//
// Masses are in Earths, the speed in escape speeds. Writes one file per moment: a header of eight doubles
// (hours since contact, count, mass of a particle, 0...), then place, speed, density, energy, temperature and
// what it is made of (0 Earth's mantle, 1 its core, 2 and 3 the same of Theia) for every particle as floats,
// always in the same order.

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <numeric>
#include <string>
#include <vector>

using std::vector;

struct Vec {
  double x = 0, y = 0, z = 0;
};
static Vec operator+(Vec a, Vec b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static Vec operator-(Vec a, Vec b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static Vec operator*(Vec a, double s) { return {a.x * s, a.y * s, a.z * s}; }
static double dot(Vec a, Vec b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static double length(Vec a) { return std::sqrt(dot(a, a)); }

constexpr double PI = 3.14159265358979323846, G = 0.066743, EARTH = 5972.2, HOUR = 3.6;
/** Share of iron, as in Canup 2004 and Kegerreis et al. 2022. */
constexpr double IRON = 0.3;
/** K at the surface before the impact: Kegerreis et al. 2022. */
constexpr double WARM = 2000;
/** h is this many times the mean distance to the next particle. About 60 neighbours. */
constexpr double ETA = 1.23;
/**
 * But at most this many times what it is in rock: thin vapour would otherwise count all of the Earth next to
 * it as its neighbours. It hardly pushes on anything by then.
 */
constexpr double WIDEST = 4;
constexpr double ALPHA = 1, OPENING = 0.6;
constexpr int LEAF = 12;
/** Gravity changes far more slowly than pressure, so it is worked out once in this many steps. */
constexpr int GRAVITY_EVERY = 6;

/** Tillotson 1962. `heat` is the energy of one more kelvin, MJ/kg. */
struct Matter {
  double rho0, a, b, A, B, u0, melts, boils, alpha, beta, heat;
  vector<double> cold;

  double pressure(double rho, double u) const {
    const double eta = rho / rho0, mu = eta - 1;
    const double soft = b / (u / (u0 * eta * eta) + 1);
    const double dense = (a + soft) * rho * u + A * mu + B * mu * mu;
    if (eta >= 1 || u <= melts) return std::max(0.0, dense);
    const double far = 1 / eta - 1;
    const double thin =
        a * rho * u + (soft * rho * u + A * mu * std::exp(-beta * far)) * std::exp(-alpha * far * far);
    if (u >= boils) return std::max(0.0, thin);
    return std::max(0.0, (thin * (u - melts) + dense * (boils - u)) / (boils - melts));
  }

  /** Square of the speed of sound. */
  double stiffness(double rho, double u, double p) const {
    const double dr = 1e-3 * rho, du = 1e-3 * (u + 0.1);
    const double byRho = (pressure(rho + dr, u) - p) / dr, byU = (pressure(rho, u + du) - p) / du;
    return std::max(byRho + (p * byU) / (rho * rho), 0.04 * A / rho0);
  }

  static constexpr double FINE = 0.01, DENSEST = 40;
  /** Energy of cold matter that is pressed together. */
  void prepare() {
    cold.assign((size_t)(DENSEST / FINE) + 2, 0);
    double rho = rho0, u = 0;
    for (size_t i = (size_t)(rho0 / FINE) + 1; i < cold.size(); i++) {
      while (rho < i * FINE) {
        u += (1e-3 * pressure(rho, u)) / (rho * rho);
        rho += 1e-3;
      }
      cold[i] = u;
    }
  }
  double coldAt(double rho) const {
    const double at = std::min(rho, DENSEST - FINE) / FINE;
    const size_t i = (size_t)at;
    return cold[i] + (cold[i + 1] - cold[i]) * (at - i);
  }
  double temperature(double rho, double u) const { return std::max(0.0, (u - coldAt(rho)) / heat); }
};

// The specific heats are those of granite and iron, in the same table.
static Matter matters[2] = {
    {2.7, 0.5, 1.5, 26.7, 26.7, 487, 4.72, 18.2, 5, 5, 7.9e-4, {}},
    {7.86, 0.5, 1.5, 128, 105, 9.5, 1.42, 8.45, 5, 5, 4.49e-4, {}},
};

/** Cubic spline with support 2h, and its slope over q, both without the factor of h. */
static inline float kernel(float q) {
  const float far = std::max(0.0f, 2 - q), near = std::max(0.0f, 1 - q);
  return (0.25f * far * far * far - near * near * near) * (float)(1 / PI);
}
static inline float slope(float q) {
  const float far = std::max(0.0f, 2 - q), near = std::max(0.0f, 1 - q);
  return (-0.75f * far * far + 3 * near * near) * (float)(1 / PI);
}

struct Node {
  Vec low, high, middle;
  double mass = 0, size = 0, widest = 0;
  int from = 0, to = 0, left = -1, right = -1;
};

struct Planets {
  double each = 0;
  vector<Vec> place, speed, pull, weight;
  vector<double> u, warming, rho, h, omega, p, sound, curl, flow, signal;
  vector<int> kind, id;
  vector<Node> nodes;
  vector<int> leaves;

  int size() const { return (int)place.size(); }
  const Matter &matter(int i) const { return matters[kind[i] & 1]; }

  void resize(int n) {
    for (auto *v : {&place, &speed, &pull, &weight}) v->resize(n);
    for (auto *v : {&u, &warming, &rho, &h, &omega, &p, &sound, &curl, &flow, &signal}) v->resize(n);
    kind.resize(n);
    id.resize(n);
    std::iota(id.begin(), id.end(), 0);
  }

  template <class T> static void reorder(vector<T> &values, const vector<int> &order) {
    vector<T> sorted(values.size());
#pragma omp parallel for
    for (size_t i = 0; i < order.size(); i++) sorted[i] = values[order[i]];
    values.swap(sorted);
  }

  /** Halves the particles again and again, and keeps close ones close in memory. */
  void split(vector<int> &order, int id, int from, int to) {
    Node node;
    node.from = from;
    node.to = to;
    node.low = {1e99, 1e99, 1e99};
    node.high = {-1e99, -1e99, -1e99};
    for (int k = from; k < to; k++) {
      const Vec q = place[order[k]];
      node.low = {std::min(node.low.x, q.x), std::min(node.low.y, q.y), std::min(node.low.z, q.z)};
      node.high = {std::max(node.high.x, q.x), std::max(node.high.y, q.y), std::max(node.high.z, q.z)};
      node.middle = node.middle + q;
    }
    node.middle = node.middle * (1.0 / (to - from));
    node.mass = each * (to - from);
    const Vec span = node.high - node.low;
    node.size = std::max({span.x, span.y, span.z});
    if (to - from > LEAF) {
      const int half = (from + to) / 2;
      const int axis = span.x >= span.y && span.x >= span.z ? 0 : span.y >= span.z ? 1 : 2;
      auto along = [&](int i) { return axis == 0 ? place[i].x : axis == 1 ? place[i].y : place[i].z; };
      std::nth_element(order.begin() + from, order.begin() + half, order.begin() + to,
                       [&](int a, int b) { return along(a) < along(b); });
      node.left = 2 * id + 1;
      node.right = 2 * id + 2;
#pragma omp task if (to - from > 4000) shared(order)
      split(order, 2 * id + 1, from, half);
      split(order, 2 * id + 2, half, to);
#pragma omp taskwait
    }
    nodes[id] = node;
  }

  void build() {
    int deep = 1;
    for (int n = size(); n > LEAF; n = (n + 1) / 2) deep++;
    nodes.assign((size_t)1 << (deep + 1), {});
    vector<int> order(size());
    std::iota(order.begin(), order.end(), 0);
#pragma omp parallel
#pragma omp single
    split(order, 0, 0, size());
    for (auto *v : {&place, &speed, &pull, &weight}) reorder(*v, order);
    for (auto *v : {&u, &warming, &rho, &h, &omega, &p, &sound, &curl, &flow, &signal}) reorder(*v, order);
    reorder(kind, order);
    reorder(id, order);
    leaves.clear();
    for (size_t i = 0; i < nodes.size(); i++)
      if (nodes[i].to > nodes[i].from && nodes[i].left < 0) leaves.push_back((int)i);
  }

  /** The boxes around particles that have moved a little since the last `build`. */
  void refit() {
#pragma omp parallel for
    for (size_t l = 0; l < leaves.size(); l++) {
      Node &n = nodes[leaves[l]];
      n.low = {1e99, 1e99, 1e99};
      n.high = {-1e99, -1e99, -1e99};
      for (int k = n.from; k < n.to; k++) {
        const Vec q = place[k];
        n.low = {std::min(n.low.x, q.x), std::min(n.low.y, q.y), std::min(n.low.z, q.z)};
        n.high = {std::max(n.high.x, q.x), std::max(n.high.y, q.y), std::max(n.high.z, q.z)};
      }
    }
    for (int i = (int)nodes.size() - 1; i >= 0; i--) {
      Node &n = nodes[i];
      if (n.left < 0) continue;
      const Node &a = nodes[n.left], &b = nodes[n.right];
      n.low = {std::min(a.low.x, b.low.x), std::min(a.low.y, b.low.y), std::min(a.low.z, b.low.z)};
      n.high = {std::max(a.high.x, b.high.x), std::max(a.high.y, b.high.y), std::max(a.high.z, b.high.z)};
    }
  }

  void widen() {
    for (int i = (int)nodes.size() - 1; i >= 0; i--) {
      Node &n = nodes[i];
      n.widest = 0;
      if (n.left >= 0) n.widest = std::max(nodes[n.left].widest, nodes[n.right].widest);
      else
        for (int k = n.from; k < n.to; k++) n.widest = std::max(n.widest, h[k]);
    }
  }

  /** What a whole leaf needs, side by side in memory, relative to its middle. */
  struct Around {
    vector<float> x, y, z, m, soft;
    vector<float> sx, sy, sz, vx, vy, vz, h, push, sound, rho, calm;
    vector<int> who;
    int close = 0;
  };

  /** Calls f(first, last) for each leaf that may touch this one. */
  template <class F> void touching(const Node &leaf, double wider, F f) const {
    int stack[128], top = 0;
    stack[top++] = 0;
    while (top) {
      const Node &n = nodes[stack[--top]];
      const double reach = 2 * wider * std::max(leaf.widest, n.widest);
      const double x = std::max({n.low.x - leaf.high.x, 0.0, leaf.low.x - n.high.x});
      const double y = std::max({n.low.y - leaf.high.y, 0.0, leaf.low.y - n.high.y});
      const double z = std::max({n.low.z - leaf.high.z, 0.0, leaf.low.z - n.high.z});
      if (x * x + y * y + z * z > reach * reach) continue;
      if (n.left >= 0) {
        stack[top++] = n.left;
        stack[top++] = n.right;
      } else f(n.from, n.to);
    }
  }

  void gather(const Node &leaf, Vec o, Around &out, double wider) const {
    int n = 0;
    out.who.clear();
    touching(leaf, wider, [&](int from, int to) {
      for (int k = from; k < to; k++) out.who.push_back(k);
    });
    n = out.close = (int)out.who.size();
    for (auto *v : {&out.sx, &out.sy, &out.sz, &out.vx, &out.vy, &out.vz, &out.h, &out.push, &out.sound,
                    &out.rho, &out.calm})
      v->resize(n);
    for (int k = 0; k < n; k++) {
      const int j = out.who[k];
      out.sx[k] = (float)(place[j].x - o.x);
      out.sy[k] = (float)(place[j].y - o.y);
      out.sz[k] = (float)(place[j].z - o.z);
      out.vx[k] = (float)speed[j].x;
      out.vy[k] = (float)speed[j].y;
      out.vz[k] = (float)speed[j].z;
      out.h[k] = (float)h[j];
      out.rho[k] = (float)rho[j];
      out.push[k] = (float)(p[j] / (rho[j] * rho[j] * omega[j]));
      out.sound[k] = (float)sound[j];
      out.calm[k] = (float)(flow[j] / (flow[j] + curl[j] + 1e-4 * sound[j] / h[j]));
    }
  }

  void measure() {
    widen();
#pragma omp parallel
    {
      Around around;
#pragma omp for schedule(dynamic, 8)
      for (size_t l = 0; l < leaves.size(); l++) {
        const Node &leaf = nodes[leaves[l]];
        const Vec o = (leaf.low + leaf.high) * 0.5;
        const double wider = 1.12;
        gather(leaf, o, around, wider);
        const double most = wider * leaf.widest;
        for (int i = leaf.from; i < leaf.to; i++) settle(i, o, around, most);
      }
    }
  }

  void settle(int i, Vec o, const Around &a, double most) {
    const float x = (float)(place[i].x - o.x), y = (float)(place[i].y - o.y), z = (float)(place[i].z - o.z);
    const float vx = (float)speed[i].x, vy = (float)speed[i].y, vz = (float)speed[i].z;
    double sum = 0, dh = 0;
    most = std::min(most, WIDEST * ETA * std::cbrt(each / 3));
    // Last step's density says how wide it should be. That is only wrong where a lot changes at once.
    h[i] = std::min(most, std::clamp(ETA * std::cbrt(each / rho[i]), 0.8 * h[i], 1.25 * h[i]));
    const float *__restrict sx = a.sx.data(), *__restrict sy = a.sy.data(), *__restrict sz = a.sz.data();
    const float *__restrict wx = a.vx.data(), *__restrict wy = a.vy.data(), *__restrict wz = a.vz.data();
    const int close = a.close;
    for (int round = 0;; round++) {
      const float hi = (float)h[i], per = 1 / hi;
      float w = 0, d = 0;
#pragma omp simd reduction(+ : w, d)
      for (int k = 0; k < close; k++) {
        const float dx = sx[k] - x, dy = sy[k] - y, dz = sz[k] - z;
        const float q = std::sqrt(dx * dx + dy * dy + dz * dz) * per;
        const float at = kernel(q);
        w += at;
        d -= 3 * at + q * slope(q);
      }
      sum = (each * w) / (h[i] * h[i] * h[i]);
      dh = (each * d) / (h[i] * h[i] * h[i] * h[i]);
      const double wanted = std::min(most, ETA * std::cbrt(each / sum));
      if (round == 4 || std::fabs(wanted - h[i]) < 0.04 * h[i]) break;
      h[i] = std::clamp(0.5 * (h[i] + wanted), 0.8 * h[i], 1.25 * h[i]);
    }
    rho[i] = sum;
    omega[i] = std::clamp(1 + (h[i] / (3 * sum)) * dh, 0.4, 2.0);
    const float hi = (float)h[i], per = 1 / hi;
    float div = 0, cx = 0, cy = 0, cz = 0;
#pragma omp simd reduction(+ : div, cx, cy, cz)
    for (int k = 0; k < close; k++) {
      const float dx = x - sx[k], dy = y - sy[k], dz = z - sz[k];
      const float r = std::sqrt(dx * dx + dy * dy + dz * dz) + 1e-9f;
      const float g = slope(r * per) / r;
      const float ux = vx - wx[k], uy = vy - wy[k], uz = vz - wz[k];
      div += g * (dx * ux + dy * uy + dz * uz);
      cx += g * (uy * dz - uz * dy);
      cy += g * (uz * dx - ux * dz);
      cz += g * (ux * dy - uy * dx);
    }
    const double norm = each / (h[i] * h[i] * h[i] * h[i] * sum);
    flow[i] = std::fabs(div) * norm;
    curl[i] = std::sqrt((double)cx * cx + cy * cy + cz * cz) * norm;
    const Matter &m = matter(i);
    p[i] = m.pressure(sum, u[i]);
    sound[i] = std::sqrt(m.stiffness(sum, u[i], p[i]));
  }

  /** @param weigh whether gravity is due again */
  void feel(bool weighs) {
    if (weighs) build();
    else refit();
    measure();
    widen();
#pragma omp parallel
    {
      Around around;
#pragma omp for schedule(dynamic, 8)
      for (size_t l = 0; l < leaves.size(); l++) {
        const Node &leaf = nodes[leaves[l]];
        const Vec o = (leaf.low + leaf.high) * 0.5;
        gather(leaf, o, around, 1);
        for (int i = leaf.from; i < leaf.to; i++) force(i, o, around);
        if (!weighs) continue;
        weigh(leaf, o, around);
        for (int i = leaf.from; i < leaf.to; i++) attract(i, o, around);
      }
    }
  }

  /** Everything that pulls on a leaf. */
  void weigh(const Node &leaf, Vec o, Around &out) const {
    for (auto *v : {&out.x, &out.y, &out.z, &out.m, &out.soft}) v->clear();
    const double radius = 0.5 * length(leaf.high - leaf.low);
    auto add = [&](Vec q, double m, double soft) {
      out.x.push_back((float)(q.x - o.x));
      out.y.push_back((float)(q.y - o.y));
      out.z.push_back((float)(q.z - o.z));
      out.m.push_back((float)m);
      out.soft.push_back((float)soft);
    };
    int stack[128], top = 0;
    stack[top++] = 0;
    while (top) {
      const Node &n = nodes[stack[--top]];
      const double far = length(n.middle - o) - radius;
      if (n.left >= 0 && far > 0 && n.size < OPENING * far) add(n.middle, n.mass, 0);
      else if (n.left >= 0) {
        stack[top++] = n.left;
        stack[top++] = n.right;
      } else
        for (int j = n.from; j < n.to; j++) add(place[j], each, 0.35 * h[j]);
    }
  }

  void attract(int i, Vec o, const Around &a) {
    const float x = (float)(place[i].x - o.x), y = (float)(place[i].y - o.y), z = (float)(place[i].z - o.z);
    const float *__restrict gx = a.x.data(), *__restrict gy = a.y.data(), *__restrict gz = a.z.data();
    const float *__restrict gm = a.m.data(), *__restrict soft = a.soft.data();
    float ax = 0, ay = 0, az = 0;
    const float own = (float)(0.35 * h[i]);
    const int all = (int)a.x.size();
#pragma omp simd reduction(+ : ax, ay, az)
    for (int k = 0; k < all; k++) {
      const float dx = gx[k] - x, dy = gy[k] - y, dz = gz[k] - z;
      const float s = 0.5f * (own + soft[k]);
      const float r2 = dx * dx + dy * dy + dz * dz + s * s;
      const float f = gm[k] / (r2 * std::sqrt(r2));
      ax += dx * f;
      ay += dy * f;
      az += dz * f;
    }
    weight[i] = {G * ax, G * ay, G * az};
  }

  void force(int i, Vec o, const Around &a) {
    const float x = (float)(place[i].x - o.x), y = (float)(place[i].y - o.y), z = (float)(place[i].z - o.z);
    const float *__restrict sx = a.sx.data(), *__restrict sy = a.sy.data(), *__restrict sz = a.sz.data();
    const float *__restrict wx = a.vx.data(), *__restrict wy = a.vy.data(), *__restrict wz = a.vz.data();
    const float *__restrict hs = a.h.data(), *__restrict pushes = a.push.data(),
                            *__restrict sounds = a.sound.data(), *__restrict rhos = a.rho.data(),
                            *__restrict calms = a.calm.data();
    const int close = a.close;
    float px = 0, py = 0, pz = 0, work = 0, rub = 0, fastest = 0;
    const float hi = (float)h[i], per = 1 / hi, per4 = per * per * per * per;
    const float mine = (float)(p[i] / (rho[i] * rho[i] * omega[i])), si = (float)sound[i], ri = (float)rho[i];
    const float calm = (float)(flow[i] / (flow[i] + curl[i] + 1e-4 * sound[i] / h[i]));
    const float vx = (float)speed[i].x, vy = (float)speed[i].y, vz = (float)speed[i].z;
#pragma omp simd reduction(+ : px, py, pz, work, rub) reduction(max : fastest)
    for (int k = 0; k < close; k++) {
      const float dx = x - sx[k], dy = y - sy[k], dz = z - sz[k];
      const float r = std::sqrt(dx * dx + dy * dy + dz * dz) + 1e-9f;
      const float hj = 1 / hs[k];
      const float gi = (slope(r * per) * per4) / r, gj = (slope(r * hj) * hj * hj * hj * hj) / r;
      const float closing = dx * (vx - wx[k]) + dy * (vy - wy[k]) + dz * (vz - wz[k]);
      const float w = std::min(0.0f, closing) / r;
      const float in = gi + gj < 0 ? 1.0f : 0.0f;
      const float signal = (si + sounds[k] - 3 * w) * in;
      const float visc =
          (-(float)ALPHA * 0.5f * signal * w * (calm + calms[k])) / (ri + rhos[k]) * 0.5f * (gi + gj);
      const float push = mine * gi + pushes[k] * gj + visc;
      px -= dx * push;
      py -= dy * push;
      pz -= dz * push;
      work += mine * gi * closing;
      rub += 0.5f * visc * closing;
      fastest = std::max(fastest, signal);
    }
    pull[i] = Vec{each * px, each * py, each * pz};
    warming[i] = each * ((double)work + rub);
    signal[i] = std::max((double)fastest, 2 * sound[i]);
  }

  double step() const {
    double least = 1e99;
#pragma omp parallel for reduction(min : least)
    for (int i = 0; i < size(); i++) {
      least = std::min(least, (0.4 * h[i]) / signal[i]);
      least = std::min(least, 0.3 * std::sqrt(h[i] / (length(pull[i] + weight[i]) + 1e-30)));
    }
    return least;
  }

  /**
   * A few steps with the same length, with gravity at the start and at the end of them.
   * @param drag for planets that still have to come to rest, whose temperature is held then.
   */
  void move(double dt, double drag) {
    const double keep = std::exp((-drag * dt) / 2);
    kick(dt * GRAVITY_EVERY / 2);
    for (int k = 1; k <= GRAVITY_EVERY; k++) {
#pragma omp parallel for
      for (int i = 0; i < size(); i++) {
        speed[i] = (speed[i] + pull[i] * (dt / 2)) * keep;
        warm(i, dt / 2, drag);
        place[i] = place[i] + speed[i] * dt;
      }
      feel(k == GRAVITY_EVERY);
#pragma omp parallel for
      for (int i = 0; i < size(); i++) {
        speed[i] = speed[i] * keep + pull[i] * (dt / 2);
        warm(i, dt / 2, drag);
      }
    }
    kick(dt * GRAVITY_EVERY / 2);
  }

  void kick(double dt) {
#pragma omp parallel for
    for (int i = 0; i < size(); i++) speed[i] = speed[i] + weight[i] * dt;
  }

  void warm(int i, double dt, double drag) {
    if (drag > 0) u[i] = matter(i).coldAt(rho[i]) + WARM * matter(i).heat;
    // Never colder than matter that is only pressed together.
    else u[i] = std::max(u[i] + warming[i] * dt, 0.2 * u[i]);
  }

  void write(const std::string &file, double hours) const {
    FILE *out = std::fopen(file.c_str(), "wb");
    const double head[8] = {hours, (double)size(), each, 0, 0, 0, 0, 0};
    std::fwrite(head, sizeof(double), 8, out);
    vector<int> where(size());
    for (int i = 0; i < size(); i++) where[id[i]] = i;
    for (int i : where) {
      const float row[10] = {(float)place[i].x, (float)place[i].y, (float)place[i].z,
                             (float)speed[i].x, (float)speed[i].y, (float)speed[i].z,
                             (float)rho[i], (float)u[i], (float)matter(i).temperature(rho[i], u[i]),
                             (float)kind[i]};
      std::fwrite(row, sizeof(float), 10, out);
    }
    std::fclose(out);
  }
};

/** Mass within each radius of a planet at rest, with an iron core below its rock. */
struct Model {
  vector<double> radius, mass, density;
  double core = 0;

  static double densityAt(const Matter &m, double pressure) {
    double low = 0.5 * m.rho0, high = Matter::DENSEST;
    for (int i = 0; i < 50; i++) {
      const double rho = 0.5 * (low + high);
      (m.pressure(rho, m.coldAt(rho) + WARM * m.heat) < pressure ? low : high) = rho;
    }
    return 0.5 * (low + high);
  }

  explicit Model(double wanted) {
    double low = 1, high = 3000;
    core = IRON * wanted;
    for (int i = 0; i < 40; i++) {
      const double middle = 0.5 * (low + high);
      follow(middle, 1.1 * wanted);
      (mass.back() < wanted ? low : high) = middle;
    }
    follow(0.5 * (low + high), 1.1 * wanted);
  }

  void follow(double pressure, double most) {
    radius = {0};
    mass = {0};
    density = {densityAt(matters[1], pressure)};
    const double dr = 0.004;
    for (double r = dr / 2, m = 0; pressure > 0.02 && m < most; r += dr) {
      const double rho = densityAt(matters[m < core ? 1 : 0], pressure);
      m += 4 * PI * r * r * rho * dr;
      pressure -= (G * m * rho * dr) / (r * r);
      radius.push_back(r + dr / 2);
      mass.push_back(m);
      density.push_back(rho);
    }
  }

  double at(const vector<double> &by, const vector<double> &of, double value) const {
    const size_t k =
        std::clamp<size_t>(std::lower_bound(by.begin(), by.end(), value) - by.begin(), 1, by.size() - 1);
    const double t = std::clamp((value - by[k - 1]) / (by[k] - by[k - 1]), 0.0, 1.0);
    return of[k - 1] + t * (of[k] - of[k - 1]);
  }
};

/** A planet at rest. */
static Planets settled(double mass, double each, int first) {
  const Model model(mass);
  const int wanted = (int)std::lround(mass / each);
  // A close-packed ball, stretched so that each shell holds the mass that it should.
  const double a = std::cbrt((4 * PI * std::sqrt(2.0)) / (3.0 * wanted));
  const int reach = (int)(2 / a) + 2;
  vector<Vec> ball;
  for (int i = -reach; i <= reach; i++)
    for (int j = -reach; j <= reach; j++)
      for (int k = -reach; k <= reach; k++) {
        const Vec q = {a * (i + 0.5 * (std::abs(j + k) % 2) + 0.21),
                       a * 0.8660254 * (j + (std::abs(k) % 2) / 3.0) + 0.1 * a, a * 0.8164966 * k + 0.13 * a};
        if (dot(q, q) < 1.2) ball.push_back(q);
      }
  std::sort(ball.begin(), ball.end(), [](Vec p, Vec q) { return dot(p, p) < dot(q, q); });
  ball.resize(wanted);
  Planets planet;
  planet.resize(wanted);
  planet.each = each;
  for (int i = 0; i < wanted; i++) {
    const double within = (i + 0.5) * each, to = model.at(model.mass, model.radius, within);
    planet.place[i] = ball[i] * (to / length(ball[i]));
    planet.kind[i] = first + (within < model.core ? 1 : 0);
    planet.rho[i] = std::max(1.0, model.at(model.radius, model.density, to));
    planet.h[i] = ETA * std::cbrt(each / planet.rho[i]);
    planet.u[i] = planet.matter(i).coldAt(planet.rho[i]) + WARM * planet.matter(i).heat;
  }
  planet.feel(true);
  const double end = 4 * HOUR;
  for (double t = 0; t < end;) {
    const double dt = planet.step();
    planet.move(dt, t < 0.8 * end ? 2 : 0.6);
    t += dt * GRAVITY_EVERY;
  }
  Vec middle, drift;
  for (int i = 0; i < wanted; i++) {
    middle = middle + planet.place[i] * (1.0 / wanted);
    drift = drift + planet.speed[i] * (1.0 / wanted);
  }
  vector<double> away;
  for (int i = 0; i < wanted; i++) {
    planet.place[i] = planet.place[i] - middle;
    planet.speed[i] = planet.speed[i] - drift;
    away.push_back(length(planet.place[i]));
  }
  std::sort(away.begin(), away.end());
  std::printf("%d particles, radius %.0f km (model %.0f), half the mass within %.0f (%.0f), densest %.1f\n",
              wanted, 1000 * away[(int)(0.995 * wanted)], 1000 * model.radius.back(), 1000 * away[wanted / 2],
              1000 * model.at(model.mass, model.radius, 0.5 * mass),
              *std::max_element(planet.rho.begin(), planet.rho.end()));
  std::fflush(stdout);
  return planet;
}

int main(int count, char **args) {
  if (count < 8)
    return std::puts("impact <particles> <Earth> <Theia> <impact parameter> <speed> <hours> <folder>"), 1;
  const int n = std::atoi(args[1]);
  const double large = std::atof(args[2]) * EARTH, small = std::atof(args[3]) * EARTH;
  const double aside = std::atof(args[4]), fast = std::atof(args[5]), end = std::atof(args[6]);
  const std::string folder = args[7];
  for (Matter &m : matters) m.prepare();

  const double each = (large + small) / n;
  const Planets earth = settled(large, each, 0), theia = settled(small, each, 2);
  Planets both;
  both.resize(earth.size() + theia.size());
  both.each = each;

  // Where Theia is at contact, seen from the Earth, and then back in time along its way for an hour.
  const double reach = Model(large).radius.back() + Model(small).radius.back(), mass = large + small;
  const double escape = std::sqrt((2 * G * mass) / reach), speed = fast * escape;
  Vec at = {reach * std::sqrt(1 - aside * aside), reach * aside, 0}, going = {-speed, 0, 0};
  double hours = 0;
  auto fall = [&](Vec q) { return q * ((-G * mass) / std::pow(length(q), 3)); };
  while (hours > -1) {
    const double dt = -1e-3;
    going = going + fall(at) * (dt / 2);
    at = at + going * dt;
    going = going + fall(at) * (dt / 2);
    hours += dt / HOUR;
  }
  std::printf("contact at %.0f km with %.2f km/s; starts %.0f km apart\n", 1000 * reach, speed, 1000 * length(at));
  std::printf("angular momentum %.3f of today's\n", (each / each) * large * small / mass * speed * reach * aside * 1e30 / 3.5e34);
  const double shareE = -small / mass, shareT = large / mass;
  for (int i = 0; i < both.size(); i++) {
    const bool second = i >= earth.size();
    const Planets &from = second ? theia : earth;
    const int k = second ? i - earth.size() : i;
    const double share = second ? shareT : shareE;
    both.place[i] = from.place[k] + at * share;
    both.speed[i] = from.speed[k] + going * share;
    both.u[i] = from.u[k];
    both.rho[i] = from.rho[k];
    both.h[i] = from.h[k];
    both.kind[i] = from.kind[k];
  }
  both.feel(true);

  // Moments to write: often around the impact, then ever more seldom.
  vector<double> moments;
  for (long k = -20; k * 0.05 < end - 1e-6;) {
    moments.push_back(k * 0.05);
    k += k < -2 ? 2 : k < 28 ? 1 : k < 160 ? 2 : k < 240 ? 4 : k < 320 ? 8 : 16;
  }
  moments.push_back(end);
  size_t next = 0;
  const auto began = std::chrono::steady_clock::now();
  for (long k = 0; next < moments.size(); k++) {
    double dt = both.step();
    const double left = ((moments[next] - hours) * HOUR) / GRAVITY_EVERY;
    const bool stop = dt >= left;
    if (stop) dt = std::max(left, 1e-9);
    both.move(dt, 0);
    hours += (dt * GRAVITY_EVERY) / HOUR;
    if (k % 100 == 0) {
      double energy = 0, turn = 0;
      for (int i = 0; i < both.size(); i++) {
        energy += both.each * (0.5 * dot(both.speed[i], both.speed[i]) + both.u[i]);
        turn += both.each * (both.place[i].x * both.speed[i].y - both.place[i].y * both.speed[i].x);
      }
      const double real = std::chrono::duration<double>(std::chrono::steady_clock::now() - began).count();
      std::printf("round %ld, %.3f h, dt %.2f s, turn %.4f, %.0f s\n", k, hours, 1000 * dt, turn * 1e30 / 3.5e34, real);
      std::fflush(stdout);
    }
    if (stop) {
      char name[32];
      std::snprintf(name, sizeof name, "/%03zu.bin", next++);
      both.write(folder + name, hours);
    }
  }
}
