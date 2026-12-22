/* One painting on a museum wall.
   Everything is measured in metres on the wall: x to the right, z up, h = how far a thing stands out towards you.
   The pictures were made from 15 standing places. For every pixel this finds the exact point on the carved frame your eye would meet,
   then mixes the nearest standing places, so edges move against each other and the light slides over the wood as you move. */
(() => {
'use strict';
const room = document.getElementById('room'), cv = document.getElementById('view'), still = document.getElementById('still');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const WALL = [0, .0155, 3.0, 2.4], FRAME = [0, -.025, 1.06, .89], LAMP = [0, .415, .54, .21];   // centre x, centre z, width, height
const FAR = 3.75, NEAR = .92, HB = .085, HL = .25;
const gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
const plain = () => { document.documentElement.classList.add('plain'); still.alt = cv.getAttribute('aria-label'); };
if (!gl) { plain(); return; }

/* ---------- the pictures ---------- */
const small = Math.min(screen.width, screen.height) < 700 || (navigator.deviceMemory || 8) <= 3 || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096;
const DIR = small ? 'img/s/' : 'img/', V = small ? [1024, 860] : [1536, 1290], VL = small ? [534, 208] : [800, 311];
const VS = `#version 300 es
in vec2 p; out vec2 s; void main(){ s = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 s; out vec4 o;
uniform vec3 E; uniform vec4 W; uniform float L, A, T, G; uniform vec2 R;
uniform float S, M, B, J; uniform vec3 H, K; uniform vec4 Q;                              // the story: paint clock, how whole the painting is, glint and glow on the brass, room light, lamp colour, torch (x, z, strength, size)
uniform sampler2D wall, wallOff, hi, hiOff, hb, hl, lampHi, lampOff, timeA, timeB, under, paper, relief; uniform sampler2DArray views, lamps;
const vec4 RW = vec4(${WALL}), RF = vec4(${FRAME.map(n => n.toFixed(4))}), RL = vec4(${LAMP.map(n => n.toFixed(4))});
const float D = ${FAR.toFixed(2)};
vec2 uv(vec2 q, vec4 r){ vec2 u = (q - r.xy) / r.zw + .5; return vec2(u.x, 1. - u.y); }
vec2 at(vec2 P, float h){ return P + (E.xy - P) * h / E.z; }                       // where the line from the wall to your eye is, at height h
vec2 eyeOf(float i, float j){ return vec2(-.6 + .3 * i, -.25 + .25 * j); }
vec2 seen(vec2 q, float h, vec2 e){ return q + (q - e) * h / (D - h); }              // the same point, as the camera at e saw it
float lv(int w, float m){ return max(0., log2(W.z / R.x * float(w) / m) - .3); }                  // how much detail one screen dot can hold; worked out by hand, so no seams
float edge(vec2 u, float m){ vec2 d = min(u, 1. - u); return smoothstep(0., m, min(d.x, d.y)); }
vec4 mixViews(sampler2DArray t, vec4 r, vec2 q, float h){
  float v = lv(textureSize(t, 0).x, r.z);
  vec2 e = q + (E.xy - q) * (D - h) / (E.z - h), g = clamp((e - vec2(-.6, -.25)) / vec2(.3, .25), vec2(0.), vec2(3.999, 1.999)), f = fract(g), b = floor(g);
  f = f * f * (3. - 2. * f) * .35 + f * .65; vec4 c = vec4(0.);
  for (int k = 0; k < 4; k++){ vec2 n = b + vec2(k & 1, k >> 1); float w = ((k & 1) == 1 ? f.x : 1. - f.x) * ((k >> 1) == 1 ? f.y : 1. - f.y); c += w * textureLod(t, vec3(uv(seen(q, h, eyeOf(n.x, n.y)), r), n.y * 5. + n.x), v); }
  return c; }
const vec3 g22 = vec3(2.2), i22 = vec3(1. / 2.2);
vec3 lit(vec3 on, vec3 off){ float l = min(L, 1.); vec3 a = pow(off, g22); return pow(a * H + (pow(max(on, off), g22) - a) * vec3(L, L * mix(.62, 1., l), L * mix(.30, 1., l)) * K, i22); }
/* when each point of the painting was touched by the brush: the last stroke, the one under it, and the one under that */
vec3 when(ivec2 c){ c = clamp(c, ivec2(0), ivec2(1535, 1023)); ivec3 a = ivec3(texelFetch(timeA, c, 0).rgb * 255. + .5), b = ivec3(texelFetch(timeB, c, 0).rgb * 255. + .5); return vec3((a.r << 4) | (a.g >> 4), ((a.g & 15) << 8) | a.b, (b.r << 4) | (b.g >> 4)) * ${(10.15 / 1022 / 4).toFixed(8)}; }
vec3 painted(vec3 v, inout vec3 dark, vec2 u, vec2 c, out float wet){
  vec2 g = u * vec2(1536., 1024.) - .5, f = fract(g); ivec2 b = ivec2(floor(g)); vec3 cov = vec3(0.); wet = 0.;
  for (int k = 0; k < 4; k++){ vec3 t = when(b + ivec2(k & 1, k >> 1)); float w = ((k & 1) == 1 ? f.x : 1. - f.x) * ((k >> 1) == 1 ? f.y : 1. - f.y); vec3 d = smoothstep(t - .010, t + .014, vec3(S)); if (t.x == 0.) d.x = 0.; cov += w * d; float n = d.x > .5 ? t.x : d.y > .5 ? t.y : t.z; wet += w * max(d.x, max(d.y, d.z)) * exp(-max(S - n, 0.) * 1.15); }
  vec2 z = vec2(c.x / .72 + .5, (.5 - c.y / .5) * .5); float m = lv(1536, .72), l = lv(1024, .668), y = clamp(u.y, .003, .997) * .25; vec3 o = textureLod(paper, z, m).rgb, d = textureLod(paper, z + vec2(0., .5), m).rgb;
  o *= mix(vec3(1.), textureLod(under, vec2(u.x, y + .25), l).rgb * 1.25, cov.z); d *= mix(vec3(1.), textureLod(under, vec2(u.x, y + .75), l).rgb * 1.25, cov.z); vec3 p = textureLod(paper, z, m).rgb, q = textureLod(paper, z + vec2(0., .5), m).rgb;
  o = mix(o, p * textureLod(under, vec2(u.x, y), l).rgb * 1.25, cov.y); d = mix(d, q * textureLod(under, vec2(u.x, y + .5), l).rgb * 1.25, cov.y); dark = mix(mix(d, dark, cov.x), dark, M); return mix(mix(o, v, cov.x), v, M); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
void main(){
  vec2 P = W.xy + (s - .5) * W.zw; vec2 uw = uv(P, RW);
  vec3 c = lit(textureLod(wall, uw, lv(textureSize(wall, 0).x, RW.z)).rgb, textureLod(wallOff, uw, lv(textureSize(wallOff, 0).x, RW.z)).rgb);
  /* the frame and the painting */
  vec2 far = at(P, ${HB}), lo = min(P, far), up = max(P, far), a0 = RF.xy - RF.zw * .5, a1 = RF.xy + RF.zw * .5;
  if (all(lessThan(lo, a1)) && all(greaterThan(up, a0))){
    float h = ${HB}, st = ${HB} / ${small ? '18.' : '36.'}, ph = h; bool hit = false;
    for (int k = 0; k < ${small ? 18 : 36}; k++){ float z = textureLod(hb, uv(at(P, h), RF), 0.).r * ${HB}; if (z >= h){ hit = true; break; } ph = h; h -= st; }
    if (hit){ float x = h, y = ph; for (int k = 0; k < 6; k++){ float m = (x + y) * .5; if (textureLod(hb, uv(at(P, m), RF), 0.).r * ${HB} >= m) x = m; else y = m; } h = (x + y) * .5; } else h = 0.;
    vec2 q = at(P, h), uc = uv(seen(q, h, vec2(0.)), RF); vec3 v = mixViews(views, RF, q, h).rgb;
    v += (textureLod(hi, uc, lv(textureSize(hi, 0).x, RF.z)).rgb - textureLod(views, vec3(uc, 7.), lv(textureSize(views, 0).x, RF.z)).rgb);                                        // the finest grain comes from the sharpest picture
    vec3 r = (textureLod(hiOff, uc, 1.).rgb + .004) / (textureLod(hi, uc, ${small ? '1.3' : '2.'}).rgb + .004);
    v = clamp(v, 0., 1.); vec3 more = vec3(0.), dark = v * min(r, 1.);
    if (S >= 0. || Q.z > .002){                                                        // the story: strokes that arrive wet, and one small light held close to the paper
      vec2 u = vec2(q.x / .668 + .5, .5 - q.y / .448); vec3 N = vec3(0., 0., 1.); float on = smoothstep(.0168, .0150, h) * step(0., min(min(u.x, u.y), 1. - max(u.x, u.y)));
      if (on > 0.){ vec3 y = textureLod(relief, u, lv(1536, .668)).rgb; vec2 n = y.rg * 2. - 1.; N = normalize(vec3(-n.x, n.y, 2.7));
        if (S >= 0.){ float wet; vec3 k = dark, z = painted(v, k, u, seen(q, h, vec2(0.)), wet); dark = mix(dark, k, on); wet *= (1. - M) * smoothstep(.35, .8, y.b); vec3 a = normalize(vec3(-q.x, .40 - q.y, .20 - h)), e = normalize(vec3(E.xy - q, E.z - h));
          v = mix(v, z * (1. - .10 * wet), on); more += on * wet * L * pow(max(dot(N, normalize(a + e)), 0.), 26.) * vec3(.55, .47, .36); } }
      vec3 a = vec3(Q.xy + vec2(-.075, .085), .17) - vec3(q, h); vec2 z = q - Q.xy; a = normalize(a); float d = max(dot(N, a), 0.) / .82;
      more += Q.z * exp(-dot(z, z) / (Q.w * Q.w)) * (pow(v, g22) * d * d * vec3(1.45, 1.13, .74) + on * .10 * pow(max(dot(N, normalize(a + normalize(vec3(E.xy - q, E.z - h)))), 0.), 40.)); }
    { vec2 z = (q - vec2(0., -.3088)) / vec2(.0790, .0143); float on = step(.0605, h) * step(max(abs(z.x), abs(z.y)), 1.03), d = (z.x + z.y * .20 - B) * 3.4;                     // the brass name plate: a warm glow, and light running across it
      float g = max(J, 0.); if (J < 0.){ v *= 1. + on * J; dark *= 1. + on * J; }
      more += L * (on * (pow(v, g22) * g * vec3(1.05, .92, .66) + step(-2., B) * (exp(-d * d) * (pow(v, g22) * 1.5 + vec3(.20, .15, .075)) + exp(-d * d * 9.) * vec3(.30, .25, .16)))
        + (1. - on) * g * .030 * vec3(1., .72, .38) * exp(-pow(length(max(abs(q - vec2(0., -.3088)) - vec2(.075, .011), 0.)) * 55., 1.4))); }
    c = mix(c, pow(pow(lit(v, dark), g22) + more, i22), edge(uv(q, RF), .02)); }
  /* the lamp: a thin thing in the air, not joined to the wall */
  vec2 l1 = at(P, .22), m0 = min(P, l1), m1 = max(P, l1); a0 = RL.xy - RL.zw * .5; a1 = RL.xy + RL.zw * .5;
  if (all(lessThan(m0, a1)) && all(greaterThan(m1, a0))){
    float h = .215, ph = h, f; bool hit = false;
    for (int k = 0; k < ${small ? 30 : 44}; k++){ vec4 z = textureLod(hl, uv(seen(at(P, h), h, vec2(0.)), RL), 0.); f = h - z.r * ${HL}; if (z.g > .5 && f <= 0. && f > -.019){ hit = true; break; } ph = h; h -= ${small ? '.0069' : '.0047'}; }
    if (hit){ float x = h, y = ph; for (int k = 0; k < 5; k++){ float m = (x + y) * .5; if (textureLod(hl, uv(seen(at(P, m), m, vec2(0.)), RL), 0.).r * ${HL} >= m) x = m; else y = m; } h = (x + y) * .5;
      vec2 q = at(P, h), uc = uv(seen(q, h, vec2(0.)), RL); vec4 v = mixViews(lamps, RL, q, h), hh = textureLod(lampHi, uc, lv(textureSize(lampHi, 0).x, RL.z)); v += hh - textureLod(lamps, vec3(uc, 7.), lv(textureSize(lamps, 0).x, RL.z)); v = clamp(v, 0., 1.); v *= smoothstep(.02, .10, v.a);
      vec3 r = min((textureLod(lampOff, uc, 1.).rgb + .004) / (textureLod(lampHi, uc, 1.).rgb + .004), 1.); c = c * (1. - v.a) + lit(v.rgb, v.rgb * r); } }
  /* the bulb's soft bloom in the air, just under the shade */
  vec2 b = at(P, .185) - vec2(0., .4085); float glow = exp(-length(vec2(max(abs(b.x) - .165, 0.), b.y * (b.y < 0. ? .55 : 1.5))) * 26.); c += L * glow * vec3(.085, .046, .019);
  c = 1. - pow(1. - min(c, 1.), vec3(G)); c *= A; c += (hash(gl_FragCoord.xy + fract(T) * 61.) - .5) * .012 * (.35 + .65 * A);                       // eyes and film are never perfectly clean
  o = vec4(c, 1.); }`;
const DVS = `#version 300 es
in vec4 q; in float b; uniform vec3 E; uniform vec4 W; uniform float px; out float k; out float soft;
void main(){ float h = q.z; vec2 P = q.xy + (q.xy - E.xy) * h / (E.z - h); vec2 n = (P - W.xy) / W.zw * 2.; float blur = abs(h - .03) * .0035 / E.z; float r = (q.w + blur) * E.z / (E.z - h) * px;
  gl_Position = E.z - h < .12 ? vec4(2., 2., 2., 1.) : vec4(n, 0., 1.); gl_PointSize = clamp(r * 2., 1.6, 60.); float e = q.w / (q.w + blur); k = b * e * e; soft = e; }`;
const DFS = `#version 300 es
precision highp float; in float k; in float soft; out vec4 o; uniform float L;
void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., mix(.75, .1, soft), d); o = vec4(vec3(1., .74, .46) * a * k * L, 1.); }`;
const make = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null; };
const prog = make(VS, FS), dust = make(DVS, DFS); if (!prog || !dust) { plain(); return; }
const loc = {}, U = (p, n) => loc[n + (p === dust)] ??= gl.getUniformLocation(p, n);
const quad = gl.createVertexArray(); gl.bindVertexArray(quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); { const a = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); }

