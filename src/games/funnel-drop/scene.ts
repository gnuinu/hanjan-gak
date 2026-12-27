import { mulberry32 } from '../../domain/rng';
import { createBatch, createProgram, createResizer, createShadowMap, paint, type Batch } from '../../gl/kit';
import { apply, chase, clamp, cross, dot, ease, I, lookAt, mix, mix3, move, mul, norm, ortho, perspective, rotX, rotY, scale, sub, type M4, type V3 } from '../../gl/math';
import { box, join, lathe, plate, rod, sphere, STRIDE, torus, tube, type Shape } from '../../gl/shapes';
import { courseAt } from './course';
import { dropAt, GLASS, LIFT, onBoard, TILT, TRAY, type DropPlan } from './drop';
import { BALL_R, FIELD_H, pegScaleAt, pegXAt, type FunnelResult } from './simulate';
import * as S from './shaders';
import { t } from '../../i18n';

/** 비스듬히 선 핀볼판, 그 아래의 벌칙잔. 그림도 모델도 여기서 만든다. */

export interface Shot {
  /** 재생 위치(시뮬레이션 프레임) */
  frame: number;
  time: number;
  dt: number;
  mode: 'ready' | 'running' | 'done';
}
export interface Spot {
  x: number;
  y: number;
  shown: boolean;
}

const RIM = 0.045; // 깎아 낸 길의 깊이
const EDGE = 0.06; // 바깥 틀의 폭
const NEAR = 0.3;
const FAR = 14;
const TAN = 0.27;

const BRASS: V3 = [0.92, 0.6, 0.22];
const AMBER: V3 = [1, 0.43, 0.025];
const TEAL: V3 = [0.04, 0.62, 0.5];

