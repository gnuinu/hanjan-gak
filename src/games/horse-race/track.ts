import type { RaceResult } from './simulate';

/**
 * 시뮬레이션 로그(0~1 진행률)를 화면에서 달릴 수 있는 궤적으로 옮긴다.
 *
 * 로그는 틱마다 속도가 튀고 결승선에서 뚝 멈춘다. 여기서 매끄럽게 다듬고,
 * 출발 가속과 결승선을 지난 뒤의 감속을 붙인다. 순위는 절대 바뀌지 않는다.
 */

/** 출발선에서 결승선까지(m) */
export const TRACK_M = 110;
/** 출발 가속에 쓰는 틱 */
const LAUNCH = 60;
/** 결승선을 지난 뒤 이어 그리는 틱 */
const RUNOUT = 900;
/** 나란히 들어와도 이만큼은 벌려야 눈으로 순위를 가릴 수 있다 */
const MIN_GAP = 2.4;
const SLOWMO = 0.28;

export interface Lane {
  /** 코끝의 위치(m) */
  x: Float32Array;
  /** 속도(m/s). 뒷걸음이면 음수 */
  v: Float32Array;
  /** 지금까지 디딘 걸음 수. 소수 부분이 걸음걸이의 위상 */
  stride: Float32Array;
  /** 결승선을 지나는 틱 */
  cross: number;
}

export interface RacePlan {
  lanes: Lane[];
  ranking: number[];
  effects: { tick: number; horse: number; type: 'stumble' | 'boost' | 'reverse' }[];
  /** 느린 화면 구간. 승부가 벌어져 있으면 없다 */
  slow: [number, number] | null;
  /** 마지막 말이 들어온 틱 */
  lastCross: number;
  length: number;
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** 한 걸음에 나아가는 거리(m). 전속력의 경주마는 한 걸음이 6m 를 넘는다 */
export function strideLength(v: number): number {
  return 1.9 + 4.6 * smooth(Math.abs(v) / 19);
}

export function sample(a: Float32Array, t: number): number {
  const c = Math.min(a.length - 1, Math.max(0, t));
  const i = Math.floor(c);
  const n = Math.min(a.length - 1, i + 1);
  return a[i] + (a[n] - a[i]) * (c - i);
}

function blur(a: Float32Array, half: number): Float32Array {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    // 양 끝에서는 창을 똑같이 줄여야 출발점이 밀리지 않는다
    const h = Math.min(half, i, a.length - 1 - i);
    let sum = 0;
    for (let k = -h; k <= h; k++) sum += a[i + k];
    out[i] = sum / (h * 2 + 1);
  }
  return out;
}

export function planRace({ events, ranking }: RaceResult, decide: 'first' | 'last'): RacePlan {
  const n = ranking.length;
  const base = events.length + 1;
  const length = base + LAUNCH + RUNOUT;

  const paths = Array.from({ length: n }, (_, h) => {
    const raw = new Float32Array(base + 80);
    let end = -1;
    for (let t = 1; t < raw.length; t++) {
      const p = events[t - 1]?.positions[h];
      if (end < 0 && p !== undefined) {
        raw[t] = p;
        if (p >= 1) end = t;
      } else {
        // 결승선에서 멈추지 않고 평균 속도로 지나간다
        raw[t] = raw[t - 1] + 1 / 400;
      }
    }
    const soft = blur(blur(raw, 8), 8);
    // 멈춘 자세에서 서서히 속도가 붙는다
    const x = new Float32Array(length);
    for (let t = 0; t < length; t++) {
      x[t] = sample(soft, t < LAUNCH ? (t * t) / (LAUNCH * 2) : t - LAUNCH / 2);
    }
    let cross = x.findIndex((p) => p >= 1);
    if (cross > 0) cross = cross - 1 + (1 - x[cross - 1]) / (x[cross] - x[cross - 1]);
    return { x, cross };
  });

  let prev = -Infinity;
  const crosses = new Array<number>(n);
  for (const h of ranking) {
    prev = Math.max(paths[h].cross, prev + MIN_GAP);
    crosses[h] = prev;
  }

  const lanes = paths.map(({ x: p }, h): Lane => {
    const cross = crosses[h];
    const shift = 1 - sample(p, cross);
    const x = new Float32Array(length);
    const at = (t: number) => (sample(p, t) + shift * smooth(t / cross)) * TRACK_M;
    const v0 = at(cross) - at(cross - 1);
    // 늦게 들어온 말일수록 일찍 멈춘다. 꼴찌는 결승선 바로 앞에 혼자 남는다
    const last = ranking.indexOf(h) === n - 1;
    const run = last ? 13 : 24 + ((h * 7) % 5) * 2.2;
    for (let t = 0; t < length; t++) {
      x[t] = t <= cross ? at(t) : TRACK_M + run * (1 - Math.exp((-(t - cross) * v0) / run));
    }
    const v = new Float32Array(length);
    const stride = new Float32Array(length);
    for (let t = 1; t < length; t++) {
      v[t] = (x[t] - x[t - 1]) * 60;
      stride[t] = stride[t - 1] + v[t] / 60 / strideLength(v[t]);
    }
    return { x, v: blur(v, 3), stride, cross };
  });

  const [a, b] = (decide === 'last' ? ranking.slice(-2) : ranking.slice(0, 2)).map((h) => crosses[h]);
  return {
    lanes,
    ranking,
    effects: events.flatMap((e) => (e.effect ? [{ ...e.effect, tick: e.tick + LAUNCH / 2 }] : [])),
    slow: b - a <= 34 ? [a - 14, b + 5] : null,
    lastCross: crosses[ranking[n - 1]],
    length,
  };
}

/** 지금 틱에서의 재생 속도. 승부가 갈리는 순간에만 느려진다 */
export function playRate(plan: RacePlan, tick: number): number {
  if (!plan.slow) return 1;
  const [from, to] = plan.slow;
  const k = smooth((tick - from + 10) / 10) * (1 - smooth((tick - to) / 14));
  return 1 + (SLOWMO - 1) * k;
}
