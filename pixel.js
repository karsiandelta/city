'use strict';

// Dibujo pixel art de avatares, vehículos y casas. Todo se genera a partir
// del "aspecto" de cada jugador (colores y prendas), sin imágenes: cada
// figura es una rejilla de píxeles con una cara iluminada y otra en sombra
// para dar volumen, que se pinta como SVG.
const Pixel = (() => {
  const PALETAS = {
    piel: ['#f6d3b3', '#e8b98a', '#c98e5e', '#a56a3c', '#7a4a26', '#573218'],
    pelo: ['#2a1d14', '#5a3a1e', '#a8672a', '#e0b44a', '#c23a2c', '#8a8f98', '#e87bb0', '#3b78c9'],
    ropa: ['#c23a2c', '#e3a71f', '#3f7d3a', '#1b3f94', '#3b78c9', '#7a4fa3', '#e87bb0', '#ffffff', '#8a8f98', '#20242c'],
    pared: ['#f2ead8', '#ffffff', '#f5c9a0', '#e79c8c', '#a9cbe8', '#b8dc9e', '#f0d86a', '#c9b3e0'],
    tejado: ['#b5452f', '#7a3b2a', '#3d4654', '#2f6b4a', '#1b3f94', '#8a5a2b'],
    puerta: ['#6b3f1d', '#c23a2c', '#1b3f94', '#2f6b4a', '#20242c', '#e3a71f'],
  };
  const ESTILOS = {
    pelo: { corto: 'Corto', largo: 'Largo', coleta: 'Coleta', rizado: 'Rizado', cresta: 'Cresta', calvo: 'Calvo' },
    torso: { liso: 'Camiseta', rayas: 'Rayas' },
  };

  // Mezcla un color con negro (f < 1) para la cara en sombra
  function sombra(hex, f = 0.74) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.round(v * f).toString(16).padStart(2, '0');
    return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
  }
  const esColor = (v) => /^#[0-9a-f]{6}$/.test(v || '');

  // Aspecto por defecto: sale del nombre, para que nadie sea igual sin tocarlo
  function porDefecto(nombre) {
    let h = 7;
    for (const ch of String(nombre || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    const de = (lista, salto) => lista[(h >>> salto) % lista.length];
    return {
      piel: de(PALETAS.piel, 0), pelo: de(Object.keys(ESTILOS.pelo).slice(0, 4), 3), pelo_color: de(PALETAS.pelo.slice(0, 5), 6),
      torso: 'liso', torso_color: de(PALETAS.ropa.slice(0, 7), 9), pantalon_color: de(['#2b3a67', '#20242c', '#5a4632', '#3d4654'], 12),
      zapatos_color: '#20242c', gorro: '', gorro_color: '#c23a2c', gafas: '', vehiculo: '', vehiculo_color: de(PALETAS.ropa.slice(0, 6), 15),
      pared: de(PALETAS.pared, 18), tejado: de(PALETAS.tejado, 21), puerta: de(PALETAS.puerta, 24), extras: [],
    };
  }
  function completo(aspecto, nombre) {
    const a = { ...porDefecto(nombre), ...(aspecto || {}) };
    for (const k of ['piel', 'pelo_color', 'torso_color', 'pantalon_color', 'zapatos_color', 'gorro_color', 'vehiculo_color', 'pared', 'tejado', 'puerta']) {
      if (!esColor(a[k])) a[k] = porDefecto(nombre)[k];
    }
    if (!Array.isArray(a.extras)) a.extras = [];
    return a;
  }

  // ----- Rejilla -----
  function rejilla(w, h) { return { w, h, px: Array.from({ length: h }, () => Array(w).fill(null)) }; }
  function pon(g, x, y, color) { if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.px[y][x] = color; }
  function caja(g, x, y, w, h, color) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pon(g, x + i, y + j, color); }
  function plantilla(g, filas, colores, ox = 0, oy = 0) {
    filas.forEach((fila, y) => [...fila].forEach((ch, x) => {
      if (ch === ' ' || ch === '.') return;
      if (ch === '_') { pon(g, ox + x, oy + y, null); return; }
      if (colores[ch]) pon(g, ox + x, oy + y, colores[ch]);
    }));
  }
  // Contorno oscuro alrededor de la figura, al estilo de un sprite
  function contorno(g, color = '#1b2233') {
    const borde = [];
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (g.px[y][x]) continue;
      if ((g.px[y - 1] && g.px[y - 1][x]) || (g.px[y + 1] && g.px[y + 1][x]) || g.px[y][x - 1] || g.px[y][x + 1]) borde.push([x, y]);
    }
    borde.forEach(([x, y]) => { g.px[y][x] = color; });
  }
  function rects(g, ox = 0, oy = 0) {
    let s = '';
    for (let y = 0; y < g.h; y++) {
      let x = 0;
      while (x < g.w) {
        const c = g.px[y][x];
        if (!c) { x++; continue; }
        let n = 1;
        while (x + n < g.w && g.px[y][x + n] === c) n++;
        s += `<rect x="${ox + x}" y="${oy + y}" width="${n}" height="1" fill="${c}"/>`;
        x += n;
      }
    }
    return s;
  }
  const svg = (w, h, dentro, clase, titulo) =>
    `<svg class="pixel ${clase || ''}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" role="img" aria-label="${titulo || ''}">${dentro}</svg>`;

  // ----- Avatar (16 x 23 con contorno) -----
  const CUERPO = [
    '..............',
    '..............',
    '.....HHHH.....',
    '....HHHHHH....',
    '...HHHHHHHh...',
    '...HSSSSSSh...',
    '...SSESSESs...',
    '...SSSSSSSs...',
    '....SSMMSs....',
    '.....SSss.....',
    '...TTTTTTtt...',
    '..TTTTTTTTtt..',
    '..STTTTTTTts..',
    '..STTTTTTTts..',
    '...TTTTTTtt...',
    '...PPPPPPpp...',
    '...PPP..Ppp...',
    '...PPP..Ppp...',
    '...PPP..Ppp...',
    '...ZZZ..ZZZ...',
  ];
  const PELOS = {
    corto: [],
    calvo: ['', '', '....._____....', '....SSSSSS....', '...SSSSSSSs...', '...SSSSSSSs...'],
    largo: ['', '', '', '', '', '..H.......h...', '..H........h..', '..H........h..', '..HH......hh..', '..HH......hh..'],
    coleta: ['', '', '', '..........hh..', '...........hh.', '...........hh.', '...........h..'],
    rizado: ['', '....HHHHHH....', '...HHHHHHHH...', '..HHHHHHHHHh..', '..HHHHHHHHHh..', '..HH......hh..', '..H........h..'],
    cresta: ['......HH......', '......HH......', '....._HH__....', '....SSHHSS....', '...SSSHHSSs...', '...SSSSSSSs...'],
  };
  const GORROS = {
    gorra: ['', '', '....GGGGGG....', '...GGGGGGGg...', '...GGGGGGGggg.'],
    sombrero: ['', '.....GGGG.....', '....GGGGGg....', '....ggggggg...', '.GGGGGGGGGGgg.'],
    casco: ['', '....GGGGGG....', '...GGGGGGGg...', '...GGGGGGGg...', '...GGWWWWGg...', '...G......g...'],
    corona: ['', '....Y.YY.Y....', '....YYYYYy....'],
  };

  function figura(aspecto, nombre) {
    const a = completo(aspecto, nombre);
    const g = rejilla(16, 23);
    const col = {
      H: a.pelo_color, h: sombra(a.pelo_color), S: a.piel, s: sombra(a.piel, 0.84), E: '#1b2233', M: sombra(a.piel, 0.62),
      T: a.torso_color, t: sombra(a.torso_color), P: a.pantalon_color, p: sombra(a.pantalon_color), Z: a.zapatos_color,
      G: a.gorro_color, g: sombra(a.gorro_color), Y: '#f2c230', y: '#c9981a', W: '#cfe6ff',
    };
    plantilla(g, CUERPO, col, 1, 1);
    plantilla(g, PELOS[a.pelo] || [], col, 1, 1);

    // Ropa del torso
    if (a.torso === 'rayas') {
      for (const y of [12, 14]) for (let x = 3; x <= 12; x++) if (g.px[y][x] === col.T || g.px[y][x] === col.t) pon(g, x, y, x > 9 ? '#d9dde5' : '#ffffff');
    } else if (a.torso === 'sudadera') {
      plantilla(g, ['....TT..tt....'], col, 1, 10);                      // capucha al cuello
      caja(g, 6, 14, 4, 1, col.t);                                       // bolsillo
      pon(g, 3, 13, col.T); pon(g, 3, 14, col.T); pon(g, 12, 13, col.t); pon(g, 12, 14, col.t);
    } else if (a.torso === 'traje') {
      caja(g, 7, 11, 2, 2, '#ffffff'); pon(g, 7, 13, '#ffffff'); pon(g, 8, 13, '#ffffff');
      pon(g, 8, 12, '#c23a2c'); pon(g, 8, 13, '#c23a2c'); pon(g, 8, 14, '#c23a2c');
      pon(g, 3, 13, col.T); pon(g, 12, 13, col.t);
    } else if (a.torso === 'cuero') {
      caja(g, 8, 11, 1, 5, '#8a8f98');                                   // cremallera
      pon(g, 6, 11, sombra(a.torso_color, 1.0)); pon(g, 7, 11, '#d9dde5'); pon(g, 9, 11, '#d9dde5');
      pon(g, 3, 13, col.T); pon(g, 3, 14, col.T); pon(g, 12, 13, col.t); pon(g, 12, 14, col.t);
    }

    if (a.gafas === 'gafas') {
      for (const x of [5, 6, 7, 8, 9, 10]) pon(g, x, 7, x === 6 || x === 9 ? '#cfe6ff' : '#2b2f38');
    } else if (a.gafas === 'gafas_sol') {
      caja(g, 5, 7, 6, 1, '#14171d');
    }
    plantilla(g, GORROS[a.gorro] || [], col, 1, 1);
    contorno(g);
    return g;
  }

  // ----- Vehículos (vista lateral) -----
  const VEHICULOS = {
    patinete: { w: 15, filas: [
      '...........KK..',
      '............K..',
      '............K..',
      '............K..',
      '...........CK..',
      '...........C...',
      '..CCCCCCCCCC...',
      '..cccccccccc...',
      '.NN.......NN...',
      '.NN.......NN...',
    ] },
    bici: { w: 18, filas: [
      '....KKK.....KK....',
      '.....K.......K....',
      '.....C......C.....',
      '....CCCCCCCCC.....',
      '...C..C....C.C....',
      '.NNN...C..C..NNN..',
      'N...N...CC..N...N.',
      'N.L.N.......N.L.N.',
      'N...N.......N...N.',
      '.NNN.........NNN..',
    ] },
    coche: { w: 24, filas: [
      '.......CCCCCCCCC........',
      '......CWWWWCWWWWC.......',
      '.....CCWWWWCWWWWCC......',
      '..CCCCCCCCCCCCCCCCCCC...',
      '.CCCCCCCCCCCCCCCCCCCCCY.',
      '.CCCCCKCCCCCCKCCCCCCCCC.',
      '.cccNNNNcccccccccNNNNcc.',
      '....NLLN.........NLLN...',
      '.....NN...........NN....',
    ] },
  };
  function vehiculo(tipo, color) {
    const v = VEHICULOS[tipo];
    if (!v) return null;
    const g = rejilla(v.w + 2, v.filas.length + 2);
    plantilla(g, v.filas, { C: color, c: sombra(color), K: '#2b2f38', N: '#20242c', L: '#8a8f98', W: '#bfe0f5', Y: '#f2c230' }, 1, 1);
    contorno(g);
    return g;
  }

  // ----- Casa (vista de tres cuartos: fachada clara y lateral en sombra) -----
  function casa(aspecto, nivel, nombre, tieneCasa) {
    const a = completo(aspecto, nombre);
    const g = rejilla(46, 26);
    const suelo = 23;
    if (!tieneCasa) {
      // Sin casa: una tienda de campaña
      for (let i = 0; i < 8; i++) { caja(g, 18 - i, suelo - 8 + i, i + 1, 1, '#c98e5e'); caja(g, 19, suelo - 8 + i, i + 1, 1, '#a56a3c'); }
      caja(g, 17, suelo - 4, 2, 4, '#3d2a18');
      return g;
    }
    const n = Math.max(0, Math.min(3, nivel || 0));
    const ancho = [12, 14, 14, 18][n];
    const alto = [7, 8, 13, 13][n];
    const fondo = 4;                                   // ancho del lateral en sombra
    const x0 = 12, y0 = suelo - alto;
    const pared = a.pared, lado = sombra(a.pared, 0.78), teja = a.tejado, tejaLado = sombra(a.tejado, 0.72);
    const extras = new Set(a.extras);

    if (extras.has('garaje')) {
      caja(g, x0 - 8, suelo - 6, 8, 6, sombra(pared, 0.9));
      caja(g, x0 - 9, suelo - 7, 10, 1, tejaLado);
      caja(g, x0 - 7, suelo - 5, 6, 5, '#8a8f98');
      for (const y of [suelo - 4, suelo - 2]) caja(g, x0 - 7, y, 6, 1, '#6c717a');
    }
    // Paredes
    caja(g, x0, y0, ancho, alto, pared);
    caja(g, x0 + ancho, y0, fondo, alto, lado);
    // Tejado a dos aguas, con alero
    const filasTejado = 5;
    for (let i = 0; i < filasTejado; i++) {
      const y = y0 - 1 - i;
      caja(g, x0 - 1 + i, y, ancho + 2 - i * 2 + (i === 0 ? 0 : 0), 1, i === 0 ? sombra(teja, 0.85) : teja);
      caja(g, x0 + ancho + 1 - i, y, fondo, 1, tejaLado);
    }
    if (extras.has('chimenea')) { caja(g, x0 + ancho - 4, y0 - 8, 2, 5, '#8a5a4a'); caja(g, x0 + ancho - 5, y0 - 9, 4, 1, '#5e3b30'); }
    // Puerta
    const px = x0 + 2;
    caja(g, px, suelo - 5, 3, 5, a.puerta); pon(g, px + 2, suelo - 3, '#f2c230');
    caja(g, px - 1, suelo, 5, 1, '#b9b3a6');
    // Ventanas
    const ventana = (x, y) => { caja(g, x, y, 4, 4, '#ffffff'); caja(g, x + 1, y + 1, 2, 2, '#9fd0e6'); pon(g, x + 1, y + 1, '#d8f0fb'); };
    ventana(x0 + ancho - 6, suelo - 6);
    if (n >= 3) ventana(x0 + 7, suelo - 6);
    if (n >= 2) { ventana(x0 + 2, y0 + 2); ventana(x0 + ancho - 6, y0 + 2); if (n >= 3) ventana(x0 + 7, y0 + 2); }
    if (n >= 1) pon(g, x0 + ancho + 2, y0 + 3, '#9fd0e6'), pon(g, x0 + ancho + 2, y0 + 4, '#9fd0e6');
    // Exterior
    if (extras.has('jardin')) {
      for (let x = 2; x < 44; x += 3) {
        if (x >= x0 - 1 && x <= x0 + ancho + fondo) continue;
        pon(g, x, suelo - 1, '#3f7d3a'); pon(g, x, suelo - 2, ['#e87bb0', '#f2c230', '#ffffff', '#c23a2c'][x % 4]);
      }
    }
    if (extras.has('valla')) {
      for (let x = 0; x < 46; x++) {
        if (x >= x0 - 1 && x <= x0 + ancho + fondo) continue;
        if (extras.has('garaje') && x >= x0 - 9 && x < x0) continue;
        if (extras.has('piscina') && x >= 32) continue;
        pon(g, x, suelo - 1, '#ffffff'); if (x % 2 === 0) { pon(g, x, suelo - 2, '#ffffff'); pon(g, x, suelo - 3, '#e6e9ee'); }
      }
    }
    if (extras.has('piscina')) {
      caja(g, 34, suelo, 11, 2, '#e6e9ee'); caja(g, 35, suelo, 9, 1, '#4db3e6'); caja(g, 36, suelo, 3, 1, '#9fd9f5');
    }
    return g;
  }

  // ----- Salidas -----
  function avatar(aspecto, nombre, clase) {
    const g = figura(aspecto, nombre);
    return svg(16, 24, `<ellipse cx="8" cy="22.6" rx="5.2" ry="1.1" fill="rgba(0,0,0,.22)"/>${rects(g)}`, `avatar ${clase || ''}`, `Avatar de ${nombre || ''}`);
  }
  function soloVehiculo(tipo, color, clase) {
    const g = vehiculo(tipo, esColor(color) ? color : '#c23a2c');
    return g ? svg(g.w, g.h, rects(g), `vehiculo ${clase || ''}`, tipo) : '';
  }
  // Escena completa: cielo, césped, casa, avatar delante y vehículo aparcado.
  // La casa se dibuja a triple tamaño para que guarde proporción con el avatar.
  const ESCALA_VEHICULO = { coche: 2, bici: 1.6, patinete: 1.4 };
  function escena(jugador, clase) {
    const a = completo(jugador.aspecto, jugador.nombre);
    const c = casa(a, jugador.casa_nivel, jugador.nombre, !!jugador.casa);
    const f = figura(a, jugador.nombre);
    const v = a.vehiculo ? vehiculo(a.vehiculo, a.vehiculo_color) : null;
    const W = 138, H = 86, e = ESCALA_VEHICULO[a.vehiculo] || 1;
    return svg(W, H,
      `<rect width="${W}" height="${H}" fill="#bfe3f5"/><rect y="66" width="${W}" height="${H - 66}" fill="#8fcf7a"/><rect y="74" width="${W}" height="5" fill="#d8cfb8"/>`
      + `<g transform="scale(3)">${rects(c)}</g>`
      + (v ? `<g transform="translate(${a.extras.includes('piscina') ? 3 : W - v.w * e - 3} ${H - v.h * e - 1}) scale(${e})">${rects(v)}</g>` : '')
      + `<ellipse cx="66" cy="83.4" rx="5.4" ry="1.2" fill="rgba(0,0,0,.2)"/><g transform="translate(58 61)">${rects(f)}</g>`,
      `escena ${clase || ''}`, `Casa de ${jugador.nombre}`);
  }

  return { PALETAS, ESTILOS, completo, avatar, vehiculo: soloVehiculo, escena };
})();
