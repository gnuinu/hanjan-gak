import { useSession } from '../store/session';

// 사운드 소스를 따로 두지 않고 WebAudio로 직접 만든다.
// 에셋이 없으니 오프라인에서도 그냥 된다.
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

type Tone = { freq: number; dur: number; delay?: number; type?: OscillatorType; gain?: number };

function play(tones: Tone[]) {
  if (!useSession.getState().settings.sound) return;
  const ac = audio();
  if (!ac) return;
  for (const t of tones) {
    const start = ac.currentTime + (t.delay ?? 0);
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = t.type ?? 'square';
    osc.frequency.setValueAtTime(t.freq, start);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(t.gain ?? 0.14, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
    osc.connect(amp).connect(ac.destination);
    osc.start(start);
    osc.stop(start + t.dur + 0.02);
  }
}

/** 잡음을 걸러 만든 타격음 */
function thump(dur: number, from: number, to: number, gain: number) {
  if (!useSession.getState().settings.sound) return;
  const ac = audio();
  if (!ac) return;
  const len = Math.ceil(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(from, ac.currentTime);
  lp.frequency.exponentialRampToValueAtTime(to, ac.currentTime + dur);
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(lp).connect(amp).connect(ac.destination);
  src.start();
}

function buzz(pattern: number | number[]) {
  if (!useSession.getState().settings.haptics) return;
  navigator.vibrate?.(pattern);
}

export const sfx = {
  /** 버튼/카드 탭 */
  tap() {
    play([{ freq: 660, dur: 0.05, gain: 0.07 }]);
    buzz(8);
  },
  /** 카운트다운 한 칸 */
  tick() {
    play([{ freq: 880, dur: 0.06, gain: 0.09 }]);
    buzz(12);
  },
  /** 출발 신호 */
  go() {
    play([
      { freq: 523, dur: 0.09 },
      { freq: 784, dur: 0.16, delay: 0.1 },
    ]);
    buzz([20, 40, 40]);
  },
  /** 바늘이 칸을 지나는 딸깍 */
  ratchet() {
    thump(0.03, 5200, 1800, 0.3);
    buzz(5);
  },
  /** 말발굽. 가까울수록 크게 */
  hoof(near: number) {
    thump(0.07, 420, 90, 0.5 * near);
  },
  /** 출발 게이트가 열린다 */
  gate() {
    thump(0.16, 3800, 240, 0.7);
    play([{ freq: 1180, dur: 0.5, type: 'triangle', gain: 0.12 }]);
    buzz([30, 20, 30]);
  },
  /** 구슬이 놋쇠 핀에 부딪힌다 */
  pin(bumper: boolean) {
    const f = bumper ? 330 + Math.random() * 60 : 2100 + Math.random() * 1500;
    if (bumper) play([{ freq: f, dur: 0.16, type: 'triangle', gain: 0.16 }, { freq: f * 1.5, dur: 0.1, delay: 0.03, type: 'square', gain: 0.03 }]);
    else play([{ freq: f, dur: 0.09, type: 'sine', gain: 0.05 }]);
    thump(0.03, bumper ? 1400 : 5200, 500, bumper ? 0.3 : 0.12);
    if (bumper) buzz(8);
  },
  /** 유리나 쇠에 쨍 */
  clink() {
    play([
      { freq: 2480, dur: 0.34, type: 'sine', gain: 0.09 },
      { freq: 3710, dur: 0.22, type: 'sine', gain: 0.05 },
    ]);
    thump(0.03, 6000, 1800, 0.2);
    buzz(10);
  },
  /** 술잔에 퐁당 */
  plop() {
    thump(0.32, 1500, 260, 0.6);
    play([
      { freq: 240, dur: 0.09, type: 'sine', gain: 0.3 },
      { freq: 420, dur: 0.1, delay: 0.07, type: 'sine', gain: 0.24 },
      { freq: 760, dur: 0.08, delay: 0.16, type: 'sine', gain: 0.1 },
    ]);
    buzz([20, 30, 90]);
  },
  /** 카드나 판이 휙 지나간다 */
  whoosh() {
    thump(0.16, 1600, 420, 0.22);
  },
  /** 숫자를 외친다. 뒤로 갈수록 높아진다 */
  call(n: number) {
    const f = 392 * 2 ** (Math.min(n, 12) / 12);
    play([
      { freq: f, dur: 0.09, type: 'triangle', gain: 0.2 },
      { freq: f * 1.5, dur: 0.14, delay: 0.06, type: 'triangle', gain: 0.13 },
    ]);
    buzz(18);
  },
  /** 심장 소리 한 번 */
  heart() {
    play([
      { freq: 62, dur: 0.12, type: 'sine', gain: 0.4 },
      { freq: 50, dur: 0.14, delay: 0.17, type: 'sine', gain: 0.32 },
    ]);
    buzz([14, 120, 10]);
  },
  /** 심지가 타들어 간다 */
  fuse(sec: number) {
    thump(sec, 7800, 5200, 0.22);
    buzz([10, 40, 10, 30, 10, 20, 10, 10, 10]);
  },
  /** 폭탄 */
  boom() {
    thump(0.9, 2600, 60, 0.9);
    play([
      { freq: 90, dur: 0.5, type: 'sine', gain: 0.4 },
      { freq: 52, dur: 0.8, delay: 0.06, type: 'sine', gain: 0.4 },
    ]);
    buzz([90, 40, 220]);
  },
  /** 무사 통과 */
  safe() {
    play([
      { freq: 587, dur: 0.08, type: 'triangle' },
      { freq: 880, dur: 0.12, delay: 0.07, type: 'triangle' },
    ]);
    buzz(15);
  },
  /** 걸렸다 */
  bust() {
    play([
      { freq: 220, dur: 0.22, type: 'sawtooth', gain: 0.16 },
      { freq: 165, dur: 0.34, delay: 0.14, type: 'sawtooth', gain: 0.16 },
    ]);
    buzz([60, 50, 140]);
  },
  /** 결과 발표 전광판 */
  reveal() {
    play([
      { freq: 392, dur: 0.1 },
      { freq: 523, dur: 0.1, delay: 0.09 },
      { freq: 784, dur: 0.26, delay: 0.18 },
    ]);
    buzz([30, 30, 30, 30, 90]);
  },
};

/** 관중석의 함성. 잡음을 걸러 계속 흘리고, 크기만 바꾼다 */
export function crowd() {
  const ac = useSession.getState().settings.sound ? audio() : null;
  if (!ac) return { level: (_: number) => {}, stop: () => {} };
  const len = ac.sampleRate * 2;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (0.7 + 0.3 * Math.sin((i / len) * Math.PI * 14));
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.6;
  band.frequency.value = 620;
  const amp = ac.createGain();
  amp.gain.value = 0;
  src.connect(band).connect(amp).connect(ac.destination);
  src.start();
  return {
    /** 0~1 */
    level(v: number) {
      amp.gain.setTargetAtTime(v * 0.13, ac.currentTime, 0.25);
      band.frequency.setTargetAtTime(520 + v * 520, ac.currentTime, 0.4);
    },
    stop() {
      amp.gain.setTargetAtTime(0, ac.currentTime, 0.12);
      src.stop(ac.currentTime + 0.6);
    },
  };
}
