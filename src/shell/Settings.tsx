import { useNavigate } from 'react-router-dom';
import { useSession } from '../store/session';
import { penaltyPool } from '../domain/penalty';
import { TopBar } from '../ui/TopBar';
import { sfx } from '../ui/feedback';
import './settings.css';
import { t } from '../i18n';

const LEVELS = [
  { value: 1, label: t('순함') },
  { value: 2, label: t('보통') },
  { value: 3, label: t('매움') },
] as const;

export function Settings() {
  const nav = useNavigate();
  const settings = useSession((s) => s.settings);
  const update = useSession((s) => s.updateSettings);
  const setPartyMode = useSession((s) => s.setPartyMode);
  const custom = useSession((s) => s.customPenalties);

  const poolSize = penaltyPool(settings, custom).length;

  return (
    <div className="screen">
      <TopBar title={t('설정')} onBack={() => nav(-1)} />

      <div className="screen__body stack">
        <section className="set">
          <div className="set__label">{t('자리 성격')}</div>
          <div className="seg seg--wide">
            <button
              className={settings.partyMode === 'friends' ? 'is-on' : ''}
              onClick={() => setPartyMode('friends')}
            >
              {t('🍻 친구끼리')}
            </button>
            <button
              className={settings.partyMode === 'couple' ? 'is-on' : ''}
              onClick={() => setPartyMode('couple')}
            >
              {t('💞 커플끼리')}
            </button>
          </div>
          <p className="hint">
            {t('커플로 바꾸면 인원이 2명으로 맞춰지고, 커플 전용 게임과 벌칙이 열립니다.')}
          </p>
        </section>

        <section className="set">
          <div className="set__label">{t('벌칙 수위')}</div>
          <div className="seg seg--wide">
            {LEVELS.map((l) => (
              <button
                key={l.value}
                className={settings.penaltyLevel === l.value ? 'is-on' : ''}
                onClick={() => {
                  sfx.tap();
                  update({ penaltyLevel: l.value });
                }}
              >
                {l.label}
              </button>
            ))}
          </div>
          <p className="hint">{t('지금 덱에 {0}개. 내키지 않는 벌칙은 그냥 넘겨도 됩니다.', poolSize)}</p>
        </section>

        <Toggle
          label={t('음주 무관 모드')}
          desc={t('술 관련 벌칙을 전부 빼고 순수 벌칙만')}
          on={settings.drinkFreeMode}
          onChange={(v) => update({ drinkFreeMode: v })}
        />
        <Toggle
          label={t('경마 지목 모드')}
          desc={t('꼴찌 대신 1등이 마실 사람을 지목')}
          on={settings.targetMode}
          onChange={(v) => update({ targetMode: v })}
        />
        <Toggle
          label={t('소리')}
          on={settings.sound}
          onChange={(v) => update({ sound: v })}
        />
        <Toggle
          label={t('진동')}
          on={settings.haptics}
          onChange={(v) => update({ haptics: v })}
        />
        <Toggle
          label={t('화면 안 꺼지게')}
          desc={t('게임 중에만 적용')}
          on={settings.keepScreenAwake}
          onChange={(v) => update({ keepScreenAwake: v })}
        />

        <button className="set__link" onClick={() => nav('/settings/penalties')}>
          <span>{t('벌칙 편집')}</span>
          <span className="muted">{t('내가 추가한 것 {0}개 →', custom.length)}</span>
        </button>
      </div>
    </div>
  );
}

function Toggle({
  label,
  desc,
  on,
  onChange,
}: {
  label: string;
  desc?: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      className="toggle"
      onClick={() => {
        sfx.tap();
        onChange(!on);
      }}
      role="switch"
      aria-checked={on}
    >
      <span className="toggle__text">
        <span className="toggle__label">{label}</span>
        {desc && <span className="hint">{desc}</span>}
      </span>
      <span className={`toggle__track ${on ? 'is-on' : ''}`}>
        <span className="toggle__knob" />
      </span>
    </button>
  );
}
