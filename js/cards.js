/* Buraco rules core: deck, card values, meld validation, scoring helpers, simple bot heuristics. */
(function () {
  const SUITS = ['S', 'H', 'D', 'C'];
  const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANK_TXT = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
  let uid = 0;
  let MODE = 'pro';

  function makeDeck(mode) {
    const deck = [];
    for (let copy = 0; copy < 2; copy++) {
      for (const s of SUITS) for (let r = 1; r <= 13; r++) deck.push({ id: ++uid, s, r, joker: false });
    }
    if (mode === 'classic') for (let j = 0; j < 4; j++) deck.push({ id: ++uid, s: 'J', r: 0, joker: true });
    return shuffle(deck);
  }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const isWild = (c) => c.joker || c.r === 2;
  const isRed = (c) => c.s === 'H' || c.s === 'D';

  function points(c, mode) {
    if (c.joker) return 30;
    if (c.r === 2) return mode === 'classic' ? 20 : 10;
    if (c.r === 1) return 15;
    if (c.r >= 8) return 10;
    return 5;
  }

  /* Analyze a group of cards. Returns null if invalid, else
     { type: 'run'|'set', suit, rank, wild: bool, cards: ordered } */
  function analyze(cards) {
    if (!cards || cards.length < 3) return null;
    const run = analyzeRun(cards);
    if (run) return run;
    return analyzeSet(cards);
  }

  function analyzeSet(cards) {
    // Professional: a set made only of 2s is allowed (7 of them = "براكو جوكر", an instant win).
    if (MODE === 'pro' && cards.every((c) => !c.joker && c.r === 2)) {
      return { type: 'set', rank: 2, suit: null, wild: false, cards: [...cards] };
    }
    const wilds = cards.filter(isWild);
    const nat = cards.filter((c) => !isWild(c));
    if (wilds.length > 1 || nat.length < 2) return null;
    const rank = nat[0].r;
    if (!nat.every((c) => c.r === rank)) return null;
    const ordered = [...nat].sort((a, b) => SUITS.indexOf(a.s) - SUITS.indexOf(b.s)).concat(wilds);
    return { type: 'set', rank, suit: null, wild: wilds.length > 0, cards: ordered };
  }

  function analyzeRun(cards) {
    const twos = cards.filter((c) => !c.joker && c.r === 2);
    const jokers = cards.filter((c) => c.joker);
    const others = cards.filter((c) => !c.joker && c.r !== 2);
    const k = twos.length;
    // try assignments: prefer more natural twos (cleaner)
    const masks = [];
    for (let m = 0; m < (1 << k); m++) masks.push(m);
    masks.sort((a, b) => popcount(b) - popcount(a));
    for (const m of masks) {
      const natTwos = twos.filter((_, i) => m & (1 << i));
      const wildTwos = twos.filter((_, i) => !(m & (1 << i)));
      const wilds = [...jokers, ...wildTwos];
      if (wilds.length > 1) continue;
      const nat = [...others, ...natTwos];
      if (nat.length < 2) continue;
      const suit = nat[0].s;
      if (!nat.every((c) => c.s === suit)) continue;
      for (const aceHigh of [false, true]) {
        const nums = nat.map((c) => (c.r === 1 && aceHigh ? 14 : c.r)).sort((a, b) => a - b);
        if (new Set(nums).size !== nums.length) continue;
        if (aceHigh && nums.includes(2)) continue;
        const min = nums[0], max = nums[nums.length - 1];
        const gaps = max - min + 1 - nums.length;
        if (gaps > wilds.length) continue;
        let lo = min, hi = max;
        if (gaps === 0 && wilds.length === 1) {
          if (hi < 14) hi++;
          else if (lo > 1) lo--;
          else continue;
        }
        if (hi - lo + 1 > 14) continue;
        // build ordered list
        const byNum = new Map();
        nat.forEach((c) => byNum.set(c.r === 1 && aceHigh ? 14 : c.r, c));
        const ordered = [];
        let wildLeft = [...wilds];
        for (let n = lo; n <= hi; n++) {
          if (byNum.has(n)) ordered.push(byNum.get(n));
          else if (wildLeft.length) ordered.push(wildLeft.shift());
        }
        if (wildLeft.length) continue;
        return { type: 'run', suit, rank: null, wild: wilds.length > 0, cards: ordered };
      }
    }
    return null;
  }
  const popcount = (n) => { let c = 0; while (n) { c += n & 1; n >>= 1; } return c; };

  /* Can `add` cards extend an existing meld? returns new analysis or null */
  function extend(meld, add) {
    const a = analyze([...meld.cards, ...add]);
    if (!a || a.type !== meld.type) return null;
    if (meld.type === 'set' && a.rank !== meld.rank) return null;
    if (meld.type === 'run' && a.suit !== meld.suit) return null;
    return a;
  }

  const sumPoints = (cards, mode) => cards.reduce((t, c) => t + points(c, mode), 0);

  function buracoState(meld) {
    if (meld.cards.length < 7) return null;
    return meld.dirty ? 'dirty' : 'clean';
  }
  const buracoBonus = (meld) => {
    const s = buracoState(meld);
    return s === 'clean' ? 200 : s === 'dirty' ? 100 : 0;
  };

  /* ---------- Bot helpers ---------- */
  function findMelds(hand, allowWild = true) {
    const used = new Set();
    const melds = [];
    const nat = hand.filter((c) => !isWild(c));
    // runs per suit
    for (const s of SUITS) {
      const bySuit = nat.filter((c) => c.s === s && !used.has(c.id));
      const uniq = new Map();
      bySuit.forEach((c) => { if (!uniq.has(c.r)) uniq.set(c.r, c); });
      if (uniq.has(1)) uniq.set(14, uniq.get(1));
      let run = [];
      for (let n = 1; n <= 15; n++) {
        if (uniq.has(n) && n <= 14 && !(n === 14 && run.some((c) => c.r === 1))) run.push(uniq.get(n));
        else {
          if (run.length >= 3) { run.forEach((c) => used.add(c.id)); melds.push([...run]); }
          run = [];
        }
      }
    }
    // sets
    const byRank = {};
    nat.filter((c) => !used.has(c.id)).forEach((c) => (byRank[c.r] = byRank[c.r] || []).push(c));
    Object.values(byRank).forEach((g) => { if (g.length >= 3) { g.forEach((c) => used.add(c.id)); melds.push(g); } });
    // one wild-assisted meld
    if (allowWild) {
      const wild = hand.find((c) => isWild(c) && !used.has(c.id));
      if (wild) {
        const rest = nat.filter((c) => !used.has(c.id));
        let made = null;
        for (const s of SUITS) {
          const sc = rest.filter((c) => c.s === s).sort((a, b) => a.r - b.r);
          for (let i = 0; i < sc.length - 1 && !made; i++) {
            const d = sc[i + 1].r - sc[i].r;
            if (d === 1 || d === 2) made = [sc[i], sc[i + 1], wild];
          }
          if (made) break;
        }
        if (!made) {
          const br = {};
          rest.forEach((c) => (br[c.r] = br[c.r] || []).push(c));
          const pair = Object.values(br).find((g) => g.length >= 2);
          if (pair) made = [pair[0], pair[1], wild];
        }
        if (made && analyze(made)) { made.forEach((c) => used.add(c.id)); melds.push(made); }
      }
    }
    return melds.filter((m) => analyze(m));
  }

  function connectedness(c, hand) {
    let n = 0;
    for (const o of hand) {
      if (o.id === c.id || isWild(o)) continue;
      if (o.r === c.r) n += 2;
      if (o.s === c.s && Math.abs(o.r - c.r) <= 2) n += 2;
    }
    return n;
  }

  window.Cards = {
    SUITS, SYM, makeDeck, shuffle, isWild, isRed, points, analyze, extend, sumPoints,
    buracoState, buracoBonus, findMelds, connectedness,
    setMode: (m) => { MODE = m; },
    rankText: (c) => (c.joker ? '★' : RANK_TXT[c.r] || String(c.r)),
  };
})();
