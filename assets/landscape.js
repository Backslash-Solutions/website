/* The cover background: a loss surface drawn like an options desk's volatility surface, with a fine
   grid, contour lines, and blue where it is low.
   Dots are training runs rolling downhill. The cursor is the reward: it pulls the surface
   into a valley, and the runs go there. A crosshair follows it, as on a trading
   screen. A click starts a few new runs. */
(() => {
const canvas = document.getElementById('landscape'), cover = document.getElementById('cover');
const gl = canvas && canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
if (!gl) return;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = getComputedStyle(document.documentElement).getPropertyValue('--desk').trim() || '#e6e9ea';
const BG = [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16) / 255);

/* ---------- the surface, once for the GPU and once for the runs ---------- */
const HOME = [2.35, -0.6], FLOOR = -1.05;
const SURFACE = `
uniform float uT; uniform highp vec4 uM; uniform highp vec2 uE;
float height(vec2 p){
  float h = .42*sin(.95*p.x + .16*uT)*cos(.85*p.y - .11*uT)
          + .27*sin(1.75*p.x - 1.15*p.y + .13*uT)
          + .15*sin(2.7*p.y + 1.25*p.x - .09*uT);
  vec2 c = p - vec2(${HOME[0]}, ${HOME[1]});
  h -= 1.0*exp(-dot(c,c)/1.5);
  vec2 m = p - uM.xy, d = normalize(uE - uM.xy); float f = dot(m, d); if (f > 0.) m -= d*f*.56;   // open towards the viewer, so no hill hides it
  return mix(h, ${FLOOR}, uM.z*exp(-dot(m,m)/uM.w));   // the cursor's valley always reaches the same floor, even through a hill
}`;
const M = { x: HOME[0], z: HOME[1], s: 0, w: 1.0, ex: 0, ez: 5 };
let T = 0;
const height = (x, z) => {
  const cx = x - HOME[0], cz = z - HOME[1], mx = x - M.x, mz = z - M.z;
  const ex = M.ex - M.x, ez = M.ez - M.z, el = Math.hypot(ex, ez) || 1, f = Math.max(0, (mx * ex + mz * ez) / el) * .56, qx = mx - ex / el * f, qz = mz - ez / el * f;
  const h = .42 * Math.sin(.95 * x + .16 * T) * Math.cos(.85 * z - .11 * T) + .27 * Math.sin(1.75 * x - 1.15 * z + .13 * T)
    + .15 * Math.sin(2.7 * z + 1.25 * x - .09 * T) - Math.exp(-(cx * cx + cz * cz) / 1.5);
  return h + (FLOOR - h) * M.s * Math.exp(-(qx * qx + qz * qz) / M.w);
};

/* ---------- shaders ---------- */
const VS = `#version 300 es
in vec2 aP; uniform mat4 uPV; ${SURFACE} out float vH; out vec2 vP; out vec3 vN;
void main(){ float h = height(aP), e = .02;
  vN = normalize(vec3(h - height(aP + vec2(e,0.)), e, h - height(aP + vec2(0.,e))));
  vH = h; vP = aP; gl_Position = uPV*vec4(aP.x, h, aP.y, 1.); }`;
const FS = `#version 300 es
precision highp float; in float vH; in vec2 vP; in vec3 vN; uniform vec4 uM; uniform vec3 uBG; uniform vec2 uR; uniform float uPhone; out vec4 o;
float line(float v, float w){ float d = abs(fract(v - .5) - .5)/max(fwidth(v), 1e-4); return 1. - smoothstep(w, w + 1.1, d); }
void main(){
  vec2 m = vP - uM.xy; float near = uM.z*exp(-dot(m,m)/(uM.w*1.1));
  float low = max(smoothstep(.05, -1.15, vH), near);
  float minor = line(vH*11., .15), major = line(vH*2.2, .55);
  vec3 ink = mix(vec3(.24,.28,.31), vec3(0.,0.,1.), low);
  float grid = max(line(vP.x*2., .05), line(vP.y*2., .05));
  float a = max(max(minor*mix(.17,.45,low), major*mix(.42,.95,low)), grid*mix(.2,.34,low));
  vec2 uv = gl_FragCoord.xy/uR;
  float words = (uPhone > .5 ? 1. : smoothstep(.8,.42,uv.x))*smoothstep(.1,.24,uv.y)*smoothstep(.86,.7,uv.y);
  a *= 1. - .78*words*(1. - .55*near);
  vec2 g = abs(vP - uM.xy)/max(fwidth(vP), vec2(1e-4));
  float cross = max(1. - smoothstep(.55, 1.7, g.x), 1. - smoothstep(.55, 1.7, g.y))*uM.z*exp(-dot(m,m)/11.);
  float far = smoothstep(-5.6,-2.6,vP.y)*smoothstep(3.9,2.4,vP.y)*smoothstep(7.4,4.6,abs(vP.x));
  float sun = dot(normalize(vN), normalize(vec3(-.5,.75,-.45)));
  vec3 face = uBG*(1. + .075*(sun - .62)*far);
  o = vec4(mix(mix(face, ink, a*max(far, near*.8)), vec3(0.,0.,1.), cross*.8*max(far,.35)*(1. - .5*words)), 1.); }`;
const DVS = `#version 300 es
in vec4 aD; uniform mat4 uPV; uniform float uS; out float vA;
void main(){ vA = aD.w; gl_Position = uPV*vec4(aD.xyz, 1.); gl_PointSize = uS*mix(1.6, 7., pow(aD.w, 3.))*4.6/gl_Position.w; }`;
const DFS = `#version 300 es
precision highp float; in float vA; uniform vec2 uR; uniform float uPhone; out vec4 o;
void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .34, d)*min(1., vA*1.15); vec2 uv = gl_FragCoord.xy/uR;
  float words = (uPhone > .5 ? 1. : smoothstep(.68,.46,uv.x))*smoothstep(.12,.22,uv.y)*(uPhone > .5 ? smoothstep(.78,.66,uv.y) : smoothstep(.62,.48,uv.y));   // keep the small text clear
  o = vec4(0.,0.,1.,a*(1. - .9*words)); }`;
const program = (v, f) => {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
};
const land = program(VS, FS), dots = program(DVS, DFS);

const NX = 300, NZ = 190, X = 7.6, Z0 = -5.8, Z1 = 4, pts = new Float32Array(NX * NZ * 2), idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { pts[k++] = -X + 2 * X * i / (NX - 1); pts[k++] = Z0 + (Z1 - Z0) * j / (NZ - 1); }
for (let j = 0, k = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i, b = a + NX; idx.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6; }
const landVAO = gl.createVertexArray(); gl.bindVertexArray(landVAO);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
let loc = gl.getAttribLocation(land.p, 'aP'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

/* ---------- the runs ---------- */
const RUNS = 46, TAIL = 30, data = new Float32Array(RUNS * TAIL * 4), runs = [];
const start = (r, x, z) => { r.x = x ?? (Math.random() * 9.4 - 4.2); r.z = z ?? (Math.random() * 5.6 - 3.6); r.vx = r.vz = 0; r.age = 0; r.life = 4 + Math.random() * 5; r.t = []; return r; };
for (let i = 0; i < RUNS; i++) { const r = start({}); r.age = -Math.random() * 4; runs.push(r); }
const dotVAO = gl.createVertexArray(), dotBuf = gl.createBuffer(); gl.bindVertexArray(dotVAO);
gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
loc = gl.getAttribLocation(dots.p, 'aD'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
function descend(dt) {
  let k = 0; const e = .02, f = Math.exp(-2.1 * dt);
  for (const r of runs) {
    r.age += dt;
    if (r.age > 0) {
      const h = height(r.x, r.z), gx = (height(r.x + e, r.z) - h) / e, gz = (height(r.x, r.z + e) - h) / e;
      const px = M.x - r.x, pz = M.z - r.z, pull = M.s * 1.9 * Math.exp(-(px * px + pz * pz) / 7);
      r.vx = (r.vx + (px * pull - gx * 2.3) * dt + (Math.random() - .5) * .9 * dt) * f; r.vz = (r.vz + (pz * pull - gz * 2.3) * dt + (Math.random() - .5) * .9 * dt) * f;
      r.x += r.vx * dt * 1.5; r.z += r.vz * dt * 1.5;
      const l = r.t[0]; if (!l || Math.hypot(l[0] - r.x, l[1] - r.z) > .035) { r.t.unshift([r.x, r.z]); if (r.t.length > TAIL) r.t.pop(); } else if (r.t.length > 1 && Math.random() < dt * 9) r.t.pop();
      if (r.age > r.life) start(r);
    }
    const show = Math.min(1, Math.max(0, r.age) * 2, Math.max(0, r.life - r.age) * 1.4);
    for (let i = 0; i < TAIL; i++) { const p = i ? r.t[i] : [r.x, r.z], a = p ? show * (1 - i / TAIL) ** 1.3 : 0; data[k++] = p ? p[0] : 0; data[k++] = p ? height(p[0], p[1]) + .02 : -9; data[k++] = p ? p[1] : 0; data[k++] = a; }
  }
}

/* ---------- camera ---------- */
let PV, eye, basis, W, H, tanY, aspect, dpr, phone;
function size() {
  dpr = Math.min(devicePixelRatio || 1, 2); W = cover.clientWidth; H = cover.clientHeight; phone = W < 700;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); aspect = W / H;
  /* On tall, narrow screens step back and look at the valley, so it isn't lost off the side. */
  eye = phone ? [HOME[0] - .3, 5.9, 4.9] : [0, 4.9, 4.75]; const at = phone ? [HOME[0] - .3, 0, .9] : [.15, 0, -.2]; M.ex = eye[0]; M.ez = eye[2]; tanY = Math.tan((phone ? 46 : 42) * Math.PI / 360);
  const n = v => { const l = Math.hypot(...v); return v.map(a => a / l); }, x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = n(at.map((a, i) => a - eye[i])), s = n(x(f, [0, 1, 0])), u = x(s, f); basis = [s, u, f];
  const sx = 1 / (tanY * aspect), sy = 1 / tanY, N = .1, F = 40, A = (F + N) / (F - N), B = 2 * F * N / (F - N);
  PV = new Float32Array([s[0] * sx, u[0] * sy, f[0] * A, f[0], s[1] * sx, u[1] * sy, f[1] * A, f[1], s[2] * sx, u[2] * sy, f[2] * A, f[2], -d(s, eye) * sx, -d(u, eye) * sy, -d(f, eye) * A - B, -d(f, eye)]);
}
const ground = (px, py) => { // the spot whose valley floor sits right under the pointer
  const a = (px / W * 2 - 1) * tanY * aspect, b = (1 - py / H * 2) * tanY, [s, u, f] = basis, r = [0, 1, 2].map(i => f[i] + s[i] * a + u[i] * b);
  const t = r[1] < -.05 ? (FLOOR - eye[1]) / r[1] : 30;
  return [Math.max(-6, Math.min(6, eye[0] + r[0] * t)), Math.max(-4.9, Math.min(3, eye[2] + r[2] * t))];
};

/* ---------- the cursor ---------- */
const aim = { x: HOME[0], z: HOME[1], s: 0, seen: -9, press: 0 };
if (!calm) {
  cover.addEventListener('pointermove', e => { const b = canvas.getBoundingClientRect();  [aim.x, aim.z] = ground(e.clientX - b.left, e.clientY - b.top); if (aim.seen < 0 && M.s < .05) { M.x = aim.x; M.z = aim.z; } aim.s = 1; aim.seen = clock; });
  cover.addEventListener('pointerleave', () => { aim.s = 0; });
  cover.addEventListener('pointerdown', e => {
    const b = canvas.getBoundingClientRect(), g = ground(e.clientX - b.left, e.clientY - b.top); aim.press = 1;
    runs.slice().sort((a, c) => c.age - a.age).slice(0, 12).forEach((r, i) => start(r, g[0] + Math.cos(i * Math.PI / 6) * 1.25, g[1] + Math.sin(i * Math.PI / 6) * 1.25));
  });
}

/* ---------- draw ---------- */
let clock = 0, last = 0, raf = 0, on = true;
function draw() {
  gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...BG, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
  gl.useProgram(land.p); gl.uniformMatrix4fv(land.u.uPV, false, PV); gl.uniform1f(land.u.uT, T); gl.uniform4f(land.u.uM, M.x, M.z, M.s, M.w); gl.uniform2f(land.u.uE, M.ex, M.ez); gl.uniform3f(land.u.uBG, ...BG); gl.uniform2f(land.u.uR, canvas.width, canvas.height); gl.uniform1f(land.u.uPhone, phone ? 1 : 0);
  gl.disable(gl.BLEND); gl.bindVertexArray(landVAO); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
  gl.useProgram(dots.p); gl.uniformMatrix4fv(dots.u.uPV, false, PV); gl.uniform1f(dots.u.uS, dpr); gl.uniform2f(dots.u.uR, canvas.width, canvas.height); gl.uniform1f(dots.u.uPhone, phone ? 1 : 0); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  gl.bindVertexArray(dotVAO); gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); gl.drawArrays(gl.POINTS, 0, RUNS * TAIL); gl.depthMask(true);
}
function step(dt) {
  clock += dt; T += dt; const ease = 1 - Math.exp(-6.5 * dt);
  aim.press *= Math.exp(-3 * dt);
  M.x += (aim.x - M.x) * ease; M.z += (aim.z - M.z) * ease; M.s += (aim.s * (.93 + .07 * aim.press) - M.s) * (1 - Math.exp(-3.4 * dt));
  descend(dt);
}
function frame(now) { const dt = Math.min(.04, (now - last) / 1000 || .016); last = now; step(dt); draw(); raf = on ? requestAnimationFrame(frame) : 0; }
const wake = v => { on = v && !document.hidden; if (on && !raf && !calm) { last = performance.now(); raf = requestAnimationFrame(frame); } };

size(); for (let i = 0; i < 130; i++) step(1 / 40); draw(); canvas.classList.add('ready');
let visible = !cover.classList.contains('gone'); if (!calm) wake(visible);
addEventListener('resize', () => { size(); draw(); });
document.addEventListener('visibilitychange', () => wake(visible));
cover.addEventListener('fade', e => { const v = e.detail < .995; if (v !== visible) wake(visible = v); });   // nothing to draw once it has faded
})();
