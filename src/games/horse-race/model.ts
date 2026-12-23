import { B, J } from './gait';

/**
 * 말과 기수를 빚는다. 모델 파일은 없다.
 *
 * 굵기가 변하는 캡슐을 부드럽게 이어 붙여 거리장을 만들고, 그 표면을 삼각형으로
 * 떠낸다(surface nets). 뼈에 붙는 정도도 어느 캡슐에 가까운지로 정한다.
 * 한 번 만들면 앱을 끌 때까지 다시 쓴다.
 */

type V3 = [number, number, number];

interface Blob {
  a: V3;
  b: V3;
  ra: number;
  rb: number;
  bone: number;
  /** 좌우 두께 배율 */
  sz: number;
  /** 이웃과 섞이는 폭 */
  k: number;
}

export const MAT = { COAT: 0, HAIR: 1, SILK: 2, BREECHES: 3, BOOT: 4, CAP: 5, SKIN: 6, LEATHER: 7, GOGGLE: 8 } as const;

export interface Mesh {
  /** 위치 3, 법선 3, 가려짐 1, 재질 1 */
  vertex: Float32Array;
  bones: Uint8Array;
  weights: Uint8Array;
  index: Uint32Array;
}

const blob = (bone: number, a: V3, b: V3, ra: number, rb: number, sz = 1, k = 0.05): Blob => ({ a, b, ra, rb, bone, sz, k });
/** 양쪽 다리와 팔. side 는 왼쪽이 -1 */
const pair = (f: (side: number, right: number) => Blob[]) => [...f(-1, 0), ...f(1, 1)];

function distTo(p: Blob, x: number, y: number, z: number): number {
  const [ax, ay, az] = p.a;
  const bx = p.b[0] - ax;
  const by = p.b[1] - ay;
  const bz = (p.b[2] - az) / p.sz;
  const px = x - ax;
  const py = y - ay;
  const pz = (z - az) / p.sz;
  const len = bx * bx + by * by + bz * bz;
  const t = len > 0 ? Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / len)) : 0;
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (p.ra + (p.rb - p.ra) * t);
}

function field(blobs: Blob[], x: number, y: number, z: number): number {
  let d = 9;
  for (const p of blobs) {
    const e = distTo(p, x, y, z);
    const h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
    d = Math.min(d, e) - h * h * p.k * 0.25;
  }
  return d;
}

