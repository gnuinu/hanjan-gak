import type { ReactNode } from 'react';

/** 게임 그림. 이모지는 기기마다 모양이 달라서 직접 그린다. 48x48 칸 기준. */
const ART: Record<string, ReactNode> = {
  'horse-race': (
    <>
      <path d="M9 44c0-15 5-27 17-32l1-7 5 5c6 3 10 9 12 17l-6 6-9-4c-3 4-3 9-2 15z" fill="#b06a35" />
      <path d="M9 44c0-15 5-27 17-32l1-7 2 3C17 15 14 28 15 44z" fill="#5b3018" />
      <path d="M44 27l-6 6-4-2c2-3 5-5 9-7z" fill="#e2b48a" />
      <path d="M27 29l11-9M27 29l8 3" stroke="#e4483c" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="33" cy="17.5" r="1.9" fill="#160c06" />
    </>
  ),
  'touch-roulette': (
    <>
      <circle cx="14" cy="16" r="8" fill="none" stroke="#4ea8ff" strokeWidth="2.5" />
      <circle cx="14" cy="16" r="4" fill="#4ea8ff" />
      <circle cx="35" cy="13" r="7" fill="none" stroke="#38d4c8" strokeWidth="2.5" />
      <circle cx="35" cy="13" r="3.5" fill="#38d4c8" />
      <circle cx="27" cy="34" r="12" fill="#ffb020" fillOpacity=".22" />
      <circle cx="27" cy="34" r="9.5" fill="none" stroke="#ffb020" strokeWidth="3" />
      <circle cx="27" cy="34" r="5" fill="#ffb020" />
    </>
  ),
  'bomb-card': (
    <>
      <circle cx="21" cy="29" r="15" fill="#39415f" />
      <path d="M8 34a15 15 0 0 0 28-3 17 17 0 0 1-28 3z" fill="#232a44" />
      <path d="M11 24a11 11 0 0 1 7-7" stroke="#8f9abf" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M27 13l5-5 6 6-5 5z" fill="#5a648c" />
      <path d="M35 11c2-4 5-4 7-2" stroke="#d8b483" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M42 2l1.5 4.5L48 8l-4.5 1.5L42 14l-1.5-4.5L36 8l4.5-1.5z" fill="#ffb020" />
    </>
  ),
  reaction: (
    <>
      <path d="M28 3L9 27h12l-3 18 21-26H26z" fill="#ffb020" />
      <path d="M28 3L9 27h5L28 9z" fill="#ffe09a" />
    </>
  ),
  'spin-wheel': (
    <>
      <circle cx="24" cy="26" r="19" fill="#ffb020" />
      <path d="M24 26V7a19 19 0 0 1 16.5 9.5z" fill="#4ea8ff" />
      <path d="M24 26l16.5-9.5a19 19 0 0 1 0 19z" fill="#e4483c" />
      <path d="M24 26v19a19 19 0 0 1-16.5-9.5z" fill="#2e9e6b" />
      <path d="M24 26L7.5 35.5a19 19 0 0 1 0-19z" fill="#c07cff" />
      <circle cx="24" cy="26" r="5" fill="#0b1020" />
      <path d="M19 1h10l-5 10z" fill="#f2efe6" />
    </>
  ),
  telepathy: (
    <>
      <path d="M4 7h22a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H15l-6 6v-6H4a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3z" fill="#4ea8ff" />
      <path d="M22 18h22a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3h-5v6l-6-6H22a3 3 0 0 1-3-3V21a3 3 0 0 1 3-3z" fill="#ff7ab8" stroke="#14192e" strokeWidth="2" />
      <path d="M10.5 10.5l1.7 3.5 3.8.6-2.7 2.7.6 3.8-3.4-1.8-3.4 1.8.6-3.8L5 14.6l3.8-.6zM33 21.5l1.7 3.5 3.8.6-2.7 2.7.6 3.8-3.4-1.8-3.4 1.8.6-3.8-2.7-2.7 3.8-.6z" fill="#fff" />
    </>
  ),
  'funnel-drop': (
    <>
      <path d="M4 14h40L30 31v11l-12 4V31z" fill="#2f6f78" />
      <path d="M4 14h40l-4 5H8z" fill="#7fd6d6" />
      <circle cx="15" cy="9" r="5" fill="#ffb020" />
      <circle cx="27" cy="6" r="5" fill="#e4483c" />
      <circle cx="36" cy="11" r="4" fill="#9ad14b" />
    </>
  ),
  nunchi: (
    <>
      <ellipse cx="13" cy="25" rx="11" ry="14" fill="#f2efe6" />
      <ellipse cx="35" cy="25" rx="11" ry="14" fill="#f2efe6" />
      <circle cx="18" cy="27" r="6" fill="#1b2140" />
      <circle cx="40" cy="27" r="6" fill="#1b2140" />
      <circle cx="20" cy="24.5" r="2" fill="#fff" />
      <circle cx="42" cy="24.5" r="2" fill="#fff" />
      <path d="M4 9l13-3M44 9L31 6" stroke="#ffb020" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  'stop-five': (
    <>
      <path d="M19 2h10v5H19zM37 9l4 4-3 3-4-4z" fill="#8d93ac" />
      <circle cx="24" cy="27" r="18" fill="#e4483c" />
      <circle cx="24" cy="27" r="13.5" fill="#f2efe6" />
      <path d="M29.5 19.5h-9l-.8 7.5c4-1.6 6.3-.2 6.3 2.2 0 2.7-3.5 3.6-6.3 1.8" fill="none" stroke="#1b2140" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
    </>
  ),
  ladder: (
    <>
      <path d="M9 4v40M24 4v40M39 4v40" stroke="#a8733c" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M9 14h15M24 23h15M9 32h15" stroke="#a8733c" strokeWidth="4.5" />
      <path d="M9 5v9h15v9h15v20" fill="none" stroke="#ffb020" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="39" cy="42" r="5.5" fill="#e4483c" />
    </>
  ),
  'couple-balance': (
    <>
      <path d="M24 44S3 32 3 17C3 9 9 5 15 5c4 0 7 2 9 5z" fill="#ff7ab8" />
      <path d="M24 44s21-12 21-27c0-8-6-12-12-12-4 0-7 2-9 5z" fill="#c07cff" />
      <path d="M24 10l-4 8 7 7-5 8 2 11" stroke="#14192e" strokeWidth="2.5" fill="none" strokeLinejoin="round" />
    </>
  ),
  dice: (
    <>
      <path d="M24 3l19 10v22L24 45 5 35V13z" fill="#f7f2e4" />
      <path d="M24 23l19-10v22L24 45z" fill="#d8cdb2" />
      <path d="M24 23L5 13v22l19 10z" fill="#ebe2cb" />
      <g fill="#c03a30"><ellipse cx="24" cy="13" rx="4" ry="2.4" /></g>
      <g fill="#21160a"><circle cx="11" cy="22" r="2" /><circle cx="18" cy="37" r="2" /><circle cx="30" cy="28" r="2" /><circle cx="33.5" cy="32.5" r="2" /><circle cx="37" cy="24" r="2" /></g>
    </>
  ),
  records: (
    <>
      <path d="M8 26h8v16H8z" fill="#4ea8ff" />
      <path d="M20 8h8v34h-8z" fill="#ffb020" />
      <path d="M32 18h8v24h-8z" fill="#2e9e6b" />
    </>
  ),
  glass: (
    <>
      <path d="M11 6h26l-4 36a3 3 0 0 1-3 2H18a3 3 0 0 1-3-2z" fill="#cfe6ee" fillOpacity=".3" stroke="#d9eef5" strokeWidth="2.5" />
      <path d="M13.5 20h21L32 41H16z" fill="#8fd8c0" fillOpacity=".75" />
    </>
  ),
};

export function GameIcon({ id, size = 48, className }: { id: string; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={{ flexShrink: 0 }}>
      {ART[id] ?? ART.glass}
    </svg>
  );
}

/** 게임 화면 왼쪽 위 이름표 */
export function GameLabel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span className="gamelabel">
      <GameIcon id={id} size={24} />
      {children}
    </span>
  );
}
