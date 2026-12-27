/* The founder's card. Live status comes from Ame API (the same source as nattapat2871.me): one socket,
   open only while the card is near the screen. The page is complete without it. Every value is written as text. */
{
  const $ = s => document.querySelector(s), { clamp, still, follow } = Zui, card = $('.boss'), ID = '1007237437627572275', API = 'wss://ame-api.nattapat2871.me/ws/v1/user/' + ID, CDN = 'https://cdn.discordapp.com/';
  const WORDS = {
    online: ['ออนไลน์', 'Online'], idle: ['ไม่อยู่หน้าจอ', 'Away'], dnd: ['ห้ามรบกวน', 'Do not disturb'], offline: ['ออฟไลน์', 'Offline'],
    wait: ['กำลังเชื่อมต่อ', 'Connecting'], lost: ['ตอนนี้ดูสถานะไม่ได้', 'Status unavailable'], none: ['ตอนนี้ไม่ได้เล่นอะไรอยู่', 'Not playing anything right now'], gone: ['เดี๋ยวจะลองเชื่อมต่อใหม่ให้', 'Trying again shortly'],
    k0: ['กำลังเล่น', 'Playing'], k1: ['กำลังสตรีม', 'Streaming'], k2: ['กำลังฟัง', 'Listening to'], k3: ['กำลังรับชม', 'Watching'], k5: ['กำลังแข่งขัน', 'Competing in'], live: ['สถานะสดจาก Discord ผ่าน Ame API', 'Live from Discord through Ame API'],
  };
  const say = k => WORDS[k][document.documentElement.lang === 'en' ? 1 : 0];
  const text = v => typeof v === 'string' ? v.slice(0, 120) : '';
  let now = { state: 'wait' }, clock = 0;

  // Ame API answer to the few things this card shows
  const read = d => {
    if (!['online', 'idle', 'dnd', 'offline'].includes(d?.discord_status)) return null;
    const state = d.discord_status, began = v => { const t = Number(v); return t > Date.now() - 2592e6 && t < Date.now() ? t : 0; }, act = (Array.isArray(d?.activities) ? d.activities : []).find(a => a && a.type !== 4 && WORDS['k' + a.type]), u = d?.user || {};
    return { state, name: text(u.global_name), user: text(u.username), avatar: u.avatar, banner: d?.user_profile?.banner, act: act && { kind: 'k' + act.type, name: text(act.name), more: [text(act.details), text(act.state)].filter(Boolean).join(' · '), from: began(act.timestamps?.start) } };
  };
  const pic = (img, kind, hash, size) => { if (!/^[a-z0-9_]{8,64}$/i.test(hash || '') || img.dataset.hash === hash || img.dataset.next === hash) return; const next = new Image(); img.dataset.next = hash; next.onload = () => { img.src = next.src; img.dataset.hash = hash; }; next.onerror = () => { delete img.dataset.next; }; next.src = `${CDN}${kind}/${ID}/${hash}.webp?size=${size}`; };
  const span = from => { const s = Math.max(0, Math.floor((Date.now() - from) / 1000)), p = n => String(n).padStart(2, '0'), h = Math.floor(s / 3600); return `${h ? h + ':' : ''}${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
  const put = (s, v) => { const el = $(s); if (el.textContent !== v) el.textContent = v; }; // unchanged text is not announced again
  const time = () => put('#since', now.act?.from ? span(now.act.from) : '');
  const run = on => { clearInterval(clock); clock = on && now.act?.from ? setInterval(time, 1000) : 0; if (clock) time(); };
  function show(next) {
    const changed = next && (next.state !== now.state || next.act?.name !== now.act?.name); if (next) now = next;
    card.dataset.state = now.state; put('#state', say(now.state)); if (now.user) put('#who', '@' + now.user);
    put('#doing', now.act ? `${say(now.act.kind)} ${now.act.name}` : (now.state === 'wait' || now.state === 'offline' ? '' : say(now.state === 'lost' ? 'gone' : 'none'))); put('#more', now.act?.more || '');
    put('#from', now.from?.() || (now.state === 'lost' || now.state === 'wait' ? '' : say('live'))); if (!now.local) { pic($('#face'), 'avatars', now.avatar, 256); pic($('#wall'), 'banners', now.banner, 600); }
    time(); run(wanted()); mood(); if (changed) splash(0.5, 0.75);
  }

  /* The water under the card is the status: lively online, pink for do not disturb, slow when idle, pale and flat offline */
  const MOOD = { online: ['sky', 0.34, 1.5], idle: ['sky', 0.14, 0.6], dnd: ['pink', 0.2, 1], offline: ['calm', 0.05, 0.4], wait: ['calm', 0.05, 0.4], lost: ['calm', 0.05, 0.4] };
  const sea = Zui.sea({ swell: 0.05, tone: 'calm' }), canvas = $('.boss-sea'); let swell = 0.05, pace = 0.4, t2 = 0, wide = 0;
  const wake = Zui.view(canvas, ([ctx], w, h, t, dt) => { wide = w; const m = MOOD[now.state]; swell += (m[1] - swell) * (still() ? 1 : follow(dt, 0.8)); pace += (m[2] - pace) * follow(dt, 0.8); sea.swell = swell; t2 += dt * pace; sea.R = clamp(w / 20, 24, 46); sea.step(t2, dt); for (let i = 0; i < Math.ceil(h / (sea.R * 0.5)) + 1; i++) sea.row(ctx, i, w, sea.R * 0.5, t2, Math.min(3, i + 1)); });
  const mood = () => { const tone = MOOD[now.state][0]; if (sea.final() !== tone) sea.ripple(wide / 2, 0, t2, 0.8, tone); wake(); };
  const splash = (x, power) => { sea.ripple(wide * x, 20, t2, power); wake(); };

  /* Tilt in depth: follows a mouse, or how the card passes the screen on a phone. Springs back when left. */
  const tilt = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }; let id = 0, last = 0;
  const lean = ms => { const dt = Math.min(0.033, last ? (ms - last) / 1000 : 0.016); last = ms; for (const [p, v, g] of [['x', 'vx', 'tx'], ['y', 'vy', 'ty']]) { tilt[v] += ((tilt[g] - tilt[p]) * 90 - tilt[v] * 11) * dt; tilt[p] += tilt[v] * dt; } card.style.setProperty('--rx', `${tilt.y.toFixed(2)}deg`); card.style.setProperty('--ry', `${tilt.x.toFixed(2)}deg`); const rest = Math.abs(tilt.vx) + Math.abs(tilt.vy) < 0.05 && Math.abs(tilt.tx - tilt.x) + Math.abs(tilt.ty - tilt.y) < 0.03; id = rest || still() ? 0 : requestAnimationFrame(lean); };
  const push = (x, y) => { if (still()) return; tilt.tx = x; tilt.ty = y; if (!id) { last = 0; id = requestAnimationFrame(lean); } };
  card.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const q = card.getBoundingClientRect(); push(((e.clientX - q.left) / q.width - 0.5) * 13, (0.5 - (e.clientY - q.top) / q.height) * 9); });
  card.addEventListener('pointerleave', () => push(0, 0));
  card.addEventListener('click', e => { if (e.target.closest('a, button') || still()) return; const q = card.getBoundingClientRect(), x = (e.clientX - q.left) / q.width; splash(x, 1.3); tilt.vx += (x - 0.5) * 190; tilt.vy += 60; push(tilt.tx, tilt.ty); });

  /* One socket, only when it can be seen */
  let near = false, ws = null, retry = 0, wait = 5000, next = 0, leave = 0;
  const wanted = () => near && !document.hidden;
  function connect() {
    clearTimeout(retry); if (ws || !wanted() || Zui.reading) return; if (Date.now() < next) { retry = setTimeout(connect, next - Date.now() + 50); return; }
    try { ws = new WebSocket(API); } catch { show({ ...now, state: 'lost' }); return; }
    const mine = ws, slow = setTimeout(() => mine.close(), 9000);
    mine.onmessage = e => { try { const d = JSON.parse(e.data); const v = read(d?.ame); if (v) { clearTimeout(slow); wait = 5000; show(v); } } catch {} };
    mine.onclose = () => { clearTimeout(slow); if (ws !== mine) return; ws = null; if (Zui.reading) return; next = Date.now() + wait; wait = Math.min(60000, wait * 2); show({ ...now, state: 'lost', act: null }); connect(); };
  }
  // Kept for ten seconds after the card leaves, so scrolling back and forth does not reconnect
  const check = () => { clearTimeout(leave); run(wanted()); if (wanted()) return connect(); clearTimeout(retry); leave = setTimeout(() => { if (ws) { const old = ws; ws = null; old.close(); } }, 10000); };
  new IntersectionObserver(l => { near = l.at(-1).isIntersecting; check(); }, { rootMargin: '300px 0px' }).observe(card);
  if (matchMedia('(pointer: coarse)').matches) new IntersectionObserver(l => { if (l.at(-1).isIntersecting && !still()) { tilt.vx = 60; push(0, 0); } }, { threshold: 0.35 }).observe(card);
  document.addEventListener('visibilitychange', check); document.addEventListener('zui-lang', () => show());
  Zui.founder = { show, read }; show();
}
