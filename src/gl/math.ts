/** 4x4 행렬(열 우선)과 작은 도우미 */
export type V3 = [number, number, number];
export type M4 = Float32Array;

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const ease = (v: number) => {
  const c = clamp(v);
  return c * c * (3 - 2 * c);
};
export const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** 프레임 길이에 상관없이 같은 빠르기로 따라간다 */
export const chase = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const m4 = (...v: number[]): M4 => new Float32Array(v);
export const I = () => m4(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
export const move = (x: number, y: number, z: number) => m4(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1);
export const scale = (x: number, y = x, z = x) => m4(x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1);
export const rotX = (a: number) => m4(1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1);
export const rotY = (a: number) => m4(Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1);

/** 왼쪽 것이 나중에 적용된다: mul(옮기기, 돌리기, 키우기) */
export function mul(...ms: M4[]): M4 {
  return ms.reduce((a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  });
}
export const apply = (m: M4, p: V3): V3 => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];

export function lookAt(eye: V3, at: V3, up: V3 = [0, 1, 0]): M4 {
  const f = norm(sub(at, eye));
  const r = norm(cross(f, up));
  const u = cross(r, f);
  return m4(r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1);
}
export function perspective(tan: number, aspect: number, near: number, far: number): M4 {
  return m4(1 / (tan * aspect), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0);
}
export const ortho = (r: number, near: number, far: number) => m4(1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, 2 / (near - far), 0, 0, 0, (far + near) / (near - far), 1);

/** '#ffb020' 이나 'var(--p1)' 을 빛의 세기로 */
export function toLight(color: string): V3 {
  const name = /^var\((--[\w-]+)\)$/.exec(color)?.[1];
  const hex = name ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : color;
  const n = parseInt(hex.replace('#', ''), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => v ** 2.2) as V3;
}
