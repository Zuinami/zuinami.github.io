/* The solid layer: WebGL2 written for this page, no library. Three stages share it: the first screen,
   the bubble-to-wave demo and the studio mark. Waves move in the vertex shader, so the processor only
   sends a few numbers per frame. If anything here fails, app.js keeps the flat version from sea.js. */
{
  const { clamp, lerp, ease, follow, still, dark } = Zui, PI = Math.PI;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const INK = { light: { paper: '#ffffff', mist: '#f3f9fd', sky: '#8fd3f7', pink: '#ffb6d3', word: '#121317', side: '#4fa9d8', deep: '#2b78a8' }, dark: { paper: '#121317', mist: '#171c22', sky: '#4b97c0', pink: '#c9769a', word: '#eef0f4', side: '#5fb0dc', deep: '#1d5f88' } };

  /* Shaders ------------------------------------------------------------- */
  const HEAD = `#version 300 es
precision highp float;`;
  const COMMON = `uniform vec3 uPaper, uSky, uPink, uDeep; uniform float uNight;
const vec3 L = vec3(-0.36, 0.72, 0.59);
vec3 rings(float r, vec3 main) { vec3 tint = mix(uPaper, main, 0.17); float a = max(fwidth(r), 0.002); float k = 0.0;
  k += smoothstep(0.955 + a, 0.955 - a, r); k -= smoothstep(0.80 + a, 0.80 - a, r); k += smoothstep(0.68 + a, 0.68 - a, r); k -= smoothstep(0.53 + a, 0.53 - a, r); k += smoothstep(0.38 + a, 0.38 - a, r); k -= smoothstep(0.22 + a, 0.22 - a, r);
  vec3 c = mix(tint, main, k); return mix(c, uPaper, smoothstep(0.955 - a, 0.955 + a, r)); }`;
  const SWELL = `uniform float uT, uR, uV, uAmp; uniform vec4 uRip[8]; uniform float uTurn[8]; uniform vec3 uPoint;
float reach(vec2 p, vec4 r) { return length((p - r.xy) * vec2(1.0, 1.5)); }
float rip(vec2 p) { float s = 0.0; for (int i = 0; i < 8; i++) { float age = uT - uRip[i].z; if (uRip[i].w == 0.0 || age < 0.0) continue; float d = (reach(p, uRip[i]) - age * uV) / (uR * 1.35); s += uRip[i].w * 0.8 * exp(-d * d) * exp(-age * 1.15); } return s; }
float swell(vec2 p) { vec2 q = p / uR; vec2 m = (p - uPoint.xy) / (uR * 1.9); return (sin(q.x * 0.42 - uT * 0.85 - q.y * 0.55) + 0.55 * sin(q.x * 0.23 + uT * 0.52 - q.y * 0.9)) * uAmp + uPoint.z * 0.42 * exp(-dot(m, m)); }
float turn(vec2 p) { float a = 0.0; for (int i = 0; i < 8; i++) if (uTurn[i] > 0.0) a += smoothstep(0.0, 1.0, clamp(((uT - uRip[i].z) * uV - reach(p, uRip[i])) / (uR * 3.4), 0.0, 1.0)); return a; }`;
  const TILE_V = `${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aAt; layout(location=3) in vec4 aMore;
uniform mat4 uM; uniform float uLine, uBase, uYaw; uniform vec3 uLuck;
${SWELL}
out vec3 vN; out vec2 vP; out float vFace, vLow, vFar, vHigh;
void main() {
  vec2 c = vec2(aAt.x, aAt.y); float r = rip(c), up = (swell(c) + r) * uR, luck = aMore.y == uLuck.x ? 1.0 - uLuck.z : 0.0; if (aMore.y == uLuck.y) luck = uLuck.z;
  float a = -0.2 - r * 0.7 + 3.14159265 * (uBase + turn(c) + luck), s = sin(a), k = cos(a);
  vec3 p = vec3(aP.x, aP.y * k - aP.z * s, aP.y * s + aP.z * k), n = vec3(aN.x, aN.y * k - aN.z * s, aN.y * s + aN.z * k);
  float g = cos(aMore.z), h = sin(aMore.z); p = vec3(p.x * g + p.z * h, p.y, p.z * g - p.x * h); n = vec3(n.x * g + n.z * h, n.y, n.z * g - n.x * h);
  vN = n; vP = aP.xy; vFace = aN.z; vLow = p.y; vFar = aMore.x;
  vec3 w = p * uR * aAt.w + vec3(aAt.x, uLine + aAt.y + up, aAt.z); vHigh = w.y; gl_Position = uM * vec4(w, 1.0);
}`;
  const TILE_F = `${HEAD}
${COMMON}
in vec3 vN; in vec2 vP; in float vFace, vLow, vFar, vHigh; out vec4 o; uniform float uFloor;
void main() {
  //cut
  vec3 main = vFace < -0.5 ? uPink : uSky, c = abs(vFace) > 0.9 ? rings(length(vP), main) : mix(mix(uSky, uDeep, 0.28), uPaper, abs(vFace) > 0.3 ? 0.96 : 0.62);
  float light = dot(normalize(vN), L); c *= mix(1.0, 0.84 + 0.26 * light, 0.9); c *= 1.0 - 0.13 * smoothstep(0.25, -0.6, vLow);
  o = vec4(mix(uPaper, min(c, 1.0), vFar), 1.0);
}`;
  const WORD_V = `${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uM, uO; out vec3 vN; out float vFace, vY;
void main() { vec4 p = uO * vec4(aP, 1.0); vN = mat3(uO) * aN; vFace = aN.z; vY = aP.y; gl_Position = uM * p; }`;
  const WORD_F = `${HEAD}
uniform vec3 uWord, uSide, uDeep; in vec3 vN; in float vFace, vY; out vec4 o;
void main() { vec3 n = normalize(vN); float l = dot(n, vec3(-0.36, 0.72, 0.59)); vec3 side = mix(uDeep, uSide, 0.55 + 0.5 * l), face = uWord * (0.95 + 0.1 * l) + 0.035 * max(l, 0.0); o = vec4(mix(side, face, smoothstep(0.72, 0.9, abs(vFace))), 1.0); }`;
  const BALL_V = `${HEAD}
layout(location=0) in vec3 aP; layout(location=2) in vec4 aAt; layout(location=3) in vec4 aLook; layout(location=4) in vec4 aTilt; uniform mat4 uM; uniform mat3 uSpin;
out vec3 vS, vN; out vec4 vLook, vTilt;
void main() { float f = aLook.x; vS = aP; vN = normalize(vec3(aP.xy, aP.z / max(f, 0.12))); vLook = aLook; vTilt = aTilt; gl_Position = uM * vec4(vec3(aP.xy, aP.z * f) * aAt.w + aAt.xyz, 1.0); }`;
  // aLook: flatness, how far the paint has become rings, paint (0 logo, 1 sky, 2 pink, 3 white), depth. aTilt: water lean x and z, phase, squash
  const BALL_F = `${HEAD}
${COMMON}
in vec3 vS, vN; in vec4 vLook, vTilt; out vec4 o;
void main() {
  vec3 s = normalize(vS), logo = vec3(0.561, 0.827, 0.969), c;
  if (vLook.z < 0.5) {
    float a = atan(s.x, s.z), w = sin(4.0 * a + vTilt.z), h = s.y + s.x * vTilt.x + s.z * vTilt.y, e = max(fwidth(h), 0.003) * 1.2;
    c = mix(logo, vec3(0.965, 0.988, 1.0), smoothstep(e, -e, h + 0.12 - 0.14 * w));
    c = mix(c, vec3(1.0), smoothstep(0.046 + e, 0.046 - e, abs(h - 0.13 - 0.12 * w)));
    vec2 v = s.xy; if (s.z > 0.0) { float d = max(fwidth(v.x), 0.004); c = mix(c, vec3(1.0), 0.9 * max(smoothstep(0.124 + d, 0.124 - d, length(v - vec2(-0.447, 0.594))), smoothstep(0.066 + d, 0.066 - d, length(v - vec2(-0.2, 0.77))))); }
    c = mix(c, vec3(0.32, 0.65, 0.85), 0.5 * pow(1.0 - abs(vN.z), 2.2));
    if (vLook.y > 0.0) c = mix(c, rings(length(vS.xy), uSky), vLook.y);
  } else c = vLook.z < 1.5 ? uSky : vLook.z < 2.5 ? uPink : vec3(1.0);
  float l = dot(normalize(vN), L); c *= 0.86 + 0.2 * l; o = vec4(mix(uPaper, min(c, 1.0), vLook.w), 1.0);
}`;

  /* Shapes --------------------------------------------------------------- */
  function disc(seg = 40, h = 0.12) {
    const P = [], I = [], put = (x, y, z, a, b, c) => P.push(x, y, z, a, b, c) / 6 - 1;
    const ring = (r, z, n) => { const at = P.length / 6; for (let i = 0; i < seg; i++) { const a = i / seg * 2 * PI, c = Math.cos(a), s = Math.sin(a); put(c * r, s * r, z, c * n[0], s * n[0], n[1]); } return at; };
    const join = (a, b) => { for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; I.push(a + i, a + j, b + i, a + j, b + j, b + i); } };
    const cap = (z, n) => { const m = put(0, 0, z, 0, 0, n), r = ring(0.96, z, [0, n]); for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; n > 0 ? I.push(m, r + i, r + j) : I.push(m, r + j, r + i); } };
    cap(h, 1); join(ring(1, h - 0.04, [0.7, 0.7]), ring(0.96, h, [0.7, 0.7])); join(ring(1, -h + 0.04, [1, 0]), ring(1, h - 0.04, [1, 0])); join(ring(0.96, -h, [0.7, -0.7]), ring(1, -h + 0.04, [0.7, -0.7])); cap(-h, -1);
    return { v: new Float32Array(P), i: new Uint16Array(I) };
  }
  function globe(a = 30, b = 20) {
    const P = [], I = []; for (let y = 0; y <= b; y++) for (let x = 0; x <= a; x++) { const t = y / b * PI, u = x / a * 2 * PI; P.push(Math.sin(t) * Math.sin(u), Math.cos(t), Math.sin(t) * Math.cos(u)); }
    for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { const p = y * (a + 1) + x, q = p + a + 1; if (y) I.push(p, q, p + 1); if (y < b - 1) I.push(p + 1, q, q + 1); }
    return { v: new Float32Array(P), i: new Uint16Array(I) };
  }

  /* Small matrix helpers, column order ------------------------------------ */
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const place = (x, y, z, s, ry = 0, rz = 0, rx = 0) => { const a = Math.cos(ry), b = Math.sin(ry), c = Math.cos(rz), d = Math.sin(rz), e = Math.cos(rx), f = Math.sin(rx); return new Float32Array([(a * c) * s, d * s, (-b * c) * s, 0, (-a * d * e + b * f) * s, c * e * s, (b * d * e + a * f) * s, 0, (a * d * f + b * e) * s, -c * f * s, (-b * d * f + a * e) * s, 0, x, y, z, 1]); };
  // One unit is one CSS pixel on the plane z = 0, seen from D away; the scene leans around a pivot
  function camera(W, H, D, yaw, pitch, py = 0, pz = 0) {
    const n = D * 0.25, f = D * 3, P = new Float32Array([2 * D / W, 0, 0, 0, 0, 2 * D / H, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]);
    const lean = mul(place(0, py, pz - D, 1, 0, 0, pitch), mul(place(0, 0, 0, 1, yaw), place(0, -py, -pz, 1))); return mul(P, lean);
  }
  const project = (M, x, y, z, W, H) => { const w = M[3] * x + M[7] * y + M[11] * z + M[15]; return [((M[0] * x + M[4] * y + M[8] * z + M[12]) / w * 0.5 + 0.5) * W, (0.5 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w * 0.5) * H, w]; };

  const FORCE = /[?&]3d/.test(location.search); let tired = false, q = 0; // q: how far the resolution has been lowered, shared by all stages
  const ON = {}; for (const [n, k] of Object.entries(INK)) for (const g of ['paper', 'mist']) { ON[n + g] = Object.fromEntries(Object.entries(k).map(([a, c]) => [a, rgb(c)])); ON[n + g].paper = ON[n + g][g]; }
  /* A stage: one canvas, drawn only while seen, that lowers its own resolution when frames run late ---- */
  function stage(canvas, frame, { room = 0, ground = 'paper' } = {}) {
    if (tired) return null;
    // A device that would draw 3D without a graphics chip gets the flat page instead (add ?3d to the address to force it when testing)
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, failIfMajorPerformanceCaveat: !FORCE }); if (!gl) return null;
    const programs = {}, SRC = { tile: [TILE_V, TILE_F], cup: [TILE_V, TILE_F.replace('//cut', 'if (vHigh < uFloor) discard;')], word: [WORD_V, WORD_F], ball: [BALL_V, BALL_F] };
    const S = { gl, W: 0, H: 0, t: 0, lost: false, ink: null, seen: false }, STEPS = [2, 1.5, 1.15, 0.85];
    S.use = name => {
      let p = programs[name];
      if (!p) {
        const id = gl.createProgram(), sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(id, s); return s; }, a = sh(gl.VERTEX_SHADER, SRC[name][0]), b = sh(gl.FRAGMENT_SHADER, SRC[name][1]); gl.linkProgram(id);
        if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw Error(gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(id));
        p = programs[name] = { id, u: {} }; const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(id, i).name.replace('[0]', ''); p.u[u] = gl.getUniformLocation(id, u); }
      }
      gl.useProgram(p.id); const k = S.ink; for (const [u, c] of [['uPaper', k.paper], ['uSky', k.sky], ['uPink', k.pink], ['uDeep', k.deep], ['uWord', k.word], ['uSide', k.side]]) if (p.u[u]) gl.uniform3fv(p.u[u], c); return p.u;
    };
    // mesh: shared shape plus, optionally, one record of floats per copy
    S.mesh = (shape, normals, slots = []) => {
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, shape.v, gl.STATIC_DRAW);
      const st = normals ? 24 : 12; gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, st, 0); if (normals) { gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, st, 12); }
      let many = null; if (slots.length) { many = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, many); slots.forEach((loc, i) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, slots.length * 16, i * 16); gl.vertexAttribDivisor(loc, 1); }); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shape.i, gl.STATIC_DRAW); gl.bindVertexArray(null); let room = new Float32Array(0);
      return { fill(data) { if (room.length < data.length) room = new Float32Array(data.length * 1.5 | 0); room.set(data); gl.bindBuffer(gl.ARRAY_BUFFER, many); gl.bufferData(gl.ARRAY_BUFFER, room, gl.DYNAMIC_DRAW, 0, data.length); }, draw(n) { gl.bindVertexArray(vao); if (many) gl.drawElementsInstanced(gl.TRIANGLES, shape.i.length, gl.UNSIGNED_SHORT, 0, n); else gl.drawElements(gl.TRIANGLES, shape.i.length, gl.UNSIGNED_SHORT, 0); } };
    };
    S.letters = () => {
      const { scale, meta, data } = Zui.LETTERS, raw = Uint8Array.from(atob(data), c => c.charCodeAt(0)), out = {}, vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, raw, gl.STATIC_DRAW);
      for (const [c, m] of Object.entries(meta)) { const vao = gl.createVertexArray(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 10, m.v); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 10, m.v + 6); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, raw.subarray(m.i, m.i + m.m * 2), gl.STATIC_DRAW); out[c] = { w: m.w, unit: 1 / scale, draw() { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, m.m, gl.UNSIGNED_SHORT, 0); } }; }
      gl.bindVertexArray(null); return out;
    };
    let id = 0, last = 0, gaps = [], sum = 0, skip = 20, before = 0, hold = 0, slow = 0, good = 0, raised = 0, drawnAt = 0;
    const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(devicePixelRatio || 1, STEPS[q]); if (!w || !h) return; const x = Math.round(w * r), y = Math.round(h * r); if (canvas.width !== x || canvas.height !== y) { canvas.width = x; canvas.height = y; } const changed = w !== S.W || h !== S.H; S.W = w; S.H = h; return changed; };
    const paint = dt => {
      if (S.lost || !S.W) return; S.ink = ON[(dark() ? 'dark' : 'light') + ground]; const bg = S.ink.paper; if (drawnAt !== q) { drawnAt = q; size(); }
      gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); frame(S, S.t, dt);
    };
    const gone = () => { S.lost = true; S.end?.(); S.onlost?.(); };
    // Looks at the middle frame time of about a second. Late frames: draw fewer pixels. If that did not help, pixels were not
    // the problem, so go back (a phone saving battery runs at 30 on purpose). Calm for a while: one step up again. Hopeless: flat.
    const judge = (gap, ms) => {
      if (gap > 1000 || skip-- > 0) return; gaps.push(gap); sum += gap; if (gaps.length < 40 && (sum < 1000 || gaps.length < 4)) return;
      const mid = gaps.sort((a, b) => a - b)[gaps.length >> 1]; gaps = []; sum = 0;
      if (mid > 48 && !FORCE) { q = Math.min(STEPS.length - 1, q + 2); before = 0; if (++slow > 2) { tired = true; gone(); } return; } slow = 0;
      if (before) { if (mid > before * 0.92) { q = Math.max(0, q - 1); hold = ms + 20000; } before = 0; return; }
      if (mid > 21) { good = 0; if (ms > hold && q < STEPS.length - 1) { before = mid; q++; } } else if (q && ++good > 6 && raised < 2) { good = 0; raised++; q--; }
    };
    const tick = ms => { id = S.seen && !still() && !S.lost ? requestAnimationFrame(tick) : 0; const gap = last ? ms - last : 16; last = ms; const dt = Math.min(0.05, gap / 1000); judge(gap, ms); S.t += dt; paint(dt); };
    const wake = () => { if (still()) { S.t = Math.max(S.t, 4); paint(0); } else if (S.seen && !id) { last = 0; skip = 20; id = requestAnimationFrame(tick); } };
    new ResizeObserver(() => { S.resized = size() || S.resized; paint(0); wake(); }).observe(canvas); size();
    new IntersectionObserver(l => { S.seen = l.at(-1).isIntersecting; wake(); }, { rootMargin: `-70px 0px ${room}px 0px` }).observe(canvas);
    // Phones may take the graphics memory back while the page is away: build it again, or go flat if it never returns
    let give = 0; const later = () => { give = setTimeout(() => { if (document.hidden) return later(); gone(); }, 2500); };
    canvas.addEventListener('webglcontextlost', e => { if (S.lost) return; e.preventDefault(); S.lost = true; later(); });
    canvas.addEventListener('webglcontextrestored', () => { if (!give) return; clearTimeout(give); give = 0; for (const k in programs) delete programs[k]; S.fresh(); S.lost = false; S.resized = true; paint(0); wake(); });
    Zui.onchange(() => { if (still()) S.t = Math.max(S.t, 4); paint(0); wake(); }); S.wake = wake; S.paint = paint; return S;
  }

  /* The same sea in numbers, for things that float on it ------------------ */
  function tides(S) {
    const rip = Array.from({ length: 8 }, () => ({ x: 0, y: 0, t: -99, p: 0, turn: 0 })), T = { R: 50, V: 430, amp: 0.16, base: 0, rip, point: [0, 0, 0], luck: [-1, 1, 1], next: 0 };
    const flatR = new Float32Array(32), flatT = new Float32Array(8);
    T.add = (x, y, p, turn = 0) => { if (still()) { T.base += turn; return; } const r = rip[T.next]; if (r.turn) T.base++; T.next = (T.next + 1) % 8; Object.assign(r, { x, y, t: S.t, p, turn }); };
    T.step = () => { for (const r of rip) if (r.p && S.t - r.t > 6) { if (r.turn) T.base++; r.p = r.turn = 0; } };
    T.lift = (x, y) => { const R = T.R, t = S.t; let u = (Math.sin(x / R * 0.42 - t * 0.85 - y / R * 0.55) + 0.55 * Math.sin(x / R * 0.23 + t * 0.52 - y / R * 0.9)) * T.amp; for (const r of rip) if (r.p) { const age = t - r.t, d = (Math.hypot(x - r.x, (y - r.y) * 1.5) - age * T.V) / (R * 1.35); u += r.p * 0.8 * Math.exp(-d * d) * Math.exp(-age * 1.15); } return u * R; };
    T.send = (gl, u) => { rip.forEach((r, i) => { flatR.set([r.x, r.y, r.t, r.p], i * 4); flatT[i] = r.turn; }); gl.uniform4fv(u.uRip, flatR); gl.uniform1fv(u.uTurn, flatT); gl.uniform1f(u.uT, S.t); gl.uniform1f(u.uR, T.R); gl.uniform1f(u.uV, T.V); gl.uniform1f(u.uAmp, T.amp); gl.uniform3fv(u.uPoint, T.point); gl.uniform3fv(u.uLuck, T.luck); gl.uniform1f(u.uBase, T.base % 2); };
    T.pinkNow = () => (T.base + rip.reduce((n, r) => n + r.turn, 0)) % 2;
    return T;
  }

  /* Phones with a motion sensor lean the scene. Silent where the browser or the frame does not allow it. */
  const hand = { x: 0, y: 0, on: false, home: null, shake: 0 };
  if (matchMedia('(pointer: coarse)').matches && !(window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission)) {
    addEventListener('deviceorientation', e => { if (e.gamma === null || still()) return; const g = clamp(e.gamma, -45, 45), b = clamp(e.beta, 0, 90); hand.home ??= [g, b]; hand.home[0] += (g - hand.home[0]) * 0.004; hand.home[1] += (b - hand.home[1]) * 0.004; hand.x = clamp((g - hand.home[0]) / 24, -1, 1); hand.y = clamp((b - hand.home[1]) / 24, -1, 1); hand.on = true; });
  }

  // Drag sideways to turn, let go to spin on; never holds the page
  function spin(el, { limit = 0, back = 0, onTap, onMove } = {}) {
    const s = { a: 0, v: 0, held: null, moved: 0 }; el.style.touchAction = 'pan-y pinch-zoom';
    el.addEventListener('pointerdown', e => { if (!e.isPrimary) return; s.held = [e.clientX, e.timeStamp, s.a]; s.moved = 0; el.setPointerCapture?.(e.pointerId); });
    el.addEventListener('pointermove', e => { if (!s.held) return; const dx = e.clientX - s.held[0]; s.moved = Math.max(s.moved, Math.abs(dx)); const now = s.held[2] + dx * 0.0085, dt = Math.max(8, e.timeStamp - s.held[1]); s.v = lerp(s.v, (now - s.a) / dt * 1000, 0.5); s.a = limit ? clamp(now, -limit, limit) : now; s.held[1] = e.timeStamp; if (still()) onMove(); });
    el.addEventListener('pointerup', e => { if (!s.held) return; if (e.timeStamp - s.held[1] > 90) s.v = 0; if (s.moved < 7) onTap?.(e); s.held = null; }); el.addEventListener('pointercancel', () => { s.held = null; });
    s.step = dt => { if (s.held) return; s.a += s.v * dt; s.v *= Math.exp(-dt * 1.5); if (back) { s.v += -s.a * back * dt; s.v *= Math.exp(-dt * 2); } if (limit) s.a = clamp(s.a, -limit, limit); };
    return s;
  }

  const DROPS = () => ({ list: [], add(x, y, z, n, power, r) { if (still()) return; for (let i = 0; i < n; i++) { const a = Math.random() * 2 * PI, s = power * (0.35 + Math.random() * 0.65); this.list.push({ x, y, z, vx: Math.cos(a) * s * 0.55, vy: s * (0.8 + Math.random() * 0.6), vz: Math.sin(a) * s * 0.4, r: r * (0.35 + Math.random() * 0.65), k: 1 + Math.floor(Math.random() * 3), age: 0 }); } if (this.list.length > 90) this.list.splice(0, this.list.length - 90); },
    step(dt, g) { for (const d of this.list) { d.age += dt; d.vy -= g * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; } this.list = this.list.filter(d => d.age < 1.5); }, put(out) { for (const d of this.list) out.push(d.x, d.y, d.z, d.r * clamp((1.5 - d.age) * 3, 0, 1), 1, 0, d.k, 1, 0, 0, 0, 0); } });

  /* First screen ------------------------------------------------------------ */
  Zui.solidHero = box => {
    const canvas = box.querySelector('.solid'), giant = box.querySelector('.giant'), grab = box.querySelector('.grab'), word = giant.dataset.word || 'Zuinami';
    let roof = 0, tide, tiles, count = 0, balls, glyphs, letters, drops, size = 0, line = 0, D = 0, M = null, yaw = 0, pitch = 0, aim = { x: 0, y: 0 }, ids = [], zWord = 0, bubbles = [], main, water = 0, grabbed = 60;
    const off = new AbortController(), signal = off.signal, hint = box.querySelector('.hint');
    const S = stage(canvas, (S, t, dt) => {
      const { gl, W, H } = S; if (S.resized || !tide) { S.resized = false; lay(S); }
      const come = still() ? 1 : 1 - (1 - clamp(t / 1.5, 0, 1)) ** 4, gone = still() ? 0 : clamp(scrollY / H, 0, 1);
      water = line + gone * H * 0.34 - (1 - come) * H * 0.5;
      tide.step(); if (tide.luck[2] < 1) tide.luck[2] = Math.min(1, tide.luck[2] + dt * 1.6); tide.point[2] += ((aim.on ? 1 : 0) - tide.point[2]) * follow(dt, 0.35);
      const wx = hand.on ? hand.x : aim.x + (still() ? 0 : Math.sin(t * 0.31) * 0.28), wy = hand.on ? hand.y : aim.y; yaw += (wx * (W < 700 ? 0.17 : 0.085) + turn.a - yaw) * follow(dt || 1, 0.22); pitch += (0.13 + wy * 0.07 + gone * 0.5 - pitch) * follow(dt || 1, 0.25); turn.step(dt);
      M = camera(W, H, D, yaw, pitch, line - tide.R, 0);

      let u = S.use('tile'); gl.uniformMatrix4fv(u.uM, false, M); gl.uniform1f(u.uLine, water); tide.send(gl, u); tiles.draw(count);

      u = S.use('word'); gl.uniformMatrix4fv(u.uM, false, M);
      letters.forEach((l, i) => {
        const up = tide.lift(l.x, 0), slope = (tide.lift(l.x + size * 0.2, 0) - tide.lift(l.x - size * 0.2, 0)) / (size * 0.4), k = still() ? 1 : clamp((t - 0.6 - i * 0.09) / 1.25, 0, 1), rise = 1 - (1 - k) ** 3;
        if (dt) { l.vy -= (l.y * 70 + l.vy * 5.5) * dt; l.y += l.vy * dt; const rest = Math.round(l.a / (2 * PI)) * 2 * PI; l.w += ((rest - l.a) * 16 - l.w * 2.1) * dt; l.a += l.w * dt; if (l.air && l.y <= 0) { l.air = false; tide.add(l.x, -tide.R * 0.4, 0.75); drops.add(l.x, water, tide.R * 0.4, 9, size * 1.9 + 160, tide.R * 0.13); } }
        l.cy = water - size * 0.1 + up * 0.75 + l.y - (1 - rise) * (size * 1.3 + H * 0.2); const f = size * l.g.unit;
        gl.uniformMatrix4fv(u.uO, false, place(l.x, l.cy, zWord, f, l.a + (1 - rise) * 1.6, slope * 0.16, -l.y / size * 0.25)); l.g.draw();
      });

      drops.step(dt, 1500); const out = []; for (const b of bubbles) { float(b, water, dt, S); if (b.r > 0.5) out.push(b.x, b.y, b.z, b.r, 1 - b.squash, 0, 0, 1, b.lean, 0, b.phase, 0); } drops.put(out); bubbles = bubbles.filter(b => !b.gone);
      balls.fill(out); u = S.use('ball'); gl.uniformMatrix4fv(u.uM, false, M); balls.draw(out.length / 12);
      const c = project(M, main.x, main.y, main.z, W, H); grab.style.transform = `translate(${(c[0] - grabbed / 2).toFixed(1)}px, ${(c[1] - grabbed / 2).toFixed(1)}px)`;
    });
    if (!S) return null;
    S.fresh = () => { tiles = balls = glyphs = null; }; S.end = () => off.abort();
    drops = DROPS(); const turn = { a: 0, v: 0, held: false, step(dt) { if (this.held || !dt) return; this.v += (-this.a * 26 - this.v * 5) * dt; this.a += this.v * dt; } };
    const home = W => W * (W < 700 ? 0.18 : 0.29);
    const newBall = (x, y, r, m) => ({ x, y, z: 0, vx: 0, vy: 0, r, full: r, lean: 0, lv: 0, phase: 0.6, squash: 0, wet: false, home: x, main: m, held: null, age: 0 });

    function lay({ W, H, gl }) {
      tide ??= tides(S); tide.R = clamp(Math.min(W / 8, H / 7), 44, 92); tide.V = Math.max(430, W * 0.5); const R = tide.R; D = Math.max(H, W * 0.55) * 1.55;
      const words = box.querySelector('.hero-in'), top = roof = words ? words.offsetTop + words.offsetHeight : H * 0.3, wide = [...word].reduce((s, c) => s + Zui.LETTERS.meta[c].w - 0.035, 0.035);
      line = H / 2 - (H - Math.max(H * (W < 700 ? 0.34 : 0.26), R * 2.4)); size = Math.max(56, Math.min(W < 700 ? (W - 36) / wide * 0.97 : (W - 64) / wide / 1.055, H * 0.44, 400, (H / 2 - top - 20 - line) / 0.68));
      zWord = -(size * 0.118 + R * 0.24); const behind = -(size * 0.25 + R * 0.6);
      glyphs ??= S.letters(); let x = -wide * size / 2; const was = letters; letters = [...word].map((c, i) => { const g = glyphs[c], l = Object.assign(was?.[i] || { y: 0, vy: 0, a: 0, w: 0, air: false }, { g, x: x + g.w * size / 2, half: g.w * size / 2 }); x += (g.w - 0.035) * size; return l; });
      // Front rows first, so hidden pixels are skipped
      const data = []; ids = []; const cols = Math.ceil(W * 0.72 / R) + 1, rows = Math.ceil((H * 0.62 + line) / (R * 0.5)) + 3; let id = 1;
      for (let i = rows; i >= -3; i--) for (let j = -Math.ceil(cols / 2) - 1; j <= Math.ceil(cols / 2); j++) { const px = j * 2 * R + (i & 1 ? R : 0) + R, py = i < 0 ? R * 0.1 - i * R * 0.42 - R : -R - i * R * 0.5, pz = i < 0 ? behind + (i + 1) * R * 0.34 : i * R * 0.34; data.push(px, py, pz, 1, i < 0 ? [0.72, 0.5, 0.32][-i - 1] : i ? 1 : 0.92, id, 0, 0); if (i === 1 || i === 2) if (Math.abs(px) < W * 0.4) ids.push({ id, x: px, y: py, z: pz }); id++; }
      tiles ??= S.mesh(disc(W < 700 ? 32 : 44), true, [2, 3]); balls ??= S.mesh(globe(), false, [2, 3, 4]); tiles.fill(new Float32Array(data)); count = data.length / 8;
      const r = clamp(R * 0.66, 32, 52), hx = home(W); if (!main) { main = newBall(hx, line, r, true); bubbles = [main]; } main.r = main.full = r; main.home = hx; main.z = R * 1.05; grabbed = Math.max(r * 2.3, 60); grab.style.width = grab.style.height = `${grabbed}px`;
      // The odd-coloured scale never hides under the hint
      if (hint?.offsetWidth) { const free = ids.filter(o => !(Math.abs(o.x) < hint.offsetWidth / 2 + R * 0.75 && H / 2 - (line + o.y - R * 0.5) > hint.offsetTop - 12)); if (free.some(o => Math.abs(o.x - hx) > R * 1.5)) ids = free; }
      const far = ids.filter(o => Math.abs(o.x - hx) > R * 1.5); if (!ids.some(o => o.id === tide.luck[1])) { const p = far[Math.floor(far.length * 0.3)] || ids[0]; tide.luck = [-1, p.id, 1]; }
    }
    const level = (b, water) => water - tide.R * 0.92 + tide.lift(b.x, -tide.R * 1.4) + b.full * 0.36;
    function float(b, water, dt, S) {
      b.z = tide.R * 1.05; b.age += dt; const y = level(b, water); if (!dt && !b.held && (still() || !b.age)) { b.x = b.home; b.y = y; b.wet = true; return; }
      if (b.pop) { b.r = Math.max(0, b.r - b.full * dt * 9); if (b.r <= 0) b.gone = true; return; }
      b.r = b.full * (b.main ? 1 : ease(clamp(b.age * 5, 0, 1))); const vx = b.vx;
      if (!b.held && dt) {
        const wet = b.y < y + 2; if (wet) { b.vy += (y - b.y) * 95 * dt; b.vy *= Math.exp(-dt * 4.2); b.vx *= Math.exp(-dt * 1.3); b.vx += clamp(b.home - b.x, -60, 60) * 0.5 * dt; } else b.vy -= 1900 * dt;
        if (wet && !b.wet && b.vy < -150) { const p = clamp(-b.vy / 900, 0.3, 1.6) * b.full / main.full; tide.add(b.x, -tide.R, p); drops.add(b.x, y, b.z, Math.round(5 + p * 9), 190 + p * 260, tide.R * 0.13); b.squash = 0.2; }
        b.wet = wet; b.x += b.vx * dt; b.y += b.vy * dt; const wall = S.W / 2 - b.full; if (Math.abs(b.x) > wall) { b.x = Math.sign(b.x) * wall; b.vx *= -0.75; } if (b.y > S.H / 2 - b.full - 4) { b.y = S.H / 2 - b.full - 4; b.vy = -Math.abs(b.vy) * 0.6; }
        for (const o of bubbles) if (o !== b && !o.pop) { const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy) || 1, gap = b.full + o.full - d; if (gap > 0) { const f = gap * 26 * dt; b.vx += dx / d * f * 8; b.vy += dy / d * f * 4; } }
      }
      b.squash *= Math.exp(-dt * 6); b.lv += (-(b.lean) * 90 - b.lv * 3.4 + (b.vx - vx) * 0.12 / Math.max(dt, 0.008) * 0.12) * dt; b.lean = clamp(b.lean + b.lv * dt, -0.7, 0.7); b.phase += (0.5 + b.vx / b.full * 0.9) * dt;
    }

    /* Hands */
    const at = e => { const q = canvas.getBoundingClientRect(); return [e.clientX - q.left - S.W / 2, S.H / 2 - (e.clientY - q.top)]; };
    const hitLetter = (e, pad = 0) => { if (!M) return null; const q = canvas.getBoundingClientRect(), x = e.clientX - q.left, y = e.clientY - q.top; return letters.find((l, i) => { const a = project(M, l.x - l.half - pad, l.cy, zWord, S.W, S.H), b = project(M, l.x + l.half + pad, l.cy + size * ('Zi04'.includes(word[i]) ? 0.74 : 0.55), zWord, S.W, S.H); return x > a[0] && x < b[0] && y < a[1] && y > b[1]; }); };
    const hop = (l, dir = 1) => { if (still()) return; l.vy = size * 1.9 + 180; l.w += dir * 13.5; l.air = true; tide.add(l.x, 0, 0.4); };
    const hitTile = e => { const q = canvas.getBoundingClientRect(), x = e.clientX - q.left, y = e.clientY - q.top; const o = ids.find(o => o.id === tide.luck[1]); if (!o) return false; const p = project(M, o.x, water + o.y + tide.lift(o.x, o.y) + tide.R * 0.45, o.z, S.W, S.H); return Math.hypot(x - p[0], (y - p[1]) * 1.25) < tide.R * 0.95; };
    let press = null, over = null;
    box.style.touchAction = 'pan-y pinch-zoom';
    box.addEventListener('pointerdown', e => { if (!e.isPrimary || e.target.closest('a, button')) return; press = { x: e.clientX, y: e.clientY, a: turn.a, l: hitLetter(e), far: 0 }; }, { signal });
    addEventListener('pointermove', e => {
      if (!S.seen && !press) return;
      if (e.pointerType === 'mouse' && S.W) { const [x, y] = at(e); aim.x = clamp(x / S.W * 2, -1, 1); aim.y = clamp(-y / S.H, -1, 1); aim.on = y < water && y > -S.H / 2; tide?.point.splice(0, 2, x, y - water); const l = aim.on || press ? null : hitLetter(e); if (l && l !== over && Math.abs(e.movementX) > 1) { l.w += clamp(e.movementX * 0.55, -9, 9); l.vy += size * 0.35; } over = l; }
      if (!press) return; const dx = e.clientX - press.x; press.far = Math.max(press.far, Math.abs(dx), Math.abs(e.clientY - press.y)); if (press.far < 7) return;
      turn.held = true; turn.a = clamp(press.a + dx * 0.0016, -0.42, 0.42); turn.v = 0; if (e.pointerType !== 'mouse') { const l = hitLetter(e); if (l && l !== over) { l.w += Math.sign(dx) * 9; l.vy += size * 0.8; } over = l; }
    }, { passive: true, signal });
    const release = e => {
      if (!press) return; const p = press; press = null; turn.held = false; if (e.type === 'pointercancel' || p.far >= 7) return; const [x, y] = at(e);
      if (p.l) return hop(p.l, e.clientX < project(M, p.l.x, p.l.cy, zWord, S.W, S.H)[0] ? 1 : -1);
      if (hitTile(e)) { const o = ids.find(o => o.id === tide.luck[1]), next = ids.filter(n => n !== o && Math.abs(n.x - main.home) > tide.R * 1.4), n = next[Math.floor(Math.random() * next.length)]; tide.add(o.x, o.y, 1.35, 1); drops.add(o.x, water + o.y + tide.R * 0.7, o.z + 10, 22, 420, tide.R * 0.16); if (n) tide.luck = [o.id, n.id, still() ? 1 : 0]; S.wake(); return; }
      const pop = bubbles.find(b => !b.main && !b.pop && Math.hypot(b.x - x, b.y - y) < b.full * 1.5); if (pop) { pop.pop = true; drops.add(pop.x, pop.y, pop.z, 12, 240, tide.R * 0.12); return; }
      if (y > water - tide.R * 0.2) { if (still()) return; const small = bubbles.filter(b => !b.main && !b.pop); if (small.length >= 6) { small[0].pop = true; drops.add(small[0].x, small[0].y, small[0].z, 8, 200, tide.R * 0.1); } bubbles.push(newBall(clamp(x, -S.W / 2 + 30, S.W / 2 - 30), y, main.full * (0.42 + Math.random() * 0.3))); return; }
      tide.add(x, y - water, 0.9); drops.add(x, y, tide.R * 2, 6, 210, tide.R * 0.11); S.wake();
    };
    addEventListener('pointerup', release, { signal }); addEventListener('pointercancel', release, { signal }); box.addEventListener('pointerleave', () => { aim.on = false; }, { signal });
    // The bubble: hold for a moment to pick it up, so a swipe that starts on it still scrolls the page
    let armed = false, timer = 0, trail = [], far = 0, from = null;
    const take = e => { const [x, y] = at(e); main.held = [x - main.x, y - main.y]; main.vx = main.vy = 0; trail = [[e.timeStamp, x, y]]; };
    const on = (type, f, more) => grab.addEventListener(type, f, { signal, ...more });
    on('pointerdown', e => { if (!e.isPrimary) return; from = [e.clientX, e.clientY]; far = 0; if (e.pointerType === 'mouse') { armed = true; grab.setPointerCapture(e.pointerId); take(e); } else timer = setTimeout(() => { armed = true; main.squash = 0.18; navigator.vibrate?.(12); take(e); }, 160); });
    on('touchmove', e => { if (armed) e.preventDefault(); }, { passive: false });
    on('contextmenu', e => e.preventDefault());
    on('pointermove', e => { if (from) far = Math.max(far, Math.hypot(e.clientX - from[0], e.clientY - from[1])); if (!armed) { if (far > 9) clearTimeout(timer); return; } const [x, y] = at(e); const nx = clamp(x - main.held[0], -S.W / 2 + main.full, S.W / 2 - main.full); main.vx = (nx - main.x) * 20; main.x = nx; main.y = clamp(y - main.held[1], -S.H / 2 + main.full, S.H / 2 - main.full); trail.push([e.timeStamp, x, y]); if (trail.length > 40) trail.shift(); if (still()) S.wake(); });
    const drop = e => { clearTimeout(timer); if (!armed) return; armed = false; main.held = null; const [x, y] = at(e), a = trail.find(q => e.timeStamp - q[0] < 90) || [e.timeStamp, x, y], s = Math.max(0.016, (e.timeStamp - a[0]) / 1000); main.vx = clamp((x - a[1]) / s, -1900, 1900); main.vy = clamp((y - a[2]) / s, -1900, 1900); main.wet = false; };
    on('pointerup', drop); on('pointercancel', () => { clearTimeout(timer); armed = false; main.held = null; main.vx = main.vy = 0; });
    on('click', e => { if (e.detail && far > 8) return; if (still()) { tide.add(0, 0, 1, 1); S.wake(); return; } main.vy = Math.sqrt(3800 * clamp(S.H / 2 - roof - main.y - main.full, 60, 290)); main.vx = main.x > 0 ? -330 : 330; main.wet = false; main.y += 6; S.wake(); });
    // Typing the name plays it
    addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || scrollY > innerHeight * 0.6 || /input|textarea/i.test(e.target.tagName)) return; const all = letters.filter((l, i) => word[i].toLowerCase() === e.key.toLowerCase()); all.sort((a, b) => a.a - b.a).slice(0, 1).forEach(l => hop(l)); }, { signal });
    if (box.querySelector('.hero-in')) new ResizeObserver(() => { S.resized = true; S.paint(0); }).observe(box.querySelector('.hero-in'));
    S.paint(0); S.wake(); return S;
  };

  /* Bubble to wave ------------------------------------------------------------ */
  Zui.solidMake = (canvas, state) => {
    let balls, thin, D; const turn = spin(canvas, { limit: 0.6, back: 9, onMove: () => S.wake() });
    const S = stage(canvas, (S, t, dt) => {
      const { gl, W, H } = S; balls ??= S.mesh(globe(26, 18), false, [2, 3, 4]); thin ??= S.mesh(globe(16, 14), false, [2, 3, 4]); state.step(dt, t); turn.step(dt); D = Math.max(W, H) * 1.7;
      const p = state.p, spread = ease(clamp(p / 0.4, 0, 1)), join = ease(clamp((p - 0.36) / 0.64, 0, 1)), n = W < 700 ? 4 : 7, m = 8, end = W < 700 ? Math.min(W / 7.4, H * 0.13) : Math.min(W / 13, H * 0.15), R = lerp(Math.min(H, W) * 0.27, end, ease(clamp(p / 0.55, 0, 1))), sx = R * lerp(2.3, 2, join), sy = R * lerp(2.3, 0.5, join), out = [], most = Math.hypot(m, n) / 1.3;
      const M = camera(W, H, D, turn.a * 0.6 + (still() ? 0 : Math.sin(t * 0.4) * 0.1) - 0.1 * join, 0.1 + 0.24 * join, 0, 0), lift = H * lerp(0.07, 0.05, join);
      for (let i = m; i >= -m; i--) for (let j = -n; j <= n; j++) {
        const far = Math.hypot(i, j) / 1.3, show = i || j ? ease(clamp(spread * (most + 1) - far, 0, 1)) : 1; if (show < 0.02) continue; const x = j * sx + (i & 1 ? R * join : 0), y = -i * sy, w = Math.sin(x / R * 0.42 - t * 1.1 + i * 0.4) * 0.14 * R;
        if (Math.abs(x) > W * 0.58 + R || Math.abs(y + lift) > H * 0.62 + R) continue;
        out.push(x, y + lift + w * lerp(0.5, 1, join), i * R * 0.3 * join, R * show * lerp(0.97, 1, join), lerp(1, 0.13, ease(clamp((join - 0.1) / 0.6, 0, 1))), clamp((join - 0.05) / 0.5, 0, 1), 0, 1, Math.sin(t * 1.4 + j + i) * 0.1, 0, t * 0.7 + i + j * 0.6, 0);
      }
      const mesh = join > 0.6 ? thin : balls, u = S.use('ball'); mesh.fill(out); gl.uniformMatrix4fv(u.uM, false, M); mesh.draw(out.length / 12);
    }, { ground: 'mist' });
    if (S) S.fresh = () => { balls = thin = null; }; S?.paint(0); return S;
  };

  /* The mark, in the round ------------------------------------------------------ */
  Zui.solidMark = canvas => {
    let balls, tiles, tide, n = 16, squash = 0, sv = 0, lean = 0, lv = 0, pv = 0; const drops = DROPS();
    const turn = spin(canvas, { onMove: () => S.wake(), onTap: () => { if (still()) { tide.add(0, 0, 1, 1); S.wake(); return; } sv += 7; turn.v += 4.5; tide.add(0, 0, 0.9, 1); drops.add(0, S.H * 0.16, 0, 20, 420, S.H * 0.02); } });
    const S = stage(canvas, (S, t, dt) => {
      const { gl, W, H } = S, r = Math.min(W * 0.265, H * 0.235), D = H * 2.1, up = H * 0.085; tide ??= tides(S); tide.R = r * 0.42; tide.V = 260; tide.amp = 0.12; tide.step();
      balls ??= S.mesh(globe(44, 30), false, [2, 3, 4]); tiles ??= S.mesh(disc(36), true, [2, 3]); if (dt) { turn.v += (0.45 - turn.v) * follow(dt, 2.6) * (turn.held ? 0 : 1); turn.step(dt); sv += (-squash * 130 - sv * 6) * dt; squash += sv * dt; const acc = (turn.v - pv) / dt; pv = turn.v; lv += (-lean * 70 - lv * 2.6 + clamp(acc, -40, 40) * 0.16) * dt; lean = clamp(lean + lv * dt, -0.6, 0.6); }
      const M = camera(W, H, D, clamp(hand.x * 0.2, -0.2, 0.2), 0.3 + hand.y * 0.1, 0, 0), ring = [];
      for (const [k, rad, y, amount] of [[0, 1.42, -0.62, n], [1, 1.72, -0.86, n + 3]]) for (let i = 0; i < amount; i++) { const a = i / amount * 2 * PI + turn.a * (k ? -0.55 : 0.8); ring.push(Math.sin(a) * r * rad, y * r + up, Math.cos(a) * r * rad, 1, k ? 1 : 0.9, 0, a, 0); }
      tiles.fill(ring); let u = S.use('cup'); gl.uniform1f(u.uFloor, up - r * 0.86); gl.uniformMatrix4fv(u.uM, false, M); gl.uniform1f(u.uLine, 0); tide.send(gl, u); tiles.draw(ring.length / 8);
      const bob = still() ? 0 : Math.sin(t * 1.1) * r * 0.05, out = [0, up + r * 0.2 + bob + squash * r * 0.4, 0, r * (1 - squash * 0.12), 1, 0, 0, 1, lean, lean * 0.5, turn.a * 4, 0];
      for (const [a0, rad, y, s] of [[0.7, 1.26, 0.72, 0.075], [3.6, 1.22, -0.18, 0.056]]) { const a = a0 + turn.a * 1.25; out.push(Math.sin(a) * r * rad, up + r * (0.2 + y) + bob, Math.cos(a) * r * rad, r * s * 1.25, 1, 0, 2, 1, 0, 0, 0, 0); }
      drops.step(dt, 1100); drops.put(out); balls.fill(out); u = S.use('ball'); gl.uniformMatrix4fv(u.uM, false, M); balls.draw(out.length / 12);
    });
    if (S) S.fresh = () => { balls = tiles = null; }; S?.paint(0); return S;
  };
}
