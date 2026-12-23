import { STRIDE, type Shape } from './shapes';
import type { M4 } from './math';

/** WebGL2 를 쓰는 데 필요한 최소한의 도구. 라이브러리는 쓰지 않는다. */

export interface Program {
  use: () => void;
  u: (name: string) => WebGLUniformLocation | null;
}

export function createProgram(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\nprecision highp sampler2DShadow;\n${src}`);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    const logs = gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('\n');
    throw new Error(`shader: ${gl.getProgramInfoLog(p)} ${logs}`);
  }
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    use: () => gl.useProgram(p),
    u(name) {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
      return cache.get(name)!;
    },
  };
}

/** 복사본 하나에 숫자 20개: 행렬 16, 색 3, 스스로 내는 빛 1 */
const EACH = 20;

/** 같은 모양을 여러 개 한 번에 그린다 */
export function createBatch(gl: WebGL2RenderingContext, shape: Shape, max = 1) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape.v), gl.STATIC_DRAW);
  for (const [loc, size, at] of [[0, 3, 0], [1, 3, 3], [2, 2, 6], [3, 3, 8]]) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, at * 4);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(shape.i), gl.STATIC_DRAW);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, max * EACH * 4, gl.DYNAMIC_DRAW);
  for (let k = 0; k < 5; k++) {
    gl.enableVertexAttribArray(4 + k);
    gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, EACH * 4, k * 16);
    gl.vertexAttribDivisor(4 + k, 1);
  }
  gl.bindVertexArray(null);
  const data = new Float32Array(max * EACH);
  let count = 0;
  let dirty = false;
  return {
    clear() {
      count = 0;
      dirty = true;
    },
    add(m: M4, color: readonly number[] = [1, 1, 1], glow = 0) {
      if (count >= max) return;
      data.set(m, count * EACH);
      data.set(color, count * EACH + 16);
      data[count * EACH + 19] = glow;
      count++;
      dirty = true;
    },
    draw() {
      if (!count) return;
      gl.bindVertexArray(vao);
      if (dirty) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * EACH);
        dirty = false;
      }
      gl.drawElementsInstanced(gl.TRIANGLES, shape.i.length, gl.UNSIGNED_INT, 0, count);
    },
  };
}
export type Batch = ReturnType<typeof createBatch>;

/** 캔버스에 그린 그림을 텍스처로. 색은 sRGB 로 읽는다 */
export function paint(gl: WebGL2RenderingContext, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return t;
}

/** 빛 쪽에서 본 깊이를 담아 두는 그림자 판 */
export function createShadowMap(gl: WebGL2RenderingContext, size: number) {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
  ])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return {
    tex,
    begin() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, size, size);
      gl.clear(gl.DEPTH_BUFFER_BIT);
    },
    end: () => gl.bindFramebuffer(gl.FRAMEBUFFER, null),
  };
}

/** 화면 크기에 맞추되, 버거운 기기에서는 해상도를 조금씩 낮춘다 */
export function createResizer(canvas: HTMLCanvasElement) {
  let quality = 1;
  let slow = 1 / 60;
  let since = 0;
  return (dt: number) => {
    since += dt;
    if (dt > 0) slow += (dt - slow) * 0.04;
    if (slow > 0.026 && quality > 0.55 && since > 1.5) {
      quality *= 0.82;
      slow = 1 / 60;
      since = 0;
    }
    const dpr = Math.min(devicePixelRatio || 1, 2) * quality;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
}