const aniso = gl.getExtension('EXT_texture_filter_anisotropic'); let unit = 0; const tex = {};
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
function slot(name, arr) { const t = gl.createTexture(), k = arr ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, u = unit++; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(k, t); gl.texParameteri(k, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(k, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(k, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.LINEAR); if (arr) gl.texStorage3D(k, Math.floor(Math.log2(Math.max(...arr))) + 1, gl.RGBA8, arr[0], arr[1], 15); else gl.texImage2D(k, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(name === 'relief' ? [128, 128, 0, 255] : [0, 0, 0, 0])); tex[name] = { t, k, u }; }
['wall', 'wallOff', 'hi', 'hiOff', 'hb', 'hl', 'lampHi', 'lampOff', 'timeA', 'timeB', 'under', 'paper', 'relief'].forEach(n => slot(n)); slot('views', V); slot('lamps', VL);
async function pic(f, dir = DIR) { const r = await fetch(dir + f); if (!r.ok) throw Error(f + ' ' + r.status); const b = await r.blob(); try { return await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { const i = new Image(); i.src = URL.createObjectURL(b); await i.decode(); return i; } }
function put(name, im, mip = true) { const { t, k, u } = tex[name]; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(k, t); gl.texImage2D(k, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); if (mip) { gl.generateMipmap(k); gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(k, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); } im.close?.(); dirty = true; }
function sharp(name) { const { k, u } = tex[name]; gl.activeTexture(gl.TEXTURE0 + u); gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(k, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
function layer(name, i, im) { const { t, k, u } = tex[name]; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(k, t); gl.texSubImage3D(k, 0, 0, 0, i, im.width, im.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); }
function mips(name) { const { t, k, u } = tex[name]; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(k, t); gl.generateMipmap(k); gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); dirty = true; }

/* ---------- you, standing there ---------- */
const say = document.getElementById('say'); let foot = .12; let w = 0, h = 0, aspect = 1, W0 = [1.94, 1.09], scale = 1, dirty = true, seenAll = false;
const p = { x: 0, y: 0 }, head = { x: 0, z: 0 }, go = { z: 0, f: [0, WALL[1]] }, me = { z: 0, v: 0, f: [0, WALL[1]] }; let zMin = -.1, bulb = 0, want = 0, air = 0, start = 0, steps = 0;
function size() {
  const r = Math.min(devicePixelRatio || 1, small ? 2.5 : 2) * scale; w = cv.clientWidth; h = cv.clientHeight; aspect = w / h; cv.width = Math.round(w * r); cv.height = Math.round(h * r);
  let H = 1.13, B = H * aspect; if (B < 1.10) { B = 1.10; H = B / aspect; } const k = Math.min(1, WALL[2] * .985 / B, WALL[3] * .985 / H); W0 = [B * k, H * k];
  foot = Math.min(.26, (Math.max(.042 * h, 14) + parseFloat(getComputedStyle(say).fontSize) * 2.32 + 18) / h);      // how much of the screen the spoken words need
  room.style.setProperty('--words', Math.round(foot * h) + 'px');
  zMin = -Math.min(.13, Math.log(Math.min(WALL[2] / W0[0], WALL[3] / W0[1])) / Math.log(FAR / NEAR)); dirty = true;
}
const dist = z => FAR * Math.pow(NEAR / FAR, z), ease = z => { z = Math.min(1, Math.max(0, z)); return z * z * (3 - 2 * z); };
function stand(t) {
  const d = dist(me.z), n = ease(me.z * 1.15), sway = calm.matches ? 0 : 1, sz = [W0[0] * d / FAR, W0[1] * d / FAR];
  let cx = me.f[0] * n + head.x * .42 * n * d / FAR, cz = WALL[1] * (1 - n) + me.f[1] * n + head.z * .5 * n * d / FAR;
  if (tale) { cx += (tale.c[0] + head.x * .05 - cx) * tale.b; cz += (tale.c[1] + head.z * .04 - cz) * tale.b; }
  const bob = Math.sin(steps) * Math.min(1, Math.abs(me.v) * 2.2) * .0045 * sway; cz += bob * d / FAR;
  const mx = Math.max(0, (WALL[2] - sz[0]) / 2), mz = Math.max(0, (WALL[3] - sz[1]) / 2); cx = Math.max(-mx, Math.min(mx, cx)); cz = WALL[1] + Math.max(-mz, Math.min(mz, cz - WALL[1]));
  const k = d / FAR, br = [Math.sin(t * .41) * .011 + Math.sin(t * .173 + 1) * .013, Math.sin(t * .56 + 2) * .006];                      // nobody stands perfectly still
  const hx = head.x * (tale ? 1 - .35 * tale.b : 1);
  return { E: [cx + (hx * .46 + br[0] * sway) * k, cz - WALL[1] + (head.z * .20 + br[1] * sway) * k + bob, d], W: [cx, cz, sz[0], sz[1]] };
}

/* dust: small specks turning slowly in the lamp's light */
const ND = small ? 46 : 90, D = Array.from({ length: ND }, (_, i) => { const r = n => { const v = Math.sin((i + 1) * n) * 43758.5453; return v - Math.floor(v); }; return { x: (r(12.9) - .5) * .9, z: .38 - r(78.2) * .85, h: .05 + r(37.7) ** 1.6 * .85, s: .00022 + r(93.9) ** 3 * .00062, a: r(27.1) * 6.3, w: .4 + r(61.3) * 1.7, u: r(14.7) * 6.3 }; });
const DB = new Float32Array(ND * 5), dv = gl.createVertexArray(), dbuf = gl.createBuffer(); gl.bindVertexArray(dv); gl.bindBuffer(gl.ARRAY_BUFFER, dbuf); gl.bufferData(gl.ARRAY_BUFFER, DB, gl.DYNAMIC_DRAW); for (const [n, c, off] of [['q', 4, 0], ['b', 1, 16]]) { const a = gl.getAttribLocation(dust, n); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, c, gl.FLOAT, false, 20, off); }
function drift(t, dt) {
  D.forEach((d, i) => { d.x += (Math.sin(t * .11 + d.u) * .0042 + .0016) * dt; d.z += (Math.sin(t * .17 + d.u * 2.1) * .0038 - .0021 + .003 * Math.exp(-(d.x * d.x) / .05)) * dt; d.h += Math.sin(t * .13 + d.u * 1.7) * .004 * dt;
    if (d.z < -.5) d.z = .40; if (d.z > .42) d.z = -.48; if (d.x > .5) d.x = -.5; if (d.x < -.5) d.x = .5;
    const y = .4085 - d.z, spread = .19 + y * .62, inside = Math.exp(-((d.x / spread) ** 4)) * Math.exp(-(((d.h - .16 + y * .1) / (.10 + y * .75)) ** 2)) * Math.min(1, .16 / (.05 + y)), glint = .35 + .65 * Math.pow(Math.abs(Math.sin(t * d.w * .5 + d.a)), 6);
    DB.set([d.x, d.z, d.h, d.s, y > 0 ? inside * glint * 2.8 : 0], i * 5); });
}
function draw(t) {
  const { E, W } = stand(t); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.BLEND); gl.useProgram(prog); gl.bindVertexArray(quad);
  gl.uniform3fv(U(prog, 'E'), E); gl.uniform4fv(U(prog, 'W'), W); const y = tale || CALMROOM, lum = tale ? y.L : bulb; gl.uniform1f(U(prog, 'L'), lum); gl.uniform1f(U(prog, 'A'), air); gl.uniform1f(U(prog, 'G'), pupil * y.G); gl.uniform1f(U(prog, 'S'), y.S); gl.uniform1f(U(prog, 'M'), y.M); gl.uniform1f(U(prog, 'B'), shine); gl.uniform1f(U(prog, 'J'), tale ? y.J : glow); gl.uniform3fv(U(prog, 'H'), y.H); gl.uniform3fv(U(prog, 'K'), y.K); gl.uniform4fv(U(prog, 'Q'), y.Q); gl.uniform2f(U(prog, 'R'), cv.width, cv.height); gl.uniform1f(U(prog, 'T'), calm.matches ? 0 : t % 10);
  for (const n in tex) gl.uniform1i(U(prog, n), tex[n].u); gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (!calm.matches && lum > .02) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(dust); gl.bindVertexArray(dv); gl.bindBuffer(gl.ARRAY_BUFFER, dbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, DB); gl.uniform3fv(U(dust, 'E'), E); gl.uniform4fv(U(dust, 'W'), W); gl.uniform1f(U(dust, 'px'), cv.width / W[2]); gl.uniform1f(U(dust, 'L'), lum * air); gl.drawArrays(gl.POINTS, 0, ND); }
  here = { E, W };
}
let pupil = 1, here = { E: [0, 0, FAR], W: [0, 0, 1, 1] }, last = 0;
let fixed = false, was = null, took = [];
function pace(a, t) {      // slow phone or computer: fewer dots, but only while that really makes it faster (some phones simply run at 30 pictures a second)
  took = []; if (was && a > was.a * .92) { scale = was.scale; fixed = true; } else if (a > .024 && scale > .5) { was = { a, scale }; scale = Math.max(.5, scale * Math.max(.65, Math.sqrt(.017 / a))); } else return;
  size(); draw(t);      // changing the size clears the picture, so draw at once
}
function tick(ms) {
  requestAnimationFrame(tick); if (!start || document.hidden) { last = ms; return; } if (gl.isContextLost()) { plain(); start = 0; return; } const t = (ms - start) / 1000, raw = (ms - last) / 1000, dt = Math.min(.2, raw); last = ms;
  if (tale) follow(raw); glint(t, dt);
  const f = c => 1 - Math.exp(-dt / c), quick = calm.matches; const old = [head.x, head.z, me.z, bulb, air].join();
  head.x += (p.x - head.x) * (quick ? 1 : f(.26)); head.z += (-p.y - head.z) * (quick ? 1 : f(.30));
  if (tale && !tale.out) { me.v = quick ? 0 : (tale.z - me.z) / Math.max(dt, .001) * .6; me.z = go.z = tale.z; steps += Math.min(1, Math.abs(me.v) * 2.2) * dt * 9.5; } else if (quick) { me.z = go.z; me.v = 0; } else { const k = 9, n = Math.ceil(dt / .02), q = dt / n; for (let i = 0; i < n; i++) { me.v += ((go.z - me.z) * k - me.v * 2 * Math.sqrt(k)) * q; me.z += me.v * q; } steps += Math.min(1, Math.abs(me.v) * 2.2) * dt * 9.5; }
  for (const i of [0, 1]) me.f[i] += (go.f[i] - me.f[i]) * (quick ? 1 : f(.34));
  { const c = here.W, dark = Math.max(0, Math.abs(c[0]) - .30) * 3.2 + Math.max(0, -.23 - c[1]) * 7.5 + Math.max(0, c[1] - .27) * 2 + (want ? 0 : .30); pupil += (1 + Math.min(.55, dark) * ease(me.z * 1.3) - pupil) * (quick ? 1 : f(.8)); }
  air += (1 - air) * (quick ? 1 : f(.9)); if (!seenAll && t > (quick ? 0 : 1.5)) { seenAll = true; want = 1; }
  bulb += (want - bulb) * (quick ? 1 : f(want ? .34 : .13)); if (Math.abs(want - bulb) < .0015) bulb = want;
  if (quick) { if (dirty || old !== [head.x, head.z, me.z, bulb, air].join()) { draw(0); dirty = false; } return; }
  drift(t, dt); draw(t);
  if (raw < .4 && window.roomReady === 3 && !fixed) { took.push(raw); if (took.length > 11) { const a = [...took].sort((x, y) => x - y)[took.length >> 1]; if (a > .045 || took.length > 45) pace(a, t); } }      // the middle value, so one hiccup does not count
}

/* ---------- the story behind the name plate ----------
   One clock runs everything: the sound. Light, paint, words and your own steps are all read from it, so nothing can drift apart. */
const hand = matchMedia('(hover: none)').matches;      // a finger cannot hover, so phones get a slightly stronger glow
const CALMROOM = { J: 0, S: -1, M: 1, H: [1, 1, 1], K: [1, 1, 1], Q: [0, 0, 0, .1], G: 1 }, END = 36.6, PAINT = 10.3, RATE = 1.14, who = say.firstElementChild, what = say.lastElementChild, telling = document.getElementById('story');
const WORDS = [[6.2, 8.75, 'Kim', 'This is an artistic masterpiece.'], [10.1, 12.0, 'Kim', 'My three-year-old made it.'], [12.6, 15.2, 'Kim', 'And he made it when he was in preschool.'], [16.4, 18.44, 'Kim', 'And you guys were looking at it one day'], [18.46, 21.4, 'Kim', 'and were like, “Oh, the modern art.”'], [22.4, 24.76, 'Kim', 'And I’m like, no, he was very insistent at the time'], [24.78, 27.4, 'Kim', 'that it was a giraffe, obviously.'], [28.6, 33.2, 'Thomas', 'If he wants it to be a giraffe, it’s a giraffe.']];
let tale = null, sound = null, ready = null, shine = -9, shone = 0, glow = 0, told = false, pictured = false; const mix = (a, b, k) => a.map ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k;
const keys = (t, v, ...list) => { for (const [a, d, to] of list) { if (t <= a) break; const u = Math.min(1, (t - a) / d); v = mix(v, to, u * u * (3 - 2 * u)); } return v; };      // from one value to the next, each change with its own start and length
function scene(t, y) {
  const quick = calm.matches, near = Math.max(.12, Math.min(.86, Math.log(Math.max(Math.max(.62, .45 / (.965 - foot)) / W0[1], .745 / W0[0])) / Math.log(NEAR / FAR)));
  const far = Math.min(1, Math.max(0, t / (hand ? 3.2 : 3.8))), step = 1 - Math.pow(1 - far, hand ? 3.2 : 2.4);      // quick at first, then slower: the room answers the moment you press
  y.L = keys(t, y.L0, [0, hand ? 1.5 : 2.6, .60], [9.4, 1.4, .94], [19.30, .11, 1.0], [22.02, .15, 0], [31.0, 2.8, 1]);
  y.H = keys(t, [1, 1, 1], [0, hand ? 1.5 : 2.6, [.36, .33, .32]], [9.4, 1.4, [.86, .80, .75]], [19.30, .11, [1.18, 1.36, 1.68]], [22.02, .15, [.085, .095, .125]], [31.0, 3.2, [1, 1, 1]]);
  y.K = keys(t, [1, 1, 1], [19.30, .11, [.84, .94, 1.10]], [22.02, .15, [1, 1, 1]]);
  y.G = keys(t, 1, [19.31, .07, 1.24], [19.42, 1.1, 1], [22.3, 2.4, 1.32], [30.9, 2.2, 1]);                                             // your eyes need a moment when the light changes
  const hold = [Math.sin(t * 2.3) * .004 + Math.sin(t * 5.1) * .0016, Math.cos(t * 1.9) * .004 + Math.sin(t * 6.3 + 1) * .0014], at = quick ? [0, 0] : keys(t, [-.235, .035], [22.5, .85, [-.13, -.115]], [23.45, .8, [.015, .065]], [24.3, .7, [.215, -.045]], [25.05, .75, [.075, -.12]], [25.85, 1.2, [0, 0]]);
  y.Q = [at[0] + hold[0], at[1] + hold[1], keys(t, 0, [22.34, .45, 1], [26.0, 1.4, .82], [31.0, 2.6, 0]), quick ? .34 : keys(t, .088, [25.85, 1.7, .40])];                 // a hand-held light, looking for the giraffe
  y.z = quick ? (t < END - .3 ? near : 0) : keys(t, y.z0 + (near - y.z0) * step, [10, 9, near + .035], [22.3, 3.4, near + .13], [26.0, 5.0, near - .03], [31.8, 4.6, 0]); y.b = quick ? (t < END - .3 ? 1 : 0) : keys(t, step, [31.8, 4.4, 0]); 
  const tall = W0[1] * dist(near) / FAR, V = Math.min(.8, W0[1] * dist(y.z) / FAR), low = tall < .8; y.c = [y.Q[0] * .16 * keys(t, 0, [22.3, 1, 1], [26, 2.5, 0]), low ? -.224 + (.5 - foot) * V : -.034]; y.J = (low ? -.35 * y.b : 0) + 2.4 * Math.exp(-t * 2.8);      // room for the words under the painting; the plate steps back while they are there
  if (quick) { y.S = t > 8.4 && t < 19 ? 0 : -1; y.M = keys(t, 1, [8.4, 1.1, 0], [10.6, 8.2, 1]); }
  else { y.S = t < 8.4 ? -1 : t < 9.58 ? 10.15 * (1 - (u => u * u * (3 - 2 * u))((t - 8.4) / 1.18)) : t < PAINT ? 0 : (t - PAINT) * RATE; if (y.S > 15) y.S = -1; y.M = 0; }
  if (!pictured) { y.S = -1; y.M = 1; }      // without its pictures the painting simply stays whole
}
function follow(raw) {
  const y = tale; dirty = true; if (y.hold != null) y.t = y.hold; else if (y.play) { const c = sound.ctx, heard = c.currentTime - y.t0 - (c.outputLatency || c.baseLatency || 0); y.t += raw; y.t += (heard - y.t) * (Math.abs(heard - y.t) > .12 ? 1 : .12); } else if (y.go) y.t = Math.min(y.t + Math.min(raw, .1), y.wait ? 3.4 : 1e9);
  scene(Math.max(0, y.t), y); if (y.out) { y.out += raw; const k = Math.min(1, y.out / 1.0), e = k * k * (3 - 2 * k), n = CALMROOM; y.L = mix(y.L, want, e); y.H = mix(y.H, n.H, e); y.K = mix(y.K, n.K, e); y.G = mix(y.G, 1, e); y.Q[2] *= 1 - e; y.M = Math.max(y.M, e); y.J *= 1 - e; y.b = y.b0 * (1 - e); if (k >= 1) { tale = null; } }
  const line = y.out ? null : WORDS.find(w => y.t >= w[0] - .04 && y.t < w[1]); if (line !== y.line) { y.line = line; if (line) { who.textContent = line[2]; what.textContent = line[3]; } say.classList.toggle('on', !!line); }
  if (tale && !y.out && y.t > END) { tale = null; go.z = 0; bulb = want = 1; lamp.setAttribute('aria-pressed', true); done(); }
}
function done() { document.documentElement.classList.remove('tale'); telling.textContent = 'Hear its story'; say.classList.remove('on'); }
function hush(s) { if (!sound?.src) return; const { ctx, src, vol } = sound, n = ctx.currentTime; sound.src = null; vol.gain.cancelScheduledValues(n); vol.gain.setValueAtTime(vol.gain.value, n); vol.gain.linearRampToValueAtTime(0, n + s); src.stop(n + s + .05); }
async function tell() {
  if (tale?.out) tale = null; if (tale || !start) return; if (finger) navigator.vibrate?.(14); hush(.25); told = true; shine = -9; const y = tale = { ...CALMROOM, t: 0, z0: me.z, L0: bulb, z: me.z, b: 0, c: [0, -.034], out: 0, line: null, go: true, wait: true }; scene(0, y);      // you start walking at once, even if the sound is still on its way
  document.documentElement.classList.remove('near', 'onlamp', 'onplate'); document.documentElement.classList.add('tale'); telling.textContent = 'Leave the story';
  const C = window.AudioContext || window.webkitAudioContext; let ctx = null; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; ctx = sound?.ctx || new C(); ctx.resume(); } catch {}                                      // must be asked for inside the click itself
  let buf = null; try { [buf] = await fetchStory(); } catch (e) { console.warn(e); } if (tale !== y) return;
  if (ctx && buf) { sound = { ctx }; const src = ctx.createBufferSource(), vol = ctx.createGain(); src.buffer = buf; src.connect(vol).connect(ctx.destination); await Promise.race([ctx.resume(), new Promise(f => setTimeout(f, 600))]); if (tale !== y) return;
    if (ctx.state === 'running') { const from = y.t < .35 ? 0 : y.t, n = ctx.currentTime + .06; y.t0 = n - from; if (from) { vol.gain.setValueAtTime(0, n); vol.gain.linearRampToValueAtTime(1, n + .5); } src.start(n, from); Object.assign(sound, { src, vol }); y.play = true; y.t = from - .06; } }
  y.wait = false;
}
function leave() { const y = tale; if (!y || y.out) return; y.out = .001; y.b0 = y.b; go.z = 0; go.f = [0, WALL[1]]; me.f = [0, WALL[1]]; y.wait = false; hush(.8); done(); }
const fetchStory = () => ready ??= (async () => {
  const S = 'img/', [a, b, u, p, r, m] = await Promise.all([...['time-a.webp', 'time-b.webp', 'under.webp', 'paper.webp', 'relief.webp'].map(f => pic(f, S)), fetch(hand ? 'story-phone.mp3' : 'story.mp3').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)]);
  put('timeA', a, false); sharp('timeA'); put('timeB', b, false); sharp('timeB'); put('under', u); put('paper', p); put('relief', r); pictured = true; if (!m) return [null];
  const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, o = new O(2, 1, 48000); return [await new Promise((y, n) => { const q = o.decodeAudioData(m, y, n); q?.catch?.(n); }).catch(() => null)];
})().catch(e => { ready = null; throw e; });
function glint(t, dt) {      // the lamp catches the brass every few seconds, so you know there is something to press
  const on = document.documentElement.classList.contains('onplate'), run = shine > -3, idle = !tale && bulb > .9 && go.z < .25; if (run) { shine += dt * 2.3; if (shine > 1.9) { shine = -9; shone = t; } } else if (idle && !calm.matches && t - shone > (shone ? (told ? 14 : hand ? 3 : 4.2) : 2.6)) shine = -1.7;
  const to = tale || !idle ? 0 : on ? .75 : calm.matches ? .32 : told ? .08 : (.16 + .10 * Math.sin(t * 1.5) + (run ? .22 : 0)) * (hand ? 1.7 : 1); if (Math.abs(to - glow) > .002) { glow += (to - glow) * (1 - Math.exp(-dt / (tale ? .12 : .22))); dirty = true; } }
