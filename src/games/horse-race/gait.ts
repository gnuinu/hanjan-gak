/**
 * 말과 기수의 뼈대, 그리고 갤럽.
 *
 * 말은 옆에서 본 평면 안에서만 관절을 접는다. 그래서 뼈 하나의 움직임이
 * (cos, sin, 이동 x, 이동 y) 네 숫자면 되고, 셰이더에 vec4 하나로 넘긴다.
 *
 * 좌표는 미터. +x 가 앞, +y 가 위, 발굽 바닥이 y=0. 서 있는 자세가 기준이다.
 */

export const B = {
  BODY: 0, PELVIS: 1, NECK: 2, NECK2: 3, HEAD: 4, TAIL1: 5, TAIL2: 6, TAIL3: 7,
  // 다리마다 뼈 네 개. 순서는 위에서 아래로
  FORE_L: 8, FORE_R: 12, HIND_L: 16, HIND_R: 20,
  JHIP: 24, JTORSO: 25, JHEAD: 26, JARM_L: 27, JARM_R: 28,
} as const;
export const BONES = 29;

type P = readonly [number, number];

/** 서 있는 자세의 관절 자리 */
export const J = {
  body: [0, 1.2], pelvis: [-0.3, 1.36],
  neck: [0.52, 1.36], neck2: [0.82, 1.62], poll: [1.1, 1.88],
  tail1: [-0.8, 1.44], tail2: [-0.95, 1.34], tail3: [-1.02, 1.08],
  shoulder: [0.5, 1.24], elbow: [0.42, 0.98], knee: [0.46, 0.54], foreFetlock: [0.45, 0.21], foreHoof: [0.52, 0.05],
  hip: [-0.5, 1.28], stifle: [-0.37, 0.97], hock: [-0.7, 0.56], hindFetlock: [-0.66, 0.22], hindHoof: [-0.58, 0.05],
  jhip: [-0.02, 1.8], jshoulder: [0.42, 1.98], jneck: [0.48, 2.04], hand: [0.78, 1.72], stirrup: [0.36, 1.46],
} satisfies Record<string, P>;

const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sat = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => {
  const c = sat(v);
  return c * c * (3 - 2 * c);
};
const angle = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const dist = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** 습보의 발 딛는 순서. 뒷발 둘, 앞발 둘, 그리고 네 발이 모두 뜬다 */
const FALL = [0.3, 0.44, 0.0, 0.13]; // 앞 왼, 앞 오른, 뒤 왼, 뒤 오른
/** 발굽이 땅에 닿는 순간의 위상. 흙먼지와 발소리가 쓴다 */
export const FOOTFALLS: readonly number[] = FALL;

export interface Mood {
  /** 걸음 위상 */
  stride: number;
  /** m/s */
  v: number;
  /** 실제 시간(초). 숨쉬기와 꼬리에 쓴다 */
  time: number;
  /** 0~1 */
  stumble: number;
  boost: number;
  cheer: number;
  sad: number;
  /** 말마다 다른 버릇 */
  quirk: number;
}