export function createScene(canvas: HTMLCanvasElement, sim: FunnelResult, plan: DropPlan, colors: V3[], emojis: string[], seed: number, calm: boolean) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })!;
  if (!gl) return null;
  const rand = mulberry32(seed ^ 0xb0a4d);
  const { course, pegs, frames, exitAt } = sim;

  const objectP = createProgram(gl, S.objectVS, S.objectFS);
  const depthP = createProgram(gl, S.objectVS, S.depthFS);
  const spriteP = createProgram(gl, S.spriteVS, S.spriteFS);
  const shade = createShadowMap(gl, 1536);

  // ─── 그림 ──────────────────────────────────────────────────
  const PX = 1024;
  const PY = Math.round(PX * FIELD_H);
  const lane = (g: CanvasRenderingContext2D, grow: number) => {
    g.beginPath();
    for (const side of [-1, 1]) {
      const row = side < 0 ? course : [...course].reverse();
      row.forEach(({ center, halfWidth }, k) => {
        const i = side < 0 ? k : course.length - 1 - k;
        g.lineTo((center + side * (halfWidth + grow)) * PX, (i / (course.length - 1)) * PY);
      });
    }
    g.closePath();
  };
  const boardTex = paint(gl, PX, PY, (g) => {
    const bg = g.createLinearGradient(0, 0, 0, PY);
    bg.addColorStop(0, '#15355a');
    bg.addColorStop(0.45, '#12505c');
    bg.addColorStop(0.78, '#5a2f2a');
    bg.addColorStop(1, '#8f2f22');
    g.fillStyle = bg;
    g.fillRect(0, 0, PX, PY);
    const end = course[course.length - 1];
    // 출구에서 퍼져 나오는 햇살
    g.save();
    g.translate(end.center * PX, PY * 1.02);
    for (let k = 0; k < 40; k += 2) {
      const a = -Math.PI + (k / 40) * Math.PI;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, PY * 1.2, a, a + Math.PI / 40);
      g.fillStyle = 'rgba(255,214,140,0.085)';
      g.fill();
    }
    g.restore();
    // 벽을 따라 안으로 겹치는 줄
    for (const [k, w] of [[0.028, 7], [0.045, 2.5], [0.058, 2.5]]) {
      g.save();
      lane(g, 0);
      g.clip();
      lane(g, -k);
      g.lineWidth = w;
      g.strokeStyle = k < 0.04 ? 'rgba(255,190,84,0.85)' : 'rgba(255,226,170,0.4)';
      g.stroke();
      g.restore();
    }
    // 가운데를 따라 내려가는 화살표
    for (let y = 0.1; y < 0.95; y += 0.075) {
      const { center, halfWidth } = courseAt(course, y * FIELD_H);
      const s = mix(20, 34, y);
      g.beginPath();
      g.moveTo(center * PX - s, y * PY - s * 0.5);
      g.lineTo(center * PX, y * PY + s * 0.4);
      g.lineTo(center * PX + s, y * PY - s * 0.5);
      g.lineWidth = 9;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = `rgba(255,214,140,${halfWidth > 0.1 ? 0.2 : 0.75})`;
      g.stroke();
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,214,140,0.34)';
    g.font = `${PX * 0.17}px "Black Han Sans", sans-serif`;
    g.fillText(t('한잔각'), courseAt(course, 0.17).center * PX, PY * 0.062);
    // 움직이는 핀이 다니는 홈
    for (const p of pegs) {
      if (!p.amp) continue;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo((p.x - p.amp) * PX, p.y * PX);
      g.lineTo((p.x + p.amp) * PX, p.y * PX);
      g.lineWidth = 19;
      g.strokeStyle = 'rgba(255,205,120,0.75)';
      g.stroke();
      g.lineWidth = 13;
      g.strokeStyle = '#04080e';
      g.stroke();
    }
    // 범퍼 둘레의 별빛
    for (const p of pegs) {
      if (!p.bumper || p.amp) continue;
      g.beginPath();
      for (let k = 0; k <= 32; k++) {
        const a = (k / 32) * Math.PI * 2;
        const r = (p.r + (k % 2 ? 0.03 : 0.012)) * PX;
        g.lineTo(p.x * PX + Math.cos(a) * r, p.y * PX + Math.sin(a) * r);
      }
      g.fillStyle = 'rgba(255,190,84,0.55)';
      g.fill();
    }
  });
  const faceTex = paint(gl, 1024, 768, (g) => {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '196px sans-serif';
    emojis.forEach((e, i) => g.fillText(e, (i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 138));
  });

  // ─── 모양 ──────────────────────────────────────────────────
  const B = mul(move(-0.5, LIFT, 0), rotX(TILT)); // 판 위 (x, 높이, 내려온 거리) → 세상
  const W = 1 + EDGE * 2;

  /** 길 바깥을 채우는 도드라진 면. 길 쪽 벽까지 이어진다 */
  const infill = (side: number): Shape => {
    const out: Shape = { v: [], i: [] };
    const outer = side < 0 ? 0 : 1;
    course.forEach(({ center, halfWidth }, k) => {
      const s = (k / (course.length - 1)) * FIELD_H;
      const x = center + side * halfWidth;
      const next = course[Math.min(course.length - 1, k + 1)];
      const prev = course[Math.max(0, k - 1)];
      const slope = (next.center + side * next.halfWidth - prev.center - side * prev.halfWidth) / ((FIELD_H / (course.length - 1)) * 2);
      const wall = norm([-side, 0, side * slope]);
      for (const [px, py, nn] of [[outer, RIM, [0, 1, 0]], [x, RIM, [0, 1, 0]], [x, RIM, wall], [x, -0.001, wall]] as [number, number, V3][]) out.v.push(px, py, s, ...nn, px, s / FIELD_H, 1, 1, 1);
      if (k === course.length - 1) return;
      const b = k * 4;
      for (const [p, q] of [[0, 1], [2, 3]]) out.i.push(b + p, b + q, b + q + 4, b + p, b + q + 4, b + p + 4);
    });
    return out;
  };
  const wallPath = (side: number): V3[] => course.map(({ center, halfWidth }, k) => [center + side * (halfWidth + 0.006), RIM, (k / (course.length - 1)) * FIELD_H]);

  /** 옆에서 본 모양 그대로 밀어낸 몸통 */
  const cabinet = (): Shape => {
    const top = onBoard(0, -0.004, -EDGE);
    const low = onBoard(0, -0.004, FIELD_H);
    const side: [number, number][] = [[top[1], top[2]], [low[1], low[2]], [0, low[2]], [0, top[2]]];
    const out: Shape = { v: [], i: [] };
    const x = W / 2 - 0.004;
    side.forEach((p, k) => {
      const q = side[(k + 1) % 4];
      const nn = norm([0, q[1] - p[1], -(q[0] - p[0])]);
      const b = out.v.length / STRIDE;
      for (const [xx, r] of [[-x, p], [x, p], [x, q], [-x, q]] as [number, [number, number]][]) out.v.push(xx, r[0], r[1], ...nn, k === 1 ? xx : 0, k === 1 ? r[0] / FIELD_H : 0, 1, 1, 1);
      out.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    for (const s of [-1, 1]) {
      const b = out.v.length / STRIDE;
      for (const p of side) out.v.push(s * x, p[0], p[1], s, 0, 0, 0, 0, 1, 1, 1);
      out.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return out;
  };

  const field = plate(1, FIELD_H);
  field.v = join([field, move(0.5, 0, FIELD_H / 2)]).v;

  interface Item {
    kind: number;
    mat: V3;
    batch: Batch;
    shadow?: boolean;
    tex?: WebGLTexture;
  }
  const items: Item[] = [];
  const add = (shape: Shape, kind: number, mat: V3, max = 1, shadow = true, tex?: WebGLTexture) => {
    const batch = createBatch(gl, shape, max);
    items.push({ kind, mat, batch, shadow, tex });
    return batch;
  };
  const still = (shape: Shape, kind: number, mat: V3, m: M4 = I(), color?: V3, shadow = true, tex?: WebGLTexture) => add(shape, kind, mat, 1, shadow, tex).add(m, color);

  still(plate(9, 9), 1, [0.4, 0, 0.35], move(0, 0, 0.6), undefined, false);
  still(field, 2, [0.3, 0, 0.55], B, undefined, false, boardTex);
  still(cabinet(), 7, [0.4, 0, 0.5], I(), [0.05, 0.012, 0.014]);
  still(join(infill(-1), infill(1)), 7, [0.4, 0, 0.7], B, [0.012, 0.018, 0.05]);
  still(join(tube(wallPath(-1), 0.0095), tube(wallPath(1), 0.0095)), 0, [0.2, 1, 0], B, BRASS);
  const rail = (w: number, d: number) => box(w, 0.105, d, 0.012);
  still(
    join(
      [rail(EDGE, FIELD_H + EDGE), move(-EDGE / 2, 0.012, (FIELD_H - EDGE) / 2)],
      [rail(EDGE, FIELD_H + EDGE), move(1 + EDGE / 2, 0.012, (FIELD_H - EDGE) / 2)],
      [rail(1.001, EDGE), move(0.5, 0.012, -EDGE / 2)],
    ),
    6,
    [0.32, 0, 0.6],
    B,
  );
  // 앞면의 놋쇠 띠
  const front = onBoard(0, 0, FIELD_H);
  still(box(W, 0.012, 0.012, 0.004), 0, [0.25, 1, 0], move(0, front[1] - 0.012, front[2] + 0.002), BRASS);

  // 받침대. 잔이 설 자리만 비워 둔다
  const gx = plan.cx - 0.5;
  const trayParts: Parameters<typeof join> = [];
  for (const [a, b] of [[TRAY.from - 0.015, plan.cx - 0.079], [plan.cx + 0.079, TRAY.to + 0.015]]) {
    const w = b - a;
    const x = (a + b) / 2 - 0.5;
    trayParts.push([box(w, TRAY.floor, 0.1, 0.006), move(x, TRAY.floor / 2, GLASS.z)]);
    for (const s of [-1, 1]) trayParts.push([box(w, 0.036, 0.013, 0.005), move(x, 0.018, GLASS.z + s * 0.045)]);
  }
  still(join(...trayParts), 6, [0.35, 0, 0.5], I(), [1.25, 1.2, 1.1]);

  // 핀
  const PR = 0.024;
  const pinShape = lathe([[PR * 0.95, 0], [PR, 0.004], [PR * 0.72, 0.009], [PR * 0.62, 0.03], [PR * 0.98, 0.038], [PR, 0.044], [PR * 0.86, 0.052], [PR * 0.5, 0.058], [0, 0.06]], 28);
  const pins = add(pinShape, 0, [0.22, 1, 0], pegs.length);
  const slides = add(pinShape, 0, [0.28, 0, 0.9], pegs.length);
  const skirts = add(lathe([[PR * 1.3, 0], [PR * 1.25, 0.008], [PR * 0.8, 0.014], [PR * 0.72, 0.036]], 32), 0, [0.35, 0, 0.8], pegs.length);
  const caps = add(lathe([[PR * 0.7, 0.033], [PR * 1.12, 0.035], [PR * 1.18, 0.041], [PR * 1.1, 0.049], [PR * 0.8, 0.058], [PR * 0.4, 0.063], [0, 0.0645]], 36), 0, [0.25, 0, 1], pegs.length);
  const rings = add(torus(PR * 1.14, 0.0042, 36, 8), 0, [0.2, 1, 0], pegs.length);
  // 벽을 따라 박힌 전구
  const bulbs: V3[] = [];
  for (let k = 2; k < 28; k++) {
    const s = ((k + 0.5) / 28) * FIELD_H;
    const { center, halfWidth } = courseAt(course, s);
    for (const side of [-1, 1]) {
      const x = center + side * (halfWidth + 0.03);
      if (x > 0.014 && x < 0.986) bulbs.push([x, RIM, s]);
    }
  }
  const lamps = add(sphere(0.0075, 14), 0, [0.3, 0, 1], Math.max(1, bulbs.length), false);

  const balls = colors.map((c) => ({ batch: createBatch(gl, sphere(BALL_R, 32)), color: c, spin: I(), at: null as V3 | null }));

  // 잔을 덮은 놋쇠 뚜껑
  const lid = add(lathe([[0, 0], [0.07, 0], [0.073, 0.004], [0.07, 0.009], [0.045, 0.013], [0.012, 0.015], [0.009, 0.019], [0.013, 0.025], [0.008, 0.031], [0, 0.032]], 40), 0, [0.2, 1, 0]);

  // 탁자 위의 다른 물건들. 넓은 화면에서만 보인다
  const bottle = lathe([[0, 0], [0.1, 0], [0.108, 0.012], [0.108, 0.36], [0.098, 0.42], [0.052, 0.5], [0.036, 0.56], [0.036, 0.63], [0.042, 0.635], [0.042, 0.665], [0, 0.666]], 40);
  const green = add(bottle, 0, [0.12, 0, 1], 3);
  const label = add(lathe([[0.1092, 0.1], [0.1092, 0.29]], 40), 0, [0.7, 0, 0], 3, false);
  const cap = add(rod(0.039, 0.05, 28, 0.005), 0, [0.3, 1, 0], 3, false);
  for (const [x, z, a] of [[-1.05, 0.28, 0], [-0.86, -0.05, 1], [1.2, 0.05, 2]]) {
    const m = mul(move(x, 0, z), rotY(a));
    green.add(m, [0.012, 0.12, 0.045]);
    label.add(m, [0.75, 0.72, 0.62]);
    cap.add(mul(m, move(0, 0.625, 0)), [0.75, 0.72, 0.6]);
  }

  const r = GLASS.r;
  const glassShape = lathe([[0, 0], [r * 0.8, 0], [r * 0.84, 0.004], [r, GLASS.h - 0.003], [r - 0.002, GLASS.h], [r - 0.005, GLASS.h - 0.002], [r * 0.78 - 0.003, 0.018], [0, 0.015]], 48);
  const glass = createBatch(gl, glassShape, 5);
  glass.add(move(gx, 0, GLASS.z));
  for (const [x, z] of [[-0.98, 0.75], [1.02, 0.5], [1.16, 0.82], [-1.2, 1.05]]) glass.add(mul(move(x, 0, z), scale(1.15)));
  const level = (y: number) => mix(r * 0.78, r - 0.005, (y - 0.018) / (GLASS.h - 0.018)) - 0.0012;
  const liquid = createBatch(gl, lathe([[0, 0.017], [level(0.018), 0.018], [level(GLASS.fill), GLASS.fill], [0, GLASS.fill]], 48));
  const shelfDrinks = createBatch(gl, lathe([[0, 0.017], [level(0.018), 0.018], [level(0.1), 0.1], [0, 0.1]], 32), 2);
  shelfDrinks.add(mul(move(-0.98, 0, 0.75), scale(1.15)));
  shelfDrinks.add(mul(move(1.02, 0, 0.5), scale(1.15)));

  // ─── 번지는 빛과 물방울 ─────────────────────────────────────
  const MAX = 420;
  const sprites = new Float32Array(MAX * 12);
  let spriteCount = 0;
  const spriteVao = gl.createVertexArray();
  const spriteBuf = gl.createBuffer();
  gl.bindVertexArray(spriteVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuf);
  gl.bufferData(gl.ARRAY_BUFFER, sprites.byteLength, gl.DYNAMIC_DRAW);
  for (let k = 0; k < 3; k++) {
    gl.enableVertexAttribArray(k);
    gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 48, k * 16);
    gl.vertexAttribDivisor(k, 1);
  }
  gl.bindVertexArray(null);
  const sprite = (p: V3, size: number, c: V3, a: number, kind = 0) => {
    if (spriteCount >= MAX || a <= 0.002) return;
    sprites.set([...p, size, ...c, a, kind, 0, 0, 0], spriteCount++ * 12);
  };
  const flush = (blend: 'add' | 'mix') => {
    if (!spriteCount) return;
    gl.bindVertexArray(spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, sprites, 0, spriteCount * 12);
    gl.blendFunc(blend === 'add' ? gl.ONE : gl.SRC_ALPHA, blend === 'add' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, spriteCount);
    spriteCount = 0;
  };

  interface Bit {
    p: V3;
    v: V3;
    size: number;
    life: number;
    age: number;
    color: V3;
    wet: boolean;
  }
  let bits: Bit[] = [];
  const lastHit = new Array<number>(pegs.length).fill(-99);
  const lit = new Array<number>(pegs.length).fill(0);
  let seen = -1;
  let splashed = false;

  // 뒤쪽 술집의 불빛
  const bokeh = Array.from({ length: 26 }, () => ({
    p: [(rand() - 0.5) * 7, 0.2 + rand() * 1.9, -2.6 - rand() * 2] as V3,
    s: 0.09 + rand() * 0.17,
    c: ([[1, 0.42, 0.1], [1, 0.12, 0.1], [0.08, 0.7, 0.65], [1, 0.7, 0.3]] as V3[])[Math.floor(rand() * 4)],
    k: rand() * 9,
  }));

  const KEY = norm([-0.55, 0.726, 0.41]);
  const sunAt: V3 = [0, 0.4, 0.68];
  const sun = mul(ortho(1.22, 0.5, 5), lookAt([sunAt[0] + KEY[0] * 2.6, sunAt[1] + KEY[1] * 2.6, sunAt[2] + KEY[2] * 2.6], sunAt));

  // ─── 카메라 ────────────────────────────────────────────────
  const cam = { at: [0, 0.5, 0.7] as V3, dist: 4, lift: 0.8, turn: 0, ready: false };
  let insets = { top: 0.08, bottom: 0.16 };

  /** 점들이 화면에 다 들어오는 자리와 거리 */
  const frameOn = (pts: V3[], lift: number, turn: number, aspect: number) => {
    const back: V3 = [Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)];
    const right = norm(cross([0, 1, 0], back));
    const up = cross(back, right);
    const room = 1 - insets.top - insets.bottom;
    const lo = [9, 9, 9];
    const hi = [-9, -9, -9];
    for (const p of pts) {
      [right, up, back].forEach((ax, k) => {
        const v = dot(p, ax);
        lo[k] = Math.min(lo[k], v);
        hi[k] = Math.max(hi[k], v);
      });
    }
    const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
    const dist = Math.max((hi[0] - lo[0]) / 2 / (TAN * aspect), (hi[1] - lo[1]) / 2 / (TAN * room)) * 1.03 + (hi[2] - lo[2]) * 0.32;
    return { at: [0, 1, 2].map((k) => right[k] * c[0] + up[k] * c[1] + back[k] * c[2]) as V3, dist };
  };

  const ballAt = (i: number, frame: number): V3 => {
    if (frame >= exitAt[i]) return dropAt(plan, i, frame);
    const f = Math.floor(frame);
    const t = frame - f;
    const get = (k: number) => frames[clamp(k, 0, Math.min(exitAt[i], frames.length - 1))].balls[i];
    const [a, b, c, d] = [get(f - 1), get(f), get(f + 1), get(f + 2)];
    const curve = (p: number, q: number, u: number, v: number) => q + 0.5 * t * (u - p + t * (2 * p - 5 * q + 4 * u - v + t * (3 * (q - u) + v - p)));
    return onBoard(curve(a.x, b.x, c.x, d.x), BALL_R, curve(a.y, b.y, c.y, d.y));
  };

  const resize = createResizer(canvas);

  function render(s: Shot): Spot[] {
    resize(s.dt);
    const aspect = canvas.width / canvas.height;
    const { frame, time, dt } = s;
    const f = Math.min(frames.length - 1, Math.floor(frame));
    const at = colors.map((_, i) => ballAt(i, frame));

    // 부딪힌 자리에 불을 켠다
    if (s.mode !== 'ready') {
      for (let k = seen + 1; k <= f; k++) {
        for (const p of new Set(frames[k].hits)) {
          lastHit[p] = time;
          lit[p] = 1;
          const peg = pegs[p];
          if (calm) continue;
          const spot = onBoard(pegXAt(peg, k), 0.05, peg.y);
          const c = peg.bumper ? AMBER : ([1, 0.75, 0.4] as V3);
          for (let q = 0; q < (peg.bumper ? 9 : 3); q++) {
            const a = rand() * Math.PI * 2;
            const v = (0.2 + rand() * 0.45) * (peg.bumper ? 1.2 : 0.7);
            bits.push({ p: spot, v: [Math.cos(a) * v, 0.25 + rand() * 0.5, Math.sin(a) * v], size: 0.006 + rand() * 0.006, life: 0.25 + rand() * 0.25, age: 0, color: c, wet: false });
          }
        }
      }
      seen = Math.max(seen, f);
    }
    if (!splashed && frame >= plan.splash) {
      splashed = true;
      for (let q = 0; q < (calm ? 0 : 74); q++) {
        const a = rand() * Math.PI * 2;
        const v = 0.05 + rand() * 0.26;
        bits.push({ p: [gx + Math.cos(a) * 0.02, GLASS.fill + 0.01, GLASS.z + Math.sin(a) * 0.02], v: [Math.cos(a) * v, 0.75 + rand() * 0.95, Math.sin(a) * v], size: 0.0035 + rand() * 0.007, life: 0.9, age: 0, color: [0.8, 0.92, 0.95], wet: true });
      }
    }
    for (const b of bits) {
      b.age += dt;
      b.v[1] -= (b.wet ? 3.6 : 2.2) * dt;
      b.p = [b.p[0] + b.v[0] * dt, b.p[1] + b.v[1] * dt, b.p[2] + b.v[2] * dt];
      if (b.wet && b.p[1] < 0.004) b.age = 9;
    }
    bits = bits.filter((b) => b.age < b.life);

    // ─── 카메라가 볼 곳 ───────────────────────────────────────
    const over = ease((frame - plan.from[plan.loser] + 10) / 40);
    const pts: V3[] = [];
    let lift = 0.98;
    let turn = 0;
    if (s.mode === 'ready') {
      for (const x of [-EDGE, 1 + EDGE]) for (const y of [-EDGE, FIELD_H]) pts.push(onBoard(x, 0, y));
      pts.push([0, 0, GLASS.z + 0.08]);
      lift = 0.92;
      turn = calm ? 0 : Math.sin(time * 0.5) * 0.07;
    } else if (over < 0.5) {
      const left = colors.map((_, i) => i).filter((i) => frame < exitAt[i] + 14 || i === plan.loser);
      let lo = 9;
      let hi = -9;
      let l = 9;
      let h = -9;
      for (const i of left) {
        const b = frames[Math.min(f, exitAt[i])].balls[i];
        lo = Math.min(lo, b.y);
        hi = Math.max(hi, b.y);
        l = Math.min(l, b.x);
        h = Math.max(h, b.x);
      }
      lo = Math.max(-0.1, lo - 0.16);
      hi = Math.min(FIELD_H, hi + 0.42);
      // 가로로 긴 화면에서는 앞서간 공까지 다 담으면 너무 작아진다. 뒤처진 쪽을 본다
      if (aspect > 1) hi = Math.min(hi, lo + 1.05);
      if (hi - lo < 0.62) lo = hi - 0.62;
      const span = Math.max(0.62, h - l + 0.24);
      const mid = clamp((l + h) / 2, span / 2 - EDGE, 1 + EDGE - span / 2);
      for (const x of [mid - span / 2, mid + span / 2]) for (const y of [lo, hi]) pts.push(onBoard(x, 0, y));
      if (hi > FIELD_H - 0.05) pts.push([gx, 0, GLASS.z + 0.07]);
    } else {
      const wide = aspect < 1 ? 0.24 : 0.2;
      for (const x of [-wide, wide]) pts.push([gx + x, 0.02, GLASS.z + 0.06], [gx + x, 0.34, GLASS.z - 0.06]);
      lift = 0.5;
      turn = calm ? 0.12 : 0.12 + Math.sin(time * 0.35) * 0.1;
    }
    const goal = frameOn(pts, lift, turn, aspect);
    const k = !cam.ready || calm ? 1 : chase(over >= 0.5 ? 4.2 : 2.6, dt);
    cam.ready = true;
    cam.at = mix3(cam.at, goal.at, k);
    cam.dist = mix(cam.dist, goal.dist, k);
    cam.lift = mix(cam.lift, lift, k);
    cam.turn = mix(cam.turn, turn, k);
    const back: V3 = [Math.sin(cam.turn) * Math.cos(cam.lift), Math.sin(cam.lift), Math.cos(cam.turn) * Math.cos(cam.lift)];
    const eye: V3 = [0, 1, 2].map((q) => cam.at[q] + back[q] * cam.dist) as V3;
    if (!calm) {
      const jolt = splashed ? Math.max(0, 1 - (frame - plan.splash) / 16) * 0.006 : 0;
      eye[0] += Math.sin(time * 71) * jolt;
      eye[1] += Math.sin(time * 93) * jolt;
    }
    const view = lookAt(eye, cam.at);
    const vp = mul(perspective(TAN, aspect, NEAR, FAR), view);
    const right: V3 = [view[0], view[4], view[8]];
    const up: V3 = [view[1], view[5], view[9]];
    const shift = insets.bottom - insets.top;

    // ─── 움직이는 것들 ─────────────────────────────────────────
    for (const b of [pins, slides, skirts, caps, rings, lamps, lid]) b.clear();
    const fold = s.mode === 'ready' ? 1 : pegScaleAt(frame);
    pegs.forEach((p, i) => {
      lit[i] *= Math.exp(-dt * 5.5);
      if (fold <= 0) return;
      const age = time - lastHit[i];
      const pop = age < 0.4 ? Math.sin(age * 34) * Math.exp(-age * 11) : 0;
      const size = p.r / PR;
      const m = mul(B, move(pegXAt(p, frame), -0.066 * (1 - fold), p.y), scale(size * (1 + pop * 0.14), 1 - pop * 0.22, size * (1 + pop * 0.14)));
      if (p.bumper) {
        skirts.add(m, [0.8, 0.76, 0.66]);
        caps.add(m, p.amp ? [0.03, 0.42, 0.36] : [0.9, 0.16, 0.03], 0.16 + lit[i] * 2.4);
        rings.add(mul(m, move(0, 0.041, 0)), BRASS);
      } else if (p.amp) slides.add(m, TEAL, lit[i] * 1.6);
      else pins.add(m, BRASS, lit[i] * 0.5);
    });
    bulbs.forEach((p, i) => {
      const wave = calm ? 0.6 : 0.5 + 0.5 * Math.sin(p[2] * 9 - time * (s.mode === 'running' ? 7 : 3));
      const on = 0.25 + wave ** 3 * 1.7;
      lamps.add(mul(B, move(...p)), AMBER, on);
      if (i % 2 === 0 || !calm) sprite(apply(B, [p[0], RIM + 0.004, p[2]]), 0.034, AMBER, on * 0.2);
    });
    pegs.forEach((p, i) => {
      const age = time - lastHit[i];
      const x = pegXAt(p, frame);
      if (lit[i] > 0.02) sprite(onBoard(x, 0.05, p.y), p.bumper ? 0.15 : 0.08, p.amp ? TEAL : AMBER, lit[i] * 0.75);
      if (age < 0.32 && !calm) sprite(onBoard(x, 0.012, p.y), p.r + 0.012 + age * (p.bumper ? 0.26 : 0.14), p.amp ? TEAL : AMBER, (1 - age / 0.32) * 0.9, 1);
    });

    const knock = colors.reduce((v, _, i) => {
      const t = i === plan.loser ? -1 : (frame - plan.from[i]) / 60 - 0.15;
      return t > 0 && t < 0.3 ? Math.max(v, Math.sin(t * 40) * Math.exp(-t * 12)) : v;
    }, 0);
    // 한 명만 남으면 뚜껑이 뿅 하고 날아간다
    const off = Math.max(0, frame - plan.open) / 60;
    if (off < 1.2) {
      const dir = gx > 0 ? -1 : 1;
      lid.add(mul(move(gx + dir * off * 1.5, GLASS.h + 0.002 - knock * 0.008 + off * 2.6 - off * off * 2.4, GLASS.z + off * 0.5), rotX(off * 7), rotY(off * 3)), BRASS);
    }
    liquid.clear();
    liquid.add(move(gx, splashed ? 0.006 : 0, GLASS.z));

    balls.forEach((b, i) => {
      const p = at[i];
      if (b.at) {
        const d = sub(p, b.at);
        const onTable = frame >= exitAt[i];
        const axis = cross(onTable ? [0, 1, 0] : [0, Math.cos(TILT), Math.sin(TILT)], d);
        const l = Math.hypot(...axis);
        if (l > 1e-6) {
          const a = Math.min(1.2, l / BALL_R);
          // 축 둘레로 돌리기
          const [x, y, z] = norm(axis);
          const c = Math.cos(a);
          const q = Math.sin(a);
          const u = 1 - c;
          b.spin = mul(new Float32Array([c + x * x * u, y * x * u + z * q, z * x * u - y * q, 0, x * y * u - z * q, c + y * y * u, z * y * u + x * q, 0, x * z * u + y * q, y * z * u - x * q, c + z * z * u, 0, 0, 0, 0, 1]), b.spin);
        }
      }
      b.at = p;
      b.batch.clear();
      b.batch.add(mul(move(...p), b.spin), b.color);
    });

    // ─── 그림자 ───────────────────────────────────────────────
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    shade.begin();
    depthP.use();
    gl.uniformMatrix4fv(depthP.u('uVP'), false, sun);
    gl.uniform2f(depthP.u('uShift'), 0, 0);
    for (const it of items) if (it.shadow) it.batch.draw();
    for (const b of balls) b.batch.draw();
    shade.end();

    // ─── 본 화면 ──────────────────────────────────────────────
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.028, 0.022, 0.035, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    objectP.use();
    gl.uniformMatrix4fv(objectP.u('uVP'), false, vp);
    gl.uniformMatrix4fv(objectP.u('uSun'), false, sun);
    gl.uniform2f(objectP.u('uShift'), 0, shift);
    gl.uniform3f(objectP.u('uEye'), ...eye);
    gl.uniform3f(objectP.u('uRight'), ...right);
    gl.uniform3f(objectP.u('uUp'), ...up);
    // 끝나면 갓등이 잔을 비춘다
    gl.uniform3f(objectP.u('uLamp'), mix(0, gx, over), mix(0.5, 1.7, over), mix(0.75, GLASS.z, over));
    gl.uniform1f(objectP.u('uTime'), time);
    gl.uniform1f(objectP.u('uRipple'), splashed && !calm ? Math.exp(-(frame - plan.splash) / 40) : 0.02);
    gl.uniform2f(objectP.u('uGlassAt'), gx, GLASS.z);
    gl.uniform1i(objectP.u('uTex'), 0);
    gl.uniform1i(objectP.u('uShade'), 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, shade.tex);
    gl.activeTexture(gl.TEXTURE0);
    const material = (kind: number, mat: V3) => {
      gl.uniform1i(objectP.u('uKind'), kind);
      gl.uniform3f(objectP.u('uMat'), ...mat);
    };
    for (const it of items) {
      if (it.tex) gl.bindTexture(gl.TEXTURE_2D, it.tex);
      material(it.kind, it.mat);
      it.batch.draw();
    }
    gl.bindTexture(gl.TEXTURE_2D, faceTex);
    material(3, [0.22, 0, 1]);
    balls.forEach((b, i) => {
      gl.uniform2f(objectP.u('uTile'), i % 4, Math.floor(i / 4));
      b.batch.draw();
    });

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    material(5, [0.1, 0, 0]);
    liquid.draw();
    shelfDrinks.draw();
    material(4, [0.05, 0, 0]);
    gl.uniform2f(objectP.u('uGlassAt'), 9, 9);
    glass.draw();

    spriteP.use();
    gl.uniformMatrix4fv(spriteP.u('uVP'), false, vp);
    gl.uniform2f(spriteP.u('uShift'), 0, shift);
    gl.uniform3f(spriteP.u('uRight'), ...right);
    gl.uniform3f(spriteP.u('uUp'), ...up);
    gl.uniform3f(spriteP.u('uFlatR'), 1, 0, 0);
    gl.uniform3f(spriteP.u('uFlatU'), 0, -Math.sin(TILT), Math.cos(TILT));
    for (const b of bokeh) sprite(b.p, b.s, b.c, 0.1 + 0.03 * Math.sin(time * 0.7 + b.k), 3);
    for (const b of bits) if (!b.wet) sprite(b.p, b.size * 2.2, b.color, 1 - b.age / b.life);
    flush('add');
    for (const b of bits) if (b.wet) sprite(b.p, b.size, b.color, 0.6, 2);
    flush('mix');
    gl.depthMask(true);

    return at.map((ball, i) => {
      // 술에 빠진 다음에는 이름표를 잔 위로 올린다
      const p: V3 = i === plan.loser && splashed ? [gx, GLASS.h + 0.02, GLASS.z] : ball;
      const w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
      const x = (vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12]) / w;
      const y = (vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13]) / w + shift;
      return { x: x * 0.5 + 0.5, y: 0.5 - y * 0.5 - (BALL_R / w / TAN) * 0.5, shown: Math.abs(x) < 1 && Math.abs(y) < 1 };
    });
  }

  return {
    render,
    /** 위아래로 글자가 가리는 비율. 카메라가 그만큼 비켜서 잡는다 */
    setInsets(top: number, bottom: number) {
      insets = { top, bottom };
    },
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
export type Scene = NonNullable<ReturnType<typeof createScene>>;
