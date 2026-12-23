/** A list of [second, value], which stays at each value until the next change begins. */
export type Course = readonly (readonly [second: number, value: number])[];

export const course = (...steps: readonly (readonly [number, number])[]): Course => steps;

/** The value of a course at a time, with a soft start and end of every change. */
export function follow(course: Course, seconds: number): number {
  const next = course.findIndex(([at]) => at > seconds);
  if (next === -1) return course[course.length - 1][1];
  if (next === 0) return course[0][1];
  const [[t0, a], [t1, b]] = [course[next - 1], course[next]];
  const s = (seconds - t0) / (t1 - t0);
  // It speeds up and slows down in a fifth of the time each.
  const soft = 0.2;
  const way =
    s < soft ? s ** 2 / 2 / soft : s > 1 - soft ? 1 - soft - (1 - s) ** 2 / 2 / soft : s - soft / 2;
  return a + ((b - a) * way) / (1 - soft);
}
