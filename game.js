'use strict';

// Las reglas del juego viven en la base de datos (supabase/schema.sql).
// Estos valores solo se usan para mostrar textos y deben coincidir con ellas.
const CFG = {
  impuestoMax: 30,
  energiaConCasa: 100,
  energiaSinCasa: 60,
  energiaPorTurno: 25,
  msPorEnergia: 30 * 1000,
  msPorFelicidad: 15 * 60 * 1000,
  mudanza: 50,
};

const RECURSOS = {
  alimentos: { icono: '🌾', nombre: 'Alimentos' },
  materiales: { icono: '🧱', nombre: 'Materiales' },
  bienes: { icono: '📦', nombre: 'Bienes' },
};

// Tipos de edificio: zona, icono y coste de construcción (fondos + materiales)
const TIPOS = {
  vivienda: { zona: 'residencial', icono: '🏠', nombre: 'Viviendas', coste: 300, mat: 10 },
  tienda: { zona: 'comercial', icono: '🛒', nombre: 'Tienda', coste: 400, mat: 10 },
  bar: { zona: 'comercial', icono: '🍻', nombre: 'Bar', coste: 350, mat: 10 },
  granja: { zona: 'industrial', icono: '🚜', nombre: 'Granja', coste: 400, mat: 8, produce: 'alimentos', base: 4 },
  fabrica: { zona: 'industrial', icono: '🏭', nombre: 'Fábrica', coste: 500, mat: 10, produce: 'materiales', base: 3 },
  taller: { zona: 'industrial', icono: '🔧', nombre: 'Taller', coste: 500, mat: 12, produce: 'bienes', base: 2 },
  oficina: { zona: 'industrial', icono: '🏢', nombre: 'Oficina', coste: 800, mat: 20 },
  parque: { zona: 'verde', icono: '🌳', nombre: 'Parque', coste: 200, mat: 5 },
  escuela: { zona: 'verde', icono: '🎓', nombre: 'Escuela', coste: 600, mat: 15 },
};

const ZONAS = {
  residencial: { nombre: 'Zona residencial', solares: 4, color: '#f3dcae' },
  comercial: { nombre: 'Zona comercial', solares: 4, color: '#f5bfa6' },
  verde: { nombre: 'Zona verde', solares: 3, color: '#b8dc9e' },
  industrial: { nombre: 'Zona industrial', solares: 4, color: '#cbc7d3' },
};

const EVENTOS = {
  fiesta: { icono: '🎉', nombre: 'Fiesta mayor', efecto: 'salarios +50 %' },
  mercadillo: { icono: '🏷️', nombre: 'Mercadillo', efecto: 'precios de tienda −30 %' },
  cosecha: { icono: '✨', nombre: 'Racha productiva', efecto: 'producción ×2' },
  feria: { icono: '🎡', nombre: 'Feria', efecto: 'el ocio da el doble de felicidad' },
};

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let ciudad = { barrios: [], edificios: [], jugadores: [], productos: [], registro: [], mercado: [], mensajes: [] };
let usuario = null;                              // cuenta con sesión iniciada (o null)
let vista = { pagina: 'mapa', barrio: null };    // pagina: mapa | barrio | mercado | banco | ranking
let errorCarga = null;

// ---------- Utilidades ----------
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const dinero = (n) => `${Math.floor(n)} ¤`;

let avisoTimer;
function avisar(msg) {
  const el = $('#aviso');
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => el.classList.remove('visible'), 3500);
}

function mensajeError(e) {
  const m = (e && e.message) || String(e);
  if (/Invalid login credentials/i.test(m)) return 'Email o contraseña incorrectos.';
  if (/already registered/i.test(m)) return 'Ese email ya tiene cuenta. Usa "Entrar".';
  if (/Email not confirmed/i.test(m)) return 'Confirma tu email con el enlace que te enviamos.';
  if (/at least 6 characters/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/rate limit/i.test(m)) return 'Demasiados intentos. Espera un poco y vuelve a probar.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'No se pudo conectar con el servidor.';
  if (/Could not find the function|schema cache/i.test(m)) return 'La base de datos no está actualizada: hay que ejecutar de nuevo el script schema.sql en Supabase.';
  return m;
}

// ---------- Consultas ----------
const yo = () => (usuario ? ciudad.jugadores.find((j) => j.id === usuario.id) : null) || null;
const barrioPorId = (id) => ciudad.barrios.find((b) => b.id === id);
const nombreDe = (id) => (ciudad.jugadores.find((j) => j.id === id) || {}).nombre;
const vecinos = (b) => ciudad.jugadores.filter((j) => j.barrio === b.id);
const edificiosDe = (b) => ciudad.edificios.filter((e) => e.barrio === b.id);
const barriosLibres = () => ciudad.barrios.filter((b) => !b.alcalde);
const energiaMax = (j) => (j.casa ? CFG.energiaConCasa : CFG.energiaSinCasa);
const nivel = (j) => Math.min(10, 1 + Math.floor((j.xp || 0) / 100));

// Valores estimados ahora mismo (el servidor hace las mismas cuentas al actuar)
function energiaAhora(j) {
  const puntos = Math.floor((Date.now() - new Date(j.energia_ts).getTime()) / CFG.msPorEnergia);
  return Math.min(energiaMax(j), j.energia + Math.max(0, puntos));
}
function felicidadAhora(j) {
  const puntos = Math.floor((Date.now() - new Date(j.felicidad_ts).getTime()) / CFG.msPorFelicidad);
  return Math.max(0, (j.felicidad ?? 60) - Math.max(0, puntos));
}