const plateAt = q => { const e = here.E, k = .064 / (e[2] - .064), m = here.W[2] / w * 22, x = -e[0] * k, z = -.3088 + (-.3088 - e[1]) * k; return Math.abs(q[0] - x) < Math.max(.083, m) && Math.abs(q[1] - z) < Math.max(.018, m * .9); };
document.addEventListener('visibilitychange', () => { if (sound?.src) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });

/* ---------- moving ---------- */
const where = e => { const r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width - .5, v = .5 - (e.clientY - r.top) / r.height; return [here.W[0] + u * here.W[2], here.W[1] + v * here.W[3]]; };
const lampAt = q => { const s = .19 * (1 + .187 / (here.E[2] - .187)), ox = (0 - here.E[0]) * .187 / (here.E[2] - .187), oz = (.43 - here.E[1]) * .187 / (here.E[2] - .187); return Math.abs(q[0] - ox) < s + .02 && Math.abs(q[1] - (.43 + oz)) < Math.max(.042, here.W[2] / w * 20); };
const reach = q => { const a = Math.max(.06, .53 - W0[0] * NEAR / FAR / 2), lo = -.47 + W0[1] * NEAR / FAR / 2; return [Math.max(-a, Math.min(a, q[0])), Math.max(Math.min(lo, 0), Math.min(.37, q[1]))]; };      // as close as you can walk without the wall losing its grain
const walk = (z, q) => { if (tale) { leave(); return; } const was = go.z; go.z = Math.max(zMin, Math.min(1, z)); if (q && was < .12) { go.f = reach(q); if (me.z < .1) me.f = [...go.f]; } document.documentElement.classList.toggle('near', go.z > .5); dirty = true; };
const lamp = document.getElementById('lamp'), flip = () => { want = want ? 0 : 1; seenAll = true; lamp.setAttribute('aria-pressed', want === 1); dirty = true; };
const touches = new Map(); let moved = 0, pinch = 0, down = { x: 0, y: 0 }, finger = false;
const look = (x, y) => { p.x = Math.max(-1, Math.min(1, x)); p.y = Math.max(-1, Math.min(1, y)); };
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { look(e.clientX / w * 2 - 1, e.clientY / h * 2 - 1); if (!tale) { const q = where(e), c = document.documentElement.classList, on = plateAt(q); c.toggle('onlamp', lampAt(q)); if (on && !c.contains('onplate') && shine < -3 && !calm.matches) shine = -1.6; c.toggle('onplate', on); } return; }
  const b = touches.get(e.pointerId); if (!b || tale) return; const n = { x: e.clientX, y: e.clientY }; moved = Math.max(moved, Math.hypot(n.x - down.x, n.y - down.y)); touches.set(e.pointerId, n);
  if (touches.size === 2) { const [c, d] = [...touches.values()], g = Math.hypot(c.x - d.x, c.y - d.y); if (pinch) walk(go.z + Math.log(g / pinch) / Math.log(FAR / NEAR), go.z < .12 ? where({ clientX: (c.x + d.x) / 2, clientY: (c.y + d.y) / 2 }) : null); pinch = g; }
  else if (moved < 10) return; else if (me.z > .3) { const k = here.W[2] / w; go.f = reach([go.f[0] - (n.x - b.x) * k, go.f[1] + (n.y - b.y) * k]); }
  else look(p.x - (n.x - b.x) / w * 2.2, p.y - (n.y - b.y) / h * 2.2);
});
cv.addEventListener('pointerdown', e => { finger = e.pointerType !== 'mouse'; if (finger) { if (e.isPrimary) touches.clear(); if (!touches.size) down = { x: e.clientX, y: e.clientY }; touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId); moved = touches.size === 1 ? 0 : 99; pinch = 0; } });
const up = e => { if (touches.delete(e.pointerId)) { pinch = 0; if (touches.size) moved = 99; } }; cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerup', up);
cv.addEventListener('click', e => { if (moved > 18) { moved = 0; return; } if (tale) { if (tale.t > (finger ? 6 : 2)) leave(); return; } const q = where(e); if (plateAt(q)) tell(); else if (lampAt(q)) flip(); else if (finger) { if (Math.abs(q[0]) < .53 && Math.abs(q[1] + .025) < .45) tell(); }      // on a phone the whole picture starts the story; two fingers walk closer
  else walk(go.z > .5 ? 0 : 1, q); });
