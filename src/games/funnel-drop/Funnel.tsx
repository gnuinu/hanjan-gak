import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../../domain/game';
import { toLight } from '../../gl/math';
import { Countdown } from '../../ui/Countdown';
import { sfx } from '../../ui/feedback';
import { GameLabel } from '../../ui/GameIcon';
import { planDrop } from './drop';
import { closeFinish, playbackFrame } from './finish';
import { FunnelFlat } from './FunnelFlat';
import { createScene, type Scene } from './scene';
import { simulateFunnel } from './simulate';
import './funnel.css';
import { t } from '../../i18n';

/** 잔에 빠진 뒤 결과를 띄우기까지의 틱 */
const AFTER = 62;

type Phase = 'ready' | 'running' | 'done';

export function FunnelDrop({ players, seed, onFinish }: GameProps) {
  const sim = useMemo(() => simulateFunnel(players.length, seed), [players.length, seed]);
  const plan = useMemo(() => planDrop(sim), [sim]);
  const [calm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const finish = useMemo(() => (calm ? null : closeFinish(sim)), [sim, calm]);
  const loser = plan.loser;

  const [phase, setPhase] = useState<Phase>('ready');
  const [flat, setFlat] = useState(false);
  const [position, setPosition] = useState(0); // 평면 그림일 때만 쓴다
  const [hud, setHud] = useState({ out: 0, pair: [] as number[], duel: false, fell: false });

  const host = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLSpanElement | null)[]>([]);
  const phaseRef = useRef<Phase>('ready');
  const go = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  useEffect(() => {
    const box = host.current!;
    let scene: Scene | null = null;
    let ready = false;
    let isFlat = false;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const drop = () => {
      scene = null;
      ready = true;
      isFlat = true;
      canvas.remove();
      setFlat(true);
    };
    // 카운트다운이 먼저 그려진 다음에 판을 짠다
    const boot = window.setTimeout(async () => {
      await document.fonts.load('100px "Black Han Sans"', t('한잔각')).catch(() => {});
      if (!box.isConnected) return;
      canvas.addEventListener('webglcontextlost', drop);
      box.append(canvas);
      try {
        scene = createScene(canvas, sim, plan, players.map((p) => toLight(p.color)), players.map((p) => p.emoji), seed, calm);
      } catch (e) {
        console.error(e);
      }
      if (!scene) return drop();
      ready = true;
    }, 60);

    let raf = 0;
    let last = 0;
    let time = 0;
    let ticks = 0;
    let count = 0;
    let heard = -1;
    let lastPin = 0;
    let shown = '';
    let plopped = false;
    const landed = new Set<number>();
    const end = plan.splash + AFTER;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      time += dt;
      if (phaseRef.current !== 'ready' && ready) ticks += dt * 60;
      const frame = playbackFrame(ticks, finish);
      const f = Math.min(sim.frames.length - 1, Math.floor(frame));

      if (phaseRef.current === 'running') {
        for (let k = heard + 1; k <= f; k++) {
          const hits = sim.frames[k].hits;
          if (!hits.length || now - lastPin < 45) continue;
          lastPin = now;
          sfx.pin(hits.some((p) => sim.pegs[p].bumper));
        }
        heard = Math.max(heard, f);
        for (const i of sim.ranking) {
          if (i === loser || landed.has(i) || frame < plan.from[i] + 9) continue;
          landed.add(i);
          sfx.clink();
        }
        if (!plopped && frame >= plan.splash) {
          plopped = true;
          sfx.plop();
        }

        const left = sim.ranking.filter((i) => frame < sim.exitAt[i]);
        const balls = sim.frames[f].balls;
        const pair = [...left].sort((a, b) => balls[a].y - balls[b].y).slice(0, 2);
        const next = {
          out: players.length - left.length,
          pair,
          duel: finish !== null && frame >= finish.start && frame < finish.end,
          fell: frame >= plan.splash,
        };
        const key = JSON.stringify(next);
        if (key !== shown) {
          shown = key;
          setHud(next);
        }
        if (frame >= end) {
          sfx.bust();
          go('done');
        }
      }

      if (count++ % 15 === 0) {
        const h = box.clientHeight || 1;
        scene?.setInsets((head.current!.offsetHeight + 6) / h, (foot.current!.offsetHeight + 6) / h);
      }
      if (isFlat) setPosition(Math.min(frame, sim.frames.length - 1));
      const at = scene?.render({ frame, time, dt, mode: phaseRef.current }) ?? [];
      const w = box.clientWidth;
      const h = box.clientHeight;
      tags.current.forEach((el, i) => {
        if (!el) return;
        const t = at[i];
        el.style.visibility = t?.shown && phaseRef.current !== 'ready' ? 'visible' : 'hidden';
        if (t) el.style.transform = `translate(${(t.x * w).toFixed(1)}px, ${(t.y * h).toFixed(1)}px) translate(-50%, -100%)`;
      });
    };
    raf = requestAnimationFrame(loop);

    return () => {
      window.clearTimeout(boot);
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', drop);
      scene?.dispose();
      canvas.remove();
    };
  }, [calm, finish, go, loser, plan, players, seed, sim]);

  const n = players.length;
  return (
    <div className={`stage fn-stage is-${phase} ${hud.duel ? 'is-duel' : ''}`}>
      <div className="fn__view" ref={host} />
      {flat && (
        <div className="fn">
          <FunnelFlat sim={sim} players={players} position={position} duel={hud.duel ? hud.pair : []} />
        </div>
      )}

      <div className="fn__tags" aria-hidden="true">
        {players.map((p, i) => {
          const star = hud.fell && i === loser;
          if (!star && !hud.duel && (hud.fell || n > 6)) return null;
          if (hud.duel && !hud.pair.includes(i)) return null;
          return (
            <span
              key={p.id}
              ref={(el) => {
                tags.current[i] = el;
              }}
              className={`fn__tag ${star ? 'is-star' : ''}`}
              style={{ borderColor: p.color, visibility: 'hidden' }}
            >
              {p.name}
            </span>
          );
        })}
      </div>

      <div className="stage__head" ref={head}>
        <GameLabel id="funnel-drop">{t('깔때기')}</GameLabel>
        <span className="topbar__spacer" />
        {phase !== 'ready' && <span className="fn__status">{t('{0}/{1}명 탈출', Math.min(hud.out, n - 1), n)}</span>}
      </div>

      {hud.duel && <div className="fn__call">{t('마지막 한 명은 누구?')}</div>}

      <div className="fn__foot" ref={foot}>
        {phase === 'done' ? (
          <button className="btn btn--danger btn--lg fn__result" onClick={() => onFinish([players[loser].id])}>
            {t('{0} 퐁당, 벌칙 뽑기', players[loser].name)}
          </button>
        ) : (
          <div className="fn__leaders" aria-label={t('뒤처진 두 명')}>
            {phase === 'running' &&
              hud.pair.map((i, k) => (
                <span key={i} style={{ borderColor: players[i].color }}>
                  <b>{t('{0}등', n - k)}</b> {players[i].emoji} {players[i].name}
                </span>
              ))}
          </div>
        )}
      </div>

      {phase === 'ready' && (
        <div className="fn__count">
          <Countdown icon="funnel-drop" title={t('깔때기')} tagline={t('꼴찌로 나온 공이 벌칙잔에 빠진다')} onDone={() => go('running')} />
        </div>
      )}
    </div>
  );
}
