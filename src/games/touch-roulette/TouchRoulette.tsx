import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../../domain/game';
import { mulberry32, shuffle } from '../../domain/rng';
import { GameLabel } from '../../ui/GameIcon';
import { burstFrom } from '../../ui/burst';
import { sfx } from '../../ui/feedback';
import './touch.css';
import { t } from '../../i18n';

const HOLD_MS = 3000;
/** 불빛이 손가락 사이를 옮겨 다니는 횟수와 시간 */
const HOP_MS = 2400;

type Mode = 'one' | 'teams';

interface Dot {
  pointerId: number;
  x: number;
  y: number;
  playerIndex: number;
}

export function TouchRoulette({ players, seed, onFinish }: GameProps) {
  const [mode, setMode] = useState<Mode>('one');
  const [dots, setDots] = useState<Dot[]>([]);
  const [progress, setProgress] = useState(0);
  const [picked, setPicked] = useState<number | null>(null); // playerIndex
  const [teams, setTeams] = useState<number[][] | null>(null);
  const [sheet, setSheet] = useState(false); // 팀 이름표는 손가락 색이 갈린 다음에

  // 다 차면 손가락을 떼도 자리가 남고, 불빛이 돌며 한 명을 고른다
  const [lit, setLit] = useState<number | null>(null);
  const locked = useRef(false);
  const timers = useRef<number[]>([]);
  const heart = useRef(0);

  const areaRef = useRef<HTMLDivElement>(null);
  const startedAt = useRef(0);
  const raf = useRef(0);
  const done = picked !== null || teams !== null;

  // 손가락이 2개 이상 올라와 있는 동안만 게이지가 찬다.
  useEffect(() => {
    if (done) return;
    if (dots.length < 2) {
      setProgress(0);
      cancelAnimationFrame(raf.current);
      return;
    }
    startedAt.current = performance.now();
    heart.current = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - startedAt.current) / HOLD_MS);
      setProgress(p);
      if (p * 5 > heart.current) {
        heart.current++;
        sfx.heart();
      }
      if (p >= 1) {
        fire();
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dots.length, done, mode]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function fire() {
    locked.current = true;
    const rand = mulberry32(seed + dots.length);
    const indices = dots.map((d) => d.playerIndex);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, calm ? 0 : ms));

    if (mode === 'one') {
      const at = Math.floor(rand() * indices.length);
      // 뒤로 갈수록 느려지다가 정해진 사람에서 멈춘다
      const n = indices.length;
      const hops = Math.ceil(16 / n) * n + at;
      for (let k = 0; !calm && k <= hops; k++) {
        later(HOP_MS * (k / hops) ** 2.3, () => {
          setLit(indices[k % n]);
          sfx.ratchet();
        });
      }
      later(HOP_MS + 520, () => {
        setPicked(indices[at]);
        sfx.bust();
      });
    } else {
      const order = shuffle(indices, rand);
      const half = Math.ceil(order.length / 2);
      const split = [order.slice(0, half), order.slice(half)];
      setTeams(split);
      sfx.reveal();
      later(1300, () => setSheet(true));
    }
  }

  function freeIndex(current: Dot[]): number | null {
    const used = new Set(current.map((d) => d.playerIndex));
    for (let i = 0; i < players.length; i++) if (!used.has(i)) return i;
    return null; // 인원수보다 손가락이 많으면 무시
  }

  const onDown = (e: React.PointerEvent) => {
    if (done || locked.current) return;
    try {
      // 손가락이 영역 밖으로 나가도 계속 추적한다. 실패해도 게임은 굴러간다.
      areaRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    setDots((prev) => {
      if (prev.some((d) => d.pointerId === e.pointerId)) return prev;
      const slot = freeIndex(prev);
      if (slot === null) return prev;
      sfx.tap();
      return [...prev, { pointerId: e.pointerId, x: e.clientX, y: e.clientY, playerIndex: slot }];
    });
  };

  const onMove = (e: React.PointerEvent) => {
    if (locked.current) return;
    setDots((prev) =>
      prev.map((d) => (d.pointerId === e.pointerId ? { ...d, x: e.clientX, y: e.clientY } : d)),
    );
  };

  const onUp = (e: React.PointerEvent) => {
    if (done || locked.current) return;
    setDots((prev) => prev.filter((d) => d.pointerId !== e.pointerId));
  };

  // 뽑힌 손가락에서 조각이 터진다
  useEffect(() => {
    if (picked === null) return;
    burstFrom(document.querySelector('.touch__dot.is-hit'), [players[picked].color, '#ffb020', '#f2efe6'], { count: 110, speed: 820 });
  }, [picked, players]);

  return (
    <div className="stage">
      <div className="stage__head">
        <GameLabel id="touch-roulette">{t('손가락 룰렛')}</GameLabel>
        <span className="topbar__spacer" />
        {!done && progress < 1 && (
          <div className="seg">
            <button className={mode === 'one' ? 'is-on' : ''} onClick={() => setMode('one')}>
              {t('당첨 1명')}
            </button>
            <button className={mode === 'teams' ? 'is-on' : ''} onClick={() => setMode('teams')}>
              {t('팀 나누기')}
            </button>
          </div>
        )}
      </div>

      <div
        className="stage__body touch"
        ref={areaRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {dots.length === 0 && !done && (
          <div className="touch__guide">
            {players.map((p, i) => {
              const a = ((i + 0.5) / players.length) * Math.PI * 2;
              return (
                <span
                  key={p.id}
                  className="touch__ghost"
                  style={{ borderColor: p.color, left: `${50 + Math.sin(a) * 34}%`, top: `${50 - Math.cos(a) * 37}%`, animationDelay: `${i * 0.18}s` }}
                >
                  {p.emoji}
                </span>
              );
            })}
            <div className="display touch__guide-big">{t('다같이 손가락을 대세요')}</div>
            <div className="muted">
              {window.matchMedia('(any-pointer: coarse)').matches ? t('두 명 이상, 3초 동안 그대로') : t('여러 손가락이 닿아야 해서 휴대폰이나 태블릿에서 할 수 있어요')}
            </div>
          </div>
        )}

        {teams && !sheet && (
          <svg className="touch__links" aria-hidden="true">
            {teams.map((team, i) => (
              <polygon key={i} className={i === 0 ? 'is-a' : 'is-b'} points={team.map((idx) => dots.find((d) => d.playerIndex === idx)!).map((d) => `${d.x},${d.y}`).join(' ')} />
            ))}
          </svg>
        )}
        {dots.map((d) => {
          const p = players[d.playerIndex];
          const isHit = picked === d.playerIndex;
          const team = teams ? (teams[0].includes(d.playerIndex) ? 'is-a' : 'is-b') : '';
          return (
            <div
              key={d.pointerId}
              className={`touch__dot ${team} ${lit === d.playerIndex && picked === null ? 'is-lit' : ''} ${isHit ? 'is-hit' : ''} ${picked !== null && !isHit ? 'is-dim' : ''}`}
              style={{ left: d.x, top: d.y, '--c': p.color } as CSSProperties}
            >
              {isHit && <i className="touch__wave" />}
              <svg className="touch__ring" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="46" />
                <circle className="is-fill" cx="50" cy="50" r="46" pathLength="1" strokeDasharray="1 1" strokeDashoffset={1 - progress} />
              </svg>
              <span className="touch__dot-emoji">{p.emoji}</span>
              <span className="touch__dot-name">{p.name}</span>
            </div>
          );
        })}

        {teams && sheet && (
          <div className="touch__teams">
            {teams.map((team, i) => (
              <div className="touch__team" key={i}>
                <div className="touch__team-h display">{i === 0 ? t('A팀') : t('B팀')}</div>
                {team.map((idx) => (
                  <div key={idx} style={{ color: players[idx].color }}>
                    {players[idx].emoji} {players[idx].name}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {!done && dots.length > 0 && (
          <div className="touch__say display">{progress >= 1 ? t('누구냐…') : dots.length < 2 ? t('한 명 더!') : t('떼지 마세요')}</div>
        )}
      </div>

      <div className="stage__foot stack touch__foot">
        {picked !== null && (
          <button
            className="btn btn--danger btn--lg"
            onClick={() => onFinish([players[picked].id])}
          >
            {t('{0} 당첨, 벌칙 뽑기', players[picked].name)}
          </button>
        )}
        {teams && sheet && (
          <button className="btn btn--ghost btn--lg" onClick={() => onFinish([])}>
            {t('팀 확인 완료')}
          </button>
        )}
        {!done && progress < 1 && (
          <button className="btn btn--quiet" onClick={() => setDots([])}>
            {t('손가락 초기화')}
          </button>
        )}
      </div>
    </div>
  );
}
