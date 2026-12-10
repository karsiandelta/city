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
  formaMax: 20,
  licenciaTienda: 250,
  nivelTienda: 2,
  trastiendaMax: 200,
  rasca: 10,
};

const RECURSOS = {
  alimentos: { icono: '🌾', nombre: 'Alimentos' },
  materiales: { icono: '🧱', nombre: 'Materiales' },
  bienes: { icono: '📦', nombre: 'Bienes' },
};

// Tipos de edificio: zona, coste de construcción (fondos + materiales), el
// puesto de trabajo que ofrecen y la actividad que se puede hacer en ellos.
const TIPOS = {
  vivienda: { zona: 'residencial', icono: '🏠', nombre: 'Viviendas', coste: 300, mat: 10 },
  tienda: { zona: 'comercial', icono: '🛒', nombre: 'Mercado', coste: 400, mat: 10 },
  bar: { zona: 'comercial', icono: '🍻', nombre: 'Bar', coste: 350, mat: 10,
    actividad: { texto: 'Una ronda con los vecinos', efecto: '+25 😊', boton: 'Tomar algo', precio: 12 } },
  cine: { zona: 'comercial', icono: '🎬', nombre: 'Cine', coste: 550, mat: 14,
    actividad: { texto: 'Sesión de tarde con palomitas', efecto: '+35 😊', boton: 'Ver una película', precio: 20 } },
  gimnasio: { zona: 'comercial', icono: '🏋️', nombre: 'Gimnasio', coste: 500, mat: 12, nivel: 2,
    actividad: { texto: 'Cada sesión sube 1 punto tu energía máxima (hasta +20)', efecto: '+8 😊 · +1 💪', boton: 'Entrenar', precio: 10, energia: 20 } },
  granja: { zona: 'industrial', icono: '🚜', nombre: 'Granja', coste: 400, mat: 8, produce: 'alimentos', base: 4 },
  fabrica: { zona: 'industrial', icono: '🏭', nombre: 'Fábrica', coste: 500, mat: 10, produce: 'materiales', base: 3 },
  taller: { zona: 'industrial', icono: '🔧', nombre: 'Taller', coste: 500, mat: 12, produce: 'bienes', base: 2 },
  oficina: { zona: 'industrial', icono: '🏢', nombre: 'Oficina', coste: 800, mat: 20, nivel: 3 },
  parque: { zona: 'verde', icono: '🌳', nombre: 'Parque', coste: 200, mat: 5,
    actividad: { texto: 'Un paseo al aire libre', efecto: '+10 😊', boton: 'Pasear', energia: 5 } },
  escuela: { zona: 'verde', icono: '🎓', nombre: 'Escuela', coste: 600, mat: 15, nivel: 4,
    actividad: { texto: 'Una clase para subir de nivel antes', efecto: '+25 ⭐', boton: 'Estudiar', precio: 15, energia: 20, accion: 'estudiar' } },
  biblioteca: { zona: 'verde', icono: '📚', nombre: 'Biblioteca', coste: 450, mat: 12, nivel: 2,
    actividad: { texto: 'Leer un rato no cuesta dinero', efecto: '+12 ⭐', boton: 'Leer', energia: 10 } },
  clinica: { zona: 'verde', icono: '🏥', nombre: 'Clínica', coste: 900, mat: 22, nivel: 5,
    actividad: { texto: 'Una revisión te deja como nuevo', efecto: '⚡ al máximo', boton: 'Pedir revisión', precio: 30 } },
};

const ZONAS = {
  residencial: { nombre: 'Zona residencial', solares: 4, color: '#f3dcae' },
  comercial: { nombre: 'Zona comercial', solares: 6, color: '#f5bfa6' },
  industrial: { nombre: 'Zona industrial', solares: 5, color: '#cbc7d3' },
  verde: { nombre: 'Zona verde y servicios', solares: 4, color: '#b8dc9e' },
};

const EVENTOS = {
  fiesta: { icono: '🎉', nombre: 'Fiesta mayor', efecto: 'salarios +50 %' },
  mercadillo: { icono: '🏷️', nombre: 'Mercadillo', efecto: 'precios de la tienda municipal −30 %' },
  cosecha: { icono: '✨', nombre: 'Racha productiva', efecto: 'producción ×2' },
  feria: { icono: '🎡', nombre: 'Feria', efecto: 'el ocio da el doble de felicidad' },
};

// Encargos sueltos: misma tabla que public.encargo() en la base de datos
const ENCARGOS = {
  perros: { icono: '🐕', nombre: 'Pasear perros', energia: 10, paga: 7, extra: '+5 😊' },
  reparto: { icono: '🛵', nombre: 'Repartir paquetes', energia: 15, paga: 14 },
  pesca: { icono: '🎣', nombre: 'Pescar en el río', energia: 20, paga: 8, extra: '+3 🌾 al barrio' },
  chatarra: { icono: '♻️', nombre: 'Recoger chatarra', energia: 20, paga: 9, extra: '+2 🧱 al barrio' },
  clases: { icono: '📝', nombre: 'Clases particulares', energia: 20, paga: 28, nivel: 3 },
};

const ICONO_PRODUCTO = { 1: '🥖', 2: '☕', 3: '🍲', 4: '👕', 5: '🛋️', 6: '🍦', 7: '🍕', 8: '🎂', 9: '📖', 10: '🧸', 11: '👟', 12: '🎮' };
const ICONOS_TIENDA = ['🏪', '🥖', '☕', '🍕', '🍦', '🎂', '👗', '👟', '📚', '🎮', '🧸', '🎁'];

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let ciudad = { barrios: [], edificios: [], jugadores: [], productos: [], registro: [], mercado: [], mensajes: [], tiendas: [], ofertas: [] };
let usuario = null;                              // cuenta con sesión iniciada (o null)
// pagina: mapa | barrio | vida | tiendas | mercado | ranking
let vista = { pagina: 'mapa', barrio: null, seccion: 'lugares' };
let errorCarga = null;
let dbVieja = false;                             // falta ejecutar la última versión de schema.sql

