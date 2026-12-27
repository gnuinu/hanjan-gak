import { useRef, useState, type CSSProperties } from 'react';
import type { Player } from '../domain/types';
import { useSpin } from '../ui/useSpin';
import { burstFrom } from '../ui/burst';
import { sfx } from '../ui/feedback';
import './bottle.css';
import { lang, t } from '../i18n';

/** 자리 고리의 반지름과 칸 사이 틈(도). 그림 크기는 200x200 이다 */
const RING = 83;
const GAP = 1.6;

/** 12시에서 시계 방향으로 deg 만큼 돌아간 점 */
function at(deg: number, r: number): string {
  const a = (deg * Math.PI) / 180;
  return `${(100 + Math.sin(a) * r).toFixed(2)} ${(100 - Math.cos(a) * r).toFixed(2)}`;
}

/**
 * 첫 화면의 병 돌리기. 가운데 병을 누르면 돌다가 한 사람을 가리킨다.
 * 자리는 모두 고리 안에 있다. 밖으로 나오면 작은 화면에서 로고와 겹친다.
 */
export function BottleTable({ players }: { players: Player[] }) {
  const n = players.length;
  const seg = 360 / n;
  const bottle = useRef<SVGSVGElement>(null);
  const beam = useRef<SVGGElement>(null);
  const arcs = useRef<(SVGPathElement | null)[]>([]);
  const seats = useRef<(HTMLSpanElement | null)[]>([]);
  const lit = useRef(-1);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const { angle, spin } = useSpin((a) => {
    if (bottle.current) bottle.current.style.transform = `rotate(${a}deg)`;
    if (beam.current) beam.current.style.transform = `rotate(${a}deg)`;
    // 병이 가리키는 칸에 불이 켜진다. 매 프레임이라 리액트를 거치지 않는다
    const now = Math.round((((a % 360) + 360) % 360) / seg) % n;
    if (now === lit.current) return;
    arcs.current[lit.current]?.classList.remove('is-lit');
    arcs.current[now]?.classList.add('is-lit');
    lit.current = now;
  });

  const go = () => {
    if (busy) return;
    const who = Math.floor(Math.random() * n);
    const rest = who * seg + (Math.random() - 0.5) * seg * 0.5;
    const turns = Math.ceil(angle.current / 360) + 4 + Math.floor(Math.random() * 2);
    setBusy(true);
    setPicked(null);
    sfx.go();
    spin({
      to: turns * 360 + rest,
      ms: 3600,
      seg,
      onDone: () => {
        setBusy(false);
        setPicked(who);
        sfx.reveal();
        burstFrom(seats.current[who], [players[who].color, '#ffb020', '#f2efe6'], { count: 36, speed: 380 });
      },
    });
  };

  return (
    <div className="bt">
      <div className={`bt__table ${busy ? 'is-busy' : ''} ${picked !== null ? 'has-pick' : ''}`} style={{ '--pick': picked === null ? undefined : players[picked].color } as CSSProperties}>
        <svg className="bt__ring" viewBox="0 0 200 200" aria-hidden="true">
          <defs>
            <radialGradient id="bt-floor" cx=".5" cy=".4" r=".62">
              <stop offset="0" stopColor="#27305a" />
              <stop offset="1" stopColor="#10152a" />
            </radialGradient>
            <radialGradient id="bt-light" gradientUnits="userSpaceOnUse" cx="100" cy="100" r="64">
              <stop offset="0" stopColor="currentColor" stopOpacity="0" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".55" />
            </radialGradient>
          </defs>
          <circle cx="100" cy="100" r="64" fill="url(#bt-floor)" />
          <g ref={beam} className="bt__beam">
            <path d={`M100 100L${at(-17, 64)}A64 64 0 0 1 ${at(17, 64)}Z`} fill="url(#bt-light)" />
          </g>
          {players.map((p, i) => (
            <path
              key={p.id}
              ref={(el) => {
                arcs.current[i] = el;
              }}
              className={`bt__arc ${picked === i ? 'is-picked' : ''}`}
              style={{ '--c': p.color } as CSSProperties}
              d={`M${at(i * seg - seg / 2 + GAP, RING)}A${RING} ${RING} 0 ${seg - GAP * 2 > 180 ? 1 : 0} 1 ${at(i * seg + seg / 2 - GAP, RING)}`}
            />
          ))}
        </svg>

        <button className="bt__spin" onClick={go} aria-label={t('병 돌리기')}>
          <svg ref={bottle} className="bt__bottle" viewBox="0 0 60 200" aria-hidden="true">
            <defs>
              <linearGradient id="bt-glass">
                <stop offset="0" stopColor="#0d5a35" />
                <stop offset=".28" stopColor="#35b572" />
                <stop offset=".45" stopColor="#1f9257" />
                <stop offset="1" stopColor="#0a4327" />
              </linearGradient>
            </defs>
            <path d="M21 20h18v32c0 14 15 18 15 38v98a9 9 0 0 1-9 9H15a9 9 0 0 1-9-9V90c0-20 15-24 15-38z" fill="url(#bt-glass)" />
            <path d="M19 5a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v17H19z" fill="#e9e4d4" />
            <path d="M19 8h22M19 13h22M19 18h22" stroke="#a9a28c" strokeWidth="1.5" />
            <path d="M6 104h48v64H6z" fill="#f6f0dd" />
            <path d="M6 104h48v5H6zM6 163h48v5H6z" fill="#ffb020" />
            <text x="30" y="136" transform="rotate(90 30 136)" textAnchor="middle" dominantBaseline="central" fontFamily="'Black Han Sans', sans-serif" fontSize={lang === 'ko' ? 19 : lang === 'ja' ? 8 : 9.5} fontWeight="900" fill="#1c6b41">
              {t('한잔각')}
            </text>
            <path d="M14 92v92" stroke="#dcffe9" strokeOpacity=".5" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
        </button>

        {players.map((p, i) => {
          const a = (i * seg * Math.PI) / 180;
          const style = {
            left: `${50 + (Math.sin(a) * RING) / 2}%`,
            top: `${50 - (Math.cos(a) * RING) / 2}%`,
          } as CSSProperties;
          return (
            <span
              key={p.id}
              ref={(el) => {
                seats.current[i] = el;
              }}
              className={`bt__seat ${picked !== null && picked !== i ? 'is-out' : ''}`}
              style={style}
              aria-hidden="true"
            >
              {p.emoji}
            </span>
          );
        })}
      </div>

      <p className="bt__say" aria-live="polite">
        {busy ? t('빙글빙글 돌아가는 중') : picked === null ? t('병을 누르면 한 사람을 가리켜요') : <b style={{ color: players[picked].color }}>{t('{0} 당첨!', players[picked].name)}</b>}
      </p>
    </div>
  );
}
