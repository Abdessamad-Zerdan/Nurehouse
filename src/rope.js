// Nurehouse — rope physics: a chain of points integrated with Verlet steps.
// The rope only resists stretching, so it can go slack and bend like real yarn.
// Pure functions (no DOM), shared by the overlay and the unit tests.
(function (global) {
  'use strict';
  const N = 12;                     // segments
  const G_ROPE = 1500, G_END = 2000; // gravity on rope points and on the heavy end (the cat), px/s²
  const ITER = 14;                  // constraint passes per step

  const finite = (v) => Number.isFinite(v);

  /** A new rope from anchor a to end point e (straight line), target length L. */
  function make(a, L, e, n) {
    n = n || N;
    e = e || { x: a.x, y: a.y + L };
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const x = a.x + (e.x - a.x) * f, y = a.y + (e.y - a.y) * f;
      pts.push({ x, y, px: x, py: y });
    }
    return { L, Lt: L, speed: 120, endW: 0.22, pts };
  }

  /**
   * Advance the rope by dt seconds.
   * a: anchor point {x,y}. opts: { force: {x,y} on the end (px/s²), sleepy, brush: {x,y,vx,vy} }
   * Returns false if the rope had to be reset because the numbers went bad.
   */
  function step(r, a, dt, opts) {
    opts = opts || {};
    dt = Math.min(Math.max(dt, 0), 0.05);
    r.L += Math.max(-r.speed * dt, Math.min(r.speed * dt, r.Lt - r.L));
    r.L = Math.max(0, r.L);
    const rest = Math.max(0.5, r.L / (r.pts.length - 1));
    const p0 = r.pts[0]; p0.x = p0.px = a.x; p0.y = p0.py = a.y;
    const n = r.pts.length - 1;
    const f = opts.force;
    for (let i = 1; i <= n; i++) {
      const p = r.pts[i];
      const end = i === n;
      const damp = end ? (opts.sleepy ? 0.97 : 0.994) : 0.985;
      const vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
      p.px = p.x; p.py = p.y;
      p.x += vx + (end && f ? f.x * dt * dt : 0);
      p.y += vy + (end ? G_END : G_ROPE) * dt * dt + (end && f ? f.y * dt * dt : 0);
    }
    const b = opts.brush;
    if (b) for (let i = 1; i < n; i++) {
      const p = r.pts[i];
      if (Math.abs(b.x - p.x) < 14 && Math.abs(b.y - p.y) < 14) {
        p.x += Math.max(-1500, Math.min(1500, b.vx)) * dt * 0.5;
        p.y += Math.max(-1500, Math.min(1500, b.vy)) * dt * 0.3;
      }
    }
    for (let it = 0; it < ITER; it++) {
      for (let i = 0; i < n; i++) {
        const A = r.pts[i], B = r.pts[i + 1];
        const dx = B.x - A.x, dy = B.y - A.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        if (d <= rest) continue;
        const wa = i === 0 ? 0 : 1, wb = i + 1 === n ? r.endW : 1;
        const k = (d - rest) / d / (wa + wb);
        A.x += dx * k * wa; A.y += dy * k * wa;
        B.x -= dx * k * wb; B.y -= dy * k * wb;
      }
    }
    // final pass from the anchor outward: no segment may end up longer than its rest length,
    // so the rope can never stretch however hard it is pulled (velocity is kept, not added)
    const maxLen = rest * 1.01;
    for (let i = 0; i < n; i++) {
      const A = r.pts[i], B = r.pts[i + 1];
      const dx = B.x - A.x, dy = B.y - A.y;
      const d = Math.hypot(dx, dy);
      if (d > maxLen && d > 0) {
        const nx = A.x + dx / d * maxLen, ny = A.y + dy / d * maxLen;
        B.px += nx - B.x; B.py += ny - B.y;
        B.x = nx; B.y = ny;
      }
    }
    // safety net: if anything went non-finite (e.g. a huge dt after the PC woke up), straighten the rope
    for (const p of r.pts) {
      if (!finite(p.x) || !finite(p.y) || !finite(p.px) || !finite(p.py)) {
        const fresh = make(a, r.L, null, n);
        r.pts = fresh.pts;
        return false;
      }
    }
    return true;
  }

  const end = (r) => r.pts[r.pts.length - 1];
  /** Give the end a sudden velocity (px/s). */
  function impulse(r, vx, vy) { const e = end(r); e.px -= vx / 60; e.py -= vy / 60; }
  /** Angle of the last segment: 0 = hanging straight down. */
  function endAngle(r) {
    const e = end(r), p = r.pts[r.pts.length - 2];
    return Math.atan2(-(e.x - p.x), (e.y - p.y) || 0.001);
  }
  /** Current length along the points. */
  function length(r) {
    let s = 0;
    for (let i = 1; i < r.pts.length; i++) s += Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y);
    return s;
  }
  /** SVG path through the points (smooth quadratic curve). */
  function path(r) {
    const p = r.pts;
    let d = `M${p[0].x.toFixed(1)},${p[0].y.toFixed(1)}`;
    for (let i = 1; i < p.length - 1; i++) {
      const mx = (p[i].x + p[i + 1].x) / 2, my = (p[i].y + p[i + 1].y) / 2;
      d += ` Q${p[i].x.toFixed(1)},${p[i].y.toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`;
    }
    return d + ` L${p[p.length - 1].x.toFixed(1)},${p[p.length - 1].y.toFixed(1)}`;
  }

  global.Rope = { N, make, step, impulse, end, endAngle, length, path };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.Rope;
})(typeof window !== 'undefined' ? window : globalThis);
