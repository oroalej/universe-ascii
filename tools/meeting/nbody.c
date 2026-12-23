/*
 * Gravity between many particles, with a tree (Barnes & Hut 1986): what is far away pulls as one. The gas also
 * feels pressure and shocks, and turns into stars where it is dense.
 *
 * nbody START ACCELERATIONS            pull on each particle, once
 * nbody START FRAMES FROM TO EVERY DT  a whole run; FRAMES gets stars and gas, every EVERY steps of DT
 *
 * A run saves itself in FRAMES.save every now and then. To go on after a stop, give that file as START, with the
 * time at which it was saved as FROM and the same FRAMES.
 *
 * START holds the numbers of particles, of stars with gas (the first ones), and of gas (the last of those),
 * then masses, x, y, z, vx, vy, vz. FRAMES ends with the time at which each piece of gas became a star.
 * Units: kpc, km/s, millions of years, masses of the Sun.
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define G 4.30091e-6
#define KMS 1.0227121650537077e-3 /* kpc per million years, for 1 km/s */
#define SOFT2 (0.35 * 0.35)       /* softening length, kpc, squared */
#define OPENING 0.65              /* a box this small for its distance counts as one point */
#define LEAF 12                   /* particles in a box that is not divided further */
#define GROUP 48                  /* particles that share one list of what pulls on them */
#define LEVELS 20
#define LONGEST_LIST 200000
#define SAVE_EVERY 8 /* frames */

typedef struct {
  float centre[3], mass, size;
  int first, count;
  int next; /* the box after all that is in this one; negative if it is not divided */
} Box;

static int particles, stars, gas, resumed;
static float *X[3], *V[3], *A[3], *M;
static int *id; /* the particles are sorted along the way, so each keeps its number */
static uint64_t *keys;
static int *order;
static float *spare;
static Box *boxes;
static int box_count, *groups, group_count;
static double potential;

/* Puts two zeros after each bit. */
static uint64_t spread(uint64_t x) {
  x &= 0x1fffff;
  x = (x | x << 32) & 0x1f00000000ffffULL;
  x = (x | x << 16) & 0x1f0000ff0000ffULL;
  x = (x | x << 8) & 0x100f00f00f00f00fULL;
  x = (x | x << 4) & 0x10c30c30c30c30c3ULL;
  return (x | x << 2) & 0x1249249249249249ULL;
}

/* Six passes of 11 bits, so the result ends up where it started. */
static void sort_by_key(void) {
  uint64_t *k = keys, *k2 = malloc(sizeof(uint64_t) * particles);
  int *p = order, *p2 = malloc(sizeof(int) * particles);
  uint64_t *spare_keys = k2;
  int *spare_order = p2;
  for (int bit = 0; bit < 63; bit += 11) {
    int from[2049] = {0};
    for (int i = 0; i < particles; i++) from[((k[i] >> bit) & 2047) + 1]++;
    for (int i = 0; i < 2048; i++) from[i + 1] += from[i];
    for (int i = 0; i < particles; i++) {
      int to = from[(k[i] >> bit) & 2047]++;
      k2[to] = k[i];
      p2[to] = p[i];
    }
    uint64_t *swap = k;
    k = k2, k2 = swap;
    int *swap_order = p;
    p = p2, p2 = swap_order;
  }
  free(spare_keys);
  free(spare_order);
}

static void reorder(float *values) {
#pragma omp parallel for
  for (int i = 0; i < particles; i++) spare[i] = values[order[i]];
  memcpy(values, spare, sizeof(float) * particles);
}

static void build(int first, int end, int level, double size) {
  Box *box = &boxes[box_count++];
  double centre[3] = {0, 0, 0}, mass = 0;
  for (int i = first; i < end; i++) {
    mass += M[i];
    for (int k = 0; k < 3; k++) centre[k] += (double)M[i] * X[k][i];
  }
  *box = (Box){.mass = mass, .size = size / (double)(1LL << level), .first = first, .count = end - first};
  for (int k = 0; k < 3; k++) box->centre[k] = centre[k] / mass;
  if (end - first <= LEAF || level >= LEVELS) {
    box->next = -box_count;
    return;
  }
  /* Sorted by key, the particles of each eighth of the box follow one another. */
  int shift = 3 * (LEVELS - level);
  for (int i = first; i < end;) {
    uint64_t eighth = keys[i] >> shift;
    int inside = i, outside = end;
    while (outside - inside > 1) {
      int middle = (inside + outside) / 2;
      if (keys[middle] >> shift == eighth) inside = middle;
      else outside = middle;
    }
    build(i, outside, level + 1, size);
    i = outside;
  }
  box->next = box_count;
}

