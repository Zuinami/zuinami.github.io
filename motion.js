/* Runs before the page is drawn. data-still on <html> means calm waves and no animation:
   it follows the device's reduce-motion setting until the visitor picks one with a motion button. */
{
  const root = document.documentElement, ask = matchMedia('(prefers-reduced-motion: reduce)');
  const pick = v => { try { if (v === undefined) return localStorage.getItem('zui-motion'); localStorage.setItem('zui-motion', v); } catch { return null; } };
  const set = () => { const p = pick(); root.toggleAttribute('data-still', p ? p === 'off' : ask.matches); root.toggleAttribute('data-asked', ask.matches && p !== 'on'); };
  try { const s = localStorage, t = s.getItem('zui-theme'); if (t && !root.dataset.theme) root.dataset.theme = t; if (s.getItem('zui-lang') === 'en') root.lang = 'en'; } catch {}
  set(); ask.addEventListener('change', set);
  addEventListener('click', e => { const b = e.target.closest('[data-motion]'); if (!b) return; const on = b.dataset.motion === 'on' || root.hasAttribute('data-still'); pick(on ? 'on' : 'off'); set(); root.toggleAttribute('data-still', !on); if (on) root.removeAttribute('data-asked'); if (b.dataset.motion === 'on') document.querySelector('.grab')?.focus({ preventScroll: true }); });
  root.classList.add('js');
  // The 3D files are fetched early, but not on a data-saving or very small device: those get the flat sea
  const c = navigator.connection; if (root.hasAttribute('data-solid') && window.WebGL2RenderingContext && !c?.saveData && !(navigator.deviceMemory <= 1) && !/2g/.test(c?.effectiveType)) for (const f of ['letters.js', 'solid.js']) { const l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = f; document.head.append(l); } else root.removeAttribute('data-solid');
  // If a script is missing, show everything instead of waiting for it
  addEventListener('error', e => { if (e.target.tagName === 'SCRIPT' && !('optional' in e.target.dataset)) root.classList.remove('js'); }, true);
}
