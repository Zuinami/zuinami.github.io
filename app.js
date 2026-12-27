{
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], root = document.documentElement;
  const { clamp, lerp, ease, still } = Zui;
  const keep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };

  /* Theme and language ------------------------------------------------ */
  const tint = () => { $('meta[name="theme-color"]').content = Zui.PAPER(); };
  new MutationObserver(tint).observe(root, { attributeFilter: ['data-theme'] }); tint();
  $('#theme').addEventListener('click', () => { const night = !Zui.dark(); wash('', () => { root.dataset.theme = night ? 'dark' : 'light'; keep('zui-theme', root.dataset.theme); }, night); });

  const texts = $$('[data-en]').map(el => ({ el, th: el.innerHTML, en: el.dataset.en })), labels = $$('[data-en-label]').map(el => ({ el, th: el.ariaLabel, en: el.dataset.enLabel }));
  function setLang(l) {
    root.lang = l; $$('[data-play][data-en]').forEach(el => delete el.dataset.cut); texts.forEach(t => { if (l === 'en') t.el.textContent = t.en; else t.el.innerHTML = t.th; }); labels.forEach(t => { t.el.ariaLabel = t[l]; });
    $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l)); keep('zui-lang', l); document.dispatchEvent(new Event('zui-lang'));
  }

  // Waves rise over the whole screen, the words change underneath, the waves sink
  const flood = $('#flood'), fc = $('#flood canvas'), fx = fc.getContext('2d'), hello = $('#flood p'); let busy = false, next = null;
  function wash(word, change, night = Zui.dark()) {
    if (busy) { next = [word, change, night]; return; } if (still()) return change();
    busy = true; hello.textContent = word; hello.style.opacity = 0; flood.classList.add('go');
    const d = Math.min(devicePixelRatio || 1, 1.6), W = innerWidth, H = innerHeight; fc.width = W * d; fc.height = H * d; fx.setTransform(d, 0, 0, d, 0, 0);
    const R = clamp(W / 7, 58, 120), rows = Math.ceil(H / (R * 0.5)) + 3, n = Math.ceil(W / (2 * R)) + 1, UP = 0.72, STAY = word ? 0.42 : 0.12, DOWN = 0.72; let from = 0, done = false;
    const tick = ms => {
      from ||= ms; const s = (ms - from) / 1000, out = s > UP + STAY; fx.clearRect(0, 0, W, H);
      const p = out ? 1 - clamp((s - UP - STAY) / DOWN, 0, 1) : clamp(s / UP, 0, 1);
      for (let i = 0; i < rows; i++) for (let j = 0; j <= n; j++) {
        const x = (j - 0.5) * 2 * R + (i % 2 ? R : 0), late = 0.05 * (0.5 + 0.5 * Math.sin(x / W * 6 + 0.6)) + 0.2 * i / rows, k = ease(clamp((p - late) / 0.75, 0, 1));
        Zui.put(fx, Zui.stamp(R, (i * 7 + j * 3) % 23 === 5 ? 'pink' : 'sky', 3, night ? '#121317' : '#ffffff', night), x, i * R * 0.5 - R * 0.6 + (1 - k) * (H + R * 2));
      }
      if (word) { const k = clamp((p - 0.8) / 0.2, 0, 1); hello.style.opacity = k; hello.style.scale = 0.86 + 0.14 * k; }
      if (!done && s > UP + 0.04) { done = true; change(); }
      if (s < UP + STAY + DOWN) requestAnimationFrame(tick); else { flood.classList.remove('go'); busy = false; if (next) { const n = next; next = null; wash(...n); } }
    };
    requestAnimationFrame(tick);
  }
  $$('[data-lang]').forEach(b => b.addEventListener('click', () => { const l = b.dataset.lang; if (l !== root.lang) wash(l === 'th' ? 'สวัสดี' : 'Hello', () => setLang(l)); }));

  // The footer switch says what it will do
  const flip = $('[data-motion=flip]'), label = () => { flip.textContent = still() ? (root.lang === 'en' ? 'Turn animations on' : 'เปิดแอนิเมชัน') : (root.lang === 'en' ? 'Turn animations off' : 'ปิดแอนิเมชัน'); };
  Zui.onchange(label); document.addEventListener('zui-lang', label); label();

  /* Menu --------------------------------------------------------------- */
  const menu = $('#menu'), burger = $('#burger'), open = v => { menu.classList.toggle('open', v); burger.setAttribute('aria-expanded', v); };
  menu.addEventListener('focusout', e => { if (e.relatedTarget && !menu.contains(e.relatedTarget) && e.relatedTarget !== burger) open(false); });
  burger.addEventListener('click', e => { const v = !menu.classList.contains('open'); open(v); if (v && !e.detail) menu.querySelector('a').focus(); });
  document.addEventListener('click', e => { if (!e.target.closest('#burger') && (e.target.closest('#menu a') || !e.target.closest('#menu'))) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('open')) { open(false); burger.focus(); } });
  // The water in the menu's logo rises with the reading position
  const tide = $('#tide'), moved = () => { root.classList.toggle('moved', scrollY > 24); const k = clamp(scrollY / Math.max(1, root.scrollHeight - innerHeight), 0, 1); tide.style.transform = `translate(${lerp(90, -130, k)}px, ${lerp(45, -45, k)}px)`; }; addEventListener('scroll', moved, { passive: true }); moved();

  /* 3D or flat. The flat sea steps in when the 3D files are late, refused, broken, or too slow for this device */
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.dataset.optional = ''; s.src = src; s.async = false; s.onload = ok; s.onerror = no; document.body.append(s); });
  const solid = root.hasAttribute('data-solid') ? Promise.all([load('letters.js'), load('solid.js')]) : Promise.reject(); solid.catch(() => {});
  const onNear = (el, f) => { const o = new IntersectionObserver(l => { if (l.at(-1).isIntersecting) { o.disconnect(); f(); } }, { rootMargin: '500px 0px' }); o.observe(el); };
  // A canvas that has held 3D cannot be drawn flat, so the flat version gets a fresh one
  const stand = (canvas, make, flat) => { let done = false; const swap = () => { if (done) return; done = true; const c = canvas.cloneNode(); canvas.replaceWith(c); flat(c); }; solid.then(() => { const s = make(canvas); if (!s) throw 0; s.onlost = swap; }).catch(swap); };
  {
    const box = $('#hero'); let flat = false; const swap = () => { if (flat) return; flat = true; box.classList.add('flat'); Zui.hero(box); };
    const late = setTimeout(swap, 3000); solid.then(() => { clearTimeout(late); if (flat) return; const s = Zui.solidHero(box); if (!s) throw 0; s.onlost = swap; }).catch(swap);
  }

  /* Words ---------------------------------------------------------------- */
  // Split into letters without breaking Thai vowels and tone marks; screen readers get the whole word
  const parts = w => Intl.Segmenter ? [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(w)].map(s => s.segment) : [w];
  const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)', SPRING = 'cubic-bezier(0.3, 1.5, 0.5, 1)';
  const PLAYS = {
    tidy: (i, n) => { const a = Math.sin(i * 12.9) * 1.3, b = Math.cos(i * 7.3); return [[{ transform: `translate(${a * 0.5}em, ${b * 0.55}em) rotate(${a * 46}deg)`, opacity: 0.25 }, { transform: 'none', opacity: 1 }], { duration: 1150, delay: i * 38, easing: EASE }]; },
    pop: i => [[{ transform: 'scale(0.2)', opacity: 0 }, { transform: 'scale(1.16, 0.88)', opacity: 1, offset: 0.55 }, { transform: 'scale(0.95, 1.06)', offset: 0.78 }, { transform: 'none' }], { duration: 780, delay: i * 62, easing: 'ease-out' }],
    hop: i => [[{ transform: 'none' }, { transform: 'translateY(-0.34em) rotate(-5deg)', offset: 0.3, easing: 'ease-in' }, { transform: 'scaleY(0.9)', offset: 0.55, easing: 'ease-out' }, { transform: 'translateY(-0.1em)', offset: 0.75, easing: 'ease-in' }, { transform: 'none' }], { duration: 900, delay: i * 55, easing: 'ease-out' }],
    wave: i => [[{ transform: 'none' }, { transform: 'translateY(-0.24em)', offset: 0.35 }, { transform: 'translateY(0.08em)', offset: 0.7 }, { transform: 'none' }], { duration: 1100, delay: i * 110, easing: 'ease-in-out' }],
    shine: i => [[{ transform: 'none' }, { transform: 'scale(1.18) rotate(-7deg)', color: '#e88bb0', offset: 0.4 }, { transform: 'none' }], { duration: 850, delay: i * 100, easing: SPRING }],
  };
  function play(el) {
    if (still()) return;
    if (el.dataset.cut !== el.textContent) { const w = el.textContent; el.dataset.cut = w; el.textContent = ''; const whole = document.createElement('span'), show = document.createElement('span'); whole.className = 'sr'; whole.textContent = w; show.ariaHidden = 'true'; w.split(' ').forEach((bit, k) => { if (k) show.append(' '); const word = document.createElement('span'); word.className = 'word'; parts(bit).forEach(c => { const s = document.createElement('span'); s.className = 'bit'; s.textContent = c; word.append(s); }); show.append(word); }); el.append(whole, show); el.dataset.cut = el.textContent; }
    const bits = [...el.querySelectorAll('.bit')]; bits.forEach((b, i) => { b.getAnimations().forEach(a => a.cancel()); const [frames, time] = PLAYS[el.dataset.play](i, bits.length); b.animate(frames, { ...time, fill: 'backwards' }); });
  }
  const players = $$('[data-play]'); players.forEach(el => (el.closest('.kinds li') || el).addEventListener('click', () => play(el)));
  players.forEach(el => el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') play(el); }));

  // Each part comes in once, the first time it is reached
  const waiting = new Map(), arrive = new IntersectionObserver(list => list.forEach(e => { clearTimeout(waiting.get(e.target)); if (e.isIntersecting) waiting.set(e.target, setTimeout(() => { arrive.unobserve(e.target); e.target.classList.add('in'); if (e.target.dataset.play) play(e.target); }, 110)); }), { threshold: 0.25, rootMargin: '0px 0px -6% 0px' });
  $$('.rise, .up, [data-play]').forEach(el => arrive.observe(el));

  // Where the reader is, in the menu
  const spots = $$('#menu a').map(a => [a, $(a.getAttribute('href'))]);
  const spot = new IntersectionObserver(() => { let on = null; for (const [a, s] of spots) if (s.getBoundingClientRect().top < innerHeight * 0.45) on = a; spots.forEach(([a]) => a === on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); }, { rootMargin: '-45% 0px -54% 0px' }); spots.forEach(([, s]) => spot.observe(s));

  // A wave ring opens where a button is pressed
  document.addEventListener('pointerdown', e => { const b = e.target.closest('.pill, .round, .lang button'); if (!b || still()) return; const q = b.getBoundingClientRect(), r = document.createElement('i'); r.className = 'ring'; r.style.left = `${e.clientX - q.left}px`; r.style.top = `${e.clientY - q.top}px`; r.style.setProperty('--s', `${Math.hypot(q.width, q.height) * 2.2}px`); b.append(r); setTimeout(() => r.remove(), 760); });

  /* Bubble to wave ----------------------------------------------------- */
  const fold = $('#fold'); let goal = 1, p = 1, played = false, auto = 0;
  const calm = Zui.sea({ swell: 0.12 });
  const fill = () => fold.style.setProperty('--at', `${fold.value}%`), stir = { get p() { return p; }, step(dt) {
    if (still()) { if (auto) { auto = 0; goal = 1; fold.value = 100; fill(); } } else if (auto) { auto += dt; goal = ease(clamp((auto - 0.5) / 2.6, 0, 1)); fold.value = goal * 100; if (goal >= 1) auto = 0; fill(); }
    p = still() ? goal : p + (goal - p) * Zui.follow(dt, 0.09);
  } }; let make = () => {};
  const flatMake = canvas => { make = Zui.view(canvas, ([ctx], w, h, t, dt) => {
    stir.step(dt);
    const spread = ease(clamp(p / 0.42, 0, 1)), join = ease(clamp((p - 0.34) / 0.66, 0, 1)), end = clamp(w / 11, 36, 62), R = lerp(Math.min(h, w) * 0.27, end, ease(clamp(p / 0.6, 0, 1)));
    calm.R = R; const sx = R * lerp(2.35, 2, join), sy = R * lerp(2.35, 0.5, join), cy = lerp(h * 0.43, h * 0.5, join), n = Math.ceil(w / 2 / sx) + 1, m = Math.ceil(h / 2 / sy) + 2, most = Math.hypot(m * (1 + join), n) / 1.4;
    for (let i = -m; i <= m; i++) for (let j = -n; j <= n; j++) {
      const x = w / 2 + j * sx + (i & 1 ? R * join : 0), y = cy + i * sy, far = Math.hypot(i * (1 + join), j) / 1.4, show = i || j ? clamp(spread * (most + 1) - far, 0, 1) : 1;
      if (!show || y < -R * 1.3 || y > h + R * 1.3) continue;
      const up = calm.lift(x, y, t) * join;
      if (join > 0) { ctx.globalAlpha = show * clamp(join * 2.4, 0, 1); Zui.put(ctx, Zui.stamp(end, 'sky', 3, Zui.dark() ? '#171c22' : '#ffffff'), x, y - up, R / end); ctx.globalAlpha = 1; }
      if (join < 0.6) Zui.bubble(ctx, x, y - up + (1 - join) * Math.sin(t * 1.3 + i * 1.7 + j) * R * 0.05, R * 0.955 * ease(show), 0, show * (1 - clamp((join - 0.12) / 0.45, 0, 1)));
    }
  }); };
  onNear($('#make'), () => stand($('#make'), c => { const s = Zui.solidMake(c, stir); if (s) make = s.wake; return s; }, flatMake));
  const say = () => { fill(); goal = fold.value / 100; };
  fold.addEventListener('input', () => { auto = 0; played = true; say(); make(); });
  if (!still()) { fold.value = 0; p = 0; } say(); // waits as one bubble until it is reached
  const watch = new IntersectionObserver(list => { if (list.at(-1).isIntersecting && !played && !still()) { played = true; watch.disconnect(); goal = p = 0; auto = 0.001; } }, { threshold: 0.45 }); watch.observe($('.make'));

  /* What we make: one sea closes the section and takes the mood of the row that was reached or touched last */
  {
    const MOODS = { calm: ['sky', 0.13, 0.7], lively: ['sky', 0.38, 1.7], pink: ['pink', 0.2, 1] }, rows = $$('.kinds li'), flow = $('#flow'), sea = Zui.sea({ swell: 0.13 }); let mood = 'calm', swell = 0.13, pace = 0.7, now = 0, wide = 0;
    const wake = Zui.view(flow, ([ctx], w, h, t, dt) => { const m = MOODS[mood]; wide = w; swell += (m[1] - swell) * (still() ? 1 : Zui.follow(dt, 0.6)); pace += (m[2] - pace) * Zui.follow(dt, 0.6); now += dt * pace; sea.swell = swell; sea.R = clamp(w / 15, 30, 74); sea.step(now, dt); for (let i = 0; i < Math.ceil(h / (sea.R * 0.5)) + 1; i++) sea.row(ctx, i, w, sea.R * 0.45, now, Math.min(3, i + 1)); });
    const pick = (li, x, splash) => { const m = li.dataset.mood; if (m === mood && !splash) return; mood = m; const tone = MOODS[m][0]; rows.forEach(r => r.classList.toggle('on', r === li)); sea.ripple(x, 0, now, splash ? 1.3 : 0.9, sea.final() === tone ? null : tone); wake(); };
    rows.forEach(li => { li.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pick(li, e.clientX); }); li.addEventListener('click', e => pick(li, e.clientX, true)); });
    // On a phone the row in the middle of the screen sets it
    if (matchMedia('(hover: none)').matches) { const mid = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) pick(e.target, wide / 2); }), { rootMargin: '-45% 0px -45% 0px' }); rows.forEach(r => mid.observe(r)); }
    flow.addEventListener('click', e => { sea.ripple(e.clientX, 40, now, 1.5); wake(); });
    flow.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') sea.point({ x: e.clientX, y: e.clientY - flow.getBoundingClientRect().top }); }); flow.addEventListener('pointerleave', () => sea.point(null));
  }

  /* The mark, in the round ------------------------------------------------ */
  onNear($('#mark'), () => stand($('#mark'), c => Zui.solidMark(c), canvas => {
    let a = 0, v = 0, held = null, dip = 0, dv = 0; const rings = Zui.sea({ swell: 0.1 }); let now = 0; canvas.style.touchAction = 'pan-y pinch-zoom';
    const wake = Zui.view(canvas, ([ctx], w, h, t, dt) => {
      now = t; if (!held) { v += (-Math.sin(a) * 9 - v * 1.6) * dt; a += v * dt; } dv += (-dip * 130 - dv * 6) * dt; dip += dv * dt; rings.R = clamp(w / 13, 24, 42); rings.step(t, dt); const top = h * 0.66;
      for (let i = 0; i < 2; i++) rings.row(ctx, i, w, top - rings.R, t, i); Zui.bubble(ctx, w / 2, h * 0.42 + Math.sin(t) * 5 + dip * h * 0.12, Math.min(w, h) * 0.29, a); for (let i = 2; i < Math.ceil((h - top) / (rings.R * 0.5)) + 3; i++) rings.row(ctx, i, w, top - rings.R, t, Math.min(3, i));
    });
    canvas.addEventListener('pointerdown', e => { if (!e.isPrimary) return; held = [e.clientX, a, e.timeStamp, 0]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!held) return; const d = e.clientX - held[0], to = held[1] + d * 0.012; held[3] = Math.max(held[3], Math.abs(d)); v = clamp((to - a) / Math.max(8, e.timeStamp - held[2]) * 1000, -14, 14); a = to; held[2] = e.timeStamp; if (still()) wake(); });
    canvas.addEventListener('pointerup', e => { if (!held) return; if (e.timeStamp - held[2] > 90) v = 0; if (held[3] < 7) { dv = 5; const q = canvas.getBoundingClientRect(); rings.ripple(q.width / 2, q.height * 0.66, now, 1.2, rings.final() === 'sky' ? 'pink' : 'sky'); wake(); } held = null; }); canvas.addEventListener('pointercancel', () => { held = null; });
  }));

  /* The name at the end, filled with waves ------------------------------- */
  const inside = Zui.sea({ swell: 0.2 }), word = $('#word'); let level = 0, aim = 0.52, last = 0;
  const wordWake = Zui.view(word, ([ctx], w, h, t, dt) => {
    last = t; ctx.font = '500 100px "Google Sans", system-ui, sans-serif'; ctx.letterSpacing = '-4.5px';
    const m = ctx.measureText('Zuinami'), wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, k = Math.min(w / wide, h / tall);
    ctx.save(); ctx.translate((w - wide * k) / 2, h - tall * k); ctx.scale(k, k); ctx.fillStyle = Zui.dark() ? '#eef0f4' : '#121317'; ctx.fillText('Zuinami', m.actualBoundingBoxLeft, m.actualBoundingBoxAscent); ctx.restore();
    ctx.globalCompositeOperation = 'source-atop'; inside.R = clamp(w / 24, 15, 46); inside.step(t, dt); level = still() ? aim : level + (aim - level) * Zui.follow(dt, 0.9);
    const top = h * (1 - level); for (let i = 0; i < Math.ceil((h - top) / (inside.R * 0.5)) + 2; i++) inside.row(ctx, i, w, top, t, 3);
    ctx.globalCompositeOperation = 'source-over';
  });
  const over = e => { const q = word.getBoundingClientRect(); return { x: e.clientX - q.left, y: e.clientY - q.top }; };
  word.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const q = over(e); aim = clamp(1 - q.y / word.clientHeight, 0.15, 0.95); inside.point(q); } });
  word.addEventListener('pointerleave', () => { aim = 0.52; inside.point(null); });
  word.addEventListener('click', e => { const q = over(e); inside.ripple(q.x, q.y, last, 1.6, inside.final() === 'sky' ? 'pink' : 'sky'); wordWake(); });

  if (keep('zui-lang') === 'en') setLang('en');
}
