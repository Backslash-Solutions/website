(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };

/* Each page carries only the part it needs. */
if ($('.foot')) curtain();
if ($('#contents')) contents();
$$('.has-menu').forEach(menu);
if ($('#cell')) task();
if ($('#big-mark')) contact();

/* ---------- the Products menu: hover, keyboard or tap ---------- */
function menu(box) {
  const tab = $('.tab', box); let timer;
  const set = on => { clearTimeout(timer); box.classList.toggle('open', on); tab.setAttribute('aria-expanded', on); };
  box.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') set(true); });
  box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') timer = setTimeout(set, 140, false); });
  box.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) set(true); });
  box.addEventListener('focusout', e => { if (!box.contains(e.relatedTarget)) set(false); });
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { tab.focus(); set(false); } });
  /* By touch, the first tap opens the menu and the second follows the link. */
  tab.addEventListener('click', e => { if (e.pointerType === 'touch' && !box.classList.contains('open')) { e.preventDefault(); set(true); } });
  document.addEventListener('pointerdown', e => { if (!box.contains(e.target)) set(false); });
}

/* ---------- the cover fades into the contents ---------- */
function contents() {
  const cover = $('#cover'), rows = $$('#contents li'); let now = -1, raf = 0;
  const ease = t => 1 - (1 - t) ** 3;
  const step = () => {
    const H = cover.offsetHeight, t = clamp((scrollY - H * .35) / (H * .75), 0, 1);   // nothing fades for the first third of a screen
    now = now < 0 || calm ? t : now + (t - now) * .2; if (Math.abs(t - now) < .002) now = t;
    cover.style.setProperty('--q', now.toFixed(4)); cover.classList.toggle('gone', now > .995); cover.dispatchEvent(new CustomEvent('fade', { detail: now }));
    if (!calm) rows.forEach((r, i) => r.style.setProperty('--in', ease(clamp((now - .34 - i * .11) / .4, 0, 1)).toFixed(4)));
    raf = now === t ? 0 : requestAnimationFrame(step);
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(step); };
  step(); addEventListener('scroll', wake, { passive: true }); addEventListener('resize', wake);
}

/* ---------- the footer, uncovered by scrolling ---------- */
function curtain() {
  const foot = $('.foot'), page = $('main'); let now = 0, raf = 0;
  const target = () => clamp((innerHeight - page.getBoundingClientRect().bottom) / Math.max(1, foot.offsetHeight - 2), 0, 1);
  const step = () => {
    const t = target(); now += (t - now) * .16; if (Math.abs(t - now) < .002) now = t;
    foot.style.setProperty('--p', now.toFixed(4)); raf = now === t ? 0 : requestAnimationFrame(step);
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(step); };
  if (!calm) { foot.style.setProperty('--p', now = target()); addEventListener('scroll', wake, { passive: true }); addEventListener('resize', wake); }
  foot.addEventListener('focusin', () => { if (foot.matches(':has(:focus-visible)')) scrollTo({ top: document.documentElement.scrollHeight, behavior: calm ? 'auto' : 'smooth' }); });
}

