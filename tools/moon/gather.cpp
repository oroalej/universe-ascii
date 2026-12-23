// What the impact leaves in orbit gathers into a Moon.
//
// Balls of molten rock that pull on each other, bump and stick: Ida, Canup & Stewart 1997 and Kokubo, Ida &
// Makino 2000. Two that bump lose most of the speed at which they met. They stick when the Earth's tide lets
// them, which is judged by their energy in the turning frame (Canup & Esposito 1995). Starts from the last file
// of impact.cpp, in the same units: 1000 km, 1000 s and 10^21 kg.
//
//   g++ -O3 -march=native -ffast-math -fopenmp -o gather gather.cpp
//   ./gather <last file of impact> <days> <folder>
//
// Writes one file per moment: a header of eight doubles (hours since contact, count, mass of the Earth, 0...),
// then for every ball: the particle it started as, place and speed relative to the Earth, mass, share of it
// that came from Theia, and the ball that it became part of (-1 for none, -2 for the Earth, -3 for lost) as
// floats, always in the same order.

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <numeric>
#include <string>
#include <vector>

using std::vector;

constexpr double G = 0.066743, HOUR = 3.6, PI = 3.14159265358979323846;
/** Of the Moon, g/cm3. */
constexpr double DENSITY = 3.34;
/** Share of the speed at which two meet that is left after a bump. */
constexpr double BOUNCE = 0.1;
constexpr double EARTH_RADIUS = 6.371;
/** Seconds / 1000. A lap at the Roche limit takes about 7 hours. */
constexpr double STEP = 0.045;
/** Further out than this they are gone. */
constexpr double LOST = 400;

