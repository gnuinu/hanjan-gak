import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../../domain/game';
import { assignKeys, seatOfCode } from '../../domain/keys';
import { mulberry32 } from '../../domain/rng';
import { sfx } from '../../ui/feedback';
import { GameLabel } from '../../ui/GameIcon';
import { RankList } from '../../ui/RankList';
import './reaction.css';
import { t } from '../../i18n';

const SPLIT_LIMIT = 4; // 5명부터는 화면 분할이 좁아져서 순차 플레이로 폴백

type Phase = 'wait' | 'go' | 'over';

/** 기다릴 때 켜져 있다가, 색이 켜지는 순간 번쩍하는 등 */
function Lamp({ on }: { on: boolean }) {
  return (
    <svg className={`rx-lamp ${on ? 'is-on' : ''}`} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="47" fill="#070a16" />
      <circle cx="50" cy="50" r="47" fill="none" stroke="#4a5276" strokeWidth="4" />
      <circle className="rx-lamp__glass" cx="50" cy="50" r="38" />
      <path d="M22 38A32 32 0 0 1 62 21A46 46 0 0 0 22 38z" fill="#fff" opacity=".4" />
    </svg>
  );
}

const speak = (ms: number) => (ms < 200 ? t('번개다') : ms < 280 ? t('빠르다') : ms < 380 ? t('무난') : ms < 550 ? t('한잔했네') : t('졸았다'));

export function Reaction({ players, seed, onFinish }: GameProps) {
  const split = players.length <= SPLIT_LIMIT;
  return split ? (
    <SplitReaction players={players} seed={seed} onFinish={onFinish} />
  ) : (
    <SoloReaction players={players} seed={seed} onFinish={onFinish} />
  );
}

/** 1.4~4.0초 사이 랜덤 대기. 예측이 안 돼야 한다. */
function useGreenLight(seed: number, round: number, onGreen: () => void) {
  useEffect(() => {
    const delay = 1400 + mulberry32(seed + round * 31)() * 2600;
    const id = window.setTimeout(onGreen, delay);
    return () => window.clearTimeout(id);
  }, [seed, round, onGreen]);
}