const coat: Blob[] = [
  // 몸통
  blob(B.BODY, [0.36, 1.2, 0], [-0.04, 1.215, 0], 0.325, 0.315, 0.8, 0.1),
  blob(B.BODY, [-0.04, 1.225, 0], [-0.36, 1.3, 0], 0.305, 0.25, 0.86, 0.1),
  blob(B.BODY, [0.46, 1.48, 0], [0.08, 1.46, 0], 0.085, 0.07, 0.8, 0.12),
  blob(B.BODY, [0.58, 1.16, 0], [0.52, 1.28, 0], 0.22, 0.24, 0.86, 0.1),
  // 엉덩이
  blob(B.PELVIS, [-0.36, 1.35, 0], [-0.6, 1.33, 0], 0.235, 0.215, 0.98, 0.1),
  blob(B.PELVIS, [-0.4, 1.5, 0], [-0.7, 1.43, 0], 0.09, 0.075, 1.2, 0.12),
  // 목. 옆은 얇고 위아래로 깊다
  blob(B.NECK, [0.5, 1.33, 0], [0.82, 1.62, 0], 0.235, 0.158, 0.56, 0.12),
  blob(B.NECK2, [0.82, 1.62, 0], [1.08, 1.86, 0], 0.158, 0.105, 0.62, 0.08),
  blob(B.NECK, [0.72, 1.32, 0], [0.96, 1.6, 0], 0.11, 0.085, 0.6, 0.08),
  // 머리
  blob(B.HEAD, [1.11, 1.87, 0], [1.25, 1.77, 0], 0.098, 0.096, 0.8, 0.06),
  blob(B.HEAD, [1.18, 1.755, 0], [1.24, 1.7, 0], 0.115, 0.085, 0.62, 0.05),
  blob(B.HEAD, [1.25, 1.77, 0], [1.46, 1.54, 0], 0.086, 0.058, 0.76, 0.05),
  blob(B.HEAD, [1.46, 1.53, 0], [1.5, 1.475, 0], 0.062, 0.056, 0.86, 0.04),
  blob(B.HEAD, [1.22, 1.69, 0], [1.42, 1.5, 0], 0.055, 0.038, 0.7, 0.05),
  ...pair((s) => [
    blob(B.HEAD, [1.215, 1.845, s * 0.062], [1.26, 1.81, s * 0.062], 0.03, 0.026, 1, 0.04),
    blob(B.HEAD, [1.09, 1.955, s * 0.05], [1.115, 2.065, s * 0.062], 0.034, 0.01, 0.8, 0.025),
  ]),
  // 앞다리
  ...pair((s, r) => {
    const o = B.FORE_L + r * 4;
    return [
      blob(o, [0.53, 1.2, s * 0.13], [0.42, 0.99, s * 0.155], 0.135, 0.1, 0.9, 0.09),
      blob(o + 1, [0.425, 0.97, s * 0.155], [0.458, 0.58, s * 0.145], 0.088, 0.05, 0.9, 0.06),
      blob(o + 2, [0.463, 0.545, s * 0.145], [0.463, 0.525, s * 0.145], 0.052, 0.05, 0.95, 0.03),
      blob(o + 2, [0.458, 0.52, s * 0.145], [0.45, 0.23, s * 0.14], 0.037, 0.034, 0.9, 0.03),
      blob(o + 3, [0.448, 0.215, s * 0.14], [0.448, 0.205, s * 0.14], 0.045, 0.043, 0.95, 0.03),
      blob(o + 3, [0.456, 0.19, s * 0.14], [0.5, 0.1, s * 0.14], 0.035, 0.04, 1, 0.025),
      blob(o + 3, [0.507, 0.078, s * 0.14], [0.53, 0.036, s * 0.14], 0.048, 0.06, 0.95, 0.02),
    ];
  }),
  // 뒷다리
  ...pair((s, r) => {
    const o = B.HIND_L + r * 4;
    return [
      blob(B.PELVIS, [-0.62, 1.24, s * 0.11], [-0.58, 1.14, s * 0.13], 0.175, 0.14, 0.9, 0.08),
      blob(o, [-0.5, 1.24, s * 0.13], [-0.39, 1.0, s * 0.15], 0.2, 0.125, 0.8, 0.09),
      blob(o + 1, [-0.39, 0.98, s * 0.15], [-0.67, 0.61, s * 0.135], 0.115, 0.048, 0.8, 0.07),
      blob(o + 2, [-0.7, 0.565, s * 0.135], [-0.745, 0.61, s * 0.135], 0.05, 0.03, 0.9, 0.04),
      blob(o + 2, [-0.698, 0.55, s * 0.135], [-0.664, 0.24, s * 0.135], 0.043, 0.037, 0.9, 0.03),
      blob(o + 3, [-0.66, 0.222, s * 0.135], [-0.66, 0.212, s * 0.135], 0.047, 0.045, 0.95, 0.03),
      blob(o + 3, [-0.652, 0.198, s * 0.135], [-0.605, 0.1, s * 0.135], 0.036, 0.041, 1, 0.025),
      blob(o + 3, [-0.597, 0.078, s * 0.135], [-0.575, 0.036, s * 0.135], 0.048, 0.06, 0.95, 0.02),
    ];
  }),
];

const hair: Blob[] = [
  // 갈기는 목덜미를 따라 결을 나눠 심는다
  ...Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const x = 0.58 + t * 0.5;
    const y = 1.6 + t * 0.4 + Math.sin(t * Math.PI) * 0.015;
    return blob(t < 0.5 ? B.NECK : B.NECK2, [x, y, 0], [x - 0.1, y - 0.1 - (i % 3) * 0.015, 0.05], 0.045, 0.016, 0.8, 0.03);
  }),
  blob(B.HEAD, [1.12, 1.98, 0], [1.24, 1.875, 0.01], 0.032, 0.014, 1, 0.03),
  // 꼬리
  blob(B.TAIL1, [-0.79, 1.45, 0], [-0.95, 1.35, 0], 0.04, 0.055, 0.9, 0.05),
  blob(B.TAIL2, [-0.95, 1.35, 0], [-1.03, 1.06, 0], 0.06, 0.082, 0.7, 0.06),
  blob(B.TAIL3, [-1.03, 1.06, 0], [-1.06, 0.66, 0], 0.082, 0.014, 0.7, 0.06),
  blob(B.TAIL3, [-1.0, 1.02, 0.02], [-0.98, 0.76, 0.03], 0.055, 0.012, 0.8, 0.04),
];

