import { FIELD_H, courseAt, generateCourse, type CourseSlice } from './course';
export { FIELD_H } from './course';
import { mulberry32, shuffle } from '../../domain/rng';

/**
 * 깔때기. 사람마다 공 하나씩 위에서 떨어뜨리고, 좁아지는 벽과 장애물(페그)을
 * 지나며 순서가 뒤섞인다. 출구를 마지막으로 빠져나온 공이 걸린다.
 *
 * 좌표는 가로를 1 로 정규화. x 는 0(왼쪽)~1(오른쪽), y 는 0(위)~FIELD_H(아래).
 * 경마와 마찬가지로 전체를 먼저 계산하고 UI 는 그 로그를 재생만 한다.
 */

export interface Peg {
  bumper?: boolean; // 충돌하면 공을 튕겨내는 범퍼
  x: number; // 진동의 중심
  y: number;
  r: number;
  amp: number; // 좌우 진폭 (0 이면 고정 페그)
  speed: number;
  phase: number;
}

export interface FunnelFrame {
  balls: { x: number; y: number }[];
  hits: number[]; // 이번 틱에 부딪힌 페그 인덱스
}

export interface FunnelResult {
  course: CourseSlice[];
  pegs: Peg[];
  frames: FunnelFrame[];
  /** 먼저 빠져나온 순. 마지막 항목이 걸린 사람 */
  ranking: number[];
  /** 공별 탈출 프레임. 전원 탈출 후 반환 */
  exitAt: number[];
}

export const BALL_R = 0.03;
const GRAVITY = 0.00026;
const MAX_V = 0.023;
const WALL_BOUNCE = 0.5;
const PEG_BOUNCE = 0.52;
const BUMPER_KICK = 0.0105; // 범퍼는 부딪힌 세기와 상관없이 이만큼은 튕겨낸다
const HEARD = 0.0012; // 이보다 살살 닿은 건 부딪혔다고 치지 않는다 (굴러가는 중)
const SUB = 2; // 한 틱을 나눠 계산하는 횟수. 빠른 공이 페그를 뚫고 지나가지 않게
const STALL_FROM = 450; // 이 틱을 넘기면 서서히 재촉한다
const TAIL_FRAMES = 14; // 마지막 탈출 후 여운

// 오래 머문 공도 결승선을 통과하도록 후반에는 장애물을 서서히 접는다.
export function pegScaleAt(tick: number): number {
  return Math.min(1, Math.max(0, (STALL_FROM + 48 - tick) / 48));
}

/** 페그는 좌우로 흔들린다. UI 도 같은 함수로 그려야 위치가 맞는다 */
export function pegXAt(peg: Peg, tick: number): number {
  if (peg.amp === 0) return peg.x;
  return peg.x + peg.amp * Math.sin(tick * peg.speed + peg.phase);
}

const PEG_R_MAX = 0.028;
const PEG_AMP_MAX = 0.055;
// 페그를 벽에서 이만큼 떨어뜨린다. 벽과 페그 사이 틈이 공 지름보다 좁으면
// 공이 거기 끼어서 판이 멈춘다. 여유를 두고 계산한 값:
//   틈 = INSET/2 - 페그반지름 - 진폭 >= 공지름(0.06)
const PEG_INSET = 2 * (PEG_R_MAX + PEG_AMP_MAX + 2 * BALL_R);

function buildPegs(course: CourseSlice[], rand: () => number): Peg[] {
  const pegs: Peg[] = [];
  const rows = 8;
  for (let r = 0; r < rows; r++) {
    // 0.72 아래로는 두지 않는다. 목이 좁아져서 페그가 출구를 막는다.
    const y = (0.16 + (0.56 * r) / (rows - 1)) * FIELD_H;
    const { halfWidth: hw } = courseAt(course, y);
    const count = Math.max(1, Math.round(hw * 8));
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const moving = r % 3 === 1 || rand() < 0.45;
      const pegY = y + (rand() - 0.5) * 0.025 * FIELD_H;
      const { center, halfWidth } = courseAt(course, pegY);
      const span = Math.max(0, 2 * halfWidth - PEG_INSET);
      pegs.push({
        bumper: r === 2 || r === 5,
        x: center - span / 2 + span * t,
        y: pegY,
        r: 0.02 + rand() * (PEG_R_MAX - 0.02),
        amp: moving ? 0.025 + rand() * (PEG_AMP_MAX - 0.025) : 0,
        speed: 0.035 + rand() * 0.035,
        phase: rand() * Math.PI * 2,
      });
    }
  }
  return pegs;
}

