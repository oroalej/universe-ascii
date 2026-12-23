// Turns the moments of crash.cpp into a film of gas on a grid.
//
//   g++ -O3 -march=native -fopenmp -o pack pack.cpp
//   ./pack <radius of a star, km> <mean mass, Suns> <folder of crash> <film> <table>
//
// The grid goes around the axis: longitude, distance from the axis and height above the plane, in this
// order, the first the fastest. Both halves above and below the plane are averaged. Each cell has two bytes,
// density and heat, both on a logarithmic scale. See README.md for the numbers.

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>

using std::vector;

constexpr double PI = 3.14159265358979323846;
constexpr double SUN_GM = 1.3271244e11, SUN_G = 1.98841e33, BOLTZMANN = 1.380649e-16, NEUTRON_G = 1.674927e-24;
constexpr int LONG = 96, AWAY = 48, HIGH = 12;
/** km: the grid is even up to about SOFT, and logarithmic from there to REACH. */
constexpr double SOFT = 12, REACH = 450;
/** The height of the grid grows with the distance. */
static double heightAt(double r) { return 16 + 0.7 * r; }
static double awayAt(double share) { return SOFT * std::sinh(share * std::asinh(REACH / SOFT)); }
static double shareAt(double r) { return std::asinh(r / SOFT) / std::asinh(REACH / SOFT); }
/** Scales of the bytes: g/cm^3 and K. */
constexpr double THINNEST = 1e8, DENSEST = 3e15, COOLEST = 1e9, HOTTEST = 1e12;

struct Moment {
  double time = 0, each = 0;
  int heavier = 0, count = 0;
  vector<float> rows;
  const float *at(int i) const { return &rows[i * 9]; }
};

static bool read(const std::string &file, Moment &out) {
  FILE *in = std::fopen(file.c_str(), "rb");
  if (!in) return false;
  double head[8];
  bool good = std::fread(head, sizeof(double), 8, in) == 8;
  out.time = head[0], out.count = (int)head[1], out.each = head[2], out.heavier = (int)head[3];
  out.rows.resize(out.count * 9);
  good = good && std::fread(out.rows.data(), 36, out.count, in) == (size_t)out.count;
  std::fclose(in);
  // The tree of gravity pushes all of it a little to one side in the long run. Back to the middle.
  for (int part = 0; part < 6; part++) {
    double sum = 0;
    for (int i = 0; i < out.count; i++) sum += out.rows[i * 9 + part];
    for (int i = 0; i < out.count; i++) out.rows[i * 9 + part] -= (float)(sum / out.count);
  }
  return good;
}

static double kernel(double q) {
  if (q >= 2) return 0;
  if (q >= 1) return (0.25 * (2 - q) * (2 - q) * (2 - q)) / PI;
  return (1 - 1.5 * q * q * (1 - 0.5 * q)) / PI;
}

struct Film {
  vector<float> dense, hot;
};

/** Density in units of the simulation, and the heat of each unit of mass there. */
static Film filmOf(const Moment &m, double km) {
  const int cells = LONG * AWAY * HIGH;
  Film film{vector<float>(cells), vector<float>(cells)};
  vector<double> sum(cells), heat(cells);
#pragma omp parallel
  {
    vector<double> own(cells), ownHeat(cells);
#pragma omp for schedule(dynamic, 256)
    for (int i = 0; i < m.count; i++) {
      const float *p = m.at(i);
      const double x = p[0] * km, y = p[1] * km, z = p[2] * km, r = std::hypot(x, y);
      if (r > REACH * 0.98) continue;
      const double du = 1.0 / AWAY;
      const double wide = std::sqrt(r * r + SOFT * SOFT) * std::asinh(REACH / SOFT) * du;
      // No piece may fall between the cells.
      const double h = std::max({p[8] * km, 0.75 * wide, 0.75 * r * 2 * PI / LONG, 0.75 * heightAt(r) / HIGH});
      const int r0 = std::max(0, (int)(shareAt(std::max(0.0, r - 2 * h)) * AWAY) - 1);
      const int r1 = std::min(AWAY - 1, (int)(shareAt(std::min(REACH, r + 2 * h)) * AWAY) + 1);
      for (int a = r0; a <= r1; a++) {
        const double ra = awayAt((a + 0.5) / AWAY), tall = heightAt(ra);
        for (int l = 0; l < LONG; l++) {
          const double angle = 2 * PI * (l + 0.5) / LONG;
          const double dx = ra * std::cos(angle) - x, dy = ra * std::sin(angle) - y;
          const double flat = dx * dx + dy * dy;
          if (flat > 4 * h * h) continue;
          for (int k = 0; k < HIGH; k++) {
            const double zk = tall * (k + 0.5) / HIGH;
            for (const double side : {zk, -zk}) {
              const double q = std::sqrt(flat + (side - z) * (side - z)) / h;
              if (q >= 2) continue;
              const double w = 0.5 * m.each * kernel(q) / (h * h * h) * km * km * km;
              const int cell = l + LONG * (a + AWAY * k);
              own[cell] += w;
              ownHeat[cell] += w * p[7];
            }
          }
        }
      }
    }
#pragma omp critical
    for (int c = 0; c < cells; c++) sum[c] += own[c], heat[c] += ownHeat[c];
  }
  for (int c = 0; c < cells; c++) film.dense[c] = sum[c], film.hot[c] = sum[c] > 0 ? heat[c] / sum[c] : 0;
  return film;
}