static void find_groups(int at) {
  const Box *box = &boxes[at];
  if (box->count <= GROUP || box->next < 0) {
    groups[group_count++] = at;
    return;
  }
  for (int i = at + 1; i < box->next; i = abs(boxes[i].next)) find_groups(i);
}

static void build_tree(void) {
  double low[3], size = 0;
  for (int k = 0; k < 3; k++) {
    double least = 1e30, most = -1e30;
#pragma omp parallel for reduction(min : least) reduction(max : most)
    for (int i = 0; i < particles; i++) {
      if (X[k][i] < least) least = X[k][i];
      if (X[k][i] > most) most = X[k][i];
    }
    low[k] = least;
    if (most - least > size) size = most - least;
  }
  size *= 1.0001;
  double cells = (1 << 21) / size;
#pragma omp parallel for
  for (int i = 0; i < particles; i++) {
    order[i] = i;
    keys[i] = 0;
    for (int k = 0; k < 3; k++) keys[i] |= spread((X[k][i] - low[k]) * cells) << (2 - k);
  }
  sort_by_key();
  for (int k = 0; k < 3; k++) reorder(X[k]), reorder(V[k]);
  reorder(M);
  int *ids = (int *)spare;
  for (int i = 0; i < particles; i++) ids[i] = id[order[i]];
  memcpy(id, ids, sizeof(int) * particles);
  box_count = group_count = 0;
  build(0, particles, 0, size);
  find_groups(0);
}

/* What pulls on a group, with places from its middle: whole boxes far away, single particles close by. */
static int list_for(const float middle[3], const float half[3], float *list[4]) {
  int count = 0;
  for (int at = 0; at < box_count;) {
    const Box *box = &boxes[at];
    float gap2 = 0;
    for (int k = 0; k < 3; k++) {
      float gap = fabsf(box->centre[k] - middle[k]) - half[k];
      if (gap > 0) gap2 += gap * gap;
    }
    if (box->size * box->size < OPENING * OPENING * gap2) {
      for (int k = 0; k < 3; k++) list[k][count] = box->centre[k] - middle[k];
      list[3][count++] = box->mass;
      at = abs(box->next);
    } else if (box->next < 0) {
      for (int i = box->first; i < box->first + box->count; i++) {
        for (int k = 0; k < 3; k++) list[k][count] = X[k][i] - middle[k];
        list[3][count++] = M[i];
      }
      at = -box->next;
    } else {
      at++;
    }
  }
  return count;
}

static void accelerate(void) {
  build_tree();
  double sum = 0;
#pragma omp parallel reduction(+ : sum)
  {
    float *list[4];
    for (int k = 0; k < 4; k++) list[k] = malloc(sizeof(float) * LONGEST_LIST);
    const float *lx = list[0], *ly = list[1], *lz = list[2], *lm = list[3];
#pragma omp for schedule(dynamic, 32)
    for (int g = 0; g < group_count; g++) {
      const Box *box = &boxes[groups[g]];
      int first = box->first, end = first + box->count;
      float middle[3], half[3];
      for (int k = 0; k < 3; k++) {
        float least = 1e30f, most = -1e30f;
        for (int i = first; i < end; i++) {
          if (X[k][i] < least) least = X[k][i];
          if (X[k][i] > most) most = X[k][i];
        }
        middle[k] = (least + most) / 2;
        half[k] = (most - least) / 2;
      }
      int count = list_for(middle, half, list);
      float soft2 = SOFT2;
      for (int i = first; i < end; i++) {
        float x = X[0][i] - middle[0], y = X[1][i] - middle[1], z = X[2][i] - middle[2];
        float ax = 0, ay = 0, az = 0, p = 0;
#pragma omp simd reduction(+ : ax, ay, az, p)
        for (int j = 0; j < count; j++) {
          float dx = lx[j] - x, dy = ly[j] - y, dz = lz[j] - z;
          float near = 1.0f / sqrtf(dx * dx + dy * dy + dz * dz + soft2);
          float pull = lm[j] * near;
          p += pull;
          pull *= near * near;
          ax += pull * dx;
          ay += pull * dy;
          az += pull * dz;
        }
        A[0][i] = G * ax;
        A[1][i] = G * ay;
        A[2][i] = G * az;
        /* Its pull on itself does not count. */
        sum -= 0.5 * G * M[i] * (p - M[i] / sqrt(SOFT2));
      }
    }
    for (int k = 0; k < 4; k++) free(list[k]);
  }
  potential = sum;
}

