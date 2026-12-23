import { apply, cross, norm, sub, type M4, type V3 } from './math';

/** 점 하나에 숫자 11개: 위치 3, 법선 3, 그림 좌표 2, 색 3 */
export interface Shape {
  v: number[];
  i: number[];
}
export const STRIDE = 11;

const WHITE: V3 = [1, 1, 1];

export function join(...parts: (Shape | [Shape, M4 | null, V3?])[]): Shape {
  const out: Shape = { v: [], i: [] };
  for (const part of parts) {
    const [s, m, c] = Array.isArray(part) ? part : [part, null];
    const base = out.v.length / STRIDE;
    for (let k = 0; k < s.v.length; k += STRIDE) {
      let p: V3 = [s.v[k], s.v[k + 1], s.v[k + 2]];
      let n: V3 = [s.v[k + 3], s.v[k + 4], s.v[k + 5]];
      if (m) {
        p = apply(m, p);
        // 늘이고 줄여도 법선이 맞도록 여인수로 옮긴다
        const a: V3 = [m[0], m[1], m[2]], b: V3 = [m[4], m[5], m[6]], d: V3 = [m[8], m[9], m[10]];
        const bc = cross(b, d), ca = cross(d, a), ab = cross(a, b);
        n = norm([bc[0] * n[0] + ca[0] * n[1] + ab[0] * n[2], bc[1] * n[0] + ca[1] * n[1] + ab[1] * n[2], bc[2] * n[0] + ca[2] * n[1] + ab[2] * n[2]]);
      }
      out.v.push(...p, ...n, s.v[k + 6], s.v[k + 7], ...(c ?? [s.v[k + 8], s.v[k + 9], s.v[k + 10]]));
    }
    for (const j of s.i) out.i.push(base + j);
  }
  return out;
}

/** 모서리를 둥글린 상자. 그림 좌표는 면마다 0~1 */
export function box(w: number, h: number, d: number, r = 0): Shape {
  const out: Shape = { v: [], i: [] };
  const half = [w / 2, h / 2, d / 2];
  const arc = r > 0 ? [0, 0.35, 0.7, 1] : [0];
  for (let ax = 0; ax < 3; ax++) {
    for (const sign of [-1, 1]) {
      const u = (ax + 1) % 3;
      const v = (ax + 2) % 3;
      const steps = (k: number) => (r > 0 ? [...arc.map((t) => -half[k] + r * t), ...[...arc].reverse().map((t) => half[k] - r * t)] : [-half[k], half[k]]);
      const us = steps(u);
      const vs = steps(v);
      const base = out.v.length / STRIDE;
      for (const b of vs) {
        for (const a of us) {
          const p = [0, 0, 0];
          p[ax] = half[ax] * sign;
          p[u] = a;
          p[v] = b;
          const q = p.map((x, k) => Math.min(half[k] - r, Math.max(r - half[k], x)));
          const n = r > 0 ? norm([p[0] - q[0], p[1] - q[1], p[2] - q[2]]) : ([0, 1, 2].map((k) => (k === ax ? sign : 0)) as V3);
          const at = r > 0 ? q.map((x, k) => x + n[k] * r) : p;
          out.v.push(...at, ...n, a / (half[u] * 2) + 0.5, b / (half[v] * 2) + 0.5, ...WHITE);
        }
      }
      for (let y = 0; y < vs.length - 1; y++) {
        for (let x = 0; x < us.length - 1; x++) {
          const k = base + y * us.length + x;
          const f = k + us.length;
          if (sign > 0) out.i.push(k, k + 1, f + 1, k, f + 1, f);
          else out.i.push(k, f + 1, k + 1, k, f, f + 1);
        }
      }
    }
  }
  return out;
}

/** 옆모습 [반지름, 높이] 를 돌려서 만든다. 꺾인 곳은 날카롭게 남긴다 */
export function lathe(profile: [number, number][], seg = 48): Shape {
  const out: Shape = { v: [], i: [] };
  const N = profile.length;
  const slope = (k: number): [number, number] => {
    const [a, b] = [profile[k], profile[k + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  };
  const rows: { r: number; y: number; n: [number, number] }[] = [];
  const links: [number, number][] = [];
  for (let k = 0; k < N - 1; k++) {
    const n = slope(k);
    const soft = (o: number): [number, number] => {
      if (o < 0 || o > N - 2) return n;
      const m = slope(o);
      if (n[0] * m[0] + n[1] * m[1] < 0.72) return n;
      const l = Math.hypot(n[0] + m[0], n[1] + m[1]);
      return [(n[0] + m[0]) / l, (n[1] + m[1]) / l];
    };
    links.push([rows.length, rows.length + 1]);
    rows.push({ r: profile[k][0], y: profile[k][1], n: soft(k - 1) }, { r: profile[k + 1][0], y: profile[k + 1][1], n: soft(k + 1) });
  }
  for (const { r, y, n } of rows) {
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const d = Math.sin(a);
      out.v.push(c * r, y, d * r, c * n[0], n[1], d * n[0], s / seg, y, ...WHITE);
    }
  }
  for (const [a, b] of links) {
    for (let s = 0; s < seg; s++) {
      const p = a * (seg + 1) + s;
      const q = b * (seg + 1) + s;
      out.i.push(p, q, q + 1, p, q + 1, p + 1);
    }
  }
  return out;
}

export function sphere(r: number, seg = 28): Shape {
  const rows = Math.round(seg * 0.6);
  return lathe(Array.from({ length: rows + 1 }, (_, k) => {
    const a = (k / rows - 0.5) * Math.PI;
    return [Math.cos(a) * r, Math.sin(a) * r] as [number, number];
  }), seg);
}
export function torus(R: number, r: number, seg = 64, ring = 12): Shape {
  return lathe(Array.from({ length: ring + 1 }, (_, k) => {
    const a = (k / ring) * Math.PI * 2;
    return [R + Math.cos(a) * r, Math.sin(a) * r] as [number, number];
  }), seg);
}
export const rod = (r: number, h: number, seg = 20, bevel = 0): Shape =>
  lathe(bevel ? [[0, 0], [r - bevel, 0], [r, bevel], [r, h - bevel], [r - bevel, h], [0, h]] : [[0, 0], [r, 0], [r, h], [0, h]], seg);

/** 바닥에 누운 네모. 위를 본다. 그림 위쪽이 -z */
export function plate(w: number, d: number): Shape {
  const v: number[] = [];
  for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) v.push((x * w) / 2, 0, (z * d) / 2, 0, 1, 0, x * 0.5 + 0.5, z * 0.5 + 0.5, ...WHITE);
  return { v, i: [0, 1, 2, 0, 2, 3] };
}
/** 점들을 잇는 관 */
export function tube(path: V3[], r: number, seg = 10): Shape {
  const out: Shape = { v: [], i: [] };
  let side: V3 = [0, 0, 1];
  path.forEach((p, k) => {
    const t = norm(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    if (Math.abs(t[0] * side[0] + t[1] * side[1] + t[2] * side[2]) > 0.95) side = [1, 0, 0];
    const u = norm(cross(t, side));
    const w = cross(u, t);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const n: V3 = [0, 1, 2].map((q) => u[q] * Math.cos(a) + w[q] * Math.sin(a)) as V3;
      out.v.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, ...n, s / seg, k / (path.length - 1), ...WHITE);
    }
    if (k === path.length - 1) return;
    for (let s = 0; s < seg; s++) {
      const a = k * (seg + 1) + s;
      const b = a + seg + 1;
      out.i.push(a, a + 1, b + 1, a, b + 1, b);
    }
  });
  return out;
}
