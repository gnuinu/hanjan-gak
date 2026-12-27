import { useNavigate } from 'react-router-dom';
import { GAMES } from '../games/registry';
import { isGamePlayable } from '../domain/game';
import { useSession } from '../store/session';
import { Button } from '../ui/Button';
import { GameIcon } from '../ui/GameIcon';
import { TopBar } from '../ui/TopBar';
import { sfx } from '../ui/feedback';
import './picker.css';
import { t } from '../i18n';

export function GamePicker() {
  const nav = useNavigate();
  const players = useSession((s) => s.players);
  const partyMode = useSession((s) => s.settings.partyMode);
  const history = useSession((s) => s.history);

  const playable = GAMES.filter((g) => isGamePlayable(g.meta, players.length, partyMode));
  const blocked = GAMES.filter((g) => !isGamePlayable(g.meta, players.length, partyMode));

  const go = (id: string) => {
    sfx.tap();
    nav(`/play/${id}`);
  };

  const random = () => {
    // 방금 한 게임은 피한다
    const lastId = history.at(-1)?.gameId;
    const pool = playable.length > 1 ? playable.filter((g) => g.meta.id !== lastId) : playable;
    go(pool[Math.floor(Math.random() * pool.length)].meta.id);
  };

  return (
    <div className="screen">
      <TopBar
        title={t('뭐 할까')}
        onBack={() => nav('/')}
        right={
          history.length > 0 ? (
            <button className="iconbtn" onClick={() => nav('/stats')} aria-label={t('오늘의 기록')}>
              <GameIcon id="records" size={22} />
            </button>
          ) : undefined
        }
      />

      <div className="screen__body stack">
        <Button size="lg" onClick={random}>
          <GameIcon id="dice" size={32} />{' '}{t('아무거나 골라 줘')}
        </Button>

        <div className="grid">
          {playable.map(({ meta }) => (
            <button key={meta.id} className="gamecard" onClick={() => go(meta.id)}>
              <GameIcon id={meta.id} size={46} />
              <span>
                <span className="gamecard__title">{meta.title}</span>
                <span className="gamecard__tag">{meta.tagline}</span>
              </span>
              {meta.audience === 'couple' && <span className="gamecard__badge">{t('커플')}</span>}
            </button>
          ))}
        </div>

        {blocked.length > 0 && (
          <div className="blocked">
            {blocked.map(({ meta }) => (
              <div key={meta.id} className="blocked__row">
                <span className="gamelabel">
                  <GameIcon id={meta.id} size={24} /> {meta.title}
                </span>
                <span className="hint">
                  {meta.audience === 'couple'
                    ? t('커플 모드 전용')
                    : t('{0}~{1}명', meta.minPlayers, meta.maxPlayers)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="screen__foot">
        <div className="row" style={{ gap: 10 }}>
          <Button variant="ghost" onClick={() => nav('/players')}>
            {t('멤버 {0}명', players.length)}
          </Button>
          <Button variant="ghost" onClick={() => nav('/settings')}>
            {t('설정')}
          </Button>
        </div>
      </div>
    </div>
  );
}
