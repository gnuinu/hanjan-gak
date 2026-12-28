import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../domain/rng';
import { ROWS, canAdd, hideTraps, landing, makeRungs, walk } from './ladder';

describe('사다리', () => {
  it('몇 명이든 서로 다른 자리에 하나씩 도착한다', () => {
    for (let n = 2; n <= 12; n++)
      for (let seed = 0; seed < 60; seed++) {
        const rungs = makeRungs(n, mulberry32(seed));
        const ends = Array.from({ length: n }, (_, i) => landing(rungs, i));
        expect(new Set(ends).size).toBe(n);
      }
  });

  it('같은 높이에서 줄이 이어지지 않고, 사이마다 두 줄은 있다', () => {
    for (let n = 2; n <= 12; n++)
      for (let seed = 0; seed < 60; seed++) {
        const rungs = makeRungs(n, mulberry32(seed));
        rungs.forEach((r, i) => expect(canAdd(rungs.filter((_, k) => k !== i), r.row, r.gap)).toBe(true));
        for (let gap = 0; gap < n - 1; gap++) expect(rungs.filter((r) => r.gap === gap).length).toBeGreaterThanOrEqual(2);
      }
  });

  it('가로줄을 만나면 반드시 건너간다', () => {
    expect(walk([{ row: 3, gap: 0 }], 0)).toEqual([[0, -1], [0, 3], [1, 3], [1, ROWS]]);
    expect(walk([{ row: 3, gap: 0 }], 1)).toEqual([[1, -1], [1, 3], [0, 3], [0, ROWS]]);
  });

  it('누구나 걸릴 확률이 비슷하다', () => {
    const n = 5, hit = Array(n).fill(0), rounds = 6000;
    for (let seed = 0; seed < rounds; seed++) {
      const rand = mulberry32(seed * 7919), traps = hideTraps(n, 1, rand), rungs = makeRungs(n, rand);
      for (let i = 0; i < n; i++) if (traps.has(landing(rungs, i))) hit[i]++;
    }
    hit.forEach((h) => expect(Math.abs(h / rounds - 1 / n)).toBeLessThan(0.025));
  });
});
