import type { CSSProperties } from 'react';
import type { Player } from '../domain/types';
import { sfx } from './feedback';
import './handoff.css';
import { t } from '../i18n';

interface Props {
  player: Player;
  what: string;
  /** 지금까지 끝낸 사람과 전체 */
  done: number;
  total: number;
  onReady: () => void;
}

/** 폰을 다음 사람에게 넘기는 화면. 앞 사람의 답은 여기서 완전히 가려진다 */
export function Handoff({ player, what, done, total, onReady }: Props) {
  return (
    <button
      key={player.id + done}
      className="stage handoff"
      style={{ '--c': player.color } as CSSProperties}
      onClick={() => {
        sfx.handoff();
        onReady();
      }}
    >
      <span className="handoff__pass">
        {t('폰을 넘기세요')}
        <svg viewBox="0 0 60 24" aria-hidden="true">
          <rect className="handoff__phone" x="2" y="2" width="12" height="20" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M24 12h28m-8-7l8 7-8 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="handoff__face">{player.emoji}</span>
      <span className="handoff__who display">{player.name}</span>
      <span className="handoff__what">{what}</span>
      <span className="handoff__cta">{t('준비되면 화면을 누르세요')}</span>
      <span className="handoff__dots" role="img" aria-label={t('{0}명 중 {1}번째', total, done + 1)}>
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i < done ? 'is-done' : i === done ? 'is-now' : ''} />
        ))}
      </span>
    </button>
  );
}
