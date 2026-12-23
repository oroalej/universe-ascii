// Comet Shoemaker-Levy 9 on 7 July 1992: a loose pile of rubble that passes close to Jupiter.
//
// Grains that touch push each other like springs, and rub: the soft-sphere method of Cundall & Strack 1979, as in
// tools/tides/moon.cpp. All grains pull each other, and Jupiter pulls all of them. Nothing glues them together. Size and
// density follow Asphaug & Benz 1996, Icarus 121, 225. Units: km, s, and km3/s2 for masses.
//
//   g++ -O3 -march=native -ffast-math -fopenmp -o breakup breakup.cpp
//   ./breakup <grains> <diameter, km> <density, g/cm3> <closest distance, km> <spin period, h, 0 for none> <days> <folder>
//
// The axes are those of the orbit: x points from Jupiter to its closest point, y the way that the comet flies there. Writes
// one file per moment: a header of eight doubles (time from the closest approach, count, place and speed of the middle in
// the plane, share in the largest pile, piles of more than 20 grains), then place and speed relative to that middle and
// the radius of each grain as floats, always in the same order.

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <numeric>
#include <random>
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
static Vec cross(Vec a, Vec b) {
  return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}

constexpr double PI = 3.14159265358979323846;
/** km3/s2, as in src/core/bodies. G in km3/kg/s2. */
constexpr double JUPITER_GM = 1.26686531900e8, NEWTON = 6.6743e-20;
/** Farthest from Jupiter on the orbit after the break-up, km. */
constexpr double FARTHEST = 5.0e7;
constexpr double SLIDING = 0.6, ROLLING = 0.2;
/** Share of the speed that is left after a bounce. */
constexpr double BOUNCE = 0.5;
constexpr double STEP = 2.0;
constexpr int GRAVITY_EVERY = 6, LIST_EVERY = 15;
constexpr double SKIN = 0.12;
/** Half the box that the pile is cut out of, in its mean radii. */
constexpr double ROOM = 1.55;
/** Hours before the closest approach at which it starts: Jupiter hardly bothers it yet. */
constexpr double BEFORE = 5;

struct Touch {
  int other;
  Vec slip;
};

struct Pile {
  /** Relative to a point that falls around Jupiter without them. */
  vector<Vec> place, speed, spin, pull, weight, twist;
  vector<double> radius, mass;
  vector<vector<Touch>> touches;
  double stiff = 0;
  bool jupiter = false;
  Vec at, going;

  int size() const { return (int)place.size(); }

  void ready() {
    for (auto *v : {&speed, &spin, &pull, &weight, &twist}) v->resize(size());
    touches.resize(size());
  }

  void list() {
    double widest = 0;
    for (double r : radius) widest = std::max(widest, r);
    const double cell = 2 * widest * (1 + SKIN);
    const int n = size();
    vector<long> key(n);
    auto hash = [&](Vec p) {
      const long a = (long)std::floor(p.x / cell) + 1000000, b = (long)std::floor(p.y / cell) + 1000000,
                 c = (long)std::floor(p.z / cell) + 1000000;
      return (a * 2000003 + b) * 2000003 + c;
    };
    vector<int> order(n);
    std::iota(order.begin(), order.end(), 0);
    for (int i = 0; i < n; i++) key[i] = hash(place[i]);
    std::sort(order.begin(), order.end(), [&](int a, int b) { return key[a] < key[b]; });
    vector<long> sorted(n);
    for (int i = 0; i < n; i++) sorted[i] = key[order[i]];
#pragma omp parallel for schedule(dynamic, 64)
    for (int i = 0; i < n; i++) {
      vector<Touch> now;
      for (int a = -1; a <= 1; a++)
        for (int b = -1; b <= 1; b++)
          for (int c = -1; c <= 1; c++) {
            const long at = key[i] + (a * 2000003L + b) * 2000003L + c;
            for (auto k = std::lower_bound(sorted.begin(), sorted.end(), at) - sorted.begin(); k < n && sorted[k] == at;
                 k++) {
              const int j = order[k];
              if (j == i) continue;
              const double reach = (radius[i] + radius[j]) * (1 + SKIN);
              const Vec d = place[j] - place[i];
              if (dot(d, d) > reach * reach) continue;
              Touch touch{j, {}};
              for (const Touch &old : touches[i])
                if (old.other == j) touch.slip = old.slip;
              now.push_back(touch);
            }
          }
      touches[i].swap(now);
    }
  }