struct Vec {
  double x = 0, y = 0, z = 0;
};
static Vec operator+(Vec a, Vec b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static Vec operator-(Vec a, Vec b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static Vec operator*(Vec a, double s) { return {a.x * s, a.y * s, a.z * s}; }
static double dot(Vec a, Vec b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static double length(Vec a) { return std::sqrt(dot(a, a)); }

struct Balls {
  double earth = 0;
  vector<Vec> place, speed, pull;
  vector<double> mass, radius, theia;
  vector<int> from, gone;
  /** Those that are still on their own. */
  vector<int> left;

  void attract() {
    const int n = (int)left.size();
    vector<float> x(n), y(n), z(n), m(n), r(n);
    for (int k = 0; k < n; k++) {
      const int i = left[k];
      x[k] = (float)place[i].x;
      y[k] = (float)place[i].y;
      z[k] = (float)place[i].z;
      m[k] = (float)(G * mass[i]);
      r[k] = (float)radius[i];
    }
    const float *px = x.data(), *py = y.data(), *pz = z.data(), *pm = m.data(), *pr = r.data();
#pragma omp parallel for schedule(static)
    for (int k = 0; k < n; k++) {
      float ax = 0, ay = 0, az = 0;
      const float xk = px[k], yk = py[k], zk = pz[k], rk = pr[k];
#pragma omp simd reduction(+ : ax, ay, az)
      for (int j = 0; j < n; j++) {
        const float dx = px[j] - xk, dy = py[j] - yk, dz = pz[j] - zk;
        // Never closer than when they touch.
        const float touch = 0.5f * (rk + pr[j]);
        const float r2 = std::max(dx * dx + dy * dy + dz * dz, touch * touch) + 1e-9f;
        const float f = pm[j] / (r2 * std::sqrt(r2));
        ax += dx * f;
        ay += dy * f;
        az += dz * f;
      }
      const int i = left[k];
      const double away = length(place[i]);
      pull[i] = Vec{ax, ay, az} + place[i] * ((-G * earth) / (away * away * away));
    }
  }

  /** Lets those that touch bump or stick. */
  void touch() {
    double widest = 0;
    for (int i : left) widest = std::max(widest, radius[i]);
    vector<int> order(left);
    std::sort(order.begin(), order.end(), [&](int a, int b) { return place[a].x < place[b].x; });
    for (size_t a = 0; a < order.size(); a++) {
      const int i = order[a];
      for (size_t b = a + 1; b < order.size() && gone[i] == -1; b++) {
        const int j = order[b];
        if (place[j].x - place[i].x > radius[i] + widest) break;
        if (gone[j] != -1) continue;
        const Vec d = place[j] - place[i];
        const double reach = radius[i] + radius[j], apart = length(d);
        if (apart < reach) meet(i, j, d, apart, reach);
      }
    }
  }

  void meet(int i, int j, Vec d, double apart, double reach) {
    const double both = mass[i] + mass[j];
    const Vec n = d * (1 / std::max(apart, 1e-9));
    Vec v = speed[j] - speed[i];
    const double closing = dot(v, n);
    if (closing < 0) {
      const Vec change = n * (-(1 + BOUNCE) * closing);
      speed[i] = speed[i] - change * (mass[j] / both);
      speed[j] = speed[j] + change * (mass[i] / both);
      v = v + change;
    }
    // Hill's approximation, on axes that point away from the Earth and along the lap.
    const Vec middle = (place[i] * mass[i] + place[j] * mass[j]) * (1 / both);
    const Vec going = (speed[i] * mass[i] + speed[j] * mass[j]) * (1 / both);
    const double away = length(middle), pace = std::sqrt((G * (earth + both)) / (away * away * away));
    const Vec out = middle * (1 / away);
    const double turn = middle.x * going.y - middle.y * going.x < 0 ? -pace : pace;
    const Vec seen = v - Vec{-turn * d.y, turn * d.x, 0};
    const double hill = away * std::cbrt(both / (3 * earth));
    const double along = dot(d, out);
    const double energy = 0.5 * dot(seen, seen) - 1.5 * pace * pace * along * along + 0.5 * pace * pace * d.z * d.z -
                          (G * both) / std::max(apart, 0.5 * reach) + 4.5 * pace * pace * hill * hill;
    if (energy < 0 && reach < hill) {
      const int stays = mass[i] >= mass[j] ? i : j, joins = stays == i ? j : i;
      theia[stays] = (theia[i] * mass[i] + theia[j] * mass[j]) / both;
      place[stays] = middle;
      speed[stays] = going;
      mass[stays] = both;
      radius[stays] = std::cbrt((3 * both) / (4 * PI * DENSITY));
      gone[joins] = stays;
      return;
    }
    // Not inside each other.
    const Vec push = n * (0.5 * (reach - apart));
    place[i] = place[i] - push * (mass[j] / both);
    place[j] = place[j] + push * (mass[i] / both);
  }

  void move() {
#pragma omp parallel for
    for (size_t k = 0; k < left.size(); k++) {
      const int i = left[k];
      speed[i] = speed[i] + pull[i] * (STEP / 2);
      place[i] = place[i] + speed[i] * STEP;
    }
    touch();
    for (int i : left) {
      if (gone[i] != -1) continue;
      const double away = length(place[i]);
      if (away < EARTH_RADIUS) {
        gone[i] = -2;
        earth += mass[i];
      } else if (away > LOST) gone[i] = -3;
    }
    left.erase(std::remove_if(left.begin(), left.end(), [&](int i) { return gone[i] != -1; }), left.end());
    attract();
#pragma omp parallel for
    for (size_t k = 0; k < left.size(); k++) speed[left[k]] = speed[left[k]] + pull[left[k]] * (STEP / 2);
  }

  void write(const std::string &file, double hours) const {
    FILE *out = std::fopen(file.c_str(), "wb");
    const double head[8] = {hours, (double)place.size(), earth, 0, 0, 0, 0, 0};
    std::fwrite(head, sizeof(double), 8, out);
    for (size_t i = 0; i < place.size(); i++) {
      const float row[10] = {(float)from[i], (float)place[i].x, (float)place[i].y, (float)place[i].z,
                             (float)speed[i].x, (float)speed[i].y, (float)speed[i].z, (float)mass[i],
                             (float)theia[i], (float)gone[i]};
      std::fwrite(row, sizeof(float), 10, out);
    }
    std::fclose(out);
  }
};

int main(int count, char **args) {
  if (count < 4) return std::puts("gather <last file of impact> <days> <folder>"), 1;
  FILE *in = std::fopen(args[1], "rb");
  if (!in) return std::puts("cannot read that file"), 1;
  double head[8];
  if (std::fread(head, sizeof(double), 8, in) != 8) return 1;
  const double start = head[0], each = head[2], end = start + 24 * std::atof(args[2]);
  const int n = (int)head[1];
  const std::string folder = args[3];
  vector<float> rows(10 * (size_t)n);
  if (std::fread(rows.data(), sizeof(float), rows.size(), in) != rows.size()) return 1;
  std::fclose(in);
  auto placeOf = [&](int i) { return Vec{rows[10 * i], rows[10 * i + 1], rows[10 * i + 2]}; };
  auto speedOf = [&](int i) { return Vec{rows[10 * i + 3], rows[10 * i + 4], rows[10 * i + 5]}; };

  // The middle of the Earth: of the densest matter first, then of all that is near it.
  Vec middle, drift;
  double mass = 0;
  vector<int> inside;
  for (int i = 0; i < n; i++)
    if (rows[10 * i + 6] > 9) inside.push_back(i);
  for (int round = 0; round < 8; round++) {
    Vec at, going;
    for (int i : inside) {
      at = at + placeOf(i) * (1.0 / inside.size());
      going = going + speedOf(i) * (1.0 / inside.size());
    }
    middle = at;
    drift = going;
    inside.clear();
    for (int i = 0; i < n; i++)
      if (length(placeOf(i) - middle) < 1.15 * EARTH_RADIUS) inside.push_back(i);
    mass = inside.size() * each;
  }
  // The Earth also holds all that is about to fall back on it: whatever does not stay outside on its orbit.
  Balls balls;
  vector<char> held(n, 0);
  for (int i : inside) held[i] = 1;
  for (int i = 0; i < n; i++) {
    if (held[i]) continue;
    const Vec p = placeOf(i) - middle, v = speedOf(i) - drift;
    const Vec h = {p.y * v.z - p.z * v.y, p.z * v.x - p.x * v.z, p.x * v.y - p.y * v.x};
    const double energy = 0.5 * dot(v, v) - (G * mass) / length(p), gm = G * mass;
    const double closest = energy < 0 ? (-gm / (2 * energy)) *
                                            (1 - std::sqrt(std::max(0.0, 1 + (2 * energy * dot(h, h)) / (gm * gm))))
                                      : 0;
    if (energy >= 0 || closest < EARTH_RADIUS) {
      if (energy < 0) mass += each;
      continue;
    }
    balls.place.push_back(p);
    balls.speed.push_back(v);
    balls.from.push_back(i);
    balls.theia.push_back(rows[10 * i + 9] >= 2 ? 1 : 0);
  }
  const int m = (int)balls.place.size();
  balls.earth = mass;
  balls.pull.resize(m);
  balls.mass.assign(m, each);
  balls.radius.assign(m, std::cbrt((3 * each) / (4 * PI * DENSITY)));
  balls.gone.assign(m, -1);
  balls.left.resize(m);
  std::iota(balls.left.begin(), balls.left.end(), 0);
  std::printf("%d balls, %.2f Moons in all, each %.0f km in radius\n", m, m * each / 73.46, 1000 * balls.radius[0]);
  balls.attract();

  vector<double> moments;
  for (double t = start; t < end; t += t < start + 24 ? 0.25 : t < start + 120 ? 1 : 3) moments.push_back(t);
  moments.push_back(end);
  double hours = start;
  for (size_t next = 0; next < moments.size(); next++) {
    while (hours < moments[next] - 1e-6) {
      balls.move();
      hours += STEP / HOUR;
    }
    char name[32];
    std::snprintf(name, sizeof name, "/%04zu.bin", next);
    balls.write(folder + name, hours);
    if (next % 100 == 0 || next + 1 == moments.size()) {
      vector<int> big(balls.left);
      std::sort(big.begin(), big.end(), [&](int a, int b) { return balls.mass[a] > balls.mass[b]; });
      std::printf("%.1f h: %zu left;", hours, big.size());
      for (size_t k = 0; k < 4 && k < big.size(); k++) {
        const int i = big[k];
        const double r = length(balls.place[i]), v = length(balls.speed[i]);
        const double a = 1 / (2 / r - (v * v) / (G * balls.earth));
        std::printf(" %.3f Moons at %.1f radii,", balls.mass[i] / 73.46, a / EARTH_RADIUS);
      }
      std::puts("");
      std::fflush(stdout);
    }
  }
}
