import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../../domain/game';
import type { Player } from '../../domain/types';
import { mulberry32, pick } from '../../domain/rng';
import { BALANCE_QUESTIONS } from '../../data/balance';
import { burstFrom } from '../../ui/burst';
import { GameLabel } from '../../ui/GameIcon';
import { Handoff } from '../../ui/Handoff';
import { sfx } from '../../ui/feedback';
import './couple.css';
import { t } from '../../i18n';

type Phase = 'handoff-answer' | 'answer' | 'handoff-guess' | 'guess' | 'reveal';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 커플 전용. 한 명이 답을 고르고, 다른 한 명이 그 답을 맞힌다.
 *  - 맞히면 → 속마음 들킨 쪽이 마신다 ("그렇게 뻔해?")
 *  - 틀리면 → 못 맞힌 쪽이 마신다 ("이것도 몰라?")
 * 어느 쪽이든 한 명은 마시므로 판이 비지 않는다.
 */
export function CoupleBalance({ players, seed, onFinish }: GameProps) {
  const rand = useMemo(() => mulberry32(seed), [seed]);
  const question = useMemo(() => pick(BALANCE_QUESTIONS, rand), [rand]);
  const answererIdx = useMemo(() => (rand() < 0.5 ? 0 : 1), [rand]);
  const guesserIdx = answererIdx === 0 ? 1 : 0;

  const answerer = players[answererIdx];
  const guesser = players[guesserIdx];

  const [phase, setPhase] = useState<Phase>('handoff-answer');
  const [answer, setAnswer] = useState<'a' | 'b' | null>(null);
  const [guess, setGuess] = useState<'a' | 'b' | null>(null);

  const label = (key: 'a' | 'b') => (key === 'a' ? question.a : question.b);

  const [picked, setPicked] = useState<'a' | 'b' | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (phase === 'handoff-answer' || phase === 'handoff-guess') {
    const first = phase === 'handoff-answer';
    return (
      <Handoff
        player={first ? answerer : guesser}
        what={first ? t('솔직하게 하나 고르세요') : t('{0}의 답을 맞혀보세요', answerer.name)}
        done={first ? 0 : 1}
        total={2}
        onReady={() => setPhase(first ? 'answer' : 'guess')}
      />
    );
  }

  if (phase === 'reveal') {
    return <Reveal q={question.q} answerer={answerer} guesser={guesser} answer={label(answer!)} guess={label(guess!)} hit={answer === guess} onFinish={onFinish} />;
  }

  const isAnswering = phase === 'answer';
  const actor = isAnswering ? answerer : guesser;

  const choose = (key: 'a' | 'b') => {
    if (picked) return;
    sfx.tap();
    setPicked(key);
    // 고른 쪽이 화면을 덮은 다음 넘어간다
    timer.current = window.setTimeout(
      () => {
        sfx.whoosh();
        setPicked(null);
        if (isAnswering) {
          setAnswer(key);
          setPhase('handoff-guess');
        } else {
          setGuess(key);
          setPhase('reveal');
        }
      },
      calm() ? 120 : 480,
    );
  };

  return (
    <div className="stage cb">
      <div className="stage__head">
        <GameLabel id="couple-balance">{t('커플 밸런스')}</GameLabel>
        <span className="topbar__spacer" />
        <span style={{ color: actor.color }}>
          {actor.emoji} {actor.name}
        </span>
      </div>
      <div className="cb__ask">
        <div className="cb__q display">{question.q}</div>
        <div className="hint">{isAnswering ? t('내 마음 그대로 고르기') : t('{0}의 마음은 어느 쪽일까', answerer.name)}</div>
      </div>
      <div className="stage__body cb__options">
        {(['a', 'b'] as const).map((key) => (
          <button key={key} className={`cb__option is-${key} ${picked === null ? '' : picked === key ? 'is-picked' : 'is-gone'}`} onClick={() => choose(key)}>
            <span>{label(key)}</span>
          </button>
        ))}
        <span className="cb__vs display" aria-hidden="true">
          VS
        </span>
      </div>
    </div>
  );
}

