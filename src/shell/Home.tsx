import { useNavigate } from 'react-router-dom';
import { useSession } from '../store/session';
import { Button } from '../ui/Button';
import { BottleTable } from './BottleTable';
import { HomeLink } from '../ui/HomeLink';
import { sfx } from '../ui/feedback';
import './home.css';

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
        <h1 className="home__logo display">한잔각</h1>
      </header>
      <div className="screen__body home__body">
        <BottleTable players={players} />

        <div className="home__badges">
          <span className="chip">{settings.partyMode === 'couple' ? '커플끼리' : '친구끼리'}</span>
          <span className="chip">{players.length}명</span>
          <span className="chip">벌칙 {['순함', '보통', '매움'][settings.penaltyLevel - 1]}</span>
          {settings.drinkFreeMode && <span className="chip chip--on">음주 무관</span>}
        </div>
      </div>

      <div className="screen__foot">
        <Button size="lg" onClick={start}>
          게임 고르기
        </Button>
        <div className="row" style={{ gap: 10 }}>
          <Button variant="ghost" onClick={() => nav('/players')}>
            멤버
          </Button>
          <Button variant="ghost" onClick={() => nav('/settings')}>
            설정
          </Button>
        </div>
        <p className="hint center">
          벌칙은 언제든 그냥 넘겨도 됩니다. 술은 마시고 싶은 만큼만.
        </p>
      </div>
    </div>
  );
}