const silk: Blob[] = [
  blob(B.JTORSO, [0, 1.87, 0], [0.4, 1.965, 0], 0.115, 0.125, 1.2, 0.06),
  ...pair((s, r) => [
    blob(B.JTORSO, [0.41, 1.965, s * 0.15], [0.4, 1.95, s * 0.17], 0.078, 0.075, 1, 0.05),
    blob(B.JARM_L + r, [0.42, 1.96, s * 0.18], [0.5, 1.73, s * 0.215], 0.066, 0.055, 1, 0.05),
    blob(B.JARM_L + r, [0.5, 1.73, s * 0.215], [0.71, 1.722, s * 0.11], 0.055, 0.04, 1, 0.03),
  ]),
];
const breeches: Blob[] = [
  ...pair((s) => [
    blob(B.JHIP, [-0.02, 1.82, s * 0.07], [0, 1.81, s * 0.09], 0.125, 0.115, 1, 0.06),
    blob(B.JHIP, [0.02, 1.79, s * 0.12], [0.34, 1.5, s * 0.27], 0.1, 0.066, 1, 0.06),
    blob(B.BODY, [0.36, 1.46, s * 0.28], [0.32, 1.38, s * 0.285], 0.066, 0.052, 1, 0.04),
  ]),
];
const boots: Blob[] = pair((s) => [
  blob(B.BODY, [0.33, 1.4, s * 0.287], [0.2, 1.17, s * 0.3], 0.058, 0.042, 1, 0.03),
  blob(B.BODY, [0.18, 1.135, s * 0.3], [0.32, 1.125, s * 0.31], 0.038, 0.032, 1, 0.03),
]);
const skin: Blob[] = [
  blob(B.JTORSO, [0.44, 2.0, 0], [0.55, 2.07, 0], 0.052, 0.05, 1, 0.03),
  blob(B.JHEAD, [0.6, 2.1, 0], [0.635, 2.075, 0], 0.094, 0.082, 0.92, 0.04),
  blob(B.JHEAD, [0.722, 2.085, 0], [0.73, 2.075, 0], 0.018, 0.018, 1, 0.03),
];
const cap: Blob[] = [
  blob(B.JHEAD, [0.578, 2.165, 0], [0.605, 2.17, 0], 0.118, 0.112, 0.96, 0.04),
  blob(B.JHEAD, [0.66, 2.158, 0], [0.76, 2.135, 0], 0.045, 0.018, 1.7, 0.03),
];
const gloves: Blob[] = pair((s, r) => [blob(B.JARM_L + r, [0.755, 1.722, s * 0.085], [0.785, 1.715, s * 0.07], 0.043, 0.036, 1, 0.03)]);
const saddle: Blob[] = [
  blob(B.BODY, [-0.16, 1.535, 0], [0.24, 1.55, 0], 0.05, 0.045, 2.6, 0.04),
  blob(B.BODY, [-0.18, 1.565, 0], [-0.12, 1.55, 0], 0.04, 0.03, 2, 0.04),
];
const goggles: Blob[] = [blob(B.JHEAD, [0.688, 2.108, -0.045], [0.688, 2.108, 0.045], 0.031, 0.031, 1, 0.03)];

interface Part {
  verts: number[];
  bones: number[];
  weights: number[];
  index: number[];
}

