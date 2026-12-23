// A moon that is a pile of rubble, and that Mars pulls apart.
//
// Grains that touch push each other like springs, and rub: the soft-sphere method of Cundall & Strack
// 1979, which Agrusa & Michel 2026 (arXiv 2602.21912) used for Phobos. All grains pull each other and
// are pulled by Mars, whose flattening is included. A slow brake brings the orbit down until the moon
// loses half its mass; the real way down takes tens of millions of years. Units: km, s and kg.
//
//   g++ -O3 -march=native -ffast-math -fopenmp -o moon moon.cpp
//   ./moon <grains> <start, km> <km per lap> <laps after the end> <folder>
//
// Writes one file per moment: a header of eight doubles (time, count, lost share, place and speed of
// what is left on its orbit: angle, distance, first and second axis), then place and speed relative to
// Mars and the radius of each grain as floats, always in the same order.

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
/** km3/s2, and km for the flattening: JPL's MAR097, as in src/core/bodies. */
constexpr double MARS_GM = 42828.37, MARS_RADIUS = 3396.19, MARS_J2 = 1.956e-3;
/** GM of Phobos and its half axes, as in Agrusa & Michel 2026. */
constexpr double MOON_GM = 7.0875e-4, AXES[3] = {12.95, 11.30, 9.16};
/** Friction between grains that slide and that roll, which gives slopes of about 35 degrees. */
constexpr double SLIDING = 0.65, ROLLING = 0.25;
/** Share of the speed that is left after a bounce. */
constexpr double BOUNCE = 0.5;
constexpr double STEP = 1.2;
constexpr int GRAVITY_EVERY = 10, LIST_EVERY = 20;
/** Grains closer than this share of a radius are kept in the list of neighbours. */
constexpr double SKIN = 0.12;

struct Touch {
  int other;
  Vec slip;
};

struct Moon {
  vector<Vec> place, speed, spin, pull, weight, twist;
  vector<double> radius, mass;
  vector<vector<Touch>> touches;
  /** kg/s2 per kg of the lighter grain, set so that the pile gives way by less than 2 percent. */
  double stiff = 0;
  bool mars = false;
  double brake = 0;

  int size() const { return (int)place.size(); }

  void ready() {
    const int n = size();
    for (auto *v : {&speed, &spin, &pull, &weight, &twist}) v->resize(n);
    touches.resize(n);
  }

  /** Pairs that may touch soon. What they have slipped so far is kept. */
  void list() {
    double widest = 0;
    for (double r : radius) widest = std::max(widest, r);
    const double cell = 2 * widest * (1 + SKIN);
    const int n = size();
    vector<long> key(n);
    auto hash = [&](Vec p) {
      const long a = (long)std::floor(p.x / cell) + 100000, b = (long)std::floor(p.y / cell) + 100000,
                 c = (long)std::floor(p.z / cell) + 100000;
      return (a * 200003 + b) * 200003 + c;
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
            const long at = key[i] + (a * 200003L + b) * 200003L + c;
            for (auto k = std::lower_bound(sorted.begin(), sorted.end(), at) - sorted.begin();
                 k < n && sorted[k] == at; k++) {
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
    const Vec o = place[0];
    for (int i = 0; i < n; i++) {
      x[i] = (float)(place[i].x - o.x);
      y[i] = (float)(place[i].y - o.y);
      z[i] = (float)(place[i].z - o.z);
      m[i] = (float)mass[i];
      s[i] = (float)(radius[i] * radius[i]);
    }
#pragma omp parallel for schedule(static)
    for (int i = 0; i < n; i++) {
      float ax = 0, ay = 0, az = 0;
      const float xi = x[i], yi = y[i], zi = z[i];
#pragma omp simd reduction(+ : ax, ay, az)
      for (int j = 0; j < n; j++) {
        const float dx = x[j] - xi, dy = y[j] - yi, dz = z[j] - zi;
        // Never closer than about one radius, so nothing blows up, and exact for grains that touch.
        const float r2 = std::max(dx * dx + dy * dy + dz * dz, s[j]) + 1e-12f;
        const float f = m[j] / (r2 * std::sqrt(r2));
        ax += dx * f;
        ay += dy * f;
        az += dz * f;
      }
      weight[i] = {ax, ay, az};
    }
  }

  Vec outside(Vec p, Vec v) const {
    if (!mars) return {};
    const double r2 = dot(p, p), r = std::sqrt(r2);
    const double f = -MARS_GM / (r2 * r);
    const double j = (1.5 * MARS_J2 * MARS_RADIUS * MARS_RADIUS) / r2, z2 = (p.z * p.z) / r2;
    return Vec{p.x * f * (1 + j * (1 - 5 * z2)), p.y * f * (1 + j * (1 - 5 * z2)),
               p.z * f * (1 + j * (3 - 5 * z2))} -
           v * brake;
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
        // Sliding of the two surfaces over each other.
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
          // Never so strong that it turns the rolling around within a step.
          const double inertia = 0.4 * both * radius[i] * radius[i];
          turn = turn - roll * std::min((ROLLING * normal * radius[i]) / fast, (0.2 * inertia) / dt);
        }
      }
      pull[i] = f * (1 / mass[i]) + weight[i];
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
#pragma omp parallel for schedule(static)
      for (int i = 0; i < size(); i++) {
        speed[i] = (speed[i] + (pull[i] + outside(place[i], speed[i])) * dt) * keep;
        spin[i] = (spin[i] + twist[i] * dt) * keep;
        place[i] = place[i] + speed[i] * dt;
      }
    }
  }

  /** Which grains still hang together with the middle of the largest pile. */
  vector<int> pile() const {
    vector<int> group(size(), -1), best;
    for (int start = 0; start < size(); start++) {
      if (group[start] >= 0) continue;
      vector<int> found{start};
      group[start] = start;
      for (size_t k = 0; k < found.size(); k++)
        for (const Touch &touch : touches[found[k]]) {
          const int j = touch.other;
          if (group[j] >= 0) continue;
          if (length(place[j] - place[found[k]]) > (radius[j] + radius[found[k]]) * 1.05) continue;
          group[j] = start;
          found.push_back(j);
        }
      if (found.size() > best.size()) best.swap(found);
    }
    return best;
  }

  void middle(const vector<int> &of, Vec &at, Vec &going, double &much) const {
    at = going = {};
    much = 0;
    for (int i : of) {
      at = at + place[i] * mass[i];
      going = going + speed[i] * mass[i];
      much += mass[i];
    }
    at = at * (1 / much);
    going = going * (1 / much);
  }
};

