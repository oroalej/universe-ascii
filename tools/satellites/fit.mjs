/** Small Levenberg-Marquardt least-squares solver with a numerical Jacobian. */
export function solve(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** Minimises |residuals(x)|^2. `steps` sets the finite-difference step of each parameter. */
export function leastSquares(residuals, start, steps, iterations = 200) {
  let x = [...start];
  let r = residuals(x);
  const cost = (v) => v.reduce((s, q) => s + q * q, 0);
  let c = cost(r);
  let mu = 1e-3;
  for (let it = 0; it < iterations; it++) {
    const J = x.map((_, j) => {
      const up = [...x];
      const down = [...x];
      up[j] += steps[j];
      down[j] -= steps[j];
      const a = residuals(up);
      const b = residuals(down);
      return a.map((q, i) => (q - b[i]) / 2); // derivative per step, so columns are scaled
    });
    const g = J.map((col) => col.reduce((s, q, i) => s + q * r[i], 0));
    const H = J.map((a) => J.map((b) => a.reduce((s, q, i) => s + q * b[i], 0)));
    let improved = false;
    while (mu < 1e12) {
      const damped = H.map((row, i) => row.map((q, j) => (i === j ? q * (1 + mu) : q)));
      const dx = solve(damped, g);
      const trial = x.map((q, i) => q - dx[i] * steps[i]);
      const rt = residuals(trial);
      const ct = cost(rt);
      if (Number.isFinite(ct) && ct < c) {
        improved = c - ct > c * 1e-13;
        x = trial;
        r = rt;
        c = ct;
        mu = Math.max(mu / 5, 1e-12);
        break;
      }
      mu *= 4;
    }
    if (!improved) break;
  }
  return { x, cost: c };
}