/** 거리장의 0 면을 삼각형으로 떠낸다 */
function* carve(out: Part, blobs: Blob[], cell: number, mat: number): Generator<void> {
  const lo: V3 = [9, 9, 9];
  const hi: V3 = [-9, -9, -9];
  for (const p of blobs) {
    for (const [end, r] of [[p.a, p.ra], [p.b, p.rb]] as const) {
      for (let i = 0; i < 3; i++) {
        const w = r * (i === 2 ? Math.max(1, p.sz) : 1) + cell * 2 + 0.02;
        lo[i] = Math.min(lo[i], end[i] - w);
        hi[i] = Math.max(hi[i], end[i] + w);
      }
    }
  }
  const STEP = 4;
  const size = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell / STEP) * STEP + 1);
  const [nx, ny, nz] = size;
  const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const grid = new Float32Array(nx * ny * nz).fill(1);

  // 표면에서 먼 덩어리는 통째로 건너뛴다
  const reach = cell * STEP * 0.87 * 1.5 + 0.03;
  for (let z = 0; z < nz - 1; z += STEP) {
    yield;
    for (let y = 0; y < ny - 1; y += STEP) {
      for (let x = 0; x < nx - 1; x += STEP) {
        const mid = STEP / 2;
        const d = field(blobs, lo[0] + (x + mid) * cell, lo[1] + (y + mid) * cell, lo[2] + (z + mid) * cell);
        const skip = Math.abs(d) > reach * 1.3;
        for (let k = z; k <= z + STEP; k++) {
          for (let j = y; j <= y + STEP; j++) {
            for (let i = x; i <= x + STEP; i++) {
              const o = at(i, j, k);
              if (grid[o] !== 1) continue;
              if (!skip) grid[o] = field(blobs, lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
              else if (d < 0) grid[o] = -1;
            }
          }
        }
      }
    }
  }

  const grad = (x: number, y: number, z: number): V3 => {
    const e = 0.006;
    const gx = field(blobs, x + e, y, z) - field(blobs, x - e, y, z);
    const gy = field(blobs, x, y + e, z) - field(blobs, x, y - e, z);
    const gz = field(blobs, x, y, z + e) - field(blobs, x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l];
  };

  const ids = new Int32Array(nx * ny * nz).fill(-1);
  const groups = [...new Set(blobs.map((p) => p.bone))].map((bone) => ({ bone, blobs: blobs.filter((p) => p.bone === bone), d: 0 }));
  for (let z = 0; z < nz - 1; z++) {
    yield;
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) if (grid[at(x + (c & 1), y + ((c >> 1) & 1), z + (c >> 2))] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let hits = 0;
        for (let c = 0; c < 8; c++) {
          for (const bit of [1, 2, 4]) {
            if (c & bit) continue;
            const e = c | bit;
            if (((mask >> c) & 1) === ((mask >> e) & 1)) continue;
            const va = grid[at(x + (c & 1), y + ((c >> 1) & 1), z + (c >> 2))];
            const vb = grid[at(x + (e & 1), y + ((e >> 1) & 1), z + (e >> 2))];
            const t = va / (va - vb);
            sx += (c & 1) + (bit === 1 ? t : 0);
            sy += ((c >> 1) & 1) + (bit === 2 ? t : 0);
            sz += (c >> 2) + (bit === 4 ? t : 0);
            hits++;
          }
        }
        let px = lo[0] + (x + sx / hits) * cell;
        let py = lo[1] + (y + sy / hits) * cell;
        let pz = lo[2] + (z + sz / hits) * cell;
        // 칸보다 가는 다리도 둥글게 나오도록 표면 위로 끌어다 붙인다
        for (let r = 0; r < 2; r++) {
          const g = grad(px, py, pz);
          const d = field(blobs, px, py, pz);
          px -= g[0] * d;
          py -= g[1] * d;
          pz -= g[2] * d;
        }
        const n = grad(px, py, pz);
        ids[at(x, y, z)] = out.verts.length / 8;

        let ao = 1;
        if (mat !== MAT.HAIR) {
          for (const h of [0.06, 0.16]) ao *= 0.45 + 0.55 * Math.min(1, Math.max(0, field(coat, px + n[0] * h, py + n[1] * h, pz + n[2] * h) / h));
        }
        out.verts.push(px, py, pz, n[0], n[1], n[2], ao, mat);

        for (const g of groups) {
          g.d = 9;
          for (const p of g.blobs) g.d = Math.min(g.d, distTo(p, px, py, pz));
        }
        const near = groups.map(({ bone, d }) => ({ bone, d })).sort((p, q) => p.d - q.d).slice(0, 4);
        const w = near.map((q) => Math.exp((near[0].d - q.d) / 0.028));
        const sum = w.reduce((p, q) => p + q, 0);
        const bytes = w.map((q) => Math.round((q / sum) * 255));
        while (bytes.length < 4) bytes.push(0);
        bytes[0] += 255 - bytes.reduce((p, q) => p + q, 0);
        out.weights.push(...bytes);
        for (let i = 0; i < 4; i++) out.bones.push(near[i]?.bone ?? 0);
      }
    }
  }

  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const inside = grid[at(x, y, z)] < 0;
        const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
          if (a < 0 || b < 0 || c < 0 || d < 0) return;
          if (flip) out.index.push(a, c, b, a, d, c);
          else out.index.push(a, b, c, a, c, d);
        };
        if (inside !== grid[at(x + 1, y, z)] < 0) quad(ids[at(x, y - 1, z - 1)], ids[at(x, y, z - 1)], ids[at(x, y, z)], ids[at(x, y - 1, z)], !inside);
        if (inside !== grid[at(x, y + 1, z)] < 0) quad(ids[at(x - 1, y, z - 1)], ids[at(x - 1, y, z)], ids[at(x, y, z)], ids[at(x, y, z - 1)], !inside);
        if (inside !== grid[at(x, y, z + 1)] < 0) quad(ids[at(x - 1, y - 1, z)], ids[at(x, y - 1, z)], ids[at(x, y, z)], ids[at(x - 1, y, z)], !inside);
      }
    }
  }
}

