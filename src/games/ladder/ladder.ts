import { shuffle } from '../../domain/rng';

/** 가로줄 하나. gap 번째 세로줄과 그 오른쪽 세로줄을 row 높이에서 잇는다. */
export interface Rung {
  row: number;
  gap: number;
}
export type Point = [col: number, row: number];

/** 가로줄이 놓일 수 있는 높이의 수. 화면이 길어도 줄 사이가 손가락보다 좁아지지 않을 만큼만 둔다. */
export const ROWS = 11;
/** 세로줄 사이마다 적어도 이만큼은 긋는다. 하나뿐이면 옆 사람과 자리만 바뀌고 끝난다. */
const MIN_PER_GAP = 2;

/** 같은 높이에서 옆 칸과 이어지면 어느 쪽으로 갈지 정할 수 없으므로 막는다. */
export const canAdd = (rungs: readonly Rung[], row: number, gap: number) =>
  !rungs.some((r) => r.row === row && Math.abs(r.gap - gap) <= 1);

export function makeRungs(poles: number, rand: () => number): Rung[] {
  const out: Rung[] = [];
  const gaps = Array.from({ length: poles - 1 }, (_, i) => i);
  const rows = Array.from({ length: ROWS }, (_, i) => i);
  // 먼저 모든 사이에 최소한을 채우고, 남는 자리에는 드문드문 더 긋는다
  for (let k = 0; k < MIN_PER_GAP; k++)
    for (const gap of shuffle(gaps, rand)) {
      const row = shuffle(rows, rand).find((r) => canAdd(out, r, gap));
      if (row !== undefined) out.push({ row, gap });
    }
  for (const row of rows) for (const gap of shuffle(gaps, rand)) if (rand() < 0.42 && canAdd(out, row, gap)) out.push({ row, gap });
  return out;
}

/** start 번째 줄에서 내려간 길. 꺾이는 점을 차례로 담고, 마지막 점의 col 이 도착한 자리다. */
export function walk(rungs: readonly Rung[], start: number): Point[] {
  let col = start;
  const path: Point[] = [[col, -1]];
  for (let row = 0; row < ROWS; row++) {
    const right = rungs.some((r) => r.row === row && r.gap === col);
    const left = rungs.some((r) => r.row === row && r.gap === col - 1);
    if (!right && !left) continue;
    path.push([col, row]);
    col += right ? 1 : -1;
    path.push([col, row]);
  }
  path.push([col, ROWS]);
  return path;
}

export const landing = (rungs: readonly Rung[], start: number) => walk(rungs, start).at(-1)![0];

/** 벌칙이 숨은 자리. 줄을 긋기 전에 정해지고 끝날 때까지 가려 둔다. */
export const hideTraps = (poles: number, count: number, rand: () => number) =>
  new Set(shuffle(Array.from({ length: poles }, (_, i) => i), rand).slice(0, count));
