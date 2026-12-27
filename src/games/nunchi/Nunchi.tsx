import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../../domain/game';
import { Countdown } from '../../ui/Countdown';
import { GameLabel } from '../../ui/GameIcon';
import { sfx } from '../../ui/feedback';
import { assignKeys, seatOfCode } from '../../domain/keys';
import {
  applyPresses,
  initialNunchi,
  nextNumber,
  silentPlayers,
  type NunchiState,
} from './judge';
import './nunchi.css';
import { t } from '../../i18n';

/**
 * 이 안에 들어온 입력은 "동시에 외쳤다"로 본다.
 * 짧으면 명백한 충돌도 놓치고, 길면 눈치싸움이 아니라 순발력 싸움이 된다.
 */
const COLLIDE_MS = 120;

type Phase = 'brief' | 'countdown' | 'play';

export function Nunchi({ players, onFinish }: GameProps) {
  const total = players.length;
  const keys = useMemo(() => assignKeys(total), [total]);

  // 휴대폰에서는 자판 대신 화면의 자기 칸을 누른다. 여러 손가락이 한꺼번에 닿아도 칸마다 따로 받는다.
  const [touch] = useState(() => window.matchMedia('(pointer: coarse)').matches);

  const [phase, setPhase] = useState<Phase>('brief');
  const [state, setState] = useState<NunchiState>(initialNunchi);
  const [times, setTimes] = useState<number[]>([]);

  // 판정은 이벤트 핸들러 안에서 즉시 해야 해서 상태를 ref 로도 들고 간다
  const stateRef = useRef(state);
  const buffer = useRef<number[]>([]);
  const timer = useRef(0);
  const startedAt = useRef(0);
  const finished = useRef(false);

  // 키보드 단축키와 버튼 클릭이 겹쳐도 벌칙은 한 번만 뽑는다
  const finish = useCallback(
    (losers: number[]) => {
      if (finished.current) return;
      finished.current = true;
      onFinish(losers.map((i) => players[i].id));
    },
    [onFinish, players],
  );

  const flush = useCallback(() => {
    const batch = buffer.current;
    buffer.current = [];
    const prev = stateRef.current;
    const next = applyPresses(prev, batch, total);
    if (next === prev) return;

    stateRef.current = next;
    setState(next);

    if (next.called.length > prev.called.length) {
      setTimes((t) => [...t, performance.now() - startedAt.current]);
    }
    if (next.status === 'playing') sfx.call(next.called.length);
    else {
      if (next.status === 'collision') sfx.boom();
      sfx.bust();
    }
  }, [total]);

  const press = useCallback(
    (index: number) => {
      if (stateRef.current.status !== 'playing') return;
      buffer.current.push(index);
      if (timer.current) return; // 이미 열린 충돌 창에 합류
      timer.current = window.setTimeout(() => {
        timer.current = 0;
        flush();
      }, COLLIDE_MS);
    },
    [flush],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // 정적이 길어지면 심장 소리가 들리기 시작한다
  useEffect(() => {
    if (phase !== 'play' || state.status !== 'playing') return;
    let beat = 0;
    const id = window.setTimeout(() => {
      sfx.heart();
      beat = window.setInterval(sfx.heart, 1150);
    }, 2600);
    return () => {
      window.clearTimeout(id);
      window.clearInterval(beat);
    };
  }, [phase, state]);

  // ─── 키보드 ────────────────────────────────────────────────
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;

      if (phase === 'brief') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          setPhase('countdown');
        }
        return;
      }
      if (phase !== 'play') return;

      if (state.status !== 'playing') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          finish(state.losers);
        }
        return;
      }

      const seat = seatOfCode(keys, e.code);
      if (seat < 0) return;
      e.preventDefault();
      press(seat);
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish, keys, phase, press, state.losers, state.status]);

  if (phase === 'brief') {
    return <Brief players={players} keys={keys} touch={touch} onStart={() => setPhase('countdown')} />;
  }
  if (phase === 'countdown') {
    return (
      <Countdown
        icon="nunchi"
        title={t('눈치게임')}
        tagline={t('아무나, 아무 때나. 겹치면 같이 죽는다')}
        onDone={() => {
          startedAt.current = performance.now();
          setPhase('play');
        }}
      />
    );
  }

  const over = state.status !== 'playing';
  const left = silentPlayers(state, total);

  return (
    <div className={`stage nunchi ${over ? 'is-over' : ''} ${touch ? 'is-touch' : ''}`}>
      <div className="stage__head">
        <GameLabel id="nunchi">{t('눈치게임')}</GameLabel>
        <span className="nc-left">{t('{0}명 남음', left.length)}</span>
      </div>

      <div className="nc-board">
        {over ? (
          <div className="nc-verdict">
            <div className="nc-verdict__label display">
              {state.status === 'collision' ? t('동시에 외쳤다') : t('혼자 남았다')}
            </div>
            <div className="nc-verdict__who display">
              {state.losers.map((i) => players[i].name).join(', ')}
            </div>
            <div className="hint">
              {state.status === 'collision'
                ? t('{0}번을 같이 불렀다', nextNumber(state))
                : t('{0}번까지 나가는 동안 끝내 손이 안 나갔다', total - 1)}
            </div>
          </div>
        ) : (
          <>
            <div className="nc-dial">
              {/* 나간 사람 색으로 한 칸씩 찬다. 다 차면 남은 한 명이 걸린다 */}
              <svg viewBox="-50 -50 100 100" aria-hidden="true">
                {Array.from({ length: total - 1 }, (_, i) => {
                  const step = (Math.PI * 2) / (total - 1);
                  const pad = total > 2 ? 0.07 : 0.001;
                  const [a0, a1] = [i * step + pad, (i + 1) * step - pad];
                  const p = (a: number) => `${(Math.sin(a) * 46).toFixed(2)} ${(-Math.cos(a) * 46).toFixed(2)}`;
                  return (
                    <path
                      key={i}
                      d={`M${p(a0)}A46 46 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`}
                      fill="none"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      stroke={i < state.called.length ? players[state.called[i]].color : 'var(--line)'}
                    />
                  );
                })}
              </svg>
              <div key={state.called.length} className="nc-next display">
                {nextNumber(state)}
              </div>
            </div>
            <div className="nc-next__label">{state.called.length ? `${players[state.called[state.called.length - 1]].name} ${state.called.length}!` : t('먼저 외치는 사람이 1')}</div>
          </>
        )}
      </div>

      <div className={`nc-seats n${total}`}>
        {players.map((p, i) => {
          const order = state.called.indexOf(i);
          const lost = state.losers.includes(i);
          return (
            <button
              key={p.id}
              className={`nc-seat ${order >= 0 ? 'is-called' : ''} ${lost ? 'is-loser' : ''} ${over && !lost ? 'is-safe' : ''}`}
              style={{ '--seat': p.color, '--t': `${2.3 + ((i * 37) % 10) / 7}s`, '--d': `${-((i * 53) % 17) / 5}s` } as CSSProperties}
              onPointerDown={() => press(i)}
              disabled={over}
            >
              {order >= 0 && !lost && <span className="nc-seat__shout display">{order + 1}!</span>}
              {touch ? <span className="nc-seat__face">{p.emoji}</span> : <span className="nc-seat__key mono">{keys[i].toUpperCase()}</span>}
              <span className="nc-seat__name">{touch ? p.name : <><i className="nc-seat__mini">{p.emoji}</i> {p.name}</>}</span>
              <span className="nc-seat__state">
                {lost ? t('걸림') : order >= 0 ? fmt(times[order]) : over ? t('무사') : t('눈치 보는 중')}
              </span>
            </button>
          );
        })}
      </div>

      {over && (
        <div className="stage__foot">
          <button className="btn btn--danger btn--lg" onClick={() => finish(state.losers)}>
            {t('{0} 벌칙 뽑기', state.losers.map((i) => players[i].name).join(', '))}
          </button>
        </div>
      )}
    </div>
  );
}

