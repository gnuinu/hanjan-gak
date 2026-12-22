import { useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../../domain/game';
import { mulberry32 } from '../../domain/rng';
import { GameIcon, GameLabel } from '../../ui/GameIcon';
import { burstFrom } from '../../ui/burst';
import { sfx } from '../../ui/feedback';
import './bomb.css';

/** 몇 명이든 마지막 줄이 휑하지 않은 칸 수 */
const colsFor = (n: number) => (n === 4 ? 2 : n <= 6 || n === 9 ? 3 : 4);

export function BombCard({ players, seed, onFinish }: GameProps) {
  const count = players.length;
  const bombIndex = useMemo(() => Math.floor(mulberry32(seed)() * count), [seed, count]);

  const [opened, setOpened] = useState<number[]>([]);
  const [turn, setTurn] = useState(0);
  const [boom, setBoom] = useState<number | null>(null);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);

  const current = players[turn % players.length];
  const left = count - opened.length;

  function flip(i: number) {
    if (opened.includes(i) || boom !== null) return;
    setOpened((prev) => [...prev, i]);
    if (i === bombIndex) {
      setBoom(turn % players.length);
      sfx.boom();
      // 카드가 반쯤 뒤집혔을 때 터진다
      window.setTimeout(() => burstFrom(cards.current[i], ['#e4483c', '#ff8a3d', '#ffd84d', '#f2efe6'], { count: 110, speed: 900 }), 170);
    } else {
      sfx.safe();
      setTurn((t) => t + 1);
    }
  }

  return (
    <div className={`stage ${boom !== null ? 'bomb-flash' : ''}`}>
      <div className="stage__head">
        <GameLabel id="bomb-card">폭탄 카드</GameLabel>
        <span className="topbar__spacer" />
        <span className="muted">{boom !== null ? `${opened.length}장 만에 터짐` : `터질 확률 ${Math.round(100 / Math.max(1, left))}%`}</span>
      </div>

      <div className={`stage__body bomb ${boom !== null ? 'is-boom' : ''}`}>
        <div className="bomb__turn" aria-live="polite">
          {boom === null ? (
            <>
              <span className="bomb__face" style={{ borderColor: current.color }}>{current.emoji}</span>
              <span>
                <b style={{ color: current.color }}>{current.name}</b> 차례, 한 장 고르세요
              </span>
            </>
          ) : (
            <span className="bomb__boom-label display">터졌다!</span>
          )}
        </div>

        <div className="bomb__grid" style={{ '--cols': colsFor(count) } as CSSProperties}>
          {Array.from({ length: count }, (_, i) => {
            const isOpen = opened.includes(i);
            const isBomb = i === bombIndex;
            const who = isOpen ? players[opened.indexOf(i) % players.length] : null;
            return (
              <button
                key={i}
                ref={(el) => {
                  cards.current[i] = el;
                }}
                className={`bomb__card ${isOpen ? 'is-open' : ''} ${isOpen && isBomb ? 'is-bomb' : ''}`}
                onClick={() => flip(i)}
                disabled={isOpen || boom !== null}
                aria-label={isOpen ? `${i + 1}번 카드, ${isBomb ? '폭탄' : '통과'}` : `${i + 1}번 카드`}
              >
                <span className="bomb__inner">
                  <span className="bomb__back">
                    <span>{i + 1}</span>
                  </span>
                  <span className="bomb__front">
                    {/* 뒤집기 전에는 비워 둔다. 화면 낭독기나 검사 도구로 미리 볼 수 없게 */}
                    {isOpen && (
                      <>
                        <GameIcon id={isBomb ? 'bomb-card' : 'glass'} />
                        <span className="bomb__who">{isBomb ? who!.name : `${who!.name} 통과`}</span>
                      </>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="stage__foot">
        {boom !== null && (
          <button className="btn btn--danger btn--lg" onClick={() => onFinish([players[boom].id])}>
            {players[boom].name} 벌칙 뽑기
          </button>
        )}
      </div>
    </div>
  );
}
