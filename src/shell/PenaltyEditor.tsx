import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../store/session';
import { PENALTIES } from '../data/penalties';
import { Button } from '../ui/Button';
import { TopBar } from '../ui/TopBar';
import { sfx } from '../ui/feedback';
import type { Audience } from '../domain/types';
import './editor.css';
import { t } from '../i18n';

export function PenaltyEditor() {
  const nav = useNavigate();
  const custom = useSession((s) => s.customPenalties);
  const add = useSession((s) => s.addCustomPenalty);
  const remove = useSession((s) => s.removeCustomPenalty);
  const partyMode = useSession((s) => s.settings.partyMode);

  const [text, setText] = useState('');
  const [level, setLevel] = useState<1 | 2 | 3>(2);
  const [isDrinking, setDrinking] = useState(false);
  const [audience, setAudience] = useState<Audience>('all');

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    sfx.tap();
    add({ text: t, level, isDrinking, audience });
    setText('');
  };

  return (
    <div className="screen">
      <TopBar title={t('벌칙 편집')} onBack={() => nav('/settings')} />

      <div className="screen__body stack">
        <div className="card stack">
          <input
            className="ed__input"
            placeholder={t('예: 다음 판까지 존댓말')}
            value={text}
            maxLength={60}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
          <div className="seg seg--wide">
            {([1, 2, 3] as const).map((l) => (
              <button key={l} className={level === l ? 'is-on' : ''} onClick={() => setLevel(l)}>
                {[t('순함'), t('보통'), t('매움')][l - 1]}
              </button>
            ))}
          </div>
          <div className="seg seg--wide">
            <button className={audience === 'all' ? 'is-on' : ''} onClick={() => setAudience('all')}>
              {t('아무 자리나')}
            </button>
            <button
              className={audience === 'friends' ? 'is-on' : ''}
              onClick={() => setAudience('friends')}
            >
              {t('친구 전용')}
            </button>
            <button
              className={audience === 'couple' ? 'is-on' : ''}
              onClick={() => setAudience('couple')}
            >
              {t('커플 전용')}
            </button>
          </div>
          <label className="ed__check">
            <input
              type="checkbox"
              checked={isDrinking}
              onChange={(e) => setDrinking(e.target.checked)}
            />
            <span>{t('술 마시는 벌칙 (음주 무관 모드에서 제외됨)')}</span>
          </label>
          <Button onClick={submit} disabled={!text.trim()}>
            {t('추가')}
          </Button>
        </div>

        {custom.length > 0 && (
          <div className="stack" style={{ gap: 6 }}>
            <div className="set__label">{t('내가 추가한 벌칙')}</div>
            {custom.map((p) => (
              <div className="ed__row" key={p.id}>
                <span className="ed__text">
                  <span className={`ed__lv lv${p.level}`}>{[t('순'), t('보'), t('매')][p.level - 1]}</span>
                  {p.text}
                  {p.audience === 'couple' && <span className="ed__tag">{t('커플')}</span>}
                  {p.audience === 'friends' && <span className="ed__tag">{t('친구')}</span>}
                </span>
                <button className="ed__del" onClick={() => remove(p.id)} aria-label={t('삭제')}>
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <p className="hint">
          {t('기본 덱은 {0}개(그중 커플 전용 {1}개)입니다. 지금은 {2} 자리 기준으로 뽑힙니다.', PENALTIES.length, PENALTIES.filter((p) => p.audience === 'couple').length, partyMode === 'couple' ? t('커플') : t('친구'))}
        </p>
      </div>
    </div>
  );
}