static void kick(double dt) {
#pragma omp parallel for
  for (int i = 0; i < particles; i++) {
    for (int k = 0; k < 3; k++) V[k][i] += A[k][i] * (float)(dt / 2 * KMS);
  }
}

/*
 * Gas, as particles that carry their share of it (SPH; Monaghan 1992, ARA&A 30, 543; Springel 2010, ARA&A 48,
 * 391). Each one looks at about NEIGHBOURS others around it. The clouds between the stars are far too small to
 * show up, so what counts as warmth here is how fast they move about.
 */
#define NEIGHBOURS 40
#define LEAST_REACH 0.3   /* how far a piece of gas looks around itself, kpc */
#define MOST_REACH 4.0
#define CLOUD_SPEED 12.0 /* km/s */
#define STIFF_AT 3e8     /* Suns per kpc^3. Denser gas resists more, as new stars stir it up */
#define FASTEST_CLOUDS 100.0
#define VISCOSITY 1.0
#define DENSE 3.4e6      /* 0.1 atoms per cm^3 with helium, Suns per kpc^3: no stars form below this */
#define USED_UP 11000.0  /* million years to turn gas as dense as that into stars; see README.md */
#define PACK 16
#define SPLINE 2.546479f /* 8 / pi */

static float *GX[3], *GV[3], *GA[3], *GM, *reach, *next_reach, *density, *sound, *swirl, *born;
static float *kept_reach; /* by number, while the particles are sorted again */
static int *gas_at, *gas_numbers, gas_now;
/* Corners of the boxes of a binary tree over the packs, and how far the gas in them reaches at most. */
static float *low_of[3], *high_of[3], *reach_of;
static int packs;

static void fit_packs(void) {
  int used = (gas_now + PACK - 1) / PACK;
  for (packs = 1; packs < used;) packs *= 2;
#pragma omp parallel for
  for (int p = 0; p < packs; p++) {
    for (int k = 0; k < 3; k++) {
      float least = 1e15f, most = -1e15f;
      for (int i = p * PACK; i < (p + 1) * PACK && i < gas_now; i++) {
        if (GX[k][i] < least) least = GX[k][i];
        if (GX[k][i] > most) most = GX[k][i];
      }
      low_of[k][packs + p] = least;
      high_of[k][packs + p] = most;
    }
  }
  for (int at = packs - 1; at > 0; at--) {
    for (int k = 0; k < 3; k++) {
      low_of[k][at] = fminf(low_of[k][2 * at], low_of[k][2 * at + 1]);
      high_of[k][at] = fmaxf(high_of[k][2 * at], high_of[k][2 * at + 1]);
    }
  }
}

static void fit_reach(void) {
#pragma omp parallel for
  for (int p = 0; p < packs; p++) {
    float most = 0;
    for (int i = p * PACK; i < (p + 1) * PACK && i < gas_now; i++) most = fmaxf(most, reach[i]);
    reach_of[packs + p] = most;
  }
  for (int at = packs - 1; at > 0; at--) reach_of[at] = fmaxf(reach_of[2 * at], reach_of[2 * at + 1]);
}

/* Neighbours that look for others together, how far they look, and the corners of the box around them. */
typedef struct {
  int first, end;
  float far, low[3], high[3];
} Party;

