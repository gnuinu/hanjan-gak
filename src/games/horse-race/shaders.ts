/** 셰이더 모음. 조명과 안개는 모두 LIGHT 를 함께 쓴다. */

const HEAD = `#version 300 es
precision highp float;
`;

const LIGHT = `
const vec3 KEY = vec3(.36, .78, .51);
const vec3 RIM = vec3(-.42, .62, -.66);
const vec3 FOG = vec3(.013, .017, .042);
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 lit(vec3 alb, vec3 N, vec3 V, float ao, float gloss, float shine){
  float k = max(0., (dot(N, KEY) + .18) / 1.18), r = max(0., dot(N, RIM));
  vec3 hemi = mix(vec3(.105, .066, .044), vec3(.082, .105, .19), N.y * .5 + .5) * ao;
  vec3 c = alb * (hemi + vec3(1.42, 1.22, .92) * k * mix(.6, 1., ao) + vec3(.26, .38, .68) * r * ao);
  float f = pow(1. - max(0., dot(N, V)), 4.);
  c += vec3(.42, .58, 1.) * f * (.06 + r) * ao * .8;
  c += vec3(1.7, 1.5, 1.2) * pow(max(0., dot(N, normalize(KEY + V))), gloss) * shine;
  c += vec3(.7, .85, 1.2) * pow(max(0., dot(N, normalize(RIM + V))), gloss) * shine;
  return c;
}
vec3 finish(vec3 c, float dist){
  c = mix(FOG, c, exp(-dist * dist * .000045));
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}
`;

