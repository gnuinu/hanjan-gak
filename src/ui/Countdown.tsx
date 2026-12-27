import { useEffect, useState } from 'react';
import { sfx } from './feedback';
import { GameIcon } from './GameIcon';
import './countdown.css';
import { t } from '../i18n';

const BULBS = 24;

interface Props {
  /** 게임 그림 */
  icon: string;
  title: string;
  tagline?: string;
  from?: number;
  onDone: () => void;
}

/** 게임 시작 전 공통 카운트다운. 폰을 가운데 놓을 시간을 준다. */
export function Countdown({ icon, title, tagline, from = 3, onDone }: Props) {
  const [n, setN] = useState(from);

  useEffect(() => {
    if (n <= 0) {
      sfx.go();
      const id = window.setTimeout(onDone, 450);
      return () => window.clearTimeout(id);
    }
    sfx.tick();
    const id = window.setTimeout(() => setN((v) => v - 1), 750);
    return () => window.clearTimeout(id);
  }, [n, onDone]);

  return (
    <div className="stage countdown">
      <GameIcon id={icon} size={72} />
      <div className="countdown__title display">{title}</div>
      {tagline && <div className="muted">{tagline}</div>}
      <div className="countdown__board">
        <svg viewBox="-50 -50 100 100" aria-hidden="true">
          {Array.from({ length: BULBS }, (_, i) => {
            const a = (i / BULBS) * Math.PI * 2;
            return <circle key={i} className={n <= 0 || i < (BULBS * n) / from ? 'is-lit' : ''} cx={Math.sin(a) * 45} cy={-Math.cos(a) * 45} r="2.6" />;
          })}
        </svg>
        <div key={n} className={`countdown__num display ${n > 0 ? '' : 'is-go'}`}>
          {n > 0 ? n : t('출발!')}
        </div>
      </div>
    </div>
  );
}