document.documentElement.addEventListener('pointerleave', () => { if (go.z < .3) look(0, 0); });
cv.addEventListener('wheel', e => { e.preventDefault(); if (tale) { if (Math.abs(e.deltaY) > 12 && tale.t > 1.5) leave(); return; } const k = e.deltaMode === 1 ? 18 : 1; walk(go.z - Math.max(-90, Math.min(90, e.deltaY * k)) * (e.ctrlKey ? .006 : .0011), where(e)); }, { passive: false });
addEventListener('keydown', e => { const k = e.key, s = .34; if (tale && (k === 'Escape' || ((k === 'Enter' || k === ' ') && document.activeElement === cv))) { e.preventDefault(); leave(); return; } if (k === 'ArrowLeft') look(p.x - s, p.y); else if (k === 'ArrowRight') look(p.x + s, p.y); else if (k === 'ArrowUp') look(p.x, p.y - s); else if (k === 'ArrowDown') look(p.x, p.y + s); else if (k === '+' || k === '=') walk(go.z + .34, [0, 0]); else if (k === '-') walk(go.z - .34); else if (k === 'Escape') walk(0); else if ((k === 'Enter' || k === ' ') && document.activeElement === cv) walk(go.z > .5 ? 0 : 1, [0, 0]); else return; if (k !== 'Escape') e.preventDefault(); });
document.getElementById('closer').onclick = () => walk(1, [0, 0]); document.getElementById('back').onclick = () => walk(0); lamp.onclick = () => { if (!tale) flip(); }; telling.onclick = () => tale ? leave() : tell();
cv.addEventListener('contextmenu', e => { if (touches.size) e.preventDefault(); }); addEventListener('resize', size); calm.addEventListener?.('change', () => { dirty = true; });
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); plain(); });

