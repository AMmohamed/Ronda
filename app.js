// Interface et réseau de l'appli Ronda.
// L'hôte fait tourner le moteur (engine.js) et l'IA ; les invités et
// spectateurs se connectent à lui en direct (WebRTC via PeerJS).
(function () {
  'use strict';
  const R = window.Ronda, I18N = window.I18N, T = I18N.T;
  const $ = id => document.getElementById(id);
  const PREFIX = 'ronda-v1-';
  const AI_NAMES = ['Ali', 'Nora', 'Karim', 'Samia'];
  const SUIT_ICON = { oros: '🪙', copas: '🏆', espadas: '🗡️', bastos: '🪵' };
  const FAST = new URLSearchParams(location.search).has('fast'); // tests automatiques
  const AI_DELAY = FAST ? 20 : 900,
  // Temps de réflexion de l'IA : entre 1,6 et 3,4 s, au hasard, comme un vrai joueur.
  aiThink = () => FAST ? 20 : 2400 + Math.random() * 2600 + (Math.random() < 0.25 ? 1500 : 0), NEXT_HAND_DELAY = FAST ? 150 : 12000;
  const FLY = FAST ? 10 : 450, FLY0 = FLY, CAP_SHOW = FAST ? 10 : 1400, CAP_SHOW0 = CAP_SHOW, CAP_TAKE = FAST ? 10 : 600; // prise : carte posée visible 1,1 s, puis ramassage
  const DEAL_STEP = FAST ? 5 : 260; // une carte toutes les 260 ms pendant la distribution
  // Serveur de mise en relation : PeerJS public par défaut. Pour utiliser le sien,
  // ajouter ?signal=hote:port à l'adresse (ex. ?signal=localhost:9000).
  const SIGNAL = new URLSearchParams(location.search).get('signal');
  // Serveurs ICE : STUN pour la connexion directe, et un relais TURN gratuit
  // (Open Relay de Metered, 20 Go/mois, sans inscription) pour les réseaux
  // mobiles 4G/5G où la connexion directe échoue souvent.
  const TURN_HOST = 'staticauth.openrelay.metered.ca', TURN_SECRET = 'openrelayprojectsecret';
  async function iceServers() {
    const list = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.relay.metered.ca:80' }];
    try {
      const user = Math.floor(Date.now() / 1000) + 24 * 3600 + ':ronda';
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(TURN_SECRET), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
      const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(user));
      const credential = btoa(String.fromCharCode(...new Uint8Array(sig)));
      list.push({ urls: [`turn:${TURN_HOST}:80`, `turn:${TURN_HOST}:80?transport=tcp`, `turn:${TURN_HOST}:443`, `turns:${TURN_HOST}:443?transport=tcp`], username: user, credential });
    } catch (e) { /* pas de relais : la connexion directe reste possible */ }
    return list;
  }
  async function peerOpts() {
    const opts = { config: { iceServers: await iceServers() } };
    if (SIGNAL) {
      const [host, port] = SIGNAL.split(':');
      Object.assign(opts, { host, port: +port || 443, path: '/', secure: location.protocol === 'https:' });
    }
    return opts;
  }
  const CONNECT_TIMEOUT = 20000;
  const ROUND_GRACE = 3000; // délai de dénonciation après chaque tour (Med, 2026-12-22)

  const app = {
    role: null, name: '', code: '', seatsN: 4,
    clientId: localStorage.getItem('ronda.clientId') || Math.random().toString(36).slice(2, 10),
    peer: null, conns: new Map(), hostConn: null,
    seats: [], spectators: [], game: null, started: false,
    view: null, lobby: null, mySeat: null, lastLogId: 0, aiTimer: null, handTimer: null,
  };
  localStorage.setItem('ronda.clientId', app.clientId);

  // ---------- utilitaires ----------
  function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); }
  let toastTimer;
  function toast(text) { const t = $('toast'); t.textContent = text; t.style.display = 'block'; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.style.display = 'none'), 2600); }
  // Un seul message éphémère à la fois, en haut. Les messages arrivés en même
  // temps passent l'un après l'autre (au plus 3 en attente).
  // ---------- sons ----------
  // Sons discrets fabriqués par le navigateur (aucun fichier à télécharger).
  // Bouton 🔊/🔇 en haut pour couper ; le choix est gardé sur le téléphone.
  let audio = null, muted = localStorage.getItem('ronda.muted') === '1';
  function ac() {
    if (!audio) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; audio = new C(); }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  document.addEventListener('pointerdown', () => ac(), { once: true });
  function tone(freq, start, dur, vol, type) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + start;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function swish(start, dur, vol, hp) {
    const a = ac(); if (!a) return;
    const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + start;
    src.buffer = buf; f.type = 'highpass'; f.frequency.value = hp || 1800; g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(a.destination); src.start(t);
  }
  function sfx(name) {
    if (muted || FAST || !audio || audio.state !== 'running') return;
    switch (name) {
      case 'deal': swish(0, 0.07, 0.12, 2500); break;
      case 'play': swish(0, 0.09, 0.18, 900); tone(140, 0, 0.08, 0.12, 'triangle'); break;
      case 'take': tone(660, 0, 0.12, 0.07); tone(880, 0.09, 0.16, 0.07); break;
      case 'points': tone(988, 0, 0.18, 0.05); tone(1319, 0.08, 0.25, 0.05); break;
      case 'turn': tone(523, 0, 0.12, 0.04); break;
      case 'drum': for (let i = 0; i < 6; i++) tone(110, i * 0.11, 0.09, 0.07, 'triangle'); break;
      case 'fanfare': [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.3, 0.06, 'triangle')); break;
      case 'nothing': tone(330, 0, 0.2, 0.05, 'triangle'); tone(262, 0.15, 0.3, 0.05, 'triangle'); break;
      case 'win': [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.35, 0.06, 'triangle')); break;
    }
  }
  function setMuted(m) { muted = m; localStorage.setItem('ronda.muted', m ? '1' : '0'); $('btnSound').textContent = m ? '🔇' : '🔊'; }
  const toastQueue = [];
  let toastBusy = false;
  // Le dmss s'affiche tout de suite (il remplace un dmss précédent encore affiché).
  function queueToast(text, points, now) {
    if (now) {
      for (let i = toastQueue.length - 1; i >= 0; i--) if (toastQueue[i].now) toastQueue.splice(i, 1);
      if (toastBusy && app.toastNow) { toastQueue.unshift({ text, points, now }); clearTimeout(toastTimer); nextToast(); return; }
    }
    toastQueue.push({ text, points, now });
    while (toastQueue.length > 3) toastQueue.shift();
    if (!toastBusy) nextToast();
  }
  function nextToast() {
    const t = $('toast');
    if (!toastQueue.length) { toastBusy = false; t.style.display = 'none'; return; }
    toastBusy = true;
    const item = toastQueue.shift();
    app.toastNow = !!item.now;
    t.textContent = item.text; t.style.display = 'block';
    if (item.points) sfx('points');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(nextToast, FAST ? 30 : 2000);
  }
  function newCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
  // Dans l'appli Android, la page n'a pas d'adresse publique : le lien d'invitation
  // pointe vers la version web, que les amis peuvent ouvrir sans installer l'appli.
  const WEB_URL = 'https://ammohamed.github.io/Ronda/';
  const IN_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  function inviteLink() { return (IN_APP ? WEB_URL : location.origin + location.pathname) + '?table=' + app.code + (SIGNAL ? '&signal=' + SIGNAL : ''); }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function getName() { const n = $('name').value.trim(); if (!n) { toast(T('typeName')); $('name').focus(); return null; } localStorage.setItem('ronda.name', n); return n.slice(0, 14); }
  // Points en Rchoom : un bâtonnet vaut 5 points, une pierre 1 point.
  function rchoom(n) {
    const sticks = Math.floor(n / 5), stones = n % 5;
    const html = '<span class="stick"></span>'.repeat(sticks) + '<span class="stone"></span>'.repeat(stones);
    return `<span class="rchoom" title="${T('points', { n })}">${html || '<span class="zero">–</span>'}</span>`;
  }
  // Visuel des cartes : choix propre à chaque joueur, gardé sur son appareil.
  let cardStyle = localStorage.getItem('ronda.cards') || 'es';
  function cardHtml(c, extra) {
    if (cardStyle === 'es' && window.SpanishCards) return `<div class="card es ${c.s} ${extra || ''}" data-id="${c.id}">${window.SpanishCards.svg(c)}</div>`;
    return `<div class="card ${c.s} ${extra || ''}" data-id="${c.id}"><span class="v">${c.v}</span><span class="s">${SUIT_ICON[c.s]}</span><span class="n">${T('suit.' + c.s)}</span></div>`;
  }
  function renderStyles() {
    $('styleSeg').innerHTML = `<span class="hint" style="margin-inline-end:4px">${esc(T('cardStyle'))}</span>` + ['es', 'classic'].map(k => `<button data-style="${k}" class="${k === cardStyle ? 'sel' : ''}">${esc(T(k === 'es' ? 'styleSpanish' : 'styleClassic'))}</button>`).join('');
  }
  function setCardStyle(k) {
    cardStyle = k; localStorage.setItem('ronda.cards', k); renderStyles();
    if (app.view && app.lobby && app.lobby.started) renderGame();
  }
  $('styleSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setCardStyle(b.dataset.style); });
  $('btnStyle').onclick = () => setCardStyle(cardStyle === 'es' ? 'classic' : 'es');

  // ---------- WhatsApp ----------
  function waGroupLink() { return (app.lobby && app.lobby.waGroup) || ''; }
  // WhatsApp ne permet à aucune appli de lancer l'appel : on ouvre le groupe
  // (ou WhatsApp pour choisir la discussion) et chacun appuie sur « appeler ».
  function openCall() {
    const g = waGroupLink();
    if (g) { openOut(g); return; }
    toast(app.role === 'guest' ? T('noGroupGuest') : T('noGroupHost'));
    setTimeout(() => openOut('https://wa.me/?text=' + encodeURIComponent(T('callText'))), 900);
  }
  // Ouvre WhatsApp à côté, sans jamais quitter la page : si l'hôte quittait la
  // page, sa table fermerait et les invités ne pourraient plus se connecter.
  function openOut(url) {
    const w = window.open(url, '_blank');
    if (!w) toast(T('allowPopups'));
  }
  function shareWa() {
    const txt = T('shareText', { link: inviteLink(), code: app.code });
    openOut('https://wa.me/?text=' + encodeURIComponent(txt));
    toast(T('afterShare'));
  }

  // ---------- hôte ----------
  // Prénom brut : chaque appareil ajoute lui-même « (IA) » ou « (absent) » dans sa langue.
  function seatName(i) { const s = app.seats[i]; return s.clientId ? s.name : AI_NAMES[i - 1] || 'IA'; }
  function displayName(s) { return s.human ? s.name + (s.connected ? '' : ' (' + T('absent') + ')') : s.name + ' 🤖'; }
  function teamLabel(v, t) {
    const c = v.customTeamNames && v.customTeamNames[t];
    if (c) return c;
    return T('and', { a: v.names[t], b: v.names[t + 2] });
  }
  function isHumanTurn(i) { const s = app.seats[i]; return !!(s.clientId && s.connected); }
  function lobbyInfo() {
    return {
      code: app.code, started: app.started, seatsN: app.seatsN, waGroup: localStorage.getItem('ronda.waGroup') || '',
      seats: app.seats.map((s, i) => ({ name: seatName(i), human: !!s.clientId, connected: !!s.connected, host: i === 0 })),
      spectators: app.spectators.map(c => c.name),
      paused: [...(app.histPausers || new Map()).values()],
      teamNames: app.teamNames || ['', ''],
    };
  }
  function broadcast() {
    if (app.game) { app.game.names = app.seats.map((_, i) => seatName(i)); app.game.customTeamNames = app.teamNames || null; }
    const lobby = lobbyInfo();
    for (const [, c] of app.conns) {
      const seat = app.seats.findIndex(s => s.clientId === c.clientId);
      const mySeat = seat >= 0 ? seat : null;
      try { c.conn.send({ t: 'state', lobby, seat: mySeat, view: app.game ? R.viewFor(app.game, mySeat) : null }); } catch (e) { /* connexion en cours de fermeture */ }
    }
    receive({ lobby, seat: 0, view: app.game ? R.viewFor(app.game, 0) : null });
    pump();
  }
  function pump() {
    const g = app.game;
    if (!g) return;
    if (g.lastDeal && g.lastDeal.seq !== app.hostDealSeen) {
      app.hostDealSeen = g.lastDeal.seq;
      app.animEnd = Date.now() + g.lastDeal.per * g.n * DEAL_STEP + 500;
    }
    if (g.lastMove && g.lastMove.seq !== app.hostMoveSeen) {
      app.hostMoveSeen = g.lastMove.seq;
      app.capEnd = Date.now() + FLY + (g.lastMove.captured.length || g.lastMove.bonte ? CAP_SHOW + CAP_TAKE : 0) + (FAST ? 0 : 500);
    }
    if (app.aiTimer) return;
    // L'IA commence à « réfléchir » une fois la distribution ou la prise précédente terminée.
    const wait = Math.max(0, (app.animEnd || 0) - Date.now() + (FAST ? 0 : 700), (app.capEnd || 0) - Date.now()) + aiThink();
    if (g.phase === 'playing' && !isHumanTurn(g.turn)) {
      app.aiTimer = setTimeout(() => {
        app.aiTimer = null;
        if (g !== app.game || g.phase !== 'playing' || isHumanTurn(g.turn)) return broadcast();
        R.aiMaybeDeclare(g, g.turn);
        R.play(g, g.turn, R.aiChoose(g, g.turn));
        aiWatch(g);
        broadcast();
      }, wait);
    } else if (g.phase === 'dealing' && !isHumanTurn(g.dealer)) {
      // L'IA distributrice fait ses dmss un par un (5 à 7), chacun annoncé
      // aussitôt, puis distribue.
      const key = g.handNo + ':' + g.dealNo;
      if (app.aiDealKey !== key) { app.aiDealKey = key; app.aiDmssTarget = 5 + Math.floor(Math.random() * 3); }
      const first = !g.dmssCount;
      const delay = Math.max(FAST ? 30 : first ? 1500 + Math.random() * 1000 : 650 + Math.random() * 450, (app.capEnd || 0) - Date.now() + (FAST ? 0 : 400));
      app.aiTimer = setTimeout(() => {
        app.aiTimer = null;
        if (g !== app.game || g.phase !== 'dealing' || isHumanTurn(g.dealer)) return broadcast();
        if ((g.dmssCount || 0) < app.aiDmssTarget) R.dmss(g, g.dealer);
        else R.deal(g, g.dealer, Math.random() < 0.5 ? 'equipe' : 'sens');
        broadcast();
      }, (g.dmssCount || 0) >= app.aiDmssTarget && !FAST ? 900 + Math.random() * 600 : delay);
    } else if (g.phase === 'roundEnd') {
      // Fin du tour : encore 3 s pour dénoncer une Ronda cachée, comptées après
      // l'animation de la dernière carte. Ensuite le tour est officiellement fini.
      app.aiTimer = setTimeout(() => {
        app.aiTimer = null;
        if (g === app.game && g.phase === 'roundEnd') R.finishRound(g);
        broadcast();
      }, Math.max(0, (app.capEnd || 0) - Date.now()) + (FAST ? 30 : ROUND_GRACE));
    } else if (g.phase === 'handEnd' && !app.handTimer) {
      // Si quelqu'un consulte l'historique, le jeu est en pause : la donne suivante
      // attend qu'il le ferme (puis encore 3 s).
      const next = () => {
        app.handTimer = null;
        if (g !== app.game || g.phase !== 'handEnd') return;
        if (app.histPausers && app.histPausers.size) { app.handTimer = setTimeout(next, 500); app.wasPaused = true; return; }
        if (app.wasPaused) { app.wasPaused = false; app.handTimer = setTimeout(next, FAST ? 30 : 3000); return; }
        R.nextHand(g); broadcast();
      };
      app.handTimer = setTimeout(next, NEXT_HAND_DELAY);
    }
  }
  // Les IA adverses remarquent parfois une Ronda cachée (après un petit délai).
  function aiWatch(g) {
    setTimeout(() => {
      if (g !== app.game || g.phase === 'gameOver') return;
      if (R.aiClaims(g, i => !isHumanTurn(i)).length) broadcast();
    }, FAST ? 10 : 1500);
  }
  function hostAnnounce(seat, kind, target) {
    const g = app.game; if (!g || !isHumanTurn(seat)) return;
    try {
      if (kind === 'declare') R.declare(g, seat);
      else R.claim(g, seat, Number(target));
    } catch (e) { return; }
    broadcast();
  }
  function hostPlay(seat, cardId) {
    const g = app.game;
    if (!g || g.phase !== 'playing' || g.turn !== seat || !isHumanTurn(seat)) return;
    try { R.play(g, seat, cardId); } catch (e) { return; }
    aiWatch(g);
    broadcast();
  }
  function hostDeal(seat, action, method) {
    const g = app.game;
    if (!g || g.phase !== 'dealing' || g.dealer !== seat || !isHumanTurn(seat)) return;
    try { if (action === 'dmss') R.dmss(g, seat); else R.deal(g, seat, method); } catch (e) { return; }
    broadcast();
  }
  function startGame() {
    app.started = true;
    app.game = R.createGame({ seats: app.seatsN, names: app.seats.map((_, i) => seatName(i)), teamNames: app.teamNames || null });
    app.lastLogId = 0;
    broadcast();
  }
  function setupSeats() {
    app.seats = [...Array(app.seatsN)].map(() => ({ clientId: null, name: '', connected: false }));
    app.seats[0] = { clientId: app.clientId, name: app.name, connected: true };
    app.spectators = [];
  }
  const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  function nameTaken(name, clientId) {
    return app.seats.some(s => s.clientId && s.clientId !== clientId && sameName(s.name, name))
      || app.spectators.some(e => e.clientId !== clientId && sameName(e.name, name));
  }
  function onHello(entry, msg) {
    entry.clientId = String(msg.clientId || entry.conn.peer).slice(0, 20);
    entry.name = String(msg.name || 'Invité').slice(0, 14);
    // Deux personnes ne peuvent pas avoir le même prénom à une table.
    if (nameTaken(entry.name, entry.clientId)) {
      try { entry.conn.send({ t: 'nameTaken', name: entry.name }); } catch (e) { /* ignoré */ }
      app.conns.delete(entry.conn.peer);
      setTimeout(() => { try { entry.conn.close(); } catch (e) { /* ignoré */ } }, 500);
      return;
    }
    let seat = app.seats.findIndex(s => s.clientId === entry.clientId);
    if (seat < 0) seat = app.seats.findIndex((s, i) => i > 0 && !s.clientId);
    if (seat < 0) seat = app.seats.findIndex((s, i) => i > 0 && !s.connected); // place d'un absent
    if (seat > 0) {
      app.seats[seat] = { clientId: entry.clientId, name: entry.name, connected: true };
      app.spectators = app.spectators.filter(c => c !== entry);
      toast(T('joined', { name: entry.name }));
    } else {
      if (!app.spectators.includes(entry)) app.spectators.push(entry);
      toast(T('watching', { name: entry.name }));
    }
    broadcast();
  }
  // Historique ouvert en fin de donne : met le jeu en pause pour tout le monde.
  function hostHist(clientId, name, on) {
    app.histPausers = app.histPausers || new Map();
    const g = app.game, allowed = g && (g.phase === 'handEnd' || g.phase === 'gameOver');
    if (on && allowed) app.histPausers.set(clientId, name); else app.histPausers.delete(clientId);
    broadcast();
  }
  function onGuestGone(entry) {
    if (!app.conns.has(entry.conn.peer)) return; // déjà traité
    if (app.histPausers) app.histPausers.delete(entry.clientId);
    app.conns.delete(entry.conn.peer);
    app.spectators = app.spectators.filter(c => c !== entry);
    const seat = app.seats.findIndex(s => s.clientId === entry.clientId);
    if (seat > 0) {
      if (app.started) app.seats[seat].connected = false; // l'IA joue à sa place, il peut revenir
      else app.seats[seat] = { clientId: null, name: '', connected: false };
      toast(T(app.started ? 'leftAi' : 'left', { name: entry.name }));
    }
    broadcast();
  }
  function createTable(solo) {
    const name = getName(); if (!name) return;
    app.name = name; app.role = solo ? 'solo' : 'host'; app.code = newCode();
    setupSeats();
    if (solo) { app.lobby = lobbyInfo(); startGame(); return; }
    openHostPeer();
  }
  async function openHostPeer() {
    $('lobbyMsg').textContent = T('opening');
    show('lobby');
    const peer = new Peer(PREFIX + app.code, await peerOpts());
    app.peer = peer;
    const timer = setTimeout(() => { if (!peer.open) connFailed(T('openFail')); }, CONNECT_TIMEOUT);
    peer.on('open', () => {
      clearTimeout(timer); $('lobbyMsg').textContent = location.protocol === 'file:' ? T('localPage') : T('tableOpen'); broadcast(); });
    peer.on('connection', conn => {
      const entry = { conn, clientId: null, name: '', lastSeen: Date.now() };
      app.conns.set(conn.peer, entry);
      conn.on('data', msg => {
        entry.lastSeen = Date.now();
        if (!msg || typeof msg !== 'object') return;
        if (msg.t === 'hello') onHello(entry, msg);
        else if (msg.t === 'declare' || msg.t === 'claim') { const seat = app.seats.findIndex(s => s.clientId === entry.clientId); if (seat > 0) hostAnnounce(seat, msg.t, msg.target); }
        else if (msg.t === 'dmss' || msg.t === 'deal') { const seat = app.seats.findIndex(s => s.clientId === entry.clientId); if (seat > 0) hostDeal(seat, msg.t, String(msg.method)); }
        else if (msg.t === 'hist') hostHist(entry.clientId, entry.name, !!msg.on);
        else if (msg.t === 'play') { const seat = app.seats.findIndex(s => s.clientId === entry.clientId); if (seat > 0) hostPlay(seat, String(msg.cardId)); }
      });
      conn.on('close', () => onGuestGone(entry));
      conn.on('error', () => onGuestGone(entry));
    });
    peer.on('error', err => {
      if (err.type === 'unavailable-id') { peer.destroy(); app.code = newCode(); openHostPeer(); return; }
      connFailed(T('connProblem', { e: err.type }));
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* ignoré */ } });
    // Un invité qui ferme l'appli n'envoie pas toujours de « close » : on surveille ses signes de vie.
    if (!app.watchdog) app.watchdog = setInterval(() => {
      for (const [, e] of app.conns) if (Date.now() - e.lastSeen > 8000) { try { e.conn.close(); } catch (x) { /* ignoré */ } onGuestGone(e); }
    }, 2000);
    broadcast();
  }

  // ---------- invité ----------
  // Échec de connexion : message clair + bouton pour réessayer.
  function connFailed(text) {
    if (app.connected) return;
    $('lobbyMsg').innerHTML = esc(text) + '<br><button id="btnRetry" style="margin-top:10px">' + esc(T('retry')) + '</button>';
    $('btnRetry').onclick = () => location.reload();
  }
  async function joinTable(code) {
    const name = getName(); if (!name) return;
    code = (code || '').trim().toUpperCase();
    if (code.length !== 6) { toast(T('code6')); return; }
    app.name = name; app.role = 'guest'; app.code = code;
    app.connected = false; app.nameRefused = false; const attempt = app.attempt = (app.attempt || 0) + 1;
    // Tant que l'hôte n'a pas répondu, l'invité ne voit pas les boutons de l'hôte.
    $('lobbyCode').textContent = code; $('lobbyRole').textContent = T('guest');
    ['btnStart', 'waPanel', 'btnShareWa'].forEach(id => ($(id).style.display = 'none'));
    show('lobby'); $('lobbyMsg').textContent = T('connecting');
    const peer = new Peer(await peerOpts());
    app.peer = peer;
    setTimeout(() => app.attempt === attempt && connFailed(peer.open
      ? T('noAnswer') : T('noSignal')), CONNECT_TIMEOUT);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code, { reliable: true });
      app.hostConn = conn;
      conn.on('open', () => {
        app.connected = true;
        conn.send({ t: 'hello', name: app.name, clientId: app.clientId });
        setInterval(() => { if (conn.open) conn.send({ t: 'ping' }); }, 2000);
      });
      conn.on('data', msg => {
        if (msg && msg.t === 'state') receive(msg);
        else if (msg && msg.t === 'nameTaken') {
          app.connected = true; // pas de message d'échec réseau
          app.nameRefused = true;
          if (app.peer) app.peer.destroy();
          show('home');
          $('netWarn').textContent = T('nameTaken', { name: msg.name });
          $('name').focus(); $('name').select();
        }
      });
      conn.on('close', () => {
        if (app.nameRefused) return; toast(T('hostClosed')); $('lobbyMsg').textContent = T('hostClosedDot'); });
    });
    peer.on('error', err => {
      if (err.type === 'peer-unavailable') { app.connected = false; connFailed(T('notFound')); }
      else connFailed(T('connProblem', { e: err.type }));
    });
  }

  // ---------- langue ----------
  // Les prénoms et noms d'équipe sont recalculés sur chaque appareil, dans sa langue.
  function localize() {
    const v = app.view, L = app.lobby;
    if (!v || !L) return;
    v.names = v.names.map((n, i) => (L.seats[i] ? displayName(L.seats[i]) : n));
    v.teamNames = v.teamNames.map((_, t) => teamLabel(v, t));
  }
  // Message de la partie (clé + paramètres envoyés par l'hôte) dans la langue de l'appareil.
  function logText(e, v) {
    const p = e.p || {}, nm = i => (v.names[i] != null ? v.names[i] : '?'), combo = c => T('combo.' + c);
    switch (e.key) {
      case 'pts': {
        const wp = p.wp || {};
        const why = T('why.' + p.why, { type: wp.type ? combo(wp.type) : '', target: wp.target != null ? nm(wp.target) : '', by: wp.by != null ? nm(wp.by) : '', v: wp.v });
        return T('log.pts', { name: nm(p.seat), why, pts: p.pts });
      }
      case 'win': return T('log.win', { team: v.teamNames[p.team], pts: p.pts });
      case 'cards': return T('log.cards', { team: v.teamNames[p.team], cards: p.cards, pts: p.pts });
      case 'reveal': return T('log.reveal', { list: (p.list || []).map(a => nm(a.seat) + ' : ' + T('comboOf', { type: combo(a.type), v: a.values.join(T('andSep')) })).join(' · ') });
      case 'handStart': return T('log.handStart', { hand: p.hand, name: nm(p.seat) });
      case 'dealt': return T('log.dealt', { name: nm(p.seat), per: p.per, method: T(p.method === 'equipe' ? 'mEquipe' : 'mSens') });
      case 'put': return T('log.put', { name: nm(p.seat), card: cardLabel(p.card) });
      case 'take': {
        const cap = (p.cap || []).map(cardLabel).join(', ');
        let t = cap ? T('log.take', { name: nm(p.seat), card: cardLabel(p.card), cards: cap }) : T('log.takeNone', { name: nm(p.seat), card: cardLabel(p.card) });
        if (p.stolen && p.stolen.length) t += T('stolenPart', { cards: p.stolen.map(cardLabel).join(', '), victim: nm(p.victim) });
        return t;
      }
      case 'penalty': return T('log.penalty', { name: nm(p.seat), pts: p.pts });
      case 'foundLater': return T('log.foundLater', { name: nm(p.seat), type: combo(p.type), target: nm(p.target) });
      case 'falseLater': return T('log.falseLater', { name: nm(p.seat), by: nm(p.by) });
      case 'declare': case 'shows': return T('log.' + e.key, { name: nm(p.seat), type: combo(p.type), v: p.v });
      default: return T('log.' + e.key, { name: nm(p.seat), n: p.n });
    }
  }
  function cardLabel(id) { const [v, su] = String(id).split('-'); return v + ' ' + (SUIT_ICON[su] || ''); }
  // ---------- historique ----------
  // Chaque appareil garde tous les événements reçus depuis son arrivée à la table.
  function recordHistory(v) {
    if (!v || !v.log) return;
    if (app.histGame !== v.gameId) { app.histGame = v.gameId; app.history = []; app.histLast = 0; }
    for (const e of v.log) if (e.id > app.histLast) { app.history.push(e); app.histLast = e.id; }
    if ($('histOverlay').style.display === 'flex') renderHistory();
  }
  function renderHistory() {
    const v = app.view; if (!v) return;
    const rows = (app.history || []).filter(e => e.key !== 'shows').map(e => {
      const txt = logText(e, v);
      return e.key === 'handStart' ? `<div class="hh">${esc(txt)}</div>` : `<div class="k-${e.kind}">${esc(txt)}</div>`;
    }).reverse();
    $('histBox').innerHTML = `<h3 style="margin:4px 0">${esc(T('hist'))}</h3><div class="hint">${esc(T('newestFirst'))}</div><div class="hlist">${rows.join('') || esc(T('histEmpty'))}</div><button id="btnHistClose" style="margin-top:10px;width:100%">${esc(T('close'))}</button>`;
    $('btnHistClose').onclick = closeHistory;
  }
  // L'historique ne s'ouvre qu'entre deux donnes (contre la triche) ; pendant
  // sa lecture, la donne suivante attend.
  function histAllowed() { const v = app.view; return !!v && (v.phase === 'handEnd' || v.phase === 'gameOver'); }
  function sendHist(on) {
    if (app.role === 'guest') { app.hostConn && app.hostConn.open && app.hostConn.send({ t: 'hist', on }); }
    else hostHist(app.clientId, app.name, on);
  }
  function openHistory() { if (!histAllowed()) return; renderHistory(); $('histOverlay').style.display = 'flex'; app.histOpen = true; sendHist(true); }
  function closeHistory() { $('histOverlay').style.display = 'none'; if (app.histOpen) { app.histOpen = false; sendHist(false); } }
  function histButton() { return `<button class="ghost" id="btnHistEnd" style="margin-top:10px;width:100%">📜 ${esc(T('hist'))}</button>`; }
  function pauseHtml() {
    const P = (app.lobby && app.lobby.paused) || [];
    return P.length ? `<p class="hint" style="color:var(--gold);opacity:1">⏸ ${esc(T('paused', { names: P.join(', ') }))}</p>` : `<p class="hint">${esc(T('nextHand'))}</p>`;
  }
  $('overlayBox').addEventListener('click', e => { if (e.target.closest('#btnHistEnd')) openHistory(); });
  function renderLangs() {
    $('langSeg').innerHTML = I18N.LANGS.map(l => `<button data-lang="${l}" class="${l === I18N.lang ? 'sel' : ''}">${esc(I18N.name(l))}</button>`).join('');
  }
  $('langSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    I18N.setLang(b.dataset.lang);
    renderLangs();
    renderStyles();
  });
  I18N.apply(); renderLangs(); renderStyles();

  // ---------- affichage commun ----------
  function receive(msg) {
    app.lobby = msg.lobby; app.mySeat = msg.seat; app.view = msg.view;
    localize();
    recordHistory(app.view);
    if (app.histOpen && !histAllowed()) closeHistory();
    if (msg.lobby && msg.lobby.started && msg.view) { show('game'); renderGame(); }
    else if (app.role !== 'solo') { show('lobby'); renderLobby(); }
  }

  function renderLobby() {
    const L = app.lobby; if (!L) return;
    $('lobbyCode').textContent = L.code;
    const isHost = app.role === 'host';
    $('lobbyRole').textContent = isHost ? T('host') : app.mySeat !== null ? T('player') : T('spectator');
    const tn = t => (L.teamNames && L.teamNames[t]) || (t === 0 ? T('teamA') : T('teamB'));
    $('seatList').innerHTML = L.seats.map((s, i) => `<div class="seat"><span>${esc(s.human ? s.name : s.name + ' 🤖')}${i === 2 ? ' <small>· ' + esc(T('teammate')) + '</small>' : ''}</span><span class="row" style="gap:6px"><span class="tag">${esc(s.host ? T('tagHost') : s.human ? (s.connected ? T('tagPlayer') : T('tagAbsent')) : T('aiIfNobody'))} · ${esc(tn(i % 2))}</span>${isHost && !L.started && i !== 0 && i !== 2 ? `<button class="ghost mate" data-seat="${i}" style="padding:4px 8px;font-size:12px">${esc(T('mateBtn'))}</button>` : ''}</span></div>`).join('');
    $('teamPanel').style.display = isHost && !L.started ? '' : 'none';
    if (document.activeElement !== $('teamA')) $('teamA').value = (L.teamNames && L.teamNames[0]) || '';
    if (document.activeElement !== $('teamB')) $('teamB').value = (L.teamNames && L.teamNames[1]) || '';
    $('specList').textContent = L.spectators.length ? L.spectators.join(', ') : T('none');
    $('btnStart').style.display = isHost ? '' : 'none';
    $('waPanel').style.display = isHost ? '' : 'none';
    $('btnShareWa').style.display = isHost ? '' : 'none';
    if (!isHost && app.hostConn && app.hostConn.open) $('lobbyMsg').textContent = T('connectedWait');
  }

  // ---------- animation de la distribution ----------
  // Les cartes partent une par une du paquet vers chaque joueur, dans l'ordre
  // choisi par le distributeur. Pendant ce temps, les mains se remplissent peu à peu.
  function dealtSoFar(seat) {
    const a = app.anim; if (!a) return Infinity;
    let c = 0; for (let j = 0; j < a.k; j++) if (a.order[j % a.order.length] === seat) c++;
    return c;
  }
  function startDealAnim(d) {
    app.anim = { order: d.order, total: d.per * d.order.length, k: 0, seq: d.seq };
    const step = () => {
      const a = app.anim; if (!a || a.seq !== d.seq) return;
      if (a.k >= a.total) { app.anim = null; renderGame(); return; }
      flyCard(a.order[a.k % a.order.length]);
      setTimeout(() => { if (app.anim === a) { a.k++; renderGame(); step(); } }, DEAL_STEP);
    };
    step();
  }
  function flyPlayed(lm, dur) {
    sfx('play');
    const target = document.querySelector('#table .card.incoming'); if (!target) return;
    const base = app.mySeat === null ? 0 : app.mySeat, r = (lm.seat - base + 4) % 4;
    const fromEl = r === 0 && app.mySeat !== null ? $('hand') : $('seat-' + ['bottom', 'right', 'top', 'left'][r]);
    const from = fromEl.getBoundingClientRect(), to = target.getBoundingClientRect();
    const tmp = document.createElement('div');
    tmp.innerHTML = cardHtml(lm.card, 'flycard');
    const el = tmp.firstChild;
    el.style.left = (from.left + from.width / 2 - to.width / 2) + 'px';
    el.style.top = (from.top + from.height / 2 - to.height / 2) + 'px';
    el.style.width = to.width + 'px'; el.style.height = to.height + 'px';
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transform = `translate(${to.left - (from.left + from.width / 2 - to.width / 2)}px, ${to.top - (from.top + from.height / 2 - to.height / 2)}px)`;
    }));
    el.style.transitionDuration = (dur || FLY) + 'ms';
    setTimeout(() => el.remove(), (dur || FLY) + 30);
  }
  function flyCard(seat) {
    sfx('deal');
    const base = app.mySeat === null ? 0 : app.mySeat;
    const pos = ['bottom', 'right', 'top', 'left'][(seat - base + 4) % 4];
    const from = $('table').getBoundingClientRect(), to = $('seat-' + pos).getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'back flying';
    el.style.left = (from.left + from.width / 2 - 9) + 'px';
    el.style.top = (from.top + from.height / 2 - 13) + 'px';
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transform = `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.top + to.height / 2 - from.top - from.height / 2}px) rotate(${pos === 'left' || pos === 'right' ? 90 : 0}deg)`;
    }));
    setTimeout(() => el.remove(), Math.max(DEAL_STEP * 1.5, 50));
  }

  function renderGame() {
    const v = app.view, L = app.lobby, me = app.mySeat;
    if (v.lastDeal && v.lastDeal.seq !== app.dealSeen) {
      const first = app.dealSeen === undefined && v.phase === 'playing' && v.handCounts.some(c => c < v.lastDeal.per);
      app.dealSeen = v.lastDeal.seq;
      if (!first) { startDealAnim(v.lastDeal); return; }
    }
    // scores
    // Pendant la distribution, on n'affiche pas encore les annonces ni les points qui en découlent.
    if (!app.anim) $('scores').innerHTML = v.teamNames.map((n, t) => `<div class="score"><div class="who"><bdi class="tn">${esc(n)}</bdi> <small>${v.scores[t]}/${v.target}</small></div>${rchoom(v.scores[t])}</div>`).join('');
    // Places autour de la table : moi en bas, puis à droite, en face, à gauche
    // (sens inverse des aiguilles d'une montre, comme l'ordre du jeu).
    const base = me === null ? 0 : me;
    const POS = ['bottom', 'right', 'top', 'left'];
    const myTeam = v.teamOf[base];
    for (let r = 0; r < 4; r++) {
      const i = (base + r) % 4, el = $('seat-' + POS[r]);
      const s = L.seats[i] || {};
      const who = s.human ? (s.connected ? '' : T('aiReplacing')) : '';
      const rel = r === 0 ? (me === null ? '' : T('you')) : r === 2 ? T('partner') : T('opponent');
      const backs = r === 0 && me !== null ? '' : `<div class="backs">${'<div class="back"></div>'.repeat(Math.min(v.handCounts[i], dealtSoFar(i)))}</div>`;
      el.className = 'seatbox ' + POS[r] + (v.teamOf[i] === myTeam ? ' teamA' : ' teamB') + (v.turn === i && v.phase === 'playing' ? ' turn' + (isAiSeat(i) && !(app.cap && app.cap.capture) && !app.anim ? ' thinking' : '') : '') + (v.dealer === i && v.phase === 'dealing' ? ' turn' : '');
      const canAccuse = me !== null && v.teamOf[i] !== v.teamOf[me] && v.phase !== 'gameOver';
      el.innerHTML = `<div class="nm">${esc(v.names[i])}${v.dealer === i ? ' <span class="dealer" title="' + esc(T('dealer')) + '">D</span>' : ''}</div><div class="meta">${esc([rel, who].filter(Boolean).join(' · '))}</div>${v.declared && v.declared[i] ? '<div class="annonce">' + esc(T('declared')) + '</div>' : ''}${backs}${canAccuse ? `<button class="accuse" data-seat="${i}">${esc(T('hiddenQ'))}</button>` : ''}`;
    }
    // table
    // Chaque carte jouée part de la place du joueur et vole jusqu'à la table (étape 0).
    // S'il y a prise, elle reste posée à côté des cartes visées (étape 1),
    // puis les cartes ramassées s'effacent (étape 2).
    const lm = v.lastMove;
    if (lm && lm.seq !== app.moveSeen) {
      const firstSight = app.moveSeen === undefined;
      app.moveSeen = lm.seq;
      clearTimeout(app.capTimer0); clearTimeout(app.capTimer1); clearTimeout(app.capTimer2);
      app.cap = null;
      if (!firstSight && !app.anim) {
        const capture = !!(lm.capturedCards && (lm.captured.length || lm.bonte));
        // La toute dernière carte de la donne se joue au ralenti, pour le suspens.
        const fin = v.phase === 'handEnd' || v.phase === 'gameOver' || (v.phase === 'roundEnd' && v.deckCount === 0), k = fin && !FAST ? 2 : 1;
        const FLY = FLY0 * k, CAP_SHOW = CAP_SHOW0 * k;
        const c = app.cap = { seq: lm.seq, stage: 0, capture, fin };
        const done = () => { if (app.cap === c) { app.cap = null; renderGame(); } };
        app.capTimer0 = setTimeout(() => { if (app.cap === c) { if (capture) { c.stage = 1; sfx('take'); renderGame(); } else done(); } }, FLY);
        if (capture) {
          app.capTimer1 = setTimeout(() => { if (app.cap === c) { c.stage = 2; renderGame(); } }, FLY + CAP_SHOW);
          app.capTimer2 = setTimeout(done, FLY + CAP_SHOW + CAP_TAKE);
        }
        app.flyPending = lm;
      }
    }
    let tableCards = v.table, mark = {};
    const cap = app.cap && lm && app.cap.seq === lm.seq ? app.cap : null;
    if (cap) {
      if (cap.capture) {
        tableCards = (lm.tableBefore || v.table.concat(lm.capturedCards)).concat(lm.stolen || [], [lm.card]);
        lm.capturedCards.forEach(c => (mark[c.id] = cap.stage === 2 ? 'taken' : 'target'));
      }
      mark[lm.card.id] = cap.stage === 0 ? 'incoming' : cap.stage === 1 ? 'fresh played' : 'taken';
    } else if (lm && !lm.captured.length && !lm.bonte) mark[lm.card.id] = 'fresh';
    $('table').innerHTML = `<div class="deck">${T('deck', { n: v.deckCount + (app.anim ? app.anim.total - app.anim.k : 0), h: v.handNo })}</div><div class="felt">${tableCards.map(c => cardHtml(c, mark[c.id] || '')).join('') || '<span class="empty">' + T('emptyTable') + '</span>'}</div>${lastPlayHtml(v, cap)}<div class="piles">${v.teamNames.map((n, t) => `<span>${t === myTeam ? T('us') : T('them')} : ${T('cardsN', { n: v.pileCounts[t] - (cap && cap.capture && v.teamOf[lm.seat] === t ? lm.capturedCards.length + 1 : 0) + (cap && cap.capture && lm.victimTeam === t ? lm.stolen.length : 0) })}</span>`).join('')}</div>`;
    if (app.flyPending && cap && cap.stage === 0) { flyPlayed(app.flyPending, cap.fin ? FLY * 2 : FLY); app.flyPending = null; }
    renderFinale(v, cap);
    // moi
    const myTurn = me !== null && v.turn === me && v.phase === 'playing' && !app.anim && !(app.cap && app.cap.capture);
    if (myTurn && !app.wasMyTurn) sfx('turn');
    app.wasMyTurn = myTurn;
    if (me !== null) $('hand').innerHTML = (v.hand || []).slice(0, dealtSoFar(me)).map(c => cardHtml(c, myTurn ? 'playable' : '')).join('');
    else $('hand').innerHTML = '<span class="tag">' + esc(T('watchingYou')) + '</span>';
    // annonce
    $('btnDeclare').style.display = v.myCombo && !app.anim ? '' : 'none';
    if (v.myCombo) $('btnDeclare').textContent = T('declareBtn', { type: T('combo.' + v.myCombo) });
    // distributeur
    const iDeal = me !== null && v.phase === 'dealing' && v.dealer === me && !app.anim;
    $('dealPanel').style.display = iDeal ? '' : 'none';
    if (iDeal) {
      $('btnDmss').disabled = false;
      $('btnDmss').textContent = v.dmssCount ? T('dmssAgain', { n: v.dmssCount }) : T('dmss');
      $('dealTitle').textContent = T('youDeal', { n: v.dealNo === 0 ? 4 : 3 });
    }
    // statut
    let status = '';
    if (app.anim) status = T('dealing', { name: v.names[v.lastDeal.dealer] });
    else if (v.phase === 'playing') status = myTurn ? T('yourTurn') : T(isAiSeat(v.turn) && !(app.cap && app.cap.capture) ? 'thinks' : 'plays', { name: v.names[v.turn] });
    else if (v.phase === 'dealing') status = iDeal ? T('yourDeal') : T(v.dmssCount ? 'doesDmss' : 'dealing', { name: v.names[v.dealer], n: v.dmssCount });
    else if (v.phase === 'roundEnd') status = T('roundEnd');
    else if (v.phase === 'handEnd') status = T('handEnd');
    else if (v.phase === 'gameOver') status = T('wins', { team: v.teamNames[v.winner] });
    $('status').textContent = status;
    // journal + toasts
    if (app.anim) { renderOverlay(v); return; }
    // Nouveaux événements (sauf les coups, déjà visibles sur la table) : un message à la fois en haut.
    // En fin de donne, c'est l'écran de fin qui raconte : pas de message en haut.
    if (v.phase !== 'handEnd') v.log.filter(e => e.id > app.lastLogId && e.kind !== 'play' && e.kind !== 'quiet').forEach(e => queueToast(logText(e, v), e.kind === 'points', e.kind === 'deal'));
    if (v.log.length) app.lastLogId = Math.max(app.lastLogId, v.log[v.log.length - 1].id);
    renderOverlay(v);
  }

  function isAiSeat(i) { const s = app.lobby && app.lobby.seats[i]; return !!s && (!s.human || !s.connected); }
  // Dernière carte jouée, toujours visible (même quand elle a ramassé) : c'est
  // elle qu'on peut prendre en Bonte.
  function lastPlayHtml(v, cap) {
    const lm = v.lastMove;
    if (!lm || v.phase !== 'playing' || v.lastPlaySeat !== lm.seat || cap || app.anim) return '';
    return `<div class="lastplay">${esc(T('lastCard', { name: v.names[lm.seat] }))} <b class="${lm.card.s}">${lm.card.v} ${SUIT_ICON[lm.card.s]}</b></div>`;
  }
  // Dernier tour : bannière de suspens (qui fera la dernière prise ?).
  function renderFinale(v, cap) {
    const f = $('finale'), lastRound = (v.phase === 'playing' || v.phase === 'roundEnd') && v.deckCount === 0 && v.dealNo > 1 && !app.anim;
    const left = v.handCounts.reduce((a, b) => a + b, 0);
    $('table').classList.toggle('finale-on', lastRound || !!(cap && cap.fin));
    if (!lastRound) { f.style.display = 'none'; return; }
    const lc = v.lastCapturer;
    const who = lc === null || lc === undefined ? esc(T('nobodyYet'))
      : T('lastSoFar', { name: esc(v.names[lc]), v: v.lastCaptureValue, bonus: esc(lc === v.partnerOfDealer ? T('partnerNoBonus') : bonusText(v.lastCaptureValue)) });
    f.className = 'finale' + (left <= 2 ? ' hot' : '');
    f.innerHTML = `<div class="ft">${esc(T('lastRound', { n: left }))}</div><div>${who}</div><div class="fr">${esc(T('finRule'))}</div>`;
    f.style.display = '';
  }
  function bonusText(val) { const b = R.lastTakeBonus(val); return b ? '+' + b : T('noBonus'); }

  // Fin de donne mise en scène, étape par étape.
  function renderEndReveal(v) {
    const S = v.handSummary, L = S.last, me = app.mySeat, myTeam = v.teamOf[me === null ? 0 : me];
    if (!app.reveal || app.reveal.hand !== v.handNo) {
      app.reveal = { hand: v.handNo, t0: Date.now() };
      [1, 2, 3, 4].forEach(k => setTimeout(() => { if (app.view && app.view.phase === 'handEnd') renderOverlay(app.view); }, k * (FAST ? 10 : 1600)));
    }
    const step = Math.floor((Date.now() - app.reveal.t0) / (FAST ? 10 : 1600));
    if (app.reveal.sounded !== step) {
      app.reveal.sounded = step;
      if (L && step === 0) sfx('drum');
      if (L && step === 1) sfx(L.pts ? 'fanfare' : 'nothing');
    }
    let h = `<h3>${esc(T('handEndTitle', { h: v.handNo }))}</h3>`;
    if (L) {
      h += `<div class="rv-title">${esc(T('lastTake'))}</div>`;
      if (step < 1) h += `<div class="drum">…</div>`;
      else {
        const good = L.team === myTeam;
        h += `<div class="rv-card">${cardHtml(L.card || { v: L.v, s: 'oros', id: 'x' }, '')}</div>`;
        h += `<div class="rv-who ${good ? 'us' : 'them'}">${esc(T('finishesWith', { name: v.names[L.seat], v: L.v }))}</div>`;
        h += `<div class="rv-pts ${L.pts ? 'pop' : ''}">${esc(L.pts ? T('ptsFor', { n: L.pts, who: good ? T('usLow') : T('themLow') }) : L.partner ? T('noBonusPartner') : T('noBonusOne'))}</div>`;
      }
    }
    if (step >= 2 && S.penalty && S.penalty.pts) h += `<p class="rv-line" style="color:#ffb0a0;font-weight:700">${esc(T('penaltyEnd', { name: v.names[S.penalty.seat], pts: S.penalty.pts, who: S.penalty.team === myTeam ? T('usLow') : T('themLow') }))}</p>`;
    if (step >= 2) h += S.teams.map(t => `<p class="rv-line">${t.team === myTeam ? T('us') : T('them')} : ${T('cardsN', { n: t.cards })}${t.pts ? ' <b>(+' + t.pts + ')</b>' : ''}</p>`).join('');
    if (step >= 3) h += v.teamNames.map((n, t) => `<p class="rv-line">${esc(n)}<br>${rchoom(v.scores[t])} <small>${v.scores[t]}</small></p>`).join('') + pauseHtml();
    if (step >= 2) h += histButton();
    $('overlayBox').innerHTML = h;
  }

  function renderOverlay(v) {
    const o = $('overlay');
    if (v.phase === 'handEnd' && v.handSummary && !app.cap) {
      renderEndReveal(v);
      o.style.display = 'flex';
    } else if (v.phase === 'handEnd') {
      o.style.display = 'none';
    } else if (v.phase === 'gameOver') {
      if (app.wonSounded !== v.handNo) { app.wonSounded = v.handNo; sfx('win'); }
      const host = app.role === 'host' || app.role === 'solo';
      $('overlayBox').innerHTML = `<h3>${esc(T('wins', { team: v.teamNames[v.winner] }))}</h3>${v.teamNames.map((n, t) => `<p>${esc(n)}<br>${rchoom(v.scores[t])} <small>${v.scores[t]}</small></p>`).join('')}` + (host ? `<button id="btnAgain">${esc(T('newGame'))}</button>` : `<p class="hint">${esc(T('hostRestart'))}</p>`) + histButton();
      o.style.display = 'flex';
      if (host) $('btnAgain').onclick = () => { o.style.display = 'none'; startGame(); };
    } else o.style.display = 'none';
  }

  // ---------- actions ----------
  $('hand').addEventListener('click', e => {
    const el = e.target.closest('.card.playable'); if (!el) return;
    const id = el.dataset.id;
    if (app.role === 'guest') { app.hostConn && app.hostConn.send({ t: 'play', cardId: id }); el.classList.remove('playable'); }
    else hostPlay(0, id);
  });
  $('seatSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    app.seatsN = +b.dataset.n;
    document.querySelectorAll('#seatSeg button').forEach(x => x.classList.toggle('sel', x === b));
  });
  function dealAction(action, method) {
    if (app.role === 'guest') app.hostConn && app.hostConn.send({ t: action, method });
    else hostDeal(0, action, method);
  }
  $('btnDmss').onclick = () => dealAction('dmss');
  function announceAction(kind, target) {
    if (app.role === 'guest') app.hostConn && app.hostConn.send({ t: kind, target });
    else hostAnnounce(0, kind, target);
  }
  $('btnDeclare').onclick = () => { announceAction('declare'); $('btnDeclare').style.display = 'none'; };
  document.querySelector('.board').addEventListener('click', e => {
    const b = e.target.closest('.accuse'); if (!b) return;
    const name = app.view.names[+b.dataset.seat];
    if (confirm(T('claimConfirm', { name }))) announceAction('claim', +b.dataset.seat);
  });
  $('btnDealEquipe').onclick = () => dealAction('deal', 'equipe');
  $('btnDealSens').onclick = () => dealAction('deal', 'sens');
  $('btnRules').onclick = () => {
    const o = $('overlay');
    $('overlayBox').className = 'panel rules';
    $('overlayBox').innerHTML = `<h3>${esc(T('rulesBtn'))}</h3>` + I18N.rules().map(([t, x]) => `<h4>${esc(t)}</h4><p>${esc(x)}</p>`).join('') + `<button id="btnRulesClose" style="margin-top:10px;width:100%">${esc(T('close'))}</button>`;
    o.style.display = 'flex';
    $('btnRulesClose').onclick = () => { o.style.display = 'none'; $('overlayBox').className = 'panel'; };
  };
  $('btnCreate').onclick = () => createTable(false);
  $('btnSolo').onclick = () => createTable(true);
  $('btnJoin').onclick = () => joinTable($('joinCode').value);
  $('btnStart').onclick = () => startGame();
  // Choisir son coéquipier : la personne choisie passe en face de l'hôte (place 3).
  $('seatList').addEventListener('click', e => {
    const b = e.target.closest('.mate'); if (!b || app.role !== 'host' || app.started) return;
    const i = +b.dataset.seat;
    [app.seats[2], app.seats[i]] = [app.seats[i], app.seats[2]];
    broadcast();
  });
  const saveTeams = () => { app.teamNames = [$('teamA').value.trim().slice(0, 20), $('teamB').value.trim().slice(0, 20)]; localStorage.setItem('ronda.teams', JSON.stringify(app.teamNames)); broadcast(); };
  $('teamA').onchange = saveTeams; $('teamB').onchange = saveTeams;
  try { app.teamNames = JSON.parse(localStorage.getItem('ronda.teams')) || null; } catch (e) { app.teamNames = null; }
  $('btnShareWa').onclick = shareWa;
  $('btnCopy').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(inviteLink()).then(() => toast(T('copied')), () => toast(inviteLink())); };
  $('btnCall').onclick = openCall;
  setMuted(muted);
  $('btnSound').onclick = () => { setMuted(!muted); ac(); if (!muted) sfx('turn'); };
  $('btnCallLobby').onclick = openCall;
  $('waGroup').value = localStorage.getItem('ronda.waGroup') || '';
  $('waGroup').onchange = () => { localStorage.setItem('ronda.waGroup', $('waGroup').value.trim()); if (app.role === 'host') broadcast(); };
  const leave = () => { if (app.peer) app.peer.destroy(); location.href = location.pathname + (SIGNAL ? '?signal=' + SIGNAL : ''); };
  $('btnLeaveLobby').onclick = leave;
  $('btnQuit').onclick = () => { if (confirm(app.role === 'host' ? T('quitHost') : T('quitGuest'))) leave(); };

  // Au retour sur la page (après WhatsApp), on reconnecte au service de mise en relation.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && app.peer && app.peer.disconnected && !app.peer.destroyed) { try { app.peer.reconnect(); } catch (e) { /* ignoré */ } }
  });

  // ---------- démarrage ----------
  $('name').value = localStorage.getItem('ronda.name') || '';
  if (typeof Peer === 'undefined') {
    $('btnCreate').disabled = true; $('btnJoin').disabled = true;
    $('netWarn').textContent = T('noPeer');
  }
  const qs = new URLSearchParams(location.search).get('table');
  if (qs) {
    $('joinCode').value = qs.toUpperCase();
    $('createPanel').style.display = 'none';
    if ($('name').value) joinTable(qs); else toast(T('nameThenJoin'));
  }
  window.__ronda = app; // pour le débogage
})();
