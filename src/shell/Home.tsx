import { useNavigate } from 'react-router-dom';
import { useSession } from '../store/session';
import { Button } from '../ui/Button';
import { BottleTable } from './BottleTable';
import { LangSelect } from '../ui/LangSelect';
import { HomeLink } from '../ui/HomeLink';
import { sfx } from '../ui/feedback';
import './home.css';
import { t } from '../i18n';

export function Home() {
  const nav = useNavigate();
  const players = useSession((s) => s.players);
  const settings = useSession((s) => s.settings);
  const seenIntro = useSession((s) => s.seenIntro);
  const markIntroSeen = useSession((s) => s.markIntroSeen);

  const start = () => {
    sfx.tap();
    if (!seenIntro) {
      markIntroSeen();
      nav('/players');
    } else {
      nav('/games');
    }
  };

  return (
    <div className="screen home">
      <header className="home__top">
        <HomeLink className="home__gnuinu" />
        <h1 className="home__logo display">{t('한잔각')}</h1>
        <LangSelect className="home__lang" />
      </header>
      <div className="screen__body home__body">
        <BottleTable players={players} />

        <div className="home__badges">
          <span className="chip">{settings.partyMode === 'couple' ? t('커플끼리') : t('친구끼리')}</span>
          <span className="chip">{t('{0}명', players.length)}</span>
          <span className="chip">{t('벌칙 {0}', [t('순함'), t('보통'), t('매움')][settings.penaltyLevel - 1])}</span>
          {settings.drinkFreeMode && <span className="chip chip--on">{t('음주 무관')}</span>}
        </div>
      </div>

      <div className="screen__foot">
        <Button size="lg" onClick={start}>
          {t('게임 고르기')}
        </Button>
        <div className="row" style={{ gap: 10 }}>
          <Button variant="ghost" onClick={() => nav('/players')}>
            {t('멤버')}
          </Button>
          <Button variant="ghost" onClick={() => nav('/settings')}>
            {t('설정')}
          </Button>
        </div>
        <p className="hint center">
          {t('벌칙은 언제든 그냥 넘겨도 됩니다. 술은 마시고 싶은 만큼만.')}
        </p>
      </div>
    </div>
  );
}