  void attract() {
    const int n = size();
    vector<float> x(n), y(n), z(n), m(n), s(n);
    for (int i = 0; i < n; i++) {
      x[i] = (float)place[i].x;
      y[i] = (float)place[i].y;
      z[i] = (float)place[i].z;
      m[i] = (float)(mass[i] * 1e10);
      s[i] = (float)(radius[i] * radius[i]);
    }
#pragma omp parallel for schedule(static)
    for (int i = 0; i < n; i++) {
      float ax = 0, ay = 0, az = 0;
      const float xi = x[i], yi = y[i], zi = z[i];
#pragma omp simd reduction(+ : ax, ay, az)
      for (int j = 0; j < n; j++) {
        const float dx = x[j] - xi, dy = y[j] - yi, dz = z[j] - zi;
        const float r2 = std::max(dx * dx + dy * dy + dz * dz, s[j]);
        const float f = m[j] / (r2 * std::sqrt(r2));
        ax += dx * f;
        ay += dy * f;
        az += dz * f;
      }
      weight[i] = {ax * 1e-10, ay * 1e-10, az * 1e-10};
    }
  }

  /** How much more or less Jupiter pulls a grain than the point that all are measured from. */
  Vec tide(Vec d) const {
    const double r2 = dot(at, at), r = std::sqrt(r2);
    const Vec p = at + d;
    // Written so that no two large numbers are taken from each other: Battin 1999, section 8.4.
    const double q = dot(d, d + at * 2) / r2;
    const double f = (q * (3 + 3 * q + q * q)) / (1 + std::pow(1 + q, 1.5));
    // -GM (p / |p|^3 - at / r^3), with |p|^2 = r^2 (1 + q)
    return (d - p * (f / std::pow(1 + q, 1.5))) * (-JUPITER_GM / (r2 * r));
  }

  void push(double dt) {
    const double damping = -2 * std::log(BOUNCE) / std::sqrt(PI * PI + std::log(BOUNCE) * std::log(BOUNCE));
#pragma omp parallel for schedule(dynamic, 64)
    for (int i = 0; i < size(); i++) {
      Vec f, turn;
      for (Touch &touch : touches[i]) {
        const int j = touch.other;
        const Vec d = place[j] - place[i];
        const double r = length(d), deep = radius[i] + radius[j] - r;
        if (deep <= 0) {
          touch.slip = {};
          continue;
        }
        const Vec n = d * (1 / r);
        const double both = (mass[i] * mass[j]) / (mass[i] + mass[j]), k = stiff * std::min(mass[i], mass[j]);
        const Vec v = speed[j] - speed[i];
        const double closing = dot(v, n);
        const double normal = std::max(0.0, k * deep - damping * std::sqrt(k * both) * closing);
        f = f - n * normal;
        const Vec slide = v - n * closing - cross(spin[i] * radius[i] + spin[j] * radius[j], n);
        touch.slip = touch.slip - n * dot(touch.slip, n) + slide * dt;
        const double kt = (2.0 / 7) * k;
        Vec rub = touch.slip * kt + slide * (damping * std::sqrt(kt * both));
        const double much = length(rub), most = SLIDING * normal;
        if (much > most) {
          rub = rub * (most / much);
          touch.slip = rub * (1 / kt);
        }
        f = f + rub;
        turn = turn + cross(n, rub) * radius[i];
        const Vec roll = spin[i] - spin[j];
        const double fast = length(roll);
        if (fast > 0) {
          const double inertia = 0.4 * both * radius[i] * radius[i];
          turn = turn - roll * std::min((ROLLING * normal * radius[i]) / fast, (0.2 * inertia) / dt);
        }
      }
      pull[i] = f * (1 / mass[i]) + weight[i];
      if (jupiter) pull[i] = pull[i] + tide(place[i]);
      twist[i] = turn * (1 / (0.4 * mass[i] * radius[i] * radius[i]));
    }
  }