static unsigned char byteOf(double value, double least, double most) {
  if (value <= least) return 0;
  return (unsigned char)std::lround(255 * std::min(1.0, std::log(value / least) / std::log(most / least)));
}

/** Radians per unit of time that the gas of each ring goes around with. */
static vector<double> pacesOf(const Moment &m, double km) {
  vector<double> spin(AWAY), hold(AWAY);
  for (int i = 0; i < m.count; i++) {
    const float *p = m.at(i);
    const double r = std::hypot(p[0], p[1]) * km;
    if (r > REACH) continue;
    const int ring = std::min(AWAY - 1, (int)(shareAt(r) * AWAY));
    spin[ring] += (double)p[0] * p[4] - (double)p[1] * p[3], hold[ring] += p[0] * p[0] + p[1] * p[1];
  }
  // Rings with little in them go by their neighbours.
  vector<double> paces(AWAY);
  for (int r = 0; r < AWAY; r++) {
    double sum = 0, all = 0;
    for (int s = 0; s < AWAY; s++) {
      if (hold[s] <= 0) continue;
      const double w = std::exp(-0.5 * std::pow((r - s) / 1.5, 2)) + 1e-9 / (1 + (r - s) * (r - s));
      sum += w * spin[s] / hold[s], all += w;
    }
    paces[r] = sum / all;
  }
  return paces;
}

/** How far each ring turns from one moment to the next, so that its lumps come to lie on each other. */
static vector<double> turnsOf(const Film &a, const Film &b, const vector<double> &guesses) {
  vector<double> best(guesses), weight(AWAY);
  for (int r = 0; r < AWAY; r++) {
    const double guess = guesses[r];
    double from[LONG], to[LONG], meanA = 0, meanB = 0;
    for (int l = 0; l < LONG; l++) {
      double p = 0, q = 0;
      for (int k = 0; k < HIGH; k++) p += a.dense[l + LONG * (r + AWAY * k)], q += b.dense[l + LONG * (r + AWAY * k)];
      from[l] = std::log(p + 1e-7), to[l] = std::log(q + 1e-7), meanA += from[l] / LONG, meanB += to[l] / LONG;
    }
    double most = -1e9, spread = 1e-9, other = 1e-9;
    for (int l = 0; l < LONG; l++) spread += std::pow(from[l] - meanA, 2), other += std::pow(to[l] - meanB, 2);
    for (double turn = 0.3 * guess; turn < 1.7 * guess + 0.02; turn += 0.01) {
      double match = 0;
      for (int l = 0; l < LONG; l++) {
        const double at = l - turn * LONG / (2 * PI) + LONG;
        const int i = (int)at;
        const double s = at - i;
        match += (to[l] - meanB) * ((1 - s) * from[i % LONG] + s * from[(i + 1) % LONG] - meanA);
      }
      const double score = match / std::sqrt(spread * other) - 0.6 * std::pow((turn - guess) / (guess + 1e-6), 2);
      if (score > most) most = score, best[r] = turn;
    }
    weight[r] = std::sqrt(spread / LONG) * std::max(0.0, most) + 0.02;
  }
  vector<double> smooth(AWAY);
  for (int r = 0; r < AWAY; r++) {
    double sum = 0, all = 0;
    for (int s = 0; s < AWAY; s++) {
      const double w = weight[s] * std::exp(-0.5 * std::pow((r - s) / 1.8, 2));
      sum += w * best[s], all += w;
    }
    smooth[r] = sum / all;
  }
  return smooth;
}

