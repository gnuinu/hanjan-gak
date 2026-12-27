import { sfx } from './feedback';
import { t } from '../i18n';

interface Props {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
}

export function TopBar({ title, onBack, right }: Props) {
  return (
    <div className="topbar">
      {onBack && (
        <button
          className="iconbtn"
          onClick={() => {
            sfx.cancel();
            onBack();
          }}
          aria-label={t('뒤로')}
        >
          ←
        </button>
      )}
      <span className="topbar__title">{title}</span>
      <span className="topbar__spacer" />
      {right}
    </div>
  );
}