export const horseVS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aInfo;
layout(location=3) in uvec4 aBone; layout(location=4) in vec4 aWeight;
uniform mat4 uVP; uniform vec4 uB[29]; uniform vec3 uAt; uniform vec3 uShadow; uniform float uTime, uWind;
out vec3 vW, vN, vQ, vQN; out vec2 vInfo;
void main(){
  vec4 b = uB[aBone.x] * aWeight.x + uB[aBone.y] * aWeight.y + uB[aBone.z] * aWeight.z + uB[aBone.w] * aWeight.w;
  vec3 p = aPos;
  if (aInfo.y == 1.) { // 갈기와 꼬리 끝이 바람에 날린다
    float tip = aPos.x > 0. ? clamp(abs(aPos.z) * 14., 0., 1.) : clamp((1.35 - aPos.y) * 1.6, 0., 1.);
    float w = sin(uTime * 13. + aPos.x * 9. + aPos.y * 7.);
    p += vec3(-.05 * uWind, .045 * uWind + .018 * w * uWind, .02 * w * uWind) * tip;
  }
  p = vec3(b.x * p.x - b.y * p.y + b.z, b.y * p.x + b.x * p.y + b.w, p.z) + uAt;
  vN = vec3(b.x * aNrm.x - b.y * aNrm.y, b.y * aNrm.x + b.x * aNrm.y, aNrm.z);
  if (uShadow.y > 0.) { p.y = max(p.y, 0.); p.xz -= uShadow.xz / uShadow.y * p.y; p.y = .012; }
  vW = p; vQ = aPos; vQN = aNrm; vInfo = aInfo;
  gl_Position = uVP * vec4(p, 1);
}`;

export const shadowFS = `${HEAD}
uniform float uDark; out vec4 o; void main(){ o = vec4(.012, .010, .018, uDark); }`;

export const horseFS = `${HEAD}${LIGHT}
in vec3 vW, vN, vQ, vQN; in vec2 vInfo; out vec4 o;
uniform vec3 uEye, uCoat, uPoint, uMane, uSilk, uSilk2; uniform vec4 uMark; // 얼굴 흰 줄, 양말 비트, 얼룩, 옷 무늬
uniform float uNum, uGlow; uniform sampler2D uTex;
float band(float d, float w){ float a = fwidth(d); return 1. - smoothstep(w - a, w + a, abs(d)); }
void main(){
  vec3 q = vQ, N = normalize(vN), V = normalize(uEye - vW), c; float g = 24., s = .05, m = floor(vInfo.y + .5);
  if (m == 0.) {
    c = uCoat * (.9 + .2 * noise(q.xy * 7. + q.z * 5.));
    c *= mix(1.14, .84, smoothstep(1.5, .95, q.y));
    if (uMark.z > 0.) c = mix(c, c * 1.55, smoothstep(.5, .75, noise(q.xy * 17. + 3.)) * smoothstep(.75, 1., q.y) * uMark.z);
    c = mix(c, uPoint, smoothstep(.72, .42, q.y));
    vec2 leg = vec2(q.x > 0. ? 0. : 1., q.z > 0. ? 1. : 0.);
    float bit = mod(floor(uMark.y / exp2(leg.x * 2. + leg.y)), 2.);
    c = mix(c, vec3(.82, .79, .74), bit * smoothstep(.36, .33, q.y + .02 * noise(q.xz * 40.)));
    c = mix(c, vec3(.055, .045, .04), smoothstep(.112, .1, q.y));
    if (q.x > 1.0 && q.y > 1.38) {
      vec2 ax = normalize(vec2(.42, -.44)), h = q.xy - vec2(1.12, 1.9);
      float al = dot(h, ax), up = dot(h, vec2(ax.y, -ax.x)) * -1.;
      c = mix(c, uPoint * .8, smoothstep(.40, .56, al) * .75);
      c = mix(c, vec3(.86, .83, .78), uMark.x * smoothstep(.034, .022, abs(q.z) + .012 * sin(al * 19.)) * step(.02, up) * smoothstep(.06, .12, al) * smoothstep(.56, .5, al));
      float strap = max(band(al - .34, .011), band(al - .095, .010));
      strap = max(strap, band(up + .035 + al * .02, .010) * step(.09, al) * step(al, .5));
      c = mix(c, vec3(.03, .02, .018), strap); s = mix(s, .3, strap);
      float eye = length(vec3(q.xy - vec2(1.262, 1.808), (abs(q.z) - .083) * .7));
      float e = smoothstep(.03, .024, eye); c = mix(c, vec3(.008, .006, .006), e); s = mix(s, 1.6, e); g = mix(g, 90., e);
      float nos = length(q.xy - vec2(1.512, 1.497)) + max(0., .02 - abs(q.z));
      c = mix(c, vec3(.02, .012, .012), smoothstep(.024, .014, nos));
    }
    // 번호 깔개와 뱃대끈
    vec2 k = q.xy - vec2(.03, 1.345); float edge = max(abs(k.x + k.y * .12) - .235, abs(k.y) - .2);
    if (edge < 0. && abs(q.z) > .02) {
      c = uSilk; s = .06; g = 12.;
      c = mix(c, vec3(.9), smoothstep(-.03, -.026, edge) * step(edge, -.008));
      vec2 uv = vec2(k.x * sign(q.z), -k.y) / vec2(.3, .3) + .5;
      if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) {
        float a = texture(uTex, (uv + vec2(mod(uNum, 4.), floor(uNum / 4.))) / vec2(4., 3.)).r;
        c = mix(c, vec3(.96), a);
      }
    } else c = mix(c, vec3(.045, .03, .025), band(q.x - .3, .026) * step(q.y, 1.4) * step(.9 - .2, q.y));
    if (edge > 0. || abs(q.z) < .02) { s = max(s, .13); g = 17.; }
  } else if (m == 1.) { c = uMane * (.75 + .5 * noise(vec2(q.x * 60. + q.z * 40., q.y * 9.))); s = .1; g = 30.; }
  else if (m == 2. || m == 5.) {
    c = uSilk; float w = uMark.w, t = 0.;
    if (m == 2.) {
      if (w == 0.) t = step(.5, fract(q.x * 6.2 + .15));                       // 가로 줄
      else if (w == 1.) t = step(length(fract(vec2(q.x, q.z + q.y * .6) * 8.) - .5), .26); // 물방울
      else if (w == 2.) t = band(abs(q.z) - (q.x - .02) * .55, .035);          // V 자
      else if (w == 3.) t = step(q.z, 0.);                                      // 반반
      else if (w == 4.) t = step(1., mod(floor(q.x * 8.) + floor(q.z * 8. + 40.), 2.)); // 체크
      else t = band(q.z, .05) + band(q.x - .2, .05);                            // 십자
    } else t = band(q.z, .022);
    c = mix(c, uSilk2, clamp(t, 0., 1.)); s = m == 5. ? .5 : .16; g = m == 5. ? 50. : 20.;
  } else if (m == 3.) { c = vec3(.80, .79, .76); }
  else if (m == 4.) { c = q.y > 1.33 ? vec3(.24, .1, .05) : vec3(.02); s = .5; g = 40.; }
  else if (m == 6.) { c = vec3(.72, .43, .29); s = .08; }
  else if (m == 7.) { c = vec3(.055, .03, .022); s = .25; }
  else { c = vec3(.02, .03, .05); s = 1.6; g = 60.; }
  vec3 col = lit(c, N, V, vInfo.x, g, s);
  col += uSilk * uGlow * pow(1. - max(0., dot(N, V)), 2.5) * .9;
  o = vec4(finish(col, length(uEye - vW)), 1);
}`;

export const propVS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol;
uniform mat4 uVP; uniform vec4 uAt; // xyz 이동, w 는 y 축 회전
out vec3 vW, vN; out vec4 vC;
void main(){ float c = cos(uAt.w), s = sin(uAt.w); mat3 r = mat3(c, 0, -s, 0, 1, 0, s, 0, c);
  vW = r * aPos + uAt.xyz; vN = r * aNrm; vC = aCol; gl_Position = uVP * vec4(vW, 1); }`;
