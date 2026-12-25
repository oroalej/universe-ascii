/*
 * Orbits of the Milky Way, Andromeda, the Triangulum Galaxy and the Large Magellanic Cloud over the next
 * 10 billion years, after the model of Sawala et al. 2025 (arXiv 2408.00064). See README.md.
 *
 * orbits SET COUNT [TRACK] [MISS]
 *   SET    which measured values: 0 Sawala et al. 2025, 1 Wu et al. 2026, 2 Wu, Zhang & Huang 2026,
 *          3 as 2, with the motion of the Gaia Collaboration 2026
 *   COUNT  how many possible futures to try, with values drawn from the measured ranges
 *   TRACK  file for the future that follows from the middle values
 *   MISS   file for the future without a merger that is closest to the average one
 *
 * orbits SET past TRACK
 *   The same four galaxies back in time instead, from the middle values. Here only the part of a halo that is closer
 *   to its middle pulls on what is inside it, as in Vasiliev et al. 2021 (arXiv 2009.10726).
 *
 * Units: kpc, km/s, millions of years and masses of the Sun, on galactic axes.
 */
#include <math.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define G 4.30091e-6
#define KMS 1.0227121650537077e-3 /* kpc per million years, for 1 km/s */
#define CRITICAL 127.4            /* critical density of the universe, solar masses per kpc^3 */
#define SOFT2 400.0               /* galaxies count as balls of 20 kpc, squared */
#define MERGED 20.0               /* kpc */
#define YEARS 10000               /* millions */
#define ROWS_EVERY 5              /* millions of years between the rows of a track */
#define PAST 500                  /* millions of years that the track into the past covers */
#define AHEAD 10                  /* millions of years after today that it begins */
#define DEGREE (M_PI / 180)

enum { MILKY_WAY, ANDROMEDA, TRIANGULUM, LMC, COUNT };
enum { MASS, CONCENTRATION, MODULUS, EAST, NORTH, RADIAL, VALUES };

typedef struct {
  double mass, concentration;
  double scale, r200, shape, fastest; /* of its halo, an NFW profile */
  double x[3], v[3];
  int there;
} Galaxy;

typedef struct {
  double merged, first, first_apart, closest, closest_time, lmc_ends, triangulum_ends; /* -1: never */
} Result;

typedef struct {
  double value, spread;
} Measured;
typedef Measured Values[COUNT][VALUES];

static void set_halo(Galaxy *g) {
  double c = g->concentration;
  g->r200 = cbrt(3 * g->mass / (4 * M_PI * 200 * CRITICAL));
  g->scale = g->r200 / c;
  g->shape = log(1 + c) - c / (1 + c);
  g->fastest = sqrt(G * g->mass / g->scale * 0.2162 / g->shape);
}

static double density(const Galaxy *g, double r) {
  double x = r / g->scale;
  return g->mass / (4 * M_PI * g->scale * g->scale * g->scale * g->shape * x * (1 + x) * (1 + x));
}

/* How fast dark matter moves about in a halo: Zentner & Bullock 2003. */
static double dispersion(const Galaxy *g, double r) {
  double x = r / g->scale;
  return g->fastest * 1.4393 * pow(x, 0.354) / (1 + 1.1756 * pow(x, 0.725));
}

/* For the past: only the part of a halo that is closer to its middle pulls. */
static int inside_halos = 0;

/* Dynamical friction inside the halo of the heavier one: Chandrasekhar 1943. For the past with the logarithm that
   Correa Magnus & Vasiliev 2022, arXiv 2110.00018, compared with full simulations of the Large Magellanic Cloud. */
static double friction(const Galaxy *host, const Galaxy *guest, double r, double v) {
  if (r >= host->r200 || v <= 0) return 0;
  double inner = guest->scale >= 8 ? 2.2 * guest->scale - 14 : 0.45 * guest->scale;
  if (inside_halos) inner = 17 * pow(guest->mass / 1e11, .6);
  double logarithm = log(r / inner);
  if (logarithm <= 0) return 0;
  double X = v / (M_SQRT2 * dispersion(host, r));
  return 4 * M_PI * G * G * guest->mass * density(host, r) * logarithm / (v * v) *
         (erf(X) - 2 * X / sqrt(M_PI) * exp(-X * X));
}

/* Mass that pulls on something at some distance. */
static double pulling(const Galaxy *g, double r) {
  if (!inside_halos || r >= g->r200) return g->mass;
  double x = r / g->scale;
  return g->mass * (log(1 + x) - x / (1 + x)) / g->shape;
}

