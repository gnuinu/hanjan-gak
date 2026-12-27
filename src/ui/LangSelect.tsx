import { LANGS, lang, setLang, t } from '../i18n';

/** 언어 고르기. 바꾸면 화면이 새로 열린다. */
export function LangSelect({ className }: { className?: string }) {
  return (
    <label className={className}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18" />
      </svg>
      <select value={lang} aria-label={t('언어')} onChange={(e) => setLang(e.target.value)}>
        {LANGS.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
