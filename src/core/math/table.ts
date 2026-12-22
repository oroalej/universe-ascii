/**
 * Reads a table at a point between its rows, which start with that value and go up. All else in a row
 * has to be above zero, and changes by an even factor from row to row. Ends hold beyond the table.
 */
export function readTable(rows: readonly (readonly number[])[], at: number): number[] {
  const later = rows.findIndex(([start]) => start > at);
  if (later === 0) return rows[0].slice(1);
  if (later < 0) return rows[rows.length - 1].slice(1);
  const [from, to] = [rows[later - 1], rows[later]];
  const share = (at - from[0]) / (to[0] - from[0]);
  return from.slice(1).map((value, i) => value * (to[i + 1] / value) ** share);
}