  void run(double seconds, double drag, long &count) {
    const long steps = (long)std::ceil(seconds / STEP);
    const double dt = seconds / steps;
    for (long k = 0; k < steps; k++, count++) {
      if (count % LIST_EVERY == 0) list();
      if (count % GRAVITY_EVERY == 0) attract();
      push(dt);
      const double keep = std::exp(-drag * dt);
      if (jupiter) {
        const double r = length(at);
        going = going + at * (-JUPITER_GM / (r * r * r) * dt);
        at = at + going * dt;
      }
#pragma omp parallel for schedule(static)
      for (int i = 0; i < size(); i++) {
        speed[i] = (speed[i] + pull[i] * dt) * keep;
        spin[i] = (spin[i] + twist[i] * dt) * keep;
        place[i] = place[i] + speed[i] * dt;
      }
    }
  }

  /** Grains that lie together, by group, the largest first. */
  vector<vector<int>> piles() const {
    vector<char> seen(size(), 0);
    vector<vector<int>> all;
    for (int start = 0; start < size(); start++) {
      if (seen[start]) continue;
      vector<int> found{start};
      seen[start] = 1;
      for (size_t k = 0; k < found.size(); k++)
        for (const Touch &touch : touches[found[k]]) {
          const int j = touch.other;
          if (seen[j] || length(place[j] - place[found[k]]) > (radius[j] + radius[found[k]]) * 1.08) continue;
          seen[j] = 1;
          found.push_back(j);
        }
      all.push_back(found);
    }
    std::sort(all.begin(), all.end(), [](const auto &a, const auto &b) { return a.size() > b.size(); });
    return all;
  }
};

