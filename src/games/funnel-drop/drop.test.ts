import { describe, expect, it } from 'vitest';
import { dropAt, GLASS, lidAt, planDrop, restSpots, TRAY } from './drop';
import { BALL_R, simulateFunnel } from './simulate';

const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('출구를 나온 공', () => {
  it('열두 명이어도 받침대 자리가 겹치지 않고 잔과도 떨어져 있다', () => {
    for (let c = 26; c <= 74; c++) {
      for (let n = 1; n <= 11; n++) {
        const spots = restSpots(c / 100, n);
        expect(spots).toHaveLength(n);
        for (const [i, a] of spots.entries()) {
          expect(a - BALL_R).toBeGreaterThanOrEqual(TRAY.from - 1e-9);
          expect(a + BALL_R).toBeLessThanOrEqual(TRAY.to + 1e-9);
          expect(Math.abs(a - c / 100)).toBeGreaterThan(GLASS.r + BALL_R);
          for (const b of spots.slice(i + 1)) expect(Math.abs(a - b)).toBeGreaterThan(2 * BALL_R);
        }
      }
    }
  });

  it('꼴찌만 잔에 빠지고, 그때는 뚜껑이 열려 있다', () => {
    for (let seed = 0; seed < 24; seed++) {
      const sim = simulateFunnel(2 + (seed % 11), seed);
      const plan = planDrop(sim);
      const end = plan.splash + 200;
      expect(plan.loser).toBe(sim.ranking.at(-1));
      expect(lidAt(plan, plan.splash - 6)).toBe(1);
      sim.ranking.forEach((i) => {
        const [x, y, z] = dropAt(plan, i, end);
        const inside = Math.hypot(x + 0.5 - plan.cx, z - GLASS.z) < GLASS.r;
        expect(inside).toBe(i === plan.loser);
        expect(y).toBeGreaterThanOrEqual(BALL_R);
      });
    }
  });

  it('순간이동하지 않는다', () => {
    const sim = simulateFunnel(8, 5);
    const plan = planDrop(sim);
    for (const i of sim.ranking) {
      for (let f = plan.from[i]; f < plan.from[i] + 120; f++) expect(far(dropAt(plan, i, f), dropAt(plan, i, f + 1))).toBeLessThan(0.05);
    }
  });
});