static void accelerate(Galaxy *g, double a[COUNT][3]) {
  memset(a, 0, sizeof(double) * COUNT * 3);
  for (int i = 0; i < COUNT; i++) {
    for (int j = i + 1; j < COUNT; j++) {
      if (!g[i].there || !g[j].there) continue;
      double d[3], w[3], r2 = 0, v2 = 0;
      for (int k = 0; k < 3; k++) {
        d[k] = g[j].x[k] - g[i].x[k];
        w[k] = g[j].v[k] - g[i].v[k];
        r2 += d[k] * d[k];
        v2 += w[k] * w[k];
      }
      /* The softening stands for how spread out a halo is, which is counted already where only its inner part pulls. */
      double r = sqrt(r2), v = sqrt(v2), s = r2 + (inside_halos ? 0 : SOFT2), pull = G / (s * sqrt(s));
      for (int k = 0; k < 3; k++) {
        a[i][k] += pull * pulling(&g[j], r) * d[k];
        a[j][k] -= pull * pulling(&g[i], r) * d[k];
      }
      int host = g[j].mass > g[i].mass ? j : i, guest = i + j - host;
      double drag = friction(&g[host], &g[guest], r, v), both = g[host].mass + g[guest].mass;
      if (drag == 0) continue;
      for (int k = 0; k < 3; k++) {
        double way = (g[guest].v[k] - g[host].v[k]) / v;
        a[guest][k] -= drag * way * g[host].mass / both;
        a[host][k] += drag * way * g[guest].mass / both;
      }
    }
  }
}

/* The lighter one becomes part of the heavier one. */
static void merge(Galaxy *g, int i, int j) {
  int into = g[i].mass >= g[j].mass ? i : j;
  double both = g[i].mass + g[j].mass;
  for (int k = 0; k < 3; k++) {
    g[into].x[k] = (g[i].x[k] * g[i].mass + g[j].x[k] * g[j].mass) / both;
    g[into].v[k] = (g[i].v[k] * g[i].mass + g[j].v[k] * g[j].mass) / both;
  }
  g[into].mass = both;
  set_halo(&g[into]);
  g[i + j - into].there = 0;
}

static void write_row(FILE *out, int t, const Galaxy *g) {
  fprintf(out, "%d", t);
  for (int i = 0; i < COUNT; i++) {
    fprintf(out, " %d %.4f %.4f %.4f %.4f %.4f %.4f %.5e", g[i].there, g[i].x[0], g[i].x[1], g[i].x[2],
            g[i].v[0], g[i].v[1], g[i].v[2], g[i].mass);
  }
  fprintf(out, "\n");
}

/* One million years on, or back. Friction works the other way round by itself, as the speeds are the same. */
static void step(Galaxy *g, double a[COUNT][3], double way) {
  for (int i = 0; i < COUNT; i++) {
    for (int k = 0; g[i].there && k < 3; k++) {
      g[i].v[k] += a[i][k] / 2 * KMS * way;
      g[i].x[k] += g[i].v[k] * KMS * way;
    }
  }
  accelerate(g, a);
  for (int i = 0; i < COUNT; i++) {
    for (int k = 0; g[i].there && k < 3; k++) g[i].v[k] += a[i][k] / 2 * KMS * way;
  }
}

/* From a little after today, so that the slope is known today, to long ago. */
static void run_back(Galaxy *g, FILE *out) {
  double a[COUNT][3];
  accelerate(g, a);
  for (int t = 0; t < AHEAD; t++) step(g, a, 1);
  for (int t = AHEAD; t >= -PAST; t--) {
    if (t % ROWS_EVERY == 0) write_row(out, t, g);
    step(g, a, -1);
  }
}

/* Steps of a million years. Without a file it stops when the two large galaxies have merged. */
static Result run(Galaxy *g, FILE *out) {
  Result o = {-1, -1, -1, 1e9, 0, -1, -1};
  double a[COUNT][3], last = 1e9;
  accelerate(g, a);
  for (int t = 0;; t++) {
    if (out && t % ROWS_EVERY == 0) write_row(out, t, g);
    if (t >= YEARS) return o;
    step(g, a, 1);
    int now = t + 1, changed = 0;
    for (int i = 0; i < COUNT; i++) {
      for (int j = i + 1; j < COUNT && g[i].there; j++) {
        if (!g[j].there) continue;
        double r = 0;
        for (int k = 0; k < 3; k++) r += pow(g[i].x[k] - g[j].x[k], 2);
        r = sqrt(r);
        int large = i == MILKY_WAY && j == ANDROMEDA;
        if (large) {
          if (r < o.closest) o.closest = r, o.closest_time = now;
          /* Further out, the Milky Way only jumps because it swallows the LMC. */
          if (o.first < 0 && r > last && r < 450) o.first = now, o.first_apart = last;
          last = r;
        }
        if (r >= MERGED) continue;
        merge(g, i, j);
        changed = 1;
        if (large) {
          o.merged = now;
          if (o.first < 0) o.first = now, o.first_apart = r;
          if (!out) return o;
        } else if (i == MILKY_WAY && j == LMC) {
          o.lmc_ends = now;
        } else if (i == ANDROMEDA && j == TRIANGULUM) {
          o.triangulum_ends = now;
        }
      }
    }
    if (changed) accelerate(g, a);
  }
}

