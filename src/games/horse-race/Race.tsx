import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../../domain/game';
import { simulateRace } from './simulate';
import { planRace, playRate, sample, TRACK_M } from './track';
import { createScene, type Frame, type Scene } from './scene';
import { warmHorse } from './model';
import { Countdown } from '../../ui/Countdown';
import { TargetPicker } from '../../ui/TargetPicker';
import { GameLabel } from '../../ui/GameIcon';
import { crowd, sfx } from '../../ui/feedback';
import { useSession } from '../../store/session';
import './race.css';
import { t } from '../../i18n';

const EFFECT_LABEL = {
  stumble: t('휘청!'),
  boost: t('스퍼트!'),
  reverse: t('뒤로 간다?!'),
} as const;

/** 마지막 말이 들어오고 결과를 띄우기까지의 틱 */
const AFTER = 34;

type Phase = 'gate' | 'run' | 'done';

export function Race({ players, seed, onFinish }: GameProps) {
  const targetMode = useSession((s) => s.settings.targetMode);
  const plan = useMemo(
    () => planRace(simulateRace(players.length, seed), targetMode ? 'first' : 'last'),
    [players.length, seed, targetMode],
  );
  const winner = plan.ranking[0];
  const loser = plan.ranking[plan.ranking.length - 1];

  const [phase, setPhase] = useState<Phase>('gate');
  const [flat, setFlat] = useState(false);
  const [order, setOrder] = useState(() => players.map((_, i) => i));
  const [toast, setToast] = useState<{ horse: number; text: string } | null>(null);
  const [slow, setSlow] = useState(false);

  const host = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const tail = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLSpanElement | null)[]>([]);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const phaseRef = useRef<Phase>('gate');
  const go = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  useEffect(() => {
    const box = host.current!;
    const names = players.map((p) => p.name);
    const root = getComputedStyle(document.documentElement);
    const colors = players.map((p) => p.color.replace(/^var\((--[\w-]+)\)$/, (_, name) => root.getPropertyValue(name).trim()));
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

    let scene: Scene | null = null;
    // 느린 기기에서는 카운트다운이 끝나도 경기장이 덜 지어졌을 수 있다. 다 될 때까지 출발을 미룬다
    let ready = false;
    let canvas: HTMLCanvasElement | null = null;
    let raf = 0;
    let noise: ReturnType<typeof crowd> | null = null;
    let tick = 0;
    let last = 0;
    let time = 0;
    let count = 0;
    let shownOrder = '';
    let wasSlow = false;
    const fired = new Set<number>();
    let toastTimer = 0;

    const drop = () => {
      ready = true;
      scene = null;
      canvas?.remove();
      setFlat(true);
    };
    // 카운트다운이 먼저 그려진 다음에 경기장을 짓는다
    let cancelWarm = () => {};
    const build = () => {
      canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.addEventListener('webglcontextlost', drop);
      box.append(canvas);
      try {
        scene = createScene(canvas, plan, colors, seed, calm);
      } catch (e) {
        console.error(e);
      }
      if (!scene) return drop();
      ready = true;
      scene.onStep((near) => sfx.hoof(near));
    };
    const boot = window.setTimeout(() => {
      cancelWarm = warmHorse(build);
    }, 60);

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      time += dt;
      const mode = phaseRef.current;

      if (mode !== 'gate' && ready) {
        if (!noise) {
          sfx.gate();
          noise = crowd();
        }
        const rate = playRate(plan, tick);
        tick = Math.min(plan.length - 1, tick + dt * 60 * rate);
        scene?.setRate(rate);
        if (rate < 0.7 !== wasSlow) {
          wasSlow = !wasSlow;
          setSlow(wasSlow);
        }
        for (const [i, e] of plan.effects.entries()) {
          if (tick < e.tick || fired.has(i)) continue;
          fired.add(i);
          setToast({ horse: e.horse, text: EFFECT_LABEL[e.type] });
          window.clearTimeout(toastTimer);
          toastTimer = window.setTimeout(() => setToast(null), 1100);
        }
        if (mode === 'run' && tick >= plan.lastCross + AFTER) {
          setToast(null);
          sfx.reveal();
          go('done');
        }
      }

      const nose = plan.lanes.map((l) => sample(l.x, tick));
      const lead = Math.max(...nose);
      noise?.level(mode === 'done' ? 0.25 : 0.25 + 0.75 * Math.min(1, lead / TRACK_M) ** 2);

      if (count % 8 === 0 && mode !== 'gate') {
        // 들어온 말은 들어온 순서, 나머지는 앞선 순서
        const next = nose
          .map((_, i) => i)
          .sort((a, b) => {
            const ca = plan.lanes[a].cross;
            const cb = plan.lanes[b].cross;
            if (tick >= ca || tick >= cb) return ca - cb;
            return nose[b] - nose[a];
          });
        if (next.join() !== shownOrder) {
          shownOrder = next.join();
          setOrder(next);
        }
      }
      if (count++ % 20 === 0 && scene) {
        const h = box.clientHeight || 1;
        scene.setInsets((head.current!.offsetHeight + 8) / h, (tail.current!.offsetHeight + 8) / h);
      }

      const frame: Frame = { tick, time, dt, mode, star: targetMode ? winner : loser, winner, loser };
      const at = scene?.render(frame, names) ?? [];
      const w = box.clientWidth;
      const h = box.clientHeight;
      for (let i = 0; i < players.length; i++) {
        const el = tags.current[i];
        const t = at[i];
        if (el) {
          el.style.visibility = t?.shown && mode !== 'gate' ? 'visible' : 'hidden';
          if (t) {
            el.style.transform = `translate(${(t.x * w).toFixed(1)}px, ${(t.y * h).toFixed(1)}px) translate(-50%, -100%)`;
            el.style.zIndex = String(Math.round(t.scale * 1000));
          }
        }
        const bar = bars.current[i];
        if (bar) bar.style.left = `${Math.min(100, (nose[i] / TRACK_M) * 100)}%`;
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      window.clearTimeout(boot);
      cancelWarm();
      window.clearTimeout(toastTimer);
      cancelAnimationFrame(raf);
      noise?.stop();
      canvas?.removeEventListener('webglcontextlost', drop);
      scene?.dispose();
      canvas?.remove();
    };
  }, [go, loser, plan, players, seed, targetMode, winner]);

  const n = players.length;
  const cols = n <= 6 ? n : Math.ceil(n / 2);
  const place = new Array<number>(n);
  order.forEach((h, i) => {
    place[h] = i;
  });

  return (
    <div className={`stage race is-${phase}`}>
      <div className="race__view" ref={host} />

      {flat && (
        <div className="race__flat">
          {players.map((p, i) => (
            <div key={p.id} className="race__bar" style={{ '--c': p.color } as CSSProperties}>
              <span
                ref={(el) => {
                  bars.current[i] = el;
                }}
              >
                {p.emoji}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="race__tags" aria-hidden="true">
        {players.map((p, i) => (
          <span
            key={p.id}
            ref={(el) => {
              tags.current[i] = el;
            }}
            className={`race__tag ${phase === 'done' && i === (targetMode ? winner : loser) ? 'is-star' : ''}`}
            style={{ '--c': p.color } as CSSProperties}
          >
            {p.emoji}
            {(n <= 6 || phase === 'done') && <b>{p.name}</b>}
          </span>
        ))}
      </div>

      <div className="stage__head" ref={head}>
        <GameLabel id="horse-race">{t('경마')}</GameLabel>
      </div>

      <div className="race__call" aria-live="polite">
        {slow ? (
          <span key="slow" className="race__toast is-slow">
            {targetMode ? t('1등은 누구?') : t('꼴찌는 누구?')}
          </span>
        ) : (
          toast && (
            <span key={toast.horse + toast.text} className="race__toast">
              <b style={{ color: players[toast.horse].color }}>{players[toast.horse].name}</b> {toast.text}
            </span>
          )
        )}
      </div>

      <div className="race__tail" ref={tail}>
        <ol className={`race__board ${n > 6 ? 'is-two' : ''}`} style={{ '--cols': cols, '--rows': Math.ceil(n / cols) } as CSSProperties} aria-label={t('순위')}>
          {players.map((p, i) => {
            const at = place[i];
            const out = !targetMode && at === n - 1 && phase !== 'gate';
            return (
              <li
                key={p.id}
                className={`race__chip ${out ? 'is-last' : ''} ${at === 0 && phase !== 'gate' ? 'is-first' : ''}`}
                style={{ '--c': p.color, transform: `translate(${(at % cols) * 100}%, ${Math.floor(at / cols) * 100}%)` } as CSSProperties}
              >
                <span className="race__chipin">
                  <i>{phase === 'gate' ? i + 1 : at + 1}</i>
                  <em>{p.emoji}</em>
                  <b>{p.name}</b>
                </span>
              </li>
            );
          })}
        </ol>
        {phase === 'done' && (
          <div className="race__foot">
            {targetMode ? (
              <TargetPicker players={players} title={t('1등 {0}, 마실 사람 지목!', players[winner].name)} onPick={(id) => onFinish([id])} />
            ) : (
              <button className="btn btn--primary btn--lg" onClick={() => onFinish([players[loser].id])}>
                {t('{0} 꼴찌, 벌칙 뽑기', players[loser].name)}
              </button>
            )}
          </div>
        )}
      </div>

      {phase === 'gate' && (
        <div className="race__count">
          <Countdown icon="horse-race" title={t('경마')} tagline={targetMode ? t('1등이 지목한다') : t('꼴찌가 마신다')} onDone={() => go('run')} />
        </div>
      )}
    </div>
  );
}
