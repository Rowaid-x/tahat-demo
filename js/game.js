/* Playable Brazilian (Buraco) table vs 3 bots: draw, meld, add, discard, pozo, close, scoring, 75 rule. */
(function () {
  const { state, routes, toast, sheet, modal, go, persist, avatar, FLAGS, vibrate } = App;
  const C = Cards;
  const H = (c, o) => CardView.html(c, o);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fmt = (n) => Number(n).toLocaleString('en-US');

  let G = null;     // game state
  let root = null;  // screen element
  let alive = false;
  if (location.search.includes('debug')) window.__tahat = { G: () => G, canLeave, blockReason, canEmptyByDiscard }; // test hook: open with ?debug

  /* ---------------- setup ---------------- */
  function newGame(params) {
    const ar = state.lang === 'ar';
    G = {
      mode: params.mode || 'pro',
      target: params.target || '2000',
      pozoMode: params.pozo || 'indirect',
      scenario: params.scenario || 'normal',
      players: [
        { id: 0, who: 'me', name: t('you'), letter: ar ? 'س' : 'S', flag: FLAGS[state.flag], team: 0, hand: [], bot: false },
        { id: 1, who: 'right', name: t('bot_right'), letter: ar ? 'ن' : 'N', flag: FLAGS.sa, team: 1, hand: [], bot: true },
        { id: 2, who: 'partner', name: t('bot_partner'), letter: ar ? 'م' : 'M', flag: FLAGS.qa, team: 0, hand: [], bot: true },
        { id: 3, who: 'left', name: t('bot_left'), letter: ar ? 'ر' : 'R', flag: FLAGS.kw, team: 1, hand: [], bot: true },
      ],
      teams: [newTeam(), newTeam()],
      round: 0,
      starter: 0,
      log: [],
    };
    if (G.scenario === '75') { G.teams[0].score = 1050; G.teams[1].score = 980; }
    newRound();
  }
  function newTeam() { return { score: 0, melds: [], tookPozo: false, pozoCount: 0, opened: false, minOpen: 75 }; }

  function newRound() {
    G.round++;
    G.teams.forEach((tm) => Object.assign(tm, { melds: [], tookPozo: false, pozoCount: 0, opened: false, minOpen: 75 }));
    C.setMode(G.mode);
    G.lockId = null;
    const deck = C.makeDeck(G.mode);
    G.players.forEach((p) => (p.hand = []));
    if (G.scenario === '75' && G.round === 1) {
      const want = [['H', 3], ['H', 4], ['H', 5], ['D', 13], ['C', 13], ['S', 13], ['S', 10], ['S', 11], ['S', 12], ['H', 1], ['C', 7]];
      want.forEach(([s, r]) => { const i = deck.findIndex((c) => c.s === s && c.r === r); G.players[0].hand.push(deck.splice(i, 1)[0]); });
    }
    for (let k = 0; k < 11; k++) G.players.forEach((p) => { if (p.hand.length < 11) p.hand.push(deck.pop()); });
    G.pozos = [{ cards: deck.splice(0, 11), taken: false }, { cards: deck.splice(0, 11), taken: false }];
    G.discard = G.mode === 'classic' ? [deck.pop()] : [];
    G.stock = deck;
    G.order = [0, 1, 2, 3]; // counter-clockwise: me → right → partner → left
    G.turnIdx = G.round === 1 ? 0 : (G.starter + G.round - 1) % 4;
    G.phase = 'intro';
    G.dealt = false;
    G.cutting = false;
    G.selected = new Set();
    G.staged = [];
    G.newIds = new Set();
    G.over = false;
    sortHand(G.players[0]);
  }

  const cur = () => G.players[G.order[G.turnIdx]];
  const me = () => G.players[0];
  const teamOf = (p) => G.teams[p.team];
  const needOpen = (tm) => tm.score >= 1000 && !tm.opened;
  const availablePozo = () => G.pozos.find((z) => !z.taken);
  const hasBuraco = (tm) => tm.melds.some((m) => m.cards.length >= 7);

  function sortHand(p) {
    const order = { S: 0, H: 1, C: 2, D: 3, J: 4 };
    p.hand.sort((a, b) => {
      const wa = C.isWild(a) ? 1 : 0, wb = C.isWild(b) ? 1 : 0;
      if (wa !== wb) return wa - wb;
      if (order[a.s] !== order[b.s]) return order[a.s] - order[b.s];
      return (a.r === 1 ? 14 : a.r) - (b.r === 1 ? 14 : b.r);
    });
  }

  /* --------------- legality helpers --------------- */
  /* Pro rule (Buraco Plus Professional, confirmed by the client): the team must already have a buraco (7+, clean or dirty)
     before it can take the pozo ("المية"). Order: buraco → empty your hand (direct / indirect) → take the pozo. Classic: no such rule. */
  const pozoReady = (tm, willHaveBuraco = false) => G.mode !== 'pro' || hasBuraco(tm) || willHaveBuraco;
  /* Pro rule (Buraco Plus): a team may take the second pozo too, only "on the fly" (by melding out), and only if the other team has not taken one. */
  function canTakeSecondPozo(p) {
    const tm = teamOf(p), other = G.teams[1 - p.team];
    return G.mode === 'pro' && !!availablePozo() && tm.pozoCount === 1 && other.pozoCount === 0;
  }
  function canEmptyByMeld(p, willHaveBuraco) {
    const tm = teamOf(p);
    if (!tm.tookPozo && availablePozo()) return pozoReady(tm, willHaveBuraco);
    if (tm.tookPozo && (hasBuraco(tm) || willHaveBuraco) && G.mode === 'pro' && G.pozoMode === 'direct') return true;
    if (canTakeSecondPozo(p)) return true;
    return false;
  }
  function canEmptyByDiscard(p, card, willHaveBuraco = false) {
    const tm = teamOf(p);
    const buraco = hasBuraco(tm) || willHaveBuraco;
    if (tm.tookPozo && buraco) return !(G.mode === 'classic' && card && C.isWild(card)) ? 'close' : false;
    if (!tm.tookPozo && availablePozo() && G.pozoMode === 'indirect' && pozoReady(tm, willHaveBuraco)) return 'pozo';
    return false;
  }
  function canLeave(p, remaining, willHaveBuraco = false) {
    if (remaining >= 2) return true;
    if (remaining === 1) return !!canEmptyByDiscard(p, p.hand.find((c) => !C.isWild(c)), willHaveBuraco);
    return canEmptyByMeld(p, willHaveBuraco);
  }
  /* Which message explains why the player can't empty their hand this way. */
  function blockReason(p, remaining, willHaveBuraco = false, card = null) {
    const tm = teamOf(p);
    if (!tm.tookPozo && availablePozo()) {
      if (!pozoReady(tm, willHaveBuraco)) return 'pozo_needs_buraco';
      return remaining === 1 && G.pozoMode === 'direct' ? 'direct_only' : 'keep_one';
    }
    if (!tm.tookPozo || (!hasBuraco(tm) && !willHaveBuraco)) return 'need_buraco';
    if (remaining === 1 && card && C.isWild(card)) return 'no_wild_close';
    return 'keep_one';
  }

  /* --------------- state mutations --------------- */
  function removeFromHand(p, cards) {
    const ids = new Set(cards.map((c) => c.id));
    p.hand = p.hand.filter((c) => !ids.has(c.id));
  }

  function commitMeld(p, cards) {
    const a = C.analyze(cards);
    const tm = teamOf(p);
    const meld = { id: 'm' + Math.random().toString(36).slice(2, 8), type: a.type, suit: a.suit, rank: a.rank, cards: a.cards, dirty: a.wild, fresh: true };
    tm.melds.push(meld);
    tm.opened = true;
    removeFromHand(p, cards);
    announceBuraco(meld, 0);
    return meld;
  }

  function addToMeld(p, meld, cards) {
    const before = meld.cards.length;
    const a = C.extend(meld, cards);
    meld.cards = a.cards;
    meld.dirty = G.mode === 'pro' ? (meld.dirty || a.wild) : a.wild;
    meld.fresh = true;
    removeFromHand(p, cards);
    announceBuraco(meld, before);
  }

  function announceBuraco(meld, before) {
    if (G.mode === 'pro' && meld.type === 'set' && meld.rank === 2 && meld.cards.length >= 7 && before < 7) {
      const ti = G.teams.findIndex((tm) => tm.melds.includes(meld));
      return instantWin(ti);
    }
    if (before < 7 && meld.cards.length >= 7) {
      setTimeout(() => {
        toast((meld.dirty ? '✨ ' + t('buraco_dirty') : '🌟 ' + t('buraco_clean')), 'good'); vibrate(40);
      }, 120);
    }
  }

  function takePozo(p) {
    const z = availablePozo();
    if (!z) return false;
    z.taken = true;
    teamOf(p).tookPozo = true;
    teamOf(p).pozoCount += 1;
    p.hand.push(...z.cards);
    if (!p.bot) { z.cards.forEach((c) => G.newIds.add(c.id)); sortHand(p); }
    return true;
  }

  function ensureStock() {
    if (G.stock.length) return true;
    const z = availablePozo();
    if (z) { z.taken = true; G.stock = z.cards; toast(t('pozo_to_stock')); return true; }
    return false;
  }

  /* --------------- rendering --------------- */
  function screenHTML() {
    return `<div class="screen game land" data-felt="${state.felt}">
      <div class="national-band"></div>
      <div class="g-top">
        <button class="icon-btn" id="leave" aria-label="leave">${Icon.close}</button>
        <div class="g-score" id="score"></div>
        <div class="g-spacer"></div>
        <button class="icon-btn" id="bSort" aria-label="sort">${Icon.cards}</button>
        <button class="icon-btn" id="mic" aria-label="mic">${Icon.micOff}</button>
        <button class="icon-btn" id="chat" aria-label="chat">${Icon.smile}</button>
      </div>
      <div class="g-board" id="board">
        <div id="seats"></div>
        <div class="g-mid">
          <section class="band us"><span class="band-lbl">${t('our_melds')} <b id="usPts"></b></span><div class="melds-zone us" id="usMelds"></div></section>
          <div class="center" id="center"></div>
          <section class="band them"><span class="band-lbl">${t('their_melds')} <b id="themPts"></b></span><div class="melds-zone them" id="themMelds"></div></section>
        </div>
      </div>
      <div class="g-bottom" id="bottom">
        <div class="g-hint" id="hint"></div>
        <div class="staged" id="staged"></div>
        <div class="g-hand-row">
          <div class="hand-wrap" id="handWrap"><div class="hand" id="hand"></div></div>
          <div class="actions-bar" id="actions"></div>
        </div>
      </div>
      <div class="rotate-prompt" id="rotate">
        <div class="rot-ico">${Icon.phone}</div>
        <b>${t('rotate_title')}</b>
        <p>${t('rotate_body')}</p>
        <button class="btn btn-ghost btn-sm" data-go="lobby" data-back>${t('go_back')}</button>
      </div>
    </div>`;
  }

  const $ = (s) => (root ? root.querySelector(s) : null);

  function paint() {
    if (!alive) return;
    paintScore(); paintSeats(); paintMelds(); paintCenter(); paintBottom();
  }

  function paintScore() {
    const tg = G.target === 'hand' ? t('hand') : G.target;
    $('#score').innerHTML = `
      <div class="sc us"><small>${t('us')}</small><b>${fmt(G.teams[0].score)}</b></div>
      <div class="sc"><small>${t(G.mode)}</small><b style="font-size:13px">${tg}</b></div>
      <div class="sc"><small>${t('them')}</small><b>${fmt(G.teams[1].score)}</b></div>`;
  }

  function paintSeats() {
    const wrap = $('#seats');
    if (!wrap.children.length) {
      const seat = (p, pos) => `<div class="seat ${pos}" id="seat-${p.id}">
        <div class="ring">${avatar(p.letter, p.who, '', p.flag)}<svg class="timer" viewBox="0 0 56 56"><circle cx="28" cy="28" r="24"/></svg></div>
        ${pos === 'partner' ? `<span class="team-tag">${t('partner_tag')}</span>` : ''}
        <span class="nm">${p.name}</span>
        <span class="cnt">${Icon.cards.replace('<svg', '<svg style="width:12px;height:12px"')}<b></b></span>
      </div>`;
      wrap.innerHTML = seat(G.players[2], 'partner') + seat(G.players[1], 'right') + seat(G.players[3], 'left');
    }
    const turnId = cur().id;
    [1, 2, 3].forEach((id) => {
      const el = $('#seat-' + id);
      el.classList.toggle('turn', turnId === id && !G.over && G.dealt);
      el.querySelector('.cnt b').textContent = G.dealt ? G.players[id].hand.length : 0;
    });
  }

  /* A meld is a vertical column (top to bottom), with a counter on top: n/7 until it becomes a buraco. */
  function meldHTML(m, small, clickable) {
    const st = C.buracoState(m);
    const n = m.cards.length;
    const count = st ? `${st === 'clean' ? '★' : '✓'} ${n}` : `${n}/7`;
    const cls = `meld col ${st ? 'buraco ' + st : ''} ${clickable ? 'target' : ''} ${m.fresh ? 'flash' : ''}`;
    m.fresh = false;
    return `<div class="${cls}" data-meld="${m.id}"><span class="mcount">${count}</span>${m.cards.map((c) => H(c, { cls: 'strip' })).join('')}</div>`;
  }

  /* Squeeze the overlap of meld columns so a 7+ card meld always fits the band height. */
  function fitMelds(zone, melds) {
    const card = zone.querySelector('.card');
    if (!card) return;
    const cardH = card.getBoundingClientRect().height;
    const avail = zone.clientHeight - 22;
    const longest = Math.max(7, ...melds.map((m) => m.cards.length));
    const step = Math.max(11, Math.min(cardH * 0.36, (avail - cardH) / (longest - 1)));
    zone.style.setProperty('--vstep', step + 'px');
  }

  function paintMelds() {
    const myTurnPlay = cur().id === 0 && G.phase === 'play' && !G.over;
    const canAdd = myTurnPlay && G.selected.size > 0;
    $('#themMelds').innerHTML = G.teams[1].melds.map((m) => meldHTML(m, true, false)).join('');
    $('#usMelds').innerHTML = G.teams[0].melds.length
      ? G.teams[0].melds.map((m) => meldHTML(m, false, canAdd)).join('')
      : (needOpen(G.teams[0]) ? `<span class="zone-empty">${t('need_open', { n: G.teams[0].minOpen })}</span>` : '');
    fitMelds($('#themMelds'), G.teams[1].melds);
    fitMelds($('#usMelds'), G.teams[0].melds);
    const pts = (tm) => tm.melds.reduce((s, m) => s + C.sumPoints(m.cards, G.mode) + C.buracoBonus(m), 0);
    $('#themPts').textContent = G.teams[1].melds.length ? pts(G.teams[1]) : '';
    $('#usPts').textContent = G.teams[0].melds.length ? pts(G.teams[0]) : '';
  }

  function paintCenter() {
    const myDraw = cur().id === 0 && G.phase === 'draw' && !G.over;
    const top = G.dealt ? G.discard.slice(-3) : [];
    const stockN = G.dealt ? G.stock.length : G.stock.length + 66 + G.discard.length;
    const pozo = (i) => {
      const z = G.pozos[i];
      return `<div class="pozo ${z.taken ? 'taken' : ''} ${G.dealt ? '' : 'pending'}" id="pozo${i}">${H(null, { back: true })}${H(null, { back: true })}${H(null, { back: true })}<span class="pl">11</span></div>`;
    };
    const locked = G.dealt && !G.teams[0].tookPozo && !!availablePozo() && !pozoReady(G.teams[0]);
    $('#center').innerHTML = `
      <div class="pile pozo-pile ${locked ? 'locked' : ''}"><div class="pozos">${pozo(0)}${pozo(1)}</div><span class="lbl">${locked ? '🔒 ' + t('pozo_lock') : t('pozo')}</span></div>
      <div class="pile-row">
        <div class="pile"><div class="stock ${myDraw ? 'can' : ''}" id="stock">${H(null, { back: true })}${H(null, { back: true })}${H(null, { back: true })}<span class="n">${stockN}</span></div><span class="lbl">${t('stock')}</span></div>
        <div class="pile"><div class="discard ${myDraw && G.discard.length ? 'can' : ''}" id="discard">${top.length ? top.map((c) => H(c)).join('') : `<div class="empty">${t('discard_lbl')}</div>`}</div><span class="lbl">${t('discard_lbl')} · ${G.dealt ? G.discard.length : 0}</span></div>
      </div>`;
  }

  function paintBottom() {
    const p = me();
    const myTurn = cur().id === 0 && !G.over && G.phase !== 'intro';
    $('#bottom').classList.toggle('my-turn', myTurn);
    $('#staged').innerHTML = G.staged.map((g) => `<div class="meld small">${C.analyze(g).cards.map((c) => H(c, { size: 'sm' })).join('')}</div>`).join('');
    // actions
    let hint = '', btns = '';
    const tm = G.teams[0];
    if (G.phase === 'intro') hint = G.cutting ? t('cut_hint') : t('dealing');
    else if (!myTurn) hint = G.over ? '' : t('waiting', { name: cur().name });
    else if (G.phase === 'draw') hint = t('turn_draw');
    else {
      const sel = G.selected.size;
      if (needOpen(tm)) {
        const tot = G.staged.flat().reduce((s, c) => s + C.points(c, G.mode), 0) + selectedCards().reduce((s, c) => s + C.points(c, G.mode), 0);
        hint = t('open_total', { n: tot, m: tm.minOpen });
      } else hint = sel ? (tm.melds.length ? t('tap_meld_to_add') : t('turn_play_sel', { n: sel })) : t('turn_play');
      if (needOpen(tm)) btns += `<button class="btn btn-ghost" id="bStage" ${sel >= 3 ? '' : 'disabled'}>${t('btn_stage')}</button>`;
      btns += `<button class="btn btn-gold" id="bMeld" ${sel >= 3 || G.staged.length ? '' : 'disabled'}>${t('btn_meld')}</button>`;
      btns += `<button class="btn btn-ghost" id="bDiscard" ${sel === 1 ? '' : 'disabled'}>${t('btn_discard')}</button>`;
    }
    $('#hint').textContent = hint;
    $('#actions').innerHTML = btns;
    // hand
    const stagedIds = new Set(G.staged.flat().map((c) => c.id));
    const cards = G.dealt ? p.hand.filter((c) => !stagedIds.has(c.id)) : [];
    const hand = $('#hand');
    hand.classList.toggle('many', cards.length > 13);
    hand.innerHTML = cards.map((c) => H(c, { cls: `${G.selected.has(c.id) ? 'sel' : ''} ${G.newIds.has(c.id) ? 'new' : ''} ${dragIds && dragIds.has(c.id) ? 'gone' : ''}` })).join('');
    G.newIds.clear();
    fitHand(hand, cards.length);
  }

  /* Spread the hand so every card fits the screen width (no sideways scrolling). */
  function fitHand(hand, n) {
    const first = hand.firstElementChild;
    if (!first || n < 2) return;
    const cw = first.getBoundingClientRect().width;
    const avail = $('#handWrap').clientWidth - 16;
    const step = Math.max(14, Math.min(cw * 0.55, (avail - cw) / (n - 1)));
    hand.style.setProperty('--step', step + 'px');
  }

  /* --------------- drag & drop: tap to select, drag to throw / meld / add / rearrange --------------- */
  /* The dragged card lifts out of the hand, follows the finger with a little inertia and tilt,
     and then lands where it was dropped (pile, meld, new slot) or glides back if the move isn't allowed. */
  let dragIds = null; // cards currently lifted out of the hand (kept hidden across repaints)

  const rectOf = (els) => {
    const list = (Array.isArray(els) ? els : [els]).filter(Boolean).map((n) => n.getBoundingClientRect()).filter((r) => r.width);
    if (!list.length) return null;
    const l = Math.min(...list.map((r) => r.left)), t = Math.min(...list.map((r) => r.top));
    const rr = Math.max(...list.map((r) => r.right)), b = Math.max(...list.map((r) => r.bottom));
    return { left: l, top: t, width: rr - l, height: b - t };
  };

  /* Animate the ghost itself onto a target rect, then remove it. */
  function landGhost(g, r, { ms = 240, scale = 1, fade = false } = {}) {
    return new Promise((res) => {
      if (!g) return res();
      if (!r || !alive) { g.remove(); return res(); }
      const d = document.getElementById('device').getBoundingClientRect();
      const ease = 'cubic-bezier(.2,.9,.3,1)';
      g.style.transition = `left ${ms}ms ${ease}, top ${ms}ms ${ease}, transform ${ms}ms ${ease}, opacity ${ms}ms ease-in`;
      g.getBoundingClientRect();
      g.style.left = (r.left - d.left + r.width / 2) + 'px';
      g.style.top = (r.top - d.top + r.height / 2) + 'px';
      g.style.transform = `translate(-50%,-50%) rotate(0deg) scale(${scale})`;
      if (fade) g.style.opacity = '0';
      setTimeout(() => { g.remove(); res(); }, ms + 20);
    });
  }

  /* Re-render the hand and let every card slide from where it was to where it is now. */
  function flipHand(fn) {
    const before = new Map();
    const h1 = $('#hand');
    if (h1) h1.querySelectorAll('.card').forEach((n) => { const r = n.getBoundingClientRect(); if (r.width) before.set(n.dataset.id, r.left); });
    fn();
    const h2 = $('#hand');
    if (!h2 || !h2.animate) return;
    h2.querySelectorAll('.card').forEach((n) => {
      const x0 = before.get(n.dataset.id);
      if (x0 == null) return;
      const dx = x0 - n.getBoundingClientRect().left;
      if (Math.abs(dx) > 1) n.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], { duration: 280, easing: 'cubic-bezier(.2,.9,.3,1)' });
    });
  }

  function setupDrag() {
    const hand = $('#hand');
    const device = document.getElementById('device');
    let drag = null;
    let hover = null;
    const devPt = (x, y) => { const d = device.getBoundingClientRect(); return { x: x - d.left, y: y - d.top }; };
    const handEls = () => [...$('#hand').querySelectorAll('.card')];

    const onDown = (e) => {
      const el = e.target.closest('.card');
      if (!el || !alive || drag || (e.button !== undefined && e.button !== 0)) return;
      drag = { id: +el.dataset.id, el, x0: e.clientX, y0: e.clientY, moved: false, pid: e.pointerId };
    };

    function startDrag(e) {
      drag.moved = true;
      drag.ids = G.selected.has(drag.id) ? me().hand.filter((c) => G.selected.has(c.id)).map((c) => c.id) : [drag.id];
      const cards = me().hand.filter((c) => drag.ids.includes(c.id));
      const r = drag.el.getBoundingClientRect();
      const g = document.createElement('div');
      g.className = 'drag-ghost';
      g.style.setProperty('--gw', drag.el.offsetWidth + 'px');
      g.innerHTML = cards.map((c) => H(c)).join('');
      device.appendChild(g);
      drag.ghost = g;
      // start exactly on top of the card (no jump), then ease it up so the finger doesn't hide it
      const c0 = devPt(r.left + r.width / 2, r.top + r.height / 2), p0 = devPt(drag.x0, drag.y0);
      drag.off = { x: c0.x - p0.x, y: c0.y - p0.y };
      drag.offTo = { x: 0, y: -r.height * 0.3 };
      drag.pos = { ...c0 };
      drag.ptr = devPt(e.clientX, e.clientY);
      drag.tilt = 0; drag.lift = 1; drag.over = false;
      placeGhost();
      // lift the cards out of the hand; the rest close the gap
      dragIds = new Set(drag.ids);
      $('#hand').classList.add('drag-on');
      flipHand(() => handEls().forEach((n) => { if (dragIds.has(+n.dataset.id)) n.classList.add('gone'); }));
      drag.slots = handEls().filter((n) => !dragIds.has(+n.dataset.id)).map((n) => ({
        id: +n.dataset.id, left: n.offsetParent.getBoundingClientRect().left + n.offsetLeft, w: n.offsetWidth,
      }));
      drag.gap = (drag.slots[0] ? drag.slots[0].w : 50) * 0.42;
      vibrate(8);
      drag.raf = requestAnimationFrame(tick);
    }

    function placeGhost() {
      const g = drag.ghost;
      g.style.left = drag.pos.x + 'px';
      g.style.top = drag.pos.y + 'px';
      g.style.transform = `translate(-50%,-50%) rotate(${drag.tilt.toFixed(2)}deg) scale(${drag.lift.toFixed(3)})`;
    }

    function tick() {
      if (!drag || !drag.ghost) return;
      drag.off.x += (drag.offTo.x - drag.off.x) * 0.2;
      drag.off.y += (drag.offTo.y - drag.off.y) * 0.2;
      const tx = drag.ptr.x + drag.off.x, ty = drag.ptr.y + drag.off.y;
      const vx = (tx - drag.pos.x) * 0.45;
      drag.pos.x += vx;
      drag.pos.y += (ty - drag.pos.y) * 0.45;
      drag.tilt += (Math.max(-16, Math.min(16, vx * 0.9)) - drag.tilt) * 0.25;
      drag.lift += ((drag.over ? 0.94 : 1.12) - drag.lift) * 0.22;
      placeGhost();
      drag.raf = requestAnimationFrame(tick);
    }

    function targetAt(x, y) {
      const el = document.elementFromPoint(x, y);
      if (!el) return null;
      const meld = el.closest('#usMelds [data-meld]');
      if (meld) return { kind: 'meld', el: meld };
      if (el.closest('.band.us') || el.closest('#staged')) return { kind: 'zone', el: $('.band.us') };
      const pile = el.closest('.pile');
      if (pile && pile.querySelector('#discard')) return { kind: 'discard', el: pile.querySelector('#discard') };
      if (el.closest('#bottom')) return { kind: 'hand', el: null };
      return null;
    }

    function setHover(tg) {
      const el = tg && tg.kind !== 'hand' && myPlayPhase() ? tg.el : null;
      if (hover === el) return;
      if (hover) hover.classList.remove('drop-hover');
      hover = el;
      if (hover) hover.classList.add('drop-hover');
    }

    /* id of the card the dragged cards would go in front of (null = at the end) */
    function insertBefore(x, d = drag) {
      const s = d.slots;
      const step = s.length > 1 ? s[1].left - s[0].left : (s[0] ? s[0].w : 40);
      for (let i = 0; i < s.length; i++) {
        const vis = i === s.length - 1 ? s[i].w : step;
        if (x < s[i].left + vis / 2) return s[i].id;
      }
      return null;
    }

    function openGap(x) {
      const before = x == null ? undefined : insertBefore(x);
      const idx = before === undefined ? -1 : before === null ? drag.slots.length : drag.slots.findIndex((s) => s.id === before);
      handEls().forEach((n) => {
        const i = drag.slots.findIndex((s) => s.id === +n.dataset.id);
        if (i < 0) return;
        n.style.translate = idx < 0 ? '' : `${i < idx ? -drag.gap / 2 : drag.gap / 2}px 0`;
      });
    }

    const onMove = (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return;
        startDrag(e);
      }
      e.preventDefault();
      drag.ptr = devPt(e.clientX, e.clientY);
      const tg = targetAt(e.clientX, e.clientY);
      setHover(tg);
      drag.over = !!(tg && tg.kind !== 'hand' && myPlayPhase());
      openGap(tg && tg.kind === 'hand' ? e.clientX : null);
    };

    function release() {
      if (hover) hover.classList.remove('drop-hover');
      hover = null;
      dragIds = null;
      const h = $('#hand');
      if (h) h.classList.remove('drag-on');
    }

    /* Put the cards back in the hand (new order or old) and fly the ghost into their slots. */
    async function settleInHand(d) {
      flipHand(paint);
      const els = d.ids.map((id) => $(`#hand [data-id="${id}"]`)).filter(Boolean);
      els.forEach((n) => (n.style.opacity = '0'));
      await landGhost(d.ghost, rectOf(els), { ms: 230 });
      els.forEach((n) => (n.style.opacity = ''));
    }

    const meldScale = (g) => {
      const m = $('#usMelds .card') || $('#themMelds .card');
      const gw = g.querySelector('.card').offsetWidth || 1;
      return m ? m.offsetWidth / gw : 0.6;
    };

    const onUp = async (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      const d = drag;
      drag = null;
      if (!d.moved) return toggleCard(d.id);
      cancelAnimationFrame(d.raf);
      const tg = targetAt(e.clientX, e.clientY);
      const before = tg && tg.kind === 'hand' ? insertBefore(e.clientX, d) : undefined;
      release();
      if (tg && tg.kind === 'hand') {
        const p = me();
        const moving = p.hand.filter((c) => d.ids.includes(c.id));
        const rest = p.hand.filter((c) => !d.ids.includes(c.id));
        const idx = before == null ? rest.length : rest.findIndex((c) => c.id === before);
        p.hand = [...rest.slice(0, idx), ...moving, ...rest.slice(idx)];
        return settleInHand(d);
      }
      if (!tg || !myPlayPhase()) return settleInHand(d);
      G.selected = new Set(d.ids);
      let ok = false;
      if (tg.kind === 'discard') {
        if (d.ids.length === 1) ok = await humanDiscard(d.ghost);
        else toast(t('pick_one'));
      } else if (tg.kind === 'meld') {
        const id = tg.el.dataset.meld;
        const sc = meldScale(d.ghost);
        ok = humanAdd(id);
        if (ok) await landGhost(d.ghost, rectOf($(`#usMelds [data-meld="${id}"]`)), { fade: true, scale: sc });
      } else {
        const sc = meldScale(d.ghost);
        ok = await humanMeld();
        if (ok) {
          const all = root ? root.querySelectorAll('#usMelds .meld') : [];
          await landGhost(d.ghost, rectOf(all[all.length - 1]), { fade: true, scale: sc });
        }
      }
      if (!ok) settleInHand(d);
    };

    const onCancel = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.moved) { cancelAnimationFrame(d.raf); release(); settleInHand(d); }
    };

    hand.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      if (drag && drag.ghost) { cancelAnimationFrame(drag.raf); drag.ghost.remove(); }
      drag = null;
      release();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }

  const selectedCards = () => me().hand.filter((c) => G.selected.has(c.id));

  /* --------------- animations --------------- */
  function rectIn(el) {
    const d = document.getElementById('device').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - d.left + r.width / 2, y: r.top - d.top + r.height / 2 };
  }
  async function fly(fromEl, toEl, html, ms = 420) {
    if (!fromEl || !toEl || !alive) return;
    const dev = document.getElementById('device');
    const a = rectIn(fromEl), b = rectIn(toEl);
    const f = document.createElement('div');
    f.className = 'flying arc';
    f.innerHTML = html;
    f.style.left = a.x + 'px'; f.style.top = a.y + 'px';
    dev.appendChild(f);
    // a short arc: the card lifts a little mid-flight and settles with a slight turn
    const dx = b.x - a.x, dy = b.y - a.y;
    const lift = Math.min(36, Math.hypot(dx, dy) * 0.16);
    const rot = Math.random() * 12 - 6;
    if (f.animate) {
      const anim = f.animate([
        { transform: 'translate(0,0) scale(.92) rotate(0deg)' },
        { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - lift}px) scale(1.07) rotate(${rot * 0.6}deg)`, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(1) rotate(${rot}deg)` },
      ], { duration: ms, easing: 'cubic-bezier(.35,.6,.3,1)', fill: 'forwards' });
      await Promise.race([anim.finished.catch(() => {}), sleep(ms + 80)]);
    } else await sleep(ms);
    f.remove();
  }
  function discardSlot() {
    const pile = $('#discard');
    if (!pile) return null;
    const cards = pile.querySelectorAll('.card');
    const last = cards[cards.length - 1];
    const r = (last || pile.querySelector('.empty') || pile).getBoundingClientRect();
    if (!last || cards.length >= 3) return r;
    return { left: r.left + r.width * 0.34, top: r.top, width: r.width, height: r.height };
  }
  function bubble(p, text) {
    const s = $('#seat-' + p.id);
    if (!s) return;
    const b = document.createElement('div');
    b.className = 'bubble'; b.textContent = text;
    s.appendChild(b);
    setTimeout(() => b.remove(), 2200);
  }
  function floatEmoji(el, e) {
    const dev = document.getElementById('device');
    const p = rectIn(el);
    const f = document.createElement('div');
    f.className = 'float-emoji'; f.textContent = e;
    f.style.left = (p.x - 22) + 'px'; f.style.top = (p.y - 40) + 'px';
    dev.appendChild(f);
    setTimeout(() => f.remove(), 1600);
  }

  /* --------------- human actions --------------- */
  async function humanDrawStock() {
    if (!myDrawPhase()) return;
    if (!ensureStock()) return endRound(null);
    G.phase = 'busy';
    const c = G.stock.pop();
    await fly($('#stock'), $('#handWrap'), H(null, { back: true }), 380);
    me().hand.push(c); G.newIds.add(c.id);
    G.phase = 'play';
    paint();
  }
  async function humanTakePile() {
    if (!myDrawPhase() || !G.discard.length) return;
    if (G.mode === 'pro' && me().hand.length === 1 && G.discard.length === 1) { toast(t('makart'), 'warn'); return; }
    G.phase = 'busy';
    await fly($('#discard'), $('#handWrap'), H(G.discard[G.discard.length - 1]), 380);
    const n = G.discard.length;
    G.lockId = n === 1 ? G.discard[0].id : null;
    G.discard.forEach((c) => G.newIds.add(c.id));
    me().hand.push(...G.discard); G.discard = [];
    sortHand(me());
    toast(t('took_pile', { n }));
    G.phase = 'play';
    paint();
  }
  const myDrawPhase = () => alive && !G.over && cur().id === 0 && G.phase === 'draw';
  const myPlayPhase = () => alive && !G.over && cur().id === 0 && G.phase === 'play';

  function toggleCard(id) {
    if (!myPlayPhase()) return;
    if (G.selected.has(id)) G.selected.delete(id); else G.selected.add(id);
    paint();
  }

  function stage() {
    const sel = selectedCards();
    if (!C.analyze(sel)) { toast(t('invalid_meld'), 'warn'); return; }
    G.staged.push(sel); G.selected.clear(); paint();
  }

  async function humanMeld() {
    if (!myPlayPhase()) return false;
    const p = me(); const tm = teamOf(p);
    const sel = selectedCards();
    const groups = [...G.staged];
    if (sel.length) groups.push(sel);
    if (!groups.length) return false;
    for (const g of groups) if (!C.analyze(g)) { toast(t('invalid_meld'), 'warn'); vibrate(30); return false; }
    const all = groups.flat();
    if (needOpen(tm)) {
      const tot = all.reduce((s, c) => s + C.points(c, G.mode), 0);
      if (tot < tm.minOpen) {
        tm.minOpen += 20;
        G.staged = []; G.selected.clear(); vibrate(80);
        modal(`<div class="big-ico" style="color:var(--danger)">${Icon.info}</div><h2>${state.lang === 'ar' ? 'غلط بالعد!' : 'Miscount!'}</h2>
          <p>${t('open_total', { n: tot, m: tm.minOpen - 20 })}<br>${t('miscount', { n: tm.minOpen })}</p>
          <div class="actions"><button class="btn btn-gold btn-block" data-close>OK</button></div>`);
        paint();
        return false;
      }
    }
    const remaining = p.hand.length - all.length;
    const willBuraco = groups.some((g) => g.length >= 7);
    if (!canLeave(p, remaining, willBuraco)) { toast(t(blockReason(p, remaining, willBuraco)), 'warn'); vibrate(30); return false; }
    groups.forEach((g) => commitMeld(p, g));
    G.staged = []; G.selected.clear(); vibrate(15);
    if (p.hand.length === 0) { afterEmptyByMeld(p); return true; }
    paint();
    return true;
  }

  function humanAdd(meldId) {
    if (!myPlayPhase() || !G.selected.size) return false;
    const p = me(); const tm = teamOf(p);
    const meld = tm.melds.find((m) => m.id === meldId);
    const sel = selectedCards();
    if (!meld || !C.extend(meld, sel)) { toast(t('invalid_meld'), 'warn'); return false; }
    const remaining = p.hand.length - sel.length;
    const willBuraco = meld.cards.length + sel.length >= 7;
    if (!canLeave(p, remaining, willBuraco)) { toast(t(blockReason(p, remaining, willBuraco)), 'warn'); vibrate(30); return false; }
    addToMeld(p, meld, sel);
    G.selected.clear();
    if (p.hand.length === 0) { afterEmptyByMeld(p); return true; }
    paint();
    return true;
  }

  async function humanDiscard(ghost) {
    if (!myPlayPhase()) return false;
    const sel = selectedCards();
    if (sel.length !== 1) { toast(t('pick_one')); return false; }
    const p = me(); const c = sel[0];
    if (c.id === G.lockId && p.hand.length > 1) { toast(t('same_card'), 'warn'); return false; }
    if (G.staged.length) { G.staged = []; }
    let outcome = null;
    if (p.hand.length === 1) {
      outcome = canEmptyByDiscard(p, c);
      if (!outcome) { toast(t(blockReason(p, 1, false, c)), 'warn'); vibrate(30); return false; }
    }
    G.phase = 'busy';
    const cardEl = root.querySelector(`#hand [data-id="${c.id}"]`);
    removeFromHand(p, [c]); G.selected.clear();
    if (ghost) {
      const ref = $('#discard .card') || $('#stock .card');
      const gw = ghost.querySelector('.card').offsetWidth || 1;
      await landGhost(ghost, discardSlot(), { ms: 260, scale: ref ? ref.offsetWidth / gw : 0.85 });
    } else await fly(cardEl || $('#handWrap'), $('#discard'), H(c), 300);
    G.discard.push(c); vibrate(25);
    if (outcome === 'close') { paint(); closeRound(p); return true; }
    if (outcome === 'pozo') { takePozo(p); toast(t('took_pozo_next'), 'good'); }
    endTurn();
    return true;
  }

  function afterEmptyByMeld(p) {
    const tm = teamOf(p);
    if (!tm.tookPozo && availablePozo()) {
      takePozo(p);
      toast(p.bot ? t('team_took_pozo', { name: p.name }) : t('took_pozo'), 'good');
      paint();
      return 'pozo';
    }
    if (tm.tookPozo && hasBuraco(tm) && G.mode === 'pro' && G.pozoMode === 'direct') { paint(); closeRound(p); return 'close'; }
    if (canTakeSecondPozo(p)) {
      takePozo(p);
      toast(t('second_pozo', { name: p.bot ? p.name : t('you') }), 'good');
      paint();
      return 'pozo';
    }
    paint();
    return null;
  }

  function instantWin(ti) {
    if (G.over || ti < 0) return;
    G.over = true;
    paint();
    toast('🏆 ' + t('instant_win'), 'good', 3200);
    setTimeout(() => { if (alive) gameOver(ti === 0); }, 1600);
  }

  /* --------------- turn engine --------------- */
  function endTurn() {
    if (G.over) return;
    G.turnIdx = (G.turnIdx + 1) % 4;
    G.phase = 'draw';
    G.lockId = null;
    paint();
    const p = cur();
    if (p.bot) botTurn(p);
    else if (!G.stock.length && !availablePozo()) endRound(null);
  }

  async function botTurn(p) {
    const tm = teamOf(p);
    await sleep(650 + Math.random() * 400);
    if (!alive || G.over) return;
    // draw
    const top = G.discard[G.discard.length - 1];
    let takePile = false;
    if (top && G.discard.length) {
      const fitsMeld = (!needOpen(tm) || tm.opened) && tm.melds.some((m) => C.extend(m, [top]));
      const forms = C.findMelds([...p.hand, top], false).some((g) => g.some((c) => c.id === top.id));
      takePile = (fitsMeld || forms) && !C.isWild(top) ? true : C.isWild(top) && G.discard.length <= 3;
      if (G.mode === 'pro' && p.hand.length === 1 && G.discard.length === 1) takePile = false;
    }
    if (takePile) {
      G.lockId = G.discard.length === 1 ? top.id : null;
      await fly($('#discard'), $('#seat-' + p.id), H(top), 380);
      p.hand.push(...G.discard); G.discard = [];
      if (Math.random() < .4) bubble(p, t('phrases')[3]);
    } else {
      if (!ensureStock()) return endRound(null);
      await fly($('#stock'), $('#seat-' + p.id), H(null, { back: true }), 380);
      p.hand.push(G.stock.pop());
    }
    paint();
    await sleep(350);
    // meld loop (twice in case a pozo arrives mid-turn)
    for (let pass = 0; pass < 2; pass++) {
      if (!alive || G.over) return;
      const res = await botMeld(p);
      if (res === 'close' || G.over) return;
      if (res !== 'pozo') break;
      await sleep(400);
    }
    if (!alive || G.over) return;
    // discard
    await sleep(300);
    const c = chooseDiscard(p);
    let outcome = null;
    if (p.hand.length === 1) outcome = canEmptyByDiscard(p, c);
    removeFromHand(p, [c]);
    await fly($('#seat-' + p.id), $('#discard'), H(c), 320);
    if (!alive) return;
    G.discard.push(c);
    if (Math.random() < .18) bubble(p, t('phrases')[Math.floor(Math.random() * t('phrases').length)]);
    if (outcome === 'close') { paint(); return closeRound(p); }
    if (outcome === 'pozo') { takePozo(p); toast(t('team_took_pozo', { name: p.name })); }
    endTurn();
  }

  async function botMeld(p) {
    const tm = teamOf(p);
    let groups = C.findMelds(p.hand);
    if (needOpen(tm)) {
      const tot = groups.flat().reduce((s, c) => s + C.points(c, G.mode), 0);
      if (tot < tm.minOpen) groups = [];
    }
    for (const g of groups) {
      if (!alive || G.over) return null;
      if (!g.every((c) => p.hand.some((h) => h.id === c.id))) continue;
      if (!canLeave(p, p.hand.length - g.length, g.length >= 7)) continue;
      commitMeld(p, g);
      paint();
      await sleep(450);
      if (p.hand.length === 0) return afterEmptyByMeld(p);
    }
    if (!tm.melds.length || needOpen(tm)) return null;
    let changed = true;
    while (changed && alive && !G.over) {
      changed = false;
      for (const c of [...p.hand]) {
        if (C.isWild(c)) continue;
        const m = tm.melds.find((mm) => C.extend(mm, [c]));
        if (m && canLeave(p, p.hand.length - 1, m.cards.length + 1 >= 7)) {
          addToMeld(p, m, [c]); paint();
          await sleep(320);
          changed = true;
          if (p.hand.length === 0) return afterEmptyByMeld(p);
          break;
        }
      }
    }
    const w = p.hand.find(C.isWild);
    if (w) {
      const m6 = tm.melds.find((m) => m.cards.length >= 5 && C.extend(m, [w]));
      if (m6 && canLeave(p, p.hand.length - 1, m6.cards.length + 1 >= 7)) {
        addToMeld(p, m6, [w]); paint(); await sleep(320);
        if (p.hand.length === 0) return afterEmptyByMeld(p);
      }
    }
    return null;
  }

  function chooseDiscard(p) {
    const opp = G.teams[1 - p.team].melds;
    const allowed = p.hand.length > 1 ? p.hand.filter((c) => c.id !== G.lockId) : p.hand;
    const naturals = allowed.filter((c) => !C.isWild(c));
    const pool = naturals.length ? naturals : allowed;
    let best = pool[0], bestScore = Infinity;
    for (const c of pool) {
      let s = C.connectedness(c, p.hand) * 10 - C.points(c, G.mode);
      if (opp.some((m) => C.extend(m, [c]))) s += 120;
      if (s < bestScore) { bestScore = s; best = c; }
    }
    return best;
  }

  /* --------------- round end --------------- */
  function closeRound(p) {
    if (G.over) return;
    G.over = true;
    toast('🏁 ' + t('closed', { name: p.bot ? p.name : t('you') }), 'good'); vibrate(60);
    setTimeout(() => endRound(p.team), 1100);
  }

  function teamRound(ti, closer) {
    const tm = G.teams[ti];
    const table = tm.melds.reduce((s, m) => s + C.sumPoints(m.cards, G.mode), 0);
    const bur = tm.melds.reduce((s, m) => s + C.buracoBonus(m), 0);
    const close = closer === ti ? 100 : 0;
    const pozo = tm.tookPozo ? 0 : -100;
    const hand = -G.players.filter((p) => p.team === ti).reduce((s, p) => s + C.sumPoints(p.hand, G.mode), 0);
    return { table, bur, close, pozo, hand, total: table + bur + close + pozo + hand };
  }

  function endRound(closerTeam) {
    if (!alive) return;
    G.over = true;
    if (closerTeam === null) toast(t('stock_out'));
    const r = [teamRound(0, closerTeam), teamRound(1, closerTeam)];
    G.teams[0].score += r[0].total; G.teams[1].score += r[1].total;
    paint();
    if (!App._streakCredited) {
      App._streakCredited = true; state.streak += 1; state.stats.games += 1; persist();
      setTimeout(() => toast(`🔥 ${t('streak_title', { n: state.streak })}`, 'good', 2600), 1400);
    }
    const s0 = G.teams[0].score, s1 = G.teams[1].score;
    const tgt = G.target === 'hand' ? null : +G.target;
    const done = !tgt || ((s0 >= tgt || s1 >= tgt) && s0 !== s1);
    const cell = (v) => `<td class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}"><span dir="ltr">${v > 0 ? '+' : ''}${fmt(v)}</span></td>`;
    const rows = [['r_table', 'table'], ['r_buraco', 'bur'], ['r_close', 'close'], ['r_pozo', 'pozo'], ['r_hand', 'hand']]
      .map(([k, f]) => `<tr><td>${t(k)}</td>${cell(r[0][f])}${cell(r[1][f])}</tr>`).join('');
    setTimeout(() => {
      if (!alive) return;
      sheet(`<div class="result-sheet">
        <h2>${t('round_over')}</h2>
        <table><tr><th></th><th>${t('us')}</th><th>${t('them')}</th></tr>${rows}
          <tr class="total"><td>${t('r_total')}</td>${cell(r[0].total)}${cell(r[1].total)}</tr>
          <tr class="total"><td>${t('r_score')}</td><td>${fmt(s0)}</td><td>${fmt(s1)}</td></tr></table>
        <button class="btn btn-gold btn-block" id="nextR"><span class="shine"></span>${done ? (state.lang === 'ar' ? 'النتيجة' : 'Result') : t('next_round')}</button>
      </div>`, { dismiss: false });
      document.getElementById('nextR').addEventListener('click', () => {
        App.closeOverlay();
        if (done) return gameOver(s0 > s1);
        newRound(); paint(); runIntro();
      });
    }, 300);
  }

  function gameOver(won) {
    if (won) { state.stats.wins += 1; persist(); }
    modal(`<div class="winner-crown" style="${won ? '' : 'color:var(--muted)'}">${won ? Icon.crown : Icon.cards}</div>
      <h2>${won ? t('game_win') : t('game_lose')}</h2>
      <p>${t('us')} ${fmt(G.teams[0].score)} — ${fmt(G.teams[1].score)} ${t('them')}</p>
      <div class="actions">
        <button class="btn btn-gold btn-block" id="again"><span class="shine"></span>${t('play_again')}</button>
        <button class="btn btn-ghost btn-block" data-go="home">${t('go_home')}</button>
      </div>`, { dismiss: false });
    document.getElementById('again').addEventListener('click', () => go('game', { mode: G.mode, target: G.target, pozo: G.pozoMode, scenario: 'normal' }));
  }

  /* --------------- chat / voice / leave --------------- */
  /* Sound stickers: a paid item in the real app (price shown struck through), free in the demo. */
  const STICKERS = { genius: { img: 'assets/reactions/genius.png', snd: 'assets/reactions/genius.wav', price: 150 } };
  let stickerAudio = null;
  function stickerCards() {
    return Object.entries(STICKERS).map(([k, s]) => `
      <button class="sticker-card" data-stk="${k}">
        <span class="stk-badge">${t('stk_premium')}</span><span class="stk-snd">🔊</span>
        <img src="${s.img}" alt="">
        <span class="stk-name">${t('stk_' + k)}</span>
        <span class="stk-price"><s>${Icon.coin}${s.price}</s>${t('demo_free')}</span>
      </button>`).join('');
  }
  function showSticker(key, p) {
    const s = STICKERS[key];
    const board = $('#board');
    if (!s || !board || !alive) return;
    const dev = document.getElementById('device');
    document.querySelectorAll('.sticker-pop').forEach((n) => n.remove());
    if (stickerAudio) { try { stickerAudio.pause(); } catch (e) { /* ignore */ } }
    const audio = new Audio(s.snd);
    stickerAudio = audio;
    audio.play().catch(() => {});
    const b = rectIn(board);
    const br = board.getBoundingClientRect();
    const size = Math.round(Math.min(br.height * 0.8, br.width * 0.42, 300));
    const from = rectIn(p.id === 0 ? $('#handWrap') : $('#seat-' + p.id));
    const el = document.createElement('div');
    el.className = 'sticker-pop';
    el.style.left = b.x + 'px'; el.style.top = b.y + 'px'; el.style.width = size + 'px';
    el.innerHTML = `<img src="${s.img}" alt=""><span class="who">${p.name}</span>`;
    dev.appendChild(el);
    vibrate(20);
    const ms = Math.min(6500, Math.max(2600, ((audio.duration || 5.1) * 1000) + 300));
    const dx = from.x - b.x, dy = from.y - b.y;
    const hold = 'translate(0,0) scale(1) rotate(0deg)';
    const anim = el.animate ? el.animate([
      { transform: `translate(${dx}px,${dy}px) scale(.2) rotate(-14deg)`, opacity: 0, offset: 0 },
      { transform: 'translate(0,0) scale(1.12) rotate(4deg)', opacity: 1, offset: 0.06 },
      { transform: 'translate(0,0) scale(.96) rotate(-2deg)', opacity: 1, offset: 0.09 },
      { transform: hold, opacity: 1, offset: 0.12 },
      { transform: hold, opacity: 1, offset: 0.93 },
      { transform: 'translate(0,-14px) scale(.82) rotate(0deg)', opacity: 0, offset: 1 },
    ], { duration: ms, easing: 'ease-out', fill: 'forwards' }) : null;
    const done = () => el.remove();
    if (anim) anim.finished.then(done, done);
    setTimeout(done, ms + 200);
  }

  function openChat() {
    const gold = state.tier === 'gold';
    const emotes = ['😂', '🔥', '👏', '😎', '🤔', '😤', '🫡', '❤️'];
    sheet(`<h2>${t('stickers_title')}</h2>
      <div class="stickers">${stickerCards()}</div>
      <h2 style="font-size:22px">${t('emotes_title')}</h2>
      <div class="reactions">${emotes.map((e) => `<button data-emo="${e}">${e}<span class="cost">${gold ? t('free_gold') : t('emote_cost', { n: 5 })}</span></button>`).join('')}</div>
      <h2 style="font-size:22px">${t('quick_chat')}</h2>
      <div class="phrases">${t('phrases').map((ph) => `<button data-ph="${ph}">${ph}</button>`).join('')}</div>`);
    document.querySelectorAll('#overlay [data-stk]').forEach((b) => b.addEventListener('click', () => {
      App.closeOverlay(); showSticker(b.dataset.stk, me());
    }));
    document.querySelectorAll('#overlay [data-emo]').forEach((b) => b.addEventListener('click', () => {
      if (!gold) { if (state.tokens < 5) { toast(t('not_enough'), 'warn'); return; } state.tokens -= 5; persist(); }
      App.closeOverlay(); floatEmoji($('#handWrap'), b.dataset.emo);
    }));
    document.querySelectorAll('#overlay [data-ph]').forEach((b) => b.addEventListener('click', () => {
      App.closeOverlay();
      toast(`${t('you')}: ${b.dataset.ph}`);
      setTimeout(() => { if (alive && Math.random() < .7) bubble(G.players[2], ['😂', 'أبشر', 'تم', 'ههههه', 'Ok'][Math.floor(Math.random() * 5)]); }, 900);
    }));
  }

  let micOn = false;
  function toggleMic() {
    if (state.tier !== 'gold') { toast(t('voice_gold'), 'warn'); setTimeout(App.upsell, 500); return; }
    micOn = !micOn;
    $('#mic').innerHTML = micOn ? Icon.mic : Icon.micOff;
    $('#mic').style.color = micOn ? 'var(--success)' : '';
    toast(micOn ? '🎙️ ' + t('voice_note') : '🔇');
  }

  function leave() {
    modal(`<div class="big-ico" style="color:var(--danger)">${Icon.logout}</div><h2>${t('leave_title')}</h2><p>${t('leave_body')}</p>
      <div class="actions"><button class="btn btn-ghost btn-block" data-go="home" style="color:var(--danger)">${t('leave_yes')}</button>
      <button class="btn btn-gold btn-block" data-close>${t('stay')}</button></div>`);
  }

  /* --------------- opening: draw for first player, then deal --------------- */
  const seatTarget = (pid) => (pid === 0 ? $('#handWrap') : $('#seat-' + pid));

  // A spot between the player's seat and the table center, where their drawn card is shown face-up.
  function cutSpot(pid) {
    const board = $('#board').getBoundingClientRect();
    const dev = document.getElementById('device').getBoundingClientRect();
    const cx = board.left + board.width / 2 - dev.left;
    const cy = board.top + board.height * 0.46 - dev.top;
    const s = rectIn(seatTarget(pid));
    if (pid === 0) return { x: cx, y: cy + 120 };
    return { x: s.x + (cx - s.x) * 0.42, y: s.y + (cy - s.y) * 0.42 + (pid === 2 ? 30 : 0) };
  }

  async function flyToPoint(fromEl, pt, html, ms = 380) {
    const dev = document.getElementById('device');
    const a = rectIn(fromEl);
    const f = document.createElement('div');
    f.className = 'flying cut-card';
    f.innerHTML = html;
    f.style.left = a.x + 'px'; f.style.top = a.y + 'px';
    f.style.transform = 'translate(-50%,-50%) scale(.8)';
    f.style.transitionDuration = ms + 'ms';
    dev.appendChild(f);
    f.getBoundingClientRect();
    f.style.transform = `translate(calc(-50% + ${pt.x - a.x}px), calc(-50% + ${pt.y - a.y}px)) scale(1)`;
    await sleep(ms);
    return f;
  }

  async function cutForStart() {
    G.cutting = true; paint();
    const val = (c) => (c.r === 1 ? 14 : c.r);
    const picks = [];
    for (const c of C.makeDeck('pro')) {
      if (!C.isWild(c) && !picks.some((p) => val(p) === val(c))) picks.push(c);
      if (picks.length === 4) break;
    }
    await sleep(500);
    const shown = [];
    for (let pid = 0; pid < 4 && alive; pid++) {
      shown.push(await flyToPoint($('#stock'), cutSpot(pid), H(picks[pid], { size: 'md' }), 360));
      await sleep(260);
    }
    if (!alive) { shown.forEach((e) => e.remove()); return; }
    await sleep(500);
    const win = picks.reduce((b, c, i) => (val(c) > val(picks[b]) ? i : b), 0);
    shown.forEach((e, i) => e.classList.add(i === win ? 'cut-win' : 'cut-lose'));
    const name = win === 0 ? t('you') : G.players[win].name;
    toast(t('starts', { name }), 'good', 2200);
    await sleep(1800);
    shown.forEach((e) => e.remove());
    G.turnIdx = G.order.indexOf(win);
    G.starter = G.turnIdx;
    G.cutting = false;
  }

  async function dealCards() {
    paint();
    const stock = $('#stock');
    if (!stock) return;
    await sleep(300);
    // the two pozos (11 cards each) go out to the right and left of the deck
    await Promise.all([0, 1].map((i) => fly(stock, $('#pozo' + i), H(null, { back: true }), 420)));
    [0, 1].forEach((i) => { const z = $('#pozo' + i); if (z) z.classList.remove('pending'); });
    await sleep(150);
    // 11 cards to each player, counter-clockwise, starting with the first player
    for (let k = 0; k < 11 && alive; k++) {
      for (let j = 0; j < 4 && alive; j++) {
        const pid = G.order[(G.turnIdx + j) % 4];
        fly(stock, seatTarget(pid), H(null, { back: true, size: 'md' }), 260);
        const n = stock.querySelector('.n'); if (n) n.textContent = +n.textContent - 1;
        await sleep(34);
      }
    }
    await sleep(320);
  }

  async function runIntro() {
    G.phase = 'intro';
    while (alive && $('.game') && $('.game').classList.contains('need-rotate')) await sleep(300);
    if (!alive) return;
    await sleep(250);
    if (G.round === 1) await cutForStart();
    if (!alive) return;
    await dealCards();
    if (!alive) return;
    G.dealt = true;
    G.phase = 'draw';
    me().hand.forEach((c) => G.newIds.add(c.id));
    paint();
    const hand = $('#hand');
    if (hand) [...hand.children].forEach((c, i) => { c.style.animation = `dealIn .4s ${i * 0.035}s both cubic-bezier(.2,1.2,.4,1)`; });
    if (G.scenario === '75' && G.round === 1) toast(t('need_open', { n: 75 }) + ' · ' + (state.lang === 'ar' ? 'فريقك عنده 1050' : 'your team has 1050'), '', 3500);
    if (cur().bot) botTurn(cur());
  }

  /* --------------- route --------------- */
  routes.game = (params = {}) => {
    newGame(params);
    return {
      html: screenHTML(),
      mount(r) {
        root = r; alive = true;
        paint();
        $('#center').addEventListener('click', (e) => {
          if (e.target.closest('#stock')) humanDrawStock();
          else if (e.target.closest('#discard')) {
            if (G.phase === 'draw') humanTakePile();
            else if (myPlayPhase() && G.selected.size === 1) humanDiscard();
          }
        });
        const offDrag = setupDrag();
        $('#usMelds').addEventListener('click', (e) => { const m = e.target.closest('[data-meld]'); if (m) humanAdd(m.dataset.meld); });
        $('#actions').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          if (b.id === 'bMeld') humanMeld(); else if (b.id === 'bDiscard') humanDiscard(); else if (b.id === 'bStage') stage();
        });
        $('#bSort').addEventListener('click', () => { if (!G.dealt) return; sortHand(me()); flipHand(paint); toast(t('sorted')); });
        const checkOrient = () => {
          const framed = matchMedia('(min-width: 1000px) and (min-height: 760px) and (hover: hover)').matches;
          const g = $('.game');
          if (!g) return;
          const was = g.className;
          g.classList.toggle('need-rotate', !framed && innerHeight > innerWidth);
          g.classList.toggle('big', g.clientHeight >= 560);
          if (alive && G.dealt && g.className !== was) paint();
        };
        checkOrient();
        window.addEventListener('resize', checkOrient);
        const ro = window.ResizeObserver ? new ResizeObserver(() => checkOrient()) : null;
        if (ro) ro.observe($('.game'));
        try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not supported */ }
        $('#staged').addEventListener('click', () => { if (G.staged.length) { G.staged = []; paint(); } });
        $('#chat').addEventListener('click', openChat);
        $('#mic').addEventListener('click', toggleMic);
        $('#leave').addEventListener('click', leave);
        runIntro();
        return () => { offDrag(); window.removeEventListener('resize', checkOrient); if (ro) ro.disconnect(); alive = false; root = null; };
      },
    };
  };
})();
