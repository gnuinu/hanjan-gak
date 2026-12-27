import { mulberry32 } from '../../domain/rng';
import { B, BONES, FOOTFALLS, poseHorse, type Mood } from './gait';
import { buildHorse } from './model';
import { sample, TRACK_M, type RacePlan } from './track';
import * as S from './shaders';
import { t } from '../../i18n';

/** 야간 경마장을 WebGL2 로 그린다. 라이브러리는 쓰지 않는다. */

type V3 = [number, number, number];

export interface Frame {
  tick: number;
  /** 실제 시간(초) */
  time: number;
  dt: number;
  mode: 'gate' | 'run' | 'done';
  /** 끝난 뒤 카메라가 비출 말 */
  star: number;
  winner: number;
  loser: number;
}

export interface Tag {
  x: number;
  y: number;
  scale: number;
  shown: boolean;
}

/** 털색. 실제 경주마의 모색에서 골랐다: 바탕, 다리, 갈기, 얼룩 */
const COATS: [V3, V3, V3, number][] = [
  [[0.23, 0.085, 0.034], [0.022, 0.014, 0.012], [0.016, 0.011, 0.01], 0], // 갈색
  [[0.44, 0.2, 0.075], [0.4, 0.18, 0.07], [0.62, 0.42, 0.2], 0], // 밝은 밤색
  [[0.03, 0.026, 0.028], [0.016, 0.014, 0.015], [0.014, 0.012, 0.012], 0], // 검정
  [[0.42, 0.42, 0.44], [0.13, 0.13, 0.145], [0.5, 0.5, 0.52], 0.7], // 회색 얼룩
  [[0.33, 0.115, 0.04], [0.28, 0.1, 0.036], [0.24, 0.08, 0.03], 0], // 밤색
  [[0.56, 0.36, 0.15], [0.42, 0.26, 0.11], [0.8, 0.7, 0.52], 0], // 월모색
  [[0.095, 0.042, 0.024], [0.018, 0.012, 0.011], [0.013, 0.01, 0.01], 0], // 흑갈색
  [[0.72, 0.7, 0.67], [0.6, 0.57, 0.54], [0.78, 0.76, 0.72], 0], // 흰 말
];
const SOCKS = [5, 0, 8, 0, 15, 3, 12, 0, 1, 6, 10, 4];
const BLAZE = [1, 0, 1, 0, 1, 1, 0, 0, 0, 1, 0, 1];

const norm = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return c * c * (3 - 2 * c);
};

function toLinear(hex: string): V3 {
  const n = parseInt(hex.trim().replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2) as V3;
}

/** 상자를 쌓아 만드는 고정 구조물 */
class Props {
  data: number[] = [];
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, c: V3, glow = 0) {
    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [-1, 1]) {
        const n: V3 = [0, 0, 0];
        n[axis] = sign;
        const u = (axis + 1) % 3;
        const v = (axis + 2) % 3;
        const half = [sx / 2, sy / 2, sz / 2];
        const corner = (a: number, b: number) => {
          const p = [cx, cy, cz];
          p[axis] += half[axis] * sign;
          p[u] += half[u] * a;
          p[v] += half[v] * b;
          return p;
        };
        const quad = sign > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] : [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]];
        for (const [a, b] of quad) this.data.push(...corner(a, b), ...n, ...c, glow);
      }
    }
  }
  /** 나무. 겹친 다각뿔 두세 개 */
  tree(x: number, z: number, h: number, c: V3) {
    this.box(x, h * 0.12, z, 0.3, h * 0.24, 0.3, [0.05, 0.03, 0.02]);
    for (let k = 0; k < 3; k++) {
      const y0 = h * (0.16 + k * 0.24);
      const y1 = y0 + h * 0.42;
      const r = h * (0.24 - k * 0.055);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + k;
        const b = ((i + 1) / 7) * Math.PI * 2 + k;
        const m = (a + b) / 2;
        const n = norm([Math.cos(m), 0.5, Math.sin(m)]);
        this.data.push(x, y1, z, ...n, ...c, 0, x + Math.cos(b) * r, y0, z + Math.sin(b) * r, ...n, ...c, 0, x + Math.cos(a) * r, y0, z + Math.sin(a) * r, ...n, ...c, 0);
      }
    }
  }
}

