/* Menu screens: splash, home, lobby, matchmaking, store, profile, streak, calculator, leagues, teams. */
(function () {
  const { state, routes, go, toast, sheet, modal, upsell, persist, avatar, FLAGS } = App;
  const fmt = (n) => Number(n).toLocaleString('en-US');

  /* ---------- shared bits ---------- */
  function cardHTML(c, o = {}) {
    const size = o.size ? ' ' + o.size : '';
    const cls = o.cls ? ' ' + o.cls : '';
    const attrs = o.attrs || '';
    if (!c || o.back) return `<div class="card back style-${state.back}${size}${cls}" ${attrs}></div>`;
    if (c.joker) {
      return `<div class="card joker wild${size}${cls}" data-id="${c.id}" ${attrs}><div class="ix"><b>★</b></div><div class="jk"><div><span>★</span>JOKER</div></div></div>`;
    }
    const red = Cards.isRed(c) ? ' red' : '';
    const wild = c.r === 2 ? ' wild' : '';
    return `<div class="card${red}${wild}${size}${cls}" data-id="${c.id}" ${attrs}><div class="ix"><b>${Cards.rankText(c)}</b><i>${Cards.SYM[c.s]}</i></div><div class="pip">${Cards.SYM[c.s]}</div></div>`;
  }
  window.CardView = { html: cardHTML };

  function tabbar(active) {
    const tabs = [
      ['home', 'home', 'nav_home'], ['leagues', 'trophy', 'nav_leagues'], ['teams', 'users', 'nav_teams'],
      ['store', 'store', 'nav_store'], ['profile', 'user', 'nav_profile'],
    ];
    return `<nav class="tabbar">${tabs.map(([r, ic, k]) =>
      `<button class="tab ${active === r ? 'on' : ''}" data-go="${r}">${Icon[ic]}<span>${t(k)}</span></button>`).join('')}</nav>`;
  }

  function topbar(title, { back = 'home', right = '' } = {}) {
    return `<div class="national-band"></div><div class="topbar">
      ${back ? `<button class="icon-btn" data-go="${back}" data-back aria-label="back">${Icon.back}</button>` : ''}
      <h1>${title}</h1>${right}</div>`;
  }

  const tokenPill = () => `<button class="pill coin" data-go="store">${Icon.coin}<span>${fmt(state.tokens)}</span></button>`;
  const sample = (s, r) => ({ id: 's' + s + r, s, r, joker: false });

  /* ---------- SPLASH ---------- */
  routes.splash = () => {
    const fan = [sample('S', 1), sample('H', 13), sample('D', 12), sample('C', 2)];
    const rot = [-24, -8, 8, 24];
    return {
      html: `<div class="screen splash">
        <button class="pill lang-switch" id="lang">${Icon.globe}<span>${state.lang === 'ar' ? 'English' : 'العربية'}</span></button>
        <div class="fan">${fan.map((c, i) => cardHTML(c, { size: 'lg', attrs: `style="transform:translateX(-50%) rotate(${rot[i]}deg);animation:riseT .7s ${0.1 + i * 0.08}s both cubic-bezier(.2,1.2,.4,1)"` })).join('')}</div>
        <div class="logo">${t('app_name')}</div>
        <div class="tagline">${t('tagline')}</div>
        <div class="auth">
          <button class="btn btn-gold btn-block" data-go="home"><span class="shine"></span>${Icon.phone}${t('login_phone')}</button>
          <button class="btn btn-ghost btn-block" data-go="home">${Icon.apple}${t('login_apple')}</button>
          <button class="btn btn-ghost btn-block" data-go="home">${Icon.google}${t('login_google')}</button>
          <button class="btn btn-block" style="height:40px;color:var(--muted)" data-go="home">${t('login_guest')}</button>
        </div>
        <div class="legal">${t('legal', { terms: `<a data-doc="terms">${t('terms')}</a>`, privacy: `<a data-doc="privacy">${t('privacy')}</a>` })}</div>
      </div>`,
      mount(root) {
        root.querySelector('#lang').addEventListener('click', () => {
          state.lang = state.lang === 'ar' ? 'en' : 'ar'; App.applyLang(); persist(); App.render('splash');
        });
        root.querySelectorAll('[data-doc]').forEach((a) => a.addEventListener('click', () => policySheet(a.dataset.doc)));
      },
    };
  };

  /* ---------- HOME ---------- */
  routes.home = () => {
    const fan = [sample('H', 1), sample('S', 1), sample('D', 2), sample('C', 13)];
    const today = new Date().getDay();
    const days = t('days');
    const week = days.map((d, i) => {
      const cls = i === today ? 'today' : (i < today || today === 0 ? 'on' : '');
      return `<i class="${i < today ? 'on' : i === today ? 'today' : ''}">${d}</i>`;
    }).join('');
    const online = 2481 + Math.floor(Math.random() * 300);
    const tierChip = state.tier !== 'free' ? `<span class="chip gold">${Icon.crown}${t('tier_' + state.tier)}</span>` : '';
    return {
      html: `<div class="screen">
        <div class="national-band"></div>
        <div class="home-head">
          ${avatar(state.lang === 'ar' ? 'س' : 'S', 'me', '', FLAGS[state.flag])}
          <div class="who"><b>${t('player_name')} ${tierChip}</b><small>${t('level', { n: 23 })} <span class="lvl-bar"><i></i></span></small></div>
          <button class="pill flame" data-go="streak">${Icon.flame}<span>${state.streak}</span></button>
          ${tokenPill()}
        </div>
        <div class="scroll stagger">
          <div class="hero">
            <div class="hero-fan">${fan.map((c) => cardHTML(c, { size: 'lg' })).join('')}</div>
            <span class="chip" style="align-self:flex-start;margin-bottom:10px;position:relative;z-index:2"><i style="width:7px;height:7px;border-radius:50%;background:var(--success);display:inline-block"></i>${t('live_now', { n: fmt(online) })}</span>
            <h2>${t('hero_title')}</h2>
            <p>${t('hero_desc')}</p>
            <button class="btn btn-gold" data-go="lobby"><span class="shine"></span>${Icon.cards}${t('play_now')}</button>
          </div>
          <div style="margin-top:14px"><button class="streak-card" data-go="streak">
            <div class="streak-flame">${Icon.flame}</div>
            <div style="flex:1"><b>${t('streak_title', { n: state.streak })}</b><small>${t('streak_sub')}</small><div class="week">${week}</div></div>
          </button></div>
          <div class="sec-title"><h3>${t('more_games')}</h3></div>
          <div class="tiles">
            <button class="tile locked" data-soon><span class="chip gold soon">${t('soon')}</span><div class="ico">${Icon.cards}</div><div><b>${t('kout')}</b><br><small>${t('kout_desc')}</small></div></button>
            <button class="tile locked" data-soon><span class="chip gold soon">${t('soon')}</span><div class="ico">${Icon.mask}</div><div><b>${t('mafia')}</b><br><small>${t('mafia_desc')}</small></div></button>
            <button class="tile" data-go="calc"><div class="ico">${Icon.calc}</div><div><b>${t('calc')}</b><br><small>${t('calc_desc')}</small></div></button>
            <button class="tile" data-go="streak"><div class="ico" style="color:#FF9F43">${Icon.flame}</div><div><b>${t('streak')}</b><br><small>${t('streak_desc')}</small></div></button>
          </div>
          <div style="margin-top:14px"><button class="banner" id="nd">
            <span class="band"></span>
            <div class="txt"><b>${t('nd_title')}</b><small>${state.theme === 'national' ? t('nd_on') : t('nd_sub')}</small></div>
            ${FLAGS.qa}
          </button></div>
          <div class="empty-gap"></div>
        </div>
        ${tabbar('home')}
      </div>`,
      mount(root) {
        root.querySelector('#nd').addEventListener('click', () => {
          state.theme = state.theme === 'national' ? 'majlis' : 'national';
          App.applyTheme(); persist();
          toast(state.theme === 'national' ? t('nd_on') : t('nd_off'), 'good');
          App.render('home');
        });
        root.querySelectorAll('[data-soon]').forEach((b) => b.addEventListener('click', () => toast(t('feature_soon'))));
      },
    };
  };

  /* ---------- LOBBY ---------- */
  routes.lobby = () => {
    const L = state.lobby;
    const seg = (key, opts) => `<div class="seg ${opts.some((o) => o[2]) ? 'tall' : ''}" data-key="${key}">${opts.map(([v, label, sub]) =>
      `<button class="${L[key] === v ? 'on' : ''}" data-v="${v}">${label}${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>`;
    return {
      html: `<div class="screen">
        ${topbar(t('lobby_title'), { right: tokenPill() })}
        <div class="scroll stagger">
          <div class="field"><label>${t('system')}</label>${seg('mode', [['pro', t('pro'), t('pro_sub')], ['classic', t('classic'), t('classic_sub')]])}</div>
          <div class="field"><label>${t('target')}</label>${seg('target', [['1500', '1500'], ['2000', '2000'], ['hand', t('hand')]])}</div>
          <div class="field"><label>${t('pozo_mode')}</label>${seg('pozo', [['direct', t('direct'), t('direct_sub')], ['indirect', t('indirect'), t('indirect_sub')]])}</div>
          <div class="rule-note">${t('rule_note')}</div>
          <div class="pad" style="display:flex;flex-direction:column;gap:10px">
            <button class="btn btn-gold btn-block" id="quick"><span class="shine"></span>${Icon.bolt}${t('quick_play')}</button>
            <button class="btn btn-ghost btn-block" id="bots">${Icon.robot}${t('vs_bots')}</button>
            <button class="btn btn-ghost btn-block" id="create">${Icon.table}${t('create_table')}${state.tier !== 'gold' ? `<span class="chip gold" style="margin-inline-start:6px">${Icon.lock}${t('gold_only')}</span>` : ''}</button>
            <button class="btn btn-block" id="try75" style="height:42px;color:var(--accent)">${Icon.sparkle}${t('try75')}</button>
          </div>
          <div class="empty-gap"></div>
        </div>
      </div>`,
      mount(root) {
        root.querySelectorAll('.seg').forEach((s) => s.addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          L[s.dataset.key] = b.dataset.v; persist();
          s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        }));
        const start = (scenario) => go('matchmaking', { ...L, scenario });
        root.querySelector('#quick').addEventListener('click', () => start('normal'));
        root.querySelector('#bots').addEventListener('click', () => go('game', { ...L, scenario: 'normal' }));
        root.querySelector('#try75').addEventListener('click', () => go('game', { ...L, target: '2000', scenario: '75' }));
        root.querySelector('#create').addEventListener('click', () => {
          if (state.tier === 'gold') toast(t('feature_soon')); else upsell();
        });
      },
    };
  };

  /* ---------- MATCHMAKING ---------- */
  routes.matchmaking = (params) => {
    const seats = [
      ['s0', state.lang === 'ar' ? 'س' : 'S', 'me', t('you')],
      ['s1', state.lang === 'ar' ? 'ن' : 'N', 'right', t('bot_right')],
      ['s2', state.lang === 'ar' ? 'م' : 'M', 'partner', t('bot_partner')],
      ['s3', state.lang === 'ar' ? 'ر' : 'R', 'left', t('bot_left')],
    ];
    const modeTxt = `${t(params.mode || 'pro')} · ${params.target === 'hand' ? t('hand') : params.target || 2000}`;
    return {
      html: `<div class="screen mm">
        <div class="national-band"></div>
        <div class="mm-table"><div class="mm-felt"></div>
          ${seats.map(([cls, , , nm], i) => `<div class="mm-seat ${cls}"><div class="slot" id="slot${i}">${i === 0 ? '' : Icon.user}</div><span id="nm${i}">${i === 0 ? nm : '…'}</span></div>`).join('')}
        </div>
        <h2 id="mmTitle">${t('mm_title')}</h2>
        <p>${modeTxt}</p>
        <div class="dots" id="dots"><i></i><i></i><i></i></div>
        <div style="margin-top:28px"><button class="btn btn-ghost" data-go="lobby" data-back>${t('cancel')}</button></div>
      </div>`,
      mount(root) {
        const fill = (i) => {
          const [, letter, who, nm] = seats[i];
          const slot = root.querySelector('#slot' + i);
          if (!slot) return;
          slot.outerHTML = `<div class="slot filled">${avatar(letter, who, '', i === 0 ? FLAGS[state.flag] : ['', FLAGS.sa, FLAGS.qa, FLAGS.kw][i])}</div>`;
          root.querySelector('#nm' + i).textContent = nm;
        };
        fill(0);
        const timers = [
          setTimeout(() => fill(1), 700), setTimeout(() => fill(2), 1400), setTimeout(() => fill(3), 2000),
          setTimeout(() => { const h = root.querySelector('#mmTitle'); if (h) h.textContent = t('mm_found'); const d = root.querySelector('#dots'); if (d) d.style.visibility = 'hidden'; }, 2300),
          setTimeout(() => go('game', params), 3000),
        ];
        return () => timers.forEach(clearTimeout);
      },
    };
  };

  /* ---------- STORE ---------- */
  const PRICES = {
    bronze: [4.99, 14.99, 39.99, 69.99, 119.99],
    silver: [7.99, 24.99, 64.99, 114.99, 199.99],
    gold: [12.99, 39.99, 104.99, 189.99, 329.99],
  };
  const TIERS = {
    free: [['no', 'f_ads'], ['no', 'f_games4'], ['no', 'f_no_create'], ['yes', 'f_bot'], ['no', 'f_limits']],
    bronze: [['yes', 'f_games_unl'], ['yes', 'f_create_limited'], ['yes', 'f_colors'], ['yes', 'f_bot'], ['no', 'f_novoice'], ['no', 'f_nospectate'], ['yes', 'f_block', 38]],
    silver: [['yes', 'f_games_unl'], ['yes', 'f_create_limited'], ['yes', 'f_cards'], ['yes', 'f_bot'], ['no', 'f_novoice'], ['no', 'f_nospectate'], ['yes', 'f_block', 80]],
    gold: [['yes', 'f_noads'], ['yes', 'f_voice'], ['yes', 'f_ai'], ['yes', 'f_create'], ['yes', 'f_spectate'], ['yes', 'f_emoji'], ['yes', 'f_block', 150]],
  };
  const STYLE = {
    flags: Object.keys(FLAGS).map((k) => ({ id: k, cost: 100 })),
    felts: [{ id: 'emerald', cost: 0, c: ['#127056', '#0A4637'] }, { id: 'maroon', cost: 300, c: ['#8A1538', '#4A0B1D'] }, { id: 'navy', cost: 300, c: ['#1E3A6B', '#0C1A33'] }, { id: 'sand', cost: 300, c: ['#A9825A', '#5E4428'] }],
    backs: [{ id: 'star', cost: 0 }, { id: 'sadu', cost: 250 }, { id: 'pearl', cost: 250 }],
  };

  routes.store = (params = {}) => {
    let tab = params.tab || 'plans';
    let dur = 1;
    const cur = state.lang === 'ar' ? 'ر.ق' : 'QAR';

    function plansHTML() {
      return `<div class="durations">${t('dur').map((d, i) => `<button class="${i === dur ? 'on' : ''}" data-dur="${i}">${d}</button>`).join('')}</div>
      <div class="tiers stagger">${['free', 'bronze', 'silver', 'gold'].map((tier) => {
        const isCur = state.tier === tier;
        const price = tier === 'free' ? `<b>0</b><small>${cur}</small>` : `<b>${PRICES[tier][dur]} ${cur}</b><small>${t('per', { d: t('dur')[dur] })}</small>`;
        return `<div class="tier ${tier} ${isCur ? 'current' : ''}">
          ${tier === 'gold' ? `<span class="ribbon">${t('best')}</span>` : ''}
          <div class="th"><b>${t('tier_' + tier)}</b><div class="price">${price}</div></div>
          <ul>${TIERS[tier].map(([k, key, n]) => `<li class="${k}">${k === 'yes' ? Icon.check : Icon.x}<span>${t(key, { n })}</span></li>`).join('')}</ul>
          ${isCur ? `<button class="btn btn-ghost btn-block btn-sm" disabled>${t('current_plan')}</button>`
            : tier === 'free' ? '' : `<button class="btn ${tier === 'gold' ? 'btn-gold' : 'btn-ghost'} btn-block btn-sm" data-sub="${tier}">${tier === 'gold' ? '<span class="shine"></span>' : ''}${t('subscribe')}</button>`}
        </div>`;
      }).join('')}</div>
      <p class="center-text muted" style="font-size:11px;margin:12px 18px 0">${t('price_note')}</p>`;
    }

    function tokensHTML() {
      const packs = [[500, 3.99, 0], [1200, 7.99, 20], [3000, 17.99, 25], [7000, 34.99, 40]];
      return `<div class="center-text" style="margin-bottom:16px"><small class="muted">${t('tokens_balance')}</small>
        <div style="display:flex;align-items:center;justify-content:center;gap:8px;font-size:38px;font-weight:800;color:var(--gold)"><span style="width:36px;height:36px">${Icon.coin}</span>${fmt(state.tokens)}</div></div>
        <div class="packs stagger">${packs.map(([n, p, b]) => `<div class="pack">${b ? `<span class="bonus">${t('pack_bonus', { n: b })}</span>` : ''}
          <div class="coins">${Icon.coin}${fmt(n)}</div><button class="btn btn-ghost btn-sm" data-pack="${n}">${p} ${cur}</button></div>`).join('')}</div>
        <div class="halal-note">${Icon.shield}<span>${t('halal')}</span></div>`;
    }

    function styleHTML() {
      const owned = state.owned;
      const block = (title, key, items, prev) => `<div class="sec-title" style="margin-top:4px"><h3>${title}</h3></div>
        <div class="grid-items">${items.map((it) => {
          const has = (owned[key] || []).includes(it.id);
          const using = (key === 'flags' && state.flag === it.id) || (key === 'felts' && state.felt === it.id) || (key === 'backs' && state.back === it.id);
          return `<button class="item ${using ? 'on' : ''}" data-kind="${key}" data-id="${it.id}" data-cost="${it.cost}">
            ${prev(it)}<small>${key === 'flags' ? t('flag_names')[it.id] : t((key === 'felts' ? 'felt_' : 'back_') + it.id)}</small>
            ${using ? `<span class="owned">${t('in_use')}</span>` : has ? `<span class="owned">${t('owned')}</span>` : `<span class="cost">${Icon.coin}${it.cost}</span>`}
          </button>`;
        }).join('')}</div>`;
      return block(t('flags'), 'flags', STYLE.flags, (it) => `<div class="prev">${FLAGS[it.id]}</div>`)
        + block(t('felts'), 'felts', STYLE.felts, (it) => `<div class="prev felt" style="background:radial-gradient(circle at 40% 35%, ${it.c[0]}, ${it.c[1]})"></div>`)
        + block(t('backs'), 'backs', STYLE.backs, (it) => `<div class="prev">${`<div class="card back md style-${it.id}"></div>`}</div>`)
        + `<div class="halal-note">${Icon.shield}<span>${t('halal')}</span></div>`;
    }

    return {
      html: `<div class="screen">
        ${topbar(t('store_title'), { back: '', right: tokenPill() })}
        <div class="tabs" id="tabs">
          <button data-tab="plans">${t('tab_plans')}</button><button data-tab="tokens">${t('tab_tokens')}</button><button data-tab="style">${t('tab_style')}</button>
        </div>
        <div class="scroll" id="storeBody"></div>
        ${tabbar('store')}
      </div>`,
      mount(root) {
        const body = root.querySelector('#storeBody');
        const paint = () => {
          root.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
          body.innerHTML = (tab === 'plans' ? plansHTML() : tab === 'tokens' ? tokensHTML() : styleHTML()) + '<div class="empty-gap"></div>';
          const pill = root.querySelector('.topbar .pill span'); if (pill) pill.textContent = fmt(state.tokens);
        };
        root.querySelector('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.tab; paint(); } });
        body.addEventListener('click', (e) => {
          const d = e.target.closest('[data-dur]');
          if (d) { dur = +d.dataset.dur; paint(); return; }
          const s = e.target.closest('[data-sub]');
          if (s) { state.tier = s.dataset.sub; persist(); toast(t('subscribed'), 'good'); paint(); return; }
          const p = e.target.closest('[data-pack]');
          if (p) { state.tokens += +p.dataset.pack; persist(); toast(`+${fmt(p.dataset.pack)} ${Icon.coin.replace('<svg', '<svg style="width:16px;height:16px;display:inline;vertical-align:-3px"')}`, 'good'); paint(); return; }
          const it = e.target.closest('.item');
          if (it) {
            const { kind, id } = it.dataset; const cost = +it.dataset.cost;
            const has = (state.owned[kind] || []).includes(id);
            if (!has) {
              if (state.tokens < cost) { toast(t('not_enough'), 'warn'); return; }
              state.tokens -= cost; state.owned[kind] = [...(state.owned[kind] || []), id]; toast(t('bought'), 'good');
            } else toast(t('applied'));
            if (kind === 'flags') state.flag = id; else if (kind === 'felts') state.felt = id; else state.back = id;
            persist(); paint();
          }
        });
        paint();
      },
    };
  };

  /* ---------- PROFILE ---------- */
  function policySheet(kind) {
    const titles = { terms: t('terms'), privacy: t('privacy'), disclaimer: t('disclaimer') };
    const bodyAr = {
      terms: 'مسودة توضيحية: استخدام التطبيق للترفيه فقط. ممنوع الغش أو الإساءة أو استغلال الأخطاء. التوكنز والاشتراكات ما لها قيمة نقدية وما تنصرف ولا تنحول. نقدر نوقف أي حساب يخالف الشروط.',
      privacy: 'مسودة توضيحية: نجمع أقل بيانات نحتاجها (اسم المستخدم، رقم الجوال للتسجيل، إحصائيات اللعب). ما نبيع بياناتك. تقدر تحذف حسابك من الإعدادات بأي وقت. نلتزم بقانون حماية البيانات الشخصية في قطر.',
      disclaimer: 'مسودة توضيحية: اللعبة للتسلية فقط وما فيها أي مراهنة أو ربح مالي. الإعلانات من جهات خارجية ونفلترها من المحتوى غير المناسب.',
    };
    const bodyEn = {
      terms: 'Sample draft: for entertainment only. No cheating, abuse or exploiting bugs. Tokens and subscriptions have no cash value and cannot be cashed out or transferred. Accounts that break the rules may be suspended.',
      privacy: 'Sample draft: we collect the minimum we need (username, phone for sign-in, game stats). We never sell your data. You can delete your account from settings at any time. Compliant with Qatar\'s personal data protection law.',
      disclaimer: 'Sample draft: the game is for fun only, with no betting or cash prizes. Ads come from third parties and are filtered for inappropriate content.',
    };
    sheet(`<h2>${titles[kind]}</h2><p>${(state.lang === 'ar' ? bodyAr : bodyEn)[kind]}</p><button class="btn btn-ghost btn-block" data-close>${t('later')}</button>`);
  }

  routes.profile = () => {
    const S = state.stats;
    const themeName = t('theme_' + state.theme);
    return {
      html: `<div class="screen">
        ${topbar(t('profile_title'), { back: '', right: `<span class="chip">${t('demo_tag')}</span>` })}
        <div class="scroll stagger">
          <div><div class="cover"></div>
          <div class="profile-hero">${avatar(state.lang === 'ar' ? 'س' : 'S', 'me', 'lg', FLAGS[state.flag])}
            <h2>${t('player_name')}</h2><small>${t('level', { n: 23 })} · ${t('member_since')}</small>
            <div style="margin-top:8px">${state.tier !== 'free' ? `<span class="chip gold">${Icon.crown}${t('tier_' + state.tier)}</span>` : `<span class="chip">${t('tier_free')}</span>`}</div>
          </div></div>
          <div class="stats">
            <div class="stat"><b>${S.games}</b><small>${t('games_played')}</small></div>
            <div class="stat"><b>${S.wins}</b><small>${t('wins')}</small></div>
            <div class="stat"><b>${S.buracos}</b><small>${t('buracos')}</small></div>
            <div class="stat"><b>${S.bestStreak}</b><small>${t('best_streak')}</small></div>
          </div>
          <div class="sec-title"><h3>${t('nav_profile')}</h3></div>
          <div class="panel">
            <button class="row" data-go="streak"><span class="ri" style="color:#FF9F43">${Icon.flame}</span><span class="rt"><b>${t('streak')}</b><small>${t('streak_title', { n: state.streak })}</small></span><span class="chev">${Icon.fwd}</span></button>
            <button class="row" id="subRow"><span class="ri">${Icon.crown}</span><span class="rt"><b>${t('subscription')}</b><small>${t('tier_' + state.tier)}</small></span><span class="chev">${Icon.fwd}</span></button>
            <button class="row" id="blockRow"><span class="ri">${Icon.block}</span><span class="rt"><b>${t('blocked')}</b><small>${t('blocked_sub', { n: 3 })}</small></span><span class="chev">${Icon.fwd}</span></button>
            <button class="row" id="repRow"><span class="ri">${Icon.flag}</span><span class="rt"><b>${t('report_reasons')}</b><small>${t('report_sub')}</small></span><span class="chev">${Icon.fwd}</span></button>
          </div>
          <div class="sec-title"><h3>${t('settings')}</h3></div>
          <div class="panel">
            <button class="row" id="langRow"><span class="ri">${Icon.globe}</span><span class="rt"><b>${t('language')}</b><small>${t('lang_value')}</small></span><span class="chip">${state.lang === 'ar' ? 'EN' : 'ع'}</span></button>
            <button class="row" id="themeRow"><span class="ri">${Icon.palette}</span><span class="rt"><b>${t('theme')}</b><small>${themeName}</small></span><span class="chev">${Icon.fwd}</span></button>
            <button class="row" id="notifRow"><span class="ri">${Icon.bell}</span><span class="rt"><b>${t('notifications')}</b></span><span class="toggle ${state.notifications ? 'on' : ''}"></span></button>
          </div>
          <div class="sec-title"><h3>${t('policies')}</h3></div>
          <div class="panel">
            <button class="row" data-doc="terms"><span class="ri">${Icon.doc}</span><span class="rt"><b>${t('terms')}</b></span><span class="chev">${Icon.fwd}</span></button>
            <button class="row" data-doc="privacy"><span class="ri">${Icon.shield}</span><span class="rt"><b>${t('privacy')}</b></span><span class="chev">${Icon.fwd}</span></button>
            <button class="row" data-doc="disclaimer"><span class="ri">${Icon.info}</span><span class="rt"><b>${t('disclaimer')}</b></span><span class="chev">${Icon.fwd}</span></button>
            <button class="row" data-go="splash"><span class="ri" style="color:var(--danger)">${Icon.logout}</span><span class="rt"><b>${t('logout')}</b></span></button>
          </div>
          <div class="empty-gap"></div>
        </div>
        ${tabbar('profile')}
      </div>`,
      mount(root) {
        const $ = (s) => root.querySelector(s);
        $('#subRow').addEventListener('click', () => go('store', { tab: 'plans' }));
        $('#blockRow').addEventListener('click', () => sheet(`<h2>${t('blocked')}</h2>
          ${['أبو ناصر', 'Gamer_77', 'ملك البراكو'].map((n, i) => `<div class="row" style="padding:12px 0">${avatar(n[0], ['right', 'left', 'partner'][i], 'sm')}<span class="rt"><b>${n}</b></span><button class="btn btn-ghost btn-sm" data-close>${state.lang === 'ar' ? 'فك الحظر' : 'Unblock'}</button></div>`).join('')}
          <p style="margin-top:12px">${t('f_block', { n: state.tier === 'gold' ? 150 : state.tier === 'silver' ? 80 : 38 })}</p>`));
        $('#repRow').addEventListener('click', () => sheet(`<h2>${t('report_reasons')}</h2><div class="phrases">${(state.lang === 'ar'
          ? ['غش', 'ألفاظ مسيئة', 'طلوع متكرر', 'لعب بطيء', 'طلب باون وهمي', 'اسم غير لائق']
          : ['Cheating', 'Abusive language', 'Leaving often', 'Slow play', 'Fake bawan calls', 'Bad username']).map((r) => `<button data-close>${r}</button>`).join('')}</div>`));
        $('#langRow').addEventListener('click', () => { state.lang = state.lang === 'ar' ? 'en' : 'ar'; App.applyLang(); persist(); App.render('profile'); });
        $('#themeRow').addEventListener('click', () => {
          sheet(`<h2>${t('theme')}</h2><div class="panel" style="margin:0">${['majlis', 'national', 'ramadan'].map((th) =>
            `<button class="row" data-th="${th}"><span class="ri">${th === 'ramadan' ? Icon.moon : th === 'national' ? FLAGS.qa : Icon.star}</span><span class="rt"><b>${t('theme_' + th)}</b></span>${state.theme === th ? `<span class="chip gold">${Icon.check}</span>` : ''}</button>`).join('')}</div>`);
          document.querySelectorAll('#overlay [data-th]').forEach((b) => b.addEventListener('click', () => {
            state.theme = b.dataset.th; App.applyTheme(); persist(); App.closeOverlay(); App.render('profile');
          }));
        });
        $('#notifRow').addEventListener('click', () => { state.notifications = !state.notifications; persist(); App.render('profile'); });
        root.querySelectorAll('[data-doc]').forEach((b) => b.addEventListener('click', () => policySheet(b.dataset.doc)));
      },
    };
  };

  /* ---------- STREAK ---------- */
  routes.streak = () => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const start = new Date(today); start.setDate(start.getDate() - 21 - today.getDay());
    const cells = [];
    for (let i = 0; i < 28; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const diff = Math.round((today - d) / 86400000);
      const cls = diff === 0 ? 'today' : diff > 0 && diff <= state.streak ? 'on' : '';
      cells.push(`<div class="d ${cls}">${d.getDate()}</div>`);
    }
    const ms = t('ms');
    return {
      html: `<div class="screen">
        ${topbar(t('streak_screen'))}
        <div class="scroll stagger">
          <div class="streak-big"><div class="fl">${Icon.flame}</div><b>${state.streak}</b><small>${t('streak_days_lbl')}</small></div>
          <div class="rule-note" style="margin-top:16px">${t('streak_rule')}</div>
          <div class="sec-title"><h3>${t('this_month')}</h3></div>
          <div class="cal">${t('days').map((d) => `<div class="h">${d}</div>`).join('')}${cells.join('')}</div>
          <div class="sec-title"><h3>${t('rewards')}</h3></div>
          <div class="milestones">${ms.map(([n, u, r]) => `<div class="ms ${state.streak >= +n ? 'done' : ''}"><b>${n}</b><small>${u}</small><small style="color:var(--text);font-weight:600">${r}</small>${state.streak >= +n ? `<small style="color:var(--success)">✓</small>` : ''}</div>`).join('')}</div>
          <div class="pad" style="margin-top:20px"><button class="btn btn-gold btn-block" data-go="lobby"><span class="shine"></span>${t('play_now')}</button></div>
          <div class="empty-gap"></div>
        </div>
      </div>`,
    };
  };

  /* ---------- CALCULATOR ---------- */
  routes.calc = () => {
    const C = state.calc;
    const names = () => [C.a || t('us'), C.b || t('them')];
    return {
      html: `<div class="screen">
        ${topbar(t('calc_title'), { right: `<button class="btn btn-ghost btn-sm" id="reset">${Icon.undo}${t('calc_new')}</button>` })}
        <div class="scroll">
          <div class="field" style="margin-top:4px"><label>${t('target_lbl')}</label>
            <div class="seg" id="tgt">${[1500, 2000].map((v) => `<button data-v="${v}" class="${C.target === v ? 'on' : ''}">${v}</button>`).join('')}</div></div>
          <div class="calc-teams" id="teams"></div>
          <div class="calc-entry">
            <div style="position:relative"><input id="inA" inputmode="numeric" placeholder="0"><button class="chip" data-sign="inA" style="position:absolute;top:12px;left:8px;height:28px">±</button></div>
            <div style="position:relative"><input id="inB" inputmode="numeric" placeholder="0"><button class="chip" data-sign="inB" style="position:absolute;top:12px;left:8px;height:28px">±</button></div>
            <button class="btn btn-gold" id="add" aria-label="add">${Icon.plus}</button>
          </div>
          <p class="center-text muted" style="font-size:12px;margin:10px 18px 0">${t('calc_hint')}</p>
          <div class="rounds" id="rounds"></div>
          <div class="empty-gap"></div>
        </div>
      </div>`,
      mount(root) {
        const $ = (s) => root.querySelector(s);
        const paint = () => {
          const [na, nb] = names();
          const ta = C.rounds.reduce((s, r) => s + r[0], 0), tb = C.rounds.reduce((s, r) => s + r[1], 0);
          const pct = (v) => Math.max(0, Math.min(100, (v / C.target) * 100));
          $('#teams').innerHTML = [[na, ta, 'a'], [nb, tb, 'b']].map(([n, v, k]) => `<div class="calc-team ${v > (k === 'a' ? tb : ta) ? 'lead' : ''}">
            <input class="nm" data-k="${k}" value="${n}"><div class="total">${fmt(v)}</div><div class="bar"><i style="width:${pct(v)}%"></i></div></div>`).join('');
          $('#rounds').innerHTML = C.rounds.map((r, i) => `<div class="r"><span>${t('round_n', { n: i + 1 })}</span><span class="${r[0] < 0 ? 'neg' : ''}" dir="ltr">${r[0]}</span><span class="${r[1] < 0 ? 'neg' : ''}" dir="ltr">${r[1]}</span><button data-del="${i}">${Icon.trash}</button></div>`).reverse().join('');
          root.querySelectorAll('.nm').forEach((inp) => inp.addEventListener('change', () => { C[inp.dataset.k] = inp.value.trim(); persist(); }));
          return [ta, tb];
        };
        paint();
        $('#tgt').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; C.target = +b.dataset.v; persist(); $('#tgt').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); paint(); });
        root.querySelectorAll('[data-sign]').forEach((b) => b.addEventListener('click', () => {
          const inp = $('#' + b.dataset.sign); const v = inp.value.trim();
          inp.value = v.startsWith('-') ? v.slice(1) : '-' + (v || '');
        }));
        $('#add').addEventListener('click', () => {
          const a = parseInt($('#inA').value, 10) || 0, b = parseInt($('#inB').value, 10) || 0;
          if (!a && !b) { return; }
          C.rounds.push([a, b]); persist(); $('#inA').value = ''; $('#inB').value = '';
          const [ta, tb] = paint();
          if (ta >= C.target || tb >= C.target) {
            const [na, nb] = names();
            const w = ta === tb ? null : ta > tb ? na : nb;
            if (w) modal(`<div class="winner-crown">${Icon.crown}</div><h2>${t('winner', { name: w })}</h2><p>${fmt(ta)} — ${fmt(tb)}</p><div class="actions"><button class="btn btn-gold btn-block" data-close>OK</button></div>`);
          }
        });
        $('#rounds').addEventListener('click', (e) => { const d = e.target.closest('[data-del]'); if (d) { C.rounds.splice(+d.dataset.del, 1); persist(); paint(); } });
        $('#reset').addEventListener('click', () => { C.rounds = []; persist(); paint(); toast(t('calc_reset')); });
      },
    };
  };

  /* ---------- LEAGUES / TEAMS ---------- */
  routes.leagues = () => {
    const rows = state.lang === 'ar'
      ? [['ملك البراكو', 'right', 2840], ['نوف', 'partner', 2610], ['بو راشد', 'left', 2455], [t('player_name'), 'me', 2390], ['مشعل', 'partner', 2120], ['Gamer_77', 'right', 1985]]
      : [['BuracoKing', 'right', 2840], ['Noof', 'partner', 2610], ['Bu Rashid', 'left', 2455], [t('player_name'), 'me', 2390], ['Meshal', 'partner', 2120], ['Gamer_77', 'right', 1985]];
    return {
      html: `<div class="screen">
        ${topbar(t('leagues_title'), { back: '', right: `<span class="chip gold">${t('soon')}</span>` })}
        <div class="scroll stagger">
          <div class="coming">${Icon.trophy}<b>${t('leagues_soon')}</b><p>${t('leagues_desc')}</p></div>
          <div class="sec-title"><h3>${t('this_week')}</h3></div>
          <div class="ladder">${rows.map(([n, w, p], i) => `<div class="lr ${w === 'me' ? 'me' : ''}"><span class="rk">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>${avatar(n[0], w, 'sm')}<b style="font-size:14px">${n}</b><span class="pt">${t('pts', { n: fmt(p) })}</span></div>`).join('')}</div>
          <div class="empty-gap"></div>
        </div>
        ${tabbar('leagues')}
      </div>`,
    };
  };

  routes.teams = () => ({
    html: `<div class="screen">
      ${topbar(t('teams_title'), { back: '', right: `<span class="chip gold">${t('soon')}</span>` })}
      <div class="scroll stagger">
        <div class="coming">${Icon.users}<b>${t('teams_soon')}</b><p>${t('teams_desc')}</p></div>
        <div class="panel" style="margin-top:14px;padding:16px;display:flex;align-items:center;gap:12px">
          <div style="display:flex">${['me', 'partner', 'right', 'left'].map((w, i) => `<div style="margin-inline-start:${i ? -10 : 0}px">${avatar(['س', 'م', 'ن', 'ر'][i], w, 'sm')}</div>`).join('')}</div>
          <div style="flex:1"><b>${state.lang === 'ar' ? 'شباب الدوحة' : 'Doha Crew'}</b><br><small class="muted">${state.lang === 'ar' ? '4 أعضاء · المركز 12' : '4 members · Rank 12'}</small></div>
          <span class="chip">${Icon.chat}</span>
        </div>
        <div class="pad" style="margin-top:16px"><button class="btn btn-ghost btn-block" id="mk">${Icon.plus}${state.lang === 'ar' ? 'سوّ فريق' : 'Create a team'}</button></div>
      </div>
      ${tabbar('teams')}
    </div>`,
    mount(root) { root.querySelector('#mk').addEventListener('click', () => toast(t('feature_soon'))); },
  });

  App.policySheet = policySheet;
})();