// ─── 4명 이하: 화면 분할 ──────────────────────────────────────────
function SplitReaction({ players, seed, onFinish }: GameProps) {
  const [phase, setPhase] = useState<Phase>('wait');
  const [times, setTimes] = useState<Record<string, number>>({});
  const [loserId, setLoserId] = useState<string | null>(null);
  const [reason, setReason] = useState<'slow' | 'false-start'>('slow');
  const greenAt = useRef(0);
  // 화면 분할은 손가락이 여러 개라야 되는데 PC 엔 마우스가 하나뿐이다.
  // 자리마다 키를 하나씩 줘서 키보드로도 같이 할 수 있게 한다.
  const keys = useMemo(() => assignKeys(players.length), [players.length]);

  const toGreen = useCallback(() => {
    greenAt.current = performance.now();
    setPhase('go');
    sfx.go();
  }, []);
  useGreenLight(seed, 0, toGreen);

  function tap(playerId: string) {
    if (phase === 'over') return;
    if (phase === 'wait') {
      setReason('false-start');
      setLoserId(playerId);
      setPhase('over');
      sfx.bust();
      return;
    }
    if (times[playerId] !== undefined) return;
    const ms = Math.round(performance.now() - greenAt.current);
    const next = { ...times, [playerId]: ms };
    setTimes(next);
    sfx.call(Object.keys(next).length);
    if (Object.keys(next).length === players.length) {
      const slowest = players.reduce((a, b) => (next[a.id] >= next[b.id] ? a : b));
      setReason('slow');
      setLoserId(slowest.id);
      setPhase('over');
      sfx.bust();
    }
  }

  // 최신 tap 을 리스너에 물려둔다 (리스너를 매번 다시 붙이지 않으려고)
  const tapRef = useRef(tap);
  useEffect(() => {
    tapRef.current = tap;
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;
      const seat = seatOfCode(keys, e.code);
      if (seat < 0) return;
      e.preventDefault();
      tapRef.current(players[seat].id);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keys, players]);

  const order = Object.keys(times).sort((a, b) => times[a] - times[b]);
  return (
    <div className={`stage reaction reaction--split n${players.length} is-${phase}`}>
      {players.map((p, i) => (
        <button
          key={p.id}
          className={`rx-zone ${i === 0 && players.length === 2 ? 'is-flipped' : ''} ${
            loserId === p.id ? 'is-loser' : ''
          } ${times[p.id] !== undefined ? 'is-tapped' : ''}`}
          style={{ '--c': p.color } as CSSProperties}
          onPointerDown={() => tap(p.id)}
        >
          <Lamp on={phase === 'go' && times[p.id] === undefined} />
          <span className="rx-zone__face">{p.emoji}</span>
          <span className="rx-zone__name">{p.name}</span>
          <span className="rx-zone__key mono">{keys[i].toUpperCase()}</span>
          <span className="rx-zone__state">
            {loserId === p.id
              ? reason === 'false-start'
                ? t('부정 출발')
                : t('꼴찌')
              : times[p.id] !== undefined
                ? t('{0}등', order.indexOf(p.id) + 1)
                : phase === 'go'
                  ? t('지금!')
                  : phase === 'over'
                    ? t('무사')
                    : t('색이 켜지면 탭')}
          </span>
          {times[p.id] !== undefined && <span className="rx-zone__ms mono">{times[p.id]}ms</span>}
        </button>
      ))}

      {phase === 'over' && loserId && (
        <div className="rx-result">
          <button className="btn btn--danger btn--lg" onClick={() => onFinish([loserId])}>
            {t('{0} 벌칙 뽑기', players.find((p) => p.id === loserId)!.name)}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── 5명 이상: 한 명씩 순차 ──────────────────────────────────────
function SoloReaction({ players, seed, onFinish }: GameProps) {
  const [turn, setTurn] = useState(0);
  const [phase, setPhase] = useState<'brief' | 'wait' | 'go' | 'shown' | 'done'>('brief');
  const [times, setTimes] = useState<number[]>([]);
  const greenAt = useRef(0);
  const player = players[turn];

  const toGreen = useCallback(() => {
    if (phase !== 'wait') return;
    greenAt.current = performance.now();
    setPhase('go');
    sfx.go();
  }, [phase]);
  useGreenLight(seed, turn, toGreen);

  function record(ms: number) {
    setTimes((t) => [...t, ms]);
    setPhase('shown');
  }

  function tap() {
    if (phase === 'brief') {
      sfx.tap();
      setPhase('wait');
    } else if (phase === 'wait') {
      sfx.bust();
      record(Infinity); // 부정 출발
    } else if (phase === 'go') {
      sfx.safe();
      record(Math.round(performance.now() - greenAt.current));
    } else if (phase === 'shown') {
      if (turn + 1 < players.length) {
        setTurn((t) => t + 1);
        setPhase('brief');
        return;
      }
      setPhase('done');
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.setTimeout(sfx.bust, calm ? 0 : players.length * 130 + 250);
    }
  }

  if (phase === 'done') {
    const worst = times.reduce((bi, t, i) => (t >= times[bi] ? i : bi), 0);
    const loser = players[worst];
    const slow = Math.max(1, ...times.filter(Number.isFinite));
    // 부정 출발은 맨 뒤. 여럿이면 나중에 한 사람이 걸린다
    const order = players.map((_, i) => i).sort((a, b) => (times[a] === times[b] ? a - b : times[a] - times[b]));
    return (
      <div className="stage reaction">
        <div className="stage__head">
          <GameLabel id="reaction">{t('빠른 순서')}</GameLabel>
        </div>
        <RankList
          rows={order.map((i) => {
            const foul = times[i] === Infinity;
            return { player: players[i], value: foul ? t('부정 출발') : `${times[i]}ms`, lost: i === worst, from: 0, width: foul ? 100 : (times[i] / slow) * 100 };
          })}
        />
        <div className="stage__foot rx-foot">
          <button className="btn btn--danger btn--lg" onClick={() => onFinish([loser.id])}>
            {t('{0} 벌칙 뽑기', loser.name)}
          </button>
        </div>
      </div>
    );
  }

  const ms = times[turn];
  return (
    <button className={`stage reaction reaction--solo is-${phase}`} style={{ '--c': player.color } as CSSProperties} onPointerDown={tap}>
      <div className="stage__head rx-solo__head">
        <GameLabel id="reaction">{t('반응 속도')}</GameLabel>
        <span className="topbar__spacer" />
        <span>
          {t('{0}/{1}번째', turn + 1, players.length)}
        </span>
      </div>
      <div className="rx-solo__center">
        <div className="rx-solo__who" key={turn}>
          <span className="rx-solo__face">{player.emoji}</span>
          <b>{player.name}</b>
        </div>
        <Lamp on={phase === 'go'} />
        <div className="rx-solo__msg display">
          {phase === 'brief' ? t('준비되면 탭') : phase === 'wait' ? t('아직…') : phase === 'go' ? t('지금!') : ms === Infinity ? t('부정 출발') : <span className="mono">{ms}ms</span>}
        </div>
        <div className="rx-solo__sub">
          {phase === 'brief'
            ? t('등이 켜지는 순간 다시 탭')
            : phase === 'wait'
              ? t('등이 켜질 때까지 기다려요')
              : phase === 'shown'
                ? t('{0}. 탭하면 {1}', ms === Infinity ? t('너무 급했다') : speak(ms), turn + 1 < players.length ? t('{0} 차례', players[turn + 1].name) : t('결과 보기'))
                : '\u00a0'}
        </div>
      </div>
    </button>
  );
}
