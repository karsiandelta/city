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
    ojos: ['#1b2233', '#5a3a1e', '#2f6b4a', '#1b3f94', '#3b93a8', '#8a8f98'],
  };
  const ESTILOS = {
    pelo: { corto: 'Corto', largo: 'Largo', coleta: 'Coleta', rizado: 'Rizado', cresta: 'Cresta', calvo: 'Calvo' },
    torso: { liso: 'Camiseta', rayas: 'Rayas' },
    cara: { bigote: 'Bigote', perilla: 'Perilla', barba: 'Barba' },
    expresion: { sonrisa: 'Sonrisa', serio: 'Serio', risa: 'Risa' },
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
      ojos_color: '#1b2233', cara: '', expresion: 'sonrisa', espalda: '', espalda_color: '#c23a2c', mascota: '', efecto: '',
    };
  }
  function completo(aspecto, nombre) {
    const a = { ...porDefecto(nombre), ...(aspecto || {}) };
    for (const k of ['piel', 'pelo_color', 'torso_color', 'pantalon_color', 'zapatos_color', 'gorro_color', 'vehiculo_color', 'pared', 'tejado', 'puerta', 'ojos_color', 'espalda_color']) {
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

  // ----- Avatar (rejilla de 32 x 40; el cuerpo ocupa el centro y alrededor
  // queda sitio para sombreros altos, alas y capas) -----
  const AV_W = 32, AV_H = 40;
  function mezcla(a, b, t) {
    const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
    const c = (d) => Math.round(((x >> d) & 255) * (1 - t) + ((y >> d) & 255) * t).toString(16).padStart(2, '0');
    return `#${c(16)}${c(8)}${c(0)}`;
  }
  const claro = (hex, t = 0.3) => mezcla(hex, '#ffffff', t);
  // Dibuja lo mismo a los dos lados del cuerpo (el eje está entre x = 15 y x = 16)
  const espejo = (g, x, y, w, h, c, c2) => { caja(g, x, y, w, h, c); caja(g, 32 - x - w, y, w, h, c2 || c); };

  const PELO = {
    corto(g, H, h, L) { caja(g, 12, 6, 8, 1, H); caja(g, 11, 7, 10, 2, H); espejo(g, 11, 9, 1, 2, H, h); caja(g, 19, 6, 1, 3, h); caja(g, 20, 7, 1, 2, h); caja(g, 13, 7, 3, 1, L); },
    calvo(g, H, h, L, S) { pon(g, 13, 8, claro(S, 0.35)); pon(g, 14, 8, claro(S, 0.35)); },
    largo(g, H, h, L) { PELO.corto(g, H, h, L); caja(g, 10, 8, 2, 13, H); caja(g, 20, 8, 2, 13, h); pon(g, 10, 20, null); pon(g, 21, 20, null); caja(g, 10, 10, 1, 5, L); },
    coleta(g, H, h, L) { PELO.corto(g, H, h, L); caja(g, 21, 8, 2, 2, H); caja(g, 22, 10, 2, 4, h); caja(g, 22, 14, 1, 2, h); pon(g, 21, 8, '#e87bb0'); pon(g, 21, 9, '#e87bb0'); },
    rizado(g, H, h, L) {
      caja(g, 11, 3, 10, 6, H); caja(g, 10, 4, 12, 4, H); caja(g, 9, 5, 14, 5, H); caja(g, 20, 4, 2, 6, h); caja(g, 22, 5, 1, 5, h);
      caja(g, 12, 9, 8, 2, null); caja(g, 12, 9, 8, 1, H); caja(g, 9, 10, 2, 2, H); caja(g, 21, 10, 2, 2, h);
      for (const [x, y] of [[11, 4], [14, 3], [17, 5], [12, 7], [15, 6], [10, 8], [18, 8]]) pon(g, x, y, L);
      for (const [x, y] of [[13, 5], [16, 4], [19, 6], [11, 6], [14, 8]]) pon(g, x, y, h);
    },
    cresta(g, H, h, L, S) { caja(g, 11, 7, 10, 1, mezcla(S, H, 0.35)); caja(g, 15, 2, 2, 7, H); caja(g, 14, 4, 1, 4, H); caja(g, 17, 3, 1, 5, h); pon(g, 15, 1, H); pon(g, 15, 3, L); pon(g, 15, 4, L); },
    tupe(g, H, h, L) { PELO.corto(g, H, h, L); caja(g, 11, 4, 9, 3, H); caja(g, 10, 5, 2, 2, H); caja(g, 13, 3, 6, 1, H); caja(g, 19, 5, 2, 2, h); caja(g, 12, 4, 4, 1, L); caja(g, 11, 5, 2, 1, L); },
    mono(g, H, h, L) { PELO.corto(g, H, h, L); caja(g, 14, 2, 4, 4, H); caja(g, 13, 3, 6, 2, H); caja(g, 17, 3, 2, 2, h); pon(g, 14, 3, L); pon(g, 15, 2, L); caja(g, 14, 5, 4, 1, '#c23a2c'); },
    punta(g, H, h, L) { PELO.corto(g, H, h, L); for (const [x, a] of [[11, 2], [13, 3], [15, 4], [17, 3], [19, 2]]) { caja(g, x, 6 - a, 2, a, x > 16 ? h : H); pon(g, x, 6 - a, L); } },
    melena(g, H, h, L) {
      PELO.corto(g, H, h, L); caja(g, 9, 8, 3, 18, H); caja(g, 20, 8, 3, 18, h); caja(g, 8, 12, 1, 12, H); caja(g, 23, 12, 1, 12, h);
      pon(g, 9, 25, null); pon(g, 22, 25, null); caja(g, 10, 6, 2, 2, H); caja(g, 20, 6, 2, 2, h); caja(g, 10, 10, 1, 8, L); pon(g, 9, 14, L); pon(g, 9, 19, L);
    },
  };

  const GORRO = {
    gorra(g, G, s) { caja(g, 12, 4, 8, 1, G); caja(g, 11, 5, 10, 3, G); caja(g, 19, 5, 2, 3, s); caja(g, 11, 8, 13, 1, s); caja(g, 20, 8, 4, 1, sombra(G, 0.6)); caja(g, 13, 5, 3, 1, claro(G)); pon(g, 15, 4, '#ffffff'); },
    sombrero(g, G, s) { caja(g, 12, 2, 8, 5, G); caja(g, 13, 1, 6, 1, G); caja(g, 18, 2, 2, 5, s); caja(g, 12, 6, 8, 1, sombra(G, 0.5)); caja(g, 7, 7, 18, 1, G); caja(g, 8, 8, 16, 1, s); caja(g, 13, 2, 2, 1, claro(G)); },
    casco(g, G, s) { caja(g, 11, 3, 10, 2, G); caja(g, 10, 5, 12, 4, G); caja(g, 19, 3, 2, 2, s); caja(g, 20, 5, 2, 4, s); caja(g, 15, 3, 2, 6, '#ffffff'); espejo(g, 10, 9, 1, 5, G, s); caja(g, 12, 4, 2, 1, claro(G)); },
    corona(g) {
      const Y = '#f2c230', y = '#c9981a';
      caja(g, 11, 6, 10, 2, Y); caja(g, 19, 6, 2, 2, y); for (const x of [11, 14, 17, 20]) { caja(g, x, 4, 1, 2, x > 17 ? y : Y); }
      caja(g, 15, 3, 2, 3, Y); pon(g, 13, 6, '#c23a2c'); pon(g, 18, 6, '#3b78c9'); caja(g, 15, 6, 2, 1, '#62d37a'); pon(g, 12, 6, '#fff3b0');
    },
    chistera(g, G, s) { caja(g, 12, 0, 8, 7, G); caja(g, 18, 0, 2, 7, s); caja(g, 12, 5, 8, 1, '#c23a2c'); caja(g, 9, 7, 14, 1, G); caja(g, 10, 8, 12, 1, s); caja(g, 13, 1, 1, 3, claro(G, 0.25)); },
    orejas(g, G, s) {
      for (const [x, c] of [[11, G], [18, s]]) { caja(g, x, 5, 3, 2, c); caja(g, x, 4, 2 + (x > 15 ? 1 : 0), 1, c); pon(g, x + (x > 15 ? 2 : 0), 3, c); pon(g, x + 1, 5, '#f7a8c4'); }
    },
    halo(g) { const Y = '#ffe066', y = '#f2c230'; caja(g, 12, 1, 8, 1, Y); caja(g, 12, 3, 8, 1, y); pon(g, 11, 2, Y); pon(g, 20, 2, y); },
  };

  const ESPALDA = {
    capa(g, C) { const c = sombra(C, 0.7); for (let y = 18; y < 36; y++) { const a = Math.floor((y - 18) / 4); caja(g, 8 - a, y, 16 + a * 2, 1, y % 5 === 4 ? c : C); caja(g, 22 + a, y, 2, 1, c); } caja(g, 12, 17, 8, 1, C); },
    alas(g) {
      const B = '#ffffff', b = '#cfd8e6';
      [[6, 12, 4], [4, 13, 6], [3, 14, 7], [2, 15, 8], [2, 16, 8], [3, 17, 7], [3, 18, 7], [4, 19, 6], [4, 20, 6], [5, 21, 5], [6, 22, 4], [7, 23, 3], [8, 24, 2]]
        .forEach(([x, y, w], i) => { espejo(g, x, y, w, 1, B); if (i % 2) { pon(g, x, y, b); pon(g, 31 - x, y, b); } });
      for (const y of [16, 19, 22]) { espejo(g, 5 + (y - 16) / 3, y, 3, 1, b); }
    },
    cohete(g) {
      const M = '#aeb6c2', m = '#6c7582';
      espejo(g, 8, 19, 2, 8, M, m); espejo(g, 8, 18, 2, 1, '#c23a2c'); espejo(g, 8, 27, 2, 1, m);
      espejo(g, 8, 28, 2, 2, '#ff9f1c'); espejo(g, 8, 30, 2, 2, '#ffe066'); pon(g, 8, 32, '#ffe066'); pon(g, 23, 32, '#ffe066');
    },
  };

  const MASCOTAS = {
    perro: { c: { A: '#c98e5e', a: '#8a5a2b', N: '#20242c', R: '#c23a2c', W: '#ffffff' }, f: [
      '.aA.....Aa..', '.AAAAAAAAA..', '.AWNAAWNAA..', '.AAANNAAAA..', '..AAAAAAA..A', '.RRRRRRRR.AA', '.AAAAAAAAAA.', '.AAAAAAAAA..', '.AA.AA.AA...', '.aa.aa.aa...'] },
    gato: { c: { A: '#8a8f98', a: '#5c626c', N: '#20242c', R: '#f7a8c4', W: '#e9f7c8' }, f: [
      '.A......A...', '.AA....AA...', '.AAAAAAAA...', '.AWNAAWNA..A', '.AAARRAAA..A', '..AAAAAA..AA', '.AAAAAAAAAA.', '.AAAAAAAA...', '.AA.AA.AA...', '.aa.aa.aa...'] },
    dragon: { c: { A: '#3fa66b', a: '#2a7048', N: '#20242c', R: '#ff9f1c', W: '#ffe066' }, f: [
      '..a.a.......', '.AAAAA...aa.', 'AAWNAAA.aAAa', 'AAAAAAAaAAAa', 'RRAAAAAAAAa.', '.WWAAAAAAA..', '..AAAAAAAA.a', '..AAWWWAAAAa', '..AA..AA....', '..aa..aa....'] },
  };
  function mascota(tipo) {
    const m = MASCOTAS[tipo];
    if (!m) return null;
    const g = rejilla(14, 12);
    plantilla(g, m.f, m.c, 1, 1);
    contorno(g);
    return g;
  }

  function figura(aspecto, nombre) {
    const a = completo(aspecto, nombre);
    const g = rejilla(AV_W, AV_H);
    const S = a.piel, s = sombra(S, 0.84), M = sombra(S, 0.62);
    const H = a.pelo_color, h = sombra(H, 0.72), L = claro(H, 0.28);
    const T = a.torso_color, t = sombra(T), P = a.pantalon_color, p = sombra(P), Z = a.zapatos_color;
    const largas = ['sudadera', 'traje', 'cuero', 'superheroe', 'armadura', 'kimono'].includes(a.torso);

    if (ESPALDA[a.espalda]) ESPALDA[a.espalda](g, esColor(a.espalda_color) ? a.espalda_color : '#c23a2c');

    // Piernas, cinturón y zapatos
    caja(g, 11, 28, 10, 2, P); caja(g, 19, 28, 2, 2, p);
    caja(g, 11, 30, 4, 6, P); caja(g, 17, 30, 4, 6, P); caja(g, 14, 30, 1, 6, p); caja(g, 20, 30, 1, 6, p);
    pon(g, 12, 32, claro(P, 0.12)); pon(g, 12, 33, claro(P, 0.12));
    caja(g, 10, 36, 5, 1, Z); caja(g, 17, 36, 5, 1, Z); caja(g, 10, 37, 5, 1, '#e3e6ec'); caja(g, 17, 37, 5, 1, '#c9ced8');
    pon(g, 11, 36, claro(Z, 0.3)); pon(g, 18, 36, claro(Z, 0.3));
    caja(g, 11, 27, 10, 1, '#20242c'); caja(g, 15, 27, 2, 1, '#f2c230');

    // Torso y brazos (manga corta salvo en prendas de manga larga)
    caja(g, 11, 18, 10, 9, T); caja(g, 19, 18, 2, 9, t);
    caja(g, 9, 19, 2, largas ? 6 : 3, T); caja(g, 21, 19, 2, largas ? 6 : 3, t); pon(g, 10, 18, T); pon(g, 21, 18, t);
    if (!largas) { caja(g, 9, 22, 2, 3, S); caja(g, 21, 22, 2, 3, s); }
    caja(g, 9, 25, 2, 2, S); caja(g, 21, 25, 2, 2, s);
    caja(g, 12, 19, 1, 6, claro(T, 0.14));
    caja(g, 14, 17, 4, 1, s); caja(g, 15, 18, 2, 1, S);                    // cuello

    if (a.torso === 'rayas') {
      for (const y of [20, 22, 24]) { caja(g, 11, y, 8, 1, '#ffffff'); caja(g, 19, y, 2, 1, '#d9dde5'); }
      pon(g, 9, 20, '#ffffff'); pon(g, 10, 20, '#ffffff'); pon(g, 21, 20, '#d9dde5'); pon(g, 22, 20, '#d9dde5');
    } else if (a.torso === 'sudadera') {
      caja(g, 12, 17, 2, 2, T); caja(g, 18, 17, 2, 2, t); caja(g, 13, 23, 6, 3, t); caja(g, 14, 23, 4, 1, sombra(T, 0.6));
      pon(g, 14, 19, '#ffffff'); pon(g, 14, 20, '#ffffff'); pon(g, 17, 19, '#ffffff'); pon(g, 17, 20, '#ffffff');
      caja(g, 9, 24, 2, 1, t); caja(g, 21, 24, 2, 1, sombra(T, 0.6));
    } else if (a.torso === 'traje') {
      caja(g, 14, 18, 4, 4, '#ffffff'); caja(g, 15, 22, 2, 1, '#ffffff');
      caja(g, 15, 19, 2, 1, '#8f1f18'); caja(g, 15, 20, 2, 3, '#c23a2c'); pon(g, 15, 23, '#c23a2c');
      pon(g, 13, 18, t); pon(g, 13, 19, t); pon(g, 14, 20, t); pon(g, 14, 21, t); pon(g, 18, 18, t); pon(g, 18, 19, t); pon(g, 17, 20, t); pon(g, 17, 21, t);
      pon(g, 16, 24, '#20242c'); pon(g, 16, 26, '#20242c'); pon(g, 12, 21, '#ffffff'); caja(g, 9, 24, 2, 1, '#ffffff'); caja(g, 21, 24, 2, 1, '#d9dde5');
    } else if (a.torso === 'cuero') {
      caja(g, 15, 18, 1, 9, '#aeb6c2'); caja(g, 13, 18, 2, 2, claro(T, 0.2)); caja(g, 16, 18, 2, 2, claro(T, 0.2));
      caja(g, 12, 22, 2, 1, '#aeb6c2'); caja(g, 17, 22, 2, 1, '#aeb6c2'); caja(g, 11, 26, 10, 1, sombra(T, 0.55)); caja(g, 9, 24, 2, 1, sombra(T, 0.55)); caja(g, 21, 24, 2, 1, sombra(T, 0.5));
    } else if (a.torso === 'superheroe') {
      const Y = '#f2c230';
      caja(g, 15, 20, 2, 4, Y); caja(g, 14, 21, 4, 2, Y); pon(g, 15, 21, '#ffffff'); caja(g, 11, 27, 10, 1, Y); caja(g, 15, 27, 2, 1, '#c23a2c');
      caja(g, 9, 24, 2, 1, Y); caja(g, 21, 24, 2, 1, '#c9981a'); caja(g, 11, 28, 10, 1, sombra(T, 0.8));
    } else if (a.torso === 'armadura') {
      const A = '#c3cad6', b = '#8a93a3', c = '#5e6878';
      caja(g, 11, 18, 10, 9, A); caja(g, 19, 18, 2, 9, b); caja(g, 9, 19, 2, 6, A); caja(g, 21, 19, 2, 6, b);
      espejo(g, 8, 17, 4, 2, A, b); espejo(g, 8, 19, 3, 1, b, c); caja(g, 11, 22, 10, 1, b); caja(g, 11, 25, 10, 1, b); caja(g, 15, 18, 2, 9, b);
      caja(g, 12, 19, 2, 1, '#ffffff'); pon(g, 12, 23, c); pon(g, 19, 23, c); caja(g, 15, 20, 2, 2, T); caja(g, 9, 24, 2, 1, c); caja(g, 21, 24, 2, 1, c);
    } else if (a.torso === 'kimono') {
      const O = '#20242c';
      espejo(g, 8, 19, 3, 6, T, t); espejo(g, 8, 24, 3, 1, t, sombra(T, 0.6));
      for (let i = 0; i < 6; i++) { pon(g, 13 + i, 18 + i, '#ffffff'); pon(g, 18 - i, 18 + i, i < 3 ? '#ffffff' : null); }
      for (let i = 3; i < 6; i++) pon(g, 18 - i, 18 + i, T);
      caja(g, 11, 24, 10, 3, O); caja(g, 14, 25, 4, 1, '#c23a2c'); caja(g, 11, 27, 10, 1, O);
    }

    // Cabeza
    caja(g, 11, 7, 10, 10, S); caja(g, 19, 7, 2, 10, s); caja(g, 12, 16, 8, 1, s);
    for (const [x, y] of [[11, 7], [20, 7], [11, 16], [20, 16]]) pon(g, x, y, null);
    caja(g, 10, 11, 1, 2, S); caja(g, 21, 11, 1, 2, s);
    const ojo = esColor(a.ojos_color) ? a.ojos_color : '#1b2233';
    const ceja = a.pelo === 'calvo' ? '#5a3a1e' : sombra(H, 0.6);
    caja(g, 13, 11, 1, 2, '#ffffff'); caja(g, 14, 11, 1, 2, ojo); caja(g, 17, 11, 1, 2, '#ffffff'); caja(g, 18, 11, 1, 2, ojo);
    caja(g, 13, 10, 2, 1, ceja); caja(g, 17, 10, 2, 1, ceja);
    pon(g, 16, 13, s); pon(g, 16, 14, M);
    pon(g, 12, 14, mezcla(S, '#e8707a', 0.35)); pon(g, 19, 14, mezcla(s, '#e8707a', 0.3));
    const boca = () => {
      const R = '#8f3b35';
      if (a.expresion === 'serio') caja(g, 14, 15, 4, 1, R);
      else if (a.expresion === 'risa') { caja(g, 14, 15, 4, 1, '#ffffff'); pon(g, 13, 15, R); pon(g, 18, 15, R); caja(g, 14, 16, 4, 1, R); }
      else { caja(g, 14, 15, 4, 1, R); pon(g, 13, 14, R); pon(g, 18, 14, R); }
    };
    const vello = sombra(H, 0.8);
    if (a.cara === 'barba') { caja(g, 11, 13, 2, 3, vello); caja(g, 19, 13, 2, 3, sombra(vello)); caja(g, 12, 14, 8, 3, vello); caja(g, 13, 17, 6, 1, vello); pon(g, 16, 14, M); }
    else if (a.cara === 'perilla') { caja(g, 14, 16, 4, 1, vello); caja(g, 15, 17, 2, 1, vello); }
    boca();
    if (a.cara === 'bigote') { caja(g, 13, 14, 6, 1, vello); pon(g, 12, 15, vello); pon(g, 19, 15, vello); }

    (PELO[a.pelo] || PELO.corto)(g, H, h, L, S);

    if (a.gafas === 'gafas') {
      const N = '#2b2f38';
      caja(g, 12, 10, 4, 1, N); caja(g, 16, 10, 4, 1, N); caja(g, 12, 13, 4, 1, N); caja(g, 16, 13, 4, 1, N);
      for (const x of [12, 15, 16, 19]) caja(g, x, 11, 1, 2, N);
      pon(g, 11, 11, N); pon(g, 20, 11, N); pon(g, 13, 11, '#cfe6ff'); pon(g, 17, 11, '#cfe6ff');
    } else if (a.gafas === 'gafas_sol') {
      caja(g, 12, 10, 4, 3, '#14171d'); caja(g, 16, 10, 4, 3, '#14171d'); caja(g, 11, 10, 10, 1, '#14171d');
      pon(g, 13, 11, '#5b6472'); pon(g, 17, 11, '#5b6472');
    } else if (a.gafas === 'visor') {
      caja(g, 10, 10, 12, 1, '#20242c'); caja(g, 11, 11, 10, 2, '#35d0ff'); caja(g, 10, 13, 12, 1, '#20242c');
      caja(g, 12, 11, 3, 1, '#b8f0ff'); caja(g, 18, 12, 2, 1, '#1b8fc0'); pon(g, 10, 11, '#20242c'); pon(g, 10, 12, '#20242c'); pon(g, 21, 11, '#20242c'); pon(g, 21, 12, '#20242c');
    } else if (a.gafas === 'monoculo') {
      const Y = '#f2c230';
      caja(g, 16, 10, 4, 1, Y); caja(g, 16, 13, 4, 1, Y); caja(g, 16, 11, 1, 2, Y); caja(g, 19, 11, 1, 2, Y);
      pon(g, 20, 14, Y); pon(g, 20, 15, Y); pon(g, 21, 16, Y); pon(g, 21, 17, Y);
    }

    if (GORRO[a.gorro]) GORRO[a.gorro](g, a.gorro_color, sombra(a.gorro_color));
    contorno(g, a.efecto === 'aura' ? '#f2c230' : a.efecto === 'neon' ? '#35d0ff' : '#1b2233');
    if (a.efecto === 'aura' || a.efecto === 'neon') {
      const c = a.efecto === 'aura' ? '#ffe066' : '#b8f0ff';
      for (const [x, y] of [[5, 6], [26, 9], [4, 22], [27, 26], [7, 33], [25, 2]]) if (!g.px[y][x]) { pon(g, x, y, c); pon(g, x - 1, y, c); pon(g, x + 1, y, c); pon(g, x, y - 1, c); pon(g, x, y + 1, c); }
    }
    return g;
  }
  // Recorte ajustado a lo dibujado, para que el personaje llene su marco
  function limites(g) {
    let x0 = g.w, x1 = 0, y0 = g.h;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.px[y][x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); }
    return { x0, x1, y0 };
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
  // Avatar recortado a su figura; con su mascota al lado si la tiene.
  // "busto" enseña solo cabeza y hombros (para sitios pequeños).
  function avatar(aspecto, nombre, clase, modo) {
    const a = completo(aspecto, nombre);
    const g = figura(a, nombre);
    const l = limites(g);
    if (modo === 'busto') {
      const y0 = Math.min(l.y0, 5), lado = 24 - y0;
      return svg(lado, lado, `<g transform="translate(${-(16 - lado / 2)} ${-y0})">${rects(g)}</g>`, `avatar busto ${clase || ''}`, `Avatar de ${nombre || ''}`);
    }
    const m = modo === 'solo' ? null : mascota(a.mascota);
    const x0 = Math.min(l.x0, 8), ancho = Math.max(l.x1, 23) - x0 + 1 + (m ? m.w : 0), y0 = Math.min(l.y0, 3);
    return svg(ancho, 40 - y0, `<ellipse cx="${16 - x0}" cy="${38.4 - y0}" rx="7.5" ry="1.4" fill="rgba(0,0,0,.22)"/><g transform="translate(${-x0} ${-y0})">${rects(g)}`
      + (m ? `<g transform="translate(${Math.max(l.x1, 23) + 1} ${39 - m.h})">${rects(m)}</g>` : '') + '</g>', `avatar ${clase || ''}`, `Avatar de ${nombre || ''}`);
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
      + `<ellipse cx="66" cy="83.6" rx="5.6" ry="1.2" fill="rgba(0,0,0,.2)"/><g transform="translate(53.2 57.4) scale(0.68)">${rects(f)}</g>`
      + (mascota(a.mascota) ? `<g transform="translate(76 75.5) scale(0.68)">${rects(mascota(a.mascota))}</g>` : ''),
      `escena ${clase || ''}`, `Casa de ${jugador.nombre}`);
  }

  return { PALETAS, ESTILOS, MASCOTAS, completo, avatar, vehiculo: soloVehiculo, escena, edificio, edificioG, figuraG, panorama };
})();
