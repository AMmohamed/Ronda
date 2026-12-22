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
  // Dmss : un vrai mélange à l'américaine (modèle Gilbert-Shannon-Reeds).
  // On coupe le paquet à peu près en deux, puis on entrelace les deux moitiés
  // en laissant tomber les cartes d'un côté ou de l'autre. Un seul dmss garde
  // beaucoup de l'ordre d'avant ; il en faut 6 ou 7 pour un paquet vraiment aléatoire.
  function riffle(a, rnd) {
    let cut = 0;
    for (let i = 0; i < a.length; i++) if (rnd() < 0.5) cut++;
    const left = a.slice(0, cut), right = a.slice(cut), out = [];
    while (left.length || right.length) {
      const takeLeft = rnd() < left.length / (left.length + right.length);
      out.push(takeLeft ? left.shift() : right.shift());
    }
    for (let i = 0; i < a.length; i++) a[i] = out[i];
    return a;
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
      customTeamNames: opts.teamNames || null,
      scores: Array(nTeams).fill(0),
      target: opts.target || TARGET,
      dealer: Math.floor((opts.rnd || Math.random)() * n),
      handNo: 0,
      phase: 'idle',
      log: [], seq: 0, gameId: Math.random().toString(36).slice(2, 8),
    };
    startHand(st, opts.rnd);
    return st;
  }

  function teamName(st, t) {
    if (st.customTeamNames && st.customTeamNames[t]) return st.customTeamNames[t];
    if (st.n === 4) return t === 0 ? st.names[0] + ' et ' + st.names[2] : st.names[1] + ' et ' + st.names[3];
    return st.names[t];
  }

  // Les messages sont envoyés sous forme de clé + paramètres : chaque appareil
  // les affiche dans sa propre langue (voir i18n.js).
  function log(st, kind, key, p) {
    st.seq++;
    st.log.push({ id: st.seq, kind: kind || 'info', key, p: p || {} });
    if (st.log.length > 40) st.log.shift();
  }

  function addPoints(st, seat, pts, why, wp) {
    const t = st.teamOf[seat];
    st.scores[t] += pts;
    log(st, 'points', 'pts', { seat, pts, why, wp: wp || {} });
    checkWin(st);
  }

  function checkWin(st) {
    if (st.phase === 'gameOver') return true;
    let best = -1, winner = null;
    st.scores.forEach((s, t) => { if (s >= st.target && s > best) { best = s; winner = t; } });
    if (winner !== null) {
      st.phase = 'gameOver';
      st.winner = winner;
      log(st, 'win', 'win', { team: winner, pts: best });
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
    // Sans dmss, les cartes repartent dans l'ordre de la ramasse, paquet par paquet :
    // le tas de l'équipe du distributeur dessous, celui de l'autre équipe dessus.
    const dt = st.teamOf[st.dealer];
    const prev = st.piles ? st.piles.filter((_, t) => t !== dt).flat().concat(st.piles[dt]) : [];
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
    log(st, 'quiet', 'handStart', { hand: st.handNo, seat: st.dealer });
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
    st.dmssCount = 0;
  }

  function dmss(st, seat) {
    if (st.phase !== 'dealing' || seat !== st.dealer) throw new Error("Ce n'est pas toi qui distribues");
    riffle(st.deck, st.rnd || Math.random);
    st.dmssDone = true;
    st.dmssCount = (st.dmssCount || 0) + 1;
    log(st, 'deal', st.dmssCount > 1 ? 'dmssN' : 'dmss', { seat, n: st.dmssCount });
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
    log(st, 'quiet', 'dealt', { seat, per, method });
    startRoundAnnounces(st);
  }

  function aiDeal(st, rnd) {
    rnd = rnd || Math.random;
    // L'IA distributrice mélange toujours bien le paquet (5 à 7 dmss) : elle ne
    // profite jamais de l'ordre de la ramasse précédente (demandé par Med).
    const k = 5 + Math.floor(rnd() * 3);
    for (let i = 0; i < k; i++) dmss(st, st.dealer);
    deal(st, st.dealer, rnd() < 0.5 ? 'equipe' : 'sens');
  }

  // Ronda (paire) = 1 point, Tringa (brelan) = 5 points. La plus forte annonce gagne
  // et ramasse tous les points annoncés (à confirmer avec Med).
  // ---------- Annonces : Ronda, 2 Rondas, Tringa ----------
  // Chacun est libre d'annoncer ce qu'il a en main, avant de jouer sa première
  // carte de la distribution. Une combinaison cachée peut être dénoncée par
  // l'équipe adverse dès que deux cartes de même valeur ont été jouées : les
  // points vont alors à l'équipe qui dénonce. Une fausse dénonciation donne
  // 1 point à l'autre équipe.
  function comboOf(hand) {
    const cnt = {};
    hand.forEach(c => { cnt[c.v] = (cnt[c.v] || 0) + 1; });
    const vals = Object.keys(cnt).map(Number);
    const three = vals.filter(v => cnt[v] >= 3), pairs = vals.filter(v => cnt[v] === 2);
    const hi = a => a.reduce((m, v) => (VALUES.indexOf(v) > VALUES.indexOf(m) ? v : m), a[0]);
    if (three.length) return { type: 'Tringa', pts: 5, v: three[0], values: three };
    if (pairs.length >= 2) return { type: '2 Rondas', pts: 2, v: hi(pairs), values: pairs };
    if (pairs.length === 1) return { type: 'Ronda', pts: 1, v: pairs[0], values: pairs };
    return null;
  }
  function startRoundAnnounces(st) {
    st.round = {
      combos: st.hands.map(comboOf),
      declared: st.hands.map(() => false),
      firstPlayed: st.hands.map(() => false),
      played: st.hands.map(() => []),
      claimed: st.hands.map(() => false),
      resolved: false, settled: false, pending: [],
    };
  }
  function canDeclare(st, seat) {
    const r = st.round;
    return !!(r && st.phase === 'playing' && r.combos[seat] && !r.declared[seat] && !r.firstPlayed[seat] && !r.resolved);
  }
  function declare(st, seat) {
    if (!canDeclare(st, seat)) throw new Error('Rien à annoncer');
    st.round.declared[seat] = true;
    log(st, 'announce', 'declare', { seat, type: st.round.combos[seat].type });
  }
  // Les points de Ronda et de Tringa ne sont donnés qu'à la fin de la distribution
  // (Med, 2026-12-22), quand toutes ses cartes ont été jouées. On compare alors les
  // annonces : la plus forte gagne tous les points annoncés (égalité : personne),
  // puis on ajoute les points des dénonciations faites pendant le tour.
  function settleRound(st) {
    const r = st.round;
    if (!r || r.settled) return;
    r.settled = true;
    resolveAnnounces(st);
    for (const p of r.pending) { if (st.phase === 'gameOver') break; addPoints(st, p.seat, p.pts, p.why, p.wp); }
    r.pending = [];
  }
  // Fin officielle du tour (Med, 2026-12-22) : points d'annonce et de dénonciation, puis
  // distribution suivante ou fin de donne.
  function finishRound(st) {
    if (st.phase !== 'roundEnd') return;
    st.phase = 'playing';
    settleRound(st);
    if (st.phase === 'gameOver') return;
    if (st.deck.length) dealRound(st); else endHand(st);
  }
  function resolveAnnounces(st) {
    const r = st.round;
    if (!r || r.resolved) return;
    r.resolved = true;
    const anns = r.combos.map((c, seat) => (c && r.declared[seat] ? Object.assign({ seat }, c) : null)).filter(Boolean);
    if (!anns.length) return;
    // On dévoile les valeurs de chaque annonce, joueur par joueur, en un seul message.
    log(st, 'announce', 'reveal', { list: anns.map(a => ({ seat: a.seat, type: a.type, values: a.values.slice().sort((x, y) => x - y) })) });
    const rank = a => a.pts * 100 + VALUES.indexOf(a.v);
    const top = Math.max(...anns.map(rank));
    const winners = anns.filter(a => rank(a) === top);
    if (new Set(winners.map(a => st.teamOf[a.seat])).size > 1) { log(st, 'info', 'annTie'); return; }
    const total = anns.reduce((t, a) => t + a.pts, 0);
    addPoints(st, winners[0].seat, total, anns.length > 1 ? 'comboBest' : 'combo', { type: winners[0].type });
  }
  // Une combinaison cachée est « découverte » quand deux cartes d'une de ses valeurs ont été jouées.
  function revealed(st, seat) {
    const r = st.round; if (!r) return false;
    const c = r.combos[seat];
    if (!c || r.declared[seat] || r.claimed[seat]) return false;
    return c.values.some(v => r.played[seat].filter(x => x === v).length >= 2);
  }
  function claim(st, by, target) {
    const r = st.round;
    if (!r || r.settled || (st.phase !== 'playing' && st.phase !== 'roundEnd') || st.teamOf[by] === st.teamOf[target]) throw new Error('Dénonciation impossible');
    if (revealed(st, target)) {
      r.claimed[target] = true;
      const c = r.combos[target];
      roundPoints(st, by, c.pts, 'found', { type: c.type, target });
      return true;
    }
    roundPoints(st, target, 1, 'falseClaim', { by });
    return false;
  }
  // Points d'une dénonciation : gardés jusqu'à la fin du tour (donnés tout de suite si le tour est fini).
  function roundPoints(st, seat, pts, why, wp) {
    const r = st.round;
    if (r && !r.settled) { r.pending.push({ seat, pts, why, wp }); log(st, 'announce', why === 'found' ? 'foundLater' : 'falseLater', { seat, by: wp.by, target: wp.target, type: wp.type }); }
    else addPoints(st, seat, pts, why, wp);
  }
  // IA : remarque une combinaison cachée de l'adversaire 7 fois sur 10.
  function aiClaims(st, isAI, rnd) {
    rnd = rnd || Math.random;
    const r = st.round; if (!r || r.settled || (st.phase !== 'playing' && st.phase !== 'roundEnd')) return [];
    r.aiSeen = r.aiSeen || st.hands.map(() => false);
    const out = [];
    for (let t = 0; t < st.n; t++) {
      if (!revealed(st, t) || r.aiSeen[t]) continue;
      r.aiSeen[t] = true;
      const watchers = [...Array(st.n).keys()].filter(i => isAI(i) && st.teamOf[i] !== st.teamOf[t]);
      if (watchers.length && rnd() < 0.7) { claim(st, watchers[0], t); out.push(t); }
    }
    return out;
  }
  function aiMaybeDeclare(st, seat, rnd) {
    if (canDeclare(st, seat) && (rnd || Math.random)() < 0.85) declare(st, seat);
  }


  const bonteOpen = lp => !!lp && (!lp.taken.length || lp.chain > 0);
  // Ce que rapporterait le coup, sans modifier l'état (sert aussi à l'IA).
  function evaluate(st, seat, card) {
    const lp = st.lastPlay;
    let bonte = 0, chain = 0;
    // Bonte : on rejoue la valeur que l'adversaire vient de poser. Interdite si sa
    // carte a ramassé (Med, 2026-12-22), sauf s'il s'agissait elle-même d'une Bonte :
    // les Bontes en chaîne (1, puis 5, puis 10) restent possibles. Dans ce cas on lui
    // reprend sa carte et tout ce qu'il venait de ramasser avec.
    let stolen = [];
    if (lp && lp.v === card.v && st.teamOf[lp.seat] !== st.teamOf[seat] && bonteOpen(lp)) {
      bonte = BONTE_POINTS[Math.min(lp.chain, 2)];
      chain = Math.min(lp.chain + 1, 2);
      stolen = lp.taken || [];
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
    const missa = captured.length > 0 && remaining === 0 && !lastCardOfHand ? 1 : 0;
    return { bonte, chain, captured, stolen, takes, missa };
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
    if (st.round) { st.round.firstPlayed[seat] = true; st.round.played[seat].push(card.v); }
    const team = st.teamOf[seat];
    st.moveSeq = (st.moveSeq || 0) + 1;
    st.lastMove = { seat, card, captured: ev.captured.map(c => c.id), capturedCards: ev.captured.concat(ev.stolen), stolen: ev.stolen.slice(), victimTeam: ev.stolen.length ? st.teamOf[st.lastPlay.seat] : null, tableBefore: st.table.slice(), bonte: ev.bonte, missa: ev.missa, seq: st.moveSeq };
    if (ev.takes) {
      const ids = new Set(ev.captured.map(c => c.id));
      st.table = st.table.filter(c => !ids.has(c.id));
      if (ev.stolen.length) {
        const sid = new Set(ev.stolen.map(c => c.id)), vt = st.teamOf[st.lastPlay.seat];
        st.piles[vt] = st.piles[vt].filter(c => !sid.has(c.id));
      }
      st.piles[team].push(card, ...ev.captured, ...ev.stolen);
      st.lastCapturer = seat;
      st.lastCaptureValue = card.v;
      st.lastCaptureCard = card;
      log(st, 'play', 'take', { seat, card: card.id, cap: ev.captured.map(c => c.id), stolen: ev.stolen.map(c => c.id), victim: ev.stolen.length ? st.lastPlay.seat : null });
    } else {
      st.table.push(card);
      log(st, 'play', 'put', { seat, card: card.id });
    }
    // Ce que ce coup a ramassé : une Bonte de l'adversaire pourra le lui reprendre.
    st.lastPlay = { seat, v: card.v, chain: ev.bonte ? ev.chain : 0, taken: ev.takes ? [card, ...ev.captured, ...ev.stolen] : [] };
    if (ev.bonte) addPoints(st, seat, ev.bonte, ev.bonte === 10 ? 'bonte3' : ev.bonte === 5 ? 'bonte2' : 'bonte');
    if (ev.missa) addPoints(st, seat, 1, 'missa');
    if (st.phase === 'gameOver') return ev;
    st.turn = (seat + 1) % st.n;
    // Toutes les cartes du tour sont jouées : le tour reste ouvert quelques secondes
    // (3 s, gérées par l'appli) pour les dernières dénonciations, puis finishRound le clôt.
    if (st.hands.every(h => h.length === 0)) st.phase = 'roundEnd';
    return ev;
  }

  // Fin de donne : le dernier à avoir pris ramasse la table. Normalement c'est
  // l'équipe du distributeur. Si c'est l'équipe adverse, elle gagne 5 points,
  // ou 10 points si sa dernière prise s'est faite avec un 12.
  // Fin de donne : le dernier à avoir pris ramasse la table et gagne un bonus
  // selon la carte de cette dernière prise : 1 = rien, 12 = 10 points,
  // toute autre carte = 5 points. Même règle pour les deux équipes.
  function lastTakeBonus(v) { return v === 1 ? 0 : v === 12 ? 10 : 5; }
  function endHand(st) {
    const taker = st.lastCapturer !== null ? st.lastCapturer : st.dealer;
    const last = st.lastCapturer !== null ? {
      seat: st.lastCapturer, name: st.names[st.lastCapturer], team: st.teamOf[st.lastCapturer],
      v: st.lastCaptureValue, card: st.lastCaptureCard,
      // Exception : si c'est le coéquipier du distributeur qui finit, personne n'a de bonus.
      partner: st.lastCapturer !== st.dealer && st.teamOf[st.lastCapturer] === st.teamOf[st.dealer],
      pts: st.lastCapturer !== st.dealer && st.teamOf[st.lastCapturer] === st.teamOf[st.dealer] ? 0 : lastTakeBonus(st.lastCaptureValue), rest: st.table.length,
      dealerTeam: st.teamOf[st.lastCapturer] === st.teamOf[st.dealer],
    } : null;
    // Le distributeur joue toujours la dernière carte de la donne : s'il ramasse avec
    // un 1, son équipe perd 5 points (Med, 2026-12-22), sans descendre sous 0.
    const lm = st.lastMove, dt = st.teamOf[st.dealer];
    const penalty = lm && lm.seat === st.dealer && lm.card.v === 1 && (lm.captured.length || lm.bonte) ? { seat: st.dealer, team: dt, pts: Math.min(5, st.scores[dt]) } : null;
    st.handSummary = { teams: [], last, penalty };
    if (penalty && penalty.pts) { st.scores[dt] -= penalty.pts; log(st, 'points', 'penalty', { seat: st.dealer, pts: penalty.pts }); }
    if (st.table.length) {
      st.piles[st.teamOf[taker]].push(...st.table);
      log(st, 'info', 'rest', { seat: taker });
      st.table = [];
    }
    if (last && last.pts) {
      addPoints(st, last.seat, last.pts, 'lastTake', { v: last.v });
      if (st.phase === 'gameOver') return;
    } else if (last) log(st, 'info', last.partner ? 'noBonusPartner' : 'noBonus1', { seat: last.seat });
    // L'équipe qui a le plus de cartes marque la différence avec l'autre équipe.
    const most = Math.max(...st.piles.map(p => p.length));
    const summary = st.piles.map((p, t) => {
      const others = Math.max(...st.piles.filter((_, u) => u !== t).map(q => q.length));
      return { team: t, name: teamName(st, t), cards: p.length, pts: p.length === most && p.length > others ? p.length - others : 0 };
    });
    st.handSummary.teams = summary;
    summary.forEach(s => {
      if (s.pts) { st.scores[s.team] += s.pts; log(st, 'points', 'cards', { team: s.team, cards: s.cards, pts: s.pts }); }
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
      phase: st.phase, winner: st.winner, turn: st.turn, dealer: st.dealer, handNo: st.handNo, dealNo: st.dealNo, dmssDone: !!st.dmssDone, dmssCount: st.dmssCount || 0,
      table: st.table, deckCount: st.deck.length,
      handCounts: st.hands.map(h => h.length),
      hand: seat !== null && seat !== undefined && st.hands[seat] ? st.hands[seat] : null,
      pileCounts: st.piles.map(p => p.length),
      lastMove: st.lastMove || null, lastPlaySeat: bonteOpen(st.lastPlay) ? st.lastPlay.seat : null, partnerOfDealer: (st.dealer + 2) % st.n, lastCapturer: st.lastCapturer, lastCaptureValue: st.lastCaptureValue, lastDeal: st.lastDeal || null,
      myCombo: seat !== null && seat !== undefined && st.round && canDeclare(st, seat) ? st.round.combos[seat].type : null,
      declared: st.round ? st.round.declared.slice() : [], log: st.log.slice(-20), gameId: st.gameId, handSummary: st.handSummary,
      teamNames: [...Array(st.nTeams)].map((_, t) => teamName(st, t)),
      customTeamNames: st.customTeamNames || null,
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
      let s = (ev.bonte + ev.missa) * 10 + (ev.takes ? ev.captured.length + ev.stolen.length + 1 : 0) * 2;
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

  const api = { settleRound, finishRound, VALUES, SUITS, DEAL_METHODS, createGame, play, nextHand, viewFor, aiChoose, evaluate, label, teamName, deal, dmss, aiDeal, riffle, lastTakeBonus, declare, canDeclare, claim, aiClaims, aiMaybeDeclare, revealed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Ronda = api;
})(typeof window !== 'undefined' ? window : globalThis);
