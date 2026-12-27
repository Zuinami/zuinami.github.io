/* The wave scale: the round bubble of the Zuinami mark, overlapped until it becomes the seigaiha pattern.
   Everything that moves on the site is drawn from this one shape. No libraries. */
const Zui = (() => {
  const root = document.documentElement;
  const still = () => root.hasAttribute('data-still'); // set in motion.js
  const dark = () => root.dataset.theme === 'dark';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = t => t * t * (3 - 2 * t);
  const follow = (dt, lag) => 1 - Math.exp(-dt / lag); // same speed on 60 and 144 Hz screens

  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, k) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], k))).join(' ')})`; };
  const density = () => Math.min(devicePixelRatio || 1, 1.6); // sharp enough for flat rings, a third lighter to paint
  const PAPER = () => dark() ? '#121317' : '#ffffff';
  const TONES = { sky: ['#8fd3f7', '#4b97c0'], pink: ['#ffb6d3', '#c9769a'], calm: ['#ccd9e3', '#4c5966'] };

  // One scale is drawn once per size, tone and depth, then stamped
  const stamps = new Map();
  function stamp(R, tone, depth, paper = PAPER(), night = dark()) {
    const dpr = density(), key = [Math.round(R * 4), tone, depth, paper, dpr].join();
    let c = stamps.get(key); if (c) return c;
    if (stamps.size > 160) stamps.clear();
    const main = mix(paper, TONES[tone][+night], [0.3, 0.52, 0.76, 1][depth]), tint = mix(paper, TONES[tone][+night], [0.05, 0.08, 0.12, 0.17][depth]);
    const S = Math.ceil(R * dpr) + 2, g = (c = document.createElement('canvas')).getContext('2d'); c.width = c.height = S * 2;
    [[1, paper], [0.955, main], [0.8, tint], [0.68, main], [0.53, tint], [0.38, main], [0.22, tint]].forEach(([r, fill]) => { g.fillStyle = fill; g.beginPath(); g.arc(S, S, R * dpr * r, 0, 7); g.fill(); });
    c.span = S * 2 / dpr; stamps.set(key, c); return c;
  }
  const put = (ctx, c, x, y, k = 1) => ctx.drawImage(c, x - c.span * k / 2, y - c.span * k / 2, c.span * k, c.span * k);

  // The logo's bubble
  const art = new Image(); art.src = new URL('img/bubble.svg', document.currentScript.src);
  function bubble(ctx, x, y, r, turn = 0, alpha = 1) {
    if (!art.complete || !art.naturalWidth) return;
    const s = r * 400 / 170; // the drawing holds a 170 radius bubble in a 400 box
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(turn); ctx.drawImage(art, -s / 2, -s / 2, s, s); ctx.restore();
  }

  // Draws only while on screen. Time stops off screen, so nothing jumps on the way back.
  const drawn = new Set();
  function view(canvases, frame) {
    const list = [].concat(canvases), first = list[0], ctx = list.map(c => c.getContext('2d'));
    let id = 0, last = 0, t = 0, w = 0, h = 0, seen = false;
    const paint = dt => { ctx.forEach(c => c.clearRect(0, 0, w, h)); if (w && h) frame(ctx, w, h, t, dt); };
    const tick = ms => { const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0; last = ms; t += dt; paint(dt); id = seen && !still() ? requestAnimationFrame(tick) : 0; };
    const wake = () => { if (still()) { t = 2; paint(0); } else if (seen && !id) { last = 0; id = requestAnimationFrame(tick); } };
    new ResizeObserver(() => { const r = density(); w = first.clientWidth; h = first.clientHeight; list.forEach((c, i) => { c.width = Math.round(w * r); c.height = Math.round(h * r); ctx[i].setTransform(r, 0, 0, r, 0, 0); }); paint(0); wake(); }).observe(first);
    new IntersectionObserver(list => { seen = list.at(-1).isIntersecting; wake(); }, { rootMargin: '-90px 0px 0px 0px' }).observe(first);
    drawn.add(() => { paint(0); wake(); }); art.addEventListener('load', wake); return wake;
  }
  const redraw = () => drawn.forEach(f => f()), onchange = f => drawn.add(f);
  if (document.fonts) document.fonts.ready.then(redraw);
  new MutationObserver(redraw).observe(root, { attributeFilter: ['data-theme', 'data-still'] });

  /* A sea: rows of scales with a slow swell, ripples, and a colour that travels with a ripple */
  function sea({ swell = 0.16, pace = 1, tone = 'sky' } = {}) {
    let R = 50, base = tone, ripples = [], point = null, near = 0;
    const self = {
      get R() { return R; }, set swell(v) { swell = v; }, set R(v) { R = v; }, get tone() { return base; }, point: p => { point = p || point; self.over = !!p; }, over: false,
      lift(x, y, t) {
        let up = (Math.sin(x / R * 0.42 - t * 0.85 * pace + y / R * 0.55) + 0.55 * Math.sin(x / R * 0.23 + t * 0.52 * pace + y / R * 0.9)) * swell * R;
        if (point && near > 0.01) up += near * R * 0.42 * Math.exp(-(((x - point.x) / (R * 1.9)) ** 2) - ((y - point.y) / (R * 1.9)) ** 2);
        for (const r of ripples) { const d = Math.hypot(x - r.x, (y - r.y) * 1.5), age = t - r.t; up += r.power * R * 0.8 * Math.exp(-(((d - age * 430) / (R * 1.35)) ** 2)) * Math.exp(-age * 1.15); }
        return up;
      },
      toneAt(x, y, t) { let c = base; for (const r of ripples) if (r.tone && Math.hypot(x - r.x, (y - r.y) * 1.5) < (t - r.t) * 430) c = r.tone; return c; },
      ripple(x, y, t, power = 1, turn = null) {
        if (still()) { if (turn) base = turn; return; }
        if (ripples.length > 7) { const old = ripples.shift(); if (old.tone) base = old.tone; }
        ripples.push({ x, y, t, power, tone: turn });
      },
      step(t, dt) {
        if (still()) { base = self.final(); ripples = []; return; }
        near += ((self.over ? 1 : 0) - near) * follow(dt, 0.35);
        while (ripples.length && t - ripples[0].t > 5) { const old = ripples.shift(); if (old.tone) base = old.tone; }
      },
      final: () => ripples.reduce((c, r) => r.tone || c, base),
      // Row i sits half a scale lower than row i - 1 and is shifted by one radius
      row(ctx, i, w, top, t, depth, mark) {
        const y = top + R + i * R * 0.5, shift = i % 2 ? R : 0, n = Math.ceil(w / (2 * R)) + 1, x0 = w / 2 - Math.ceil(n / 2) * 2 * R + shift;
        for (let j = 0; j <= n + 1; j++) {
          const x = x0 + j * 2 * R; if (x < -R || x > w + R) continue;
          let c = self.toneAt(x, y, t); if (mark && mark.i === i && mark.j === j) c = c === 'sky' ? 'pink' : 'sky';
          put(ctx, stamp(R, c, depth), x, y - self.lift(x, y, t));
        }
      },
      // Which scale is on top at this point
      hit(px, py, w, top, t, rows) {
        for (let i = rows - 1; i >= 0; i--) {
          const y = top + R + i * R * 0.5, shift = i % 2 ? R : 0, n = Math.ceil(w / (2 * R)) + 1, x0 = w / 2 - Math.ceil(n / 2) * 2 * R + shift, j = Math.round((px - x0) / (2 * R)), x = x0 + j * 2 * R;
          if (Math.hypot(px - x, py - (y - self.lift(x, y, t))) < R) return { i, j, x, y };
        }
        return null;
      },
    };
    return self;
  }

  /* The first screen, also used by the 404 page: name, two layers of sea, and the bubble */
  function hero(box) {
    const [back, front] = box.querySelectorAll('.sea'), giant = box.querySelector('.giant'), grab = box.querySelector('.grab');
    const text = giant.textContent; giant.textContent = '';
    const letters = [...text].map(c => { const s = document.createElement('span'); s.textContent = c; s.ariaHidden = 'true'; giant.append(s); return s; });
    const water = sea(), BACK = 3, jump = letters.map(() => ({ y: 0, v: 0 })); let roof = 0, W = 0, H = 0, now = 0, line = 0, rest = 0, sink = 0, mid = [], size = 0, rows = 0, mark = { i: 2, j: 1 };
    const b = { x: NaN, y: 0, vx: 0, vy: 0, a: 0, r: 34, held: null, wet: true, trail: [] };

    function lay() {
      water.R = clamp(Math.min(W / 8.2, H / 7), 42, 86);
      size = Math.min((W - 32) / (text.length > 4 ? 3.62 : 1.9), H * 0.46, 420);
      rest = line = H - Math.max(H * (W < 700 ? 0.32 : 0.235), water.R * 2.5); // where the front layer starts
      const words = box.querySelector('.hero-in'); size = Math.min(size, Math.max(56, (line - (roof = words.offsetTop + words.offsetHeight) - 14) / 0.64));
      giant.style.fontSize = `${size}px`; giant.style.bottom = `${H - line - size * 0.22}px`;
      rows = Math.ceil((H * 1.32 - line) / (water.R * 0.5)) + 2;
      const g = giant.getBoundingClientRect().left; mid = letters.map(s => { const k = s.style.transform; s.style.transform = ''; const q = s.getBoundingClientRect(); s.style.transform = k; return q.left - g + q.width / 2; });
      b.r = clamp(water.R * 0.62, 30, 46);
      place();
    }
    // The odd-coloured scale always sits where a finger can reach it
    function place(random) {
      const n = Math.ceil(W / (2 * water.R)) + 1, x0 = W / 2 - Math.ceil(n / 2) * 2 * water.R, ok = [];
      for (const i of [2, 3]) for (let j = 0; j <= n + 1; j++) { const x = x0 + (i % 2 ? water.R : 0) + j * 2 * water.R; if (x > water.R * 0.7 && x < W - water.R * 0.7 && Math.abs(x - home()) > water.R * 1.5 && !(mark.i === i && mark.j === j)) ok.push({ i, j }); }
      mark = ok[random ? Math.floor(Math.random() * ok.length) : Math.floor(ok.length * 0.3)] || mark;
    }
    const surface = (x, t) => line + water.R * 0.86 - water.lift(x, line + water.R * 1.5, t);
    const home = () => W * (W < 700 ? 0.68 : 0.79);

    function move(t, dt) {
      if (Number.isNaN(b.x)) { b.x = home(); b.y = surface(b.x, t) - b.r * 0.35; }
      if (!b.held && dt) {
        const level = surface(b.x, t) - b.r * 0.35, wet = b.y > level - 2;
        if (wet) { b.vy += (level - b.y) * 95 * dt; b.vy *= Math.exp(-dt * 4.2); b.vx *= Math.exp(-dt * 1.3); b.vx += clamp(home() - b.x, -60, 60) * 0.5 * dt; b.a += (Math.sin(t * 0.8) * 0.09 - b.a) * follow(dt, 0.5); }
        else { b.vy += 1900 * dt; b.a += b.vx / b.r * dt * 0.5; }
        if (wet && !b.wet && b.vy > 160) water.ripple(b.x, line + water.R, t, clamp(b.vy / 900, 0.35, 1.7));
        b.wet = wet; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < b.r || b.x > W - b.r) { b.x = clamp(b.x, b.r, W - b.r); b.vx *= -0.75; }
        if (b.y < b.r + 4) { b.y = b.r + 4; b.vy = Math.abs(b.vy) * 0.6; }
        if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * 0.4; }
        b.a = ((b.a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      } else if (!b.held) { b.x = home(); b.y = surface(b.x, t) - b.r * 0.35; }
      const d = Math.max(b.r * 2, 60);
      grab.style.width = grab.style.height = `${d}px`; grab.style.transform = `translate(${b.x - d / 2}px, ${b.y - d / 2}px)`;
    }

    const wake = view([back, front], ([rear, fore], w, h, t, dt) => {
      if (w !== W || h !== H) { W = w; H = h; b.x = NaN; lay(); }
      // The sea rises when the page opens, and climbs over the name as the page scrolls away
      const come = still() ? 1 : 1 - (1 - clamp(t / 1.3, 0, 1)) ** 4, gone = still() ? 0 : clamp(scrollY / H, 0, 1);
      sink = gone * H * 0.3; line = rest - sink + (1 - come) * H * 0.42;
      now = t; water.step(t, dt); move(t, dt);
      const behind = line - size * 0.26;
      for (let i = 0; i < BACK; i++) water.row(rear, i, w, behind + i * 2, t, i ? 1 : 0);
      rear.fillStyle = PAPER();
      letters.forEach((s, i) => { const q = jump[i]; q.v += (-q.y * 70 - q.v * 5.5) * dt; q.y += q.v * dt; const up = water.lift(mid[i], line, t), tilt = (water.lift(mid[i] + size * 0.2, line, t) - water.lift(mid[i] - size * 0.2, line, t)) / (size * 0.4); const late = still() ? 1 : 1 - (1 - clamp((t - 0.55 - i * 0.08) / 1.2, 0, 1)) ** 3; s.style.transform = `translateY(${((1 - late) * (H - rest + size) - jump[i].y - up * 0.75 - sink * 0.35).toFixed(2)}px) rotate(${(-tilt * 9).toFixed(2)}deg)`; });
      for (let i = 0; i < rows; i++) { water.row(fore, i, w, line, t, i < 1 ? 2 : 3, mark); if (i === 1) bubble(fore, b.x, b.y, b.r, b.a); }
    });

    const at = e => { const q = box.getBoundingClientRect(); return { x: e.clientX - q.left, y: e.clientY - q.top }; };
    box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const p = at(e); water.point(p.y > line - water.R ? p : null); } });
    box.addEventListener('pointerleave', () => water.point(null));
    box.addEventListener('click', e => {
      if (e.target.closest('a, button')) return;
      const p = at(e), i = letters.findIndex(s => { const q = s.getBoundingClientRect(); return e.clientX > q.left && e.clientX < q.right && e.clientY > q.top + size * 0.2 && e.clientY < q.bottom - size * 0.2; });
      if (i >= 0 && p.y < line + water.R * 0.2) { if (still()) return; jump[i].v = size * 2.6 + 90; water.ripple(p.x, line, now, 0.7); wake(); return; }
      if (p.y < line - water.R * 0.3) return;
      const s = water.hit(p.x, p.y, W, line, now, rows); if (!s) return;
      if (s.i === mark.i && s.j === mark.j) { water.ripple(s.x, s.y, now, 1.3, water.final() === 'sky' ? 'pink' : 'sky'); place(true); }
      else water.ripple(s.x, s.y, now, 0.85);
      wake();
    });
    // Touch: hold for a moment to pick it up, so a swipe that starts on the bubble still scrolls the page
    let timer = 0; const take = p => { b.held = { x: p.x - b.x, y: p.y - b.y }; b.vx = b.vy = 0; b.trail = [[performance.now(), p.x, p.y]]; };
    grab.addEventListener('touchmove', e => { if (b.held) e.preventDefault(); }, { passive: false }); grab.addEventListener('contextmenu', e => e.preventDefault());
    grab.addEventListener('pointerdown', e => { if (!e.isPrimary) return; const p = at(e); b.from = p; b.far = 0; if (e.pointerType === 'mouse') { grab.setPointerCapture(e.pointerId); take(p); } else timer = setTimeout(() => { navigator.vibrate?.(12); take(p); }, 160); });
    grab.addEventListener('pointermove', e => { if (!b.from) return; const p = at(e); b.far = Math.max(b.far, Math.hypot(p.x - b.from.x, p.y - b.from.y)); if (!b.held) { if (b.far > 9) clearTimeout(timer); return; } b.x = clamp(p.x - b.held.x, b.r, W - b.r); b.y = clamp(p.y - b.held.y, b.r, H - b.r); b.trail.push([e.timeStamp, p.x, p.y]); if (b.trail.length > 40) b.trail.shift(); if (still()) wake(); });
    const drop = e => {
      clearTimeout(timer); if (!b.held) return; b.held = null; const p = at(e), from = b.trail.find(q => e.timeStamp - q[0] < 90) || [e.timeStamp, p.x, p.y], span = Math.max(0.016, (e.timeStamp - from[0]) / 1000);
      b.vx = clamp((p.x - from[1]) / span, -1900, 1900); b.vy = clamp((p.y - from[2]) / span, -1900, 1900); b.wet = b.y > surface(b.x, now); wake();
    };
    grab.addEventListener('pointerup', drop); grab.addEventListener('pointercancel', () => { clearTimeout(timer); b.held = null; b.vx = b.vy = 0; wake(); });
    // A tap or the keyboard throws it too
    grab.addEventListener('click', e => { if (e.detail && b.far > 8) return; if (still()) { water.ripple(b.x, b.y, now, 1, water.final() === 'sky' ? 'pink' : 'sky'); wake(); return; } b.vy = -Math.sqrt(3800 * clamp(b.y - b.r - roof - 8, 60, 253)); b.vx = b.x > W / 2 ? -330 : 330; b.wet = false; b.y -= 6; wake(); });
    const words = box.querySelector('.hero-in'); if (words) new ResizeObserver(() => { if (W) { lay(); wake(); } }).observe(words);
    if (document.fonts) document.fonts.ready.then(() => { if (W) { lay(); wake(); } });
    return { water, wake };
  }

  return { clamp, lerp, ease, follow, still, dark, PAPER, stamp, put, bubble, view, sea, hero, redraw, onchange };
})();
