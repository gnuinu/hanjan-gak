import { describe, expect, it } from 'vitest';
import { closeFinish, playbackFrame } from './finish';
import { FIELD_H, type FunnelResult } from './simulate';

function race(
  gaps: number[],
): Pick<FunnelResult, 'exitAt' | 'ranking' | 'frames'> {
  return {
    ranking: [2, 1, 0],
    exitAt: [-1, -1, gaps.length - 1],
    frames: gaps.map((gap, i) => {
      const y = FIELD_H - (gaps.length - 1 - i) * 0.005;
      return {
        balls: [
          { x: 0.4, y: 0.1 },
          { x: 0.5, y: y - gap },
          { x: 0.5, y },
        ],
        hits: [],
      };
    }),
  };
}

describe('close finish playback', () => {
  it('slows only a sustained duel between the front two leading into the first exit', () => {
    expect(closeFinish(race([0.4, ...Array(8).fill(0.05)]))).toEqual({
      start: 1,
      end: 8,
    });
    expect(closeFinish(race([...Array(8).fill(0.05), 0.4, 0.4]))).toBeNull();
    expect(closeFinish(race([0.4, 0.05, 0.05]))).toBeNull();
    expect(closeFinish(race(Array(50).fill(0.06)))).toEqual({
      start: 17,
      end: 49,
    });
  });

  it('starts at frame zero when the first rAF timestamp predates setup', () => {
    for (const finish of [null, { start: 100, end: 124 }]) {
      expect(playbackFrame(-0.48, finish)).toBe(0);
      expect(playbackFrame(0.48, finish)).toBe(0.48);
    }
  });

  it('keeps ordinary playback and crosses both speed boundaries continuously', () => {
    const finish = { start: 100, end: 124 };
    expect(playbackFrame(110, null)).toBe(110);
    expect(playbackFrame(100, finish)).toBe(100);
    expect(playbackFrame(101.5, finish)).toBe(100.5);
    expect(playbackFrame(172, finish)).toBe(124);
    expect(playbackFrame(177, finish)).toBe(129);
  });
});