/* The next ones of a pack that are close enough to each other. Some packs span a gap between the galaxies. */
static Party next_party(int first, int end) {
  Party party = {first, first, 0, {GX[0][first], GX[1][first], GX[2][first]}, {GX[0][first], GX[1][first], GX[2][first]}};
  for (; party.end < end; party.end++) {
    Party more = party;
    float size = 0;
    more.far = fmaxf(party.far, reach[party.end]);
    for (int k = 0; k < 3; k++) {
      more.low[k] = fminf(party.low[k], GX[k][party.end]);
      more.high[k] = fmaxf(party.high[k], GX[k][party.end]);
      size = fmaxf(size, more.high[k] - more.low[k]);
    }
    if (size > 2 * more.far) break;
    more.end = party.end;
    party = more;
  }
  return party;
}

/* Packs with gas that a party can feel: closer than it looks, or, with `both`, reaching that close themselves. */
static int packs_near(const Party *party, int both, int *found) {
  int stack[64], depth = 0, count = 0;
  float far = party->far;
  stack[depth++] = 1;
  while (depth) {
    int box = stack[--depth];
    float gap2 = 0;
    for (int k = 0; k < 3; k++) {
      float gap = fmaxf(fmaxf(low_of[k][box] - party->high[k], party->low[k] - high_of[k][box]), 0);
      gap2 += gap * gap;
    }
    float limit = both ? fmaxf(far, reach_of[box]) : far;
    if (!(gap2 < limit * limit)) continue;
    if (box >= packs) {
      found[count++] = box - packs;
      continue;
    }
    stack[depth++] = 2 * box;
    stack[depth++] = 2 * box + 1;
  }
  return count;
}

/* What the gas around a party is like, side by side so that the sums go fast. */
enum { AT, SPEED = 3, MASS = 6, REACH, DENSITY, SOUND, SWIRL, COLUMNS };
static int gather_near(const Party *party, int both, int *found, float *list[COLUMNS]) {
  int near = packs_near(party, both, found), count = 0;
  const float *from[COLUMNS] = {GX[0], GX[1], GX[2],   GV[0], GV[1], GV[2],
                                GM,    reach, density, sound, swirl};
  for (int n = 0; n < near; n++) {
    int first = found[n] * PACK, size = gas_now - first < PACK ? gas_now - first : PACK;
    for (int c = 0; c < COLUMNS; c++) {
      for (int i = 0; i < size; i++) list[c][count + i] = from[c][first + i];
    }
    count += size;
  }
  return count;
}

/* Share of a piece of gas at a distance of q times its reach (cubic spline), and its slope over q. */
static inline float share_at(float q) {
  float left = 1 - q;
  return q < 0.5f ? 1 - 6 * q * q * left : q < 1 ? 2 * left * left * left : 0;
}
static inline float slope_at(float q) {
  float left = 1 - q;
  return q < 0.5f ? 6 * q * (3 * q - 2) : q < 1 ? -6 * left * left : 0;
}

static float cloud_speed(float dense) {
  return fminf(CLOUD_SPEED * sqrtf(1 + dense / (float)STIFF_AT), FASTEST_CLOUDS);
}

/* Density of the gas, how much it swirls, and how far it has to look for its neighbours. */
static void measure(int i, int count, float *const list[COLUMNS]) {
  const float *x = list[AT], *y = list[AT + 1], *z = list[AT + 2], *m = list[MASS];
  const float *u = list[SPEED], *v = list[SPEED + 1], *w = list[SPEED + 2];
  float per = 1 / reach[i], dense = 0, close = 0, opening = 0, cx = 0, cy = 0, cz = 0;
  float px = GX[0][i], py = GX[1][i], pz = GX[2][i], pu = GV[0][i], pv = GV[1][i], pw = GV[2][i];
#pragma omp simd reduction(+ : dense, close, opening, cx, cy, cz)
  for (int j = 0; j < count; j++) {
    float dx = px - x[j], dy = py - y[j], dz = pz - z[j];
    float du = pu - u[j], dv = pv - v[j], dw = pw - w[j];
    float r = sqrtf(dx * dx + dy * dy + dz * dz + 1e-10f), q = r * per;
    dense += m[j] * share_at(q);
    close += q < 1 ? 1.0f : 0.0f;
    float slope = m[j] * slope_at(q) / r;
    opening += slope * (du * dx + dv * dy + dw * dz);
    cx += slope * (dv * dz - dw * dy);
    cy += slope * (dw * dx - du * dz);
    cz += slope * (du * dy - dv * dx);
  }
  float unit = SPLINE * per * per * per;
  density[i] = dense * unit;
  sound[i] = cloud_speed(density[i]);
  opening = fabsf(opening) * unit * per;
  float turn = sqrtf(cx * cx + cy * cy + cz * cz + 1e-20f) * unit * per;
  /* Gas that only shears does not run into itself (Balsara 1995). */
  swirl[i] = opening / (opening + turn + 1e-3f * density[i] * sound[i] * per);
  float wanted = reach[i] * 0.5f * (1 + cbrtf(NEIGHBOURS / fmaxf(close, 1)));
  next_reach[i] = fminf(fmaxf(wanted, LEAST_REACH), MOST_REACH);
}

