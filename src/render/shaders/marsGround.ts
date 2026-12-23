import { planets } from '@/core/bodies/catalog/planets.ts';
import { semiAxes } from '@/core/bodies/shape.ts';
import { DEG } from '@/core/constants.ts';
import { marsDustGlsl, marsHillsGlsl } from '@/render/shaders/marsAir.ts';

/** East, north and up at the site on the axes of Mars, as the shader reads a matrix, for where the ground is still a ball. */
const siteAxes = (): string => {
  const { appearance, radius } = planets.find(({ id }) => id === 'mars')!;
  const { latitude, longitude } = appearance.site!;
  const [across, , up] = semiAxes(radius);
  // The same latitude as in GroundPatch, where the ball is not flattened.
  const lat = Math.atan((up / across) * Math.tan(latitude * DEG));
  const [sinLat, cosLat] = [Math.sin(lat), Math.cos(lat)];
  const [sinLon, cosLon] = [Math.sin(longitude * DEG), Math.cos(longitude * DEG)];
  const axes = [-sinLon, cosLon, 0, -sinLat * cosLon, -sinLat * sinLon, cosLat];
  return axes.map((value) => (value * across).toFixed(4)).join(', ');
};

/**
 * Arcadia Planitia next to a craft, down to a few centimetres: a plain of dust over ice. The kinds of things that lie
 * there are known from orbit and from landers in such places, but where each of them lies is made up.
 *
 * The place: HiRISE ESP_060811_2205, "Candidate Landing Site for SpaceX Starship East of Arcadia Planitia".
 * Polygons: 3 to 6 m wide nearly everywhere on the northern plains, and larger ones of 20 to 25 m (Mellon et al. 2008,
 * doi 10.1029/2007JE003039). Thousands were mapped in northern Amazonis Planitia, with ice some tens of cm below them
 * (JGR Planets 130, 2025, doi 10.1029/2024JE008724).
 * Stones: they cover 0 to 10% of such plains, and more around craters (Golombek et al. 2008, doi 10.1029/2007JE003065).
 * Craters: many are 45 to 500 m wide cones without a rim, 2 to 20 m deep, which grew when ice around them went into the
 * air (Viola et al. 2015, Icarus 248, 190).
 * Chosen by eye: how wide and deep the troughs are, the soft-rimmed craters, the sheets and tails of dust, the ripples,
 * the lines of the dust devils, the wind, and all colours, which start from those of the map.
 */