// Evento del día: misma fórmula que privado.evento() en la base de datos
function eventoHoy() {
  const d = Math.floor(Date.now() / 86400000) - Date.UTC(2026, 0, 1) / 86400000;
  const tipo = ['fiesta', 'mercadillo', 'cosecha', 'feria'][((d % 4) + 4) % 4];
  return { barrio: (((d * 7) % 12) + 12) % 12, tipo, ...EVENTOS[tipo] };
}
const eventoEn = (b, tipo) => { const ev = eventoHoy(); return ev.barrio === b.id && ev.tipo === tipo; };

function precioProducto(p, b) {
  const stock = b[p.recurso] ?? 0;
  const escasez = 1 + Math.max(0, 30 - stock) / 30;
  return Math.round(p.precio * escasez * (eventoEn(b, 'mercadillo') ? 0.7 : 1));
}
const precioMercado = (m) => Math.max(1, Math.round(m.base * 150 / (50 + m.stock)));

function prosperidad(b) {
  const valorStock = ciudad.mercado.reduce((s, m) => s + (b[m.recurso] || 0) * m.base, 0);
  return b.fondos + valorStock + edificiosDe(b).length * 300 + vecinos(b).length * 100;
}

function salarioEstimado(e, j, b) {
  let mult = 1 + 0.1 * (nivel(j) - 1);
  const f = felicidadAhora(j);
  if (f >= 70) mult *= 1.2; else if (f < 30) mult *= 0.8;
  if (eventoEn(b, 'fiesta')) mult *= 1.5;
  const bruto = Math.round(e.salario * mult);
  return bruto - Math.round(bruto * b.impuesto / 100);
}

// ---------- Datos ----------
async function cargar() {
  const tablas = await Promise.all([
    sb.from('barrios').select('*').order('id'),
    sb.from('edificios').select('*').order('creado'),
    sb.from('jugadores').select('*'),
    sb.from('productos').select('*').order('id'),
    sb.from('registro').select('*').order('id', { ascending: false }).limit(300),
    sb.from('mercado').select('*').order('recurso'),
    sb.from('mensajes').select('*').order('id', { ascending: false }).limit(300),
  ]);
  const fallo = tablas.find((r) => r.error);
  if (fallo) {
    errorCarga = /mercado|mensajes|does not exist|schema cache/i.test(fallo.error.message || '')
      ? 'La base de datos no está actualizada: hay que ejecutar de nuevo el script schema.sql en Supabase.'
      : mensajeError(fallo.error);
    return;
  }
  errorCarga = null;
  const [barrios, edificios, jugadores, productos, registro, mercado, mensajes] = tablas.map((r) => r.data);
  ciudad = { barrios, edificios, jugadores, productos, registro, mercado, mensajes };
}

async function rpc(nombre, args) {
  const { data, error } = await sb.rpc(nombre, args);
  if (error) throw error;
  return data;
}

// ---------- Acciones ----------
const entero = (v) => Math.round(Number(v) || 0);

const acciones = {
  async crearCuenta(form) {
    const { data, error } = await sb.auth.signUp({ email: form.email.value.trim(), password: form.clave.value });
    if (error) throw error;
    if (!data.session) avisar('Te hemos enviado un email: confirma tu cuenta y después entra.');
    usuario = data.session ? data.user : null;
  },

  async entrar(form) {
    const { data, error } = await sb.auth.signInWithPassword({ email: form.email.value.trim(), password: form.clave.value });
    if (error) throw error;
    usuario = data.user;
  },

  async salir() {
    await sb.auth.signOut();
    usuario = null;
    vista = { pagina: 'mapa', barrio: null };
  },

  async registrar(form) {
    const args = { p_nombre: form.nombre.value.trim() };
    if (form.barrio) args.p_barrio = Number(form.barrio.value);
    await rpc('registrar', args);
    await cargar();
    const j = yo();
    if (!j) return;
    const b = barrioPorId(j.barrio);
    vista = { pagina: 'barrio', barrio: b.id };
    avisar(b.alcalde === j.id ? `Se te ha adjudicado ${b.nombre}. ¡Eres su alcalde!` : `Bienvenido a ${b.nombre}.`);
  },

  ir(_, d) { vista = { pagina: d.pagina, barrio: d.pagina === 'barrio' && yo() ? yo().barrio : null }; },
  verBarrio(_, d) { vista = { pagina: 'barrio', barrio: Number(d.barrio) }; },

  alquilar: (_, d) => rpc('alquilar', { p_edificio: d.id }),
  dejarCasa: () => rpc('dejar_casa'),
  async mudarse(_, d) {
    await rpc('mudarse', { p_barrio: Number(d.barrio) });
    avisar('¡Mudanza hecha! Busca casa y trabajo en tu nuevo barrio.');
  },
  contratar: (_, d) => rpc('contratar', { p_edificio: d.id }),
  dimitir: () => rpc('dimitir'),
  async trabajar() {
    const cobrado = await rpc('trabajar');
    avisar(`Turno hecho: +${dinero(cobrado)} y +10 de experiencia.`);
  },
  async estudiar() { await rpc('estudiar'); avisar('Clase terminada: +25 de experiencia.'); },
  comprar: (_, d) => rpc('comprar', { p_producto: Number(d.producto) }),
  ocio: (_, d) => rpc('ocio', { p_edificio: d.id }),
  construir: (_, d) => rpc('construir', { p_tipo: d.tipo }),
  impuesto: (form) => rpc('fijar_impuesto', { p_valor: entero(form.valor.value) }),

  async comerciar(form, _, ev) {
    const vender = ev && ev.submitter && ev.submitter.value === 'vender';
    const n = Math.abs(entero(form.cantidad.value));
    const total = await rpc('comerciar', { p_recurso: form.dataset.recurso, p_cantidad: vender ? -n : n });
    avisar(vender ? `Vendido: el barrio ingresa ${dinero(total)}.` : `Comprado: el barrio paga ${dinero(total)}.`);
  },
  depositar: (form) => rpc('depositar', { p_cantidad: entero(form.cantidad.value) }),
  retirar: (form) => rpc('retirar', { p_cantidad: entero(form.cantidad.value) }),
  async pagar(form) {
    await rpc('pagar', { p_nombre: form.nombre.value.trim(), p_cantidad: entero(form.cantidad.value) });
    avisar(`Has enviado ${dinero(entero(form.cantidad.value))} a ${form.nombre.value.trim()}.`);
  },
  async decir(form) {
    await rpc('decir', { p_texto: form.texto.value });
    form.texto.value = '';
  },
};
const SOLO_VISTA = ['ir', 'verBarrio'];

