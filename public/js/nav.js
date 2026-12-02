// Tiny path finder: walk straight if nothing is in the way, otherwise go
// around obstacle corners (visibility graph + Dijkstra). Obstacles are
// axis-aligned rectangles on the ground plane.

export class Nav {
  constructor(rects, margin = 0.45) {
    this.rects = rects.map((r) => ({ minX: r.minX - margin, maxX: r.maxX + margin, minZ: r.minZ - margin, maxZ: r.maxZ + margin }));
    const e = 0.1;
    this.nodes = [];
    for (const r of this.rects) {
      for (const [x, z] of [[r.minX - e, r.minZ - e], [r.maxX + e, r.minZ - e], [r.minX - e, r.maxZ + e], [r.maxX + e, r.maxZ + e]]) {
        if (!this.rects.some((o) => inside(o, x, z))) this.nodes.push({ x, z });
      }
    }
  }

  clear(a, b, skip) {
    for (const r of this.rects) if (!skip.has(r) && hits(a, b, r)) return false;
    return true;
  }

  // Returns waypoints (excluding the start) as {x, z}.
  path(from, to) {
    const skip = new Set(this.rects.filter((r) => inside(r, from.x, from.z) || inside(r, to.x, to.z)));
    if (this.clear(from, to, skip)) return [{ x: to.x, z: to.z }];
    const pts = [from, ...this.nodes, to];
    const n = pts.length;
    const dist = new Array(n).fill(Infinity);
    const prev = new Array(n).fill(-1);
    const done = new Array(n).fill(false);
    dist[0] = 0;
    for (let iter = 0; iter < n; iter++) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || dist[u] === Infinity) break;
      if (u === n - 1) break;
      done[u] = true;
      for (let v = 0; v < n; v++) {
        if (done[v] || v === u) continue;
        if (!this.clear(pts[u], pts[v], skip)) continue;
        const d = dist[u] + Math.hypot(pts[u].x - pts[v].x, pts[u].z - pts[v].z);
        if (d < dist[v]) { dist[v] = d; prev[v] = u; }
      }
    }
    if (prev[n - 1] < 0) return [{ x: to.x, z: to.z }];
    const out = [];
    for (let i = n - 1; i > 0; i = prev[i]) out.unshift({ x: pts[i].x, z: pts[i].z });
    return out;
  }
}

function inside(r, x, z) {
  return x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
}

// Liang–Barsky: does segment a→b pass through the rectangle's interior?
function hits(a, b, r) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const p = [-dx, dx, -dz, dz];
  const q = [a.x - r.minX, r.maxX - a.x, a.z - r.minZ, r.maxZ - a.z];
  let u0 = 0, u1 = 1;
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) {
      if (q[i] <= 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) u0 = Math.max(u0, t);
      else u1 = Math.min(u1, t);
      if (u0 >= u1) return false;
    }
  }
  return u1 - u0 > 1e-4;
}