export const propFS = `${HEAD}${LIGHT}
in vec3 vW, vN; in vec4 vC; out vec4 o; uniform vec3 uEye;
void main(){ vec3 c = vC.a > 0. ? vC.rgb * vC.a : lit(vC.rgb, normalize(vN), normalize(uEye - vW), 1., 20., .08);
  o = vec4(finish(c, length(uEye - vW) * (vC.a > 0. ? .6 : 1.)), 1); }`;

export const groundVS = `${HEAD}
layout(location=0) in vec2 aPos; uniform mat4 uVP; uniform vec3 uEye; out vec3 vW;
void main(){ vW = vec3(aPos.x * 320. + uEye.x, 0, aPos.y * 200.); gl_Position = uVP * vec4(vW, 1); }`;
export const groundFS = `${HEAD}${LIGHT}
in vec3 vW; out vec4 o; uniform vec3 uEye; uniform vec2 uHalf; uniform float uLen;
void main(){
  vec2 p = vW.xz; float d = length(uEye - vW), near = exp(-d * .035), fine = exp(-d * .09);
  float inA = smoothstep(-uHalf.x - .1, -uHalf.x + .1, p.y), inB = smoothstep(uHalf.y + .1, uHalf.y - .1, p.y);
  float big = noise(p * vec2(.16, .5)), mid = noise(p * vec2(.9, 3.1));
  vec3 dirt = mix(vec3(.185, .095, .045), vec3(.30, .17, .088), big * .6 + mid * .4);
  float line = (p.y + noise(p * vec2(.25, .8)) * .3) * 21., keep = smoothstep(1.4, .3, fwidth(line)) * (.35 + .65 * noise(p * vec2(.5, 2.)));
  float rake = mix(.5, sin(line) * .5 + .5, keep);
  dirt *= 1.05 - .16 * rake;
  float clod = noise(p * 13.) * .6 + noise(p * 31.) * .4;
  dirt *= 1. + (clod - .5) * .75 * fine;
  dirt *= .92 + .16 * smoothstep(.55, .75, noise(p * vec2(3.2, 5.)));
  vec3 turf = mix(vec3(.022, .075, .020), vec3(.036, .115, .028), smoothstep(-.02, .02, sin(p.x * .5236)));
  turf *= .8 + .4 * noise(p * vec2(8., 5.)) * near + .2 * big;
  vec3 c = mix(turf, dirt, inA * inB);
  // 결승선
  float fl = p.x - uLen, a = fwidth(fl) + .001;
  if (inA * inB > .5 && fl > -a && fl < 1. + a) {
    vec2 k = floor(vec2(fl, p.y + 40.) * 2.); float chk = mod(k.x + k.y, 2.);
    float on = smoothstep(-a, a, fl) * smoothstep(1. + a, 1. - a, fl);
    c = mix(c, mix(vec3(.05), vec3(.86), mix(.5, chk, clamp(1.4 - a * 3., 0., 1.))) * (.72 + .28 * clod), on * .93);
  }
  // 조명탑 불빛 웅덩이
  float pool = 0.; float cell = (fract(p.x / 34. + .5) - .5) * 34.;
  pool = exp(-(cell * cell) / 150. - p.y * p.y / 220.);
  vec3 N = normalize(vec3((clod - .5) * .5 * fine, 1., (rake - .5) * .3 * near));
  c *= (vec3(.10, .105, .15) + vec3(1.5, 1.26, .93) * max(0., dot(N, KEY))) * (.42 + .8 * pool);
  o = vec4(finish(c, d), 1);
}`;