/* ---------- open the room ---------- */
(async () => {
  size(); const id = (a, i) => a + Math.floor(i / 5) + (i % 5) + '.webp';
  const [wl, wo, ho, hb, hl, v, l, lo] = await Promise.all(['wall.webp', 'wall-off.webp', 'frame-off.webp', 'height.webp', 'height-lamp.webp', 'v12.webp', 'l12.webp', 'lamp-off.webp'].map(f => pic(f)));
  put('wall', wl); put('wallOff', wo); put('hiOff', ho); put('hb', hb, false); put('hl', hl, false); put('lampOff', lo); for (let i = 0; i < 15; i++) { layer('views', i, v); layer('lamps', i, l); } mips('views'); mips('lamps'); put('hi', v); put('lampHi', l);
  me.z = calm.matches ? 0 : zMin; me.f = [0, WALL[1]]; start = last = performance.now(); document.documentElement.classList.add('ready'); window.roomReady = 1;
  const rest = [...Array(15).keys()].filter(i => i !== 7).sort((a, b) => Math.abs(a % 5 - 2) - Math.abs(b % 5 - 2));
  await Promise.all(rest.map(async i => { const [a, b] = await Promise.all([pic(id('v', i)), pic(id('l', i))]); layer('views', i, a); layer('lamps', i, b); a.close?.(); b.close?.(); })); mips('views'); mips('lamps');
  put('hi', await pic('frame.webp')); put('lampHi', await pic('lamp.webp')); window.roomReady = 2; await fetchStory().catch(e => console.warn(e)); window.roomReady = 3;
})().catch(e => { console.error(e); if (!start) plain(); });
if (/[?&]check/.test(location.search)) { const q = document.createElement('pre'), L = [], put = m => { L.push(((performance.now() / 1000) | 0) + 's ' + m); if (L.length > 9) L.shift(); }; q.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:9;margin:0;padding:8px;font:12px/1.4 monospace;color:#fff;background:rgba(0,0,0,.72);white-space:pre-wrap;pointer-events:none'; document.body.append(q); let n = 0, f = 0; const g = gl.getExtension('WEBGL_debug_renderer_info'); for (const k of ['pointerdown', 'pointerup', 'pointercancel', 'click']) cv.addEventListener(k, e => { put(k + ' ' + (e.pointerType || '') + ' ' + Math.round(e.clientX) + ',' + Math.round(e.clientY)); if (k === 'click') setTimeout(() => put(tale ? 'story started' : 'no story, moved ' + Math.round(moved)), 60); }); addEventListener('error', e => put('error ' + e.message)); addEventListener('unhandledrejection', e => put('error ' + e.reason)); const c = () => { n++; requestAnimationFrame(c); }; c(); setInterval(() => { f = n; n = 0; q.textContent = 'version 5 | ' + w + 'x' + h + ' dots ' + cv.width + ' | loaded ' + (window.roomReady || 0) + ' of 3 | ' + f + ' a second | finger ' + hand + ' | calm ' + calm.matches + '\nstory ' + (tale ? tale.t.toFixed(1) : 'no') + ' | sound ' + (sound ? sound.ctx.state : 'not yet') + '\n' + (g ? gl.getParameter(g.UNMASKED_RENDERER_WEBGL) : '') + '\n' + navigator.userAgent + '\n' + L.join('\n'); }, 1000); }
window.room = { tell, leave, get t() { return tale ? tale.t : null; }, hold(t) { if (tale) tale.hold = t; } };
requestAnimationFrame(tick);
})();
