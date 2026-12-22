import type { CourseSlice } from './course';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { GameProps } from '../../domain/game';
import {
  BALL_R,
  FIELD_H,
  pegScaleAt,
  pegXAt,
  simulateFunnel,
} from './simulate';
import { closeFinish, playbackFrame } from './finish';
import { Countdown } from '../../ui/Countdown';
import { GameLabel } from '../../ui/GameIcon';
import { sfx } from '../../ui/feedback';
import './funnel.css';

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

export function FunnelDrop({ players, seed, onFinish }: GameProps) {
  const sim = useMemo(
    () => simulateFunnel(players.length, seed),
    [players.length, seed],
  );
  const { left, right, centerLine, surface } = useMemo(
    () => trackPaths(sim.course),
    [sim.course],
  );
  const exit = sim.course[sim.course.length - 1];
  const reducedMotion = useReducedMotion();
  const finish = useMemo(
    () => (reducedMotion ? null : closeFinish(sim)),
    [sim, reducedMotion],
  );
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [position, setPosition] = useState(0);
  const lastHitFrame = useRef(-1);

  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    const startedAt = performance.now();
    let raf: number;
    const step = (now: number) => {
      const next = playbackFrame((now - startedAt) * 0.06, finish);
      const last = sim.frames.length - 1;
      if (next >= last) {
        setPosition(last);
        setPhase('done');
        sfx.reveal();
        return;
      }
      setPosition(next);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, sim, finish]);

  const frame = Math.floor(position);
  useEffect(() => {
    if (phase !== 'running' || !sim.frames[frame].hits.length) return;
    if (frame - lastHitFrame.current < 8) return;
    lastHitFrame.current = frame;
    sfx.tap();
  }, [frame, phase, sim]);

  if (phase === 'ready') {
    return (
      <Countdown
        icon="funnel-drop"
        title="깔때기"
        tagline="마지막으로 빠져나온 사람이 벌칙"
        onDone={() => setPhase('running')}
      />
    );
  }

  const current = sim.frames[frame];
  const next = sim.frames[Math.min(frame + 1, sim.frames.length - 1)];
  const impactAge = new Map<number, number>();
  if (!reducedMotion) {
    for (let f = Math.max(0, frame - 9); f <= frame; f++) {
      for (const peg of sim.frames[f].hits) impactAge.set(peg, position - f);
    }
  }
  const duel =
    finish !== null && position >= finish.start && position < finish.end;
  const loserIndex = sim.ranking[sim.ranking.length - 1];
  const crossed =
    sim.exitAt[loserIndex] >= 0 && frame >= sim.exitAt[loserIndex];
  const remaining = players
    .map((_, i) => i)
    .filter((i) => frame < sim.exitAt[i])
    .sort((a, b) => current.balls[a].y - current.balls[b].y);
  const pair = remaining.slice(0, 2);
  const pegScale = pegScaleAt(position);
  const padTop =
    Math.ceil((BALL_R - Math.min(...sim.frames[0].balls.map((b) => b.y))) * S) +
    1;
  const length = VIEW_H + padTop + PAD_BOT;

  return (
    <div className={`stage fn-stage ${duel ? 'is-duel' : ''}`}>
      <div className="stage__head">
        <GameLabel id="funnel-drop">깔때기</GameLabel>
        <span className="topbar__spacer" />
        <span className="mono fn__status">
          {crossed
            ? `마지막 탈출, ${players[loserIndex].name} 벌칙`
            : duel
              ? '출구 접전, 느리게'
              : `${players.length - remaining.length}/${players.length}명 탈출`}
        </span>
      </div>

      <div className="stage__body fn">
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
                  {duel && pair.includes(i) && (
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
      </div>
      <div className="stage__foot fn__foot">
        {phase !== 'done' && (
          <div className="fn__leaders" aria-label="현재 하위 순위">
            {pair.map((i, rank) => (
              <span key={rank}>
                <b>{players.length - rank}위</b> {players[i].emoji}{' '}
                {players[i].name}
              </span>
            ))}
          </div>
        )}
        <button
          className="btn btn--danger btn--lg fn__result"
          aria-hidden={phase !== 'done'}
          disabled={phase !== 'done'}
          onClick={() => onFinish([players[loserIndex].id])}
        >
          {phase === 'done' && `${players[loserIndex].name} `}벌칙 뽑기
        </button>
      </div>
    </div>
  );
}
