import { useSession } from '../store/session';

// 사운드 소스를 따로 두지 않고 WebAudio로 직접 만든다.
// 에셋이 없으니 오프라인에서도 그냥 된다.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

const LOUDNESS = 1.15;
/** 이 크기까지 들어와도 곡선이 받아낸다 */
const CURVE_RANGE = 3;

/** 0.7까지는 그대로 두고, 그 위는 0.98을 넘지 않게 둥글게 누른다 */
function softLimit() {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * CURVE_RANGE;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
  }
  return curve;
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    ctx = new Ctor();
    // 소리가 겹쳐도 찌그러지지 않게 한곳에서 눌러준다.
    // 컴프레서는 켜진 직후 소리를 막고 있어서 첫 탭이 작게 났다. 상태가 없는 곡선으로 누른다.
    master = ctx.createGain();
    master.gain.value = LOUDNESS / CURVE_RANGE;
    const limiter = ctx.createWaveShaper();
    limiter.curve = softLimit();
    master.connect(limiter).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function out(ac: AudioContext): AudioNode {
  return master ?? ac.destination;
}

type Tone = {
  freq: number;
  dur: number;
  delay?: number;
  type?: OscillatorType;
  gain?: number;
  /** 있으면 이 주파수까지 미끄러진다 (퐁당, 떨어지는 음 등) */
  glideTo?: number;
};

