import { useRef, useState, type CSSProperties } from 'react';
import type { Player } from '../domain/types';
import { useSpin } from '../ui/useSpin';
import { burstFrom } from '../ui/burst';
import { sfx } from '../ui/feedback';
import './bottle.css';

/** 첫 화면의 술상. 가운데 병을 누르면 돌다가 한 사람을 가리킨다. */
export function BottleTable({ players }: { players: Player[] }) {
  const n = players.length;
  const seg = 360 / n;
  const bottle = useRef<SVGSVGElement>(null);
  const seats = useRef<(HTMLSpanElement | null)[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const { angle, spin } = useSpin((a) => {
    if (bottle.current) bottle.current.style.transform = `rotate(${a}deg)`;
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
      <div className="bt__table">
        <svg className="bt__wood" viewBox="0 0 200 200" aria-hidden="true">
          <defs>
            <radialGradient id="bt-top" cx=".42" cy=".34" r=".75">
              <stop offset="0" stopColor="#8d5a33" />
              <stop offset=".6" stopColor="#66391d" />
              <stop offset="1" stopColor="#432310" />
            </radialGradient>
            <clipPath id="bt-clip"><circle cx="100" cy="100" r="91" /></clipPath>
          </defs>
          <circle cx="100" cy="106" r="95" fill="#050811" opacity=".55" />
          <circle cx="100" cy="100" r="96" fill="#2d170a" />
          <circle cx="100" cy="100" r="91" fill="url(#bt-top)" />
          <g clipPath="url(#bt-clip)" stroke="#351b0b" strokeOpacity=".5" fill="none">
            <path d="M0 46h200M0 82h200M0 118h200M0 154h200" strokeWidth="1.4" />
            <path d="M8 30q50-6 90 2t110-4M0 64q60 7 110 0t100 4M0 100q40-5 100 1t110-3M0 136q60 6 100-1t110 5M10 170q50-5 90 1t110-2" strokeOpacity=".28" />
          </g>
          <circle cx="100" cy="100" r="91" fill="none" stroke="#c98a4e" strokeOpacity=".35" strokeWidth="1.5" />
          {players.map((p, i) => {
            const a = (i * seg * Math.PI) / 180;
            const x = 100 + Math.sin(a) * 72;
            const y = 100 - Math.cos(a) * 72;
            const s = n > 8 ? 0.72 : 1;
            return (
              <g key={p.id} transform={`translate(${x} ${y}) scale(${s})`}>
                <circle cy="1.5" r="10.5" fill="#1d0e05" opacity=".45" />
                <circle r="9.5" fill="#dff1f4" fillOpacity=".35" stroke="#eefafc" strokeOpacity=".85" strokeWidth="1.4" />
                <circle r="6.6" fill="#a9dfd2" fillOpacity=".7" />
                <path d="M-5-4a7 7 0 0 1 5-3" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" />
              </g>
            );
          })}
        </svg>

        <button className="bt__spin" onClick={go} aria-label="병 돌리기">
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
            <text x="30" y="136" transform="rotate(90 30 136)" textAnchor="middle" dominantBaseline="central" fontFamily="'Black Han Sans', sans-serif" fontSize="19" fill="#1c6b41">
              한잔각
            </text>
            <path d="M14 92v92" stroke="#dcffe9" strokeOpacity=".5" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
        </button>

        {players.map((p, i) => {
          const a = (i * seg * Math.PI) / 180;
          const style = {
            '--c': p.color,
            left: `${50 + Math.sin(a) * 57}%`,
            top: `${50 - Math.cos(a) * 57}%`,
          } as CSSProperties;
          return (
            <span
              key={p.id}
              ref={(el) => {
                seats.current[i] = el;
              }}
              className={`bt__seat ${n > 8 ? 'is-small' : ''} ${picked === i ? 'is-picked' : ''} ${picked !== null && picked !== i ? 'is-out' : ''}`}
              style={style}
              aria-hidden="true"
            >
              {p.emoji}
            </span>
          );
        })}
      </div>

      <p className="bt__say" aria-live="polite">
        {busy ? '빙글빙글 돌아가는 중' : picked === null ? '병을 누르면 한 사람을 가리켜요' : <b style={{ color: players[picked].color }}>{players[picked].name} 당첨!</b>}
      </p>
    </div>
  );
}
