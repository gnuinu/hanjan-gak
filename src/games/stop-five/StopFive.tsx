import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../domain/game';
import { GameLabel } from '../../ui/GameIcon';
import { burstFrom } from '../../ui/burst';
import { sfx } from '../../ui/feedback';
import { RankList } from '../../ui/RankList';
import { Dial } from './Dial';
import {
  REVEAL_MS,
  TARGET_MS,
  TIMEOUT_MS,
  errorOf,
  formatGap,
  formatSec,
  isTimeout,
  losers,
  ranking,
  verdictOf,
} from './judge';
import './stop.css';
import { t } from '../../i18n';

/** 시작 탭이 튀어서 곧바로 멈춰 버리는 걸 막는다 */
const GUARD_MS = 300;

type Phase = 'brief' | 'run' | 'judged' | 'done';

/** 덮개가 열리고 바늘이 제자리로 가는 시간 */
const REVEAL_ANIM = 1100;

/**
 * 5초 정지. 운이 아니라 몸속 시계로 겨루는 판이라 한 명씩 돌아가며 한다.
 * 폰을 넘겨 가며 하는 자리를 기준으로 짰고, 마우스·스페이스바로도 된다.
 */
export function StopFive({ players, onFinish }: GameProps) {
  const [turn, setTurn] = useState(0);
  const [phase, setPhase] = useState<Phase>('brief');
  const [stops, setStops] = useState<number[]>([]);
  const [shown, setShown] = useState(0); // 공개 구간 동안만 흐르는 숫자
  const [swept, setSwept] = useState(0); // 결과를 보여 줄 때 바늘이 가리키는 시각
  const startedAt = useRef(0);
  const dialBox = useRef<HTMLDivElement>(null);
  const calm = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches);

  const record = useCallback((ms: number) => {
    setStops((prev) => [...prev, ms]);
    setSwept(Math.min(REVEAL_MS, ms));
    setPhase('judged');
    sfx.tap();
  }, []);

  useEffect(() => {
    if (phase !== 'run') return;

    // 숫자는 공개 구간까지만 갱신하고, 그 뒤로는 화면이 아무 정보도 주지 않는다.
    let raf = 0;
    const tick = () => {
      const ms = performance.now() - startedAt.current;
      if (ms >= REVEAL_MS) {
        setShown(REVEAL_MS);
        return;
      }
      setShown(ms);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const id = window.setTimeout(() => record(TIMEOUT_MS), TIMEOUT_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(id);
    };
  }, [phase, record]);

  function press() {
    if (phase === 'brief') {
      startedAt.current = performance.now(); // 재는 건 탭한 그 순간부터
      setShown(0);
      setPhase('run');
      sfx.go();
      return;
    }
    if (phase === 'run') {
      const ms = performance.now() - startedAt.current;
      if (ms < GUARD_MS) return;
      record(Math.round(Math.min(ms, TIMEOUT_MS)));
    }
  }

  // 멈춘 뒤에야 덮개가 열리고, 바늘이 멈춘 자리까지 달려간다
  const last = stops[stops.length - 1];
  useEffect(() => {
    if (phase !== 'judged') return;
    const from = Math.min(REVEAL_MS, last);
    const wait = 260;
    const t0 = performance.now();
    let raf = 0;
    let sec = Math.floor(from / 500);
    const step = (now: number) => {
      const t = calm.current ? 1 : Math.min(1, Math.max(0, (now - t0 - wait) / (REVEAL_ANIM - wait)));
      const ms = from + (last - from) * (1 - (1 - t) ** 3);
      setSwept(ms);
      if (Math.floor(ms / 500) !== sec) {
        sec = Math.floor(ms / 500);
        sfx.ratchet();
      }
      if (t < 1) {
        raf = requestAnimationFrame(step);
        return;
      }
      if (errorOf(last) <= 50) {
        sfx.reveal();
        burstFrom(dialBox.current, ['#ffb020', '#2e9e6b', '#f2efe6'], { count: 80 });
      } else if (errorOf(last) > 1200) sfx.bust();
      else sfx.safe();
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, last]);

  // 최신 press 를 리스너에 물려둔다 (리스너를 매번 다시 붙이지 않으려고)
  const pressRef = useRef(press);
  useEffect(() => {
    pressRef.current = press;
  });

  useEffect(() => {
    // PC 로 열었을 땐 스페이스바가 제일 편하다. 초점이 어디에 있든 먹혀야 해서
    // 탭 영역이 아니라 창에 건다. 버튼에 걸면 "다음"을 누른 뒤 초점이 날아가서 안 먹는다.
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (phase !== 'brief' && phase !== 'run') return;
      e.preventDefault();
      pressRef.current();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  function next() {
    if (turn + 1 >= players.length) {
      setPhase('done');
      window.setTimeout(sfx.bust, calm.current ? 0 : players.length * 130 + 250);
      return;
    }
    setTurn((t) => t + 1);
    setPhase('brief');
  }

  if (phase === 'done') {
    const order = ranking(stops);
    const lost = losers(stops);
    // 막대는 가장 많이 빗나간 사람이 끝까지 가도록 잡는다
    const span = Math.max(300, ...stops.map(errorOf));
    return (
      <div className="stage stop stop--done">
        <div className="stage__head">
          <GameLabel id="stop-five">{t('5초에 가까운 순서')}</GameLabel>
        </div>
        <RankList
          middle
          head={
            <div className="stop__axis" aria-hidden="true">
              <span>{t('빨랐다')}</span>
              <b>{t('5초')}</b>
              <span>{t('늦었다')}</span>
            </div>
          }
          rows={order.map((i) => {
            const ms = stops[i];
            const gap = (ms - TARGET_MS) / span;
            return {
              player: players[i],
              value: isTimeout(ms) ? t('시간 초과') : t('{0}초', formatSec(ms)),
              sub: isTimeout(ms) ? '' : formatGap(ms),
              lost: lost.includes(i),
              from: 50 + Math.min(0, gap) * 50,
              width: Math.max(0.6, Math.abs(gap) * 50),
              toLeft: gap < 0,
            };
          })}
        />
        <div className="stage__foot">
          <button className="btn btn--danger btn--lg" onClick={() => onFinish(lost.map((i) => players[i].id))}>
            {t('{0} 벌칙 뽑기', lost.map((i) => players[i].name).join(', '))}
          </button>
        </div>
      </div>
    );
  }

  const player = players[turn];
  const judged = phase === 'judged';
  const settled = judged && swept === last;
  const blind = phase === 'run' && shown >= REVEAL_MS;
  const marks = stops.slice(0, turn).map((ms, i) => ({ ms: Math.min(ms, 9800), color: players[i].color }));
  const body = (
    <>
      <div className="stage__head stop__head">
        <GameLabel id="stop-five">{t('5초 정지')}</GameLabel>
        <span className="topbar__spacer" />
        <span className="muted">
          {t('{0}/{1}번째', turn + 1, players.length)}
        </span>
      </div>

      <div className="stop__center">
        <div className="stop__who" key={turn}>
          <span className="stop__face" style={{ borderColor: player.color }}>{player.emoji}</span>
          <b style={{ color: player.color }}>{player.name}</b>
        </div>
        <div className="stop__dial" ref={dialBox}>
          <Dial ms={judged ? Math.min(swept, 9800) : phase === 'run' ? shown : 0} shut={blind} marks={marks} color={player.color} judged={settled} />
        </div>
        <div className="stop__say">
          {phase === 'brief' ? (
            <>
              <div className="stop__cue display">{t('탭하면 시작')}</div>
              <div className="stop__target">{t('{0}초에 다시 탭', formatSec(TARGET_MS))}</div>
            </>
          ) : phase === 'run' ? (
            <>
              {/* 가린 뒤에는 화면에 아무 박자도 두지 않는다. 깜빡이는 게 하나라도
                  있으면 그걸 세면서 맞추게 돼서 게임이 아니게 된다. */}
              <div className="stop__cue display mono">{blind ? '??' : formatSec(shown)}</div>
              <div className="stop__target">{blind ? t('감으로 {0}초에 탭', formatSec(TARGET_MS)) : t('2초까지만 보인다')}</div>
            </>
          ) : (
            <>
              <div className="stop__cue display mono is-result">{isTimeout(last) && settled ? t('시간 초과') : t('{0}초', formatSec(swept))}</div>
              <div className={`stop__verdict ${settled ? 'is-in' : ''}`}>
                {!isTimeout(last) && <span className="mono">{formatGap(last)}</span>}
                <b>{verdictOf(last)}</b>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );

  if (judged) {
    return (
      <div className="stage stop">
        {body}
        <div className="stage__foot stop__foot">
          <button className="btn btn--primary btn--lg" onClick={next} disabled={!settled}>
            {turn + 1 >= players.length ? t('결과 보기') : t('다음은 {0}', players[turn + 1].name)}
          </button>
        </div>
      </div>
    );
  }
  return (
    <button className="stage stop stop--play" onPointerDown={press} aria-label={phase === 'brief' ? t('탭해서 시작') : t('탭해서 정지')}>
      {body}
      <div className="stop__foot" />
    </button>
  );
}
