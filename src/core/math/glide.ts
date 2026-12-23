/**
 * A smooth course through points, for things that should not stop at each of them. It never goes past a point, and
 * stands still between two equal ones: the monotone cubic of Fritsch & Butland 1984, SIAM J. Sci. Stat. Comput. 5, 300.
 * @param points places and their values, places going up
 */
export function glide(
  points: readonly (readonly [at: number, value: number])[],
): (at: number) => number {
  const rise = points
    .slice(1)
    .map(([at, value], i) => (value - points[i][1]) / (at - points[i][0]));
  const slopes = points.map(([at], i) => {
    if (i === 0 || i === points.length - 1) return 0;
    const [before, after] = [rise[i - 1], rise[i]];
    if (before * after <= 0) return 0;
    const [near, far] = [at - points[i - 1][0], points[i + 1][0] - at];
    const share = (near + 2 * far) / (3 * (near + far));
    return (before * after) / (share * after + (1 - share) * before);
  });
  return (at) => {
    const next = points.findIndex(([place]) => place > at);
    if (next === -1) return points[points.length - 1][1];
    if (next === 0) return points[0][1];
    const [[from, start], [to, end]] = [points[next - 1], points[next]];
    const width = to - from;
    const t = (at - from) / width;
    const [t2, t3] = [t * t, t * t * t];
    return (
      start * (2 * t3 - 3 * t2 + 1) +
      end * (3 * t2 - 2 * t3) +
      width * (slopes[next - 1] * (t3 - 2 * t2 + t) + slopes[next] * (t3 - t2))
    );
  };
}