function fmt(ms: number | undefined): string {
  return ms === undefined ? '' : t('{0}초', (ms / 1000).toFixed(1));
}

// ─── 시작 전 안내 ────────────────────────────────────────────
function Brief({
  players,
  keys,
  touch,
  onStart,
}: {
  players: GameProps['players'];
  keys: string[];
  touch: boolean;
  onStart: () => void;
}) {
  return (
    <div className="stage nunchi-brief">
      <div className="nc-brief__title display">{t('눈치게임')}</div>
      <ol className="nc-brief__rules">
        <li>{t('순서 없이, 아무나 다음 숫자를 외친다. {0} 누르면 외친 것이다.', touch ? t('화면에서 자기 칸을') : t('자기 키를'))}</li>
        <li>{t('두 명 이상이 동시에 누르면 그 사람들이 전부 걸린다.')}</li>
        <li>
          <b>{players.length - 1}</b>{t('번까지 나가면, 끝까지 안 누른 한 명이 걸린다.')}
        </li>
      </ol>

      <div className="nc-brief__keys">
        {players.map((p, i) => (
          <div key={p.id} className="nc-brief__row">
            <span className={`nc-brief__cap ${touch ? 'is-face' : 'mono'}`} style={{ borderColor: p.color, color: p.color }}>
              {touch ? p.emoji : keys[i].toUpperCase()}
            </span>
            <span>{touch ? p.name : `${p.emoji} ${p.name}`}</span>
          </div>
        ))}
      </div>

      <div className="hint center">{touch ? t('폰을 가운데 놓고, 각자 자기 칸 위에 손가락을 준비한다.') : t('키보드 앞에 둘러앉아 각자 자기 키에 손가락을 올린다.')}</div>

      <div className="stage__foot">
        <button className="btn btn--primary btn--lg" onClick={onStart}>
          {t('시작')}{' '}{!touch && <span className="nc-brief__space mono">Space</span>}
        </button>
      </div>
    </div>
  );
}