export function createScene(canvas: HTMLCanvasElement, plan: RacePlan, colors: string[], seed: number, calm: boolean) {
  const gl = canvas.getContext('webgl2', { antialias: true, stencil: true, alpha: false, powerPreference: 'high-performance' })!;
  if (!gl) return null;

  const n = plan.lanes.length;
  const rand = mulberry32(seed ^ 0x5eed);
  const silks = colors.map(toLinear);
  const gap = n <= 6 ? 1.5 : n <= 9 ? 1.3 : 1.15;
  const laneZ = (i: number) => (i - (n - 1) / 2) * gap;
  const farRail = ((n - 1) / 2) * gap + 1.7;
  const nearRail = farRail + 0.9;
  const standZ = -farRail - 8;

  // ─── 프로그램 ──────────────────────────────────────────────
  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      const logs = gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('\n');
      throw new Error(`race shader: ${gl.getProgramInfoLog(p)} ${logs}`);
    }
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      use: () => gl.useProgram(p),
      u: (name: string) => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
        return cache.get(name)!;
      },
    };
  };
  const horseP = program(S.horseVS, S.horseFS);
  const shadowP = program(S.horseVS, S.shadowFS);
  const propP = program(S.propVS, S.propFS);
  const groundP = program(S.groundVS, S.groundFS);
  const skyP = program(S.skyVS, S.skyFS);
  const crowdP = program(S.crowdVS, S.crowdFS);
  const puffP = program(S.puffVS, S.puffFS);
  const signP = program(S.signVS, S.signFS);

  const buffer = (data: ArrayBufferView, target: number = gl.ARRAY_BUFFER) => {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, data as Float32Array<ArrayBuffer>, gl.STATIC_DRAW);
    return b;
  };
  const vao = (setup: () => void) => {
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    setup();
    gl.bindVertexArray(null);
    return v;
  };
  const floats = (loc: number, size: number, stride: number, offset: number, div = 0) => {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, offset * 4);
    if (div) gl.vertexAttribDivisor(loc, div);
  };

  // ─── 모양 ──────────────────────────────────────────────────
  const mesh = buildHorse();
  const horseV = vao(() => {
    buffer(mesh.vertex);
    floats(0, 3, 8, 0);
    floats(1, 3, 8, 3);
    floats(2, 2, 8, 6);
    buffer(mesh.bones);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 0, 0);
    buffer(mesh.weights);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    buffer(mesh.index, gl.ELEMENT_ARRAY_BUFFER);
  });

  const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const quadV = vao(() => {
    buffer(quad);
    floats(0, 2, 2, 0);
  });

  const FROM = -70;
  const TO = TRACK_M + 90;
  const white: V3 = [0.78, 0.8, 0.84];
  const steel: V3 = [0.09, 0.1, 0.13];
  const towers: V3[] = [];
  const fixed = new Props();
  for (const [z, h] of [[-farRail, 1.05], [nearRail, 0.85]]) {
    fixed.box((FROM + TO) / 2, h, z, TO - FROM, 0.13, 0.1, white);
    for (let x = FROM; x <= TO; x += 2.5) fixed.box(x, h / 2, z, 0.075, h, 0.075, white);
  }
  // 관중석: 계단 아홉 줄, 뒷벽 유리, 지붕
  const people: number[] = [];
  const standFrom = 14;
  const standTo = TRACK_M + 52;
  const mid = (standFrom + standTo) / 2;
  const wide = standTo - standFrom;
  fixed.box(mid, 0.9, standZ, wide, 1.8, 0.4, [0.03, 0.036, 0.07]);
  fixed.box(mid, 1.62, standZ + 0.23, wide, 0.09, 0.04, [1, 0.62, 0.16], 1.5);
  for (let r = 0; r < 9; r++) {
    const y = 1.1 + r * 0.72;
    const z = standZ - 0.9 - r * 1.25;
    fixed.box(mid, y / 2, z, wide, y, 1.25, r % 2 ? [0.045, 0.05, 0.085] : [0.055, 0.062, 0.1]);
    for (let x = standFrom + 0.5; x < standTo; x += 0.66) {
      if ((x + 400) % 17 < 1.3 || rand() < 0.1) continue; // 통로와 빈자리
      people.push(x + rand() * 0.2, y - 0.02, z + rand() * 0.2, rand());
    }
  }
  const backZ = standZ - 12.6;
  fixed.box(mid, 7.4, backZ, wide, 14.8, 0.5, [0.035, 0.04, 0.075]);
  for (let x = standFrom + 2; x < standTo - 1; x += 3.2) {
    fixed.box(x, 9.9, backZ + 0.3, 2.7, 1.7, 0.1, rand() < 0.75 ? [1, 0.7, 0.36] : [0.5, 0.62, 0.9], 0.22 + rand() * 0.35);
  }
  fixed.box(mid, 14.9, standZ - 6.4, wide + 3, 0.35, 14.5, [0.05, 0.058, 0.1]);
  fixed.box(mid, 14.68, standZ + 0.75, wide + 3, 0.16, 0.12, [1, 0.8, 0.5], 1.9);
  for (let x = standFrom; x <= standTo; x += 12.1) fixed.box(x, 7.4, standZ - 1.2, 0.3, 14.8, 0.3, [0.13, 0.15, 0.22]);
  // 관중석 앞 나무와 반대편 나무
  for (let i = 0; i < 46; i++) {
    const x = FROM - 30 + i * 2.1 + rand();
    if (x < standFrom - 3) fixed.tree(x, standZ - 2 - rand() * 9, 5 + rand() * 4, [0.018, 0.05 + rand() * 0.02, 0.03]);
  }
  for (let i = 0; i < 60; i++) fixed.tree(FROM - 20 + i * 4.6 + rand() * 2, nearRail + 34 + rand() * 12, 6 + rand() * 5, [0.018, 0.05, 0.03]);
  // 조명탑
  for (let x = -34; x <= TO; x += 34) {
    for (const z of [standZ - 17, nearRail + 26]) {
      fixed.box(x, 13, z, 0.6, 26, 0.6, steel);
      const s = z < 0 ? 1 : -1;
      fixed.box(x, 26.4, z, 6.4, 3.4, 0.4, steel);
      for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) fixed.box(x + a * 1.2, 26.4 + b * 1.02, z + s * 0.26, 0.82, 0.72, 0.1, [1, 0.93, 0.8], 5);
      towers.push([x, 26.4, z + s * 0.6]);
    }
  }
  // 결승 문. 기둥은 건너편에만 세운다. 카메라 쪽에 있으면 들어오는 순간을 가린다
  const gateH = 6.2;
  for (const x of [TRACK_M - 0.35, TRACK_M + 1.35]) {
    for (let k = 0; k < 10; k++) fixed.box(x, (k + 0.5) * (gateH / 10), -farRail - 0.7, 0.34, gateH / 10, 0.34, k % 2 ? [0.8, 0.8, 0.82] : [0.55, 0.03, 0.025]);
  }
  fixed.box(TRACK_M + 0.5, gateH + 0.75, (nearRail - farRail) / 2, 0.3, 1.7, farRail + nearRail + 1.6, [0.05, 0.055, 0.09]);
  fixed.box(TRACK_M + 0.5, gateH + 0.1, -farRail - 0.7, 2.1, 0.3, 0.5, steel);
  // 50m 마다 남은 거리 푯말
  for (const left of [50, 100]) {
    fixed.box(TRACK_M - left, 1.6, -farRail - 0.6, 0.12, 3.2, 0.12, white);
    fixed.box(TRACK_M - left, 3.4, -farRail - 0.6, 0.16, 1, 1, [1, 0.62, 0.14], 1.1);
  }
  // 전광판 받침
  const boardX = TRACK_M - 34;
  fixed.box(boardX, 19.6, standZ - 3, 25, 8, 0.8, [0.03, 0.034, 0.055]);
  for (const s of [-9, 9]) fixed.box(boardX + s, 15.3, standZ - 3, 0.5, 1.4, 0.5, steel);
  // 출발 게이트의 틀. 문짝은 따로 그려서 열린다
  const green: V3 = [0.05, 0.22, 0.13];
  const stall = 3.1;
  const doorX = 0.28;
  for (let i = 0; i <= n; i++) {
    const z = laneZ(0) - gap / 2 + i * gap;
    fixed.box(doorX - stall / 2, 1.05, z, stall, 0.5, 0.1, green);
    fixed.box(doorX - stall / 2, 1.85, z, stall, 0.1, 0.1, white);
    for (const x of [doorX, doorX - stall / 2, doorX - stall]) fixed.box(x, 1.7, z, 0.09, 3.4, 0.09, white);
  }
  fixed.box(doorX - 0.2, 3.6, 0, 0.6, 0.5, n * gap + 0.5, green);
  fixed.box(doorX + 0.12, 3.6, 0, 0.05, 0.1, n * gap + 0.4, [1, 0.72, 0.2], 1.7);
  fixed.box(doorX - stall, 3.4, 0, 0.12, 0.12, n * gap, white);
  const fixedCount = fixed.data.length / 10;
  const propAttr = () => {
    floats(0, 3, 10, 0);
    floats(1, 3, 10, 3);
    floats(2, 4, 10, 6);
  };
  const fixedV = vao(() => {
    buffer(new Float32Array(fixed.data));
    propAttr();
  });
  const leaf = new Props();
  leaf.box(0, 0.98, gap / 4 - 0.02, 0.07, 0.62, gap / 2 - 0.08, green);
  leaf.box(0.045, 0.98, gap / 4 - 0.02, 0.03, 0.12, gap / 2 - 0.1, white);
  for (const y of [1.42, 1.56]) leaf.box(0, y, gap / 4 - 0.02, 0.04, 0.045, gap / 2 - 0.08, white);
  const leafCount = leaf.data.length / 10;
  const leafV = vao(() => {
    buffer(new Float32Array(leaf.data));
    propAttr();
  });
  const crowdV = vao(() => {
    buffer(quad);
    floats(0, 2, 2, 0);
    buffer(new Float32Array(people));
    floats(1, 4, 4, 0, 1);
  });

  // 먼지, 흙덩이, 색종이, 조명 번짐
  const MAX = 620;
  const puffData = new Float32Array(MAX * 10);
  const puffBuf = gl.createBuffer();
  const puffV = vao(() => {
    buffer(quad);
    floats(0, 2, 2, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, puffBuf);
    gl.bufferData(gl.ARRAY_BUFFER, puffData.byteLength, gl.DYNAMIC_DRAW);
    floats(1, 4, 10, 0, 1);
    floats(2, 4, 10, 4, 1);
    floats(3, 2, 10, 8, 1);
  });

  // ─── 글자 그림 ─────────────────────────────────────────────
  const texture = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    const t = gl.createTexture();
    const upload = () => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    return { g, t, upload };
  };
  const nums = texture(512, 384);
  nums.g.fillStyle = '#000';
  nums.g.fillRect(0, 0, 512, 384);
  nums.g.fillStyle = '#fff';
  nums.g.textAlign = 'center';
  nums.g.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    nums.g.font = `900 ${i > 8 ? 92 : 116}px system-ui, sans-serif`;
    nums.g.fillText(String(i + 1), 64 + (i % 4) * 128, 70 + Math.floor(i / 4) * 128);
  }
  nums.upload();

  const DISPLAY = "'Black Han Sans', system-ui, sans-serif";
  const banner = texture(1024, 128);
  const paintBanner = () => {
    const { g } = banner;
    g.fillStyle = '#b3160f';
    g.fillRect(0, 0, 1024, 128);
    for (let i = 0; i < 32; i++) {
      for (let k = 0; k < 2; k++) {
        g.fillStyle = (i + k) % 2 ? '#f4f0e6' : '#15161c';
        g.fillRect(i * 32, k * 10, 32, 10);
        g.fillRect(i * 32, 108 + k * 10, 32, 10);
      }
    }
    g.fillStyle = '#fff8e8';
    g.font = `78px ${DISPLAY}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const x of [190, 512, 834]) g.fillText(t('결승'), x, 68, 290);
    banner.upload();
  };
  // 관중석 앞벽을 따라 흐르는 광고판
  const strip = texture(2048, 96);
  const paintStrip = () => {
    const { g } = strip;
    g.fillStyle = '#0a0e20';
    g.fillRect(0, 0, 2048, 96);
    g.font = `58px ${DISPLAY}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [t('한잔각'), t('꼴찌가 마신다'), t('물도 한 잔'), t('한잔각'), t('끝까지 모른다'), t('안주 먼저')].forEach((line, i) => {
      g.fillStyle = ['#ffb020', '#f4f0e6', '#4ea8ff', '#ffb020', '#f4f0e6', '#ff7ab8'][i];
      g.fillText(line, 170 + i * 341, 50, 320);
    });
    strip.upload();
  };
  const board = texture(1024, 320);
  let boardText = '';
  const paintBoard = (line: string) => {
    if (line === boardText) return;
    boardText = line;
    const { g } = board;
    g.fillStyle = '#070a16';
    g.fillRect(0, 0, 1024, 320);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffb020';
    g.font = `92px ${DISPLAY}`;
    g.fillText(t('한잔각 경마장'), 512, 92, 960);
    g.fillStyle = '#fff1cf';
    g.font = `108px ${DISPLAY}`;
    g.fillText(line, 512, 222, 960);
    // 전광판의 점 무늬
    g.fillStyle = 'rgba(7,10,22,.42)';
    for (let x = 0; x < 1024; x += 8) g.fillRect(x, 0, 2, 320);
    for (let y = 0; y < 320; y += 8) g.fillRect(0, y, 1024, 2);
    board.upload();
  };
  paintBanner();
  paintStrip();
  paintBoard(t('곧 출발합니다'));
  void document.fonts?.load(`40px ${DISPLAY}`, '한잔각 결승 꼴찌가 마신다 물도 끝까지 모른다 안주 먼저').then(() => {
    if (dead) return;
    paintBanner();
    paintStrip();
    const line = boardText;
    boardText = '';
    paintBoard(line);
  });

  // ─── 움직이는 것 ───────────────────────────────────────────
  const poses = new Float32Array(n * BONES * 4);
  const mood = Array.from({ length: n }, () => ({ stumble: 0, boost: 0, cheer: 0, sad: 0, quirk: rand() }));
  const lastStride = new Float32Array(n);
  interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; grow: number; life: number; age: number; c: V3; a: number; spin: number; vs: number; kind: number }
  let puffs: Puff[] = [];
  let quality = 1;
  let slow = 0;
  let dead = false;
  let vp = new Float32Array(16);
  let eye: V3 = [0, 3, 10];
  let rel: V3 | null = null;
  let insets = { top: 0.1, bottom: 0.1 };
  let onStep: ((near: number) => void) | null = null;

  const noseOf = (i: number, tick: number) => sample(plan.lanes[i].x, tick);
  /** 코끝에서 몸 가운데까지 */
  const NOSE = 1.72;

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2) * quality;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  /** 점들이 모두 화면 안쪽 여백 안에 들어오는 가장 가까운 카메라 자리 */
  function fit(points: V3[], az: number, el: number, tan: [number, number], side: number, least: number) {
    const back: V3 = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    const f: V3 = [-back[0], -back[1], -back[2]];
    const r = norm(cross(f, [0, 1, 0]));
    const u = cross(r, f);
    const tx = (1 - side) * tan[0];
    const tu = (1 - insets.top * 2) * tan[1];
    const td = (1 - insets.bottom * 2) * tan[1];
    let a = -1e9, b = 1e9, c = -1e9, e = 1e9, front = 1e9;
    for (const p of points) {
      const w = dot(p, f), x = dot(p, r), y = dot(p, u);
      a = Math.max(a, x - tx * w);
      b = Math.min(b, x + tx * w);
      c = Math.max(c, y - tu * w);
      e = Math.min(e, y + td * w);
      front = Math.min(front, w);
    }
    const w0 = Math.min((b - a) / (tx * 2), (e - c) / (tu + td), front - least);
    const x0 = (a + b) / 2;
    // 남는 세로는 위로 몰아준다. 빈 잔디보다 관중석이 낫다
    const y0 = mix(c + tu * w0, e - td * w0, 0.8);
    const at: V3 = [0, 1, 2].map((i) => r[i] * x0 + u[i] * y0 + f[i] * w0) as V3;
    return { at, f, r, u };
  }

  function puff(p: Partial<Puff> & { x: number; y: number; z: number }) {
    if (puffs.length > MAX - towers.length - 8) puffs.shift();
    puffs.push({ vx: 0, vy: 0, vz: 0, r: 0.2, grow: 0, life: 1, age: 0, c: [0.4, 0.28, 0.18], a: 0.4, spin: rand() * 6, vs: 0, kind: 0, ...p });
  }

  let drift: V3 = [0, 0, 0];
  let lastShot = '';
  let stretch = 0;
  let shotTime = 0;
  let party = false;

  function render(fr: Frame, names: string[]): Tag[] {
    if (dead || gl.isContextLost()) return [];
    // 느린 기기에서는 해상도를 낮춘다
    slow = mix(slow, fr.dt, 0.04);
    if (slow > 0.026 && quality > 0.55 && fr.time > 1.5) {
      quality *= 0.82;
      slow = 0.012;
    }
    resize();
    const aspect = canvas.width / canvas.height;
    const portrait = ease((1.35 - aspect) / 0.75);
    const { tick, time, dt } = fr;
    const nose = plan.lanes.map((_, i) => noseOf(i, tick));
    const lead = Math.max(...nose);

    // 말의 기분
    for (let i = 0; i < n; i++) {
      const m = mood[i];
      const to = (k: 'stumble' | 'boost' | 'cheer' | 'sad', v: number, speed: number) => {
        m[k] += (v - m[k]) * Math.min(1, dt * speed);
      };
      const hit = (type: string, len: number) => fr.mode === 'run' && plan.effects.some((e) => e.horse === i && e.type === type && tick >= e.tick && tick < e.tick + len);
      to('stumble', hit('stumble', 26) ? 1 : 0, 9);
      to('boost', hit('boost', 60) ? 1 : 0, 6);
      const past = tick > plan.lanes[i].cross;
      to('cheer', past && i === fr.winner ? 1 : 0, 4);
      to('sad', past && i === fr.loser && Math.abs(sample(plan.lanes[i].v, tick)) < 7 ? 1 : 0, 2);
      const stride = sample(plan.lanes[i].stride, tick) + m.quirk;
      const v = sample(plan.lanes[i].v, tick);
      const pose: Mood = { ...m, stride, v, time };
      poseHorse(poses, i * BONES * 4, pose);

      // 발굽이 닿을 때마다 흙이 튄다
      const speed = Math.abs(v);
      if (fr.mode !== 'gate' && speed > 2 && stride > lastStride[i]) {
        for (let k = 0; k < 4; k++) {
          const a = lastStride[i] - FOOTFALLS[k] - 0.12;
          const b = stride - FOOTFALLS[k] - 0.12;
          if (Math.floor(a) === Math.floor(b)) continue;
          const x = nose[i] - NOSE + (k < 2 ? 0.35 : -0.6);
          const z = laneZ(i) + (k % 2 ? 0.14 : -0.14);
          const s = Math.min(1, speed / 18) * (1 + m.boost);
          puff({ x, y: 0.12, z, vx: v * 0.22, vy: 0.5 + rand() * 0.5, vz: (rand() - 0.5) * 0.7, r: 0.16, grow: 1.05 * s, life: 0.8 + rand() * 0.4, c: [0.74, 0.55, 0.39], a: 0.36 * s });
          for (let q = 0; q < (m.boost > 0.4 ? 3 : 1); q++) {
            puff({ x, y: 0.06, z, vx: -1 - rand() * 3 + v * 0.3, vy: 1.6 + rand() * 2.4 * s, vz: (rand() - 0.5) * 2.2, r: 0.014 + rand() * 0.024, life: 0.6, c: [0.36, 0.22, 0.13], a: 1, kind: 1 });
          }
          if (k === 1 || k === 2) onStep?.(s / (1 + Math.abs(nose[i] - lead) * 0.12));
        }
      }
      lastStride[i] = stride;
    }

    // 1등이 들어오는 순간 색종이
    if (!party && lead >= TRACK_M && fr.mode !== 'gate') {
      party = true;
      if (!calm) {
        for (let k = 0; k < 150; k++) {
          const side = k % 2 ? 1 : -1;
          puff({ x: TRACK_M + 0.5, y: gateH + 1 + rand(), z: side > 0 ? nearRail : -farRail, vx: (rand() - 0.2) * 9, vy: 2 + rand() * 5, vz: -side * rand() * 7, r: 0.07 + rand() * 0.06, life: 3 + rand() * 1.6, c: silks[k % n].map((v) => v * 0.8 + 0.12) as V3, a: 1, vs: 5 + rand() * 9, kind: 2 });
        }
      }
    }

    // ─── 카메라 ───
    const tan: [number, number] = [0, mix(0.27, 0.46, portrait)];
    tan[0] = tan[1] * aspect;
    let az: number, el: number;
    const points: V3[] = [];
    const add = (i: number, wide = 0) => {
      const z = laneZ(i);
      for (const x of [nose[i] + 0.35 + wide, nose[i] - NOSE - 1.15 - wide]) {
        for (const y of [0, 2.75]) for (const dz of [-0.4, 0.4]) points.push([x, y, z + dz]);
      }
    };
    let side = mix(0.07, 0.15, portrait);
    if (fr.mode === 'gate') {
      shotTime += dt;
      const t = calm ? 1 : ease(shotTime / 3.2);
      az = mix(mix(1.25, 0.95, portrait), mix(0.75, 0.72, portrait), t);
      el = mix(0.1, mix(0.17, 0.3, portrait), t);
      for (let i = 0; i < n; i++) add(i);
    } else if (fr.mode === 'done') {
      shotTime += dt;
      const t = calm ? 6 : shotTime;
      az = mix(0.75, 0.62, portrait) + Math.sin(t * 0.22) * 0.32;
      el = 0.13;
      side = mix(0.42, 0.12, portrait);
      add(fr.star, 0.1);
    } else {
      shotTime = 0;
      const go = ease(tick / 150);
      const home = ease((lead - (TRACK_M - mix(20, 32, portrait))) / mix(16, 26, portrait));
      // 말들이 길게 늘어지면 앞쪽으로 돌아가서, 벌어진 거리를 깊이로 담는다
      const run = nose.filter((x, i) => x < TRACK_M + 5 || i === fr.star);
      const long = (Math.max(...run) - Math.min(...run)) / (n * gap + 3);
      stretch = mix(stretch, long, 1 - Math.exp(-dt * 1.6));
      const turn = ease((stretch - 0.45) / 1.9);
      az = mix(mix(0.24, 0.62, portrait), mix(0.95, 1.22, portrait), turn);
      az = mix(mix(0.75, 0.72, portrait), az, go);
      el = mix(mix(0.17, 0.3, portrait), mix(mix(0.13, 0.2, portrait), mix(0.17, 0.24, portrait), turn), go);
      for (let i = 0; i < n; i++) if (nose[i] < TRACK_M + 5 || i === fr.star) add(i);
      if (home > 0) {
        const x = mix(lead, TRACK_M + 1.2, home);
        for (const z of [-farRail * 0.7, farRail * 0.7]) points.push([Math.min(x, TRACK_M + 1.2), 0, z]);
      }
    }
    const cam = fit(points, az, el, tan, side, 4);
    const anchor = Math.min(TRACK_M + 6, nose.reduce((p, q) => p + Math.min(q, TRACK_M + 6), 0) / n);
    const want: V3 = [cam.at[0] - anchor, cam.at[1], cam.at[2]];
    // 카메라는 늦지 않게 붙어 다닌다. 담을 말이 바뀌어 자리가 튈 때만 그 차이를 서서히 줄인다
    const shot = `${fr.mode}${nose.map((x) => (x < TRACK_M + 5 ? 1 : 0)).join('')}${insets.top.toFixed(2)}${insets.bottom.toFixed(2)}${canvas.width}`;
    if (shot !== lastShot && rel) drift = [rel[0] - want[0], rel[1] - want[1], rel[2] - want[2]];
    lastShot = shot;
    const fade = Math.exp(-dt * (fr.mode === 'done' ? 1.9 : 3.2));
    drift = [drift[0] * fade, drift[1] * fade, drift[2] * fade];
    rel = [want[0] + drift[0], want[1] + drift[1], want[2] + drift[2]];
    eye = [rel[0] + anchor, Math.max(0.7, rel[1]), rel[2]];
    if (!calm && fr.mode === 'run') {
      const s = Math.min(1, tick / 80) * 0.02;
      eye[1] += Math.sin(time * 7.3) * s;
      eye[2] += Math.sin(time * 5.1) * s;
    }
    const { f, r, u } = cam;
    const near = 0.4;
    const far = 420;
    const A = (far + near) / (near - far);
    const Bz = (2 * far * near) / (near - far);
    const ex = -dot(eye, r), ey = -dot(eye, u), ez = dot(eye, f);
    vp = new Float32Array([
      r[0] / tan[0], u[0] / tan[1], -f[0] * A, f[0],
      r[1] / tan[0], u[1] / tan[1], -f[1] * A, f[1],
      r[2] / tan[0], u[2] / tan[1], -f[2] * A, f[2],
      ex / tan[0], ey / tan[1], ez * A + Bz, -ez,
    ]);

    // ─── 그리기 ───
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.05, 0.06, 0.1, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);

    const start = (p: typeof horseP) => {
      p.use();
      gl.uniformMatrix4fv(p.u('uVP'), false, vp);
      gl.uniform3fv(p.u('uEye'), eye);
    };
    const glide = (i: number): V3 => [nose[i] - NOSE, 0, laneZ(i)];

    start(horseP);
    gl.bindVertexArray(horseV);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, nums.t);
    gl.uniform1i(horseP.u('uTex'), 0);
    gl.uniform1f(horseP.u('uTime'), time);
    gl.uniform3f(horseP.u('uShadow'), 0, 0, 0);
    for (let i = 0; i < n; i++) {
      const [c, point, mane, dapple] = COATS[i % COATS.length];
      gl.uniform4fv(horseP.u('uB'), poses, i * BONES * 4, BONES * 4);
      gl.uniform3fv(horseP.u('uAt'), glide(i));
      gl.uniform3fv(horseP.u('uCoat'), c);
      gl.uniform3fv(horseP.u('uPoint'), point);
      gl.uniform3fv(horseP.u('uMane'), mane);
      gl.uniform3fv(horseP.u('uSilk'), silks[i]);
      const bright = dot(silks[i], [0.3, 0.6, 0.1]);
      gl.uniform3fv(horseP.u('uSilk2'), bright > 0.42 ? [0.03, 0.04, 0.1] : [0.86, 0.85, 0.82]);
      gl.uniform4f(horseP.u('uMark'), BLAZE[i % 12], SOCKS[i % 12], dapple, i % 6);
      gl.uniform1f(horseP.u('uNum'), i);
      gl.uniform1f(horseP.u('uGlow'), mood[i].boost);
      gl.uniform1f(horseP.u('uWind'), Math.min(1.2, Math.abs(sample(plan.lanes[i].v, tick)) / 15));
      gl.drawElements(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_INT, 0);
    }

    start(propP);
    gl.bindVertexArray(fixedV);
    gl.uniform4f(propP.u('uAt'), 0, 0, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, fixedCount);
    if (eye[0] < 60) {
      const open = fr.mode === 'gate' ? 0 : ease(tick / 9) * 1.75;
      gl.bindVertexArray(leafV);
      for (let i = 0; i < n; i++) {
        gl.uniform4f(propP.u('uAt'), doorX + 0.06, 0, laneZ(i) - gap / 2 + 0.05, open);
        gl.drawArrays(gl.TRIANGLES, 0, leafCount);
        gl.uniform4f(propP.u('uAt'), doorX + 0.06, 0, laneZ(i) + gap / 2 - 0.05, Math.PI - open);
        gl.drawArrays(gl.TRIANGLES, 0, leafCount);
      }
    }

    const sign = (tex: WebGLTexture | null, o: V3, x: V3, y: V3, gain: number) => {
      signP.use();
      gl.uniformMatrix4fv(signP.u('uVP'), false, vp);
      gl.uniform3fv(signP.u('uO'), o);
      gl.uniform3fv(signP.u('uX'), x);
      gl.uniform3fv(signP.u('uY'), y);
      gl.uniform1f(signP.u('uGain'), gain);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    gl.bindVertexArray(quadV);
    paintBoard(fr.mode === 'gate' ? t('곧 출발합니다') : fr.mode === 'done' ? t('우승 {0}', names[fr.winner]) : t('선두 {0}', names[nose.indexOf(lead)]));
    sign(board.t, [boardX, 19.6, standZ - 2.55], [12.1, 0, 0], [0, 3.75, 0], 1.05);
    for (let x = standFrom + 15; x < standTo; x += 30) sign(strip.t, [x, 0.82, standZ + 0.24], [15, 0, 0], [0, 0.7, 0], 0.8);
    const midZ = (nearRail - farRail) / 2;
    const halfZ = (farRail + nearRail) / 2 + 0.7;
    sign(banner.t, [TRACK_M + 0.67, gateH + 0.75, midZ], [0, 0, -halfZ], [0, 0.78, 0], 0.9);
    sign(banner.t, [TRACK_M + 0.33, gateH + 0.75, midZ], [0, 0, halfZ], [0, 0.78, 0], 0.9);

    start(groundP);
    gl.uniform2f(groundP.u('uHalf'), farRail + 0.3, nearRail + 0.3);
    gl.uniform1f(groundP.u('uLen'), TRACK_M);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 조명 두 방향의 그림자. 같은 자리가 두 번 어두워지지 않게 스텐실로 막는다
    start(shadowP);
    gl.bindVertexArray(horseV);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.depthMask(false);
    gl.uniform1f(shadowP.u('uTime'), time);
    for (const [pass, light, dark] of [[1, [0.36, 0.78, 0.51], 0.6], [2, [-0.42, 0.62, -0.66], 0.3]] as [number, V3, number][]) {
      gl.stencilFunc(gl.NOTEQUAL, pass, 255);
      gl.uniform3fv(shadowP.u('uShadow'), light);
      gl.uniform1f(shadowP.u('uDark'), dark);
      for (let i = 0; i < n; i++) {
        gl.uniform4fv(shadowP.u('uB'), poses, i * BONES * 4, BONES * 4);
        gl.uniform3fv(shadowP.u('uAt'), glide(i));
        gl.drawElements(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_INT, 0);
      }
    }
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    start(crowdP);
    gl.bindVertexArray(crowdV);
    gl.uniform3fv(crowdP.u('uR'), r);
    gl.uniform1f(crowdP.u('uTime'), calm ? 0 : time);
    gl.uniform1f(crowdP.u('uHype'), fr.mode === 'gate' ? 0.15 : 0.35 + 0.65 * ease(lead / TRACK_M));
    gl.uniform2f(crowdP.u('uFocus'), Math.min(lead, TRACK_M), 0);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, people.length / 4);

    skyP.use();
    gl.bindVertexArray(quadV);
    gl.uniform3fv(skyP.u('uR'), r);
    gl.uniform3fv(skyP.u('uU'), u);
    gl.uniform3fv(skyP.u('uF'), f);
    gl.uniform2f(skyP.u('uTan'), tan[0], tan[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 알갱이
    const step = Math.min(dt, 0.05) * (fr.mode === 'run' ? rateNow : 1);
    puffs = puffs.filter((p) => (p.age += step) < p.life);
    let q = 0;
    const put = (x: number, y: number, z: number, s: number, c: V3, a: number, spin: number, kind: number) => {
      puffData.set([x, y, z, s, c[0], c[1], c[2], a, spin, kind], q * 10);
      q++;
    };
    for (const p of puffs) {
      if (p.kind === 1) p.vy -= 9.8 * step;
      if (p.kind === 2) {
        p.vy += (-1.5 - p.vy) * step * 1.6;
        p.vx *= 1 - step * 0.9;
        p.vz *= 1 - step * 0.9;
      }
      if (p.kind === 0) p.vx *= 1 - step * 2.4;
      p.x += p.vx * step;
      p.y = Math.max(0.03, p.y + p.vy * step);
      p.z += p.vz * step;
      p.spin += p.vs * step;
      p.r += p.grow * step;
      const t = p.age / p.life;
      put(p.x, p.y, p.z, p.r, p.c, p.a * (p.kind === 0 ? (1 - t) ** 1.6 * Math.min(1, t * 9) : Math.min(1, (1 - t) * 4)), p.spin, p.kind);
    }
    for (const t of towers) put(t[0], t[1], t[2], 8.5, [1, 0.86, 0.62], 0.62, 0, 3);
    gl.bindBuffer(gl.ARRAY_BUFFER, puffBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffData, 0, q * 10);
    start(puffP);
    gl.uniform3fv(puffP.u('uR'), r);
    gl.uniform3fv(puffP.u('uU'), u);
    gl.bindVertexArray(puffV);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, q);
    gl.depthMask(true);
    gl.bindVertexArray(null);

    // 이름표 자리: 기수 머리 위
    return nose.map((x, i) => {
      const o = i * BONES * 4 + B.JHEAD * 4;
      const hx = poses[o] * 0.6 - poses[o + 1] * 2.2 + poses[o + 2];
      const hy = poses[o + 1] * 0.6 + poses[o] * 2.2 + poses[o + 3];
      const p: V3 = [x - NOSE + hx, hy + 0.24, laneZ(i)];
      const w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
      const sx = (vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12]) / w;
      const sy = (vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13]) / w;
      return { x: sx * 0.5 + 0.5, y: 0.5 - sy * 0.5, scale: 1 / w, shown: w > 1 && Math.abs(sx) < 1.05 && Math.abs(sy) < 1.05 };
    });
  }

  let rateNow = 1;
  return {
    render,
    /** 알갱이도 느린 화면을 따라 느려진다 */
    setRate: (r: number) => {
      rateNow = r;
    },
    setInsets: (top: number, bottom: number) => {
      insets = { top, bottom };
    },
    onStep: (f: (near: number) => void) => {
      onStep = f;
    },
    dispose: () => {
      dead = true;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
export type Scene = NonNullable<ReturnType<typeof createScene>>;
