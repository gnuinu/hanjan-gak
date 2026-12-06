import {
  BALL_R,
  FIELD_H,
  type FunnelFrame,
  type FunnelResult,
} from './simulate';

export function frontPair(frame: FunnelFrame): number[] {
  return frame.balls
    .map((_, i) => i)
    .sort((a, b) => frame.balls[b].y - frame.balls[a].y)
    .slice(0, 2);
}

// Walk back from the actual crossing. An early tussle followed by a runaway
// finish shouldn't trigger slow motion, nor should a single coincident frame.
export function closeFinish(
  sim: Pick<FunnelResult, 'exitAt' | 'ranking' | 'frames'>,
) {
  const end = sim.exitAt[sim.ranking[0]];
  let start = end;
  while (start > Math.max(0, end - 32)) {
    const frame = sim.frames[start - 1];
    const [a, b] = frontPair(frame);
    if (
      frame.balls[b].y < FIELD_H * 0.74 ||
      frame.balls[a].y - frame.balls[b].y > 5 * BALL_R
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