int main(int count, char **args) {
  if (count < 8) return std::puts("breakup <grains> <diameter> <density> <closest> <spin, h> <days> <folder>"), 1;
  const int wanted = std::atoi(args[1]);
  const double ball = std::atof(args[2]) / 2, density = std::atof(args[3]), closest = std::atof(args[4]);
  const double turn = std::atof(args[5]), days = std::atof(args[6]);
  const std::string folder = args[7];
  std::mt19937 dice(19920707);
  std::uniform_real_distribution<double> even(0, 1);

  // Grains of three sizes to one start small in a box and grow, pushing each other aside, until they fill 62 percent.
  Pile box;
  const double room = ROOM * ball;
  const int n = (int)(wanted * (6 / PI) * ROOM * ROOM * ROOM);
  double filled = 0;
  for (int i = 0; i < n; i++) {
    const double r = 1 / std::sqrt(1 - even(dice) * (1 - 1 / 9.0));
    box.radius.push_back(r);
    filled += (4 * PI / 3) * r * r * r;
    box.place.push_back({room * (2 * even(dice) - 1), room * (2 * even(dice) - 1), room * (2 * even(dice) - 1)});
  }
  const double scale = std::cbrt((0.62 * 8 * room * room * room) / filled);
  for (double &r : box.radius) r *= scale;
  box.mass.assign(n, 1);
  box.ready();
  const vector<double> full = box.radius;
  for (int round = 0; round < 600; round++) {
    const double grown = std::min(1.0, 0.5 + round / 700.0);
    for (int i = 0; i < n; i++) box.radius[i] = full[i] * grown;
    if (round % 5 == 0) box.list();
    vector<Vec> move(n);
#pragma omp parallel for schedule(dynamic, 64)
    for (int i = 0; i < n; i++)
      for (const Touch &touch : box.touches[i]) {
        const Vec d = box.place[touch.other] - box.place[i];
        const double r = length(d) + 1e-9, deep = box.radius[i] + box.radius[touch.other] - r;
        if (deep > 0) move[i] = move[i] - d * ((0.3 * deep) / r);
      }
    for (int i = 0; i < n; i++) {
      Vec &p = box.place[i];
      p = p + move[i];
      p = {std::clamp(p.x, -room, room), std::clamp(p.y, -room, room), std::clamp(p.z, -room, room)};
    }
  }
  Pile comet;
  double volume = 0;
  for (int i = 0; i < n; i++) {
    const Vec p = box.place[i];
    // An example of a shape: longer than wide, with a waist, bumps and hollows, as comets seen close up have them.
    const Vec q = {p.x / 1.3, p.y / 0.98, p.z / 0.84};
    const double r = length(q) / ball;
    const Vec w = q * (1 / (length(q) + 1e-9));
    const double shape = 0.945 + 0.12 * std::sin(2.6 * w.x + 1.3) + 0.11 * std::sin(3.7 * w.y - 0.4 + 1.5 * w.z) +
                         0.09 * std::sin(5 * w.z + 2.0 * w.x) + 0.06 * std::sin(7.3 * w.x - 3.1 * w.y) -
                         0.14 * std::exp(-std::pow((w.x - 0.1) / 0.3, 2)) * (0.5 + 0.5 * w.y);
    if (r > shape) continue;
    comet.place.push_back(p);
    comet.radius.push_back(full[i]);
    volume += full[i] * full[i] * full[i];
  }
  // g/cm3 is 1e12 kg/km3.
  const double gm = NEWTON * density * 1e12 * (4 * PI / 3) * ball * ball * ball;
  for (double r : comet.radius) comet.mass.push_back((gm * r * r * r) / volume);
  comet.ready();
  comet.stiff = 0.006;
  std::printf("%d grains of %.0f to %.0f m, GM %.3e km3/s2\n", comet.size(),
              2000 * *std::min_element(comet.radius.begin(), comet.radius.end()),
              2000 * *std::max_element(comet.radius.begin(), comet.radius.end()), gm);
  long steps = 0;
  comet.run(30000, 4e-4, steps);
  Vec at, going;
  double much = 0;
  for (int i = 0; i < comet.size(); i++) {
    at = at + comet.place[i] * comet.mass[i];
    much += comet.mass[i];
  }
  at = at * (1 / much);
  const double rate = turn > 0 ? 2 * PI / (turn * 3600) : 0;
  for (int i = 0; i < comet.size(); i++) {
    comet.place[i] = comet.place[i] - at;
    // Around the axis of the orbit, in the same sense.
    comet.speed[i] = Vec{-rate * comet.place[i].y, rate * comet.place[i].x, 0};
    comet.spin[i] = {0, 0, rate};
  }
  // Back along the orbit from its closest point.
  comet.at = {closest, 0, 0};
  comet.going = {0, std::sqrt((2 * JUPITER_GM * FARTHEST) / (closest * (FARTHEST + closest))), 0};
  {
    const double dt = -0.5;
    for (long k = 0; k < (long)(BEFORE * 3600 / 0.5); k++) {
      auto fall = [](Vec p) { const double r = length(p); return p * (-JUPITER_GM / (r * r * r)); };
      const Vec half = comet.going + fall(comet.at) * (dt / 2);
      comet.at = comet.at + half * dt;
      comet.going = half + fall(comet.at) * (dt / 2);
    }
  }
  comet.jupiter = true;
  double time = -BEFORE * 3600;
  int file = 0;
  while (true) {
    const auto piles = comet.piles();
    int large = 0;
    for (const auto &pile : piles) large += pile.size() > 20;
    // Measured from the middle of all of them.
    at = going = {};
    for (int i = 0; i < comet.size(); i++) {
      at = at + comet.place[i] * comet.mass[i];
      going = going + comet.speed[i] * comet.mass[i];
    }
    at = at * (1 / much);
    going = going * (1 / much);
    double longest = 0;
    for (const Vec &p : comet.place) longest = std::max(longest, length(p - at));
    std::printf("%8.2f h: %9.0f km from Jupiter, reach %9.2f km, %4d piles, largest %d\n", time / 3600,
                length(comet.at + at), longest, large, (int)piles[0].size());
    std::fflush(stdout);
    char name[32];
    std::snprintf(name, sizeof name, "/%04d.bin", file++);
    FILE *out = std::fopen((folder + name).c_str(), "wb");
    const Vec p0 = comet.at + at, v0 = comet.going + going;
    const double head[8] = {time, (double)comet.size(), p0.x, p0.y, v0.x, v0.y, (double)piles[0].size() / comet.size(),
                            (double)large};
    std::fwrite(head, sizeof(double), 8, out);
    for (int i = 0; i < comet.size(); i++) {
      const Vec p = comet.place[i] - at, v = comet.speed[i] - going;
      const float row[7] = {(float)p.x, (float)p.y, (float)p.z, (float)v.x, (float)v.y, (float)v.z, (float)comet.radius[i]};
      std::fwrite(row, sizeof(float), 7, out);
    }
    std::fclose(out);
    if (time >= days * 86400) break;
    // Often while it happens, then less and less.
    const double hours = time / 3600;
    const double step = hours < -2 ? 900 : hours < 3 ? 300 : hours < 12 ? 900 : hours < 48 ? 3600 : 4 * 3600;
    comet.run(step, 0, steps);
    time += step;
  }
}
