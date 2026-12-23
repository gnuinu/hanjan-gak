import { useCallback, useEffect, useRef } from 'react';
import { sfx } from './feedback';

interface Spin {
  /** 멈출 각도. 지금 각도보다 커야 한다 */
  to: number;
  ms: number;
  /** 한 칸의 각도. 칸을 지날 때마다 딸깍 소리가 난다 */
  seg: number;
  /** 클수록 마지막에 오래 끈다 */
  drag?: number;
  onDone: () => void;
}

/** 힘껏 돌렸다가 스르르 멈추는 회전. 그리기는 draw 에 맡긴다. */
export function useSpin(draw: (angle: number, kick: number) => void) {
  const angle = useRef(0);
  const raf = useRef(0);
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  });
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const spin = useCallback(({ to, ms, seg, drag = 4, onDone }: Spin) => {
    cancelAnimationFrame(raf.current);
    const from = angle.current;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const len = calm ? 300 : ms;
    const t0 = performance.now();
    let slot = Math.floor(from / seg);
    let kick = 0;
    let lastTick = 0;
    const frame = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / len));
      angle.current = from + (to - from) * (1 - (1 - t) ** drag);
      const s = Math.floor(angle.current / seg);
      kick *= 0.82;
      if (s !== slot) {
        slot = s;
        kick = 1;
        if (now - lastTick > 45) {
          lastTick = now;
          sfx.ratchet();
        }
      }
      drawRef.current(angle.current, t < 1 ? kick : 0);
      if (t < 1) raf.current = requestAnimationFrame(frame);
      else onDone();
    };
    raf.current = requestAnimationFrame(frame);
  }, []);

  /** 손으로 잡고 돌린다 */
  const nudge = useCallback((delta: number, seg: number) => {
    const before = Math.floor(angle.current / seg);
    angle.current += delta;
    const crossed = Math.floor(angle.current / seg) !== before;
    if (crossed) sfx.ratchet();
    drawRef.current(angle.current, crossed ? Math.sign(delta) : 0);
  }, []);

  return { angle, spin, nudge };
}