function task() {
/* ---------- the task ---------- */
const cell = $('#cell'), sum = $('#cell-sum'), report = $('#report'), KEYDEBT = 441.8;
const terms = s => [...s.replace(/[,\s$=]/g, '').replace(/−/g, '-').matchAll(/([+-]?)(\d*\.?\d+)/g)].map(m => ({ s: m[1] || '+', n: +m[2] }));
const write = t => t.length ? '=' + t.map((x, i) => (i || x.s === '-' ? x.s : '') + x.n.toFixed(1)).join('') : '';
const total = () => terms(cell.value).reduce((a, x) => a + (x.s === '-' ? -x.n : x.n), 0);
const valid = () => /^[=\s$]*[\d.,\s$+\-−]+$/.test(cell.value) && terms(cell.value).length > 0;
function sync() {
  const t = valid() ? terms(cell.value) : [];
  $$('[data-n]').forEach(b => { const m = t.find(x => Math.abs(x.n - b.dataset.n) < .001); if (m) b.dataset.s = m.s; else delete b.dataset.s; b.setAttribute('aria-label', `${b.dataset.n}${m ? (m.s === '-' ? ', subtracted' : ', added') : ''}`); });
  sum.textContent = t.length > 1 ? total().toFixed(1) : '';
}
cell.addEventListener('input', () => { sync(); report.replaceChildren(); });
let moved = false;
$$('[data-n]').forEach(b => b.addEventListener('click', () => {
  if (moved) return; const t = valid() ? terms(cell.value) : [], i = t.findIndex(x => Math.abs(x.n - b.dataset.n) < .001);
  if (i < 0) t.push({ s: '+', n: +b.dataset.n }); else if (t[i].s === '+') t[i].s = '-'; else t.splice(i, 1);
  cell.value = write(t); cell.scrollLeft = 1e4; report.replaceChildren(); sync();
}));

const why = {
  book: 'You used debt net of issuance costs. That is an accounting figure. Tidewell owes the full $418.0, as Note 7 shows.',
  trapped: 'You subtracted the restricted cash. It’s in escrow for a vessel, so it can’t pay down debt.',
  revolver: 'The revolving credit facility is missing. It’s borrowed money too.',
  cash: 'You haven’t taken off the cash Tidewell can use.'
};
function faults(v) {
  for (const [d, a] of [[418, []], [408.4, ['book']]]) for (const [r, b] of [[65, []], [0, ['revolver']]]) for (const [c, e] of [[41.2, []], [59.7, ['trapped']], [0, ['cash']]])
    if (Math.abs(d + r - c - v) < .06) return [...a, ...e, ...b];
}
let run = 0;
$('#answer').addEventListener('submit', async e => {
  e.preventDefault(); const me = ++run; report.replaceChildren(); cell.blur();
  if (!valid()) { report.append(el('p', '', 'There’s nothing to grade yet. Pick a number from the papers, or type one here.')); return; }
  const v = total(), off = v / KEYDEBT - 1, ok = Math.abs(off) <= .0025, dps = (v - KEYDEBT) / 28;
  const lines = [['Your net debt', v.toFixed(1)], ['Distance from the key', ok ? (Math.abs(off * 100) < .005 ? 'exact' : Math.abs(off * 100).toFixed(2) + '%') : `${Math.abs(off * 100).toFixed(1)}% too ${off > 0 ? 'high' : 'low'}`],
    ['Effect on value per share', Math.abs(dps) < .005 ? 'none' : `$${Math.abs(dps).toFixed(2)} too ${dps > 0 ? 'low' : 'high'}`]];
  for (const [a, b] of lines) { await new Promise(r => setTimeout(r, calm ? 0 : 260)); if (me !== run) return; const l = el('div', 'line rise', `<span>${a}</span><span>${b}</span>`); report.append(l); }
  await new Promise(r => setTimeout(r, calm ? 0 : 420)); if (me !== run) return;
  const end = el('div', 'end rise'); end.append(el('p', 'big ' + (ok ? 'ok' : 'no'), ok ? 'Pass' : 'Fail'));
  if (ok) { if (terms(cell.value).length < 2) end.append(el('p', '', 'Right number, but you typed it in. We’d want to see the working.')); end.append(el('p', '', 'That was one cell. In a full task, a whole model hangs off it.')); }
  else { const f = faults(v); if (Math.abs(v - 413.7) < .06) end.append(el('p', '', 'That’s Grant’s number. Eleven years on the name, and he’s wrong twice.')); if (f) f.forEach(k => end.append(el('p', '', why[k]))); else end.append(el('p', '', 'Start with everything Tidewell owes, then take off the cash it can use.')); }
  report.append(end); const b = end.getBoundingClientRect(); if (b.bottom > innerHeight - 50) scrollBy({ top: b.bottom - innerHeight + 90, behavior: calm ? 'auto' : 'smooth' });
});

/* papers you can pick up */
const desk = $('#desk'), papers = $$('.paper'); let z = 3;
const place = () => {
  if (innerWidth <= 1180) { desk.style.minHeight = ''; return; }
  const [a, b, c] = papers, W = desk.clientWidth, w = a.offsetWidth, y = Math.max(a.offsetHeight, b.offsetHeight + 34) - 14;
  const spots = [[0, 0], [Math.min(W - w, w + 24), 34], [Math.min(W - w, w * .5), y]];
  desk.style.minHeight = y + c.offsetHeight + 20 + 'px';
  papers.forEach((p, i) => { if (!p.dataset.moved) { [p.px, p.py] = spots[i]; p.style.transform = `translate(${p.px}px,${p.py}px)`; } });
};
papers.forEach((p, i) => {
  p.style.zIndex = i + 1; const up = () => p.style.zIndex = ++z; let s;
  p.addEventListener('focusin', up);
  p.addEventListener('pointerdown', e => { up(); moved = false; if (innerWidth <= 1180 || e.pointerType === 'touch') return; s = { x: e.clientX, y: e.clientY, px: p.px, py: p.py, t: [] }; p.getAnimations().forEach(a => a.effect.target === p && a instanceof Animation && !(a instanceof CSSTransition) && a.cancel()); });
  addEventListener('pointermove', e => {
    if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true; p.classList.add('held'); p.dataset.moved = 1; s.t.push([e.timeStamp, e.clientX, e.clientY]); if (s.t.length > 5) s.t.shift();
    p.px = clamp(s.px + dx, -60, desk.clientWidth - 200); p.py = clamp(s.py + dy, -60, desk.clientHeight - 120); p.style.transform = `translate(${p.px}px,${p.py}px)`;
  });
  addEventListener('pointerup', e => {
    if (!s) return; const t = s.t; s = null; p.classList.remove('held'); if (!moved) return; setTimeout(() => moved = false);
    const a = t[0], b = t.at(-1), dt = Math.max(16, b[0] - a[0]); if (calm || e.timeStamp - b[0] > 60) return;
    const from = p.style.transform; p.px = clamp(p.px + (b[1] - a[1]) / dt * 110, -60, desk.clientWidth - 200); p.py = clamp(p.py + (b[2] - a[2]) / dt * 110, -60, desk.clientHeight - 120);
    p.style.transform = `translate(${p.px}px,${p.py}px)`; p.animate([{ transform: from }, { transform: p.style.transform }], { duration: 480, easing: 'cubic-bezier(.15,.85,.3,1)' });
  });
});
addEventListener('resize', place);

sync(); place(); document.fonts?.ready.then(place);
}

function contact() {
/* ---------- contact ---------- */
$$('[data-copy]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch { b.textContent = 'Press ⌘C'; getSelection().selectAllChildren(b.previousElementSibling); } setTimeout(() => b.textContent = 'Copy', 1800); });
const mark = $('#big-mark'); new IntersectionObserver(([e]) => mark.classList.toggle('open', !e.isIntersecting), { threshold: .55 }).observe(mark);
mark.addEventListener('pointerenter', () => mark.classList.add('open')); mark.addEventListener('pointerleave', () => mark.classList.remove('open'));

}
})();
