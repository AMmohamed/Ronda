// Moteur de règles de la Ronda marocaine. Pur JavaScript, sans dépendance.
// Utilisable dans le navigateur (window.Ronda) et dans Node (require).
(function (root) {
  'use strict';
  const VALUES = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
  const SUITS = ['oros', 'copas', 'espadas', 'bastos'];
  const BONTE_POINTS = [1, 5, 10];
  const TARGET = 41;

  const nextValue = v => { const i = VALUES.indexOf(v); return i >= 0 && i < VALUES.length - 1 ? VALUES[i + 1] : null; };

  function newDeck() {
    const d = [];
    for (const s of SUITS) for (const v of VALUES) d.push({ id: v + '-' + s, v, s });
    return d;
  }
  function shuffle(a, rnd) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function createGame(opts) {
    const n = opts.seats;
    if (![2, 3, 4].includes(n)) throw new Error('2, 3 ou 4 joueurs');
    const teamOf = n === 4 ? [0, 1, 0, 1] : [...Array(n).keys()];
    const nTeams = n === 4 ? 2 : n;
    const st = {
      n, teamOf, nTeams,
      names: opts.names ? opts.names.slice() : [...Array(n)].map((_, i) => 'Joueur ' + (i + 1)),
      scores: Array(nTeams).fill(0),
      target: opts.target || TARGET,
      dealer: Math.floor((opts.rnd || Math.random)() * n),
      handNo: 0,
      phase: 'idle',
      log: [], seq: 0,
    };
    startHand(st, opts.rnd);
    return st;
  }

  function teamName(st, t) {
    if (st.n === 4) return t === 0 ? st.names[0] + ' et ' + st.names[2] : st.names[1] + ' et ' + st.names[3];
    return st.names[t];
  }

  function log(st, text, kind) {
    st.seq++;
    st.log.push({ id: st.seq, text, kind: kind || 'info' });
    if (st.log.length > 40) st.log.shift();
  }

  function addPoints(st, seat, pts, why) {
    const t = st.teamOf[seat];
    st.scores[t] += pts;
    log(st, st.names[seat] + ' : ' + why + ' (+' + pts + ')', 'points');
    checkWin(st);
  }

  function checkWin(st) {
    if (st.phase === 'gameOver') return true;
    let best = -1, winner = null;
    st.scores.forEach((s, t) => { if (s >= st.target && s > best) { best = s; winner = t; } });
    if (winner !== null) {
      st.phase = 'gameOver';
      st.winner = winner;
      log(st, teamName(st, winner) + (st.n === 4 ? ' gagnent' : ' gagne') + ' la partie avec ' + best + ' points !', 'win');
      return true;
    }
    return false;
  }

  function startHand(st, rnd) {
    st.rnd = rnd || st.rnd || Math.random;
    st.handNo++;
    st.dealer = (st.dealer + 1) % st.n;
    // On reprend les cartes ramassées dans l'ordre (tas de l'équipe A puis de l'équipe B),
    // sans les mélanger : seul le « dmss » du distributeur mélange. Première donne : paquet mélangé.
    const prev = st.piles ? st.piles.flat() : [];
    st.deck = prev.length === 40 ? prev : shuffle(newDeck(), st.rnd);
    st.table = [];
    st.dealNo = 0;
    st.hands = [...Array(st.n)].map(() => []);
    st.piles = [...Array(st.nTeams)].map(() => []);
    st.lastPlay = null;
    st.lastCapturer = null;
    st.lastCaptureValue = null;
    st.turn = (st.dealer + 1) % st.n;
    st.handSummary = null;
    log(st, 'Donne n°' + st.handNo + ' : ' + st.names[st.dealer] + ' distribue', 'deal');
    dealRound(st);
  }

  // Avant chaque distribution, le distributeur peut faire « dmss » (mélanger)
  // puis choisit comment distribuer. Les places tournent dans le sens inverse
  // des aiguilles d'une montre : seat+1 est à droite, seat+2 en face, seat+3 à gauche.
  const DEAL_METHODS = {
    equipe: { label: 'Moi, mon partenaire, droite, gauche', order: d => [d, d + 2, d + 1, d + 3] },
    sens: { label: 'Une à chacun, sens inverse des aiguilles', order: d => [d + 1, d + 2, d + 3, d] },
  };

  function dealRound(st) {
    st.phase = 'dealing';
    st.dmssDone = false;
  }

  function dmss(st, seat) {
    if (st.phase !== 'dealing' || seat !== st.dealer) throw new Error("Ce n'est pas toi qui distribues");
    shuffle(st.deck, st.rnd || Math.random);
    st.dmssDone = true;
    log(st, st.names[seat] + ' fait dmss (mélange les cartes)', 'deal');
  }

  // 4 cartes chacun à la première distribution, puis 3. Les cartes sont prises
  // une par une sur le dessus du paquet, dans l'ordre choisi : la méthode change
  // donc vraiment qui reçoit quelle carte.
  function deal(st, seat, method) {
    if (st.phase !== 'dealing' || seat !== st.dealer) throw new Error("Ce n'est pas toi qui distribues");
    const m = DEAL_METHODS[method];
    if (!m) throw new Error('Méthode inconnue');
    st.dealNo++;
    const per = Math.min(st.dealNo === 1 ? 4 : 3, Math.floor(st.deck.length / st.n));
    const order = m.order(seat).map(x => x % st.n);
    for (let r = 0; r < per; r++) for (const p of order) st.hands[p].push(st.deck.shift());
    if (st.deck.length && per < 3) st.table.push(...st.deck.splice(0));
    st.lastPlay = null;
    st.phase = 'playing';
    st.dealSeq = (st.dealSeq || 0) + 1;
    st.lastDeal = { method, dmss: st.dmssDone, dealNo: st.dealNo, per, order, dealer: seat, seq: st.dealSeq };
    log(st, st.names[seat] + ' distribue ' + per + ' cartes : ' + m.label.toLowerCase(), 'deal');
    announce(st);
  }

  function aiDeal(st, rnd) {
    rnd = rnd || Math.random;
    if (rnd() < 0.5) dmss(st, st.dealer);
    deal(st, st.dealer, rnd() < 0.5 ? 'equipe' : 'sens');
  }

  // Ronda (paire) = 1 point, Tringa (brelan) = 5 points. La plus forte annonce gagne
  // et ramasse tous les points annoncés (à confirmer avec Med).
  function announce(st) {
    const anns = [];
    st.hands.forEach((h, seat) => {
      const cnt = {};
      h.forEach(c => { cnt[c.v] = (cnt[c.v] || 0) + 1; });
      let best = null;
      for (const v in cnt) {
        const k = cnt[v];
        if (k < 2) continue;
        const a = { seat, type: k >= 3 ? 'Tringa' : 'Ronda', pts: k >= 3 ? 5 : 1, v: +v };
        if (!best || a.pts > best.pts || (a.pts === best.pts && VALUES.indexOf(a.v) > VALUES.indexOf(best.v))) best = a;
      }
      if (best) anns.push(best);
    });
    if (!anns.length) return;
    anns.forEach(a => log(st, st.names[a.seat] + ' annonce ' + a.type + ' de ' + a.v, 'announce'));
    const rank = a => a.pts * 100 + VALUES.indexOf(a.v);
    const top = Math.max(...anns.map(rank));
    const winners = anns.filter(a => rank(a) === top);
    const teams = new Set(winners.map(a => st.teamOf[a.seat]));
    if (teams.size > 1) { log(st, 'Annonces à égalité : personne ne marque', 'info'); return; }
    const total = anns.reduce((s, a) => s + a.pts, 0);
    addPoints(st, winners[0].seat, total, anns.length > 1 ? winners[0].type + ' la plus forte' : winners[0].type);
  }

  // Ce que rapporterait le coup, sans modifier l'état (sert aussi à l'IA).
  function evaluate(st, seat, card) {
    const lp = st.lastPlay;
    let bonte = 0, chain = 0;
    if (lp && lp.bonteable && lp.v === card.v && st.teamOf[lp.seat] !== st.teamOf[seat]) {
      bonte = BONTE_POINTS[Math.min(lp.chain, 2)];
      chain = Math.min(lp.chain + 1, 2);
    }
    const captured = [];
    let i = st.table.findIndex(c => c.v === card.v);
    if (i >= 0) {
      captured.push(st.table[i]);
      let nv = nextValue(card.v);
      while (nv !== null) {
        const j = st.table.findIndex(c => c.v === nv);
        if (j < 0) break;
        captured.push(st.table[j]);
        nv = nextValue(nv);
      }
    }
    const takes = captured.length > 0 || bonte > 0;
    const remaining = st.table.length - captured.length;
    const lastCardOfHand = st.deck.length === 0 && st.hands.every((h, k) => (k === seat ? h.length === 1 : h.length === 0));
    const missa = takes && remaining === 0 && !lastCardOfHand ? 1 : 0;
    return { bonte, chain, captured, takes, missa };
  }

  function play(st, seat, cardId) {
    if (st.phase !== 'playing') throw new Error('Pas de partie en cours');
    if (seat !== st.turn) throw new Error("Ce n'est pas ton tour");
    const hand = st.hands[seat];
    const idx = hand.findIndex(c => c.id === cardId);
    if (idx < 0) throw new Error('Carte absente de ta main');
    const card = hand[idx];
    const ev = evaluate(st, seat, card);
    hand.splice(idx, 1);
    const team = st.teamOf[seat];
    st.moveSeq = (st.moveSeq || 0) + 1;
    st.lastMove = { seat, card, captured: ev.captured.map(c => c.id), capturedCards: ev.captured.slice(), tableBefore: st.table.slice(), bonte: ev.bonte, missa: ev.missa, seq: st.moveSeq };
    if (ev.takes) {
      const ids = new Set(ev.captured.map(c => c.id));
      st.table = st.table.filter(c => !ids.has(c.id));
      st.piles[team].push(card, ...ev.captured);
      st.lastCapturer = seat;
      st.lastCaptureValue = card.v;
      log(st, st.names[seat] + ' joue ' + label(card) + (ev.captured.length ? ' et ramasse ' + ev.captured.map(label).join(', ') : ''), 'play');
    } else {
      st.table.push(card);
      log(st, st.names[seat] + ' pose ' + label(card), 'play');
    }
    st.lastPlay = { seat, v: card.v, chain: ev.bonte ? ev.chain : 0, bonteable: !ev.captured.length || ev.bonte > 0 };
    if (ev.bonte) addPoints(st, seat, ev.bonte, ev.chain >= 2 && ev.bonte === 10 ? 'Bonte (3e de suite)' : ev.bonte === 5 ? 'Bonte (2e de suite)' : 'Bonte');
    if (ev.missa) addPoints(st, seat, 1, 'Missa');
    if (st.phase === 'gameOver') return ev;
    st.turn = (seat + 1) % st.n;
    if (st.hands.every(h => h.length === 0)) {
      if (st.deck.length) dealRound(st); else endHand(st);
    }
    return ev;
  }

  // Fin de donne : le dernier à avoir pris ramasse la table. Normalement c'est
  // l'équipe du distributeur. Si c'est l'équipe adverse, elle gagne 5 points,
  // ou 10 points si sa dernière prise s'est faite avec un 12.
  function endHand(st) {
    const taker = st.lastCapturer !== null ? st.lastCapturer : st.dealer;
    if (st.table.length) {
      st.piles[st.teamOf[taker]].push(...st.table);
      log(st, st.names[taker] + ' ramasse les cartes restantes', 'info');
      st.table = [];
    }
    if (st.lastCapturer !== null && st.teamOf[st.lastCapturer] !== st.teamOf[st.dealer]) {
      const with12 = st.lastCaptureValue === 12;
      addPoints(st, st.lastCapturer, with12 ? 10 : 5, with12 ? 'dernière prise contre le distributeur, avec un 12' : 'dernière prise contre le distributeur');
      if (st.phase === 'gameOver') return;
    }
    // L'équipe qui a le plus de cartes marque la différence avec l'autre équipe.
    const most = Math.max(...st.piles.map(p => p.length));
    const summary = st.piles.map((p, t) => {
      const others = Math.max(...st.piles.filter((_, u) => u !== t).map(q => q.length));
      return { team: t, name: teamName(st, t), cards: p.length, pts: p.length === most && p.length > others ? p.length - others : 0 };
    });
    st.handSummary = summary;
    summary.forEach(s => {
      if (s.pts) { st.scores[s.team] += s.pts; log(st, s.name + ' : ' + s.cards + ' cartes (+' + s.pts + ')', 'points'); }
    });
    if (!checkWin(st)) st.phase = 'handEnd';
  }

  function nextHand(st, rnd) {
    if (st.phase !== 'handEnd') throw new Error('La donne n\'est pas finie');
    startHand(st, rnd);
  }

  function label(c) { return c.v + ' de ' + c.s; }

  // Vue filtrée : chacun ne voit que sa propre main.
  function viewFor(st, seat) {
    return {
      n: st.n, teamOf: st.teamOf, nTeams: st.nTeams, names: st.names, scores: st.scores, target: st.target,
      phase: st.phase, winner: st.winner, turn: st.turn, dealer: st.dealer, handNo: st.handNo, dealNo: st.dealNo, dmssDone: !!st.dmssDone,
      table: st.table, deckCount: st.deck.length,
      handCounts: st.hands.map(h => h.length),
      hand: seat !== null && seat !== undefined && st.hands[seat] ? st.hands[seat] : null,
      pileCounts: st.piles.map(p => p.length),
      lastMove: st.lastMove || null, lastDeal: st.lastDeal || null, log: st.log.slice(-12), handSummary: st.handSummary,
      teamNames: [...Array(st.nTeams)].map((_, t) => teamName(st, t)),
    };
  }

  // IA simple : maximise les points et les cartes ramassées, évite de poser
  // une carte que l'adversaire peut prendre en Bonte.
  function aiChoose(st, seat, rnd) {
    rnd = rnd || Math.random;
    const hand = st.hands[seat];
    const gone = {};
    st.piles.forEach(p => p.forEach(c => { gone[c.v] = (gone[c.v] || 0) + 1; }));
    let best = null, bestScore = -Infinity;
    for (const card of hand) {
      const ev = evaluate(st, seat, card);
      let s = (ev.bonte + ev.missa) * 10 + (ev.takes ? ev.captured.length + 1 : 0) * 2;
      if (!ev.takes) {
        const mine = hand.filter(c => c.v === card.v).length;
        const onTable = st.table.filter(c => c.v === card.v).length;
        const unseen = Math.max(0, 4 - mine - onTable - (gone[card.v] || 0));
        s -= unseen * 1.5;           // risque de Bonte adverse
        if (mine >= 2) s += 1;       // je pourrai reprendre moi-même
        if (st.table.some(c => nextValue(c.v) === card.v || nextValue(card.v) === c.v)) s -= 0.5; // allonge une suite
      }
      s += rnd() * 0.3;
      if (s > bestScore) { bestScore = s; best = card; }
    }
    return best.id;
  }

  const api = { VALUES, SUITS, DEAL_METHODS, createGame, play, nextHand, viewFor, aiChoose, evaluate, label, teamName, deal, dmss, aiDeal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Ronda = api;
})(typeof window !== 'undefined' ? window : globalThis);
