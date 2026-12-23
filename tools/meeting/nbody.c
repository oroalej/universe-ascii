/*
 * Gravity between many particles, with a tree (Barnes & Hut 1986): what is far away pulls as one.
 *
 * nbody START ACCELERATIONS            pull on each particle, once
 * nbody START FRAMES FROM TO EVERY DT  a whole run; FRAMES gets the stars, every EVERY steps of DT
 *
 * START holds the number of particles and of stars (the first ones), then masses, x, y, z, vx, vy, vz.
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

typedef struct {
  float centre[3], mass, size;
  int first, count;
  int next; /* the box after all that is in this one; negative if it is not divided */
} Box;

static int particles, stars;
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

static void drift(double dt) {
#pragma omp parallel for
  for (int i = 0; i < particles; i++) {
    for (int k = 0; k < 3; k++) X[k][i] += V[k][i] * (float)(dt * KMS);
  }
}

static int load(const char *name) {
  FILE *file = fopen(name, "rb");
  if (!file || fread(&particles, 4, 1, file) != 1 || fread(&stars, 4, 1, file) != 1) return 0;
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
  got = fread(M, sizeof(float), n, file);
  for (int k = 0; k < 3; k++) got += fread(X[k], sizeof(float), n, file);
  for (int k = 0; k < 3; k++) got += fread(V[k], sizeof(float), n, file);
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

static void write_frame(FILE *file, float time, float *frame) {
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
  printf("%.0f million years, energy %.6e\n", time, moving + potential);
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
  FILE *file = fopen(args[2], "wb");
  float *frame = malloc(6 * sizeof(float) * stars);
  fwrite(&stars, 4, 1, file);
  for (int step = 0;; step++) {
    if (step % every == 0) write_frame(file, time, frame);
    if (time >= end - 1e-6) break;
    kick(dt);
    drift(dt);
    accelerate();
    kick(dt);
    time += dt;
  }
  fclose(file);
}