// ---------- Mapa de la ciudad ----------
// La ciudad es una isla de 4x3 barrios partida por un río. Cada barrio es un
// cuadrilátero irregular dividido en cuatro zonas con sus solares.
const MAPA = (() => {
  const azar = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const RIO = 44;
  const vertice = (f, c) => ({
    x: 70 + c * 200 + (azar(f * 5 + c + 1) - 0.5) * 64,
    y: 70 + f * 196 + (azar(100 + f * 5 + c) - 0.5) * 56,
  });
  const cuad = (id) => {
    const f = Math.floor(id / 4), c = id % 4, dx = c >= 2 ? RIO : 0;
    return [vertice(f, c), vertice(f, c + 1), vertice(f + 1, c + 1), vertice(f + 1, c)]
      .map((p) => ({ x: p.x + dx, y: p.y }));
  };
  // Punto interior del cuadrilátero: u y v van de 0 a 1
  const punto = (q, u, v) => ({
    x: (q[0].x * (1 - u) + q[1].x * u) * (1 - v) + (q[3].x * (1 - u) + q[2].x * u) * v,
    y: (q[0].y * (1 - u) + q[1].y * u) * (1 - v) + (q[3].y * (1 - u) + q[2].y * u) * v,
  });
  const poli = (q, u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
    .map(([u, v]) => { const p = punto(q, u, v); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' ');
  const AREAS = {
    residencial: [0.05, 0.05, 0.485, 0.485],
    comercial: [0.515, 0.05, 0.95, 0.485],
    verde: [0.05, 0.515, 0.485, 0.95],
    industrial: [0.515, 0.515, 0.95, 0.95],
  };
  const SOLARES = [[0.27, 0.3], [0.73, 0.3], [0.27, 0.74], [0.73, 0.74]];
  return { cuad, punto, poli, AREAS, SOLARES, RIO, vertice };
})();

function htmlMapa() {
  const j = yo();
  const ev = eventoHoy();
  const barrios = ciudad.barrios.filter((b) => b.id >= 0 && b.id < 12);

  const puentes = [0, 1, 2].map((f) => {
    const a = MAPA.punto(MAPA.cuad(f * 4 + 1), 1, 0.5);
    const b = MAPA.punto(MAPA.cuad(f * 4 + 2), 0, 0.5);
    return `<line x1="${a.x - 4}" y1="${a.y}" x2="${b.x + 4}" y2="${b.y}" class="puente"/>`;
  }).join('');

  const dibujo = barrios.map((b) => {
    const q = MAPA.cuad(b.id);
    const mio = j && j.barrio === b.id;
    const n = vecinos(b).length;
    const zonas = Object.entries(MAPA.AREAS).map(([zona, [u0, v0, u1, v1]]) => {
      const edificios = edificiosDe(b).filter((e) => TIPOS[e.tipo] && TIPOS[e.tipo].zona === zona);
      const iconos = edificios.slice(0, 4).map((e, i) => {
        const [su, sv] = MAPA.SOLARES[i];
        const p = MAPA.punto(q, u0 + (u1 - u0) * su, v0 + (v1 - v0) * sv);
        return `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" class="icono">${TIPOS[e.tipo].icono}</text>`;
      }).join('');
      return `<polygon points="${MAPA.poli(q, u0, v0, u1, v1)}" fill="${ZONAS[zona].color}" class="zona"/>${iconos}`;
    }).join('');
    const centro = MAPA.punto(q, 0.5, 0.5);
    const arriba = MAPA.punto(q, 0.5, 0.0);
    const etiqueta = `${b.nombre}. ${b.alcalde ? `Alcalde: ${nombreDe(b.alcalde) || '—'}` : 'Sin adjudicar'}. ${n} vecinos.`;
    return `
      <g class="barrio ${mio ? 'mio' : ''}" data-accion="verBarrio" data-barrio="${b.id}" role="button" tabindex="0" aria-label="${esc(etiqueta)}">
        <title>${esc(etiqueta)}</title>
        <polygon points="${MAPA.poli(q, 0, 0, 1, 1)}" class="suelo"/>
        ${zonas}
        <polygon points="${MAPA.poli(q, 0.015, 0.015, 0.985, 0.985)}" class="borde" stroke="${esc(b.color)}"/>
        <text x="${centro.x.toFixed(1)}" y="${(centro.y - 3).toFixed(1)}" class="nombre">${esc(b.nombre)}</text>
        <text x="${centro.x.toFixed(1)}" y="${(centro.y + 13).toFixed(1)}" class="dato">${b.alcalde ? `👥 ${n}` : 'Libre'} · ${RECURSOS[b.especialidad] ? RECURSOS[b.especialidad].icono : ''}</text>
        ${mio ? `<text x="${arriba.x.toFixed(1)}" y="${(arriba.y + 4).toFixed(1)}" class="marca">📍</text>` : ''}
        ${ev.barrio === b.id ? `<text x="${(arriba.x + (mio ? 22 : 0)).toFixed(1)}" y="${(arriba.y + 4).toFixed(1)}" class="marca">${ev.icono}</text>` : ''}
      </g>`;
  }).join('');

  const bEvento = barrioPorId(ev.barrio);
  return `
    ${bEvento ? `<p class="evento">${ev.icono} <strong>Hoy, ${esc(ev.nombre.toLowerCase())} en ${esc(bEvento.nombre)}</strong>: ${esc(ev.efecto)}.</p>` : ''}
    <div class="mapa-marco">
      <svg class="mapa-ciudad" viewBox="0 0 1000 720" role="group" aria-label="Mapa de la ciudad">
        <rect width="1000" height="720" class="mar"/>
        <text x="${70 + 2 * 200 + MAPA.RIO / 2}" y="24" class="rotulo-agua">Río Grande</text>
        <text x="500" y="708" class="rotulo-agua">Mar del Sur</text>
        ${puentes}
        ${dibujo}
      </svg>
    </div>
    <ul class="leyenda">
      ${Object.values(ZONAS).map((z) => `<li><i style="background:${z.color}"></i>${esc(z.nombre)}</li>`).join('')}
      <li>📍 Tu barrio</li>
      ${Object.values(RECURSOS).map((r) => `<li>${r.icono} Produce ${r.nombre.toLowerCase()}</li>`).join('')}
    </ul>`;
}

// ---------- Pantallas ----------
function htmlCabecera() {
  const j = yo();
  if (!usuario) return '';
  if (!j) return '<button data-accion="salir" class="plano">Salir</button>';
  const f = felicidadAhora(j);
  return `
    <span class="chip">👤 ${esc(j.nombre)} · Nv ${nivel(j)}</span>
    <span class="chip" title="Dinero en mano">💰 ${dinero(j.dinero)}</span>
    <span class="chip" title="Energía">⚡ ${energiaAhora(j)}/${energiaMax(j)}</span>
    <span class="chip" title="Felicidad">${f >= 70 ? '😄' : f < 30 ? '😞' : '🙂'} ${f}</span>
    <button data-accion="salir" class="plano">Salir</button>`;
}

function htmlPestanas() {
  if (!yo()) return '';
  const pestana = (pagina, texto) =>
    `<button data-accion="ir" data-pagina="${pagina}" class="${vista.pagina === pagina && (pagina !== 'barrio' || vista.barrio === yo().barrio) ? 'activa' : ''}">${texto}</button>`;
  return `<nav class="pestanas">
    ${pestana('mapa', '🗺️ Ciudad')}${pestana('barrio', '🏘️ Mi barrio')}${pestana('mercado', '⚖️ Mercado')}
    ${pestana('banco', '🏦 Banco')}${pestana('ranking', '🏆 Ranking')}
  </nav>`;
}

function htmlAcceso() {
  const libres = barriosLibres().length;
  return `
    <section class="intro">
      <p>Regístrate y recibe tu barrio. Vive, trabaja, comercia y haz crecer su economía.</p>
      <p class="nota">${libres === 0
        ? 'Todos los barrios tienen alcalde: al registrarte elegirás a cuál unirte.'
        : `Quedan <strong>${libres}</strong> de ${ciudad.barrios.length} barrios por adjudicar.`}</p>
    </section>
    <div class="acceso">
      <form data-form="crearCuenta" class="tarjeta">
        <h2>Registrarse</h2>
        <label>Email <input name="email" type="email" required autocomplete="email"></label>
        <label>Contraseña <input name="clave" type="password" minlength="6" required autocomplete="new-password"></label>
        <button>Crear cuenta</button>
      </form>
      <form data-form="entrar" class="tarjeta">
        <h2>Entrar</h2>
        <label>Email <input name="email" type="email" required autocomplete="email"></label>
        <label>Contraseña <input name="clave" type="password" required autocomplete="current-password"></label>
        <button>Entrar</button>
      </form>
    </div>
    <h2 class="titulo-seccion">La ciudad</h2>
    ${htmlMapa()}`;
}

// Cuenta creada pero todavía sin personaje en la ciudad
function htmlCrearPersonaje() {
  const llena = barriosLibres().length === 0;
  return `
    <div class="acceso">
      <form data-form="registrar" class="tarjeta">
        <h2>Crea tu personaje</h2>
        <p class="nota">${llena
          ? 'Todos los barrios tienen alcalde: elige a cuál quieres unirte.'
          : 'Se te adjudicará un barrio libre y serás su alcalde.'}</p>
        <label>Nombre en el juego <input name="nombre" minlength="3" maxlength="16" required></label>
        ${llena ? `<label>Barrio
          <select name="barrio">${ciudad.barrios.map((b) =>
            `<option value="${b.id}">${esc(b.nombre)} (${vecinos(b).length} vecinos)</option>`).join('')}
          </select></label>` : ''}
        <button>Entrar en la ciudad</button>
      </form>
    </div>
    <h2 class="titulo-seccion">La ciudad</h2>
    ${htmlMapa()}`;
}

function htmlEdificio(e, b, esMio) {
  const j = yo();
  const t = TIPOS[e.tipo];
  const cabeza = `<h4>${t.icono} ${esc(e.nombre)}</h4>`;

  if (e.tipo === 'vivienda') {
    const inquilinos = ciudad.jugadores.filter((x) => x.casa === e.id);
    const vivoAqui = esMio && j.casa === e.id;
    return `<article class="tarjeta edificio">${cabeza}
      <p>Alquiler: ${dinero(e.alquiler)}/día · ${inquilinos.length}/${e.capacidad} pisos</p>
      <p class="nota">${inquilinos.length ? `Viven aquí: ${inquilinos.map((x) => esc(x.nombre)).join(', ')}` : 'Aún no vive nadie.'}</p>
      ${esMio ? (vivoAqui
        ? '<button data-accion="dejarCasa" class="plano">Dejar el piso</button>'
        : `<button data-accion="alquilar" data-id="${e.id}">Alquilar piso</button>`) : ''}
    </article>`;
  }

  if (e.tipo === 'tienda') {
    return `<article class="tarjeta edificio">${cabeza}
      <ul class="productos">
        ${ciudad.productos.map((p) => {
          const agotado = (b[p.recurso] ?? 0) < p.cantidad;
          const precio = precioProducto(p, b);
          const efecto = [p.energia ? `+${p.energia} ⚡` : '', p.felicidad ? `+${p.felicidad} 😊` : ''].filter(Boolean).join(' ');
          const caro = precio > p.precio ? ' <small class="caro">escasea</small>' : '';
          return `<li><span>${esc(p.nombre)} <small>${efecto}</small>${caro}</span>
            ${agotado ? '<span class="nota">Agotado</span>'
              : esMio ? `<button data-accion="comprar" data-producto="${p.id}">${dinero(precio)}</button>`
              : `<span>${dinero(precio)}</span>`}</li>`;
        }).join('')}
      </ul>
    </article>`;
  }

  if (e.tipo === 'bar') {
    return `<article class="tarjeta edificio">${cabeza}
      <p>Una ronda con los vecinos: +25 😊</p>
      ${esMio ? `<button data-accion="ocio" data-id="${e.id}">Tomar algo (${dinero(12)})</button>` : ''}
    </article>`;
  }
  if (e.tipo === 'parque') {
    return `<article class="tarjeta edificio">${cabeza}
      <p>Un paseo al aire libre: +10 😊</p>
      ${esMio ? `<button data-accion="ocio" data-id="${e.id}">Pasear (−5 ⚡)</button>` : ''}
    </article>`;
  }
  if (e.tipo === 'escuela') {
    return `<article class="tarjeta edificio">${cabeza}
      <p>Sube de nivel más rápido: +25 de experiencia por clase.</p>
      ${esMio ? `<button data-accion="estudiar">Estudiar (${dinero(15)}, −20 ⚡)</button>` : ''}
    </article>`;
  }

  // Lugares de trabajo
  const empleados = ciudad.jugadores.filter((x) => x.trabajo === e.id);
  const trabajoAqui = esMio && j.trabajo === e.id;
  let produce = 'No produce recursos, pero paga mejor. Requiere nivel 3.';
  if (t.produce) {
    const mult = (b.especialidad === t.produce ? 1.5 : 1) * (eventoEn(b, 'cosecha') ? 2 : 1);
    produce = `Cada turno: +${Math.round(t.base * mult)} ${RECURSOS[t.produce].icono}`
      + (e.tipo === 'taller' ? ' (gasta 2 🧱)' : '')
      + (b.especialidad === t.produce ? ' · especialidad del barrio' : '');
  }
  return `<article class="tarjeta edificio">${cabeza}
    <p>${esc(e.puesto)} · ${esMio ? `cobrarías ${dinero(salarioEstimado(e, j, b))}` : `${dinero(e.salario)} base`} por turno · ${empleados.length}/${e.plazas} plazas</p>
    <p class="nota">${produce}</p>
    <p class="nota">${empleados.length ? `Plantilla: ${empleados.map((x) => esc(x.nombre)).join(', ')}` : 'Sin empleados todavía.'}</p>
    ${esMio ? (trabajoAqui
      ? `<div class="fila"><button data-accion="trabajar">Trabajar un turno (−${CFG.energiaPorTurno} ⚡)</button>
         <button data-accion="dimitir" class="plano">Dimitir</button></div>`
      : `<button data-accion="contratar" data-id="${e.id}">Pedir el puesto</button>`) : ''}
  </article>`;
}

function htmlZona(clave, b, esMio, soyAlcalde) {
  const z = ZONAS[clave];
  const edificios = edificiosDe(b).filter((e) => TIPOS[e.tipo] && TIPOS[e.tipo].zona === clave);
  const libres = Math.max(0, z.solares - edificios.length);
  const opciones = Object.entries(TIPOS).filter(([, t]) => t.zona === clave);
  const solar = libres ? `
    <article class="tarjeta solar">
      <h4>🚧 ${libres} ${libres === 1 ? 'solar libre' : 'solares libres'}</h4>
      ${soyAlcalde ? `<div class="fila">${opciones.map(([tipo, t]) =>
        `<button data-accion="construir" data-tipo="${tipo}" class="plano">${t.icono} ${t.nombre}<small>${dinero(t.coste)} + ${t.mat} 🧱</small></button>`).join('')}</div>`
        : '<p class="nota">El alcalde puede construir aquí.</p>'}
    </article>` : '';
  return `
    <section class="zona-barrio" style="--zona:${z.color}">
      <h3>${esc(z.nombre)} <small>${edificios.length}/${z.solares} solares</small></h3>
      <div class="rejilla">${edificios.map((e) => htmlEdificio(e, b, esMio)).join('')}${solar}</div>
    </section>`;
}

function htmlBarrio(b) {
  const j = yo();
  const esMio = !!j && j.barrio === b.id;
  const soyAlcalde = esMio && b.alcalde === j.id;
  const ev = eventoHoy();
  const registro = ciudad.registro.filter((r) => r.barrio === b.id).slice(0, 20);
  const mensajes = ciudad.mensajes.filter((m) => m.barrio === b.id).slice(0, 30).reverse();
  const gente = vecinos(b).sort((a, c) => (c.xp || 0) - (a.xp || 0));
  const esp = RECURSOS[b.especialidad];
  return `
    <section class="cabecera-barrio" style="--color:${esc(b.color)}">
      <h2>${esc(b.nombre)}</h2>
      <div class="datos">
        <span>Alcalde: <strong>${b.alcalde ? esc(nombreDe(b.alcalde) || '—') : '—'}</strong></span>
        <span>Fondos: <strong>${dinero(b.fondos)}</strong></span>
        <span>Impuestos: <strong>${b.impuesto}%</strong></span>
        <span>Vecinos: <strong>${gente.length}</strong></span>
        ${esp ? `<span>Especialidad: <strong>${esp.icono} ${esp.nombre}</strong></span>` : ''}
      </div>
    </section>
    <div class="almacen">
      <strong>Almacén del barrio</strong>
      ${Object.entries(RECURSOS).map(([k, r]) => `<span class="chip">${r.icono} ${r.nombre}: ${b[k] ?? 0}</span>`).join('')}
    </div>
    ${ev.barrio === b.id ? `<p class="evento">${ev.icono} <strong>Hoy hay ${esc(ev.nombre.toLowerCase())}</strong>: ${esc(ev.efecto)}.</p>` : ''}
    ${!esMio && j ? `<p class="nota visita">Estás de visita: solo puedes vivir, trabajar y comprar en tu propio barrio.
      ${barrioPorId(j.barrio).alcalde === j.id ? '' : `<button data-accion="mudarse" data-barrio="${b.id}" class="plano">Mudarme aquí (${dinero(CFG.mudanza)})</button>`}</p>` : ''}
    ${soyAlcalde ? `
      <section class="tarjeta alcaldia">
        <h3>🏛️ Alcaldía</h3>
        <p class="nota">Construye en los solares libres de cada zona (cuesta fondos y materiales) y comercia con el excedente en el Mercado.</p>
        <form data-form="impuesto" class="fila">
          <label>Impuesto sobre salarios (0–${CFG.impuestoMax}%)
            <input name="valor" type="number" min="0" max="${CFG.impuestoMax}" value="${b.impuesto}"></label>
          <button>Aplicar</button>
        </form>
      </section>` : ''}
    ${['residencial', 'comercial', 'industrial', 'verde'].map((z) => htmlZona(z, b, esMio, soyAlcalde)).join('')}
    <div class="dos-columnas">
      <section>
        <h3 class="titulo-seccion">💬 Chat del barrio</h3>
        <ul class="chat">
          ${mensajes.length ? mensajes.map((m) =>
            `<li><strong>${esc(m.nombre)}</strong> ${esc(m.texto)}</li>`).join('')
            : '<li class="nota">Nadie ha dicho nada todavía.</li>'}
        </ul>
        ${esMio ? `<form data-form="decir" class="fila chat-form">
          <input name="texto" maxlength="200" required placeholder="Escribe a tus vecinos…" aria-label="Mensaje" autocomplete="off">
          <button>Enviar</button></form>` : ''}
      </section>
      <section>
        <h3 class="titulo-seccion">📰 Vida del barrio</h3>
        <ul class="registro">
          ${registro.length ? registro.map((r) =>
            `<li><time>${new Date(r.t).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time> ${esc(r.texto)}</li>`).join('')
            : '<li>Todavía no ha pasado nada.</li>'}
        </ul>
      </section>
    </div>
    <h3 class="titulo-seccion">👥 Vecinos</h3>
    <ul class="vecinos">
      ${gente.length ? gente.map((x) => `<li class="chip">${b.alcalde === x.id ? '🏛️ ' : ''}${esc(x.nombre)} · Nv ${nivel(x)}</li>`).join('')
        : '<li class="nota">Este barrio aún no tiene vecinos.</li>'}
    </ul>`;
}

function htmlMercado() {
  const j = yo();
  const b = barrioPorId(j.barrio);
  const soyAlcalde = b.alcalde === j.id;
  return `
    <h2 class="titulo-seccion">⚖️ Mercado central</h2>
    <p class="nota">Aquí los barrios compran lo que les falta y venden lo que les sobra. El precio sube cuando el mercado tiene pocas existencias y baja cuando sobran.
      ${soyAlcalde ? `Operas con los fondos de ${esc(b.nombre)}: <strong>${dinero(b.fondos)}</strong>.` : 'Solo el alcalde de cada barrio puede comprar y vender.'}</p>
    <div class="rejilla">
      ${ciudad.mercado.map((m) => {
        const r = RECURSOS[m.recurso] || { icono: '', nombre: m.recurso };
        const precio = precioMercado(m);
        const tendencia = precio > m.base ? '📈 caro' : precio < m.base ? '📉 barato' : '➡️ normal';
        return `<article class="tarjeta">
          <h3>${r.icono} ${esc(r.nombre)}</h3>
          <p class="precio">${dinero(precio)} <small>por unidad · ${tendencia}</small></p>
          <p class="nota">Existencias del mercado: ${m.stock} · Tu barrio tiene ${b[m.recurso] ?? 0}</p>
          ${soyAlcalde ? `<form data-form="comerciar" data-recurso="${esc(m.recurso)}" class="fila">
            <label>Cantidad <input name="cantidad" type="number" min="1" max="50" value="5" required></label>
            <button name="op" value="comprar">Comprar</button>
            <button name="op" value="vender" class="plano">Vender</button>
          </form>` : ''}
        </article>`;
      }).join('')}
    </div>
    <h3 class="titulo-seccion">Almacenes de los barrios</h3>
    <div class="tabla-marco"><table>
      <thead><tr><th>Barrio</th><th>Especialidad</th><th>🌾</th><th>🧱</th><th>📦</th></tr></thead>
      <tbody>${ciudad.barrios.map((x) => `<tr class="${x.id === b.id ? 'mio' : ''}">
        <td>${esc(x.nombre)}</td><td>${RECURSOS[x.especialidad] ? RECURSOS[x.especialidad].nombre : ''}</td>
        <td>${x.alimentos ?? 0}</td><td>${x.materiales ?? 0}</td><td>${x.bienes ?? 0}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

function htmlBanco() {
  const j = yo();
  const interes = Math.min(50, Math.floor((j.banco || 0) * 2 / 100));
  return `
    <h2 class="titulo-seccion">🏦 Banco de la ciudad</h2>
    <div class="rejilla">
      <article class="tarjeta">
        <h3>Tu cuenta</h3>
        <p class="precio">${dinero(j.banco || 0)} <small>ahorrados</small></p>
        <p class="nota">Interés del 2 % al día (máximo ${dinero(50)} diarios). Mañana ganarás ${dinero(interes)}. En mano tienes ${dinero(j.dinero)}.</p>
        <form data-form="depositar" class="fila">
          <label>Cantidad <input name="cantidad" type="number" min="1" required></label>
          <button>Ingresar</button>
        </form>
        <form data-form="retirar" class="fila">
          <label>Cantidad <input name="cantidad" type="number" min="1" required></label>
          <button class="plano">Retirar</button>
        </form>
      </article>
      <article class="tarjeta">
        <h3>Enviar dinero</h3>
        <p class="nota">Paga a otro jugador por lo que acordéis: un favor, una venta, una deuda…</p>
        <form data-form="pagar" class="columna">
          <label>Jugador <input name="nombre" list="lista-jugadores" required autocomplete="off"></label>
          <datalist id="lista-jugadores">${ciudad.jugadores.filter((x) => x.id !== j.id).map((x) => `<option value="${esc(x.nombre)}">`).join('')}</datalist>
          <label>Cantidad <input name="cantidad" type="number" min="1" required></label>
          <button>Enviar</button>
        </form>
      </article>
    </div>`;
}

function htmlRanking() {
  const j = yo();
  const barrios = ciudad.barrios.map((b) => ({ b, p: prosperidad(b) })).sort((a, c) => c.p - a.p);
  const jugadores = ciudad.jugadores
    .map((x) => ({ x, p: x.dinero + (x.banco || 0) })).sort((a, c) => c.p - a.p).slice(0, 20);
  const medalla = (i) => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
  return `
    <h2 class="titulo-seccion">🏆 Barrios más prósperos</h2>
    <p class="nota">La prosperidad suma los fondos, el valor del almacén, los edificios y los vecinos.</p>
    <div class="tabla-marco"><table>
      <thead><tr><th></th><th>Barrio</th><th>Alcalde</th><th>Vecinos</th><th>Edificios</th><th>Prosperidad</th></tr></thead>
      <tbody>${barrios.map(({ b, p }, i) => `<tr class="${j && j.barrio === b.id ? 'mio' : ''}">
        <td>${medalla(i)}</td><td>${esc(b.nombre)}</td><td>${b.alcalde ? esc(nombreDe(b.alcalde) || '—') : '—'}</td>
        <td>${vecinos(b).length}</td><td>${edificiosDe(b).length}</td><td>${p}</td></tr>`).join('')}</tbody>
    </table></div>
    <h2 class="titulo-seccion">💰 Jugadores más ricos</h2>
    <div class="tabla-marco"><table>
      <thead><tr><th></th><th>Jugador</th><th>Barrio</th><th>Nivel</th><th>Patrimonio</th></tr></thead>
      <tbody>${jugadores.map(({ x, p }, i) => `<tr class="${j && j.id === x.id ? 'mio' : ''}">
        <td>${medalla(i)}</td><td>${esc(x.nombre)}</td><td>${esc((barrioPorId(x.barrio) || {}).nombre || '')}</td>
        <td>${nivel(x)}</td><td>${dinero(p)}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

function pintar() {
  // Recordar lo que se esté escribiendo para no perderlo al repintar
  const activo = document.activeElement;
  const foco = activo && activo.name && activo.form && activo.form.dataset.form
    ? { form: activo.form.dataset.form, recurso: activo.form.dataset.recurso, name: activo.name, value: activo.value }
    : null;

  $('#estado-jugador').innerHTML = htmlCabecera();
  const j = yo();
  let html;
  if (errorCarga) html = `<p class="nota">No se pudo cargar la ciudad: ${esc(errorCarga)}</p>`;
  else if (!usuario) html = vista.pagina === 'barrio' && barrioPorId(vista.barrio)
    ? `<nav class="pestanas"><button data-accion="ir" data-pagina="mapa">← Volver</button></nav>${htmlBarrio(barrioPorId(vista.barrio))}`
    : htmlAcceso();
  else if (!j) html = htmlCrearPersonaje();
  else {
    const b = vista.pagina === 'barrio' ? barrioPorId(vista.barrio) : null;
    html = htmlPestanas() + (
      b ? htmlBarrio(b)
      : vista.pagina === 'mercado' ? htmlMercado()
      : vista.pagina === 'banco' ? htmlBanco()
      : vista.pagina === 'ranking' ? htmlRanking()
      : htmlMapa());
  }
  $('#app').innerHTML = html;

  if (foco) {
    const sel = `[data-form="${foco.form}"]${foco.recurso ? `[data-recurso="${foco.recurso}"]` : ''} [name="${foco.name}"]`;
    const campo = document.querySelector(sel);
    if (campo && campo.tagName === 'INPUT') { campo.value = foco.value; campo.focus(); }
  }
  const chat = $('.chat');
  if (chat) chat.scrollTop = chat.scrollHeight;
}

let ocupado = false;
async function ejecutar(nombre, a, b, ev) {
  if (!acciones[nombre] || ocupado) return;
  if (SOLO_VISTA.includes(nombre)) { acciones[nombre](a, b); pintar(); window.scrollTo(0, 0); return; }
  ocupado = true;
  try {
    await acciones[nombre](a, b, ev);
  } catch (e) {
    // Si algo falla, se deja la pantalla como está (no se borra lo escrito)
    avisar(mensajeError(e));
    ocupado = false;
    return;
  }
  await cargar();
  if (yo() && ['crearCuenta', 'entrar'].includes(nombre)) vista = { pagina: 'barrio', barrio: yo().barrio };
  if (nombre === 'mudarse' && yo()) vista = { pagina: 'barrio', barrio: yo().barrio };
  ocupado = false;
  pintar();
}

// ---------- Tiempo real ----------
let recargaTimer;
function recargarPronto() {
  clearTimeout(recargaTimer);
  recargaTimer = setTimeout(async () => {
    if (ocupado) return recargarPronto();
    await cargar();
    if (!ocupado) pintar();
  }, 400);
}

// ---------- Arranque ----------
document.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-accion]');
  if (btn) ejecutar(btn.dataset.accion, null, btn.dataset);
});
document.addEventListener('keydown', (ev) => {
  // Los barrios del mapa se pueden abrir con el teclado
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('g[data-accion]')) {
    ev.preventDefault();
    ejecutar(ev.target.dataset.accion, null, ev.target.dataset);
  }
});
document.addEventListener('submit', (ev) => {
  const form = ev.target.closest('[data-form]');
  if (!form) return;
  ev.preventDefault();
  ejecutar(form.dataset.form, form, null, ev);
});

(async function iniciar() {
  const { data } = await sb.auth.getSession();
  usuario = data.session ? data.session.user : null;
  await cargar();
  if (yo()) {
    // Pone al día alquileres, energía, felicidad e intereses tras el tiempo sin jugar
    try { await rpc('actualizar'); await cargar(); } catch (e) { /* se reintentará al actuar */ }
    vista = { pagina: 'barrio', barrio: yo().barrio };
  }
  pintar();

  sb.channel('ciudad')
    .on('postgres_changes', { event: '*', schema: 'public' }, recargarPronto)
    .subscribe();

  // La energía sube sola: refrescar la cabecera de vez en cuando
  setInterval(() => { $('#estado-jugador').innerHTML = htmlCabecera(); }, 5000);
})();
