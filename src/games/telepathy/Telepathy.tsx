import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../../domain/game';
import { mulberry32, pick } from '../../domain/rng';
import { TOPICS } from '../../data/topics';
import { judgeTelepathy } from './judge';
import { burstFrom } from '../../ui/burst';
import { GameLabel } from '../../ui/GameIcon';
import { Handoff } from '../../ui/Handoff';
import { sfx } from '../../ui/feedback';
import './telepathy.css';
import { t } from '../../i18n';

type Phase = 'handoff' | 'answer' | 'reveal';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Telepathy({ players, seed, onFinish }: GameProps) {
  const topic = useMemo(() => pick(TOPICS, mulberry32(seed)), [seed]);
  const [turn, setTurn] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [phase, setPhase] = useState<Phase>('handoff');
  const [chosen, setChosen] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const player = players[turn];

  function choose(optionIndex: number) {
    if (chosen !== null) return;
    sfx.tap();
    setChosen(optionIndex);
    // 고른 답이 접혀 사라진 다음에 폰을 넘긴다
    timer.current = window.setTimeout(
      () => {
        sfx.whoosh();
        const next = [...answers, optionIndex];
        setAnswers(next);
        setChosen(null);
        if (next.length === players.length) setPhase('reveal');
        else {
          setTurn((t) => t + 1);
          setPhase('handoff');
        }
      },
      calm() ? 120 : 420,
    );
  }

  if (phase === 'reveal') {
    return <Reveal players={players} answers={answers} q={topic.q} options={topic.options} onFinish={onFinish} />;
  }

  if (phase === 'handoff') {
    return <Handoff player={player} what={t('남들 몰래 하나만 고르세요')} done={turn} total={players.length} onReady={() => setPhase('answer')} />;
  }

  return (
    <div className="stage tp">
      <div className="stage__head">
        <GameLabel id="telepathy">{t('텔레파시')}</GameLabel>
        <span className="topbar__spacer" />
        <span style={{ color: player.color }}>
          {player.emoji} {player.name}
        </span>
      </div>
      <div className="stage__body tp__choose">
        <div className="tp__q display">{topic.q}</div>
        <div className={`tp__options n${topic.options.length}`}>
          {topic.options.map((opt, i) => (
            <button key={opt} className={`tp__option o${i} ${chosen === null ? '' : chosen === i ? 'is-chosen' : 'is-gone'}`} onClick={() => choose(i)}>
              {opt}
            </button>
          ))}
        </div>
        <div className="hint center">{t('다수와 같은 답을 골라야 산다. 소수파가 마신다.')}</div>
      </div>
    </div>
  );
}

function Reveal({ players, answers, q, options, onFinish }: { players: GameProps['players']; answers: number[]; q: string; options: string[]; onFinish: GameProps['onFinish'] }) {
  const verdict = useMemo(() => judgeTelepathy(answers), [answers]);
  const n = players.length;
  // 한 명씩 자기가 고른 답으로 날아간다. 전원이 자리 잡아야 판정이 나온다
  const [shown, setShown] = useState(0);
  const [over, setOver] = useState(false);
  const board = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const still = calm();
    const step = still ? 0 : Math.min(620, 4200 / n);
    const ids = players.map((_, i) =>
      window.setTimeout(() => {
        setShown(i + 1);
        sfx.call(i + 1);
      }, 500 * +!still + i * step),
    );
    ids.push(
      window.setTimeout(
        () => {
          setOver(true);
          if (verdict.synced) {
            sfx.reveal();
            burstFrom(board.current, ['#38d4c8', '#ffb020', '#ff7ab8', '#f2efe6'], { count: 120, speed: 900 });
          } else sfx.bust();
        },
        500 * +!still + n * step + (still ? 0 : 700),
      ),
    );
    return () => ids.forEach(clearTimeout);
  }, [n, players, verdict]);

  return (
    <div className="stage tp">
      <div className="stage__head">
        <GameLabel id="telepathy">{t('텔레파시')}</GameLabel>
      </div>
      <div className="stage__body tp__reveal">
        <div className="tp__q display">{q}</div>
        <div className={`tp__groups ${over ? 'is-over' : ''}`} ref={board}>
          {options.map((opt, o) => {
            const who = players.map((_, i) => i).filter((i) => answers[i] === o && i < shown);
            const lost = over && who.some((i) => verdict.loserIndices.includes(i));
            return (
              <div key={opt} className={`tp__group o${o} ${lost ? 'is-loser' : ''} ${over && !who.length ? 'is-empty' : ''}`}>
                <b className="tp__opt">{opt}</b>
                <span className="tp__faces">
                  {who.map((i) => (
                    <span key={players[i].id} className="tp__chip" style={{ '--c': players[i].color } as CSSProperties}>
                      <i>{players[i].emoji}</i>
                      {players[i].name}
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
        <div className={`tp__verdict display ${verdict.synced ? 'is-good' : ''}`} aria-live="polite">
          {over ? <span>{verdict.synced ? t('텔레파시 성공!') : verdict.loserIndices.length === n ? t('아무도 안 통했다') : t('여기가 소수파')}</span> : ''}
        </div>
      </div>
      <div className="stage__foot tp__foot">
        {over && (
          <button className={`btn btn--lg ${verdict.synced ? 'btn--primary' : 'btn--danger'}`} onClick={() => onFinish(verdict.loserIndices.map((i) => players[i].id))}>
            {verdict.synced ? t('벌칙 없이 통과') : verdict.loserIndices.length > 4 ? t('{0}명 벌칙 뽑기', verdict.loserIndices.length) : t('{0} 벌칙 뽑기', verdict.loserIndices.map((i) => players[i].name).join(', '))}
          </button>
        )}
      </div>
    </div>
  );
}
