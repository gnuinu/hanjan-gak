import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { GameProps } from '../../domain/game';
import { mulberry32 } from '../../domain/rng';
import { GameLabel } from '../../ui/GameIcon';
import { burstFrom } from '../../ui/burst';
import { sfx } from '../../ui/feedback';
import { useSpin } from '../../ui/useSpin';
import './wheel.css';
import { lang, t } from '../../i18n';

const SPIN_MS = 6400;
const rad = (deg: number) => (deg * Math.PI) / 180;
const at = (deg: number, r: number) => `${(Math.sin(rad(deg)) * r).toFixed(2)} ${(-Math.cos(rad(deg)) * r).toFixed(2)}`;
const mod = (v: number, m: number) => ((v % m) + m) % m;

export function SpinWheel({ players, seed, onFinish }: GameProps) {
  const n = players.length;
  const seg = 360 / n;

  // 누가 걸릴지와 칸 안 어디에 멈출지. 경계에 너무 붙으면 말이 나오니 가운데 70%만 쓴다
  const [target, offset] = useMemo(() => {
    const r = mulberry32(seed);
    return [Math.floor(r() * n), 0.15 + r() * 0.7];
  }, [seed, n]);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'done'>('idle');
  /** 느려진 다음 바늘 아래에 있는 사람. 빠를 때는 null */
  const [under, setUnder] = useState<number | null>(null);

  const disc = useRef<SVGGElement>(null);
  const needle = useRef<SVGGElement>(null);
  const labels = useRef<(SVGGElement | null)[]>([]);
  const hub = useRef<SVGCircleElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const stop = useRef(Infinity);
  const shown = useRef<number | null>(null);
  const swing = useRef(0);
  const labelR = n > 8 ? 74 : 66;

  // 이름은 판이 돌아도 늘 똑바로 서 있다. 그래야 어디서 보든 읽힌다.
  const place = (i: number, angle: number) => `translate(${at((i + 0.5) * seg + angle, labelR)})`;
  const { angle, spin, nudge } = useSpin((a, kick) => {
    disc.current?.setAttribute('transform', `rotate(${a % 360})`);
    labels.current.forEach((el, i) => el?.setAttribute('transform', place(i, a)));
    // 못이 다가오면 바늘을 밀어 올리고, 넘어가는 순간 튕겨 돌아온다
    const ahead = seg - mod(a, seg);
    const push = Math.max(0, 1 - ahead / 5);
    swing.current += ((kick ? 0.35 * kick : 0) + push - swing.current) * 0.5;
    needle.current?.setAttribute('transform', `rotate(${(-swing.current * 17).toFixed(2)} 0 -118)`);

    const left = stop.current - a;
    const now = left < Math.max(200, seg * 2.4) && left >= -0.01 ? Math.floor(mod(-a, 360) / seg) % n : null;
    if (now !== shown.current) {
      shown.current = now;
      setUnder(now);
    }
  });

  function start() {
    if (phase !== 'idle') return;
    sfx.go();
    setPhase('spinning');
    const rest = mod(-(target + offset) * seg - angle.current, 360);
    stop.current = angle.current + rest + 360 * 7;
    spin({
      to: stop.current,
      ms: SPIN_MS,
      seg,
      drag: 4.4,
      onDone: () => {
        setPhase('done');
        sfx.bust();
        burstFrom(hub.current, [players[target].color, '#ffb020', '#f2efe6'], { count: 110, speed: 820 });
      },
    });
  }

  // 판을 손으로 잡아 휙 돌려도 된다
  const grip = useRef<{ deg: number; v: number; t: number } | null>(null);
  const degOf = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return (Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height * (124 / 246))) * 180) / Math.PI;
  };
  const grab = (e: PointerEvent<SVGSVGElement>) => {
    if (phase !== 'idle') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { deg: degOf(e), v: 0, t: e.timeStamp };
  };
  const pull = (e: PointerEvent) => {
    const g = grip.current;
    if (!g) return;
    const deg = degOf(e);
    const d = mod(deg - g.deg + 180, 360) - 180;
    const dt = Math.max(1, e.timeStamp - g.t);
    grip.current = { deg, v: g.v * 0.6 + (d / dt) * 0.4, t: e.timeStamp };
    nudge(d, seg);
  };
  const release = () => {
    const flung = grip.current && Math.abs(grip.current.v) > 0.12;
    grip.current = null;
    if (flung) start();
  };

  const big = n <= 4 ? 1.25 : n <= 6 ? 1.05 : n <= 8 ? 0.85 : 0.68;
  const close = phase === 'spinning' && under !== null;
  const say = phase === 'done' ? target : under;

  return (
    <div className="stage">
      <div className="stage__head">
        <GameLabel id="spin-wheel">{t('룰렛')}</GameLabel>
      </div>

      <div className={`stage__body wheel is-${phase} ${close ? 'is-close' : ''}`} style={{ '--c': players[target].color } as CSSProperties}>
        <div className="wheel__box">
          {phase === 'done' && <div className="wheel__rays" />}
          <svg
            ref={svg}
            className="wheel__svg"
            viewBox="-120 -124 240 246"
            role="img"
            aria-label={t('{0} 룰렛', players.map((p) => p.name).join(', '))}
            onPointerDown={grab}
            onPointerMove={pull}
            onPointerUp={release}
            onPointerCancel={release}
          >
            <defs>
              <linearGradient id="wh-wood" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#8a4f28" />
                <stop offset=".45" stopColor="#4b2812" />
                <stop offset="1" stopColor="#2a1408" />
              </linearGradient>
              <linearGradient id="wh-brass" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#ffe9ae" />
                <stop offset=".4" stopColor="#d79a36" />
                <stop offset=".62" stopColor="#8a5514" />
                <stop offset="1" stopColor="#f3c867" />
              </linearGradient>
              <radialGradient id="wh-shade">
                <stop offset=".2" stopColor="#000" stopOpacity=".34" />
                <stop offset=".42" stopColor="#000" stopOpacity="0" />
                <stop offset=".84" stopColor="#000" stopOpacity="0" />
                <stop offset="1" stopColor="#000" stopOpacity=".42" />
              </radialGradient>
              <linearGradient id="wh-gloss" x1=".2" y1="0" x2=".6" y2="1">
                <stop stopColor="#fff" stopOpacity=".34" />
                <stop offset=".5" stopColor="#fff" stopOpacity=".05" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
            </defs>
            <circle r="113" fill="#050811" opacity=".6" cy="6" />
            <circle r="113" fill="url(#wh-wood)" />
            <circle r="112" fill="none" stroke="url(#wh-brass)" strokeWidth="2.4" />
            <g ref={disc}>
              {players.map((p, i) => (
                <path
                  key={p.id}
                  className={`wheel__slice ${phase === 'done' ? (i === target ? 'is-hit' : 'is-out') : ''}`}
                  d={n === 1 ? '' : `M0 0L${at(i * seg, 98)}A98 98 0 ${seg > 180 ? 1 : 0} 1 ${at((i + 1) * seg, 98)}z`}
                  fill={p.color}
                />
              ))}
              {/* 칸 경계의 놋쇠 못. 바늘이 여기에 걸린다 */}
              {players.map((p, i) => (
                <circle key={p.id} r="3.4" cx={Math.sin(rad(i * seg)) * 93} cy={-Math.cos(rad(i * seg)) * 93} fill="url(#wh-brass)" stroke="#3a2008" strokeWidth=".8" />
              ))}
            </g>
            <circle r="98" fill="url(#wh-shade)" pointerEvents="none" />
            <path d="M-84-34A91 91 0 0 1 84-34A150 150 0 0 0-84-34z" fill="url(#wh-gloss)" pointerEvents="none" />
            <circle r="98" fill="none" stroke="url(#wh-brass)" strokeWidth="2.6" />
            {Array.from({ length: 24 }, (_, i) => (
              <circle key={i} className="wheel__bulb" style={{ animationDelay: `${(i % 3) * -0.2}s` }} cx={Math.sin(rad(i * 15)) * 105.5} cy={-Math.cos(rad(i * 15)) * 105.5} r="3" />
            ))}
            {players.map((p, i) => (
              <g
                key={p.id}
                ref={(el) => {
                  labels.current[i] = el;
                }}
                transform={place(i, angle.current)}
                className={`wheel__label ${phase === 'done' ? (i === target ? 'is-hit' : 'is-out') : ''}`}
              >
                <g>
                  <text y={-4 * big} fontSize={21 * big} textAnchor="middle">{p.emoji}</text>
                  <text y={13 * big} fontSize={13.5 * big} textAnchor="middle" fontWeight="800" fill="#10131f">
                    {p.name.length > 5 ? `${p.name.slice(0, 4)}…` : p.name}
                  </text>
                </g>
              </g>
            ))}
            <circle r="23" cy="2" fill="#000" opacity=".4" />
            <circle ref={hub} r="22" fill="url(#wh-brass)" />
            <circle r="17.5" fill="#0b1020" />
            <text y="1" textAnchor="middle" dominantBaseline="central" className="wheel__hub" fontSize={phase === 'done' || close ? 21 : lang === 'ko' ? 9.6 : lang === 'ja' ? 4.6 : 5.6}>
              {phase === 'done' ? players[target].emoji : close ? players[under].emoji : t('한잔각')}
            </text>
            <g ref={needle}>
              <path d="M-9-121Q0-127 9-121L2.6-91Q0-87-2.6-91z" fill="#000" opacity=".35" transform="translate(2 3)" />
              <path d="M-9-121Q0-127 9-121L2.6-91Q0-87-2.6-91z" fill="#e4483c" />
              <path d="M-9-121Q-4-125 0-125L0-88.6Q-1.6-88.6-2.6-91z" fill="#ff8d78" opacity=".55" />
              <circle cy="-117" r="4.4" fill="url(#wh-brass)" stroke="#3a2008" strokeWidth=".8" />
            </g>
          </svg>
        </div>
        <div className="wheel__say display" aria-live="polite">
          {say !== null ? (
            <span key={say} className="wheel__name" style={{ color: players[say].color }}>
              {players[say].name}
              {phase === 'done' ? t(' 당첨') : '?'}
            </span>
          ) : phase === 'spinning' ? (
            t('두구두구')
          ) : (
            t('누가 걸릴까')
          )}
        </div>
      </div>

      <div className="stage__foot">
        {phase === 'done' ? (
          <button className="btn btn--danger btn--lg" onClick={() => onFinish([players[target].id])}>
            {t('벌칙 뽑기')}
          </button>
        ) : (
          <button className="btn btn--primary btn--lg" onClick={start} disabled={phase === 'spinning'}>
            {phase === 'idle' ? t('돌리기') : t('돌아가는 중')}
          </button>
        )}
      </div>
    </div>
  );
}