int main(int count, char **args) {
  if (count < 6) return std::puts("pack <km> <Suns> <folder> <film> <table>"), 1;
  const double km = std::atof(args[1]), suns = std::atof(args[2]);
  const double unit = std::sqrt(km * km * km / (SUN_GM * suns)) * 1000;  // ms
  const double grams = SUN_G * suns / std::pow(km * 1e5, 3);
  const double speed = km / (unit / 1000);  // km/s
  const double kelvin = std::pow(speed * 1e5, 2) * NEUTRON_G / (1.5 * BOLTZMANN);
  vector<Moment> all;
  for (int i = 0;; i++) {
    char name[32];
    std::snprintf(name, sizeof name, "/%04d.bin", i);
    Moment m;
    if (!read(args[3] + std::string(name), m)) break;
    all.push_back(std::move(m));
  }
  const int n = (int)all.size();

  // The part of the shape that makes waves: how it stretches, as length and angle.
  vector<double> qx(n), qy(n), apart(n), angle(n);
  for (int k = 0; k < n; k++) {
    const Moment &m = all[k];
    double x[2] = {}, y[2] = {};
    for (int i = 0; i < m.count; i++) {
      const float *p = m.at(i);
      const int star = i < m.heavier ? 0 : 1;
      const double part = 1.0 / (star ? m.count - m.heavier : m.heavier);
      x[star] += p[0] * part, y[star] += p[1] * part;
      if (std::hypot(p[0], p[1]) * km > 120) continue;
      qx[k] += m.each * (p[0] * p[0] - p[1] * p[1]), qy[k] += m.each * 2 * p[0] * p[1];
    }
    apart[k] = std::hypot(x[0] - x[1], y[0] - y[1]);
    angle[k] = std::atan2(qy[k], qx[k]);
    if (k) angle[k] += 2 * PI * std::round((angle[k - 1] - angle[k]) / (2 * PI) + 0.12);
  }
  // Strength of the waves: the second rate of change of that. The crash is when they are strongest.
  vector<double> wave(n);
  const double dt = all[1].time - all[0].time;
  int peak = 1;
  for (int k = 1; k + 1 < n; k++) {
    wave[k] = std::hypot(qx[k + 1] - 2 * qx[k] + qx[k - 1], qy[k + 1] - 2 * qy[k] + qy[k - 1]) / (dt * dt);
    if (wave[k] > wave[peak]) peak = k;
  }
  wave[0] = wave[1], wave[n - 1] = wave[n - 2];
  const double crash = all[peak].time;
  std::printf("%d moments; a unit of time is %.5f ms; strongest waves at %.2f, pieces of %.2e Suns\n", n, unit, crash,
              all[0].each * suns);

  // Many moments while it changes fast.
  vector<int> chosen;
  double next = -1e9;
  for (int k = 0; k < n; k++) {
    const double ms = (all[k].time - crash) * unit;
    if (ms < next - 1e-6) continue;
    chosen.push_back(k);
    next = ms + (ms < -1.3 ? 0.36 : ms < 4 ? 0.11 : ms < 7 ? 0.17 : 0.27);
  }
  FILE *film = std::fopen(args[4], "wb"), *table = std::fopen(args[5], "w");
  vector<vector<double>> turned(1, vector<double>(AWAY));
  Film before;
  std::string rows;
  double escapes = 0, around = 0;
  for (size_t c = 0; c < chosen.size(); c++) {
    const int k = chosen[c];
    const Film now = filmOf(all[k], km);
    if (c) {
      // Lumps go around with the gas, or all as one while two stars or a long one turn.
      vector<double> guess(AWAY);
      const double whole = std::min(1.0, wave[k] / wave[peak] / 0.25);
      for (int from = chosen[c - 1]; from < k; from++) {
        const vector<double> paces = pacesOf(all[from], km);
        for (int r = 0; r < AWAY; r++)
          guess[r] += (1 - whole) * paces[r] * dt + whole * (angle[from + 1] - angle[from]) / 2;
      }
      const vector<double> step = turnsOf(before, now, guess);
      turned.push_back(turned.back());
      for (int r = 0; r < AWAY; r++) turned.back()[r] += step[r];
    }
    vector<unsigned char> bytes;
    for (size_t i = 0; i < now.dense.size(); i++) {
      const unsigned char d = byteOf(now.dense[i] * grams, THINNEST, DENSEST);
      bytes.push_back(d);
      bytes.push_back(d ? byteOf(now.hot[i] * kelvin, COOLEST, HOTTEST) : 0);
    }
    std::fwrite(bytes.data(), 1, bytes.size(), film);
    before = now;
    double hottest = 0, dense = 0;
    // The middle of the long arm: cold and dense matter well outside of the star.
    double armX = 0, armY = 0, armAway = 0, arm = 0;
    vector<float> heats;
    for (int i = 0; i < all[k].count; i++) {
      const float *p = all[k].at(i);
      dense = std::max(dense, (double)p[6]);
      heats.push_back(p[7]);
      const double away = std::hypot((double)p[0], p[1]) * km;
      if (away > 45 && away < 130 && p[6] * grams > 1e11 && p[7] * kelvin < 2.5e10) armX += p[0] * km, armY += p[1] * km, armAway += away, arm++;
    }
    std::nth_element(heats.begin(), heats.begin() + (int)(0.99 * heats.size()), heats.end());
    hottest = heats[(int)(0.99 * heats.size())];
    char row[200];
    std::snprintf(row, sizeof row, "%s[%.4f,%.3f,%.4f,%.4f,%.3g,%.3g,%.1f,%.1f]", c ? "," : "", (all[k].time - crash) * unit,
                  apart[k] * km, angle[k] / 2, wave[k] / wave[peak], dense * grams, hottest * kelvin,
                  arm > 20 ? armAway / arm * armX / std::hypot(armX, armY) : 0,
                  arm > 20 ? armAway / arm * armY / std::hypot(armX, armY) : 0);
    rows += row;
  }
  // What is thrown out for good, and what circles the star, at the end.
  const Moment &end = all.back();
  vector<std::pair<double, int>> sorted;
  for (int i = 0; i < end.count; i++) sorted.push_back({std::hypot((double)end.at(i)[0], end.at(i)[1], end.at(i)[2]), i});
  std::sort(sorted.begin(), sorted.end());
  // The pull of what is further out than each piece.
  vector<double> beyond(end.count + 1);
  for (int k = end.count - 1; k >= 0; k--) beyond[k] = beyond[k + 1] + end.each / std::max(sorted[k].first, 0.1);
  double fast = 0;
  for (int k = 0; k < end.count; k++) {
    const float *p = end.at(sorted[k].second);
    const double v2 = (double)p[3] * p[3] + p[4] * p[4] + p[5] * p[5];
    const double energy = v2 / 2 - end.each * k / std::max(sorted[k].first, 0.1) - beyond[k + 1];
    if (energy > 0) escapes += end.each * suns, fast += end.each * suns * std::sqrt(2 * energy) * speed;
    else if (p[6] * grams < 1e13 && sorted[k].first * km > 20) around += end.each * suns;
  }
  std::fprintf(table, "{\"pieces\":%d,\"escapes\":%.5f,\"escapeSpeed\":%.0f,\"around\":%.3f,", end.count, escapes,
               escapes > 0 ? fast / escapes : 0, around);
  std::fprintf(table, "\"grid\":[%d,%d,%d],\"moments\":[%s],\"turned\":[", LONG, AWAY, HIGH, rows.c_str());
  for (size_t c = 0; c < turned.size(); c++) {
    std::fprintf(table, "%s[", c ? "," : "");
    for (int r = 0; r < AWAY; r++) std::fprintf(table, "%s%.3f", r ? "," : "", turned[c][r]);
    std::fprintf(table, "]");
  }
  std::fprintf(table, "]}\n");
  std::fclose(film);
  std::fclose(table);
  std::printf("%zu moments kept, %.5f Suns escape at %.0f km/s, %.3f Suns circle\n", chosen.size(), escapes,
              escapes > 0 ? fast / escapes : 0, around);
}