export const skyVS = `${HEAD}
layout(location=0) in vec2 aPos; out vec2 vP; void main(){ vP = aPos; gl_Position = vec4(aPos, .9999, 1); }`;
export const skyFS = `${HEAD}${LIGHT}
in vec2 vP; out vec4 o; uniform vec3 uR, uU, uF; uniform vec2 uTan;
void main(){
  vec3 d = normalize(uF + uR * vP.x * uTan.x + uU * vP.y * uTan.y); float y = d.y;
  vec3 c = mix(vec3(.060, .058, .120), vec3(.010, .014, .040), smoothstep(-.02, .5, y));
  c += vec3(.24, .105, .05) * exp(-abs(y) * 13.) * .8;
  vec2 sp = vec2(atan(d.z, d.x) * 26., y * 34.), ci = floor(sp), cf = fract(sp) - .5;
  float r = hash(ci); vec2 off = vec2(hash(ci + 3.) - .5, hash(ci + 7.) - .5) * .7;
  c += vec3(.8, .87, 1.) * step(.8, r) * smoothstep(.055, .0, length(cf - off)) * smoothstep(.08, .3, y) * (r - .6) * 2.;
  float az = atan(d.x, -d.z) * 38.;
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? 1. : 1.9, id = floor(az * s + float(k) * 7.3), w = fract(az * s + float(k) * 7.3), h = .018 + .062 * pow(hash(vec2(id, 9. + float(k))), 2.) * (k == 0 ? 1.25 : .6);
    if (y < h) { vec3 b = k == 0 ? vec3(.022, .026, .055) : vec3(.014, .017, .038);
      vec2 g = vec2(w * 5., y * 260. / s), gi = floor(g), gf = fract(g);
      float on = step(.62, hash(gi + id * 3.1)) * step(.25, gf.x) * step(.35, gf.y) * step(0., y) * step(.6, w * (1. - w) * 8.);
      c = b + mix(vec3(1., .66, .3), vec3(.6, .75, 1.), step(.8, hash(gi + id))) * on * .24; }
  }
  o = vec4(finish(c, 0.), 1);
}`;

export const crowdVS = `${HEAD}
layout(location=0) in vec2 aPos; layout(location=1) in vec4 aAt;
uniform mat4 uVP; uniform vec3 uR; uniform float uTime, uHype; uniform vec2 uFocus; out vec2 vP; out float vS; flat out float vUp; out float vD;
void main(){ float s = aAt.w, near = exp(-pow((aAt.x - uFocus.x) / 24., 2.)), h = clamp(uHype * (.35 + near), 0., 1.);
  float jump = abs(sin(uTime * (5. + s * 3.) + s * 40.)) * .22 * h; vUp = step(.45, h * (.4 + s));
  vec3 p = aAt.xyz + uR * aPos.x * .42 + vec3(0, (aPos.y * .5 + .5) * 1.3 + jump, 0);
  vP = aPos; vS = s; vec4 c = uVP * vec4(p, 1); vD = c.w; gl_Position = c; }`;
