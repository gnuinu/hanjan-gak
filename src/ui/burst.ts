/** 한 점에서 조각이 터져 나온다. 화면 위에 잠깐 얹었다가 스스로 사라진다. */
export function burst(x: number, y: number, colors: string[], opts: { count?: number; speed?: number; gravity?: number } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { count = 70, speed = 620, gravity = 1100 } = opts;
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

  const bits = Array.from({ length: count }, (_, i) => {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.25 + Math.random() * 0.75);
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35, r: Math.random() * 6, spin: (Math.random() - 0.5) * 16, s: 4 + Math.random() * 7, c: colors[i % colors.length] };
  });
  // 참여자 색은 CSS 변수라서 캔버스가 아는 값으로 풀어 준다
  const root = getComputedStyle(document.documentElement);
  for (const b of bits) b.c = b.c.replace(/^var\((--[\w-]+)\)$/, (_, name) => root.getPropertyValue(name).trim());
  const LIFE = 1.5;
  const t0 = performance.now();
  let last = t0;
  const frame = (now: number) => {
    const t = (now - t0) / 1000;
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    g.clearRect(0, 0, w, h);
    if (t > LIFE) return canvas.remove();
    g.globalAlpha = Math.min(1, (LIFE - t) * 2.5);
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
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export function burstFrom(el: Element | null, colors: string[], opts?: Parameters<typeof burst>[3]) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2, colors, opts);
}