export const marsGroundGlsl = /* glsl */ `
/** How much of the air and of the ground close up is drawn, 0 to 1, and the height of the camera, km. */
uniform vec2 uMars;
/** The place of the camera on the axes of Mars, in its radii. */
uniform vec3 uMarsEye;
/** How far the true ground is, as a share of the way to the flat piece of the ball that is drawn in its place. */
float marsShare = 1.0;
${marsDustGlsl}

/** East and north from the site on the ball, km. */
const mat3x2 MARS_SITE = transpose(mat2x3(${siteAxes()}));
${marsHillsGlsl}
/** From where the wind blows most of the year, and across that. */
const vec2 WIND = vec2(0.809, 0.588);
const vec2 ASIDE = vec2(-0.588, 0.809);

/** What lies on the plain: its slope to the east and north, how dark its shadows are, how pale it is, and how much of it is bare rock. */
struct Plain {
  vec2 slope;
  float shadow;
  float pale;
  float rock;
};

/**
 * Where a line of sight meets the ground. The flat pieces of the ball lie up to 2 km below that, which would be seen as
 * a jump where the ground around the camera takes over from the ball.
 */
vec3 marsTrue(vec3 piece) {
  vec3 way = piece - uMarsEye;
  float a = dot(way, way);
  float b = dot(way, uMarsEye);
  float inside = b * b - a * (dot(uMarsEye, uMarsEye) - 1.0);
  if (uClose > 0.5 || inside < 0.0) return piece;
  marsShare = mix(1.0, (-b - sqrt(inside)) / a, uMars.x);
  return uMarsEye + way * marsShare;
}

float marsBell(float x) {
  return exp(-x * x);
}

/** Chances from 0 to 1 for a cell. They start again after 2048 cells, which is further than anybody can see them. */
float marsChance(vec2 cell, float key) {
  return hash3(vec3(mod(cell, 2048.0), key));
}

/** Which way the noise rises at a corner of a cell. */
vec2 marsLean(vec2 cell, float key) {
  float chance = marsChance(cell, key);
  return vec2(chance, fract(chance * 113.7)) * 2.5 - 1.25;
}

/** Smooth noise in x, about 0.5 on average, and its slope in y and z, per cell. It shows less of its cells than valueNoise. */
vec3 marsNoise(vec2 at, float key) {
  vec2 i = floor(at);
  vec2 f = fract(at);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 du = 6.0 * f * (1.0 - f);
  vec2 a = marsLean(i, key);
  vec2 b = marsLean(i + vec2(1.0, 0.0), key);
  vec2 c = marsLean(i + vec2(0.0, 1.0), key);
  vec2 d = marsLean(i + 1.0, key);
  float high = dot(a, f);
  vec2 more = vec2(dot(b, f - vec2(1.0, 0.0)), dot(c, f - vec2(0.0, 1.0))) - high;
  float k = dot(d, f - 1.0) - high - more.x - more.y;
  vec2 slope = a + u.x * (b - a) + u.y * (c - a) + u.x * u.y * (a - b - c + d) + du * (more + k * u.yx);
  return vec3(0.5 + high + dot(more, u) + k * u.x * u.y, slope);
}

/**
 * An old crater. at is from its middle in its radii. Where ice under it has gone into the air, it has grown into a wide
 * and shallow cone without a rim, and the others are bowls with a soft rim, half filled with dust.
 */
void marsCrater(inout Plain plain, vec2 at, float depth, float seen, float own) {
  float r = length(at);
  if (r > 3.6) return;
  vec2 away = at / max(r, 1e-4);
  r *= 0.84 + 0.32 * valueNoise(vec3(away * 1.7, own * 97.0));
  bool grown = own < 0.55;
  float fall = grown ? 0.8 * depth * smoothstep(0.0, 0.3, r) * (1.0 - smoothstep(0.75, 1.15, r)) : 0.0;
  if (!grown && r < 1.0) fall = 4.0 * depth * r * (1.0 - r * r);
  float rim = grown ? 0.0 : marsBell((r - 1.04) / 0.3);
  plain.slope += away * (fall - depth * 0.24 * 2.0 * (r - 1.04) / 0.09 * rim) * seen;
  plain.pale += seen * (0.24 * (1.0 - smoothstep(0.2, 0.75, r)) - 0.6 * depth * rim);
  // Dust that settled behind the rim, out of the wind.
  float down = dot(at, WIND);
  float aside = dot(at, ASIDE) / (0.75 + 0.14 * down);
  plain.pale += seen * (0.08 + 0.3 * fract(own * 7.0)) * smoothstep(0.6, 1.2, down) * (1.0 - smoothstep(1.4, 3.5, down)) * exp(-1.6 * aside * aside);
}

/** Craters of one size. size is the width of a cell and span that of a sample, m. */
void marsCraters(inout Plain plain, vec2 at, float size, float key, float span, float many) {
  float seen = 1.0 - smoothstep(0.02, 0.07, span / size);
  if (seen <= 0.0) return;
  vec2 cell = floor(at / size);
  vec2 nearer = step(fract(at / size), vec2(0.5));
  for (int k = 0; k < 4; k++) {
    vec2 corner = cell + vec2(k & 1, k >> 1) - nearer;
    float chance = marsChance(corner, key);
    if (chance > many) continue;
    vec2 place = vec2(marsChance(corner, key + 1.0), marsChance(corner, key + 2.0));
    float own = fract(chance * 91.7);
    float radius = size * (0.022 + 0.12 * own * own);
    vec2 middle = (corner + 0.3 + 0.4 * place) * size;
    // The base stands on level ground.
    if (length(middle) < 600.0 + 2.5 * radius) continue;
    marsCrater(plain, (at - middle) / radius, 0.03 + 0.17 * place.x * place.x, seen, place.y);
  }
}

/**
 * Frozen ground that cracks in every winter: a net of shallow troughs, which dust has half filled. size is the width of a
 * polygon, wide and deep are those of a trough, m. foot holds the two sides of a sample on the ground: a trough that is
 * narrower than that gets wider and fainter instead of breaking up. Returns where the troughs are.
 */
float marsPolygons(inout Plain plain, vec2 at, float size, float wide, float deep, float key, mat2 foot, float span, float strength) {
  float seen = strength * (1.0 - smoothstep(0.13, 0.42, span / size));
  if (seen <= 0.0) return 0.0;
  vec2 p = at / size;
  vec2 cell = floor(p);
  vec2 first = vec2(0.0);
  vec2 second = vec2(0.0);
  float one = 1e9;
  float two = 1e9;
  for (int k = 0; k < 9; k++) {
    vec2 corner = cell + vec2(k % 3, k / 3) - 1.0;
    vec2 middle = corner + 0.5 + 0.84 * (vec2(marsChance(corner, key), marsChance(corner, key + 1.0)) - 0.5);
    vec2 way = middle - p;
    float far = dot(way, way);
    if (far < one) {
      two = one;
      second = first;
      one = far;
      first = way;
    } else if (far < two) {
      two = far;
      second = way;
    }
  }
  vec2 over = second - first;
  float apart = max(length(over), 1e-3);
  vec2 towards = over / apart;
  float drawn = length(vec2(wide, 0.9 * length(towards * foot)));
  float share = wide / drawn;
  float edge = max(dot(0.5 * (first + second), towards), 0.0) * size / drawn;
  float trough = marsBell(edge);
  // Down into the trough, and a low shoulder of earth that it has pushed up on each side.
  float shoulder = marsBell((edge - 1.9) / 0.7);
  float steep = deep / wide * (2.0 * edge * trough + 0.22 * 2.0 * (edge - 1.9) / 0.49 * shoulder);
  plain.slope += towards * -steep * seen * share * share;
  plain.pale += seen * share * (0.1 * shoulder - (0.34 - 0.18 * share) * trough);
  return trough * seen;
}

/**
 * Stones of one size with their shadows, m. sun is east, north and up. Those that lie together were left at the sides of
 * the polygons.
 */
void marsRocks(inout Plain plain, vec2 at, float size, float key, float span, float many, vec3 sun) {
  if (span > 0.16 * size) return;
  vec2 cell = floor(at / size);
  vec2 nearer = step(fract(at / size), vec2(0.5));
  float level = max(length(sun.xy), 1e-4);
  vec2 way = sun.xy / level;
  float low = max(sun.z / level, 0.24);
  for (int k = 0; k < 4; k++) {
    vec2 corner = cell + vec2(k & 1, k >> 1) - nearer;
    float chance = marsChance(corner, key);
    if (chance > many) continue;
    vec2 place = vec2(marsChance(corner, key + 1.0), marsChance(corner, key + 2.0));
    float own = fract(chance * 173.3);
    float radius = size * (0.028 + 0.095 * own * own);
    float seen = 1.0 - smoothstep(0.45, 1.3, span / radius);
    if (seen <= 0.0) continue;
    vec2 from = (at - (corner + 0.3 + 0.4 * place) * size) / radius;
    float r = length(from);
    if (r > 6.5) continue;
    vec2 away = from / max(r, 1e-4);
    float tall = 0.7 + 0.6 * place.x;
    // Broken stones with corners, not balls.
    float outline = 0.74 + 0.5 * valueNoise(vec3(away * 1.9, own * 61.0));
    float inside = (1.0 - smoothstep(0.86, 1.08, r / outline)) * seen;
    float along = -dot(from, way);
    float aside = dot(from, vec2(-way.y, way.x)) / outline;
    float over = tall * sqrt(max(1.0 - aside * aside, 0.0)) - along * low;
    float shadow = smoothstep(-0.06, 0.14, over) * smoothstep(0.0, 0.25, along) * (1.0 - inside);
    plain.shadow = max(plain.shadow * (1.0 - inside), shadow * seen);
    vec2 facet = vec2(valueNoise(vec3(from * 1.9, own * 31.0)), valueNoise(vec3(from * 1.9, own * 31.0 + 9.0))) - 0.5;
    plain.slope = mix(plain.slope, away * -tall * 0.9 * smoothstep(0.2, 0.95, r) + 1.3 * facet, inside);
    // Dust lies on top of them, and in a tail behind them.
    plain.rock = mix(plain.rock, 1.0 - 0.45 * smoothstep(0.55, 0.1, r) * place.y, inside);
    float tail = dot(from, WIND);
    plain.pale += 0.16 * seen * (1.0 - inside) * smoothstep(0.7, 1.4, tail) * (1.0 - smoothstep(2.0, 5.0, tail)) * marsBell(1.4 * dot(from, ASIDE));
  }
}

/** Dark lines that whirls of dust have drawn, by lifting the pale dust. They are 15 m wide, and wider only as far as a sample is. */
float marsTracks(vec2 at, float size, float key, float span) {
  vec2 p = vec2(dot(at, WIND) * 0.24, dot(at, ASIDE)) / size;
  vec3 bend = marsNoise(p * 2.1, key + 3.0);
  vec3 n = marsNoise(p + vec2(0.0, 0.3 * bend.x), key);
  // Where the noise crosses this level, which is not the one that it has at every corner of its cells.
  float across = abs(n.x - 0.57) / max(length(n.yz), 0.4) * size;
  float wide = max(15.0, 1.2 * span);
  return 15.0 / wide * marsBell(across / wide) * smoothstep(0.35, 0.65, bend.x);
}

/** How much a sheet of dust adds. Its edge is only as sharp as the smaller sizes that fray it can be seen. */
float marsSheet(float level, float share) {
  float soft = 0.17 + 0.25 * smoothstep(0.02, 0.13, share);
  return (smoothstep(-soft, soft, level) - 0.5) * (1.0 - smoothstep(0.015, 0.14, share));
}

/**
 * Dust and low swells of all sizes between that of a sample and that of the view. Returns two of the sizes, about 0.5 on
 * average: the places with more stones, and the places with small polygons and ripples.
 */
vec2 marsSwells(inout Plain plain, vec2 at, float span, float near) {
  float size = 26000.0;
  float patches = 0.5;
  float fine = 0.5;
  float wide = 0.0;
  float small = 0.0;
  for (int i = 0; i < 13; i++) {
    float share = span / size;
    float clear = 1.0 - smoothstep(0.03, 0.3, share);
    float seen = near * clear * smoothstep(0.0007, 0.0026, share);
    // Two of them say what lies where, and that must not change with the height of the camera.
    bool kind = i == 4 || i == 6;
    if (seen > 0.0 || (kind && clear > 0.0)) {
      // Drawn out along the wind where they are large, and turned a little more at each other size.
      bool blown = i > 0 && i < 5;
      float turn = float(i) * 0.97;
      vec2 x = blown ? 0.55 * WIND : vec2(cos(turn), sin(turn));
      vec2 y = blown ? ASIDE : vec2(-sin(turn), cos(turn));
      vec3 n = marsNoise(vec2(dot(at, x), dot(at, y)) / size, 20.0 + float(i));
      plain.pale += 0.26 * seen * (n.x - 0.5);
      // What the sheets of dust are made of: a large size, and smaller ones that fray its edges.
      if (i > 1) wide += seen * (n.x - 0.5) * pow(0.56, float(i - 2));
      if (i > 5) small += seen * (n.x - 0.5) * pow(0.56, float(i - 6));
      plain.slope += (0.024 + 0.011 * max(float(i) - 6.0, 0.0)) * seen * (n.y * x + n.z * y);
      if (i == 4) patches = mix(0.5, n.x, clear);
      if (i == 6) fine = mix(0.5, n.x, clear);
    }
    size *= 0.36;
  }
  plain.pale += near * (0.17 * marsSheet(wide, span / 3400.0) + 0.12 * marsSheet(small, span / 57.0));
  return vec2(patches, fine);
}

/** What only shows from less than some 5 km: polygons, ripples and stones. */
void marsDetails(inout Plain plain, vec2 at, mat2 foot, float span, vec3 sun, float patches, float fine) {
  // No side of a polygon is a straight line.
  vec3 warp = marsNoise(at / 7.0, 90.0);
  vec2 bent = at + 1.5 * (1.0 - smoothstep(0.8, 3.0, span)) * (warp.yz - 0.2);
  float trough = marsPolygons(plain, bent, 23.0, 1.25, 0.3, 92.0, foot, span, 0.55 + 0.45 * smoothstep(0.25, 0.6, patches));
  marsPolygons(plain, bent + 40.0, 5.6, 0.42, 0.08, 95.0, foot, span, 0.8 * smoothstep(0.35, 0.7, fine) * (1.0 - trough));
  // Small ripples of sand in some places.
  float ripples = smoothstep(0.52, 0.75, fine) * (1.0 - smoothstep(0.1, 0.3, span / 0.9));
  if (ripples > 0.0) plain.slope += WIND * 0.09 * ripples * cos(6.2832 * (dot(at, WIND) / 0.9 + 1.4 * warp.x));
  float stony = 0.45 + 0.75 * smoothstep(0.35, 0.75, patches);
  marsRocks(plain, at, 0.37, 112.0, span, 0.5 * stony, sun);
  marsRocks(plain, at, 1.15, 100.0, span, 0.62 * stony, sun);
  marsRocks(plain, at, 3.9, 104.0, span, 0.85 * stony, sun);
  marsRocks(plain, at, 14.0, 108.0, span, 0.6 * stony, sun);
}

/** The whole plain at a place east and north of the site, m. */
Plain marsPlain(vec2 at, mat2 foot, float span, vec3 sun, float near) {
  Plain plain = Plain(vec2(0.0), 0.0, 0.0, 0.0);
  vec2 kinds = marsSwells(plain, at, span, near);
  if (span < 260.0) plain.pale -= 0.22 * near * (marsTracks(at, 1500.0, 50.0, span) + marsTracks(at + 0.3 * at.yx, 900.0, 60.0, span)) * (1.0 - smoothstep(80.0, 260.0, span));
  marsCraters(plain, at, 21000.0, 70.0, span, 0.22);
  marsCraters(plain, at, 5200.0, 74.0, span, 0.17);
  marsCraters(plain, at, 1500.0, 78.0, span, 0.24);
  marsCraters(plain, at, 420.0, 82.0, span, 0.24);
  if (span < 9.6) marsDetails(plain, at, foot, span, sun, kinds.x, kinds.y);
  return plain;
}

/** Slope of the hills far away, by km to the east and north of the site. span is the width of a sample, m. */
vec2 marsHills(vec2 at, float span) {
  vec2 slope = vec2(0.0);
  float away = length(at);
  if (away < 8.0 || away > 60.0) return slope;
  vec3 gully = marsNoise(at / 1.9, 120.0) - vec3(0.5, 0.0, 0.0);
  gully *= 1.0 - smoothstep(60.0, 300.0, span);
  for (int i = 0; i < HILLS.length(); i++) {
    vec2 from = (at - HILLS[i].xy) / HILLS[i].z;
    float r = dot(from, from);
    if (r > 6.0) continue;
    float high = HILLS[i].w * exp(-r);
    slope += high * (-2.0 * from / HILLS[i].z * (1.0 + 0.6 * gully.x) + 0.35 / 1.9 * gully.yz);
  }
  return slope;
}

/**
 * Changes the colour of the map to that of the ground close up. Returns the slope towards the Sun, and how dark a shadow
 * is. sun is east, north and up.
 */
vec2 marsCloseUp(inout vec3 surface, vec3 p, vec3 sun) {
  vec2 km = uClose > 0.5 ? vSite.xy : MARS_SITE * p;
  vec2 at = km * 1000.0;
  // The longer side of a sample on the ground, m.
  mat2 foot = mat2(dFdx(at), dFdy(at));
  float span = max(length(foot[0]), length(foot[1]));
  float near = uMars.x * (1.0 - smoothstep(150.0, 420.0, uMars.y)) * (1.0 - smoothstep(1500.0, 2200.0, length(km)));
  if (near <= 0.0) return vec2(0.0);
  Plain plain = marsPlain(at, foot, span, sun, near);
  plain.slope += marsHills(km, span);
  surface *= 1.0 + near * clamp(plain.pale, -0.6, 0.8);
  // The less haze there is in front of it, the more of its own ochre the ground shows. The eye gets used to that.
  float low = 1.0 - smoothstep(0.4, 1.9, log(max(uMars.y, 0.5)) / 2.3);
  surface *= mix(vec3(1.0), vec3(1.32, 1.54, 1.6), near * low);
  // It also gets used to a low Sun.
  surface *= 1.0 + 0.5 * near * low * (1.0 - smoothstep(0.15, 0.65, sun.z));
  // Paler dust is yellower, and stones are dark and grey.
  surface *= mix(vec3(1.0), vec3(1.0, 1.05, 1.06), near * clamp(plain.pale * 2.0, -1.0, 1.0));
  surface = mix(surface, vec3(dot(surface, vec3(0.3333))) * vec3(1.05, 0.76, 0.58), near * plain.rock);
  // A high Sun hides most of the relief, and the eye would still make it out.
  float facing = -dot(plain.slope, sun.xy) * (1.0 + 1.3 * max(sun.z, 0.0));
  return near * vec2(facing, plain.shadow);
}

/** The colour of the ground through the dust in front of it. way goes from the camera to the ground, on the axes of the scene. */
vec3 throughDust(vec3 color, vec3 way, vec3 up, vec3 toSun) {
  float far = length(way);
  way /= far;
  far *= marsShare;
  float rise = dot(way, up);
  float around = MARS_BALL + uMars.y;
  float half_ = around * rise;
  float under = (DUST_TOP - uMars.y) * (2.0 * MARS_BALL + DUST_TOP + uMars.y);
  float from = under > 0.0 ? 0.0 : max(-half_ - sqrt(max(half_ * half_ + under, 0.0)), 0.0);
  float sunHeight = dot(up, toSun);
  vec4 dust = dustAlong(uMars.y, rise, sunHeight, dot(way, toSun), from, max(far, from));
  // The map was taken through all of the dust, so what is straight below the camera already has the colour of that.
  float map = exp(-DUST_THICK * DUST_FALL * (1.0 - exp(-uMars.y / DUST_FALL)));
  float left = min(dust.w / map, 1.0);
  vec3 seen = dustSeen(dust.rgb, sunHeight, uMars.y) * (1.0 - left) / max(1.0 - dust.w, 1e-5);
  return mix(color, color * left + seen, uMars.x);
}
`;