// ---------- Utilidades ----------
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const dinero = (n) => `${Math.floor(n)} ¤`;
const AVISO_DB = 'La base de datos no está actualizada: hay que ejecutar de nuevo el script schema.sql en Supabase.';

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
  if (/Could not find the function|schema cache/i.test(m)) return AVISO_DB;
  return m;
}

// ---------- Consultas ----------
const yo = () => (usuario ? ciudad.jugadores.find((j) => j.id === usuario.id) : null) || null;
const barrioPorId = (id) => ciudad.barrios.find((b) => b.id === id);
const nombreDe = (id) => (ciudad.jugadores.find((j) => j.id === id) || {}).nombre;
const vecinos = (b) => ciudad.jugadores.filter((j) => j.barrio === b.id);
const edificiosDe = (b) => ciudad.edificios.filter((e) => e.barrio === b.id);
const tiendasDe = (b) => ciudad.tiendas.filter((t) => t.barrio === b.id);
const miTienda = () => (yo() ? ciudad.tiendas.find((t) => t.dueno === yo().id) : null) || null;
const ofertasDe = (t) => ciudad.ofertas.filter((o) => o.tienda === t.id);
const productoPorId = (id) => ciudad.productos.find((p) => p.id === id);
const barriosLibres = () => ciudad.barrios.filter((b) => !b.alcalde);
const energiaMax = (j) => (j.casa ? CFG.energiaConCasa : CFG.energiaSinCasa) + (j.forma || 0);
const nivel = (j) => Math.min(10, 1 + Math.floor((j.xp || 0) / 100));
const esBasico = (p) => (p.basico === undefined ? p.id <= 5 : p.basico);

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
const precioRecurso = (recurso) => { const m = ciudad.mercado.find((x) => x.recurso === recurso); return m ? precioMercado(m) : 0; };

function prosperidad(b) {
  const valorStock = ciudad.mercado.reduce((s, m) => s + (b[m.recurso] || 0) * m.base, 0);
  return b.fondos + valorStock + edificiosDe(b).length * 300 + vecinos(b).length * 100 + tiendasDe(b).length * 150;
}

function salarioEstimado(e, j, b) {
  const turnos = j.trabajo === e.id ? Math.min(25, j.turnos || 0) : 0;
  let mult = (1 + 0.1 * (nivel(j) - 1)) * (1 + turnos / 100);
  const f = felicidadAhora(j);
  if (f >= 70) mult *= 1.2; else if (f < 30) mult *= 0.8;
  if (eventoEn(b, 'fiesta')) mult *= 1.5;
  const bruto = Math.round(e.salario * mult);
  return bruto - Math.round(bruto * b.impuesto / 100);
}
const rango = (turnos) => (turnos >= 25 ? 'Maestro' : turnos >= 15 ? 'Veterano' : turnos >= 5 ? 'Con oficio' : 'Novato');

function efectoProducto(p) {
  return [p.energia ? `+${p.energia} ⚡` : '', p.felicidad ? `+${p.felicidad} 😊` : '', p.xp ? `+${p.xp} ⭐` : '']
    .filter(Boolean).join(' ');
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
      ? AVISO_DB : mensajeError(fallo.error);
    return;
  }
  errorCarga = null;
  const [barrios, edificios, jugadores, productos, registro, mercado, mensajes] = tablas.map((r) => r.data);

  // Las tiendas de los jugadores llegaron en la versión 3 de la base de datos:
  // si aún no existen, el resto del juego sigue funcionando.
  const [rt, ro] = await Promise.all([
    sb.from('tiendas').select('*').order('creado'),
    sb.from('ofertas').select('*'),
  ]);
  dbVieja = !!(rt.error || ro.error);
  ciudad = { barrios, edificios, jugadores, productos, registro, mercado, mensajes,
    tiendas: dbVieja ? [] : rt.data, ofertas: dbVieja ? [] : ro.data };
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
    vista = { pagina: 'mapa', barrio: null, seccion: 'lugares' };
  },

  async registrar(form) {
    const args = { p_nombre: form.nombre.value.trim() };
    if (form.barrio) args.p_barrio = Number(form.barrio.value);
    await rpc('registrar', args);
    await cargar();
    const j = yo();
    if (!j) return;
    const b = barrioPorId(j.barrio);
    vista = { pagina: 'barrio', barrio: b.id, seccion: 'lugares' };
    avisar(b.alcalde === j.id ? `Se te ha adjudicado ${b.nombre}. ¡Eres su alcalde!` : `Bienvenido a ${b.nombre}.`);
  },

  ir(_, d) { vista = { pagina: d.pagina, barrio: d.pagina === 'barrio' && yo() ? yo().barrio : null, seccion: 'lugares' }; },
  verBarrio(_, d) { vista = { pagina: 'barrio', barrio: Number(d.barrio), seccion: 'lugares' }; },
  seccion(_, d) { vista.seccion = d.seccion; },

  alquilar: (_, d) => rpc('alquilar', { p_edificio: d.id }),
  dejarCasa: () => rpc('dejar_casa'),
  async mudarse(_, d) {
    await rpc('mudarse', { p_barrio: Number(d.barrio) });
    avisar('¡Mudanza hecha! Busca casa y trabajo en tu nuevo barrio.');
  },
  async contratar(_, d) { await rpc('contratar', { p_edificio: d.id }); avisar('¡Puesto conseguido! Ya puedes trabajar tu primer turno.'); },
  dimitir: () => rpc('dimitir'),
  async trabajar() {
    const cobrado = await rpc('trabajar');
    avisar(`Turno hecho: +${dinero(cobrado)} y +10 de experiencia.`);
  },
  async estudiar() { await rpc('estudiar'); avisar('Clase terminada: +25 de experiencia.'); },
  async comprar(_, d) {
    await rpc('comprar', { p_producto: Number(d.producto) });
    avisar(`Comprado: ${productoPorId(Number(d.producto)).nombre}.`);
  },
  async ocio(_, d) {
    await rpc('ocio', { p_edificio: d.id });
    const e = ciudad.edificios.find((x) => x.id === d.id);
    const a = e && TIPOS[e.tipo] && TIPOS[e.tipo].actividad;
    if (a) avisar(`${a.boton}: ${a.efecto}.`);
  },
  async encargo(_, d) {
    const cobrado = await rpc('encargo', { p_tipo: d.tipo });
    avisar(`${ENCARGOS[d.tipo].nombre}: +${dinero(cobrado)}.`);
  },
  async rasca() {
    const premio = await rpc('rasca');
    avisar(premio >= 250 ? `🎉 ¡PREMIO GORDO! Ganas ${dinero(premio)}.`
      : premio > CFG.rasca ? `🍀 ¡Premio! Ganas ${dinero(premio)}.`
      : premio > 0 ? 'Recuperas lo que costó el boleto.' : 'No ha habido suerte esta vez.');
  },
  construir: (_, d) => rpc('construir', { p_tipo: d.tipo }),
  impuesto: (form) => rpc('fijar_impuesto', { p_valor: entero(form.valor.value) }),

  async comerciar(form, _, ev) {
    const vender = ev && ev.submitter && ev.submitter.value === 'vender';
    const n = Math.abs(entero(form.cantidad.value));
    const total = await rpc('comerciar', { p_recurso: form.dataset.clave, p_cantidad: vender ? -n : n });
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

  // Tiendas de los jugadores
  async abrirTienda(form) {
    await rpc('abrir_tienda', { p_nombre: form.nombre.value.trim(), p_icono: form.icono.value });
    avisar('¡Tienda abierta! Compra género y pon precios para empezar a vender.');
  },
  async cerrarTienda() {
    if (!confirm('¿Cerrar tu tienda? Se perderá el género que quede.')) throw new Error('La tienda sigue abierta.');
    await rpc('cerrar_tienda');
    avisar('Has cerrado tu tienda.');
  },
  async abastecer(form) {
    const total = await rpc('abastecer', { p_recurso: form.dataset.clave, p_cantidad: entero(form.cantidad.value) });
    avisar(`Género comprado por ${dinero(total)}.`);
  },
  async ofertar(form, _, ev) {
    const retirar = ev && ev.submitter && ev.submitter.value === 'retirar';
    await rpc('ofertar', { p_producto: Number(form.dataset.clave), p_precio: retirar ? 0 : entero(form.precio.value) });
    avisar(retirar ? 'Producto retirado del escaparate.' : 'Precio puesto: ya está a la venta.');
  },
  async comprarEn(_, d) {
    await rpc('comprar_en', { p_tienda: d.tienda, p_producto: Number(d.producto) });
    avisar(`Comprado: ${productoPorId(Number(d.producto)).nombre}.`);
  },
};
const SOLO_VISTA = ['ir', 'verBarrio', 'seccion'];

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
  const SOLARES = [[0.2, 0.3], [0.5, 0.3], [0.8, 0.3], [0.2, 0.74], [0.5, 0.74], [0.8, 0.74]];
  return { cuad, punto, poli, AREAS, SOLARES, RIO, vertice };
})();

