import { useMemo, useRef, useState } from 'react';
import type { GameProps } from '../../domain/game';
import { mulberry32 } from '../../domain/rng';
import { GameLabel } from '../../ui/GameIcon';
import { burstFrom } from '../../ui/burst';
import { sfx } from '../../ui/feedback';
import { useSpin } from '../../ui/useSpin';
import './wheel.css';

const SPIN_MS = 5200;
const rad = (deg: number) => (deg * Math.PI) / 180;
const at = (deg: number, r: number) => `${(Math.sin(rad(deg)) * r).toFixed(2)} ${(-Math.cos(rad(deg)) * r).toFixed(2)}`;

export function SpinWheel({ players, seed, onFinish }: GameProps) {
  const n = players.length;
  const seg = 360 / n;

  // 누가 걸릴지와 칸 안 어디에 멈출지. 경계에 너무 붙으면 말이 나오니 가운데 70%만 쓴다
  const [target, offset] = useMemo(() => {
    const r = mulberry32(seed);
    return [Math.floor(r() * n), 0.15 + r() * 0.7];
  }, [seed, n]);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'done'>('idle');

  const disc = useRef<SVGGElement>(null);
  const needle = useRef<SVGGElement>(null);
  const labels = useRef<(SVGGElement | null)[]>([]);
  const hub = useRef<SVGCircleElement>(null);
  const labelR = n > 8 ? 74 : 66;

  // 이름은 판이 돌아도 늘 똑바로 서 있다. 그래야 어디서 보든 읽힌다.
  const place = (i: number, angle: number) => `translate(${at((i + 0.5) * seg + angle, labelR)})`;
  const { spin } = useSpin((angle, kick) => {
    disc.current?.setAttribute('transform', `rotate(${angle % 360})`);
    needle.current?.setAttribute('transform', `rotate(${-kick * 16} 0 -112)`);
    labels.current.forEach((el, i) => el?.setAttribute('transform', place(i, angle)));
  });

  function start() {
    if (phase !== 'idle') return;
    sfx.go();
    setPhase('spinning');
    spin({
      to: 360 * 7 - (target + offset) * seg,
      ms: SPIN_MS,
      seg,
      onDone: () => {
        setPhase('done');
        sfx.bust();
        burstFrom(hub.current, [players[target].color, '#ffb020', '#f2efe6'], { count: 90, speed: 760 });
      },
    });
  }

  const big = n <= 4 ? 1.25 : n <= 6 ? 1.05 : n <= 8 ? 0.85 : 0.68;

  return (
    <div className="stage">
      <div className="stage__head">
        <GameLabel id="spin-wheel">룰렛</GameLabel>
      </div>

      <div className={`stage__body wheel is-${phase}`}>
        <svg className="wheel__svg" viewBox="-120 -124 240 246" role="img" aria-label={`${players.map((p) => p.name).join(', ')} 룰렛`}>
          <circle r="113" fill="#050811" opacity=".6" cy="5" />
          <circle r="112" fill="#3a2110" />
          <circle r="112" fill="none" stroke="#8d5a33" strokeWidth="2" />
          <g ref={disc}>
            {players.map((p, i) => (
              <path
                key={p.id}
                className={`wheel__slice ${phase === 'done' && i !== target ? 'is-out' : ''}`}
                d={n === 1 ? '' : `M0 0L${at(i * seg, 98)}A98 98 0 ${seg > 180 ? 1 : 0} 1 ${at((i + 1) * seg, 98)}z`}
                fill={p.color}
              />
            ))}
          </g>
          <circle r="98" fill="none" stroke="#1a0d05" strokeWidth="3" />
          {Array.from({ length: 24 }, (_, i) => (
            <circle key={i} className="wheel__bulb" style={{ animationDelay: `${(i % 3) * -0.2}s` }} cx={Math.sin(rad(i * 15)) * 105} cy={-Math.cos(rad(i * 15)) * 105} r="3" />
          ))}
          {players.map((p, i) => (
            <g
              key={p.id}
              ref={(el) => {
                labels.current[i] = el;
              }}
              transform={place(i, 0)}
              className={phase === 'done' && i !== target ? 'wheel__label is-out' : 'wheel__label'}
            >
              <text y={-4 * big} fontSize={21 * big} textAnchor="middle">{p.emoji}</text>
              <text y={13 * big} fontSize={13.5 * big} textAnchor="middle" fontWeight="800" fill="#10131f">
                {p.name.length > 5 ? `${p.name.slice(0, 4)}…` : p.name}
              </text>
            </g>
          ))}
          <circle ref={hub} r="21" fill="#0b1020" stroke="#ffb020" strokeWidth="3" />
          <text y="1" textAnchor="middle" dominantBaseline="central" className="wheel__hub" fontSize={phase === 'done' ? 22 : 11.5}>
            {phase === 'done' ? players[target].emoji : '한잔각'}
          </text>
          <g ref={needle}>
            <path d="M-11-120h22L0-88z" fill="#f2efe6" stroke="#0b1020" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cy="-112" r="3.5" fill="#e4483c" />
          </g>
        </svg>
        <div className="wheel__say display" aria-live="polite">
          {phase === 'done' ? <span style={{ color: players[target].color }}>{players[target].name} 당첨</span> : phase === 'spinning' ? '두구두구' : '누가 걸릴까'}
        </div>
      </div>

      <div className="stage__foot">
        {phase === 'done' ? (
          <button className="btn btn--danger btn--lg" onClick={() => onFinish([players[target].id])}>
            벌칙 뽑기
          </button>
        ) : (
          <button className="btn btn--primary btn--lg" onClick={start} disabled={phase === 'spinning'}>
            {phase === 'idle' ? '돌리기' : '돌아가는 중'}
          </button>
        )}
      </div>
    </div>
  );
}