function play(tones: Tone[]) {
  if (!useSession.getState().settings.sound) return;
  const ac = audio();
  if (!ac) return;
  for (const t of tones) {
    const start = ac.currentTime + (t.delay ?? 0);
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    // 기본은 sine + 약한 배음. square는 자주 들으면 귀가 아파서 쓰지 않는다.
    osc.type = t.type ?? 'sine';
    osc.frequency.setValueAtTime(t.freq, start);
    if (t.glideTo) osc.frequency.exponentialRampToValueAtTime(t.glideTo, start + t.dur);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(t.gain ?? 0.14, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
    osc.connect(amp).connect(out(ac));
    osc.start(start);
    osc.stop(start + t.dur + 0.02);
    if (!t.type) {
      // 2배음·3배음을 살짝 얹어 또렷하지만 부드럽게
      for (const [mult, level] of [[2, 0.25], [3, 0.07]] as const) {
        const harm = ac.createOscillator();
        const harmAmp = ac.createGain();
        harm.type = 'sine';
        harm.frequency.setValueAtTime(t.freq * mult, start);
        if (t.glideTo) harm.frequency.exponentialRampToValueAtTime(t.glideTo * mult, start + t.dur);
        harmAmp.gain.setValueAtTime(0.0001, start);
        harmAmp.gain.exponentialRampToValueAtTime((t.gain ?? 0.14) * level, start + 0.012);
        harmAmp.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
        harm.connect(harmAmp).connect(out(ac));
        harm.start(start);
        harm.stop(start + t.dur + 0.02);
      }
    }
  }
}

/** 잡음을 걸러 만든 타격음 */
function thump(dur: number, from: number, to: number, gain: number, delay = 0, decay = 2) {
  if (!useSession.getState().settings.sound) return;
  const ac = audio();
  if (!ac) return;
  const len = Math.ceil(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  const start = ac.currentTime + delay;
  lp.frequency.setValueAtTime(from, start);
  lp.frequency.exponentialRampToValueAtTime(to, start + dur);
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(lp).connect(amp).connect(out(ac));
  src.start(start);
}

/** 밴드패스를 쓸어 만든 휙 소리 */
function sweep(dur: number, from: number, to: number, gain: number) {
  if (!useSession.getState().settings.sound) return;
  const ac = audio();
  if (!ac) return;
  const len = Math.ceil(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.1;
  band.frequency.setValueAtTime(from, ac.currentTime);
  band.frequency.exponentialRampToValueAtTime(to, ac.currentTime + dur);
  const amp = ac.createGain();
  amp.gain.setValueAtTime(0.0001, ac.currentTime);
  amp.gain.exponentialRampToValueAtTime(gain, ac.currentTime + dur * 0.4);
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  src.connect(band).connect(amp).connect(out(ac));
  src.start();
}

function buzz(pattern: number | number[]) {
  if (!useSession.getState().settings.haptics) return;
  navigator.vibrate?.(pattern);
}

export const sfx = {
  /** 버튼/카드 탭 */
  tap() {
    play([{ freq: 660, dur: 0.07, gain: 0.1 }]);
    buzz(8);
  },
  /** 취소/뒤로가기. 확인음과 반대로 떨어진다 */
  cancel() {
    play([
      { freq: 660, dur: 0.08, gain: 0.11 },
      { freq: 440, dur: 0.12, delay: 0.08, gain: 0.1 },
    ]);
    buzz(8);
  },
  /** 카운트다운 한 칸 */
  tick() {
    play([{ freq: 880, dur: 0.08, gain: 0.11 }]);
    buzz(12);
  },
  /** 출발 신호 */
  go() {
    play([
      { freq: 523, dur: 0.1, gain: 0.13 },
      { freq: 784, dur: 0.2, delay: 0.1, gain: 0.15 },
    ]);
    buzz([20, 40, 40]);
  },
  /** 타이머 경고. 짧게 두 번 */
  warning() {
    play([
      { freq: 1047, dur: 0.09, gain: 0.13 },
      { freq: 1047, dur: 0.09, delay: 0.17, gain: 0.13 },
    ]);
    buzz([15, 60, 15]);
  },
  /** 차례를 넘긴다 */
  handoff() {
    play([
      { freq: 523, dur: 0.09, gain: 0.12 },
      { freq: 659, dur: 0.09, delay: 0.1, gain: 0.12 },
      { freq: 784, dur: 0.14, delay: 0.2, gain: 0.13 },
    ]);
    buzz(15);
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
    if (bumper) play([{ freq: f, dur: 0.16, type: 'triangle', gain: 0.16 }, { freq: f * 1.5, dur: 0.1, delay: 0.03, gain: 0.03 }]);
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
    thump(0.12, 2000, 500, 0.25);
    play([
      { freq: 300, dur: 0.22, gain: 0.28, glideTo: 720 },
      { freq: 600, dur: 0.16, delay: 0.04, gain: 0.1, glideTo: 1100 },
    ]);
    buzz([20, 30, 90]);
  },
  /** 카드나 판이 휙 지나간다 */
  whoosh() {
    sweep(0.22, 500, 2600, 0.34);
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
  /** 심장 소리 한 번. 폰 스피커에서도 들리게 배음을 얹는다 */
  heart() {
    play([
      { freq: 62, dur: 0.14, type: 'sine', gain: 0.34 },
      { freq: 124, dur: 0.14, type: 'sine', gain: 0.2 },
      { freq: 186, dur: 0.1, type: 'sine', gain: 0.07 },
      { freq: 52, dur: 0.14, delay: 0.17, type: 'sine', gain: 0.27 },
      { freq: 104, dur: 0.14, delay: 0.17, type: 'sine', gain: 0.15 },
    ]);
    buzz([14, 120, 10]);
  },
  /** 심지가 타들어 간다. 타닥거림이 끝으로 갈수록 빨라진다 */
  fuse(sec: number) {
    sweep(sec, 6500, 7500, 0.035);
    let t = 0.02;
    while (t < sec - 0.05) {
      thump(0.018, 9000, 5000, 0.12 + Math.random() * 0.18, t, 1);
      t += (0.015 + Math.random() * 0.075) * (1.15 - t / (sec * 1.2));
    }
    buzz([10, 40, 10, 30, 10, 20, 10, 10, 10]);
  },
  /** 폭탄. 작은 스피커에서도 느껴지게 중역을 넣는다 */
  boom() {
    thump(0.7, 3800, 120, 0.85, 0, 1.4);
    play([
      { freq: 160, dur: 0.45, type: 'sine', gain: 0.3, glideTo: 55 },
      { freq: 320, dur: 0.18, type: 'sine', gain: 0.14, glideTo: 90 },
    ]);
    buzz([90, 40, 220]);
  },
  /** 무사 통과 */
  safe() {
    play([
      { freq: 587, dur: 0.1, gain: 0.13 },
      { freq: 880, dur: 0.16, delay: 0.07, gain: 0.15 },
    ]);
    buzz(15);
  },
  /** 걸렸다 */
  bust() {
    play([
      { freq: 220, dur: 0.3, type: 'triangle', gain: 0.18, glideTo: 147 },
      { freq: 110, dur: 0.3, type: 'sine', gain: 0.12, glideTo: 74 },
    ]);
    buzz([60, 50, 140]);
  },
  /** 벌칙 확정 */
  penalty() {
    thump(0.12, 1200, 300, 0.3);
    play([{ freq: 196, dur: 0.35, type: 'triangle', gain: 0.2, glideTo: 98 }]);
    buzz([50, 40, 120]);
  },
  /** 결과 발표 전광판 */
  reveal() {
    play([
      { freq: 392, dur: 0.11, gain: 0.12 },
      { freq: 523, dur: 0.11, delay: 0.09, gain: 0.13 },
      { freq: 784, dur: 0.3, delay: 0.18, gain: 0.16 },
      { freq: 1047, dur: 0.34, delay: 0.18, gain: 0.06 },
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
  src.connect(band).connect(amp).connect(out(ac));
  src.start();
  let wanted = 0;
  // 도중에 소리를 꺼도 바로 조용해지게 설정을 지켜본다.
  const timer = window.setInterval(() => {
    const on = useSession.getState().settings.sound;
    amp.gain.setTargetAtTime(on ? wanted * 0.13 : 0, ac.currentTime, 0.12);
  }, 250);
  return {
    /** 0~1 */
    level(v: number) {
      wanted = v;
      const on = useSession.getState().settings.sound;
      amp.gain.setTargetAtTime(on ? v * 0.13 : 0, ac.currentTime, 0.25);
      band.frequency.setTargetAtTime(520 + v * 520, ac.currentTime, 0.4);
    },
    stop() {
      window.clearInterval(timer);
      amp.gain.setTargetAtTime(0, ac.currentTime, 0.12);
      src.stop(ac.currentTime + 0.6);
    },
  };
}