function htmlEvento(b) {
  const ev = eventoHoy();
  const donde = b || barrioPorId(ev.barrio);
  if (!donde || (b && ev.barrio !== b.id)) return '';
  return `<p class="evento"><span class="evento-icono">${ev.icono}</span>
    <span><strong>${b ? `Hoy hay ${esc(ev.nombre.toLowerCase())}` : `Hoy, ${esc(ev.nombre.toLowerCase())} en ${esc(donde.nombre)}`}</strong><br>${esc(ev.efecto)}</span></p>`;
}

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
    const nTiendas = tiendasDe(b).length;
    const zonas = Object.entries(MAPA.AREAS).map(([zona, [u0, v0, u1, v1]]) => {
      const edificios = edificiosDe(b).filter((e) => TIPOS[e.tipo] && TIPOS[e.tipo].zona === zona);
      const iconos = edificios.slice(0, MAPA.SOLARES.length).map((e, i) => {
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
        <text x="${centro.x.toFixed(1)}" y="${(centro.y + 13).toFixed(1)}" class="dato">${b.alcalde ? `👥 ${n}` : 'Libre'}${nTiendas ? ` 🏪 ${nTiendas}` : ''} ${RECURSOS[b.especialidad] ? RECURSOS[b.especialidad].icono : ''}</text>
        ${mio ? `<text x="${arriba.x.toFixed(1)}" y="${(arriba.y + 4).toFixed(1)}" class="marca">📍</text>` : ''}
        ${ev.barrio === b.id ? `<text x="${(arriba.x + (mio ? 22 : 0)).toFixed(1)}" y="${(arriba.y + 4).toFixed(1)}" class="marca">${ev.icono}</text>` : ''}
      </g>`;
  }).join('');

  return `
    ${htmlEvento()}
    <div class="mapa-marco">
      <svg class="mapa-ciudad" viewBox="0 0 1000 720" role="group" aria-label="Mapa de la ciudad">
        <rect width="1000" height="720" class="mar"/>
        <text x="${70 + 2 * 200 + MAPA.RIO / 2}" y="24" class="rotulo-agua">Río Grande</text>
        <text x="500" y="708" class="rotulo-agua">Mar del Sur</text>
        ${puentes}
        ${dibujo}
      </svg>
    </div>
    <p class="nota pista">Toca un barrio para visitarlo.</p>
    <ul class="leyenda">
      ${Object.values(ZONAS).map((z) => `<li><i style="background:${z.color}"></i>${esc(z.nombre)}</li>`).join('')}
      <li>📍 Tu barrio</li><li>🏪 Tiendas de vecinos</li>
      ${Object.values(RECURSOS).map((r) => `<li>${r.icono} Produce ${r.nombre.toLowerCase()}</li>`).join('')}
    </ul>`;
}

// ---------- Cabecera y navegación ----------
function htmlCabecera() {
  const j = yo();
  if (!usuario) return '';
  if (!j) return '<button data-accion="salir" class="plano mini">Salir</button>';
  return `
    <span class="quien"><b>${esc(j.nombre)}</b><small>Nivel ${nivel(j)}</small></span>
    <span class="monedero" title="Dinero en mano">${dinero(j.dinero)}</span>
    <button data-accion="salir" class="plano mini" aria-label="Cerrar sesión">Salir</button>`;
}

function medidor(icono, nombre, valor, max, clase, texto) {
  const pct = Math.max(0, Math.min(100, Math.round(valor * 100 / max)));
  return `<div class="medidor ${clase}" title="${nombre}">
    <span class="medidor-icono">${icono}</span>
    <span class="medidor-barra" role="img" aria-label="${nombre}: ${texto}"><i style="width:${pct}%"></i></span>
    <span class="medidor-valor">${texto}</span>
  </div>`;
}

function htmlMedidores() {
  const j = yo();
  if (!j) return '';
  const f = felicidadAhora(j);
  const e = energiaAhora(j);
  const nv = nivel(j);
  const xpNivel = nv >= 10 ? 100 : (j.xp || 0) % 100;
  return medidor('⚡', 'Energía', e, energiaMax(j), 'energia', `${e}/${energiaMax(j)}`)
    + medidor(f >= 70 ? '😄' : f < 30 ? '😞' : '🙂', 'Felicidad', f, 100, f < 30 ? 'felicidad baja' : 'felicidad', `${f}`)
    + medidor('⭐', 'Experiencia', xpNivel, 100, 'xp', nv >= 10 ? 'máx.' : `${xpNivel}/100`);
}

function htmlNav() {
  if (!yo()) return '';
  const item = (pagina, icono, texto) => {
    const activa = vista.pagina === pagina && (pagina !== 'barrio' || vista.barrio === yo().barrio);
    return `<button data-accion="ir" data-pagina="${pagina}" class="${activa ? 'activa' : ''}" ${activa ? 'aria-current="page"' : ''}>
      <span class="nav-icono">${icono}</span><span>${texto}</span></button>`;
  };
  return item('mapa', '🗺️', 'Ciudad') + item('barrio', '🏘️', 'Barrio') + item('vida', '🧑', 'Mi vida')
    + item('tiendas', '🛍️', 'Tiendas') + item('mercado', '⚖️', 'Mercado') + item('ranking', '🏆', 'Ranking');
}

// ---------- Pantallas ----------
function htmlAcceso() {
  const libres = barriosLibres().length;
  return `
    <section class="intro">
      <h2>Tu barrio te espera</h2>
      <p>Regístrate y recibe un barrio. Vive, trabaja, abre tu propia tienda y haz crecer su economía.</p>
      <p class="nota">${libres === 0
        ? 'Todos los barrios tienen alcalde: al registrarte elegirás a cuál unirte.'
        : `Quedan <strong>${libres}</strong> de ${ciudad.barrios.length} barrios por adjudicar.`}</p>
    </section>
    <div class="acceso">
      <form data-form="crearCuenta" class="tarjeta">
        <h3>Registrarse</h3>
        <label>Email <input name="email" type="email" required autocomplete="email"></label>
        <label>Contraseña <input name="clave" type="password" minlength="6" required autocomplete="new-password"></label>
        <button>Crear cuenta</button>
      </form>
      <form data-form="entrar" class="tarjeta">
        <h3>Entrar</h3>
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
        <h3>Crea tu personaje</h3>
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

const coste = (a) => [a.precio ? dinero(a.precio) : '', a.energia ? `−${a.energia} ⚡` : ''].filter(Boolean).join(' · ') || 'Gratis';

// Bloque "empleo" de un edificio: puesto, sueldo, plazas y botones
function htmlEmpleo(e, b, esMio) {
  if (!e.puesto) return '';
  const j = yo();
  const t = TIPOS[e.tipo];
  const empleados = ciudad.jugadores.filter((x) => x.trabajo === e.id);
  const trabajoAqui = esMio && j.trabajo === e.id;
  const pide = t.nivel || 1;
  const meFalta = esMio && nivel(j) < pide;
  let produce = '';
  if (t.produce) {
    const mult = (b.especialidad === t.produce ? 1.5 : 1) * (eventoEn(b, 'cosecha') ? 2 : 1);
    produce = `Cada turno: +${Math.round(t.base * mult)} ${RECURSOS[t.produce].icono}`
      + (e.tipo === 'taller' ? ' (gasta 2 🧱)' : '')
      + (b.especialidad === t.produce ? ' · especialidad del barrio' : '');
  }
  return `<div class="empleo ${trabajoAqui ? 'mio' : ''}">
    <p class="empleo-puesto">💼 <strong>${esc(e.puesto)}</strong>
      <span>${esMio ? `${dinero(salarioEstimado(e, j, b))} por turno` : `${dinero(e.salario)} base`}</span></p>
    <p class="nota">${empleados.length}/${e.plazas} plazas${pide > 1 ? ` · pide nivel ${pide}` : ''}${produce ? ` · ${produce}` : ''}</p>
    ${empleados.length ? `<p class="nota">Plantilla: ${empleados.map((x) => esc(x.nombre)).join(', ')}</p>` : ''}
    ${esMio ? (trabajoAqui
      ? `<div class="fila"><button data-accion="trabajar">Trabajar un turno (−${CFG.energiaPorTurno} ⚡)</button>
         <button data-accion="dimitir" class="plano">Dimitir</button></div>`
      : meFalta ? `<p class="nota">Te falta nivel: sube estudiando, leyendo o trabajando.</p>`
      : `<button data-accion="contratar" data-id="${e.id}" class="plano">Pedir el puesto</button>`) : ''}
  </div>`;
}

function htmlEdificio(e, b, esMio) {
  const j = yo();
  const t = TIPOS[e.tipo];
  let cuerpo = '';

  if (e.tipo === 'vivienda') {
    const inquilinos = ciudad.jugadores.filter((x) => x.casa === e.id);
    const vivoAqui = esMio && j.casa === e.id;
    cuerpo = `
      <p>Alquiler: <strong>${dinero(e.alquiler)}</strong> al día · ${inquilinos.length}/${e.capacidad} pisos</p>
      <p class="nota">${inquilinos.length ? `Viven aquí: ${inquilinos.map((x) => esc(x.nombre)).join(', ')}` : 'Aún no vive nadie.'}</p>
      ${esMio ? (vivoAqui
        ? '<button data-accion="dejarCasa" class="plano">Dejar el piso</button>'
        : `<button data-accion="alquilar" data-id="${e.id}">Alquilar piso</button>`) : ''}`;
  } else if (e.tipo === 'tienda') {
    cuerpo = `<ul class="productos">
      ${ciudad.productos.filter(esBasico).map((p) => {
        const agotado = (b[p.recurso] ?? 0) < p.cantidad;
        const precio = precioProducto(p, b);
        const caro = precio > p.precio ? ' <small class="caro">escasea</small>' : '';
        return `<li><span>${ICONO_PRODUCTO[p.id] || ''} ${esc(p.nombre)} <small>${efectoProducto(p)}</small>${caro}</span>
          ${agotado ? '<span class="nota">Agotado</span>'
            : esMio ? `<button data-accion="comprar" data-producto="${p.id}" class="precio-boton">${dinero(precio)}</button>`
            : `<span>${dinero(precio)}</span>`}</li>`;
      }).join('')}
    </ul>`;
  } else if (t.actividad) {
    const a = t.actividad;
    cuerpo = `
      <p>${esc(a.texto)} <strong class="efecto">${a.efecto}</strong></p>
      ${esMio ? `<button data-accion="${a.accion || 'ocio'}" data-id="${e.id}">${a.boton} <small>${coste(a)}</small></button>` : `<p class="nota">${coste(a)}</p>`}`;
  }

  return `<article class="tarjeta edificio">
    <h4><span class="edificio-icono">${t.icono}</span>${esc(e.nombre)}</h4>
    ${cuerpo}${htmlEmpleo(e, b, esMio)}
  </article>`;
}

function htmlZona(clave, b, esMio, soyAlcalde) {
  const z = ZONAS[clave];
  const edificios = edificiosDe(b).filter((e) => TIPOS[e.tipo] && TIPOS[e.tipo].zona === clave);
  const libres = Math.max(0, z.solares - edificios.length);
  const opciones = Object.entries(TIPOS).filter(([tipo, t]) => t.zona === clave
    && (!dbVieja || !['cine', 'gimnasio', 'biblioteca', 'clinica'].includes(tipo)));
  const solar = libres ? `
    <article class="tarjeta solar">
      <h4>🚧 ${libres} ${libres === 1 ? 'solar libre' : 'solares libres'}</h4>
      ${soyAlcalde ? `<div class="obras">${opciones.map(([tipo, t]) =>
        `<button data-accion="construir" data-tipo="${tipo}" class="plano">${t.icono} ${t.nombre}<small>${dinero(t.coste)} + ${t.mat} 🧱</small></button>`).join('')}</div>`
        : '<p class="nota">El alcalde puede construir aquí.</p>'}
    </article>` : '';
  return `
    <section class="zona-barrio" style="--zona:${z.color}">
      <h3>${esc(z.nombre)} <small>${edificios.length}/${z.solares} solares</small></h3>
      <div class="rejilla">${edificios.map((e) => htmlEdificio(e, b, esMio)).join('')}${solar}</div>
    </section>`;
}

// Escaparate de la tienda de un jugador, con botones de compra
function htmlTienda(t) {
  const j = yo();
  const b = barrioPorId(t.barrio);
  const ofertas = ofertasDe(t).map((o) => ({ o, p: productoPorId(o.producto) })).filter((x) => x.p)
    .sort((a, c) => a.p.id - c.p.id);
  const mia = j && t.dueno === j.id;
  return `<article class="tarjeta tienda-jugador ${mia ? 'mia' : ''}">
    <header>
      <span class="tienda-icono">${esc(t.icono)}</span>
      <div><h4>${esc(t.nombre)}</h4>
        <p class="nota">de ${esc(nombreDe(t.dueno) || '—')} · ${esc(b ? b.nombre : '')}${mia ? ' · es tu tienda' : ''}</p></div>
    </header>
    ${ofertas.length ? `<ul class="productos">${ofertas.map(({ o, p }) => {
      const agotado = (t[p.recurso] ?? 0) < p.cantidad;
      return `<li><span>${ICONO_PRODUCTO[p.id] || ''} ${esc(p.nombre)} <small>${efectoProducto(p)}</small></span>
        ${agotado ? '<span class="nota">Agotado</span>'
          : j ? `<button data-accion="comprarEn" data-tienda="${t.id}" data-producto="${p.id}" class="precio-boton">${dinero(o.precio)}</button>`
          : `<span>${dinero(o.precio)}</span>`}</li>`;
    }).join('')}</ul>` : '<p class="nota">El escaparate está vacío todavía.</p>'}
  </article>`;
}

function htmlBarrio(b) {
  const j = yo();
  const esMio = !!j && j.barrio === b.id;
  const soyAlcalde = esMio && b.alcalde === j.id;
  const registro = ciudad.registro.filter((r) => r.barrio === b.id).slice(0, 20);
  const mensajes = ciudad.mensajes.filter((m) => m.barrio === b.id).slice(0, 30).reverse();
  const gente = vecinos(b).sort((a, c) => (c.xp || 0) - (a.xp || 0));
  const esp = RECURSOS[b.especialidad];
  const tiendas = tiendasDe(b);
  const seccion = ['lugares', 'tiendas', 'gente'].includes(vista.seccion) ? vista.seccion : 'lugares';
  const pestana = (clave, texto) =>
    `<button data-accion="seccion" data-seccion="${clave}" class="${seccion === clave ? 'activa' : ''}" role="tab" aria-selected="${seccion === clave}">${texto}</button>`;

  const lugares = `
    ${soyAlcalde ? `
      <section class="tarjeta alcaldia">
        <h3>🏛️ Alcaldía</h3>
        <p class="nota">Construye en los solares libres de cada zona (cuesta fondos y materiales) y comercia con el excedente en el Mercado.</p>
        <form data-form="impuesto" class="fila">
          <label>Impuesto sobre salarios y ventas (0–${CFG.impuestoMax} %)
            <input name="valor" type="number" min="0" max="${CFG.impuestoMax}" value="${b.impuesto}"></label>
          <button>Aplicar</button>
        </form>
      </section>` : ''}
    ${['residencial', 'comercial', 'industrial', 'verde'].map((z) => htmlZona(z, b, esMio, soyAlcalde)).join('')}`;

  const comercios = dbVieja ? `<p class="nota vacio">${AVISO_DB}</p>` : `
    <p class="nota">Las tiendas de los vecinos venden cosas que no hay en la tienda municipal, y puedes comprar en ellas aunque no vivas aquí.</p>
    ${tiendas.length ? `<div class="rejilla">${tiendas.map(htmlTienda).join('')}</div>`
      : `<p class="nota vacio">Nadie ha abierto tienda en ${esc(b.nombre)} todavía.${esMio ? ' Abre la primera desde la pestaña Tiendas.' : ''}</p>`}`;

  const genteHtml = `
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

  return `
    <section class="placa" style="--color:${esc(b.color)}">
      <h2>${esc(b.nombre)}</h2>
      <p>Alcalde: <strong>${b.alcalde ? esc(nombreDe(b.alcalde) || '—') : 'sin adjudicar'}</strong></p>
      <dl class="datos">
        <div><dt>Fondos</dt><dd>${dinero(b.fondos)}</dd></div>
        <div><dt>Impuestos</dt><dd>${b.impuesto} %</dd></div>
        <div><dt>Vecinos</dt><dd>${gente.length}</dd></div>
        ${esp ? `<div><dt>Especialidad</dt><dd>${esp.icono} ${esp.nombre}</dd></div>` : ''}
      </dl>
    </section>
    <div class="almacen">
      <strong>Almacén</strong>
      ${Object.entries(RECURSOS).map(([k, r]) => `<span class="chip">${r.icono} ${b[k] ?? 0} <small>${r.nombre.toLowerCase()}</small></span>`).join('')}
    </div>
    ${htmlEvento(b)}
    ${!esMio && j ? `<p class="nota visita">Estás de visita: aquí solo puedes comprar en las tiendas de los vecinos. Para vivir y trabajar hay que mudarse.
      ${barrioPorId(j.barrio).alcalde === j.id ? '' : `<button data-accion="mudarse" data-barrio="${b.id}" class="plano">Mudarme aquí (${dinero(CFG.mudanza)})</button>`}</p>` : ''}
    <div class="segmentos" role="tablist">
      ${pestana('lugares', 'Lugares')}${pestana('tiendas', `Tiendas de vecinos${tiendas.length ? ` (${tiendas.length})` : ''}`)}${pestana('gente', 'Chat y vecinos')}
    </div>
    ${seccion === 'lugares' ? lugares : seccion === 'tiendas' ? comercios : genteHtml}`;
}

// ---------- Mi vida: personaje, trabajo, encargos, suerte y banco ----------
function htmlVida() {
  const j = yo();
  const b = barrioPorId(j.barrio);
  const casa = ciudad.edificios.find((e) => e.id === j.casa);
  const trabajo = ciudad.edificios.find((e) => e.id === j.trabajo);
  const energia = energiaAhora(j);
  const interes = Math.min(50, Math.floor((j.banco || 0) * 2 / 100));
  const turnos = j.turnos || 0;

  const encargos = Object.entries(ENCARGOS).map(([tipo, c]) => {
    const neto = c.paga - Math.round(c.paga * b.impuesto / 100);
    const bloqueado = c.nivel && nivel(j) < c.nivel;
    return `<li>
      <span class="encargo-icono">${c.icono}</span>
      <span class="encargo-texto"><strong>${c.nombre}</strong>
        <small>−${c.energia} ⚡ · +${dinero(neto)}${c.extra ? ` · ${c.extra}` : ''}${c.nivel ? ` · nivel ${c.nivel}` : ''}</small></span>
      <button data-accion="encargo" data-tipo="${tipo}" class="plano" ${bloqueado || energia < c.energia ? 'disabled' : ''}>${bloqueado ? `Nivel ${c.nivel}` : 'Hacer'}</button>
    </li>`;
  }).join('');

  return `
    <section class="ficha">
      <span class="avatar" aria-hidden="true">${esc(j.nombre.slice(0, 1).toUpperCase())}</span>
      <div>
        <h2>${esc(j.nombre)}</h2>
        <p>Nivel ${nivel(j)} · vecino de ${esc(b.nombre)}${b.alcalde === j.id ? ' · 🏛️ alcalde' : ''}</p>
        <p class="nota">💪 Forma física ${j.forma || 0}/${CFG.formaMax} · energía máxima ${energiaMax(j)}</p>
      </div>
    </section>

    <div class="rejilla">
      <article class="tarjeta">
        <h3>🏠 Casa</h3>
        ${casa ? `<p><strong>${esc(casa.nombre)}</strong> · ${dinero(casa.alquiler)} al día</p>
          <p class="nota">Con casa tu energía llega a ${CFG.energiaConCasa}.</p>`
          : `<p>No tienes casa.</p><p class="nota">Sin casa tu energía se queda en ${CFG.energiaSinCasa}. Alquila un piso en la zona residencial de tu barrio.</p>
          <button data-accion="ir" data-pagina="barrio" class="plano">Buscar piso</button>`}
      </article>
      <article class="tarjeta">
        <h3>💼 Trabajo</h3>
        ${trabajo ? `<p><strong>${esc(trabajo.puesto)}</strong> en ${esc(trabajo.nombre)}</p>
          <p class="nota">${rango(turnos)} · ${turnos} ${turnos === 1 ? 'turno' : 'turnos'} de antigüedad (+${Math.min(25, turnos)} % de sueldo, máximo 25 %)</p>
          <div class="fila"><button data-accion="trabajar" ${energia < CFG.energiaPorTurno ? 'disabled' : ''}>Trabajar un turno · +${dinero(salarioEstimado(trabajo, j, b))}</button>
          <button data-accion="dimitir" class="plano">Dimitir</button></div>
          ${energia < CFG.energiaPorTurno ? `<p class="nota">Te faltan ${CFG.energiaPorTurno - energia} ⚡: come algo o espera un poco.</p>` : ''}`
          : `<p>Estás sin empleo.</p><p class="nota">Casi todos los edificios del barrio ofrecen un puesto. Mientras tanto puedes hacer encargos.</p>
          <button data-accion="ir" data-pagina="barrio" class="plano">Buscar trabajo</button>`}
      </article>
    </div>

    ${dbVieja ? '' : `
    <h3 class="titulo-seccion">🧰 Encargos sueltos</h3>
    <p class="nota">Trabajillos sin contrato: pagan menos que un empleo, pero están siempre disponibles.</p>
    <ul class="encargos tarjeta">${encargos}</ul>

    <h3 class="titulo-seccion">🍀 Rasca de la suerte</h3>
    <article class="tarjeta rasca">
      <p>Cada boleto cuesta ${dinero(CFG.rasca)}. Premios de 10, 40 y hasta <strong>250 ¤</strong>.</p>
      <button data-accion="rasca" ${j.dinero < CFG.rasca ? 'disabled' : ''}>Rascar un boleto</button>
    </article>`}

    <h3 class="titulo-seccion">🏦 Banco de la ciudad</h3>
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

// ---------- Tiendas de los jugadores ----------
function htmlMiTienda() {
  const j = yo();
  const t = miTienda();
  if (!t) {
    const falta = nivel(j) < CFG.nivelTienda;
    return `<section class="tarjeta abrir-tienda">
      <h3>Abre tu propia tienda</h3>
      <p>Compra género al almacén del barrio, elige qué vender y pon tus precios. Lo que vendas es para ti (menos el impuesto del barrio).</p>
      ${falta ? `<p class="nota">Necesitas nivel ${CFG.nivelTienda}. Trabaja unos turnos o estudia y vuelve.</p>` : `
      <form data-form="abrirTienda" class="columna">
        <label>Nombre de la tienda <input name="nombre" minlength="3" maxlength="24" required placeholder="La Tahona de ${esc(j.nombre)}"></label>
        <fieldset class="iconos"><legend>Rótulo</legend>
          ${ICONOS_TIENDA.map((ic, i) => `<label><input type="radio" name="icono" value="${ic}" ${i === 0 ? 'checked' : ''}><span>${ic}</span></label>`).join('')}
        </fieldset>
        <button ${j.dinero < CFG.licenciaTienda ? 'disabled' : ''}>Abrir tienda · licencia ${dinero(CFG.licenciaTienda)}</button>
        ${j.dinero < CFG.licenciaTienda ? `<p class="nota">Te faltan ${dinero(CFG.licenciaTienda - j.dinero)} para la licencia.</p>` : ''}
      </form>`}
    </section>`;
  }

  const b = barrioPorId(t.barrio);
  const ofertas = ofertasDe(t);
  const genero = ['alimentos', 'bienes'].map((r) => {
    const unidad = precioRecurso(r);
    return `<form data-form="abastecer" data-clave="${r}" class="genero">
      <p><span class="genero-cifra">${RECURSOS[r].icono} ${t[r]}</span> <small>${RECURSOS[r].nombre.toLowerCase()} en la trastienda (máx. ${CFG.trastiendaMax})</small></p>
      <div class="fila">
        <label>Cantidad <input name="cantidad" type="number" min="1" max="50" value="5" required></label>
        <button class="plano">Comprar <small>${dinero(unidad)} la unidad</small></button>
      </div>
      <p class="nota">El almacén de ${esc(b.nombre)} tiene ${b[r] ?? 0}.</p>
    </form>`;
  }).join('');

  const escaparate = ciudad.productos.map((p) => {
    const o = ofertas.find((x) => x.producto === p.id);
    const costeUd = p.cantidad * precioRecurso(p.recurso);
    return `<form data-form="ofertar" data-clave="${p.id}" class="escaparate-fila ${o ? 'en-venta' : ''}">
      <span class="escaparate-nombre">${ICONO_PRODUCTO[p.id] || ''} <strong>${esc(p.nombre)}</strong>
        <small>${efectoProducto(p)} · gasta ${p.cantidad} ${RECURSOS[p.recurso].icono} (te cuesta ${dinero(costeUd)})</small></span>
      <input name="precio" type="number" min="1" max="9999" value="${o ? o.precio : ''}" placeholder="${p.precio}" required aria-label="Precio de ${esc(p.nombre)}">
      <button name="op" value="poner">${o ? 'Cambiar' : 'Vender'}</button>
      ${o ? '<button name="op" value="retirar" class="plano" formnovalidate>Retirar</button>' : ''}
    </form>`;
  }).join('');

  return `<section class="tarjeta mi-tienda">
    <header>
      <span class="tienda-icono">${esc(t.icono)}</span>
      <div><h3>${esc(t.nombre)}</h3><p class="nota">Tu tienda en ${esc(b.nombre)} · impuesto sobre ventas ${b.impuesto} %</p></div>
    </header>
    <dl class="datos">
      <div><dt>Ventas</dt><dd>${t.ventas}</dd></div>
      <div><dt>Ingresos</dt><dd>${dinero(t.ingresos)}</dd></div>
      <div><dt>En venta</dt><dd>${ofertas.length} productos</dd></div>
    </dl>
    <h4>Trastienda</h4>
    <div class="generos">${genero}</div>
    <h4>Escaparate</h4>
    <p class="nota">Pon precio a lo que quieras vender. La cifra gris es el precio orientativo.</p>
    <div class="escaparate">${escaparate}</div>
    <button data-accion="cerrarTienda" class="plano peligro">Cerrar la tienda</button>
  </section>`;
}

function htmlTiendas() {
  const j = yo();
  if (dbVieja) return `<h2 class="titulo-seccion">🛍️ Tiendas</h2><p class="nota vacio">${AVISO_DB}</p>`;
  const otras = ciudad.tiendas.filter((t) => t.dueno !== j.id)
    .sort((a, c) => (c.barrio === j.barrio) - (a.barrio === j.barrio) || c.ventas - a.ventas);
  return `
    <h2 class="titulo-seccion">🛍️ Tu tienda</h2>
    ${htmlMiTienda()}
    <h2 class="titulo-seccion">Tiendas de la ciudad</h2>
    ${otras.length ? `<div class="rejilla">${otras.map(htmlTienda).join('')}</div>`
      : '<p class="nota vacio">Todavía no hay más tiendas abiertas. Cuando otros vecinos abran la suya, aparecerán aquí.</p>'}`;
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
          ${soyAlcalde ? `<form data-form="comerciar" data-clave="${esc(m.recurso)}" class="fila">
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

function htmlRanking() {
  const j = yo();
  const barrios = ciudad.barrios.map((b) => ({ b, p: prosperidad(b) })).sort((a, c) => c.p - a.p);
  const jugadores = ciudad.jugadores
    .map((x) => ({ x, p: x.dinero + (x.banco || 0) })).sort((a, c) => c.p - a.p).slice(0, 20);
  const tiendas = [...ciudad.tiendas].sort((a, c) => c.ingresos - a.ingresos).slice(0, 10);
  const medalla = (i) => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
  return `
    <h2 class="titulo-seccion">🏆 Barrios más prósperos</h2>
    <p class="nota">La prosperidad suma los fondos, el valor del almacén, los edificios, las tiendas y los vecinos.</p>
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
    </table></div>
    ${tiendas.length ? `
    <h2 class="titulo-seccion">🛍️ Tiendas que más venden</h2>
    <div class="tabla-marco"><table>
      <thead><tr><th></th><th>Tienda</th><th>Dueño</th><th>Barrio</th><th>Ventas</th><th>Ingresos</th></tr></thead>
      <tbody>${tiendas.map((t, i) => `<tr class="${j && t.dueno === j.id ? 'mio' : ''}">
        <td>${medalla(i)}</td><td>${esc(t.icono)} ${esc(t.nombre)}</td><td>${esc(nombreDe(t.dueno) || '—')}</td>
        <td>${esc((barrioPorId(t.barrio) || {}).nombre || '')}</td><td>${t.ventas}</td><td>${dinero(t.ingresos)}</td></tr>`).join('')}</tbody>
    </table></div>` : ''}`;
}

function pintar() {
  // Recordar lo que se esté escribiendo para no perderlo al repintar
  const activo = document.activeElement;
  const foco = activo && activo.name && activo.form && activo.form.dataset.form
    ? { form: activo.form.dataset.form, clave: activo.form.dataset.clave, name: activo.name, value: activo.value }
    : null;

  $('#estado-jugador').innerHTML = htmlCabecera();
  $('#medidores').innerHTML = htmlMedidores();
  $('#nav').innerHTML = htmlNav();
  const j = yo();
  document.body.classList.toggle('con-nav', !!j);
  let html;
  if (errorCarga) html = `<p class="nota vacio">No se pudo cargar la ciudad: ${esc(errorCarga)}</p>`;
  else if (!usuario) html = vista.pagina === 'barrio' && barrioPorId(vista.barrio)
    ? `<button data-accion="ir" data-pagina="mapa" class="plano volver">← Volver al mapa</button>${htmlBarrio(barrioPorId(vista.barrio))}`
    : htmlAcceso();
  else if (!j) html = htmlCrearPersonaje();
  else {
    const b = vista.pagina === 'barrio' ? barrioPorId(vista.barrio) : null;
    html = (dbVieja ? `<p class="evento"><span class="evento-icono">🛠️</span><span><strong>Hay novedades por activar</strong><br>Oficios nuevos, más ocio y tiendas propias aparecerán cuando se ejecute de nuevo schema.sql en Supabase.</span></p>` : '') + (
      b ? htmlBarrio(b)
      : vista.pagina === 'vida' ? htmlVida()
      : vista.pagina === 'tiendas' ? htmlTiendas()
      : vista.pagina === 'mercado' ? htmlMercado()
      : vista.pagina === 'ranking' ? htmlRanking()
      : htmlMapa());
  }
  $('#app').innerHTML = html;

  if (foco) {
    const sel = `[data-form="${foco.form}"]${foco.clave ? `[data-clave="${foco.clave}"]` : ''} [name="${foco.name}"]`;
    const campo = document.querySelector(sel);
    if (campo && campo.tagName === 'INPUT' && campo.type !== 'radio') { campo.value = foco.value; campo.focus(); }
  }
  const chat = $('.chat');
  if (chat) chat.scrollTop = chat.scrollHeight;
}

let ocupado = false;
async function ejecutar(nombre, a, b, ev) {
  if (!acciones[nombre] || ocupado) return;
  if (SOLO_VISTA.includes(nombre)) {
    acciones[nombre](a, b);
    pintar();
    if (nombre !== 'seccion') window.scrollTo(0, 0);
    return;
  }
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
  if (yo() && ['crearCuenta', 'entrar'].includes(nombre)) vista = { pagina: 'barrio', barrio: yo().barrio, seccion: 'lugares' };
  if (nombre === 'mudarse' && yo()) vista = { pagina: 'barrio', barrio: yo().barrio, seccion: 'lugares' };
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
  if (btn && !btn.disabled) ejecutar(btn.dataset.accion, null, btn.dataset);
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
    vista = { pagina: 'barrio', barrio: yo().barrio, seccion: 'lugares' };
  }
  pintar();

  sb.channel('ciudad')
    .on('postgres_changes', { event: '*', schema: 'public' }, recargarPronto)
    .subscribe();

  // La energía sube sola: refrescar la cabecera de vez en cuando
  setInterval(() => { $('#estado-jugador').innerHTML = htmlCabecera(); $('#medidores').innerHTML = htmlMedidores(); }, 5000);
})();