/* Mass in 10^10 Suns, concentration, distance modulus, motion east and north in microarcseconds a year,
 * and speed away from us. */
static const Values SAWALA = {
    {{100, 20}, {10, 2}},
    {{130, 40}, {10, 2}, {24.407, .032}, {48.9, 10.5}, {-36.9, 8.1}, {-301, 1}},
    {{30, 10}, {10, 2}, {24.67, .07}, {31, 19}, {-29, 16}, {-179.2, 1.8}},
    {{15, 5}, {10, 2}, {18.477, .026}, {1910, 20}, {229, 47}, {262.2, 3.4}},
};

static void motion(Measured *galaxy, double east, double s_east, double north, double s_north) {
  galaxy[EAST] = (Measured){east, s_east};
  galaxy[NORTH] = (Measured){north, s_north};
}

static void choose(int set, Values p) {
  memcpy(p, SAWALA, sizeof(Values));
  if (set >= 1) {
    p[ANDROMEDA][CONCENTRATION] = (Measured){15, 2.5};
    motion(p[ANDROMEDA], 45.9, 8.1, -20.5, 6.6);
    motion(p[TRIANGULUM], 30.6, 5.7, 19, 5.7);
  }
  if (set == 2) {
    motion(p[ANDROMEDA], 36.6, 2.2, -24.9, 2.3);
    motion(p[TRIANGULUM], 58.4, 2.5, 10.3, 2.4);
  }
  if (set == 3) {
    motion(p[ANDROMEDA], 19, 5, -68, 8);
    motion(p[TRIANGULUM], 67, 4, 9, 5);
  }
}

/* Right ascension and declination, degrees. */
static const double SKY[COUNT][2] = {{0, 0}, {10.6847, 41.2687}, {23.4621, 30.6599}, {78.76, -69.19}};
static const double TO_GALACTIC[3][3] = {
    {-0.0548755604, -0.8734370902, -0.4838350155},
    {0.4941094279, -0.44482963, 0.7469822445},
    {-0.867666149, -0.1980763734, 0.4559837762},
};
/* From the centre of the Milky Way, as in Sawala et al. */
static const double SUN_X = 8.122, SUN_V[3] = {12.9, 245.6, 7.78};
/* The same as in src/core/physics/solarMotion.ts, so that the speeds of today fit together: Gaia Collaboration 2023,
   A&A 674, A37, eq. 11. */
static const double SUN_V_PAST[3] = {9.3, 251.5, 8.59};

static void place(Galaxy *g, int i, const double *q) {
  memset(g, 0, sizeof *g);
  g->mass = q[MASS] * 1e10;
  g->concentration = q[CONCENTRATION];
  g->there = 1;
  set_halo(g);
  if (i == MILKY_WAY) return;
  double kpc = pow(10, q[MODULUS] / 5 - 2), across = 4.740470463e-3 * kpc;
  double ca = cos(SKY[i][0] * DEGREE), sa = sin(SKY[i][0] * DEGREE);
  double cd = cos(SKY[i][1] * DEGREE), sd = sin(SKY[i][1] * DEGREE);
  double away[3] = {cd * ca, cd * sa, sd}, east[3] = {-sa, ca, 0}, north[3] = {-sd * ca, -sd * sa, cd};
  for (int l = 0; l < 3; l++) {
    double x = kpc * away[l];
    double v = q[RADIAL] * away[l] + across * (q[EAST] * east[l] + q[NORTH] * north[l]);
    for (int k = 0; k < 3; k++) {
      g->x[k] += TO_GALACTIC[k][l] * x;
      g->v[k] += TO_GALACTIC[k][l] * v;
    }
  }
  g->x[0] -= SUN_X;
  for (int k = 0; k < 3; k++) g->v[k] += inside_halos ? SUN_V_PAST[k] : SUN_V[k];
}

/* A normal distribution, cut off at twice its width. */
static double normal(unsigned *seed) {
  for (;;) {
    double u = (rand_r(seed) + 1.) / (RAND_MAX + 2.), w = (rand_r(seed) + 1.) / (RAND_MAX + 2.);
    double g = sqrt(-2 * log(u)) * cos(2 * M_PI * w);
    if (fabs(g) <= 2) return g;
  }
}