export const crowdFS = `${HEAD}${LIGHT}
in vec2 vP; in float vS, vD; flat in float vUp; out vec4 o; uniform float uTime, uHype;
void main(){
  vec2 p = vP * vec2(.42, .65); float head = length(p - vec2(0, .2)) - .115;
  vec2 b = abs(p - vec2(0, -.33)) - vec2(.17, .32); float body = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .06;
  float arm = 9.; if (vUp > .5) { vec2 a = vec2(abs(p.x) - .2, p.y - .12); a.x -= a.y * .25; vec2 q = abs(a) - vec2(.02, .24); arm = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .03; }
  if (min(head, min(body, arm)) > 0.) discard;
  float h = fract(vS * 91.7); vec3 c = h < .2 ? vec3(.62, .60, .56) : h < .38 ? vec3(.08, .1, .16) : h < .55 ? vec3(.5, .12, .1) : h < .72 ? vec3(.1, .2, .42) : h < .86 ? vec3(.52, .36, .08) : vec3(.12, .3, .2);
  if (head < 0. || arm < 0.) c = vec3(.5, .31, .21); if (head < 0. && p.y > .22) c = vec3(.05, .035, .03);
  c *= .55 + .5 * (p.y + .6) + .25 * smoothstep(-.02, .15, p.x);
  float fl = step(.9965, hash(vec2(floor(uTime * 9.), vS * 977.))) * uHype; // 사진 찍는 불빛
  c += vec3(2.4) * fl * smoothstep(.2, 0., length(p - vec2(0, .1)));
  o = vec4(finish(c, vD), 1);
}`;

export const puffVS = `${HEAD}
layout(location=0) in vec2 aPos; layout(location=1) in vec4 aAt; layout(location=2) in vec4 aCol; layout(location=3) in vec2 aSpin;
uniform mat4 uVP; uniform vec3 uR, uU; out vec2 vP; out vec4 vC; flat out float vK;
void main(){ float c = cos(aSpin.x), s = sin(aSpin.x); vec2 q = mat2(c, s, -s, c) * aPos * (aSpin.y == 2. ? vec2(1., abs(sin(aSpin.x * 1.7)) * .8 + .1) : vec2(1));
  vP = aPos; vC = aCol; vK = aSpin.y; gl_Position = uVP * vec4(aAt.xyz + (uR * q.x + uU * q.y) * aAt.w, 1); }`;
export const puffFS = `${HEAD}
in vec2 vP; in vec4 vC; flat in float vK; out vec4 o;
void main(){ float r = length(vP), a;
  if (vK == 0.) { a = smoothstep(1., .1, r); a *= a; }                 // 먼지
  else if (vK == 1.) a = smoothstep(1., .75, r);                       // 흙덩이
  else if (vK == 2.) a = 1.;                                           // 색종이
  else { a = exp(-r * r * 9.) * .5 + exp(-r * r * 90.) + exp(-abs(vP.y) * 60.) * smoothstep(1., 0., abs(vP.x)) * .28; a *= smoothstep(1., .7, r); } // 조명 번짐
  float A = vC.a * a; if (A < .004) discard; o = vec4(vC.rgb * A, vK == 3. ? 0. : A); }`;

export const signVS = `${HEAD}
layout(location=0) in vec2 aPos; uniform mat4 uVP; uniform vec3 uO, uX, uY; out vec2 vP;
void main(){ vP = aPos * .5 + .5; gl_Position = uVP * vec4(uO + uX * aPos.x + uY * aPos.y, 1); }`;
export const signFS = `${HEAD}
in vec2 vP; out vec4 o; uniform sampler2D uTex; uniform float uGain; void main(){ vec3 c = texture(uTex, vec2(vP.x, 1. - vP.y)).rgb; o = vec4(c * uGain, 1); }`;