export function poseHorse(out: Float32Array, at: number, m: Mood) {
  const set = (bone: number, joint: P, a: number, to: P) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const o = at + bone * 4;
    out[o] = c;
    out[o + 1] = s;
    out[o + 2] = to[0] - (c * joint[0] - s * joint[1]);
    out[o + 3] = to[1] - (s * joint[0] + c * joint[1]);
  };
  const move = (bone: number, p: P): P => {
    const o = at + bone * 4;
    return [out[o] * p[0] - out[o + 1] * p[1] + out[o + 2], out[o + 1] * p[0] + out[o] * p[1] + out[o + 3]];
  };

  const speed = Math.abs(m.v);
  const run = ease(speed / 5);
  const full = ease(speed / 17);
  const ph = ((m.stride % 1) + 1) % 1;
  const wave = (shift: number) => Math.sin((ph - shift) * TAU);
  const breath = Math.sin(m.time * 1.7 + m.quirk * 9) * (1 - run);

  // 몸통. 네 발이 뜬 순간 가장 높고, 뒷발이 찰 때 앞이 들리고 앞발이 받을 때 뒤가 들린다
  const bob = run * (mix(0.02, 0.055, full) * wave(0.55) - 0.075 * full) + breath * 0.004;
  const pitch = run * (0.075 * wave(0.86)) - m.stumble * 0.2 + m.cheer * 0.02;
  set(B.BODY, J.body, pitch, [J.body[0], J.body[1] + bob - m.stumble * 0.1]);

  // 허리. 뜬 동안 뒷다리를 몸 아래로 끌어모으고, 찰 때 쭉 편다
  set(B.PELVIS, J.pelvis, pitch + run * 0.13 * wave(0.7) + run * 0.03, move(B.BODY, J.pelvis));

  const reach = m.boost * 0.12;
  const neck = pitch - run * (0.3 + 0.12 * full + reach) + run * 0.09 * wave(0.25) - m.stumble * 0.3 - m.sad * 0.42 + breath * 0.02 + m.cheer * 0.06;
  set(B.NECK, J.neck, neck, move(B.BODY, J.neck));
  const neck2 = neck - run * 0.06 + run * 0.05 * wave(0.32) - m.sad * 0.18;
  set(B.NECK2, J.neck2, neck2, move(B.NECK, J.neck2));
  const nod = (1 - run) * 0.05 * Math.sin(m.time * 0.9 + m.quirk * 20);
  set(B.HEAD, J.poll, neck2 + run * (0.42 + reach) - run * 0.07 * wave(0.4) + m.sad * 0.32 + nod, move(B.NECK2, J.poll));

  const flick = Math.sin(m.time * 2.1 + m.quirk * 13) * (1 - run) * 0.12;
  const stream = run * 0.55 + full * 0.3;
  set(B.TAIL1, J.tail1, pitch - stream + run * 0.1 * wave(0.1) + flick * 0.5, move(B.PELVIS, J.tail1));
  set(B.TAIL2, J.tail2, pitch - stream * 1.35 + run * 0.16 * wave(0.28) + flick, move(B.TAIL1, J.tail2));
  set(B.TAIL3, J.tail3, pitch - stream * 1.5 + run * 0.24 * wave(0.46) + flick * 1.6, move(B.TAIL2, J.tail3));

  const L = 1.9 + 4.6 * ease(speed / 19);
  const sweep = Math.min(1.02, 0.42 * L);
  const duty = Math.max(0.2, sweep / L);

  for (let leg = 0; leg < 4; leg++) {
    const fore = leg < 2;
    const first = [B.FORE_L, B.FORE_R, B.HIND_L, B.HIND_R][leg];
    const hoofRest: P = fore ? J.foreHoof : J.hindHoof;
    const fetRest: P = fore ? J.foreFetlock : J.hindFetlock;

    const u = (((ph - FALL[leg]) % 1) + 1) % 1;
    const mid = hoofRest[0] + (fore ? 0.02 : 0.16) * run;
    let hx: number;
    let hy: number;
    let toe: number; // 발목 꺾임. 음수면 발굽이 뒤로 접힌다
    if (u < duty) {
      const s = u / duty;
      hx = mid + sweep * (0.5 - s);
      hy = 0;
      toe = mix(0.12, -0.6, s * s);
    } else {
      const s = (u - duty) / (1 - duty);
      const back = mid - sweep / 2;
      const front = mid + sweep / 2;
      // 발을 뗀 뒤 뒤로 조금 더 밀렸다가, 앞으로 뻗은 뒤 끌어당기며 내린다
      const s2 = s * s;
      const s3 = s2 * s;
      const m0 = -sweep * 1.25;
      hx = (2 * s3 - 3 * s2 + 1) * back + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * front + (s3 - s2) * m0;
      hy = Math.sin(Math.PI * Math.pow(s, fore ? 0.85 : 0.75)) * mix(0.16, fore ? 0.46 : 0.38, full);
      toe = mix(-0.6, 0.12, s) - Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 1.2) * (fore ? 1.55 : 1.0);
    }
    if (m.stumble > 0 && fore) {
      hx -= m.stumble * 0.32;
      hy = Math.max(hy, m.stumble * 0.2);
      toe -= m.stumble * 0.8;
    }
    // 쉴 때 한쪽 뒷발을 까딱인다
    const rest = !fore && (leg === 2) === m.quirk > 0.5 ? 1 - run : 0;
    hx = mix(hoofRest[0], hx, run) + rest * 0.05;
    hy = mix(0, hy, run) + rest * 0.03;
    toe = mix(0, toe, run) - rest * 0.5;

    // 위쪽 마디는 발이 가는 쪽으로 먼저 기운다
    const lean = (hx - hoofRest[0]) * run;
    const top: P = fore ? J.shoulder : J.hip;
    const second: P = fore ? J.elbow : J.stifle;
    const third: P = fore ? J.knee : J.hock;
    const parent = fore ? B.BODY : B.PELVIS;
    const upper = pitch * 0.5 + (fore ? lean * 0.62 : lean * 0.72 + hy * 0.5);
    set(first, top, upper, move(parent, top));

    const a = move(first, second);
    const pastern = angle(fetRest, hoofRest) + toe;
    const pl = dist(fetRest, hoofRest);
    let fx = hx - Math.cos(pastern) * pl;
    let fy = hy + hoofRest[1] - Math.sin(pastern) * pl;
    const l1 = dist(second, third);
    const l2 = dist(third, fetRest);
    let d = Math.hypot(fx - a[0], fy - a[1]);
    const far = (l1 + l2) * 0.998;
    if (d > far) {
      fx = a[0] + ((fx - a[0]) * far) / d;
      fy = a[1] + ((fy - a[1]) * far) / d;
      d = far;
    }
    const near = Math.abs(l1 - l2) + 0.04;
    d = Math.max(d, near);
    const open = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    // 앞다리는 무릎이 앞으로, 뒷다리는 비절이 뒤로 꺾인다
    const dir = Math.atan2(fy - a[1], fx - a[0]) + (fore ? open : -open);
    const k: P = [a[0] + Math.cos(dir) * l1, a[1] + Math.sin(dir) * l1];
    set(first + 1, second, dir - angle(second, third), a);
    set(first + 2, third, Math.atan2(fy - k[1], fx - k[0]) - angle(third, fetRest), k);
    set(first + 3, fetRest, pastern - angle(fetRest, hoofRest), move(first + 2, fetRest));
  }

  // 기수. 말 등이 오르내려도 머리 높이는 거의 그대로인 게 진짜 기수다
  const up = m.cheer;
  const hip: P = move(B.BODY, J.jhip);
  const push = run * 0.035 * wave(0.05) * (1 + m.boost);
  const seat: P = [hip[0] + push + up * 0.1, hip[1] - bob * 0.8 - pitch * 0.1 + up * 0.14 - m.sad * 0.1 - (1 - run) * 0.05];
  const back = run * 0.05 * wave(0.15) - m.boost * 0.1 + up * 0.75 + (1 - run) * 0.22 * (1 - m.sad) - m.sad * 0.12 - m.stumble * 0.25;
  const thigh = Math.atan2(J.stirrup[1] - J.jhip[1], J.stirrup[0] - J.jhip[0]);
  const foot = move(B.BODY, J.stirrup);
  set(B.JHIP, J.jhip, Math.atan2(foot[1] - seat[1], foot[0] - seat[0]) - thigh, seat);
  set(B.JTORSO, J.jhip, back, seat);
  set(B.JHEAD, J.jneck, back * 0.35 + 0.05 - m.sad * 0.75 + up * 0.1, move(B.JTORSO, J.jneck));
  const sh = move(B.JTORSO, J.jshoulder);
  const hand = move(B.NECK, J.hand);
  const hold = angle(sh, hand) - angle(J.jshoulder, J.hand);
  set(B.JARM_L, J.jshoulder, hold, sh);
  // 이긴 기수는 한 팔을 번쩍 든다
  const pump = 1.75 + Math.sin(m.time * 9) * 0.22;
  set(B.JARM_R, J.jshoulder, mix(hold, pump, up), sh);
}
