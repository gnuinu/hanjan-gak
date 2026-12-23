import { TARGET_MS } from './judge';

/** 한 바퀴가 10초. 5초는 정확히 맨 아래다 */
const FULL = 10_000;
const deg = (ms: number) => (ms / FULL) * 360;
const at = (ms: number, r: number): [number, number] => {
  const a = (deg(ms) * Math.PI) / 180;
  return [Math.sin(a) * r, -Math.cos(a) * r];
};
const arc = (from: number, to: number, r: number) => {
  const [a, b] = from < to ? [from, to] : [to, from];
  return `M${at(a, r).join(' ')}A${r} ${r} 0 ${b - a > FULL / 2 ? 1 : 0} 1 ${at(b, r).join(' ')}`;
};

interface Props {
  ms: number;
  /** 덮개가 닫혔는가 */
  shut: boolean;
  /** 앞서 한 사람들이 멈춘 자리 */
  marks: { ms: number; color: string }[];
  /** 멈춘 다음이면 5초와의 차이를 색으로 칠한다 */
  color?: string;
  judged?: boolean;
}

export function Dial({ ms, shut, marks, color = '#ffb020', judged = false }: Props) {
  return (
    <svg className={`dial ${shut ? 'is-shut' : ''}`} viewBox="-120 -142 240 266" aria-hidden="true">
      <defs>
        <linearGradient id="sf-steel" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#f4f1e8" />
          <stop offset=".35" stopColor="#a9adba" />
          <stop offset=".6" stopColor="#565c70" />
          <stop offset="1" stopColor="#cfd2da" />
        </linearGradient>
        <radialGradient id="sf-face" cy=".35">
          <stop stopColor="#fffaf0" />
          <stop offset=".8" stopColor="#eee6d3" />
          <stop offset="1" stopColor="#c9bfa8" />
        </radialGradient>
        <linearGradient id="sf-lid" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#39426a" />
          <stop offset="1" stopColor="#1b2140" />
        </linearGradient>
        <clipPath id="sf-clip">
          <circle r="93" />
        </clipPath>
      </defs>
      <ellipse cy="112" rx="92" ry="10" fill="#000" opacity=".4" />
      <rect x="-13" y="-137" width="26" height="22" rx="5" fill="url(#sf-steel)" />
      <rect x="-7" y="-120" width="14" height="16" fill="#565c70" />
      <g transform="rotate(38)">
        <rect x="-8" y="-125" width="16" height="16" rx="4" fill="url(#sf-steel)" />
      </g>
      <circle r="108" fill="url(#sf-steel)" />
      <circle r="98" fill="#262b40" />
      <circle r="93" fill="url(#sf-face)" />

      <path d={arc(TARGET_MS - 200, TARGET_MS + 200, 84)} stroke="#e4483c" strokeWidth="12" fill="none" />
      {Array.from({ length: 50 }, (_, i) => {
        const big = i % 5 === 0;
        const [x1, y1] = at(i * 200, 90);
        const [x2, y2] = at(i * 200, big ? 78 : 85);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#2a2f45" strokeWidth={big ? 3 : 1.2} />;
      })}
      {Array.from({ length: 10 }, (_, i) => {
        const [x, y] = at(i * 1000, 63);
        return (
          <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={i === 5 ? 27 : 17} fontWeight="800" fill={i === 5 ? '#c5301f' : '#2a2f45'}>
            {i}
          </text>
        );
      })}
      {judged && Math.abs(ms - TARGET_MS) > 10 && <path className="dial__gap" d={arc(TARGET_MS, ms, 46)} stroke={color} strokeWidth="9" strokeLinecap="round" fill="none" opacity=".85" />}
      {marks.map((m, i) => {
        const [x, y] = at(m.ms, 101.5);
        return <circle key={i} cx={x} cy={y} r="5" fill={m.color} stroke="#0b1020" strokeWidth="1.5" />;
      })}
      <g transform={`rotate(${deg(ms)})`}>
        <path d="M-3.4 20L-1.6-82H1.6L3.4 20z" fill="#000" opacity=".22" transform="translate(3 3)" />
        <path d="M-3.4 20L-1.6-82H1.6L3.4 20z" fill="#d43a2c" />
      </g>
      <circle r="8" fill="url(#sf-steel)" stroke="#2a2f45" strokeWidth="1.5" />

      {/* 2초가 지나면 양쪽에서 닫힌다. 닫힌 다음에는 아무것도 움직이지 않는다 */}
      <g clipPath="url(#sf-clip)">
        <g className="dial__lid is-left">
          <rect x="-96" y="-96" width="96" height="192" fill="url(#sf-lid)" />
          <path d="M-1-96V96" stroke="#5d689c" strokeWidth="2" />
        </g>
        <g className="dial__lid is-right">
          <rect x="0" y="-96" width="96" height="192" fill="url(#sf-lid)" />
          <path d="M1-96V96" stroke="#0c1024" strokeWidth="2" />
        </g>
        <text className="dial__ask" y="6" textAnchor="middle" dominantBaseline="central" fontSize="92">?</text>
      </g>
      <path d="M-70-58A91 91 0 0 1 40-82A120 120 0 0 0-70-58z" fill="#fff" opacity=".3" />
    </svg>
  );
}
