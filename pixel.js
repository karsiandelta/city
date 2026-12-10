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


  // ----- Edificios (sprites de 24 x 22, la base se apoya en la fila 20) -----
  const VENT = '#9fd0e6', LUZ = '#ffe9a0', S = 20;
  function bloque(g, x, alto, w, color, lado = 2) {
    caja(g, x, S - alto, w, alto, color);
    caja(g, x + w, S - alto, lado, alto, sombra(color, 0.78));
  }
  function ventanas(g, x, y, cols, filas, dx = 3, dy = 3, color = VENT) {
    for (let r = 0; r < filas; r++) for (let c = 0; c < cols; c++) caja(g, x + c * dx, y + r * dy, 2, 2, color);
  }
  function toldo(g, x, y, w, color) {
    for (let i = 0; i < w; i++) { const c = i % 2 ? '#ffffff' : color; pon(g, x + i, y, c); pon(g, x + i, y + 1, sombra(c, 0.88)); }
  }
  function arbol(g, x, alto, copa, color) {
    caja(g, x + Math.floor(copa / 2) - 1, S - alto, 2, alto, '#7a4a26');
    caja(g, x, S - alto - copa + 2, copa, copa - 1, color);
    caja(g, x + 1, S - alto - copa + 1, copa - 2, 1, color);
    pon(g, x + 1, S - alto - copa + 2, '#8fd47f'); pon(g, x + 2, S - alto - copa + 2, '#8fd47f');
  }
  const DIBUJOS = {
    vivienda(g) {
      bloque(g, 6, 15, 10, '#e8d5ae'); caja(g, 5, S - 16, 13, 1, '#8a5a4a');
      ventanas(g, 7, S - 13, 3, 3, 3, 4); caja(g, 10, S - 3, 2, 3, '#6b3f1d');
    },
    tienda(g) {
      bloque(g, 4, 8, 14, '#f2ead8'); caja(g, 3, S - 9, 17, 1, '#c23a2c');
      caja(g, 8, S - 12, 6, 3, '#e3a71f'); caja(g, 9, S - 11, 4, 1, '#ffffff');
      toldo(g, 4, S - 7, 14, '#c23a2c');
      caja(g, 5, S - 4, 6, 3, VENT); caja(g, 13, S - 4, 3, 4, '#3f7d3a');
    },
    bar(g) {
      bloque(g, 5, 9, 12, '#8a5a2b'); caja(g, 4, S - 10, 15, 1, '#3d2a18');
      caja(g, 9, S - 14, 4, 1, '#ffffff'); caja(g, 9, S - 13, 4, 3, '#f2c230'); pon(g, 13, S - 12, '#f2c230');
      toldo(g, 5, S - 7, 12, '#3f7d3a');
      caja(g, 6, S - 4, 3, 3, LUZ); caja(g, 13, S - 4, 3, 3, LUZ); caja(g, 10, S - 4, 2, 4, '#3d2a18');
    },
    cine(g) {
      bloque(g, 4, 12, 14, '#7a4fa3'); caja(g, 4, S - 13, 14, 1, '#573a78');
      caja(g, 7, S - 11, 8, 3, '#ffffff'); caja(g, 8, S - 10, 3, 1, '#c23a2c'); caja(g, 12, S - 10, 2, 1, '#1b3f94');
      caja(g, 3, S - 7, 17, 2, '#f2c230'); for (let x = 4; x < 19; x += 2) pon(g, x, S - 7, '#ffffff');
      caja(g, 7, S - 4, 3, 4, '#c23a2c'); caja(g, 12, S - 4, 3, 4, '#c23a2c');
    },
    gimnasio(g) {
      bloque(g, 4, 9, 14, '#5b8bd0'); caja(g, 3, S - 10, 17, 1, '#2b4c86');
      caja(g, 5, S - 8, 12, 2, VENT);
      caja(g, 6, S - 4, 1, 3, '#20242c'); caja(g, 7, S - 3, 4, 1, '#20242c'); caja(g, 11, S - 4, 1, 3, '#20242c');
      caja(g, 15, S - 4, 2, 4, '#20242c');
    },
    granja(g) {
      caja(g, 3, S - 12, 4, 12, '#d3d8df'); caja(g, 7, S - 12, 1, 12, '#9aa1ac');
      caja(g, 3, S - 13, 5, 1, '#a8322a'); caja(g, 4, S - 14, 3, 1, '#c23a2c');
      bloque(g, 10, 7, 9, '#c23a2c');
      for (let i = 0; i < 4; i++) { caja(g, 9 + i, S - 8 - i, 11 - i * 2, 1, i ? '#7a3b2a' : '#5e2c1f'); caja(g, 20 - i, S - 8 - i, 2, 1, '#4a2218'); }
      caja(g, 13, S - 5, 3, 5, '#f2ead8'); pon(g, 14, S - 9, '#f2ead8');
      for (let x = 0; x < 3; x++) { pon(g, x * 2, S - 1, '#e3a71f'); pon(g, x * 2, S - 2, '#62b85c'); }
    },
    fabrica(g) {
      caja(g, 4, S - 17, 3, 17, '#8a8f98'); caja(g, 4, S - 15, 3, 1, '#c23a2c');
      pon(g, 5, S - 18, '#e6e9ee'); pon(g, 6, S - 19, '#d9dde3'); caja(g, 7, S - 20, 2, 1, '#d9dde3');
      bloque(g, 8, 7, 12, '#b9bec7');
      for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) caja(g, 8 + k * 4, S - 8 - i, 4 - i, 1, '#6c717a');
      ventanas(g, 9, S - 5, 3, 1, 4, 0, LUZ); caja(g, 17, S - 3, 2, 3, '#3d4654');
    },
    taller(g) {
      bloque(g, 4, 8, 14, '#d98a4a'); caja(g, 3, S - 9, 17, 1, '#7a4a26');
      caja(g, 8, S - 12, 5, 1, '#3d4654'); caja(g, 10, S - 14, 1, 5, '#3d4654'); pon(g, 10, S - 12, '#d9dde3');
      caja(g, 5, S - 6, 8, 6, '#8a8f98'); caja(g, 5, S - 5, 8, 1, '#6c717a'); caja(g, 5, S - 3, 8, 1, '#6c717a');
      caja(g, 14, S - 6, 3, 2, VENT);
    },
    oficina(g) {
      bloque(g, 7, 17, 8, '#4a78b8'); caja(g, 7, S - 18, 8, 1, '#2b4c86');
      ventanas(g, 8, S - 16, 2, 5, 4, 3, '#bfe0f5');
      caja(g, 10, S - 21, 1, 3, '#8a8f98'); pon(g, 10, S - 22, '#c23a2c'); caja(g, 10, S - 2, 2, 2, '#20242c');
    },
    mina(g) {
      for (let i = 0; i < 9; i++) caja(g, 2 + i, S - 1 - i, 20 - i * 2, 1, i < 6 ? '#8a6a4a' : '#a58560');
      for (let i = 0; i < 6; i++) pon(g, 3 + i * 3, S - 1 - (i % 3), '#735537');
      caja(g, 9, S - 5, 6, 5, '#20242c'); caja(g, 8, S - 6, 8, 1, '#c98e5e'); caja(g, 8, S - 5, 1, 5, '#c98e5e'); caja(g, 15, S - 5, 1, 5, '#c98e5e');
      caja(g, 17, S - 3, 4, 2, '#6c717a'); pon(g, 18, S - 4, '#e3a71f'); pon(g, 19, S - 4, '#f2c230'); pon(g, 17, S - 1, '#20242c'); pon(g, 20, S - 1, '#20242c');
    },
    planta(g) {
      caja(g, 3, S - 10, 5, 10, '#d3d8df'); caja(g, 8, S - 10, 1, 10, '#9aa1ac'); caja(g, 4, S - 11, 3, 1, '#d3d8df'); caja(g, 3, S - 6, 5, 1, '#c23a2c');
      caja(g, 10, S - 8, 4, 8, '#d3d8df'); caja(g, 14, S - 8, 1, 8, '#9aa1ac'); caja(g, 11, S - 9, 2, 1, '#d3d8df'); caja(g, 10, S - 5, 4, 1, '#1b3f94');
      caja(g, 5, S - 13, 7, 1, '#e3a71f'); caja(g, 5, S - 13, 1, 2, '#e3a71f'); caja(g, 11, S - 13, 1, 4, '#e3a71f');
      bloque(g, 16, 6, 4, '#3b93a8'); caja(g, 16, S - 7, 6, 1, '#27687a'); caja(g, 17, S - 4, 2, 2, LUZ);
    },
    montaje(g) {
      bloque(g, 3, 7, 16, '#aebdd0'); caja(g, 3, S - 8, 18, 1, '#6f86a8'); caja(g, 5, S - 9, 14, 1, '#6f86a8'); caja(g, 8, S - 10, 8, 1, '#6f86a8');
      caja(g, 6, S - 5, 10, 5, '#3d4654'); for (let x = 6; x < 16; x++) pon(g, x, S - 5, x % 2 ? '#f2c230' : '#20242c');
      caja(g, 9, S - 2, 5, 1, '#c23a2c'); caja(g, 10, S - 3, 3, 1, '#c23a2c'); pon(g, 9, S - 1, '#20242c'); pon(g, 13, S - 1, '#20242c');
    },
    parque(g) {
      caja(g, 1, S - 1, 22, 1, '#6fb85a');
      arbol(g, 2, 4, 6, '#3f9a48'); arbol(g, 14, 6, 8, '#2f7d3a');
      caja(g, 9, S - 3, 4, 1, '#a56a3c'); pon(g, 9, S - 2, '#7a4a26'); pon(g, 12, S - 2, '#7a4a26');
      pon(g, 10, S - 1, '#e87bb0'); pon(g, 22, S - 1, '#f2c230'); pon(g, 1, S - 1, '#ffffff');
    },
    escuela(g) {
      bloque(g, 3, 8, 16, '#f5e2b8'); caja(g, 2, S - 9, 19, 1, '#b5452f');
      caja(g, 9, S - 13, 4, 5, '#f5e2b8'); caja(g, 8, S - 14, 6, 1, '#b5452f'); caja(g, 9, S - 15, 4, 1, '#b5452f'); caja(g, 10, S - 16, 2, 1, '#b5452f');
      pon(g, 10, S - 12, '#ffffff'); pon(g, 11, S - 12, '#20242c');
      ventanas(g, 4, S - 6, 2, 1, 3, 0); ventanas(g, 14, S - 6, 2, 1, 3, 0); caja(g, 10, S - 4, 2, 4, '#6b3f1d');
    },
    biblioteca(g) {
      bloque(g, 4, 8, 14, '#e0d9c6'); for (const x of [5, 8, 13, 16]) caja(g, x, S - 7, 1, 7, '#ffffff');
      caja(g, 3, S - 9, 17, 1, '#b9b3a6'); caja(g, 5, S - 10, 13, 1, '#d8d2c2'); caja(g, 7, S - 11, 9, 1, '#d8d2c2'); caja(g, 9, S - 12, 5, 1, '#d8d2c2');
      caja(g, 10, S - 4, 2, 4, '#5a3a1e'); caja(g, 3, S, 17, 1, '#b9b3a6');
    },
    clinica(g) {
      bloque(g, 5, 11, 12, '#ffffff'); caja(g, 4, S - 12, 15, 1, '#2f9c8c');
      caja(g, 10, S - 10, 2, 4, '#c23a2c'); caja(g, 9, S - 9, 4, 2, '#c23a2c');
      caja(g, 6, S - 4, 2, 2, VENT); caja(g, 14, S - 4, 2, 2, VENT); caja(g, 10, S - 4, 2, 4, '#9fd0e6');
    },
    solar(g) {
      caja(g, 3, S - 1, 18, 1, '#c9b48a');
      for (const x of [4, 19]) caja(g, x, S - 7, 1, 7, '#a56a3c');
      for (let x = 4; x < 20; x++) pon(g, x, S - 6, x % 2 ? '#f2c230' : '#20242c');
      caja(g, 9, S - 3, 5, 2, '#b9bec7'); caja(g, 10, S - 4, 3, 1, '#b9bec7');
    },
  };
  const cacheEdificios = {};
  function edificioG(tipo) {
    const t = DIBUJOS[tipo] ? tipo : 'solar';
    if (!cacheEdificios[t]) {
      const g = rejilla(24, 23);
      DIBUJOS[t](g);
      contorno(g);
      cacheEdificios[t] = rects(g);
    }
    return cacheEdificios[t];
  }
  const edificio = (tipo, clase) => svg(24, 23, edificioG(tipo), `edificio-sprite ${clase || ''}`, '');
  const figuraG = (aspecto, nombre) => rects(figura(aspecto, nombre));

  // Vista del barrio: sus edificios en fila, con el cielo según la hora real
  function panorama(tipos, hora = new Date().getHours()) {
    const n = Math.max(1, tipos.length);
    const W = Math.max(150, n * 23 + 10), H = 46, suelo = 36;
    const dia = hora >= 8 && hora < 19, tarde = (hora >= 19 && hora < 22) || (hora >= 6 && hora < 8);
    const cielo = dia ? ['#8fd0f2', '#d3effb'] : tarde ? ['#f08a5d', '#f9d9a0'] : ['#131c3a', '#2a3a6e'];
    let extra = '';
    if (dia || tarde) {
      extra += `<rect x="${W - 22}" y="${tarde ? 20 : 5}" width="8" height="8" fill="${tarde ? '#ffd27a' : '#ffe66b'}"/>`;
      for (const [x, y, w] of [[12, 7, 14], [W * 0.45, 4, 10], [W * 0.7, 11, 12]]) {
        extra += `<rect x="${Math.round(x)}" y="${y}" width="${w}" height="3" fill="#fff" opacity=".85"/><rect x="${Math.round(x) + 2}" y="${y - 2}" width="${w - 5}" height="2" fill="#fff" opacity=".85"/>`;
      }
    } else {
      extra += `<rect x="${W - 22}" y="5" width="7" height="7" fill="#f4f1d0"/><rect x="${W - 20}" y="5" width="5" height="5" fill="#131c3a" opacity=".55"/>`;
      for (let i = 0; i < 14; i++) extra += `<rect x="${(i * 37 + 9) % W}" y="${(i * 13) % 22 + 2}" width="1" height="1" fill="#fff"/>`;
    }
    const paso = n > 1 ? Math.min(23, (W - 34) / (n - 1)) : 0;
    const casas = tipos.map((t, i) => `<g transform="translate(${(5 + i * paso).toFixed(1)} ${suelo - 21})">${edificioG(t)}</g>`).join('');
    return svg(W, H,
      `<defs><linearGradient id="cielo${hora}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cielo[0]}"/><stop offset="1" stop-color="${cielo[1]}"/></linearGradient></defs>`
      + `<rect width="${W}" height="${H}" fill="url(#cielo${hora})"/>${extra}`
      + `<rect y="${suelo - 1}" width="${W}" height="${H - suelo + 1}" fill="${dia ? '#7cc46a' : tarde ? '#6fae5e' : '#2f5a3a'}"/>`
      + `<rect y="${suelo + 3}" width="${W}" height="5" fill="${dia || tarde ? '#8a8f98' : '#3d4654'}"/>`
      + Array.from({ length: Math.ceil(W / 12) }, (_, i) => `<rect x="${i * 12 + 2}" y="${suelo + 5}" width="5" height="1" fill="#f2ead8"/>`).join('')
      + casas, 'panorama', 'Vista del barrio');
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

  return { PALETAS, ESTILOS, completo, avatar, vehiculo: soloVehiculo, escena, edificio, edificioG, figuraG, panorama };
})();
