const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 화면 위에 잠깐 얹는 캔버스. draw 가 false 를 돌려주면 사라진다 */
function overlay(draw: (g: CanvasRenderingContext2D, t: number, dt: number, w: number, h: number) => boolean) {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = innerWidth;
  const h = innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60';
  document.body.append(canvas);
  const g = canvas.getContext('2d');
  if (!g) return canvas.remove();
  g.scale(dpr, dpr);
  const t0 = performance.now();
  let last = t0;
  const frame = (now: number) => {
    const dt = Math.min(0.04, Math.max(0, now - last) / 1000);
    last = now;
    g.clearRect(0, 0, w, h);
    if (draw(g, (now - t0) / 1000, dt, w, h)) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/** 폭발. 불덩이가 번쩍이고 연기가 뭉게뭉게 올라가다 흩어진다 */
export function explode(x: number, y: number, size: number) {
  if (calm()) return;
  const puff = document.createElement('canvas');
  puff.width = puff.height = 64;
  const tint = (stops: [number, string][]) => {
    const c = puff.cloneNode() as HTMLCanvasElement;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, color] of stops) r.addColorStop(at, color);
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return c;
  };
  const fire = tint([[0, 'rgba(255,244,200,1)'], [0.3, 'rgba(255,190,70,.9)'], [0.65, 'rgba(240,80,30,.45)'], [1, 'rgba(200,30,20,0)']]);
  const smoke = tint([[0, 'rgba(70,58,62,.85)'], [0.55, 'rgba(48,40,46,.5)'], [1, 'rgba(30,26,34,0)']]);
  const make = (n: number, v: number, life: number) =>
    Array.from({ length: n }, () => {
      const a = Math.random() * Math.PI * 2;
      const s = v * size * (0.2 + Math.random() * 0.8);
      return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: size * (0.25 + Math.random() * 0.35), life: life * (0.6 + Math.random() * 0.4), wait: Math.random() * 0.06 };
    });
  const flames = make(26, 3.4, 0.5);
  const clouds = make(22, 2.2, 1.5);
  const sparks = make(46, 9, 0.75);
  overlay((g, t, dt, w, h) => {
    const step = (b: (typeof flames)[number], slow: number, lift: number) => {
      b.vx *= 1 - slow * dt;
      b.vy = b.vy * (1 - slow * dt) - lift * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      return Math.min(1, Math.max(0, (t - b.wait) / b.life));
    };
    for (const b of clouds) {
      const k = step(b, 3.4, size * 1.1);
      if (k <= 0 || k >= 1) continue;
      const r = b.r * (0.8 + k * 1.7);
      g.globalAlpha = Math.min(1, k * 8) * (1 - k) ** 1.3;
      g.drawImage(smoke, b.x - r, b.y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'lighter';
    for (const b of flames) {
      const k = step(b, 5, size * 0.6);
      if (k >= 1) continue;
      const r = b.r * (0.7 + k * 0.9);
      g.globalAlpha = (1 - k) ** 1.6;
      g.drawImage(fire, b.x - r, b.y - r, r * 2, r * 2);
    }
    g.lineCap = 'round';
    for (const b of sparks) {
      const k = step(b, 2.4, -size * 6);
      if (k >= 1) continue;
      g.globalAlpha = 1 - k;
      g.strokeStyle = k < 0.4 ? '#ffe9a8' : '#ff9a3d';
      g.lineWidth = 2.4 * (1 - k * 0.6);
      g.beginPath();
      g.moveTo(b.x, b.y);
      g.lineTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    // 충격파
    if (t < 0.45) {
      const k = t / 0.45;
      g.globalAlpha = (1 - k) ** 2;
      g.strokeStyle = '#fff0c4';
      g.lineWidth = 16 * (1 - k) + 1;
      g.beginPath();
      g.arc(x, y, size * 0.4 + Math.max(w, h) * 0.75 * (1 - (1 - k) ** 3), 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    return t < 1.6;
  });
}

/** 한 점에서 조각이 터져 나온다. 화면 위에 잠깐 얹었다가 스스로 사라진다. */
export function burst(x: number, y: number, colors: string[], opts: { count?: number; speed?: number; gravity?: number } = {}) {
  if (calm()) return;
  const { count = 70, speed = 620, gravity = 1100 } = opts;
  const bits = Array.from({ length: count }, (_, i) => {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.25 + Math.random() * 0.75);
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35, r: Math.random() * 6, spin: (Math.random() - 0.5) * 16, s: 4 + Math.random() * 7, c: colors[i % colors.length] };
  });
  // 참여자 색은 CSS 변수라서 캔버스가 아는 값으로 풀어 준다
  const root = getComputedStyle(document.documentElement);
  for (const b of bits) b.c = b.c.replace(/^var\((--[\w-]+)\)$/, (_, name) => root.getPropertyValue(name).trim());
  const LIFE = 1.5;
  overlay((g, t, dt) => {
    g.globalAlpha = Math.max(0, Math.min(1, (LIFE - t) * 2.5));
    for (const b of bits) {
      b.vx *= 1 - 1.6 * dt;
      b.vy += (gravity - b.vy * 1.6) * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.spin * dt;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.fillStyle = b.c;
      g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * 0.66);
      g.restore();
    }
    return t < LIFE;
  });
}

export function burstFrom(el: Element | null, colors: string[], opts?: Parameters<typeof burst>[3]) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2, colors, opts);
}