/* The push of pressure and shocks. Gives the longest safe step, million years. */
static float push_one(int i, int count, float *const list[COLUMNS]) {
  const float *x = list[AT], *y = list[AT + 1], *z = list[AT + 2], *m = list[MASS];
  const float *u = list[SPEED], *v = list[SPEED + 1], *w = list[SPEED + 2];
  const float *theirs = list[REACH], *dense = list[DENSITY], *clouds = list[SOUND], *turns = list[SWIRL];
  float per = 1 / reach[i], unit = SPLINE * per * per * per * per;
  float mine = sound[i] * sound[i] / density[i], ax = 0, ay = 0, az = 0, fastest = sound[i];
  float px = GX[0][i], py = GX[1][i], pz = GX[2][i], pu = GV[0][i], pv = GV[1][i], pw = GV[2][i];
  float my_sound = sound[i], my_density = density[i], my_swirl = swirl[i];
#pragma omp simd reduction(+ : ax, ay, az) reduction(max : fastest)
  for (int j = 0; j < count; j++) {
    float dx = px - x[j], dy = py - y[j], dz = pz - z[j];
    float meet = (pu - u[j]) * dx + (pv - v[j]) * dy + (pw - w[j]) * dz;
    float r = sqrtf(dx * dx + dy * dy + dz * dz + 1e-10f), one = 1 / theirs[j];
    /* The mean of what both see, so that no push comes from nowhere. */
    float slope = 0.5f * (unit * slope_at(r * per) + SPLINE * one * one * one * one * slope_at(r * one));
    float hit = meet < 0 ? meet / r : 0;
    float signal = my_sound + clouds[j] - 3 * hit;
    float shock = -VISCOSITY * signal * hit / (my_density + dense[j]) * 0.5f * (my_swirl + turns[j]);
    float force = m[j] * (mine + clouds[j] * clouds[j] / dense[j] + shock) * slope / r;
    float seen = slope < 0 ? signal : 0;
    fastest = seen > fastest ? seen : fastest;
    ax -= force * dx;
    ay -= force * dy;
    az -= force * dz;
  }
  GA[0][i] = ax;
  GA[1][i] = ay;
  GA[2][i] = az;
  return 0.25f * reach[i] / fastest / (float)KMS;
}

static double push(void) {
  fit_packs();
  fit_reach();
  float longest = 1e9f;
  int used = (gas_now + PACK - 1) / PACK;
#pragma omp parallel reduction(min : longest)
  {
    int *found = malloc(sizeof(int) * used);
    float *list[COLUMNS];
    for (int c = 0; c < COLUMNS; c++) list[c] = malloc(sizeof(float) * used * PACK);
#pragma omp for schedule(dynamic, 16)
    for (int p = 0; p < used; p++) {
      int end = gas_now < (p + 1) * PACK ? gas_now : (p + 1) * PACK;
      for (int i = p * PACK; i < end;) {
        Party party = next_party(i, end);
        int count = gather_near(&party, 0, found, list);
        for (; i < party.end; i++) measure(i, count, list);
      }
    }
#pragma omp for schedule(dynamic, 16)
    for (int p = 0; p < used; p++) {
      int end = gas_now < (p + 1) * PACK ? gas_now : (p + 1) * PACK;
      for (int i = p * PACK; i < end;) {
        Party party = next_party(i, end);
        int count = gather_near(&party, 1, found, list);
        for (; i < party.end; i++) longest = fminf(longest, push_one(i, count, list));
      }
    }
    free(found);
    for (int c = 0; c < COLUMNS; c++) free(list[c]);
  }
  /* The gas looks as far as it should from the next step on. */
  float *swap = reach;
  reach = next_reach, next_reach = swap;
  return longest;
}