/* One possible future. Returns how far its values are from the middle ones. */
static double draw(int which, const Values p, Galaxy *g) {
  unsigned seed = 1000 + which * 7919;
  double off = 0;
  for (int k = 0; k < 20; k++) rand_r(&seed);
  for (int i = 0; i < COUNT; i++) {
    double q[VALUES];
    for (int k = 0; k < VALUES; k++) {
      double by = normal(&seed);
      q[k] = p[i][k].value + p[i][k].spread * by;
      off += by * by;
    }
    place(&g[i], i, q);
  }
  return off / (COUNT * VALUES);
}

static int ascending(const void *a, const void *b) {
  double x = *(const double *)a, y = *(const double *)b;
  return (x > y) - (x < y);
}

/* The value that a share of all results stays below. Leaves out what never happens. */
static double share(const Result *all, int n, size_t field, int misses_only, double part) {
  double *list = malloc(n * sizeof(double));
  int count = 0;
  for (int i = 0; i < n; i++) {
    double value = *(const double *)((const char *)&all[i] + field);
    if (value >= 0 && !(misses_only && all[i].merged > 0)) list[count++] = value;
  }
  qsort(list, count, sizeof(double), ascending);
  double found = count ? list[(int)(part * (count - 1))] : -1;
  free(list);
  return found;
}
#define SHARE(field, misses, part) share(all, n, offsetof(Result, field), misses, part)

static int happens(const Result *all, int n, size_t field) {
  int count = 0;
  for (int i = 0; i < n; i++) count += *(const double *)((const char *)&all[i] + field) > 0;
  return count;
}
#define HAPPENS(field) (100. * happens(all, n, offsetof(Result, field)) / n)

static void write_track(const char *file, Galaxy *g) {
  FILE *out = fopen(file, "w");
  Result r = run(g, out);
  fclose(out);
  printf("  merged %.0f, first pass %.0f at %.1f kpc, closest %.0f kpc at %.0f; LMC %.0f, Triangulum %.0f\n",
         r.merged, r.first, r.first_apart, r.closest, r.closest_time, r.lmc_ends, r.triangulum_ends);
}

static void place_middle(Galaxy *g, const Values p) {
  for (int i = 0; i < COUNT; i++) {
    double q[VALUES];
    for (int k = 0; k < VALUES; k++) q[k] = p[i][k].value;
    place(&g[i], i, q);
  }
}

int main(int count, char **args) {
  int set = atoi(args[1]), n = atoi(args[2]);
  Values p;
  Galaxy g[COUNT];
  choose(set, p);
  if (strcmp(args[2], "past") == 0) {
    /* Dense enough for 3.9e11 Suns inside 50 kpc. Correa Magnus & Vasiliev 2022 measured 4.5 ± 0.4e11. */
    p[MILKY_WAY][CONCENTRATION].value = 14;
    inside_halos = 1;
    place_middle(g, p);
    FILE *out = fopen(args[3], "w");
    run_back(g, out);
    fclose(out);
    return 0;
  }
  if (count > 3) {
    place_middle(g, p);
    printf("middle values:\n");
    write_track(args[3], g);
  }

  Result *all = malloc(n * sizeof(Result));
#pragma omp parallel for schedule(dynamic, 16)
  for (int i = 0; i < n; i++) {
    Galaxy own[COUNT];
    draw(i, p, own);
    all[i] = run(own, NULL);
  }
  printf("set %d, %d futures: %.1f%% merge, at %.0f; first pass %.0f at %.1f kpc\n", set, n, HAPPENS(merged),
         SHARE(merged, 0, .5), SHARE(first, 0, .5), SHARE(first_apart, 0, .5));
  printf("  LMC %.0f; Triangulum %.0f%%, at %.0f\n", SHARE(lmc_ends, 0, .5), HAPPENS(triangulum_ends),
         SHARE(triangulum_ends, 0, .5));

  if (count > 4) {
    double apart = SHARE(closest, 1, .5), time = SHARE(closest_time, 1, .5), least = 1e9;
    int best = -1;
    for (int i = 0; i < n; i++) {
      if (all[i].merged > 0 || all[i].lmc_ends < 0) continue;
      double off = fabs(all[i].closest / apart - 1) * 10 + fabs(all[i].closest_time / time - 1) * 10;
      off += draw(i, p, g);
      if (off < least) least = off, best = i;
    }
    printf("without a merger, closest %.0f kpc at %.0f. Most like that, number %d:\n", apart, time, best);
    draw(best, p, g);
    write_track(args[4], g);
  }
  free(all);
}