interface RevealProps {
  q: string;
  answerer: Player;
  guesser: Player;
  answer: string;
  guess: string;
  hit: boolean;
  onFinish: GameProps['onFinish'];
}

/** 예상을 먼저 뒤집고, 뜸을 들였다가 진짜 답을 뒤집는다 */
function Reveal({ q, answerer, guesser, answer, guess, hit, onFinish }: RevealProps) {
  const loser = hit ? answerer : guesser;
  const [step, setStep] = useState(0);
  const heart = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (calm()) {
      setStep(3);
      return;
    }
    const at = (ms: number, f: () => void) => window.setTimeout(f, ms);
    const ids = [
      at(700, () => {
        setStep(1);
        sfx.whoosh();
      }),
      ...[1150, 1850, 2450].map((ms) => at(ms, sfx.heart)),
      at(2950, () => {
        setStep(2);
        sfx.whoosh();
      }),
      at(3700, () => {
        setStep(3);
        if (hit) {
          sfx.reveal();
          burstFrom(heart.current, ['#ff5c8d', '#ffb3c9', '#f2efe6'], { count: 90, speed: 760 });
        } else sfx.bust();
      }),
    ];
    return () => ids.forEach(clearTimeout);
  }, [hit]);

  const card = (who: Player, what: string, text: string, open: boolean) => (
    <div className={`cb__card ${open ? 'is-open' : ''}`} style={{ '--c': who.color } as CSSProperties}>
      <div className="cb__cardin">
        <span className="cb__cardback">
          <i>{who.emoji}</i>
          {t('{0}의 {1}', who.name, what)}
        </span>
        <span className="cb__cardface">
          {open && (
            <>
              <em>
                {t('{0} {1}의 {2}', who.emoji, who.name, what)}
              </em>
              <b>{text}</b>
            </>
          )}
        </span>
      </div>
    </div>
  );

  return (
    <div className="stage cb">
      <div className="stage__head">
        <GameLabel id="couple-balance">{t('커플 밸런스')}</GameLabel>
      </div>
      <div className="stage__body cb__reveal">
        <div className="cb__q display">{q}</div>
        {card(guesser, t('예상'), guess, step >= 1)}
        <svg ref={heart} className={`cb__heart ${step >= 3 ? (hit ? 'is-hit' : 'is-broken') : step >= 1 ? 'is-beating' : ''}`} viewBox="-50 -46 100 92" aria-hidden="true">
          <g className="cb__half is-left">
            <path d="M0 40C-26 20-44 4-44-16A23 23 0 0 1 0-24L-7-8 6 4-5 18z" fill="#ff5c8d" />
          </g>
          <g className="cb__half is-right">
            <path d="M0 40C26 20 44 4 44-16A23 23 0 0 0 0-24L-7-8 6 4-5 18z" fill="#f0447a" />
          </g>
          <path className="cb__gloss" d="M-34-14A14 14 0 0 1-20-29" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".6" />
        </svg>
        {card(answerer, t('진짜 답'), answer, step >= 2)}
        <div className={`cb__verdict ${hit ? 'is-hit' : ''}`} aria-live="polite">
          {step >= 3 && (
            <>
              <b className="display">{hit ? t('정확히 읽혔다') : t('빗나갔다')}</b>
              <span>{hit ? t('속마음 들킨 쪽이 마신다') : t('못 맞힌 쪽이 마신다')}</span>
            </>
          )}
        </div>
      </div>
      <div className="stage__foot cb__foot">
        {step >= 3 && (
          <button className="btn btn--danger btn--lg" onClick={() => onFinish([loser.id])}>
            {t('{0} 벌칙 뽑기', loser.name)}
          </button>
        )}
      </div>
    </div>
  );
}
