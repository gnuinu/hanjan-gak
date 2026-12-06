import { BALL_R, FIELD_H, type FunnelResult } from './simulate';

export function closeFinish(
  sim: Pick<FunnelResult, 'exitAt' | 'ranking' | 'frames'>,
) {
  const [a, b] = sim.ranking.slice(-2);
  const end = sim.exitAt[a];
  const previousExit =
    sim.ranking.length > 2
      ? sim.exitAt[sim.ranking[sim.ranking.length - 3]]
      : 0;
  let start = end;
  while (start > Math.max(previousExit, end - 32)) {
    const { balls } = sim.frames[start - 1];
    if (
      Math.min(balls[a].y, balls[b].y) < FIELD_H * 0.74 ||
      Math.abs(balls[a].y - balls[b].y) > 5 * BALL_R
    )
      break;
    start--;
  }
  return end - start >= 6 ? { start, end } : null;
}

// Convert elapsed wall time (in 60 Hz ticks) to a fractional simulation frame.
export function playbackFrame(
  ticks: number,
  finish: ReturnType<typeof closeFinish>,
): number {
  // A browser frame can be timestamped just before the effect sampled performance.now().
  if (ticks <= 0) return 0;
  if (!finish || ticks <= finish.start) return ticks;
  const duration = (finish.end - finish.start) * 3;
  const elapsed = ticks - finish.start;
  return elapsed < duration
    ? finish.start + elapsed / 3
    : finish.end + elapsed - duration;
}
