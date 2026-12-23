/** 어두운 술집 탁자, 머리 위 갓등 하나, 양옆의 네온. 모든 물건이 이 빛을 함께 쓴다. */

export const objectVS = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec3 aCol;
layout(location=4) in mat4 aM; layout(location=8) in vec4 aTint;
uniform mat4 uVP, uSun; uniform vec2 uShift;
out vec3 vW, vN, vO, vCol; out vec2 vUv; out vec4 vS; out float vGlow;
void main(){
  vec4 w = aM * vec4(aPos, 1);
  vW = w.xyz; vN = mat3(aM) * aNrm; vO = aPos; vUv = aUv; vCol = aCol * aTint.rgb; vGlow = aTint.a;
  vS = uSun * w;
  gl_Position = uVP * w; gl_Position.y += uShift.y * gl_Position.w;
}`;

export const depthFS = `void main(){}`;

export const objectFS = `
in vec3 vW, vN, vO, vCol; in vec2 vUv; in vec4 vS; in float vGlow; out vec4 o;
uniform vec3 uEye, uRight, uUp, uLamp; uniform int uKind; uniform vec3 uMat; // 거칠기, 금속, 코팅
uniform sampler2D uTex; uniform sampler2DShadow uShade; uniform float uTime, uRipple;
uniform vec2 uGlassAt;
const vec3 KEY = vec3(-.55, .726, .41);
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 env(vec3 d, float r){
  vec3 c = mix(vec3(.16, .085, .045), vec3(.022, .020, .034), smoothstep(-.5, .5, d.y)) + vec3(.34, .22, .12) * smoothstep(.55, 0., abs(d.y - .1));
  vec2 p = d.xz / max(d.y, .08) - vec2(-.34, -.62);
  float s = .05 + r * .9;
  vec2 q = smoothstep(vec2(.62, .30) + s, vec2(.62, .30) - s, abs(p));
  c += vec3(5.4, 4.3, 2.9) * q.x * q.y * step(0., d.y) / (1. + r * 3.);
  float band = smoothstep(.07 + r * .5, 0., abs(d.y - .34));
  c += vec3(2.6, .34, .30) * band * smoothstep(.15, .8, -d.x) * smoothstep(.95, .2, abs(d.z)) / (1. + r * 2.);
  c += vec3(.12, 1.25, 1.15) * band * smoothstep(.15, .8, d.x) * smoothstep(.95, .2, abs(d.z)) / (1. + r * 2.);
  return c;
}
float shadow(vec3 N){
  vec3 s = vS.xyz * .5 + .5;
  float bias = .0014 + .0022 * (1. - max(0., dot(N, KEY)));
  float v = 0.;
  for (int k = 0; k < 9; k++) {
    vec2 d = vec2(float(k % 3) - 1., float(k / 3) - 1.) * 1.25 / 1536.;
    v += texture(uShade, vec3(s.xy + d, s.z - bias));
  }
  vec2 e = smoothstep(vec2(0.), vec2(.04), s.xy) * smoothstep(vec2(1.), vec2(.96), s.xy);
  return mix(1., v / 9., e.x * e.y);
}
vec3 wood(vec2 p, vec3 a, vec3 b){
  float w = noise(vec2(p.x * 2.2, p.y * 26.) + noise(p * 3.) * 2.4);
  float f = noise(vec2(p.x * 9., p.y * 190.));
  return mix(a, b, w * .75 + f * .35);
}
void main(){
  vec3 N = normalize(vN), V = normalize(uEye - vW), alb = vCol; float rough = uMat.x, metal = uMat.y, coat = uMat.z, glow = vGlow, alpha = 1.;
  if (dot(N, V) < 0. && uKind != 4) N = -N;
  if (uKind == 1) { // 탁자
    vec2 p = vW.zx; float plank = floor(p.y / .52); p.x += hash(vec2(plank, 3.)) * 9.;
    alb = wood(p, vec3(.060, .026, .012), vec3(.155, .072, .032)) * (.75 + .5 * hash(vec2(plank, 7.)));
    float gap = abs(fract(p.y / .52) - .5) * .52; alb *= mix(1., .25, smoothstep(.256, .2595, gap));
    rough = .34 + .22 * noise(p * 14.);
  } else if (uKind == 2) alb = pow(texture(uTex, vUv).rgb, vec3(1.05)) * vCol; // 판
  else if (uKind == 7) { // 마름모 금줄을 새긴 옻칠
    vec2 g = abs(fract(vec2(vUv.x + vUv.y * 1.7, vUv.x - vUv.y * 1.7) * 7.) - .5), w = fwidth(g);
    vec2 l = smoothstep(.012 + w, vec2(.012), g);
    alb = mix(vCol, vec3(.42, .22, .06), max(l.x, l.y) * .55);
  } else if (uKind == 6) alb = wood(abs(vN.z) > .8 ? vO.xy * vec2(.9, 1.4) : vO.zx * vec2(.9, 1.4) + vO.y, vec3(.075, .024, .012), vec3(.19, .064, .028)) * vCol; // 틀
  else if (uKind == 3) { // 구슬. 줄무늬는 공과 함께 구르고 얼굴은 늘 이쪽을 본다
    vec3 q = vO / .03;
    float swirl = abs(q.y + .26 * sin(q.x * 3.1 + q.z * 2.2));
    float a = fwidth(swirl);
    alb = mix(vCol, vec3(.92, .90, .84), smoothstep(.17 + a, .17 - a, swirl) * .85);
    alb = mix(alb, vCol * .42, smoothstep(.03 + a, a, abs(swirl - .20)) * .7);
    vec2 e = vec2(dot(N, uRight), dot(N, uUp));
    float m = length(e), b = fwidth(m);
    alb = mix(alb, vCol * 1.12, smoothstep(.77 + b, .77 - b, m) * .96);
    vec2 uv = e / .70 * .5 + .5;
    vec4 t = texture(uTex, vec2((uv.x + vUvTile.x) / 4., (1. - uv.y + vUvTile.y) / 3.));
    if (max(abs(e.x), abs(e.y)) < .70) alb = mix(alb, t.rgb / max(t.a, .01), t.a);
  }
  float sh = shadow(N);
  float pool = exp(-dot(vW.xz - uLamp.xz, vW.xz - uLamp.xz) * uLamp.y);
  vec3 H = normalize(KEY + V); float nl = max(0., dot(N, KEY)), nh = max(0., dot(N, H)), nv = max(.001, dot(N, V));
  vec3 lamp = vec3(3.5, 2.75, 1.85) * pool;
  vec3 hemi = mix(vec3(.10, .055, .035), vec3(.10, .11, .17), N.y * .5 + .5) * (.35 + .65 * pool);
  vec3 side = vec3(.42, .06, .06) * max(0., dot(N, normalize(vec3(-1., .35, .1)))) + vec3(.03, .26, .26) * max(0., dot(N, normalize(vec3(1., .35, .1))));
  vec3 F0 = mix(vec3(.04), alb, metal);
  float a2 = pow(max(rough, .06), 4.), d = nh * nh * (a2 - 1.) + 1.;
  vec3 F = F0 + (1. - F0) * pow(1. - nv, 5.) * (1. - rough * .7);
  vec3 c = alb * (1. - metal) * (lamp * nl * sh + hemi + side);
  c += lamp * nl * sh * F0 * min(8., a2 / (d * d) * .25 / (.2 + .8 * nv));
  float room = mix(.45, 1., sh);
  c += env(reflect(-V, N), rough) * F * room * (.4 + .6 * pool);
  if (coat > 0.) c += (env(reflect(-V, N), .04) * room + lamp * sh * pow(nh, 420.) * 9.) * coat * (.045 + .955 * pow(1. - nv, 5.));
  c += vCol * glow;
  if (uKind == 4) { // 유리
    float f = .05 + .95 * pow(1. - abs(nv), 3.2);
    c = env(reflect(-V, N), .03) * f + lamp * pow(nh, 260.) * 4. + vec3(.62, .80, .80) * .22 * pow(1. - abs(nv), 2.4);
    alpha = f * .22;
  } else if (uKind == 5) { // 술
    float r = length(vW.xz - uGlassAt); vec3 n = vec3(0, 1, 0);
    if (N.y > .5) { float w = cos(r * 190. - uTime * 26.) * uRipple; n = normalize(vec3((vW.xz - uGlassAt) / max(r, .001) * w * .5, 1.).xzy); }
    else n = N;
    float f = .04 + .96 * pow(1. - max(0., dot(n, V)), 4.);
    c = env(reflect(-V, n), .04) * f * 1.6 + lamp * pow(max(0., dot(n, H)), 200.) * 2. + vec3(.34, .62, .56) * .045 * (pool + .2);
    alpha = .10 + f * .3;
  }
  if (uKind >= 4 && uKind <= 5) { o = vec4(min(c, 1.4), alpha); return; } // 비치는 것은 뒤 그림 위에 빛만 얹는다
  c *= 1.06; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  o = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), alpha);
}`
  .replace(/vUvTile/g, 'uTile')
  .replace('uniform vec2 uGlassAt;', 'uniform vec2 uGlassAt, uTile;');

/** 번지는 빛, 물방울, 부딪힌 자리의 고리 */
export const spriteVS = `
layout(location=0) in vec4 aAt; layout(location=1) in vec4 aCol; layout(location=2) in vec4 aEx;
uniform mat4 uVP; uniform vec3 uRight, uUp, uFlatR, uFlatU; uniform vec2 uShift; out vec2 vQ; out vec4 vC; out float vKind;
void main(){
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vQ = q; vC = aCol; vKind = aEx.x;
  vec3 r = aEx.x == 1. ? uFlatR : uRight, u = aEx.x == 1. ? uFlatU : uUp;
  gl_Position = uVP * vec4(aAt.xyz + (r * q.x + u * q.y) * aAt.w, 1); gl_Position.y += uShift.y * gl_Position.w;
}`;
export const spriteFS = `
in vec2 vQ; in vec4 vC; in float vKind; out vec4 o;
void main(){
  float d = length(vQ), a;
  if (vKind == 1.) a = smoothstep(.16, 0., abs(d - .8)) ;
  else if (vKind == 2.) { a = smoothstep(1., .75, d); float h = smoothstep(.5, .1, length(vQ - vec2(-.3, .35))); o = vec4(vC.rgb * (.72 + h * .8), a * vC.a); return; }
  else if (vKind == 3.) a = smoothstep(1., .82, d) * (.55 + .45 * smoothstep(.5, 1., d));
  else a = pow(max(0., 1. - d), 2.2);
  o = vec4(vC.rgb * a * vC.a, 0.);
}`;