/* Number of a particle among the gas, or -1 for anything else and for gas that has become a star. */
static int gas_number(int i) {
  int own = id[i] - (stars - gas);
  return own >= 0 && own < gas && born[own] == 0 ? own : -1;
}

static void gather_gas(void) {
  gas_now = 0;
  for (int i = 0; i < particles; i++) {
    int own = gas_number(i);
    if (own < 0) continue;
    gas_at[gas_now] = i;
    gas_numbers[gas_now] = own;
    for (int k = 0; k < 3; k++) {
      GX[k][gas_now] = X[k][i];
      GV[k][gas_now] = V[k][i];
    }
    GM[gas_now] = M[i];
    reach[gas_now++] = kept_reach[own];
  }
}

/* Moves the gas for one step, in as many smaller ones as it takes. */
static void flow(double dt) {
  gather_gas();
  double left = dt;
  double safe = push();
  while (left > 1e-9) {
    double step = fmin(left, fmin(fmax(safe, dt / 6), dt / 2));
#pragma omp parallel for
    for (int i = 0; i < gas_now; i++) {
      for (int k = 0; k < 3; k++) {
        GV[k][i] += GA[k][i] * (float)(step / 2 * KMS);
        GX[k][i] += GV[k][i] * (float)(step * KMS);
      }
    }
    safe = push();
#pragma omp parallel for
    for (int i = 0; i < gas_now; i++) {
      for (int k = 0; k < 3; k++) GV[k][i] += GA[k][i] * (float)(step / 2 * KMS);
    }
    left -= step;
  }
#pragma omp parallel for
  for (int g = 0; g < gas_now; g++) {
    int i = gas_at[g];
    for (int k = 0; k < 3; k++) {
      X[k][i] = GX[k][g];
      V[k][i] = GV[k][g];
    }
    kept_reach[gas_numbers[g]] = reach[g];
  }
}

/* Dense gas turns into stars, faster where it is denser (Schmidt 1959, Kennicutt 1998). Gives their mass. */
static double form_stars(double time, double dt) {
  double made = 0;
  for (int g = 0; g < gas_now; g++) {
    if (density[g] < DENSE) continue;
    double chance = 1 - exp(-dt / USED_UP * sqrt(density[g] / DENSE));
    if (rand() / (RAND_MAX + 1.0) >= chance) continue;
    born[gas_numbers[g]] = time;
    made += GM[g];
  }
  return made;
}

static void drift(double dt) {
#pragma omp parallel for
  for (int i = 0; i < particles; i++) {
    if (gas_number(i) >= 0) continue;
    for (int k = 0; k < 3; k++) X[k][i] += V[k][i] * (float)(dt * KMS);
  }
  if (gas) flow(dt);
}

static int load(const char *name) {
  FILE *file = fopen(name, "rb");
  if (!file || fread(&particles, 4, 1, file) != 1 || fread(&stars, 4, 1, file) != 1 ||
      fread(&gas, 4, 1, file) != 1)
    return 0;
  size_t n = particles, got;
  for (int k = 0; k < 3; k++) {
    X[k] = malloc(sizeof(float) * n);
    V[k] = malloc(sizeof(float) * n);
    A[k] = malloc(sizeof(float) * n);
  }
  M = malloc(sizeof(float) * n);
  id = malloc(sizeof(int) * n);
  order = malloc(sizeof(int) * n);
  spare = malloc(sizeof(float) * n);
  keys = malloc(sizeof(uint64_t) * n);
  groups = malloc(sizeof(int) * n);
  boxes = malloc(sizeof(Box) * n);
  for (int k = 0; k < 3; k++) {
    GX[k] = malloc(sizeof(float) * (gas + 1));
    GV[k] = malloc(sizeof(float) * (gas + 1));
    GA[k] = malloc(sizeof(float) * (gas + 1));
    low_of[k] = malloc(sizeof(float) * (gas + 64));
    high_of[k] = malloc(sizeof(float) * (gas + 64));
  }
  reach_of = malloc(sizeof(float) * (gas + 64));
  GM = malloc(sizeof(float) * (gas + 1));
  reach = malloc(sizeof(float) * (gas + 1));
  next_reach = malloc(sizeof(float) * (gas + 1));
  density = malloc(sizeof(float) * (gas + 1));
  sound = malloc(sizeof(float) * (gas + 1));
  swirl = malloc(sizeof(float) * (gas + 1));
  gas_at = malloc(sizeof(int) * (gas + 1));
  gas_numbers = malloc(sizeof(int) * (gas + 1));
  born = calloc(gas + 1, sizeof(float));
  kept_reach = malloc(sizeof(float) * (gas + 1));
  for (int i = 0; i < gas; i++) kept_reach[i] = 1;
  got = fread(M, sizeof(float), n, file);
  for (int k = 0; k < 3; k++) got += fread(X[k], sizeof(float), n, file);
  for (int k = 0; k < 3; k++) got += fread(V[k], sizeof(float), n, file);
  /* A run that was saved also knows which gas has become stars. */
  resumed = gas > 0 && fread(born, sizeof(float), gas, file) == (size_t)gas;
  fclose(file);
  for (int i = 0; i < particles; i++) id[i] = i;
  return got == 7 * n;
}

