// Cartes au style de la baraja española, dessinées en SVG (aucune image à télécharger).
// Cadre avec les « pintas » (coupures) qui indiquent la couleur : oros aucune,
// copas une, espadas deux, bastos trois. Valeur dans les coins, figures pour 10, 11, 12.
(function (root) {
  'use strict';
  const INK = { oros: '#a8650a', copas: '#b3122a', espadas: '#1d4f9c', bastos: '#2f6b1f' };
  const ROBE = { oros: ['#c0392b', '#f1c40f'], copas: ['#2459a8', '#e74c3c'], espadas: ['#2e7d32', '#f39c12'], bastos: ['#8e44ad', '#e67e22'] };

  // Symboles, centrés sur (0, 0), environ 20 unités de haut.
  const SYM = {
    oros: '<circle r="10" fill="#f2b705" stroke="#8a5a00" stroke-width="1.4"/><circle r="6.6" fill="none" stroke="#8a5a00" stroke-width="1"/>'
      + [0, 45, 90, 135].map(a => `<line x1="-6" y1="0" x2="6" y2="0" stroke="#b07a00" stroke-width="0.9" transform="rotate(${a})"/>`).join('')
      + '<circle r="2.6" fill="#c0392b" stroke="#8a5a00" stroke-width="0.6"/>',
    copas: '<path d="M-9,-9 L9,-9 Q9,2 0,4 Q-9,2 -9,-9Z" fill="#c62828" stroke="#6d1010" stroke-width="1.1"/>'
      + '<ellipse cx="0" cy="-9" rx="9" ry="2.4" fill="#f2b705" stroke="#8a5a00" stroke-width="0.9"/>'
      + '<rect x="-1.6" y="3.5" width="3.2" height="5" fill="#f2b705" stroke="#8a5a00" stroke-width="0.6"/>'
      + '<ellipse cx="0" cy="9.5" rx="6.5" ry="2.2" fill="#f2b705" stroke="#8a5a00" stroke-width="0.9"/>',
    espadas: '<path d="M0,-14 L2.4,-10 L2.4,5 L-2.4,5 L-2.4,-10Z" fill="#b8c7d6" stroke="#25425f" stroke-width="0.9"/>'
      + '<line x1="0" y1="-11" x2="0" y2="4" stroke="#7f95ab" stroke-width="0.7"/>'
      + '<rect x="-7.5" y="5" width="15" height="2.8" rx="1.2" fill="#1d4f9c" stroke="#0e2a55" stroke-width="0.6"/>'
      + '<rect x="-1.5" y="7.8" width="3" height="5.2" fill="#7a4a1e"/><circle cy="14.4" r="2" fill="#1d4f9c" stroke="#0e2a55" stroke-width="0.5"/>',
    bastos: '<path d="M-4.5,-13 Q0,-16.5 4.5,-13 L2.6,13 Q0,15 -2.6,13Z" fill="#7da33a" stroke="#3b5a12" stroke-width="1.1"/>'
      + '<circle cx="-4" cy="-6" r="1.6" fill="#3b5a12"/><circle cx="3.6" cy="-1" r="1.5" fill="#3b5a12"/><circle cx="-3" cy="5" r="1.3" fill="#3b5a12"/><circle cx="2.6" cy="9" r="1.1" fill="#3b5a12"/>'
      + '<path d="M-1,-14.5 q-4,-4 -6,-1 q3,0 6,1Z" fill="#4c8c2b"/>',
  };
  const sym = (s, x, y, k, rot) => `<g transform="translate(${x},${y}) rotate(${rot || 0}) scale(${k})">${SYM[s]}</g>`;

  const PIPS = {
    1: [[50, 75]],
    2: [[50, 47], [50, 103]],
    3: [[50, 40], [50, 75], [50, 110]],
    4: [[33, 47], [67, 47], [33, 103], [67, 103]],
    5: [[33, 45], [67, 45], [50, 75], [33, 105], [67, 105]],
    6: [[33, 42], [67, 42], [33, 75], [67, 75], [33, 108], [67, 108]],
    7: [[33, 36], [67, 36], [50, 60], [33, 86], [67, 86], [33, 113], [67, 113]],
  };

  // Cadre : traits du haut et du bas coupés selon la couleur.
  function frame(s, color) {
    const gaps = { oros: 0, copas: 1, espadas: 2, bastos: 3 }[s];
    const x0 = 8, x1 = 92, w = x1 - x0, g = 5;
    function line(y) {
      if (!gaps) return `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}"/>`;
      // gaps coupures réparties au centre
      const segs = [], total = gaps * g + (gaps - 1) * 4, start = 50 - total / 2;
      let cur = x0;
      for (let i = 0; i < gaps; i++) { const gs = start + i * (g + 4); segs.push([cur, gs]); cur = gs + g; }
      segs.push([cur, x1]);
      return segs.map(([a, b]) => `<line x1="${a}" y1="${y}" x2="${b}" y2="${y}"/>`).join('');
    }
    return `<g stroke="${color}" stroke-width="1.6" fill="none">${line(8)}${line(142)}<line x1="${x0}" y1="8" x2="${x0}" y2="142"/><line x1="${x1}" y1="8" x2="${x1}" y2="142"/></g>`;
  }

  function figure(v, s) {
    const [robe, trim] = ROBE[s], skin = '#f3cfa8';
    if (v === 12) { // Rey : couronne, barbe, manteau
      return `<path d="M27,136 L36,74 Q50,64 64,74 L73,136Z" fill="${robe}" stroke="#222" stroke-width="1"/>`
        + `<path d="M36,74 L30,136 L40,136 L44,80Z" fill="${trim}" opacity=".85"/><rect x="44" y="76" width="12" height="60" fill="${trim}" opacity=".5"/>`
        + `<circle cx="50" cy="56" r="10" fill="${skin}" stroke="#222" stroke-width="1"/>`
        + `<path d="M41,58 Q50,74 59,58 Q50,64 41,58Z" fill="#6b4a2b"/>`
        + `<path d="M39,47 L41,36 L45,43 L50,33 L55,43 L59,36 L61,47Z" fill="#f2b705" stroke="#8a5a00" stroke-width="1"/>`
        + `<circle cx="46" cy="54" r="1.1" fill="#222"/><circle cx="54" cy="54" r="1.1" fill="#222"/>`
        + sym(s, 66, 92, 1.05, s === 'espadas' || s === 'bastos' ? -20 : 0);
    }
    if (v === 11) { // Caballo : cavalier sur son cheval
      return `<ellipse cx="50" cy="108" rx="27" ry="13" fill="#9a6232" stroke="#222" stroke-width="1"/>`
        + `<path d="M26,104 L16,82 L20,74 L30,80 L36,98Z" fill="#9a6232" stroke="#222" stroke-width="1"/>`
        + `<path d="M17,76 L22,70 L24,76Z" fill="#5b3a1a"/><circle cx="21" cy="79" r="1" fill="#222"/>`
        + [30, 40, 60, 70].map(x => `<rect x="${x - 2}" y="116" width="4" height="20" fill="#7a4a22" stroke="#222" stroke-width=".6"/>`).join('')
        + `<path d="M76,104 Q88,110 84,124" stroke="#5b3a1a" stroke-width="3" fill="none"/>`
        + `<path d="M40,98 L44,70 Q52,64 58,70 L62,98Z" fill="${robe}" stroke="#222" stroke-width="1"/>`
        + `<circle cx="51" cy="58" r="8" fill="${skin}" stroke="#222" stroke-width="1"/>`
        + `<path d="M42,54 Q51,42 60,54Z" fill="${trim}" stroke="#222" stroke-width=".8"/>`
        + sym(s, 70, 70, 0.9, s === 'espadas' || s === 'bastos' ? -25 : 0);
    }
    // Sota : page debout
    return `<rect x="41" y="108" width="7" height="28" fill="${trim}" stroke="#222" stroke-width=".8"/><rect x="52" y="108" width="7" height="28" fill="${trim}" stroke="#222" stroke-width=".8"/>`
      + `<path d="M35,112 L40,72 Q50,64 60,72 L65,112Z" fill="${robe}" stroke="#222" stroke-width="1"/>`
      + `<rect x="38" y="90" width="24" height="4" fill="${trim}"/>`
      + `<circle cx="50" cy="56" r="9" fill="${skin}" stroke="#222" stroke-width="1"/>`
      + `<ellipse cx="50" cy="47" rx="12" ry="3.5" fill="${trim}" stroke="#222" stroke-width=".8"/><path d="M58,46 q8,-6 10,2" stroke="#c0392b" stroke-width="2" fill="none"/>`
      + `<circle cx="46.5" cy="55" r="1" fill="#222"/><circle cx="53.5" cy="55" r="1" fill="#222"/>`
      + sym(s, 67, 84, 1, s === 'espadas' || s === 'bastos' ? -15 : 0);
  }

  const cache = {};
  function svg(c) {
    if (cache[c.id]) return cache[c.id];
    const col = INK[c.s];
    let body;
    if (c.v === 1) body = sym(c.s, 50, 75, 2.9, 0);
    else if (c.v <= 7) {
      const k = c.v <= 3 ? 1.4 : c.v <= 5 ? 1.25 : 1.05;
      body = PIPS[c.v].map(([x, y], i) => sym(c.s, x, y, k, (c.s === 'espadas' || c.s === 'bastos') ? (i % 2 ? 12 : -12) : 0)).join('');
    } else body = figure(c.v, c.s);
    const idx = `<text x="16" y="27" font-size="20" font-weight="700" font-family="Georgia, 'Times New Roman', serif" fill="${col}" text-anchor="middle">${c.v}</text>`
      + `<text x="84" y="138" font-size="20" font-weight="700" font-family="Georgia, 'Times New Roman', serif" fill="${col}" text-anchor="middle">${c.v}</text>`;
    return (cache[c.id] = `<svg viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true"><rect x="1" y="1" width="98" height="148" rx="9" fill="#fbf6e9" stroke="#cbbf9f" stroke-width="1.5"/>${frame(c.s, col)}${idx}${body}</svg>`);
  }
  root.SpanishCards = { svg };
})(window);