/** 고삐. 손에서 재갈까지 양 끝이 다른 뼈를 따라간다 */
function rein(out: Part, side: number) {
  const from: V3 = [J.hand[0], J.hand[1], side * 0.07];
  const to: V3 = [1.42, 1.52, side * 0.055];
  const first = out.verts.length / 8;
  const N = 8;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const n: V3 = [0, Math.cos(a), Math.sin(a)];
      out.verts.push(
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * 0.05 + n[1] * 0.009,
        from[2] + (to[2] - from[2]) * t + side * Math.sin(t * Math.PI) * 0.05 + n[2] * 0.009,
        ...n, 1, MAT.LEATHER,
      );
      const w = Math.round(t * 255);
      out.bones.push(B.NECK, B.HEAD, 0, 0);
      out.weights.push(255 - w, w, 0, 0);
      if (i < N) {
        const p = first + i * 4 + k;
        const q = first + i * 4 + ((k + 1) % 4);
        out.index.push(p, q, q + 4, p, q + 4, p + 4);
      }
    }
  }
}

let cached: Mesh | null = null;

function* sculpt(): Generator<void> {
  const out: Part = { verts: [], bones: [], weights: [], index: [] };
  yield* carve(out, coat, 0.034, MAT.COAT);
  yield* carve(out, hair, 0.026, MAT.HAIR);
  yield* carve(out, silk, 0.034, MAT.SILK);
  yield* carve(out, breeches, 0.034, MAT.BREECHES);
  yield* carve(out, boots, 0.028, MAT.BOOT);
  yield* carve(out, skin, 0.03, MAT.SKIN);
  yield* carve(out, gloves, 0.026, MAT.BREECHES);
  yield* carve(out, cap, 0.03, MAT.CAP);
  yield* carve(out, goggles, 0.022, MAT.GOGGLE);
  yield* carve(out, saddle, 0.032, MAT.LEATHER);
  rein(out, -1);
  rein(out, 1);
  cached = {
    vertex: new Float32Array(out.verts),
    bones: new Uint8Array(out.bones),
    weights: new Uint8Array(out.weights),
    index: new Uint32Array(out.index),
  };
}

export function buildHorse(): Mesh {
  if (!cached) for (const _ of sculpt()) void _;
  return cached!;
}

/** 카운트다운이 끊기지 않도록 몇 ms 씩 나눠서 빚는다. 돌려주는 함수를 부르면 멈춘다 */
export function warmHorse(done: () => void): () => void {
  if (cached) {
    done();
    return () => {};
  }
  const work = sculpt();
  let timer = 0;
  const slice = () => {
    const until = performance.now() + 9;
    while (performance.now() < until) {
      if (work.next().done) return done();
    }
    timer = window.setTimeout(slice, 0);
  };
  slice();
  return () => window.clearTimeout(timer);
}
