import { describe, expect, it } from 'vitest';
import { simulateRace } from './simulate';
import { planRace, playRate, sample, TRACK_M } from './track';

const cases = Array.from({ length: 60 }, (_, s) => ({ n: 2 + (s % 11), seed: s * 97 + 5 }));

describe('planRace', () => {
  it('결승선을 지나는 순서가 순위와 같고, 눈으로 가릴 만큼 벌어진다', () => {
    for (const { n, seed } of cases) {
      const race = simulateRace(n, seed);
      const plan = planRace(race, 'last');
      const order = race.ranking.map((h) => plan.lanes[h].cross);
      for (let i = 1; i < n; i++) expect(order[i] - order[i - 1]).toBeGreaterThanOrEqual(2.39);
      for (const l of plan.lanes) {
        expect(sample(l.x, l.cross)).toBeCloseTo(TRACK_M, 0);
        expect(l.x[Math.floor(l.cross) - 1]).toBeLessThan(TRACK_M);
        expect(l.x[Math.ceil(l.cross) + 1]).toBeGreaterThan(TRACK_M);
      }
    }
  });

  it('출발선에서 멈춘 채 시작하고, 순간이동하지 않는다', () => {
    for (const { n, seed } of cases) {
      for (const l of planRace(simulateRace(n, seed), 'last').lanes) {
        expect(l.x[0]).toBe(0);
        expect(Math.abs(l.v[1])).toBeLessThan(2);
        let jump = 0;
        let jerk = 0;
        for (let t = 1; t < l.x.length; t++) {
          jump = Math.max(jump, Math.abs(l.x[t] - l.x[t - 1]));
          jerk = Math.max(jerk, Math.abs(l.v[t] - l.v[t - 1]));
        }
        expect(jump).toBeLessThan(0.75);
        expect(jerk).toBeLessThan(6);
        expect(Math.abs(l.v.at(-1)!)).toBeLessThan(0.2);
      }
    }
  });

  it('느린 화면은 승부를 가르는 두 말이 들어오는 동안만 걸린다', () => {
    for (const { n, seed } of cases) {
      const race = simulateRace(n, seed);
      for (const decide of ['first', 'last'] as const) {
        const plan = planRace(race, decide);
        expect(playRate(plan, 0)).toBe(1);
        expect(playRate(plan, plan.lastCross + 60)).toBe(1);
        if (!plan.slow) continue;
        const [a, b] = (decide === 'last' ? race.ranking.slice(-2) : race.ranking.slice(0, 2)).map((h) => plan.lanes[h].cross);
        expect(playRate(plan, a)).toBeCloseTo(0.28);
        expect(playRate(plan, b)).toBeCloseTo(0.28);
      }
    }
  });
});