int main(int count, char **args) {
  if (count < 6) return std::puts("moon <grains> <start> <km per lap> <laps after> <folder>"), 1;
  const int wanted = std::atoi(args[1]);
  double orbit = std::atof(args[2]);
  const double sinking = std::atof(args[3]), after = std::atof(args[4]);
  const std::string folder = args[5];
  std::mt19937 dice(20261223);
  std::uniform_real_distribution<double> even(0, 1);

  // Grains of three sizes to one, with as many of each size as rubble has: a power law of index -3. They
  // start small in a box and grow, pushing each other aside, until they fill 62 percent of it.
  Moon moon;
  const double room = 1.12;
  const double box[3] = {AXES[0] * room, AXES[1] * room, AXES[2] * room};
  const int n = (int)(wanted * (6 / PI) * room * room * room);
  double filled = 0;
  for (int i = 0; i < n; i++) {
    const double u = even(dice);
    const double r = 1 / std::sqrt(1 - u * (1 - 1 / 9.0));
    moon.radius.push_back(r);
    filled += (4 * PI / 3) * r * r * r;
    moon.place.push_back({box[0] * (2 * even(dice) - 1), box[1] * (2 * even(dice) - 1), box[2] * (2 * even(dice) - 1)});
  }
  const double scale = std::cbrt((0.62 * 8 * box[0] * box[1] * box[2]) / filled);
  for (double &r : moon.radius) r *= scale;
  moon.mass.assign(n, 1);
  moon.ready();
  const vector<double> full = moon.radius;
  for (int round = 0; round < 600; round++) {
    const double grown = std::min(1.0, 0.5 + round / 700.0);
    for (int i = 0; i < n; i++) moon.radius[i] = full[i] * grown;
    if (round % 5 == 0) moon.list();
    vector<Vec> move(n);
#pragma omp parallel for schedule(dynamic, 64)
    for (int i = 0; i < n; i++)
      for (const Touch &touch : moon.touches[i]) {
        const Vec d = moon.place[touch.other] - moon.place[i];
        const double r = length(d) + 1e-9, deep = moon.radius[i] + moon.radius[touch.other] - r;
        if (deep > 0) move[i] = move[i] - d * ((0.3 * deep) / r);
      }
    for (int i = 0; i < n; i++) {
      Vec &p = moon.place[i];
      p = p + move[i];
      p = {std::clamp(p.x, -box[0], box[0]), std::clamp(p.y, -box[1], box[1]), std::clamp(p.z, -box[2], box[2])};
    }
  }
  // Cut out the moon.
  Moon cut;
  double volume = 0;
  for (int i = 0; i < n; i++) {
    const Vec p = moon.place[i];
    if (std::pow(p.x / AXES[0], 2) + std::pow(p.y / AXES[1], 2) + std::pow(p.z / AXES[2], 2) > 0.97) continue;
    cut.place.push_back(p);
    cut.radius.push_back(full[i]);
    volume += full[i] * full[i] * full[i];
  }
  // Masses are GM, km3/s2.
  for (double r : cut.radius) cut.mass.push_back((MOON_GM * r * r * r) / volume);
  cut.ready();
  const double smallest = *std::min_element(cut.radius.begin(), cut.radius.end());
  // Weight of a column down to the middle: about 6e-5 km/s2 ... the spring then gives way by 1 percent.
  cut.stiff = 0.0045;
  std::printf("%d grains of %.0f to %.0f m\n", cut.size(), smallest * 1000, smallest * 3000);

  long steps = 0;
  cut.run(6000, 2e-3, steps);
  vector<int> all(cut.size());
  std::iota(all.begin(), all.end(), 0);
  Vec at, going;
  double much;
  cut.middle(all, at, going, much);
  Vec wide;
  for (int i = 0; i < cut.size(); i++) {
    cut.place[i] = cut.place[i] - at;
    cut.speed[i] = {};
    wide = {std::max(wide.x, std::fabs(cut.place[i].x)), std::max(wide.y, std::fabs(cut.place[i].y)),
            std::max(wide.z, std::fabs(cut.place[i].z))};
  }
  std::printf("settled: %.2f x %.2f x %.2f km, %ld steps\n", wide.x, wide.y, wide.z, steps);
  std::fflush(stdout);

  // On to a circle around Mars, long axis towards it, turning once per lap.
  const double j = 1.5 * MARS_J2 * std::pow(MARS_RADIUS / orbit, 2);
  double rate = std::sqrt((MARS_GM * (1 + j)) / std::pow(orbit, 3));
  for (int i = 0; i < cut.size(); i++) {
    Vec &p = cut.place[i];
    p.x += orbit;
    cut.speed[i] = {-rate * p.y, rate * p.x, 0};
    cut.spin[i] = {0, 0, rate};
  }
  cut.mars = true;
  double lap = 2 * PI / rate;
  // da/dt = -2 brake a for a circle.
  cut.brake = sinking / lap / (2 * orbit);
  double time = 0, end = 1e99, angle = 0, last = 0, reported = 0;
  int file = 0;
  // Four moments per lap until it breaks, then more.
  while (time < end) {
    const double step = lap / 40;
    cut.run(step, 0, steps);
    time += step;
    const vector<int> rest = cut.pile();
    cut.middle(rest, at, going, much);
    const double lost = 1 - much / MOON_GM, away = length(at);
    double turn = std::atan2(at.y, at.x) - last;
    if (turn < -PI) turn += 2 * PI;
    angle += turn;
    last = std::atan2(at.y, at.x);
    if (lost > 0.5 && end > 1e90) {
      end = time + after * lap;
      cut.brake = 0;
      std::printf("BROKEN at %.0f km, %.3f radii of Mars, after %.1f h\n", away, away / MARS_RADIUS, time / 3600);
    }
    if (time - reported > lap) {
      std::printf("%.1f h: %.0f km (%.3f), lost %.4f\n", time / 3600, away, away / MARS_RADIUS, lost);
      std::fflush(stdout);
      reported = time;
    }
    char name[32];
    std::snprintf(name, sizeof name, "/%04d.bin", file++);
    FILE *out = std::fopen((folder + name).c_str(), "wb");
    const double head[8] = {time, (double)cut.size(), lost, angle, away, at.x, at.y, at.z};
    std::fwrite(head, sizeof(double), 8, out);
    for (int i = 0; i < cut.size(); i++) {
      // Relative to what is left, or single precision would only be good to half a metre.
      const Vec p = cut.place[i] - at;
      const Vec v = cut.speed[i];
      const float row[7] = {(float)p.x, (float)p.y, (float)p.z, (float)v.x, (float)v.y, (float)v.z,
                            (float)cut.radius[i]};
      std::fwrite(row, sizeof(float), 7, out);
    }
    std::fclose(out);
    if (away < MARS_RADIUS * 1.6 && end > 1e90) break;
  }
}
