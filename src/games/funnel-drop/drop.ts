import type { V3 } from '../../gl/math';
import { BALL_R, FIELD_H, type FunnelResult } from './simulate';

/**
 * 출구를 빠져나온 다음의 움직임. 계산된 순위는 그대로 두고 눈에 보이는 낙하만 만든다.
 *
 * 비스듬한 판 아래에 벌칙잔이 하나 있고 그 위를 놋쇠 뚜껑이 덮고 있다.
 * 앞서 나온 공은 뚜껑에 부딪혀 옆 받침대로 튕겨 가 줄을 서고,
 * 한 명만 남으면 뚜껑이 열려서 마지막 공은 잔에 빠진다.
 */

/** 판의 기울기. 판 위 좌표 (x, 높이 h, 위에서부터 s) 를 세상 좌표로 옮긴다 */
export const TILT = (32 * Math.PI) / 180;
export const LIFT = FIELD_H * Math.sin(TILT) + 0.2;
export const onBoard = (x: number, h: number, s: number): V3 => [
  x - 0.5,
  LIFT + h * Math.cos(TILT) - s * Math.sin(TILT),
  h * Math.sin(TILT) + s * Math.cos(TILT),
];

export const GLASS = { r: 0.066, h: 0.15, fill: 0.092, z: onBoard(0, 0, FIELD_H)[2] + 0.115 };
export const TRAY = { from: -0.12, to: 1.12, floor: 0.022 };
const LID_Y = GLASS.h + 0.012 + BALL_R;
const REST = 0.066; // 받침대에서 공 하나가 차지하는 폭
const CLEAR = 0.115; // 잔 한가운데서 첫 공까지

const FALL = 0.15;
const HOP = 0.34;
export const LID_OPEN = 0.16;

/** 받침대에서 들어온 순서대로 설 자리. 양 끝부터 채워서 뒤에 온 공이 앞 공을 넘지 않는다 */
export function restSpots(cx: number, count: number): number[] {
  const left: number[] = [];
  const right: number[] = [];
  for (let x = cx - CLEAR; x - BALL_R >= TRAY.from; x -= REST) left.unshift(x);
  for (let x = cx + CLEAR; x + BALL_R <= TRAY.to; x += REST) right.unshift(x);
  // 다 안 쓰는 판에서는 잔 가까이로 당긴다
  while (left.length + right.length > count) (left.length >= right.length ? left : right).shift();
  const spots: number[] = [];
  while (spots.length < count) {
    const side = spots.length % 2 === 0 ? left : right;
    spots.push((side.length ? side : side === left ? right : left).shift()!);
  }
  return spots;
}

export interface DropPlan {
  loser: number;
  cx: number;
  /** 공별로 출구를 나와 떨어지기 시작하는 프레임 */
  from: number[];
  spot: number[];
  /** 뚜껑이 열리기 시작하는 프레임. 공이 둘일 때도 앞 공이 튕긴 다음이다 */
  open: number;
  /** 마지막 공이 술에 닿는 프레임 */
  splash: number;
}

export function planDrop(sim: Pick<FunnelResult, 'ranking' | 'exitAt' | 'course'>): DropPlan {
  const n = sim.ranking.length;
  const loser = sim.ranking[n - 1];
  const cx = sim.course[sim.course.length - 1].center;
  const spots = restSpots(cx, n - 1);
  const spot = new Array<number>(n).fill(cx);
  sim.ranking.slice(0, -1).forEach((i, k) => {
    spot[i] = spots[k];
  });
  const from = sim.exitAt.slice();
  const open = from[sim.ranking[n - 2]] + FALL * 60;
  // 바로 뒤따라 나와도 뚜껑이 열릴 때까지는 출구 턱에 걸려 있는다
  from[loser] = Math.max(from[loser], open + LID_OPEN * 30);
  return { loser, cx, from, spot, open, splash: from[loser] + 0.24 * 60 };
}

const arc = (a: V3, b: V3, t: number, up: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 4 * up * t * (1 - t), a[2] + (b[2] - a[2]) * t];

/** 출구를 나온 공의 세상 좌표. frame 은 재생 위치 */
export function dropAt(plan: DropPlan, ball: number, frame: number): V3 {
  const t = Math.max(0, frame - plan.from[ball]) / 60;
  const start = onBoard(plan.cx, BALL_R, FIELD_H + BALL_R);
  if (ball === plan.loser) {
    const surface: V3 = [plan.cx - 0.5, GLASS.fill, GLASS.z];
    if (t < 0.24) {
      const k = t / 0.24;
      return [start[0], start[1] + (surface[1] - start[1]) * k * k, start[2] + (surface[2] - start[2]) * Math.min(1, k * 1.25)];
    }
    // 술 속에서는 천천히 가라앉으며 흔들린다
    const s = t - 0.24;
    const sink = 1 - Math.exp(-s * 4.5);
    const floor = BALL_R + 0.02;
    return [surface[0] + Math.sin(s * 7) * 0.012 * Math.exp(-s * 2.2), surface[1] + (floor - surface[1]) * sink, surface[2]];
  }
  const lid: V3 = [plan.cx - 0.5, LID_Y, GLASS.z];
  if (t < FALL) {
    const k = t / FALL;
    return [start[0], start[1] + (lid[1] - start[1]) * k * k, start[2] + (lid[2] - start[2]) * k];
  }
  const goal: V3 = [plan.spot[ball] - 0.5, TRAY.floor + BALL_R, GLASS.z];
  const land = 0.55;
  const mid: V3 = [lid[0] + (goal[0] - lid[0]) * land, goal[1], goal[2]];
  // 가까운 자리로 갈 때는 잔을 넘어야 하니 바로 옆이라도 충분히 옆으로 튄다
  const near = Math.abs(goal[0] - lid[0]);
  if (near * land < CLEAR) mid[0] = lid[0] + Math.sign(goal[0] - lid[0]) * Math.min(near, CLEAR);
  if (t < FALL + HOP) return arc(lid, mid, (t - FALL) / HOP, 0.13);
  const r = t - FALL - HOP;
  const roll = 1 - Math.exp(-r * 4.2);
  const bounce = r < 0.18 ? 4 * 0.022 * (r / 0.18) * (1 - r / 0.18) : r < 0.28 ? 4 * 0.006 * ((r - 0.18) / 0.1) * (1 - (r - 0.18) / 0.1) : 0;
  return [mid[0] + (goal[0] - mid[0]) * roll, goal[1] + bounce, goal[2]];
}

/** 뚜껑이 열린 정도 0~1 */
export const lidAt = (plan: DropPlan, frame: number) => Math.min(1, Math.max(0, (frame - plan.open) / (LID_OPEN * 60)));