static void write_accelerations(const char *name) {
  float *out = malloc(3 * sizeof(float) * particles);
  for (int i = 0; i < particles; i++) {
    for (int k = 0; k < 3; k++) out[3L * id[i] + k] = A[k][i];
  }
  FILE *file = fopen(name, "wb");
  fwrite(out, sizeof(float), 3L * particles, file);
  fclose(file);
  free(out);
}

/* Everything that a run needs to go on later. */
static void save(const char *frames) {
  char name[1024], done[1024];
  snprintf(name, sizeof name, "%s.save.new", frames);
  snprintf(done, sizeof done, "%s.save", frames);
  FILE *file = fopen(name, "wb");
  fwrite(&particles, 4, 1, file);
  fwrite(&stars, 4, 1, file);
  fwrite(&gas, 4, 1, file);
  float *out = malloc(sizeof(float) * particles);
  float *columns[] = {M, X[0], X[1], X[2], V[0], V[1], V[2]};
  for (int c = 0; c < 7; c++) {
    for (int i = 0; i < particles; i++) out[id[i]] = columns[c][i];
    fwrite(out, sizeof(float), particles, file);
  }
  fwrite(born, sizeof(float), gas, file);
  fclose(file);
  free(out);
  rename(name, done);
}

static void write_frame(FILE *file, float time, float *frame, double rate) {
  double moving = 0;
  for (int i = 0; i < particles; i++) {
    for (int k = 0; k < 3; k++) {
      moving += 0.5 * M[i] * V[k][i] * V[k][i];
      if (id[i] >= stars) continue;
      frame[6L * id[i] + k] = X[k][i];
      frame[6L * id[i] + 3 + k] = V[k][i];
    }
  }
  fwrite(&time, sizeof(float), 1, file);
  fwrite(frame, sizeof(float), 6L * stars, file);
  fflush(file);
  printf("%.0f million years, energy %.6e, gas %d, new stars %.2f Suns a year\n", time, moving + potential,
         gas_now, rate);
  fflush(stdout);
}

int main(int count, char **args) {
  if (count < 3 || !load(args[1])) return 1;
  accelerate();
  if (count < 7) {
    write_accelerations(args[2]);
    return 0;
  }
  double time = atof(args[3]), end = atof(args[4]), dt = atof(args[6]);
  int every = atoi(args[5]);
  FILE *file = fopen(args[2], resumed ? "ab" : "wb");
  float *frame = malloc(6 * sizeof(float) * stars);
  if (!resumed) {
    fwrite(&stars, 4, 1, file);
    fwrite(&gas, 4, 1, file);
  }
  double made = 0;
  for (int step = 0;; step++) {
    if (step % every == 0 && !(resumed && step == 0)) {
      write_frame(file, time, frame, made / (every * dt * 1e6));
      made = 0;
      if (step % (SAVE_EVERY * every) == 0) {
        save(args[2]);
        printf("saved at %.0f\n", time);
      }
    }
    if (time >= end - 1e-6) break;
    kick(dt);
    drift(dt);
    accelerate();
    kick(dt);
    time += dt;
    made += form_stars(time, dt);
  }
  fwrite(born, sizeof(float), gas, file);
  fclose(file);
}
