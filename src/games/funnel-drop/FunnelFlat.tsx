import { useEffect, useMemo, useState } from 'react';
import type { Player } from '../../domain/types';
import type { CourseSlice } from './course';
import { BALL_R, FIELD_H, pegScaleAt, pegXAt, type FunnelResult } from './simulate';

/** 3D 를 못 쓰는 기기에서 보여 주는 평면 그림. 같은 계산 결과를 그대로 그린다. */

const S = 100;
const VIEW_H = FIELD_H * S;
const PAD_BOT = 8;
const WIDE = '(min-aspect-ratio: 6/5)';

function trackPaths(course: CourseSlice[]) {
  const points = (side: number) =>
    course.map(
      ({ center, halfWidth }, i) =>
        `${(center + side * halfWidth) * S},${(i / (course.length - 1)) * VIEW_H}`,
    );
  const left = points(-1);
  const right = points(1);
  return {
    left: left.join(' '),
    right: right.join(' '),
    centerLine: points(0).join(' '),
    surface: [...left, ...right.reverse()].join(' '),
  };
}

interface Props {
  sim: FunnelResult;
  players: Player[];
  position: number;
  /** 느리게 보여 주는 마지막 두 공 */
  duel: number[];
}

export function FunnelFlat({ sim, players, position, duel }: Props) {
  const { left, right, centerLine, surface } = useMemo(() => trackPaths(sim.course), [sim.course]);
  const exit = sim.course[sim.course.length - 1];
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const frame = Math.min(sim.frames.length - 1, Math.floor(position));
  const current = sim.frames[frame];
  const next = sim.frames[Math.min(frame + 1, sim.frames.length - 1)];
  const impactAge = new Map<number, number>();
  if (!reducedMotion) {
    for (let f = Math.max(0, frame - 9); f <= frame; f++) {
      for (const peg of sim.frames[f].hits) impactAge.set(peg, position - f);
    }
  }
  const loserIndex = sim.ranking[sim.ranking.length - 1];
  const crossed = frame >= sim.exitAt[loserIndex];
  const pegScale = pegScaleAt(position);
  const padTop = Math.ceil((BALL_R - Math.min(...sim.frames[0].balls.map((b) => b.y))) * S) + 1;
  const length = VIEW_H + padTop + PAD_BOT;

  return (
    <svg
      className="fn__svg"
      viewBox={wide ? `0 0 ${length} ${S}` : `0 ${-padTop} ${S} ${length}`}
    >
      <defs>
        <linearGradient id="fn-track" x2="0" y2="1">
          <stop stopColor="#193340" />
          <stop offset=".6" stopColor="#112536" />
          <stop offset="1" stopColor="#313024" />
        </linearGradient>
        <pattern
          id="fn-dots"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r=".16" fill="#92bcc4" />
        </pattern>
      </defs>
      <g
        transform={
          wide ? `translate(${padTop} 100) rotate(-90)` : undefined
        }
      >
        <polygon points={surface} fill="url(#fn-track)" />
        <polygon points={surface} fill="url(#fn-dots)" />
        <polyline points={centerLine} className="fn__center" />
        <polyline className="fn__wall" points={left} />
        <polyline className="fn__wall" points={right} />
        <line
          className="fn__exit"
          x1={(exit.center - exit.halfWidth) * S}
          y1={VIEW_H}
          x2={(exit.center + exit.halfWidth) * S}
          y2={VIEW_H}
        />

        {sim.pegs.map((peg, i) => {
          const x = pegXAt(peg, position) * S;
          const y = peg.y * S;
          const age = impactAge.get(i);
          return (
            <g key={i}>
              {age !== undefined && (
                <circle
                  className="fn__impact"
                  cx={x}
                  cy={y}
                  r={peg.r * S + age * 0.32}
                  opacity={1 - age / 10}
                />
              )}
              {peg.amp > 0 && (
                <line
                  className="fn__rail"
                  x1={(peg.x - peg.amp) * S}
                  x2={(peg.x + peg.amp) * S}
                  y1={y}
                  y2={y}
                />
              )}
              <circle
                className={`fn__peg ${peg.amp ? 'is-moving' : ''} ${peg.bumper ? 'is-bumper' : ''} ${current.hits.includes(i) ? 'is-hit' : ''}`}
                cx={x}
                cy={y}
                r={peg.r * S * pegScale}
              />
              <circle
                cx={x}
                cy={y}
                r={peg.r * S * 0.33 * pegScale}
                fill={peg.amp ? '#8ee6d0' : '#b2c5d0'}
              />
            </g>
          );
        })}

        {players.map((p, i) => {
          const b = current.balls[i];
          const t = position - frame;
          const x = (b.x + t * (next.balls[i].x - b.x)) * S;
          const y = (b.y + t * (next.balls[i].y - b.y)) * S;
          const out = sim.exitAt[i] >= 0 && frame >= sim.exitAt[i];
          const isLoser = crossed && i === loserIndex;
          if (out && !isLoser) return null;
          const trail =
            reducedMotion || out
              ? []
              : [12, 9, 6, 3].map((offset) => {
                  const point =
                    sim.frames[Math.max(0, frame - offset)].balls[i];
                  return `${point.x * S},${point.y * S}`;
                });
          return (
            <g
              key={p.id}
              className={`fn__ball ${isLoser ? 'is-loser' : ''}`}
            >
              {trail.length > 0 && (
                <polyline
                  className="fn__trail"
                  points={trail.concat(`${x},${y}`).join(' ')}
                  stroke={p.color}
                />
              )}
              {duel.includes(i) && (
                <circle
                  className="fn__halo"
                  cx={x}
                  cy={y}
                  r={BALL_R * S + 1}
                />
              )}
              <circle
                className="fn__marble"
                cx={x}
                cy={y}
                r={BALL_R * S}
                fill={p.color}
              />
              <text
                x={x}
                y={y}
                transform={wide ? `rotate(90 ${x} ${y})` : undefined}
                className="fn__ball-emoji"
              >
                {p.emoji}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
