import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../../domain/game';
import { mulberry32 } from '../../domain/rng';
import { GameIcon, GameLabel } from '../../ui/GameIcon';
import { explode } from '../../ui/burst';
import { sfx } from '../../ui/feedback';
import './bomb.css';
import { t } from '../../i18n';

/** 몇 명이든 마지막 줄이 휑하지 않은 칸 수 */
const colsFor = (n: number) => (n === 4 ? 2 : n <= 6 || n === 9 ? 3 : 4);

/** 심지 길이. 그림 좌표 기준 */
const ROPE = 250;
const ropeAt = (t: number) => [18 + t * ROPE, 30 + Math.sin(t * Math.PI * 2.5) * 7] as const;
const ROPE_PATH = Array.from({ length: 41 }, (_, i) => ropeAt(i / 40).map((v) => v.toFixed(1)).join(' ')).join('L');

type Phase = 'deal' | 'pick' | 'lift' | 'lit' | 'boom';

export function BombCard({ players, seed, onFinish }: GameProps) {
  const count = players.length;
  const bombIndex = useMemo(() => Math.floor(mulberry32(seed)() * count), [seed, count]);
  const [calm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  const [phase, setPhase] = useState<Phase>(calm ? 'pick' : 'deal');
  const [lifted, setLifted] = useState(-1);
  const [opened, setOpened] = useState<number[]>([]);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const timers = useRef<number[]>([]);
  const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, calm ? 0 : ms));

  // 카드는 사람 수만큼이고 폭탄에서 끝나므로 한 바퀴를 넘지 않는다
  const boom = phase === 'boom' || phase === 'lit';
  const turn = boom ? opened.length - 1 : opened.length;
  const current = players[turn];
  const left = count - opened.length;
  const odds = 1 / Math.max(1, left);

  useEffect(() => {
    if (calm) return;
    const ids = Array.from({ length: count }, (_, i) => window.setTimeout(sfx.whoosh, i * 70));
    ids.push(window.setTimeout(() => setPhase('pick'), count * 70 + 380));
    return () => ids.forEach(clearTimeout);
  }, [calm, count]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // 셋 중 하나보다 위험해지면 심장이 뛴다
  useEffect(() => {
    if (phase !== 'pick' || left > 3 || left === count) return;
    sfx.heart();
    const id = window.setInterval(sfx.heart, left === 1 ? 560 : left === 2 ? 760 : 1000);
    return () => window.clearInterval(id);
  }, [phase, left, count]);

  function flip(i: number) {
    if (phase !== 'pick' || opened.includes(i)) return;
    sfx.tap();
    setLifted(i);
    setPhase('lift');
    // 뜸 들이는 시간은 폭탄이든 아니든 똑같다. 확률에만 따라 길어진다
    later(340 + odds * 800, () => {
      setLifted(-1);
      setOpened((prev) => [...prev, i]);
      sfx.whoosh();
      if (i !== bombIndex) {
        later(180, sfx.safe);
        setPhase('pick');
        return;
      }
      setPhase('lit');
      later(200, () => sfx.fuse(0.75));
      later(980, () => {
        setPhase('boom');
        sfx.boom();
        const r = cards.current[i]?.getBoundingClientRect();
        if (r) explode(r.left + r.width / 2, r.top + r.height / 2, r.width);
      });
    });
  }

  const cols = colsFor(count);
  const cell = (i: number) => [i % cols, Math.floor(i / cols)];
  const burnt = phase === 'boom' ? 1 : opened.length / count;
  const [sx, sy] = ropeAt(burnt);

  return (
    <div className={`stage ${phase === 'boom' ? 'bomb-flash' : ''}`}>
      <div className="stage__head">
        <GameLabel id="bomb-card">{t('폭탄 카드')}</GameLabel>
        <span className="topbar__spacer" />
        <span className="muted">{boom ? t('{0}장 만에 터짐', opened.length) : t('터질 확률 {0}%', Math.round(100 * odds))}</span>
      </div>

      <div className={`stage__body bomb is-${phase === 'deal' ? 'dealing' : phase}`} style={{ '--odds': odds } as CSSProperties}>
        <svg className="bomb__fuse" viewBox="0 0 320 60" aria-hidden="true">
          <path d={`M${ROPE_PATH}`} fill="none" stroke="#3a2f3a" strokeWidth="3" strokeDasharray="2 5" strokeLinecap="round" />
          <path className="bomb__rope" d={`M${ROPE_PATH}`} pathLength="1" fill="none" stroke="#d8b483" strokeWidth="5.5" strokeLinecap="round" strokeDasharray="1 1" strokeDashoffset={-burnt} />
          <path className="bomb__rope" d={`M${ROPE_PATH}`} pathLength="1" fill="none" stroke="#8a6238" strokeWidth="1.4" strokeDasharray="1 1" strokeDashoffset={-burnt} />
          <g transform="translate(268 6)">
            {phase === 'boom' ? <circle cx="22" cy="24" r="20" fill="#2a1a1c" /> : <BombDrawing />}
          </g>
          {phase !== 'boom' && (
            <g className="bomb__spark" style={{ transform: `translate(${sx}px, ${sy}px)` }}>
              <circle r="15" fill="#ff8a2a" opacity=".28" />
              <g>
                {Array.from({ length: 8 }, (_, k) => (
                  <path key={k} d={`M0 0L${Math.cos((k * Math.PI) / 4) * (k % 2 ? 9 : 14)} ${Math.sin((k * Math.PI) / 4) * (k % 2 ? 9 : 14)}`} stroke="#ffd27a" strokeWidth="2" strokeLinecap="round" />
                ))}
                <circle r="4.6" fill="#fff6d8" />
              </g>
            </g>
          )}
        </svg>

        <div className="bomb__turn" aria-live="polite">
          {phase === 'boom' ? (
            <span className="bomb__boom-label display">{t('터졌다!')}</span>
          ) : (
            <span key={turn} className="bomb__now">
              <span className="bomb__face" style={{ borderColor: current.color }}>{current.emoji}</span>
              <span>
                <b style={{ color: current.color }}>{current.name}</b> {phase === 'lit' ? t('어…?') : phase === 'lift' ? t('두근두근') : left === 1 ? t('남은 건 한 장') : t('차례, 한 장 고르세요')}
              </span>
            </span>
          )}
        </div>

        <div className="bomb__grid" style={{ '--cols': cols, '--rows': Math.ceil(count / cols) } as CSSProperties}>
          {Array.from({ length: count }, (_, i) => {
            const isOpen = opened.includes(i);
            const isBomb = isOpen && i === bombIndex;
            const who = isOpen ? players[opened.indexOf(i)] : null;
            const [x, y] = cell(i);
            const [bx, by] = boom ? cell(bombIndex) : [0, 0];
            return (
              <button
                key={i}
                ref={(el) => {
                  cards.current[i] = el;
                }}
                className={`bomb__card ${isOpen ? 'is-open' : ''} ${isBomb ? 'is-bomb' : ''} ${lifted === i ? 'is-lifted' : ''}`}
                style={{ '--i': i, '--dx': x - (cols - 1) / 2, '--bx': x - bx, '--by': y - by, '--br': `${(x - bx) * 9 + (y - by) * 7}deg` } as CSSProperties}
                onClick={() => flip(i)}
                disabled={isOpen || phase !== 'pick'}
                aria-label={isOpen ? t('{0}번 카드, {1}', i + 1, isBomb ? t('폭탄') : t('통과')) : t('{0}번 카드', i + 1)}
              >
                <span className="bomb__inner">
                  <span className="bomb__back">
                    <span>{i + 1}</span>
                  </span>
                  <span className="bomb__front">
                    {/* 뒤집기 전에는 비워 둔다. 화면 낭독기나 검사 도구로 미리 볼 수 없게 */}
                    {isOpen && (
                      <>
                        {isBomb && phase === 'boom' ? <span className="bomb__loser">{who!.emoji}</span> : <GameIcon id={isBomb ? 'bomb-card' : 'glass'} />}
                        <span className="bomb__who">{isBomb || count > 6 ? who!.name : t('{0} 통과', who!.name)}</span>
                      </>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="stage__foot bomb__foot">
        {phase === 'boom' && (
          <button className="btn btn--danger btn--lg" onClick={() => onFinish([current.id])}>
            {t('{0} 벌칙 뽑기', current.name)}
          </button>
        )}
      </div>
    </div>
  );
}

function BombDrawing() {
  return (
    <>
      <circle cx="22" cy="24" r="20" fill="#39415f" />
      <path d="M4 31a20 20 0 0 0 37-1 24 24 0 0 1-37 1z" fill="#1d233b" />
      <path d="M9 18a15 15 0 0 1 9-9" stroke="#9aa5cb" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M-3 18l7-5 7 10-7 5z" fill="#5a648c" />
    </>
  );
}
