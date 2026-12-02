/* App shell: state, router, overlays, toasts, theme, language. */
(function () {
  const $ = (sel, root = document) => root.querySelector(sel);

  const saved = (() => {
    try { return JSON.parse(localStorage.getItem('tahat-demo') || '{}'); } catch (e) { return {}; }
  })();

  const state = Object.assign({
    lang: 'ar',
    theme: 'majlis',
    tokens: 1250,
    tier: 'free',
    streak: 12,
    flag: 'qa',
    felt: 'emerald',
    back: 'star',
    owned: { flags: ['qa'], felts: ['emerald'], backs: ['star'] },
    sounds: true,
    notifications: true,
    lobby: { mode: 'pro', target: '2000', pozo: 'indirect' },
    calc: { a: '', b: '', target: 2000, rounds: [] },
    stats: { games: 148, wins: 87, buracos: 213, bestStreak: 31 },
  }, saved);

  function persist() {
    try {
      const { lang, theme, tokens, tier, flag, felt, back, owned, sounds, notifications, lobby, calc, stats } = state;
      localStorage.setItem('tahat-demo', JSON.stringify({ lang, theme, tokens, tier, flag, felt, back, owned, sounds, notifications, lobby, calc, stats }));
    } catch (e) { /* storage unavailable */ }
  }

  const routes = {};
  let current = null;
  let cleanup = null;

  function go(name, params = {}, opts = {}) {
    location.hash = '#/' + name;
    render(name, params, opts);
  }

  function render(name, params = {}, opts = {}) {
    if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; }
    closeOverlay();
    const fn = routes[name] || routes.home;
    current = name;
    document.getElementById('device').classList.toggle('land', name === 'game');
    const app = $('#app');
    const out = fn(params) || {};
    app.innerHTML = out.html || '';
    const scr = app.firstElementChild;
    if (scr && opts.back) scr.classList.add('back-anim');
    if (out.mount) cleanup = out.mount(app) || null;
    bindNav(app);
  }

  function bindNav(root) {
    root.querySelectorAll('[data-go]').forEach((el) => {
      el.addEventListener('click', () => go(el.dataset.go, {}, { back: el.hasAttribute('data-back') }));
    });
  }

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    const colors = { majlis: '#0B1220', national: '#2A0611', ramadan: '#08131F' };
    if (meta) meta.setAttribute('content', colors[state.theme] || '#0B1220');
  }

  function applyLang() {
    I18N.lang = state.lang;
    document.documentElement.lang = state.lang;
    document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  }

  /* ---------- overlays ---------- */
  function overlay(html, { onClose, dismiss = true } = {}) {
    const root = $('#overlay');
    root.innerHTML = `<div class="scrim"></div>${html}`;
    const close = () => { closeOverlay(); if (onClose) onClose(); };
    if (dismiss) $('.scrim', root).addEventListener('click', close);
    root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    bindNav(root);
    return root;
  }
  function closeOverlay() { const r = $('#overlay'); if (r) r.innerHTML = ''; }

  function sheet(inner, opts) { return overlay(`<div class="sheet">${inner}</div>`, opts); }
  function modal(inner, opts) { return overlay(`<div class="modal">${inner}</div>`, opts); }

  function toast(msg, kind = '', ms = 2200) {
    const root = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = msg;
    root.appendChild(el);
    while (root.children.length > 3) root.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
  }

  function upsell() {
    modal(`
      <div class="big-ico">${Icon.crown}</div>
      <h2>${t('upsell_title')}</h2>
      <p>${t('upsell_body')}</p>
      <div class="actions">
        <button class="btn btn-gold btn-block" data-act="plans"><span class="shine"></span>${t('see_plans')}</button>
        <button class="btn btn-ghost btn-block" data-close>${t('later')}</button>
      </div>`);
    $('#overlay [data-act="plans"]').addEventListener('click', () => go('store', { tab: 'plans' }));
  }

  function vibrate(ms = 15) {
    try {
      const active = !navigator.userActivation || navigator.userActivation.hasBeenActive;
      if (active && navigator.vibrate) navigator.vibrate(ms);
    } catch (e) { /* ignore */ }
  }

  const avatarColors = {
    me: ['#E8B54A', '#B3741B'], partner: ['#3DDC97', '#127056'], right: ['#FF8A7A', '#B3352A'], left: ['#8FB8FF', '#3159A8'],
  };
  function avatar(letter, who = 'me', cls = '', flag = '') {
    const [a1, a2] = avatarColors[who] || avatarColors.me;
    return `<div class="avatar ${cls}" style="--a1:${a1};--a2:${a2}">${letter}${flag ? `<span class="flag">${flag}</span>` : ''}</div>`;
  }

  /* SVG flags (emoji flags don't render on Windows). */
  function serrated(x1, x2, n) {
    const h = 20 / n; let d = `M0 0H${x1}`;
    for (let i = 0; i < n; i++) d += `L${x2} ${(i + 0.5) * h}L${x1} ${(i + 1) * h}`;
    return d + 'H0Z';
  }
  const tri = (a, b, c) => `<rect width="30" height="6.67" fill="${a}"/><rect y="6.67" width="30" height="6.67" fill="${b}"/><rect y="13.33" width="30" height="6.67" fill="${c}"/>`;
  const FLAG_BODY = {
    qa: `<rect width="30" height="20" fill="#8A1538"/><path d="${serrated(9, 12.5, 9)}" fill="#fff"/>`,
    sa: `<rect width="30" height="20" fill="#006C35"/><path d="M9 7.5h12M10.5 9.8h9" stroke="#fff" stroke-width="1.1"/><path d="M8.5 13.2h13l1.5-.7" stroke="#fff" stroke-width="1"/>`,
    kw: `${tri('#007A3D', '#fff', '#CE1126')}<path d="M0 0l7.5 6.67v6.66L0 20z" fill="#000"/>`,
    ae: `${tri('#00732F', '#fff', '#000')}<rect width="7.5" height="20" fill="#FF0000"/>`,
    bh: `<rect width="30" height="20" fill="#CE1126"/><path d="${serrated(8, 11.5, 5)}" fill="#fff"/>`,
    om: `<rect width="30" height="20" fill="#DB161B"/><rect x="8" width="22" height="6.67" fill="#fff"/><rect x="8" y="13.33" width="22" height="6.67" fill="#008000"/>`,
    jo: `${tri('#000', '#fff', '#007A3D')}<path d="M0 0l15 10L0 20z" fill="#CE1126"/><circle cx="5" cy="10" r="1.3" fill="#fff"/>`,
    eg: `${tri('#CE1126', '#fff', '#000')}<circle cx="15" cy="10" r="1.8" fill="#C09300"/>`,
    ps: `${tri('#000', '#fff', '#007A3D')}<path d="M0 0l10 10L0 20z" fill="#CE1126"/>`,
  };
  const FLAGS = {};
  Object.keys(FLAG_BODY).forEach((k) => { FLAGS[k] = `<svg class="flg" viewBox="0 0 30 20">${FLAG_BODY[k]}</svg>`; });

  function start() {
    applyLang();
    applyTheme();
    const initial = (location.hash || '').replace('#/', '') || 'splash';
    render(['game', 'matchmaking'].includes(initial) ? 'home' : initial);
    window.addEventListener('hashchange', () => {
      const name = (location.hash || '').replace('#/', '') || 'home';
      if (name !== current) render(name, {}, { back: true });
    });
  }

  window.App = {
    state, persist, routes, go, render, overlay, sheet, modal, closeOverlay, toast, upsell, vibrate, avatar, FLAGS,
    applyTheme, applyLang, start, $,
    get current() { return current; },
  };
})();
