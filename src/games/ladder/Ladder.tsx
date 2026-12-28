import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../../domain/game';
import { mulberry32 } from '../../domain/rng';
import { GameLabel } from '../../ui/GameIcon';
import { burstFrom } from '../../ui/burst';
import { sfx } from '../../ui/feedback';
import { t } from '../../i18n';
import { ROWS, canAdd, hideTraps, makeRungs, walk, type Rung } from './ladder';
import './ladder.css';

type Phase = 'ready' | 'run' | 'open' | 'done';

/** 그림 좌표. 높이는 고정하고 폭만 화면에 맞춰 늘린다. */
const H = 500;
const TOP = 74;
const BOTTOM = 418;
const yOf = (row: number) => (row < 0 ? TOP : row >= ROWS ? BOTTOM : TOP + 26 + ((BOTTOM - TOP - 52) * row) / (ROWS - 1));
/** 가장 먼 길을 내려가는 시간 */
const RUN_MS = 6200;

export function Ladder({ players, seed, onFinish }: GameProps) {
  const n = players.length;
  const [calm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [count, setCount] = useState(1);
  const [phase, setPhase] = useState<Phase>('ready');
  // 벌칙 자리는 처음에 정해 두고 끝까지 가린다. 줄을 더 긋거나 섞어도 이 자리는 그대로다
  const traps = useMemo(() => hideTraps(n, count, mulberry32(seed)), [n, count, seed]);
  const [mix, setMix] = useState(1);
  const [rungs, setRungs] = useState<Rung[]>(() => makeRungs(n, mulberry32(seed ^ 0x5bd1e995)));
  const [drawn, setDrawn] = useState<Rung[]>([]);
  const [opened, setOpened] = useState<number[]>([]);

  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(360);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setW(Math.round(Math.min(860, Math.max(330, (H * el.clientWidth) / Math.max(1, el.clientHeight)))));
    fit();
    const eye = new ResizeObserver(fit);
    eye.observe(el);
    return () => eye.disconnect();
  }, []);

  const step = Math.min(150, (W - (n > 6 ? 46 : 74)) / (n - 1));
  const xOf = (col: number) => W / 2 + (col - (n - 1) / 2) * step;
  const face = Math.min(21, step * 0.44);
  const named = step >= 46;

  const all = useMemo(() => [...rungs, ...drawn], [rungs, drawn]);
  const routes = useMemo(
    () =>
      players.map((_, i) => {
        const points = walk(all, i);
        const xy = points.map(([c, r]) => [xOf(c), yOf(r)] as const);
        const lens = xy.slice(1).map(([x, y], k) => Math.hypot(x - xy[k][0], y - xy[k][1]));
        return { xy, lens, total: lens.reduce((a, b) => a + b, 0), end: points[points.length - 1][0] };
      }),
    // eslint 없이도 분명하게: 줄이나 폭이 바뀔 때만 길을 다시 잰다
    [all, W, n],
  );
  const ownerOf = (slot: number) => routes.findIndex((r) => r.end === slot);
  const losers = players.filter((_, i) => traps.has(routes[i].end));

  const tokens = useRef<(SVGGElement | null)[]>([]);
  const trails = useRef<(SVGPathElement | null)[]>([]);
  const slots = useRef<(SVGGElement | null)[]>([]);
  const timers = useRef<number[]>([]);
  const raf = useRef(0);
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  /** 말을 길의 d 만큼 간 자리에 놓고, 지나온 길을 칠한다. 지금 몇 번째 토막인지 돌려준다. */
  function place(i: number, d: number) {
    const { xy, lens, total } = routes[i];
    let k = 0;
    let left = Math.min(d, total);
    while (k < lens.length - 1 && left > lens[k]) left -= lens[k++];
    const f = lens[k] ? left / lens[k] : 0;
    const x = xy[k][0] + (xy[k + 1][0] - xy[k][0]) * f;
    const y = xy[k][1] + (xy[k + 1][1] - xy[k][1]) * f;
    tokens.current[i]?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    trails.current[i]?.setAttribute('stroke-dashoffset', String(1 - Math.min(1, d / total)));
    return k;
  }

  // 출발 전에 폭이 바뀌거나 줄을 그으면 말을 제자리에, 도착한 뒤에는 끝자리에 다시 놓는다
  useLayoutEffect(() => {
    if (phase === 'run') return;
    routes.forEach((r, i) => place(i, phase === 'ready' ? 0 : r.total));
  });

  function start() {
    if (phase !== 'ready') return;
    sfx.go();
    setPhase('run');
    const longest = Math.max(...routes.map((r) => r.total));
    const at = players.map(() => 0);
    let clicked = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const p = calm ? 1 : Math.min(1, (now - t0) / RUN_MS);
      // 처음에는 천천히, 가운데서 빠르게, 끝에서 다시 조마조마하게
      const d = longest * (p * 0.55 + p * p * (3 - 2 * p) * 0.45);
      let turned = false;
      routes.forEach((_, i) => {
        const k = place(i, d);
        if (k !== at[i]) turned = true;
        at[i] = k;
      });
      if (turned && now - clicked > 70 && p < 1) {
        clicked = now;
        sfx.ratchet();
      }
      if (p < 1) raf.current = requestAnimationFrame(frame);
      else reveal();
    };
    raf.current = requestAnimationFrame(frame);
  }

  /** 무사한 자리부터 하나씩 연다. 벌칙 자리는 맨 끝에 열린다. */
  function reveal() {
    setPhase('open');
    const rand = mulberry32(seed + 77);
    const order = players
      .map((_, slot) => ({ slot, key: (traps.has(slot) ? 1 : 0) + rand() * 0.99 }))
      .sort((a, b) => a.key - b.key)
      .map((o) => o.slot);
    const safe = n - traps.size;
    let when = calm ? 0 : 420;
    order.forEach((slot, k) => {
      const trap = traps.has(slot);
      if (!calm && k === safe) {
        when += 260;
        timers.current.push(window.setTimeout(sfx.heart, when - 200), window.setTimeout(sfx.heart, when + 340));
        when += 820;
      }
      timers.current.push(
        window.setTimeout(() => {
          setOpened((prev) => [...prev, slot]);
          if (!trap) return sfx.pin(false);
          if (k === safe) sfx.bust();
          burstFrom(slots.current[slot], [players[ownerOf(slot)].color, '#e4483c', '#f2efe6'], { count: 70, speed: 620 });
          if (k === n - 1) setPhase('done');
        }, when),
      );
      when += trap ? 180 : Math.max(120, 420 - n * 24);
    });
  }

  function draw(row: number, gap: number) {
    if (phase !== 'ready') return;
    const mine = drawn.findIndex((r) => r.row === row && r.gap === gap);
    if (mine >= 0) {
      sfx.cancel();
      setDrawn(drawn.filter((_, i) => i !== mine));
    } else if (canAdd(all, row, gap)) {
      sfx.tap();
      setDrawn([...drawn, { row, gap }]);
    }
  }

  function reshuffle() {
    sfx.whoosh();
    setRungs(makeRungs(n, mulberry32((seed ^ 0x5bd1e995) + mix * 1009)));
    setMix(mix + 1);
    setDrawn([]);
  }

  const seg = n === 2 ? 1 : 0; // 두 명이면 줄이 길어 보여 살짝 굵게
  return (
    <div className="stage">
      <div className="stage__head">
        <GameLabel id="ladder">{t('사다리 타기')}</GameLabel>
        <span className="topbar__spacer" />
        {n > 2 && (
          <span className="ladder__count" style={{ visibility: phase === 'ready' ? 'visible' : 'hidden' }} role="group" aria-label={t('걸릴 사람 수')}>
            <button aria-label={t('한 명 줄이기')} disabled={count <= 1} onClick={() => (sfx.tick(), setCount(count - 1))}>−</button>
            <b aria-live="polite">{t('{0}명 걸림', count)}</b>
            <button aria-label={t('한 명 늘리기')} disabled={count >= n - 1} onClick={() => (sfx.tick(), setCount(count + 1))}>+</button>
          </span>
        )}
      </div>

      <div className={`stage__body ladder is-${phase}`} ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} className="ladder__svg" role="img" aria-label={t('사다리. 위에서 출발해 가로줄을 만나면 옆으로 건너갑니다')}>
          <defs>
            <linearGradient id="ld-pole" x1="0" x2="1">
              <stop offset="0" stopColor="#6d4a26" />
              <stop offset=".35" stopColor="#c9985c" />
              <stop offset="1" stopColor="#5a3a1c" />
            </linearGradient>
            <linearGradient id="ld-rung" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#d9ac72" />
              <stop offset="1" stopColor="#74502a" />
            </linearGradient>
          </defs>

          {players.map((p, i) => (
            <rect key={p.id} x={xOf(i) - 3.5 - seg} y={TOP} width={7 + seg * 2} height={BOTTOM - TOP} rx="3.5" fill="url(#ld-pole)" />
          ))}

          {/* 줄을 그을 수 있는 자리. 누르기 쉽게 넓게 잡는다 */}
          {phase === 'ready' &&
            Array.from({ length: ROWS }, (_, row) =>
              Array.from({ length: n - 1 }, (_, gap) =>
                canAdd(all, row, gap) ? (
                  <g key={`${row}:${gap}`} className="ladder__spot" onClick={() => draw(row, gap)}>
                    <rect x={xOf(gap) + 4} y={yOf(row) - 14.5} width={step - 8} height={29} fill="transparent" />
                    <path d={`M${xOf(gap) + 8} ${yOf(row)}H${xOf(gap + 1) - 8}`} />
                  </g>
                ) : null,
              ),
            )}

          {rungs.map((r) => (
            <rect key={`a${mix}:${r.row}:${r.gap}`} className="ladder__rung" x={xOf(r.gap)} y={yOf(r.row) - 3.5} width={step} height="7" rx="3" fill="url(#ld-rung)" />
          ))}
          {drawn.map((r) => (
            <g key={`b${r.row}:${r.gap}`} className="ladder__mine" onClick={() => draw(r.row, r.gap)}>
              <rect x={xOf(r.gap) + 4} y={yOf(r.row) - 14.5} width={step - 8} height={29} fill="transparent" />
              <rect className="ladder__rung" x={xOf(r.gap)} y={yOf(r.row) - 3.5} width={step} height="7" rx="3" />
            </g>
          ))}

          {players.map((p, i) => (
            <path
              key={p.id}
              ref={(el) => {
                trails.current[i] = el;
              }}
              className="ladder__trail"
              d={`M${routes[i].xy.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`}
              pathLength="1"
              strokeDasharray="1 1"
              stroke={p.color}
              style={{ opacity: phase === 'done' && !traps.has(routes[i].end) ? 0.16 : phase === 'ready' ? 0 : 0.85 }}
            />
          ))}

          {players.map((p, slot) => {
            const open = opened.includes(slot);
            const trap = open && traps.has(slot);
            const who = open ? players[ownerOf(slot)] : null;
            const w = Math.min(58, step - 5);
            return (
              <g
                key={p.id}
                ref={(el) => {
                  slots.current[slot] = el;
                }}
                className={`ladder__slot ${open ? 'is-open' : ''} ${trap ? 'is-trap' : ''}`}
                transform={`translate(${xOf(slot)} ${BOTTOM + 40})`}
              >
                <rect x={-w / 2} y="-15" width={w} height="42" rx="9" />
                <text y="7" fontSize={open && !trap ? Math.min(14, w * 0.33) : Math.min(17, w * 0.42)}>
                  {!open ? '?' : w < 40 ? (trap ? '✕' : '○') : trap ? t('벌칙') : t('무사')}
                </text>
                {who && named && (
                  <text className="ladder__owner" y="40" fontSize="11" style={{ fill: who.color }}>
                    {who.name}
                  </text>
                )}
              </g>
            );
          })}

          {players.map((p, i) => {
            const bad = phase === 'done' && traps.has(routes[i].end);
            return (
              <g key={p.id} transform={`translate(${xOf(i)} ${TOP - 38})`} className="ladder__name" style={{ opacity: phase === 'done' && !bad ? 0.45 : 1 }}>
                {named && (
                  <text fontSize="13" y="-8" style={{ fill: p.color }}>
                    {[...p.name].length > 6 ? `${[...p.name].slice(0, 5).join('')}…` : p.name}
                  </text>
                )}
              </g>
            );
          })}
          {players.map((p, i) => (
            <g
              key={p.id}
              ref={(el) => {
                tokens.current[i] = el;
              }}
              className={`ladder__token ${phase === 'done' ? (traps.has(routes[i].end) ? 'is-bad' : 'is-fine') : ''}`}
            >
              <g className="ladder__face" style={{ '--i': i } as CSSProperties}>
                <circle r={face} fill="#151a2e" stroke={p.color} strokeWidth="2.6" />
                <text y={face * 0.36} fontSize={face * 1.06}>{p.emoji}</text>
              </g>
            </g>
          ))}
        </svg>
      </div>

      <p className="ladder__hint muted center" aria-live="polite">
        {phase === 'ready'
          ? t('빈 곳을 누르면 가로줄이 하나 생깁니다')
          : phase === 'run'
            ? t('내려가는 중')
            : phase === 'open'
              ? t('하나씩 열어 봅니다')
              : t('{0} 당첨', losers.map((p) => p.name).join(', '))}
      </p>
      <div className="stage__foot">
        {phase === 'ready' ? (
          <div className="ladder__acts">
            <button className="btn btn--ghost btn--lg" onClick={reshuffle}>{t('줄 섞기')}</button>
            <button className="btn btn--primary btn--lg" onClick={start}>{t('출발')}</button>
          </div>
        ) : (
          <button className="btn btn--danger btn--lg ladder__draw" style={{ visibility: phase === 'done' ? 'visible' : 'hidden' }} onClick={() => onFinish(losers.map((p) => p.id))}>
            {losers.length > 2 ? t('{0}명 벌칙 뽑기', losers.length) : t('{0} 벌칙 뽑기', losers.map((p) => p.name).join(', '))}
          </button>
        )}
      </div>
    </div>
  );
}