export function simulateFunnel(playerCount: number, seed: number): FunnelResult {
  const n = Math.max(2, playerCount);
  const rand = mulberry32(seed);
  const course = generateCourse(rand);
  const exit = course[course.length - 1];
  const pegs = buildPegs(course, rand);

  const x = new Array<number>(n);
  const y = new Array<number>(n);
  const vx = new Array<number>(n);
  const vy = new Array<number>(n);
  const exitAt = new Array<number>(n).fill(-1);

  // 입구에 나란히 세우되 살짝 어긋나게. 완전히 같은 높이면 초반이 밋밋하다.
  //
  // 출발 슬롯은 물리적으로 유불리가 다르다(가운데가 출구에 가깝다). 슬롯을
  // 사람에게 무작위로 배정해서 그 유불리가 특정 사람에게 붙지 않게 한다.
  // 이게 없으면 6인 기준으로 걸릴 확률이 사람마다 3배 넘게 벌어진다.
  const slotOf = shuffle(
    Array.from({ length: n }, (_, i) => i),
    rand,
  );
  const hw0 = course[0].halfWidth;
  const usable = (hw0 - BALL_R) * 2;
  for (let i = 0; i < n; i++) {
    const slot = slotOf[i];
    const t = n === 1 ? 0.5 : slot / (n - 1);
    x[i] = course[0].center - usable / 2 + usable * t + (rand() - 0.5) * 0.02;
    y[i] = (-0.02 - (slot % 3) * 0.05) * FIELD_H;
    vx[i] = (rand() - 0.5) * 0.004;
    vy[i] = 0;
  }

  const frames: FunnelFrame[] = [];
  const stallTicks = new Array<number>(n).fill(0);
  const prevY = y.slice();
  const crossingTime = new Array<number>(n);
  let finished = 0;
  let lastExitFrame = -1;

  for (let tick = 0; ; tick++) {
    const hits: number[] = [];
    const pegScale = pegScaleAt(tick);

    // 드물게 공들이 서로 맞물려 안 내려가는 판이 생긴다. 오래 끌수록
    // 중력과 흔들림을 키워서 반드시 흘려보낸다. 판이 20초씩 가면 안 된다.
    const urgency = Math.max(0, tick - STALL_FROM) / 600;
    const gravity = GRAVITY * (1 + urgency * 2);
    const cap = MAX_V * (1 + urgency);

    for (let i = 0; i < n; i++) {
      for (let sub = 0; sub < SUB && exitAt[i] < 0; sub++) {
        const time = tick + (sub + 1) / SUB;
        vy[i] += gravity / SUB;
        const speed = Math.hypot(vx[i], vy[i]);
        if (speed > cap) {
          vx[i] *= cap / speed;
          vy[i] *= cap / speed;
        }
        x[i] += vx[i] / SUB;
        const fromY = y[i];
        y[i] += vy[i] / SUB;

        // 빠져나온 공은 출구에 세워둔다. 그 뒤의 낙하는 화면 쪽(drop.ts)이 맡는다.
        if (y[i] >= FIELD_H + BALL_R) {
          const step = y[i] - fromY;
          crossingTime[i] = time - (step > 0 ? (y[i] - FIELD_H - BALL_R) / step / SUB : 0);
          y[i] = FIELD_H + BALL_R;
          x[i] = exit.center;
          vx[i] = 0;
          vy[i] = 0;
          exitAt[i] = frames.length;
          finished++;
          lastExitFrame = tick;
          break;
        }

        // 깔때기 벽. 벽이 기울어진 만큼 비스듬히 튕긴다
        const { center, halfWidth } = courseAt(course, y[i]);
        const ahead = courseAt(course, y[i] + 0.01);
        for (const side of [-1, 1]) {
          const wall = center + side * (halfWidth - BALL_R);
          if ((x[i] - wall) * side <= 0) continue;
          x[i] = wall;
          const lean = (ahead.center + side * ahead.halfWidth - center - side * halfWidth) / 0.01;
          const l = Math.hypot(1, lean);
          const nx = -side / l;
          const ny = (side * lean) / l;
          const dot = vx[i] * nx + vy[i] * ny;
          if (dot < 0) {
            vx[i] -= (1 + WALL_BOUNCE) * dot * nx;
            vy[i] -= (1 + WALL_BOUNCE) * dot * ny;
          }
        }

        for (let p = 0; pegScale > 0 && p < pegs.length; p++) {
          const peg = pegs[p];
          const px = pegXAt(peg, time);
          const dx = x[i] - px;
          const dy = y[i] - peg.y;
          const d = Math.hypot(dx, dy);
          const minD = peg.r * pegScale + BALL_R;
          if (d >= minD || d === 0) continue;

          const nx = dx / d;
          const ny = dy / d;
          x[i] = px + nx * minD;
          y[i] = peg.y + ny * minD;

          const pegVx = (px - pegXAt(peg, time - 0.1)) * 10;
          const dot = (vx[i] - pegVx) * nx + vy[i] * ny;
          if (dot >= 0) continue;
          const out = peg.bumper ? Math.max(BUMPER_KICK, -dot * PEG_BOUNCE) : -dot * PEG_BOUNCE;
          vx[i] += (out - dot) * nx;
          vy[i] += (out - dot) * ny;
          // 순서가 뒤집히는 힘. 페그 꼭대기에 정통으로 떨어질수록 어디로 튈지 모른다
          const top = Math.max(0, -ny) ** 4;
          vx[i] += (rand() < 0.5 ? -1 : 1) * (0.0006 + rand() * 0.0034) * top;
          if (peg.bumper || -dot > HEARD) hits.push(p);
        }
      }
      if (exitAt[i] >= 0) continue;
      // 미세 진동. 벽이나 다른 공에 끼어 굳어버리는 걸 막는다.
      vx[i] += (rand() - 0.5) * (0.0004 + urgency * 0.004);
    }

    // 공끼리 밀어내기. 출구가 좁아 줄이 서고, 거기서 순위가 또 바뀐다.
    for (let i = 0; i < n; i++) {
      if (exitAt[i] >= 0) continue;
      for (let j = i + 1; j < n; j++) {
        if (exitAt[j] >= 0) continue;
        const dx = x[j] - x[i];
        const dy = y[j] - y[i];
        const d = Math.hypot(dx, dy);
        const minD = BALL_R * 2;
        if (d >= minD || d === 0) continue;

        const nx = dx / d;
        const ny = dy / d;
        const push = (minD - d) / 2;
        x[i] -= nx * push;
        y[i] -= ny * push;
        x[j] += nx * push;
        y[j] += ny * push;

        const rel = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny;
        if (rel < 0) {
          const imp = rel * 0.5;
          vx[i] += imp * nx;
          vy[i] += imp * ny;
          vx[j] -= imp * nx;
          vy[j] -= imp * ny;
        }
      }
    }

    // 안전장치: 그래도 어딘가에 낀 공은 가운데로 밀어 흘려보낸다.
    // 깔때기 한가운데는 언제나 열려 있으므로 거기로 보내면 반드시 빠져나간다.
    for (let i = 0; i < n; i++) {
      if (exitAt[i] >= 0) continue;
      // 장애물이 전부 접힌 뒤에는 남은 공을 출구로 흘려보낸다.
      if (pegScale === 0) {
        y[i] = Math.max(y[i], prevY[i] + 0.011 * FIELD_H);
        const { center, halfWidth } = courseAt(course, y[i]);
        x[i] = Math.max(center - halfWidth + BALL_R, Math.min(center + halfWidth - BALL_R, x[i]));
        vy[i] = Math.max(vy[i], 0.011 * FIELD_H);
      }
      if (y[i] - prevY[i] < 0.0004 * FIELD_H) stallTicks[i] += 1;
      else stallTicks[i] = 0;
      prevY[i] = y[i];

      if (stallTicks[i] > 45) {
        vy[i] += 0.004 * FIELD_H;
        vx[i] += (courseAt(course, y[i]).center - x[i]) * 0.03;
        stallTicks[i] = 20;
      }
    }

    frames.push({
      balls: Array.from({ length: n }, (_, i) => ({ x: x[i], y: y[i] })),
      hits,
    });

    if (finished === n && frames.length - lastExitFrame >= TAIL_FRAMES) break;
  }

  // 같은 프레임 안에서도 결승선을 통과한 시점으로 판정한다.
  const ranking = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => crossingTime[a] - crossingTime[b] || slotOf[a] - slotOf[b],
  );

  return { course, pegs, frames, ranking, exitAt };
}
