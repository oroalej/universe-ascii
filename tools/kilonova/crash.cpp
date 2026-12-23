// Two neutron stars that fall together, as gas that is pulled by itself.
//
// Smoothed particle hydrodynamics (Monaghan 1992; Springel & Hernquist 2002 for the equations with a
// smoothing length that varies) and gravity from a tree. Each star starts as a polytrope of index 1, whose
// radius does not depend on its mass, without spin, on a circle. Until they touch, both lose energy to
// gravitational waves as two points would (Peters 1964; done this way by Rosswog et al. 1999).
// Units: G, the mean mass and the radius of the stars are 1.
//
//   g++ -O3 -march=native -ffast-math -fopenmp -o crash crash.cpp
//   ./crash <particles> <heavier mass> <lighter mass> <distance> <speed of light> <end> <every> <folder>
//
// Writes one file per moment: a header of eight doubles (time, count, mass of each, count of the heavier
// star, entropy of cold matter, 0...), then place, speed, density, energy of its heat, smoothing length of
// every particle as floats, always in the same order.

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <numeric>
#include <string>
#include <utility>
#include <vector>

using std::vector;

struct Vec {
  double x = 0, y = 0, z = 0;
};
static Vec operator+(Vec a, Vec b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static Vec operator-(Vec a, Vec b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static Vec operator*(Vec a, double s) { return {a.x * s, a.y * s, a.z * s}; }
static double dot(Vec a, Vec b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static Vec cross(Vec a, Vec b) {
  return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}

constexpr double GAMMA = 2.0;
constexpr double PI = 3.14159265358979323846;
/** h is this many times the mean distance to the next particle. About 60 neighbours. */
constexpr double ETA = 1.23;
constexpr double ALPHA = 0.8;
constexpr double OPENING = 0.55;
constexpr int LEAF = 12;
/** Distance of the middles, in radii, at which the stars touch. */
constexpr double TOUCHING = 2.1;

/** Cubic spline with support 2h: value and slope, both without the factor of h. */
static double kernel(double q) {
  if (q >= 2) return 0;
  if (q >= 1) return (0.25 * (2 - q) * (2 - q) * (2 - q)) / PI;
  return (1 - 1.5 * q * q * (1 - 0.5 * q)) / PI;
}
static double slope(double q) {
  if (q >= 2) return 0;
  if (q >= 1) return (-0.75 * (2 - q) * (2 - q)) / PI;
  return (-3 * q + 2.25 * q * q) / PI;
}

struct Node {
  Vec low, high, middle;
  double mass = 0, size = 0, widest = 0;
  int from = 0, to = 0, left = -1, right = -1;
};

/** What a whole leaf needs, side by side in memory: everything that pulls, and all who may touch. */
struct Around {
  vector<double> x, y, z, m, soft;
  vector<int> close;
};

struct Star {
  double each;
  vector<Vec> place, speed, pull;
  /** Entropy function A in P = A rho^gamma, and how fast shocks raise it. */
  vector<double> entropy, heating, density, h, omega, sound, curl, diverge;
  vector<double> signal;
  vector<int> order;
  vector<Node> nodes;
  /** Entropy function of cold matter, and how many particles belong to the heavier star. */
  double cold = 0;
  int heavier = 0;
  /** Speed of light. 0 while nothing is lost to waves. */
  double light = 0;

  int size() const { return (int)place.size(); }

  void resize(int n) {
    for (auto *v : {&place, &speed, &pull}) v->resize(n);
    for (auto *v : {&entropy, &heating, &density, &h, &omega, &sound, &curl, &diverge, &signal})
      v->resize(n);
    order.resize(n);
    std::iota(order.begin(), order.end(), 0);
  }

  int build(int from, int to) {
    const int id = (int)nodes.size();
    nodes.emplace_back();
    Node node;
    node.from = from;
    node.to = to;
    node.low = {1e99, 1e99, 1e99};
    node.high = {-1e99, -1e99, -1e99};
    for (int k = from; k < to; k++) {
      const Vec p = place[order[k]];
      node.low = {std::min(node.low.x, p.x), std::min(node.low.y, p.y), std::min(node.low.z, p.z)};
      node.high = {std::max(node.high.x, p.x), std::max(node.high.y, p.y), std::max(node.high.z, p.z)};
      node.middle = node.middle + p;
      node.widest = std::max(node.widest, h[order[k]]);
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
      nodes[id] = node;
      const int left = build(from, half);
      const int right = build(half, to);
      node.left = left;
      node.right = right;
    }
    nodes[id] = node;
    return id;
  }

  static double away(const Node &n, Vec p) {
    const double x = std::max({n.low.x - p.x, 0.0, p.x - n.high.x});
    const double y = std::max({n.low.y - p.y, 0.0, p.y - n.high.y});
    const double z = std::max({n.low.z - p.z, 0.0, p.z - n.high.z});
    return x * x + y * y + z * z;
  }

  /** Calls f(j, distance squared) for every particle within reach. */
  template <class F> void near(Vec p, double reach, F f) const {
    int stack[128], top = 0;
    stack[top++] = 0;
    while (top) {
      const Node &n = nodes[stack[--top]];
      if (away(n, p) > reach * reach) continue;
      if (n.left >= 0) {
        stack[top++] = n.left;
        stack[top++] = n.right;
        continue;
      }
      for (int k = n.from; k < n.to; k++) {
        const int j = order[k];
        const Vec d = place[j] - p;
        const double r2 = dot(d, d);
        if (r2 < reach * reach) f(j, r2);
      }
    }
  }

  void measure() {
#pragma omp parallel
    {
      // Distances of the neighbours, a little further out than needed, so that h can settle.
      vector<double> apart;
#pragma omp for schedule(dynamic, 64)
      for (int i = 0; i < size(); i++) settle(i, apart);
    }
    turns();
  }

  void settle(int i, vector<double> &apart) {
    double rho = 0, dh = 0, reach = 0;
    for (int round = 0; round < 30; round++) {
      const double hi = h[i], norm = each / (hi * hi * hi);
      if (2 * hi > reach) {
        reach = 2.1 * hi;
        apart.clear();
        near(place[i], reach, [&](int, double r2) { apart.push_back(std::sqrt(r2)); });
      }
      rho = 0;
      dh = 0;
      for (const double r : apart) {
        const double q = r / hi;
        if (q >= 2) continue;
        const double w = kernel(q);
        rho += norm * w;
        dh -= (norm / hi) * (3 * w + q * slope(q));
      }
      const double wanted = ETA * std::cbrt(each / rho);
      // Newton's method on h - wanted(h), kept within a factor of its last value.
      const double df = 1 + (wanted / (3 * rho)) * dh;
      const double next = std::clamp(hi - (hi - wanted) / (df > 0.1 ? df : 1), 0.7 * hi, 1.4 * hi);
      if (std::fabs(next - hi) < 2e-3 * hi) break;
      h[i] = next;
    }
    density[i] = rho;
    omega[i] = std::max(1 + (h[i] / (3 * rho)) * dh, 0.2);
    sound[i] = std::sqrt(GAMMA * entropy[i] * std::pow(rho, GAMMA - 1));
  }

  void turns() {
#pragma omp parallel for schedule(dynamic, 64)
    for (int i = 0; i < size(); i++) {
      Vec turn;
      double flow = 0;
      const double hi = h[i], norm = each / (hi * hi * hi * hi * density[i]);
      near(place[i], 2 * hi, [&](int j, double r2) {
        if (j == i || r2 == 0) return;
        const double r = std::sqrt(r2);
        const Vec d = place[i] - place[j], v = speed[i] - speed[j];
        const Vec grad = d * ((norm * slope(r / hi)) / r);
        flow -= dot(v, grad);
        turn = turn + cross(v, grad);
      });
      diverge[i] = std::fabs(flow);
      curl[i] = std::sqrt(dot(turn, turn));
    }
  }

  void feel() {
    nodes.clear();
    nodes.reserve(size() / 4);
    build(0, size());
    measure();
    // The tree needs the new h to find those that reach far.
    for (int id = (int)nodes.size() - 1; id >= 0; id--) {
      Node &n = nodes[id];
      n.widest = 0;
      if (n.left >= 0) n.widest = std::max(nodes[n.left].widest, nodes[n.right].widest);
      else
        for (int k = n.from; k < n.to; k++) n.widest = std::max(n.widest, h[order[k]]);
    }
    vector<int> leaves;
    for (size_t id = 0; id < nodes.size(); id++)
      if (nodes[id].left < 0) leaves.push_back((int)id);
#pragma omp parallel
    {
      Around around;
#pragma omp for schedule(dynamic, 8)
      for (size_t l = 0; l < leaves.size(); l++) {
        const Node &leaf = nodes[leaves[l]];
        gather(leaf, around);
        for (int k = leaf.from; k < leaf.to; k++) force(order[k], around);
      }
    }
    lose();
  }

  void force(int i, const Around &around) {
      Vec a = gravity(place[i], 0.25 * h[i], around);
      double heat = 0, fastest = sound[i];
      const double hi = h[i];
      const double pi = (sound[i] * sound[i]) / (GAMMA * density[i] * omega[i]);
      const double fi = diverge[i] / (diverge[i] + curl[i] + 1e-4 * sound[i] / hi);
      for (const int j : around.close) {
        const Vec d = place[i] - place[j];
        const double r2 = dot(d, d), hj = h[j], widest = 2 * std::max(hi, hj);
        if (r2 >= widest * widest || r2 == 0) continue;
        const double r = std::sqrt(r2);
        const double gi = slope(r / hi) / (hi * hi * hi * hi * r);
        const double gj = slope(r / hj) / (hj * hj * hj * hj * r);
        const double pj = (sound[j] * sound[j]) / (GAMMA * density[j] * omega[j]);
        double push = pi * gi + pj * gj;
        const Vec v = speed[i] - speed[j];
        const double closing = dot(v, d);
        if (closing < 0) {
          const double w = closing / r;
          const double vsig = sound[i] + sound[j] - 3 * w;
          const double fj = diverge[j] / (diverge[j] + curl[j] + 1e-4 * sound[j] / hj);
          const double visc =
              ((-0.5 * ALPHA * vsig * w) / (0.5 * (density[i] + density[j]))) * 0.5 * (fi + fj);
          const double mean = 0.5 * (gi + gj);
          push += visc * mean;
          heat += 0.5 * each * visc * mean * closing;
          fastest = std::max(fastest, vsig);
        }
        a = a - d * (each * push);
      }
      pull[i] = a;
      heating[i] = ((GAMMA - 1) / std::pow(density[i], GAMMA - 1)) * heat;
      signal[i] = fastest;
  }

  void gather(const Node &leaf, Around &out) const {
    for (auto *v : {&out.x, &out.y, &out.z, &out.m, &out.soft}) v->clear();
    out.close.clear();
    const Vec center = (leaf.low + leaf.high) * 0.5, half = (leaf.high - leaf.low) * 0.5;
    const double radius = std::sqrt(dot(half, half));
    int stack[128], top = 0;
    stack[top++] = 0;
    while (top) {
      const Node &n = nodes[stack[--top]];
      const Vec d = n.middle - center;
      const double far = std::sqrt(dot(d, d)) - radius;
      if (n.left >= 0 && far > 0 && n.size < OPENING * far) {
        out.x.push_back(n.middle.x);
        out.y.push_back(n.middle.y);
        out.z.push_back(n.middle.z);
        out.m.push_back(n.mass);
        out.soft.push_back(0);
        continue;
      }
      if (n.left >= 0) {
        stack[top++] = n.left;
        stack[top++] = n.right;
        continue;
      }
      for (int k = n.from; k < n.to; k++) {
        const int j = order[k];
        out.x.push_back(place[j].x);
        out.y.push_back(place[j].y);
        out.z.push_back(place[j].z);
        out.m.push_back(each);
        out.soft.push_back(0.25 * h[j]);
      }
    }
    top = 0;
    stack[top++] = 0;
    while (top) {
      const Node &n = nodes[stack[--top]];
      const double reach = 2 * std::max(leaf.widest, n.widest);
      const double x = std::max({n.low.x - leaf.high.x, 0.0, leaf.low.x - n.high.x});
      const double y = std::max({n.low.y - leaf.high.y, 0.0, leaf.low.y - n.high.y});
      const double z = std::max({n.low.z - leaf.high.z, 0.0, leaf.low.z - n.high.z});
      if (x * x + y * y + z * z > reach * reach) continue;
      if (n.left >= 0) {
        stack[top++] = n.left;
        stack[top++] = n.right;
      } else
        for (int k = n.from; k < n.to; k++) out.close.push_back(order[k]);
    }
  }

  static Vec gravity(Vec p, double own, const Around &from) {
    double ax = 0, ay = 0, az = 0;
    const size_t n = from.x.size();
    const double *x = from.x.data(), *y = from.y.data(), *z = from.z.data(), *m = from.m.data(),
                 *soft = from.soft.data();
#pragma omp simd reduction(+ : ax, ay, az)
    for (size_t k = 0; k < n; k++) {
      const double dx = x[k] - p.x, dy = y[k] - p.y, dz = z[k] - p.z;
      const double s = soft[k] > 0 ? own + soft[k] : 0;
      const double r2 = dx * dx + dy * dy + dz * dz + s * s;
      const double f = m[k] / (r2 * std::sqrt(r2));
      ax += dx * f;
      ay += dy * f;
      az += dz * f;
    }
    return {ax, ay, az};
  }

  /** Middle and speed of the particles from one to another. */
  std::pair<Vec, Vec> middleOf(int from, int to) const {
    Vec p, v;
    for (int i = from; i < to; i++) p = p + place[i], v = v + speed[i];
    return {p * (1.0 / (to - from)), v * (1.0 / (to - from))};
  }

  /** Slows both stars down by what two points would lose to waves. */
  void lose() {
    if (light == 0) return;
    const auto [p, v] = middleOf(0, heavier);
    const auto [q, w] = middleOf(heavier, size());
    const Vec d = p - q;
    const double apart = std::sqrt(dot(d, d));
    if (apart < TOUCHING) {
      light = 0;
      return;
    }
    const double m = each * heavier, n = each * (size() - heavier);
    const double power = (32.0 / 5) * m * m * n * n * (m + n) / (std::pow(light, 5) * std::pow(apart, 5));
    const double share = power / (m * dot(v, v) + n * dot(w, w));
#pragma omp parallel for
    for (int i = 0; i < size(); i++) pull[i] = pull[i] - (i < heavier ? v : w) * share;
  }

  double step() const {
    double least = 1e99;
#pragma omp parallel for reduction(min : least)
    for (int i = 0; i < size(); i++) {
      least = std::min(least, (0.3 * h[i]) / signal[i]);
      least = std::min(least, 0.25 * std::sqrt(h[i] / std::sqrt(dot(pull[i], pull[i]) + 1e-30)));
    }
    return least;
  }

  void move(double dt, double drag) {
#pragma omp parallel for
    for (int i = 0; i < size(); i++) {
      speed[i] = (speed[i] + pull[i] * (dt / 2)) * std::exp((-drag * dt) / 2);
      if (drag == 0) entropy[i] += heating[i] * (dt / 2);
      place[i] = place[i] + speed[i] * dt;
    }
    feel();
#pragma omp parallel for
    for (int i = 0; i < size(); i++) {
      speed[i] = speed[i] * std::exp((-drag * dt) / 2) + pull[i] * (dt / 2);
      if (drag == 0) entropy[i] += heating[i] * (dt / 2);
    }
  }

  void write(const std::string &file, double time) const {
    FILE *out = std::fopen(file.c_str(), "wb");
    const double head[8] = {time, (double)size(), each, (double)heavier, cold, 0, 0, 0};
    std::fwrite(head, sizeof(double), 8, out);
    for (int i = 0; i < size(); i++) {
      const float row[9] = {(float)place[i].x, (float)place[i].y, (float)place[i].z,
                            (float)speed[i].x, (float)speed[i].y, (float)speed[i].z,
                            (float)density[i],
                            (float)(((entropy[i] - cold) * std::pow(density[i], GAMMA - 1)) / (GAMMA - 1)),
                            (float)h[i]};
      std::fwrite(row, sizeof(float), 9, out);
    }
    std::fclose(out);
  }
};

/** Mass within a radius and density of a polytrope of mass and radius 1 (Lane 1870, Emden 1907). */
struct Polytrope {
  vector<double> radius, mass, density;
  double constant;
  explicit Polytrope(double n) {
    const double dx = 1e-4;
    double x = 1e-6, theta = 1, slopeAt = -x / 3;
    vector<double> xs, ts, ms;
    while (theta > 0) {
      xs.push_back(x);
      ts.push_back(theta);
      ms.push_back(-x * x * slopeAt);
      auto rate = [&](double at, double t, double s) {
        return -std::pow(std::max(t, 0.0), n) - (2 * s) / at;
      };
      const double k1 = slopeAt, l1 = rate(x, theta, slopeAt);
      const double k2 = slopeAt + (dx / 2) * l1, l2 = rate(x + dx / 2, theta + (dx / 2) * k1, k2);
      const double k3 = slopeAt + (dx / 2) * l2, l3 = rate(x + dx / 2, theta + (dx / 2) * k2, k3);
      const double k4 = slopeAt + dx * l3, l4 = rate(x + dx, theta + dx * k3, k4);
      theta += (dx / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      slopeAt += (dx / 6) * (l1 + 2 * l2 + 2 * l3 + l4);
      x += dx;
    }
    const double edge = xs.back(), all = ms.back();
    // Density in the middle, from a mass and radius of 1.
    const double middle = (edge * edge * edge) / (4 * PI * all);
    for (size_t i = 0; i < xs.size(); i++) {
      radius.push_back(xs[i] / edge);
      mass.push_back(ms[i] / all);
      density.push_back(middle * std::pow(ts[i], n));
    }
    // Length unit squared = (n + 1) K rho^(1/n - 1) / (4 pi G).
    constant = (4 * PI) / ((n + 1) * edge * edge * std::pow(middle, 1 / n - 1));
  }
  double at(const vector<double> &by, const vector<double> &of, double value) const {
    const size_t k = std::clamp<size_t>(
        std::lower_bound(by.begin(), by.end(), value) - by.begin(), 1, by.size() - 1);
    const double t = std::clamp((value - by[k - 1]) / (by[k] - by[k - 1]), 0.0, 1.0);
    return of[k - 1] + t * (of[k] - of[k - 1]);
  }
};

/** A star at rest: a close-packed ball, stretched so that each shell holds the mass that it should. */
static Star settled(const Polytrope &model, double mass, double each) {
  vector<Vec> ball;
  const double a = std::cbrt((4 * PI * std::sqrt(2.0) * each) / (3.0 * mass));
  const int reach = (int)(2 / a) + 2;
  for (int i = -reach; i <= reach; i++)
    for (int j = -reach; j <= reach; j++)
      for (int k = -reach; k <= reach; k++) {
        const Vec p = {a * (i + 0.5 * (std::abs(j + k) % 2) + 0.21),
                       a * 0.8660254 * (j + (std::abs(k) % 2) / 3.0) + 0.1 * a, a * 0.8164966 * k + 0.13 * a};
        if (dot(p, p) < 1) ball.push_back(p);
      }
  Star star;
  const int n = (int)ball.size();
  star.resize(n);
  star.each = each;
  std::sort(ball.begin(), ball.end(), [](Vec p, Vec q) { return dot(p, p) < dot(q, q); });
  for (int i = 0; i < n; i++) {
    const double r = std::sqrt(dot(ball[i], ball[i]));
    const double to = model.at(model.mass, model.radius, (i + 0.5) / n);
    star.place[i] = ball[i] * (to / r);
    // With index 1 the same entropy holds a star of any mass at the same radius.
    star.entropy[i] = model.constant;
    star.h[i] = ETA * std::cbrt(each / std::max(mass * model.at(model.radius, model.density, to), 1e-3));
  }
  star.feel();
  for (double t = 0; t < 9;) {
    const double dt = star.step();
    star.move(dt, t < 7 ? 1.5 : 0.3);
    t += dt;
  }
  const auto [middle, drift] = star.middleOf(0, n);
  vector<double> radii(n);
  for (int i = 0; i < n; i++) {
    star.place[i] = star.place[i] - middle;
    star.speed[i] = {};
    radii[i] = std::sqrt(dot(star.place[i], star.place[i]));
  }
  std::sort(radii.begin(), radii.end());
  std::printf("%d particles, mass %.4f; half within %.3f (model %.3f), 95%% within %.3f (%.3f), all within %.3f\n", n,
              n * each, radii[n / 2], model.at(model.mass, model.radius, 0.5), radii[(int)(0.95 * n)],
              model.at(model.mass, model.radius, 0.95), radii[n - 1]);
  return star;
}

int main(int count, char **args) {
  if (count < 9) return std::puts("crash <particles> <heavier> <lighter> <distance> <light> <end> <every> <folder>"), 1;
  const int wanted = std::atoi(args[1]);
  const double masses[2] = {std::atof(args[2]), std::atof(args[3])};
  const double apart = std::atof(args[4]), light = std::atof(args[5]);
  const double end = std::atof(args[6]), every = std::atof(args[7]);
  const std::string folder = args[8];

  const Polytrope model(1);
  const double total = masses[0] + masses[1], each = total / wanted;
  const Star stars[2] = {settled(model, masses[0], each), settled(model, masses[1], each)};
  Star pair;
  pair.each = each;
  pair.cold = model.constant;
  pair.heavier = stars[0].size();
  pair.resize(stars[0].size() + stars[1].size());
  const double pace = std::sqrt(total / (apart * apart * apart));
  // They sink a little already: Peters 1964.
  const double sinks = (64.0 / 5) * masses[0] * masses[1] * total / (std::pow(light, 5) * std::pow(apart, 3));
  int at = 0;
  for (int k = 0; k < 2; k++) {
    const double from = (k ? -1 : 1) * masses[1 - k] / total;
    for (int i = 0; i < stars[k].size(); i++, at++) {
      pair.place[at] = stars[k].place[i] + Vec{from * apart, 0, 0};
      pair.speed[at] = {-from * sinks, from * apart * pace, 0};
      pair.entropy[at] = stars[k].entropy[i];
      pair.h[at] = stars[k].h[i];
    }
  }
  pair.light = light;
  pair.feel();
  double time = 0, moment = 0;
  for (long step = 0, file = 0; moment <= end + 1e-9; step++) {
    if (time >= moment - 1e-9) {
      char name[32];
      std::snprintf(name, sizeof name, "/%04ld.bin", file++);
      pair.write(folder + name, time);
      moment += every;
      if (file % 10 == 1) {
        const Vec d = pair.middleOf(0, pair.heavier).first - pair.middleOf(pair.heavier, pair.size()).first;
        std::printf("step %ld, time %.3f, apart %.3f\n", step, time, std::sqrt(dot(d, d)));
        std::fflush(stdout);
      }
    }
    const double dt = std::min(pair.step(), moment - time);
    pair.move(dt, 0);
    time += dt;
  }
}
