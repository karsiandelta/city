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
  gimnasio: { zona: 'comercial', icono: '🏋', nombre: 'Gimnasio', coste: 500, mat: 12, nivel: 2,
    actividad: { texto: 'Cada sesión sube 1 punto tu energía máxima (hasta +20)', efecto: '+8 😊 · +1 💪', boton: 'Entrenar', precio: 10, energia: 20 } },
  granja: { zona: 'industrial', icono: '🚜', nombre: 'Granja', coste: 400, mat: 8, produce: 'alimentos', base: 4 },
  fabrica: { zona: 'industrial', icono: '🏭', nombre: 'Fábrica', coste: 500, mat: 10, produce: 'materiales', base: 3 },
  taller: { zona: 'industrial', icono: '🔧', nombre: 'Taller', coste: 500, mat: 12, produce: 'bienes', base: 3 },
  oficina: { zona: 'industrial', icono: '🏢', nombre: 'Oficina', coste: 800, mat: 20, nivel: 3 },
  mina: { zona: 'industrial', icono: '⛏', nombre: 'Mina', coste: 600, mat: 15, industria: 'Aquí se extrae mineral: hierro, cobre y silicio.' },
  planta: { zona: 'industrial', icono: '🏗', nombre: 'Planta', coste: 700, mat: 18, nivel: 2, industria: 'Convierte el mineral en piezas: acero, cable y chips.' },
  montaje: { zona: 'industrial', icono: '🛠', nombre: 'Montaje', coste: 900, mat: 22, nivel: 3, industria: 'Monta productos terminados: ordenadores, móviles y vehículos.' },
  parque: { zona: 'verde', icono: '🌳', nombre: 'Parque', coste: 200, mat: 5,
    actividad: { texto: 'Un paseo al aire libre', efecto: '+10 😊', boton: 'Pasear', energia: 5 } },
  escuela: { zona: 'verde', icono: '🎓', nombre: 'Escuela', coste: 600, mat: 15, nivel: 4,
    actividad: { texto: 'Una clase para subir de nivel antes', efecto: '+40 ⭐', boton: 'Estudiar', precio: 15, energia: 20, accion: 'estudiar' } },
  biblioteca: { zona: 'verde', icono: '📚', nombre: 'Biblioteca', coste: 450, mat: 12, nivel: 2,
    actividad: { texto: 'Leer un rato no cuesta dinero', efecto: '+12 ⭐', boton: 'Leer', energia: 10 } },
  clinica: { zona: 'verde', icono: '🏥', nombre: 'Clínica', coste: 900, mat: 22, nivel: 5,
    actividad: { texto: 'Una revisión te deja como nuevo', efecto: '⚡ al máximo', boton: 'Pedir revisión', precio: 30 } },
};

const ZONAS = {
  residencial: { nombre: 'Zona residencial', solares: 4, color: '#8d7a4c' },
  comercial: { nombre: 'Zona comercial', solares: 6, color: '#95594a' },
  industrial: { nombre: 'Zona industrial', solares: 7, color: '#566173' },
  verde: { nombre: 'Zona verde y servicios', solares: 4, color: '#4c7350' },
};

const EVENTOS = {
  fiesta: { icono: '🎉', nombre: 'Fiesta mayor', efecto: 'salarios +50 %' },
  mercadillo: { icono: '🏷', nombre: 'Mercadillo', efecto: 'precios de la tienda municipal −30 %' },
  cosecha: { icono: '✨', nombre: 'Racha productiva', efecto: 'producción ×2' },
  feria: { icono: '🎡', nombre: 'Feria', efecto: 'el ocio da el doble de felicidad' },
};

// Encargos sueltos: misma tabla que public.encargo() en la base de datos
const ENCARGOS = {
  perros: { icono: '🐕', nombre: 'Pasear perros', energia: 10, paga: 7, extra: '+5 😊' },
  reparto: { icono: '🛵', nombre: 'Repartir paquetes', energia: 15, paga: 14 },
  pesca: { icono: '🎣', nombre: 'Pescar en el río', energia: 20, paga: 8, extra: '+3 🌾 al barrio' },
  chatarra: { icono: '♻', nombre: 'Recoger chatarra', energia: 20, paga: 9, extra: '+2 🧱 al barrio' },
  clases: { icono: '📝', nombre: 'Clases particulares', energia: 20, paga: 28, nivel: 3 },
  programar: { icono: '💻', nombre: 'Programar por encargo', energia: 20, paga: 45, nivel: 3, extra: 'pide un ordenador' },
  comunidad: { icono: '🧹', nombre: 'Servicio comunitario', energia: 20, paga: 0, extra: '−5 de fama criminal' },
};

const ICONO_PRODUCTO = { 1: '🥖', 2: '☕', 3: '🍲', 4: '👕', 5: '🛋', 6: '🍦', 7: '🍕', 8: '🎂', 9: '📖', 10: '🧸', 11: '👟', 12: '🎮' };
const ICONOS_TIENDA = ['🏪', '🥖', '☕', '🍕', '🍦', '🎂', '👗', '👟', '📚', '🎮', '🧸', '🎁'];

// En línea se habla con Supabase; en el modo un jugador, con una base de
// datos que vive en este navegador (ver solo.js). Se decide al arrancar.
const SOLO = Solo.activo();
let sb = null;

let ciudad = { barrios: [], edificios: [], jugadores: [], productos: [], registro: [], mercado: [], mensajes: [], tiendas: [], ofertas: [],
  articulos: [], inventario: [], anuncios: [], prendas: [] };
let recuperando = false;                         // ha llegado desde el enlace de «olvidé mi contraseña»
let usuario = null;                              // cuenta con sesión iniciada (o null)
// pagina: mapa | barrio | vida | tiendas | mercado | ranking
let vista = { pagina: 'mapa', barrio: null, seccion: 'lugares' };
let errorCarga = null;
// Enlace de invitación: ?inv=Nombre se recuerda hasta que se crea el personaje
(function () {
  try {
    const inv = new URLSearchParams(location.search).get('inv');
    if (inv) localStorage.setItem('invitacion', inv.slice(0, 24));
  } catch (e) { /* sin almacenamiento */ }
})();
function leerInvitacion() { try { return localStorage.getItem('invitacion') || ''; } catch (e) { return ''; } }
const URL_JUEGO = 'https://karsiandelta.github.io/city/';
let sinV16 = false;                              // faltan mascotas de compañía, padrinos y carteles de las bandas (versión 16)
let sinV15 = false;                              // faltan golpes en equipo, subastas, préstamos y vínculos (versión 15)
let sinV14 = false;                              // faltan propiedades, temporadas, oficios y concurso (versión 14)
let sinV13 = false;                              // faltan las sedes de las bandas (versión 13)
let sinV11 = false;                              // faltan mejoras del vehículo, armas, premio diario y misiones (versión 11)
let sinV10 = false;                              // faltan viajes, bandas, estudios, bolsa y medallas (versión 10)
let sinV9 = false;                               // falta el combate (versión 9)
let sinV8 = false;                               // falta la exploración (versión 8)
let sinV7 = false;                               // faltan las elecciones (versión 7)
let sinV4 = false;                               // faltan industria, crimen y avatares (versión 4)
let dbVieja = false;                             // falta ejecutar la última versión de schema.sql

// ---------- Utilidades ----------
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const dinero = (n) => `${Math.floor(n)} ¤`;
const AVISO_DB = 'La base de datos no está actualizada: hay que ejecutar de nuevo el script schema.sql en Supabase.';

let avisoTimer;
// Sonidos: tres tonos sencillos hechos con el propio navegador (se pueden apagar en Mi vida › Resumen)
let audio = null;
function sonidoActivo() { try { return localStorage.getItem('sonido') !== 'no'; } catch (e) { return true; } }
function sonar(tipo) {
  if (!sonidoActivo()) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const notas = { moneda: [988, 1319], logro: [523, 659, 784, 1047], mal: [220, 165] }[tipo] || [660];
    notas.forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.09;
      o.type = tipo === 'mal' ? 'sawtooth' : 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.18);
    });
  } catch (e) { /* sin sonido */ }
}
function avisar(msg) {
  const el = $('#aviso');
  const m = String(msg);
  sonar(/pillado|tumbado|escapa|No |no te llega|Error|cárcel|hospital/i.test(m) && !/\+\d/.test(m) ? 'mal'
    : /Misión cumplida|Premio|Has ganado|temporada|cofre|Banda fundada|Enhorabuena|nivel/i.test(m) ? 'logro'
    : /\+\s?\d|¤/.test(m) ? 'moneda' : 'toque');
  el.classList.remove('salta'); void el.offsetWidth; el.classList.add('salta');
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
  if (/should be different from the old/i.test(m)) return 'La contraseña nueva tiene que ser distinta de la anterior.';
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
const energiaMax = (j) => (j.casa ? CFG.energiaConCasa + 5 * (j.casa_nivel || 0) : CFG.energiaSinCasa) + (j.forma || 0) + (j.pareja ? 5 : 0) + (j.animal === 'caballo' && mascotaContenta(j) ? 6 : 0);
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
  // Industria, crimen y avatares llegaron en la versión 4
  const v4 = await Promise.all(['articulos', 'inventario', 'anuncios', 'prendas'].map((t) => sb.from(t).select('*')));
  sinV4 = v4.some((r) => r.error);
  const [articulos, inventario, anuncios, prendas] = v4.map((r) => (sinV4 ? [] : r.data));
  // Las elecciones llegaron en la versión 7
  const v7 = await Promise.all(['candidatos', 'votos'].map((t) => sb.from(t).select('*')));
  sinV7 = v7.some((r) => r.error);
  const [candidatos, votos] = v7.map((r) => (sinV7 ? [] : r.data));
  // La exploración llegó en la versión 8
  const v8 = await Promise.all([
    sb.from('lugares').select('*').order('orden'), sb.from('colecciones').select('*').order('orden'),
    sb.from('hallazgos').select('*').order('orden'), sb.from('hallados').select('*'),
  ]);
  sinV8 = v8.some((r) => r.error);
  const [lugares, colecciones, hallazgos, hallados] = v8.map((r) => (sinV8 ? [] : r.data));
  // El combate llegó en la versión 9
  const v9 = await Promise.all([
    sb.from('combates').select('*').order('id', { ascending: false }).limit(80), sb.from('recompensas').select('*'),
  ]);
  sinV9 = v9.some((r) => r.error);
  const [combates, recompensas] = v9.map((r) => (sinV9 ? [] : r.data));
  // Viajes, bandas, estudios, bolsa y medallas llegaron en la versión 10
  const T10 = ['bandas', 'guerras', 'destinos', 'mercancias', 'maleta', 'cursos', 'valores', 'cartera', 'medallas'];
  const v10 = await Promise.all(T10.map((t) => (['destinos', 'mercancias', 'cursos', 'valores', 'medallas'].includes(t)
    ? sb.from(t).select('*').order('orden') : sb.from(t).select('*'))));
  sinV10 = v10.some((r) => r.error);
  const extra = {};
  T10.forEach((t, i) => { extra[t] = sinV10 ? [] : v10[i].data; });
  const T11 = ['mejoras', 'armas', 'arsenal', 'misiones'];
  const v11 = await Promise.all(T11.map((t) => (t === 'arsenal' ? sb.from(t).select('*') : sb.from(t).select('*').order('orden'))));
  sinV11 = v11.some((r) => r.error);
  T11.forEach((t, i) => { extra[t] = sinV11 ? [] : v11[i].data; });
  const v13 = await Promise.all([sb.from('sedes').select('*').order('orden'), sb.from('charla').select('*').order('id', { ascending: false }).limit(120)]);
  sinV13 = !!v13[0].error;
  extra.sedes = sinV13 ? [] : v13[0].data;
  extra.charla = sinV13 || v13[1].error ? [] : v13[1].data;
  const T14 = ['inmuebles', 'propiedades', 'temporadas', 'semanas'];
  const v14 = await Promise.all([sb.from('inmuebles').select('*').order('orden'), sb.from('propiedades').select('*'),
    sb.from('temporadas').select('*').order('n', { ascending: false }).limit(3), sb.from('semanas').select('*').order('semana', { ascending: false }).limit(3)]);
  sinV14 = v14.some((r) => r.error);
  T14.forEach((t, i) => { extra[t] = sinV14 ? [] : v14[i].data; });
  const T15 = ['planes', 'subastas', 'prestamos', 'propuestas'];
  const v15 = await Promise.all([sb.from('planes').select('*'), sb.from('subastas').select('*').order('id', { ascending: false }).limit(60),
    sb.from('prestamos').select('*').order('id', { ascending: false }).limit(200), sb.from('propuestas').select('*')]);
  sinV15 = v15.some((r) => r.error);
  T15.forEach((t, i) => { extra[t] = sinV15 ? [] : v15[i].data; });
  const v16 = await Promise.all([sb.from('animales').select('*').order('orden'), sb.from('carteles').select('*')]);
  sinV16 = v16.some((r) => r.error);
  extra.animales = sinV16 ? [] : v16[0].data;
  extra.carteles = sinV16 ? [] : v16[1].data;
  ciudad = { ...extra, combates, recompensas, lugares, colecciones, hallazgos, hallados, candidatos, votos, barrios, edificios, jugadores, productos, registro, mercado, mensajes,
    tiendas: dbVieja ? [] : rt.data, ofertas: dbVieja ? [] : ro.data,
    articulos, inventario, anuncios, prendas };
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

  // Recuperar la contraseña: se envía un enlace al email y, al abrirlo,
  // la web pide la contraseña nueva
  async olvide() {
    const campo = $('[data-form="entrar"] [name="email"]');
    const email = campo ? campo.value.trim() : '';
    if (!email) { if (campo) campo.focus(); throw new Error('Escribe tu email en «Entrar» y vuelve a pulsar.'); }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) throw error;
    avisar('Si ese email tiene cuenta, te hemos enviado un enlace para elegir una contraseña nueva.');
  },
  async nuevaClave(form) {
    if (form.clave.value !== form.clave2.value) throw new Error('Las dos contraseñas no coinciden.');
    const { data, error } = await sb.auth.updateUser({ password: form.clave.value });
    if (error) throw error;
    recuperando = false;
    usuario = data.user || usuario;
    avisar('Contraseña cambiada. Ya estás dentro.');
  },
  cancelarClave() { recuperando = false; },

  async salir() {
    if (SOLO) { Solo.cambiar(false); return; }
    await sb.auth.signOut();
    usuario = null;
    vista = { pagina: 'mapa', barrio: null, seccion: 'lugares' };
  },
  modoSolo() { Solo.cambiar(true); },
  async borrarPartida() {
    if (!confirm('¿Borrar tu partida de un jugador? Perderás tu personaje y toda la ciudad, y no se puede deshacer.')) {
      throw new Error('La partida sigue guardada.');
    }
    await Solo.borrar();
  },

  async registrar(form) {
    const args = { p_nombre: form.nombre.value.trim() };
    if (form.barrio) args.p_barrio = Number(form.barrio.value);
    await rpc('registrar', args);
    // Si llegó con un enlace de invitación, se canjea al crear el personaje
    const padrino = leerInvitacion();
    if (padrino && !SOLO) {
      try { const n = await rpc('canjear_invitacion', { p_nombre: padrino }); setTimeout(() => avisar(`Bienvenida de parte de ${n}: +100 ¤.`), 1500); } catch (e) { /* invitación no válida: se ignora */ }
      try { localStorage.removeItem('invitacion'); } catch (e) { /* sin almacenamiento */ }
    }
    await cargar();
    const j = yo();
    if (!j) return;
    const b = barrioPorId(j.barrio);
    vista = { pagina: 'barrio', barrio: b.id, seccion: 'lugares' };
    avisar(b.alcalde === j.id ? `Se te ha adjudicado ${b.nombre}. ¡Eres su alcalde!` : `Bienvenido a ${b.nombre}.`);
  },

  verVecino(_, d) { vista = { pagina: 'vecino', id: d.id, antes: vista.pagina === 'vecino' ? vista.antes : vista }; },
  volverDeVecino() { vista = vista.antes || { pagina: 'ranking' }; },
  ir(_, d) { vista = { pagina: d.pagina, barrio: d.pagina === 'barrio' && yo() ? yo().barrio : null, seccion: d.seccion || 'lugares' }; },
  verBarrio(_, d) { vista = { pagina: 'barrio', barrio: Number(d.barrio), seccion: 'lugares' }; },
  seccion(_, d) { if (d.pagina) vista.pagina = d.pagina; vista.seccion = d.seccion; },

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
  async estudiar() { await rpc('estudiar'); avisar('Clase terminada: +40 de experiencia.'); },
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
  async presentarse(form) {
    await rpc('presentarse', { p_lema: form.lema.value.trim() });
    avisar('Candidatura registrada. ¡A hacer campaña!');
  },
  retirarCandidatura: () => rpc('retirar_candidatura'),
  votar: (_, d) => rpc('votar', { p_candidato: d.candidato }),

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
Object.assign(acciones, accionesExtra);
const SOLO_VISTA = ['ir', 'verBarrio', 'seccion', 'verVecino', 'volverDeVecino', 'cerrarAusencia', 'alternarSonido', 'alternarAvisos'];

// ---------- Mapa de la ciudad ----------
// La ciudad son dos orillas separadas por un río. En pantallas anchas se dibuja
// en 4x3 barrios; en el móvil, en 2x6 para que todo se vea más grande. Cada
// barrio es un cuadrilátero irregular con cuatro manzanas (una por zona).
const MAPA = (() => {
  const azar = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const RIO = 62, M = 64, AN = 200, AL = 196;
  const estrecho = () => window.innerWidth < 640;
  const forma = () => { const cols = estrecho() ? 2 : 4; return { cols, filas: 12 / cols, ancho: M * 2 + cols * AN + RIO, alto: M * 2 + (12 / cols) * AL }; };
  const vertice = (f, c, cols) => ({
    x: M + c * AN + ((c === 0 || c === cols || c === cols / 2) ? 0.5 : 1) * (azar(f * 5 + c + 1) - 0.5) * 60,
    y: M + f * AL + (azar(100 + f * 5 + c) - 0.5) * 52,
  });
  const cuad = (id) => {
    const { cols } = forma();
    const f = Math.floor(id / cols), c = id % cols, dx = c >= cols / 2 ? RIO : 0;
    return [vertice(f, c, cols), vertice(f, c + 1, cols), vertice(f + 1, c + 1, cols), vertice(f + 1, c, cols)]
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
    residencial: [0.06, 0.17, 0.475, 0.545],
    comercial: [0.525, 0.17, 0.94, 0.545],
    verde: [0.06, 0.595, 0.475, 0.95],
    industrial: [0.525, 0.595, 0.94, 0.95],
  };
  // Hasta nueve edificios por manzana, de atrás hacia delante
  const SOLARES = [0.4, 0.69, 0.98].flatMap((v) => [0.18, 0.5, 0.82].map((u) => [u, v]));
  return { cuad, punto, poli, AREAS, SOLARES, RIO, forma, estrecho };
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
  const { cols, filas, ancho, alto } = MAPA.forma();
  const xy = (p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  const xRio = (ancho / 2).toFixed(1);

  const costa = barrios.map((b) => `<polygon points="${MAPA.poli(MAPA.cuad(b.id), 0, 0, 1, 1)}"/>`).join('');

  const puentes = Array.from({ length: filas }, (_, f) => {
    const a = MAPA.punto(MAPA.cuad(f * cols + cols / 2 - 1), 1, 0.56);
    const b = MAPA.punto(MAPA.cuad(f * cols + cols / 2), 0, 0.56);
    const d = `M${a.x - 8} ${a.y} L${b.x + 8} ${b.y}`;
    return `<path d="${d}" class="puente-borde"/><path d="${d}" class="puente"/><path d="${d}" class="puente-tablas"/>`;
  }).join('');

  const barcos = [[0.5, 0.2, '#c23a2c'], [0.5, 0.52, '#1b3f94'], [0.5, 0.86, '#e3a71f']].map(([u, v, c], i) => {
    const x = ancho * u - 9, y = alto * v + (i % 2 ? 30 : -30);
    return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})" class="barco"><rect x="7" y="0" width="2" height="9" fill="#5a3a1e"/><rect x="9" y="1" width="6" height="6" fill="#fff"/><rect x="0" y="9" width="18" height="4" fill="${c}"/><rect x="2" y="13" width="14" height="2" fill="${c}"/><rect x="-3" y="15" width="24" height="1" fill="#5f7f9c" opacity=".7"/></g>`;
  }).join('');

  const dibujo = barrios.map((b) => {
    const q = MAPA.cuad(b.id);
    const mio = j && j.barrio === b.id;
    const n = vecinos(b).length;
    const nTiendas = tiendasDe(b).length;
    const sprites = [];
    const zonas = Object.entries(MAPA.AREAS).map(([zona, [u0, v0, u1, v1]]) => {
      const edificios = edificiosDe(b).filter((e) => TIPOS[e.tipo] && TIPOS[e.tipo].zona === zona);
      // Con pocos edificios se dibujan más grandes
      const pocos = edificios.length <= 4, k = pocos ? 1.5 : 1;
      const sitios = pocos ? [[0.27, 0.56], [0.73, 0.56], [0.27, 0.99], [0.73, 0.99]] : MAPA.SOLARES;
      edificios.slice(0, sitios.length).forEach((e, i) => {
        const [su, sv] = sitios[i];
        const p = MAPA.punto(q, u0 + (u1 - u0) * su, v0 + (v1 - v0) * sv);
        sprites.push({ y: p.y, html: `<g transform="translate(${(p.x - 12 * k).toFixed(1)} ${(p.y - 22 * k).toFixed(1)}) scale(${k})">${Pixel.edificioG(e.tipo)}</g>` });
      });
      const sombra = [[u0, v1], [u1, v1]].map(([u, v]) => MAPA.punto(q, u, v));
      return `<polygon points="${MAPA.poli(q, u0, v0, u1, v1)}" fill="${ZONAS[zona].color}" class="zona"/>
        <path d="M${xy(sombra[0])} L${xy(sombra[1])}" class="zona-canto"/>`;
    }).join('');
    sprites.sort((a, c) => a.y - c.y);

    const cinta = MAPA.punto(q, 0.5, 0.085);
    const anchoCinta = Math.min(168, Math.max(96, b.nombre.length * 8.6 + 22));
    const cruce = MAPA.punto(q, 0.5, 0.57);
    const dato = `${b.alcalde ? `👥 ${n}` : 'Libre'}${nTiendas ? ` 🏪 ${nTiendas}` : ''}${RECURSOS[b.especialidad] ? ` ${RECURSOS[b.especialidad].icono}` : ''}`;
    const anchoDato = dato.length * 5.6 + 16;
    const esquina = MAPA.punto(q, 0.9, 0.06);
    const yoAqui = mio ? (() => { const p = MAPA.punto(q, 0.5, 0.8); return `<g class="yo-mapa" transform="translate(${(p.x - 12.5).toFixed(1)} ${(p.y - 30).toFixed(1)}) scale(0.78)">${Pixel.figuraG(j.aspecto, j.nombre)}</g>`; })() : '';
    const etiqueta = `${b.nombre}. ${b.alcalde ? `Alcalde: ${nombreDe(b.alcalde) || '—'}` : 'Sin adjudicar'}. ${n} vecinos.`;
    return `
      <g class="barrio ${mio ? 'mio' : ''} ${b.alcalde ? '' : 'libre'}" data-accion="verBarrio" data-barrio="${b.id}" role="button" tabindex="0" aria-label="${esc(etiqueta)}">
        <title>${esc(etiqueta)}</title>
        <polygon points="${MAPA.poli(q, 0, 0, 1, 1)}" class="suelo"/>
        <path d="M${xy(MAPA.punto(q, 0.5, 0.17))} L${xy(MAPA.punto(q, 0.5, 0.95))} M${xy(MAPA.punto(q, 0.06, 0.57))} L${xy(MAPA.punto(q, 0.94, 0.57))}" class="raya"/>
        ${zonas}
        ${sprites.map((x) => x.html).join('')}
        ${yoAqui}
        <polygon points="${MAPA.poli(q, 0.012, 0.012, 0.988, 0.988)}" class="borde" stroke="${esc(b.color)}"/>
        <rect x="${(cinta.x - anchoCinta / 2).toFixed(1)}" y="${(cinta.y - 12).toFixed(1)}" width="${anchoCinta.toFixed(0)}" height="24" rx="5" class="cinta" fill="${esc(b.color)}"/>
        <text x="${cinta.x.toFixed(1)}" y="${(cinta.y + 5.5).toFixed(1)}" class="nombre"${b.nombre.length * 8.6 + 22 > 168 ? ' textLength="152" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(b.nombre)}</text>
        <rect x="${(cruce.x - anchoDato / 2).toFixed(1)}" y="${(cruce.y - 9).toFixed(1)}" width="${anchoDato.toFixed(0)}" height="18" rx="9" class="dato-fondo"/>
        <text x="${cruce.x.toFixed(1)}" y="${(cruce.y + 4).toFixed(1)}" class="dato">${dato}</text>
        ${ev.barrio === b.id ? `<circle cx="${esquina.x.toFixed(1)}" cy="${esquina.y.toFixed(1)}" r="15" class="marca-fondo"/><text x="${esquina.x.toFixed(1)}" y="${esquina.y.toFixed(1)}" class="marca">${ev.icono}</text>` : ''}
      </g>`;
  }).join('');

  return `
    ${htmlEvento()}
    <div class="mapa-marco">
      <svg class="mapa-ciudad" viewBox="0 0 ${ancho} ${alto}" role="group" aria-label="Mapa de la ciudad" shape-rendering="crispEdges">
        <defs>
          <pattern id="olas" width="48" height="28" patternUnits="userSpaceOnUse">
            <rect width="48" height="28" fill="#0d1a27"/>
            <rect x="6" y="6" width="10" height="2" fill="#15283a"/><rect x="16" y="8" width="6" height="2" fill="#15283a"/>
            <rect x="30" y="20" width="10" height="2" fill="#15283a"/><rect x="40" y="22" width="6" height="2" fill="#15283a"/>
          </pattern>
        </defs>
        <rect width="${ancho}" height="${alto}" fill="url(#olas)"/>
        <g class="bajos">${costa}</g>
        <g class="arena">${costa}</g>
        ${barcos}
        ${puentes}
        ${dibujo}
        <text x="${xRio}" y="22" class="rotulo-agua">Río Grande</text>
        <text x="${xRio}" y="${alto - 10}" class="rotulo-agua">Mar del Sur</text>
      </svg>
    </div>
    <p class="nota pista">Toca un barrio para visitarlo.${j ? ' El tuyo es donde aparece tu personaje.' : ''}</p>
    <ul class="leyenda">
      ${Object.values(ZONAS).map((z) => `<li><i style="background:${z.color}"></i>${esc(z.nombre)}</li>`).join('')}
      <li>👥 Vecinos</li><li>🏪 Tiendas de vecinos</li>
      ${Object.values(RECURSOS).map((r) => `<li>${r.icono} Produce ${r.nombre.toLowerCase()}</li>`).join('')}
    </ul>`;
}

// ---------- Cabecera y navegación ----------
function htmlCabecera() {
  const j = yo();
  const ayuda = '<button data-accion="ir" data-pagina="ayuda" class="plano mini boton-ayuda" aria-label="Preguntas frecuentes" title="Preguntas frecuentes">?</button>';
  if (!usuario) return ayuda;
  if (!j) return `${ayuda}<button data-accion="salir" class="plano mini">${SOLO ? 'Volver' : 'Salir'}</button>`;
  return `
    ${ayuda}
    <span class="quien"><b>${esc(j.nombre)}</b><small>Nivel ${nivel(j)}</small></span>
    <button data-accion="ir" data-pagina="vida" class="mini-avatar" aria-label="Mi vida">${Pixel.avatar(j.aspecto, j.nombre, '', 'busto')}</button>
    <span class="monedero" title="Dinero en mano">${dinero(j.dinero)}</span>
    ${j.oro > 0 || ciudad.prendas.some((p) => p.oro > 0) ? `<button data-accion="ir" data-pagina="vida" data-seccion="avatar" class="oro" title="Oro: para la personalización especial" aria-label="Oro: ${j.oro || 0}">🪙 ${j.oro || 0}</button>` : ''}
    <button data-accion="salir" class="plano mini salir" aria-label="${SOLO ? 'Salir al menú' : 'Cerrar sesión'}">${SOLO ? 'Menú' : 'Salir'}</button>`;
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
  return item('mapa', '🗺', 'Ciudad') + item('barrio', '🏘', 'Barrio') + item('vida', '🧑', 'Mi vida')
    + item('tiendas', '🛍', 'Tiendas') + item('mercado', '⚖', 'Mercado') + item('ranking', '🏆', 'Ranking');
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
        ${SOLO ? '' : '<button type="button" data-accion="olvide" class="plano olvide">¿Olvidaste la contraseña?</button>'}
      </form>
    </div>
    ${htmlOfertaSolo()}
    <p class="nota"><button data-accion="ir" data-pagina="ayuda" class="plano">❓ ¿Cómo se juega? Preguntas frecuentes</button></p>
    <h2 class="titulo-seccion">La ciudad</h2>
    ${htmlMapa()}`;
}

function htmlOfertaSolo() {
  return `<section class="tarjeta modo-solo">
    <div><h3>🎮 Modo un jugador</h3>
      <p class="nota">Juega por tu cuenta, sin registrarte. La ciudad vive en este dispositivo, con vecinos simulados que trabajan, compran y abren tiendas. La primera vez tarda un poco en cargar.</p></div>
    <button data-accion="modoSolo">Jugar en solitario</button>
  </section>`;
}

// Cuenta creada pero todavía sin personaje en la ciudad
function htmlCrearPersonaje() {
  const llena = barriosLibres().length === 0;
  return `
    <div class="acceso">
      <form data-form="registrar" class="tarjeta">
        <h3>Crea tu personaje</h3>
        ${SOLO ? '<p class="nota">Modo un jugador: la partida se guarda solo en este dispositivo.</p>' : ''}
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
    ${empleados.length ? `<p class="nota">Plantilla: ${empleados.slice(0, 8).map((x) => esc(x.nombre)).join(', ')}${empleados.length > 8 ? ` y ${empleados.length - 8} más` : ''}</p>` : ''}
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
      <p class="nota">${inquilinos.length ? `Viven aquí: ${inquilinos.slice(0, 8).map((x) => esc(x.nombre)).join(', ')}${inquilinos.length > 8 ? ` y ${inquilinos.length - 8} más` : ''}` : 'Aún no vive nadie.'}</p>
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
  } else if (t.industria) {
    cuerpo = `<p>${esc(t.industria)}</p>
      ${esMio ? '<button data-accion="ir" data-pagina="vida" data-seccion="industria" class="plano">Ir a la industria</button>' : ''}`;
  } else if (t.actividad) {
    const a = t.actividad;
    cuerpo = `
      <p>${esc(a.texto)} <strong class="efecto">${a.efecto}</strong></p>
      ${esMio ? `<button data-accion="${a.accion || 'ocio'}" data-id="${e.id}">${a.boton} <small>${coste(a)}</small></button>` : `<p class="nota">${coste(a)}</p>`}`;
  }

  return `<article class="tarjeta edificio">
    <h4><span class="edificio-icono">${Pixel.edificio(e.tipo)}</span>${esc(e.nombre)}</h4>
    ${cuerpo}${htmlEmpleo(e, b, esMio)}
  </article>`;
}

function htmlZona(clave, b, esMio, soyAlcalde) {
  const z = ZONAS[clave];
  const edificios = edificiosDe(b).filter((e) => TIPOS[e.tipo] && TIPOS[e.tipo].zona === clave);
  const libres = Math.max(0, z.solares - edificios.length);
  const opciones = Object.entries(TIPOS).filter(([tipo, t]) => t.zona === clave
    && (!dbVieja || !['cine', 'gimnasio', 'biblioteca', 'clinica'].includes(tipo))
    && (!sinV4 || !['mina', 'planta', 'montaje'].includes(tipo)));
  const solar = libres ? `
    <article class="tarjeta solar">
      <h4><span class="edificio-icono">${Pixel.edificio('solar')}</span>${libres} ${libres === 1 ? 'solar libre' : 'solares libres'}</h4>
      ${soyAlcalde ? `<div class="obras">${opciones.map(([tipo, t]) =>
        `<button data-accion="construir" data-tipo="${tipo}" class="plano obra"><span class="obra-dibujo">${Pixel.edificio(tipo)}</span>${t.nombre}<small>${dinero(t.coste)} + ${t.mat} 🧱</small><span class="obra-info" role="tooltip"><b>${t.nombre}</b>${infoObra(tipo).map((x) => `<span>${x}</span>`).join('')}</span></button>`).join('')}</div>`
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
          : j && !mia ? `<button data-accion="comprarEn" data-tienda="${t.id}" data-producto="${p.id}" class="precio-boton">${dinero(o.precio)}</button>`
          : `<span>${dinero(o.precio)}</span>`}</li>`;
    }).join('')}</ul>` : ''}
    ${htmlAnunciosTienda(t)}
    ${!ofertas.length && !ciudad.anuncios.some((n) => n.tienda === t.id && n.cantidad > 0) ? '<p class="nota">El escaparate está vacío todavía.</p>' : ''}
  </article>`;
}

// Tiempo que falta hasta una fecha, en corto: «3 d 4 h», «5 h 12 min»
function quedan(fecha) {
  const min = Math.max(0, Math.round((new Date(fecha) - Date.now()) / 60000));
  if (min >= 1440) return `${Math.floor(min / 1440)} d ${Math.floor((min % 1440) / 60)} h`;
  if (min >= 60) return `${Math.floor(min / 60)} h ${min % 60} min`;
  return `${min} min`;
}

// Elecciones a la alcaldía: candidatos, votos y urna
function htmlElecciones(b, esMio) {
  if (sinV7 || !b.eleccion_fin) return '';
  const j = yo();
  const deAqui = (id) => ciudad.jugadores.find((x) => x.id === id && x.barrio === b.id);
  const cands = ciudad.candidatos.filter((c) => c.barrio === b.id && deAqui(c.jugador));
  const votos = ciudad.votos.filter((v) => v.barrio === b.id && deAqui(v.votante) && cands.some((c) => c.jugador === v.candidato));
  const cuenta = (id) => votos.filter((v) => v.candidato === id).length;
  cands.sort((x, y) => cuenta(y.jugador) - cuenta(x.jugador) || new Date(x.creado) - new Date(y.creado));
  const miVoto = j && votos.find((v) => v.votante === j.id);
  const soyCandidato = j && cands.find((c) => c.jugador === j.id);
  const conCasa = esMio && !!j.casa;
  const alcalde = ciudad.jugadores.find((x) => x.id === b.alcalde);
  const cerrada = new Date(b.eleccion_fin) <= new Date();
  const total = votos.length;

  const fila = (c) => {
    const x = deAqui(c.jugador);
    const n = cuenta(c.jugador);
    const votado = miVoto && miVoto.candidato === c.jugador;
    return `<li class="candidato${votado ? ' votado' : ''}">
      <div class="aspirante"><strong>${esc(x.nombre)}</strong> <span class="nota">Nv ${nivel(x)}${b.alcalde === x.id ? ' · alcalde actual' : ''}</span>
        ${c.lema ? `<em>«${esc(c.lema)}»</em>` : ''}</div>
      <div class="recuento"><span class="barra-votos"><span style="width:${total ? Math.round(n * 100 / total) : 0}%"></span></span>
        <span class="n">${n} ${n === 1 ? 'voto' : 'votos'}</span></div>
      ${conCasa ? (votado ? '<span class="chip tu-voto">✓ Tu voto</span>'
        : `<button data-accion="votar" data-candidato="${c.jugador}" class="plano">${miVoto ? 'Cambiar voto' : 'Votar'}</button>`) : ''}
    </li>`;
  };

  return `<section class="tarjeta elecciones">
    <div class="elec-cab"><h3>🗳 Elecciones a la alcaldía</h3>
      <span class="chip">${cerrada ? 'Recuento en marcha' : `Recuento en ${quedan(b.eleccion_fin)}`}</span></div>
    <p class="nota">Alcalde: <strong>${alcalde ? esc(alcalde.nombre) : 'vacante'}</strong>. Gana quien tenga más votos el día del recuento; si nadie recibe votos, el alcalde continúa.
      Votan y se presentan los vecinos con casa en el barrio.</p>
    ${cands.length ? `<ul class="candidatos">${cands.map(fila).join('')}</ul>`
      : '<p class="nota vacio">Todavía no se ha presentado nadie.</p>'}
    ${!esMio ? '' : !conCasa ? '<p class="nota">Alquila una vivienda en el barrio para poder votar o presentarte.</p>' : `
      <form data-form="presentarse" class="fila">
        <label>${soyCandidato ? 'Tu lema de campaña' : 'Preséntate: tu lema de campaña'}
          <input name="lema" maxlength="80" placeholder="Menos impuestos y más parques" value="${soyCandidato ? esc(soyCandidato.lema) : ''}"></label>
        <button>${soyCandidato ? 'Cambiar lema' : `Presentarme (${dinero(50)})`}</button>
        ${soyCandidato ? '<button type="button" data-accion="retirarCandidatura" class="plano">Retirar candidatura</button>' : ''}
      </form>`}
  </section>`;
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
        <h3>🏛 Alcaldía</h3>
        <p class="nota">Construye en los solares libres de cada zona (cuesta fondos y materiales) y comercia con el excedente en el Mercado.</p>
        <form data-form="impuesto" class="fila">
          <label>Impuesto sobre salarios y ventas (0–${CFG.impuestoMax} %)
            <input name="valor" type="number" min="0" max="${CFG.impuestoMax}" value="${b.impuesto}"></label>
          <button>Aplicar</button>
        </form>
      </section>` : ''}
    ${htmlElecciones(b, esMio)}
    ${['residencial', 'comercial', 'industrial', 'verde'].map((z) => htmlZona(z, b, esMio, soyAlcalde)).join('')}`;

  const comercios = dbVieja ? `<p class="nota vacio">${AVISO_DB}</p>` : `
    <p class="nota">Las tiendas de los vecinos venden cosas que no hay en la tienda municipal, y puedes comprar en ellas aunque no vivas aquí.</p>
    ${tiendas.length ? `<div class="rejilla">${tiendas.map(htmlTienda).join('')}</div>`
      : `<p class="nota vacio">Nadie ha abierto tienda en ${esc(b.nombre)} todavía.${esMio ? ' Abre la primera desde la pestaña Tiendas.' : ''}</p>`}`;

  const genteHtml = `
    <h3 class="titulo-seccion">🏡 La calle del barrio</h3>
    ${sinV4 ? `<ul class="vecinos">${gente.map((x) => `<li class="chip">${esc(x.nombre)} · Nv ${nivel(x)}</li>`).join('')}</ul>` : htmlCalle(gente, b)}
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
    </div>`;

  return `
    <section class="placa" style="--color:${esc(b.color)}">
      ${Pixel.panorama(edificiosDe(b).filter((e) => TIPOS[e.tipo]).map((e) => e.tipo))}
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
      ${pestana('lugares', 'Lugares')}${pestana('tiendas', `Tiendas de vecinos${tiendas.length ? ` (${tiendas.length})` : ''}`)}${pestana('gente', 'Vecinos y chat')}
    </div>
    ${seccion === 'lugares' ? lugares : seccion === 'tiendas' ? comercios : genteHtml}`;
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
    ${sinV4 ? '' : htmlVentaArticulos(t)}
    <button data-accion="cerrarTienda" class="plano peligro">Cerrar la tienda</button>
  </section>`;
}

function htmlTiendas() {
  const j = yo();
  if (dbVieja) return `<h2 class="titulo-seccion">🛍 Tiendas</h2><p class="nota vacio">${AVISO_DB}</p>`;
  const otras = ciudad.tiendas.filter((t) => t.dueno !== j.id)
    .sort((a, c) => (c.barrio === j.barrio) - (a.barrio === j.barrio) || c.ventas - a.ventas);
  return `
    <h2 class="titulo-seccion">🛍 Tu tienda</h2>
    ${htmlMiTienda()}
    <h2 class="titulo-seccion">Tiendas de la ciudad</h2>
    ${otras.length ? `<div class="rejilla">${otras.map(htmlTienda).join('')}</div>`
      : '<p class="nota vacio">Todavía no hay más tiendas abiertas. Cuando otros vecinos abran la suya, aparecerán aquí.</p>'}
    ${sinV4 ? '' : htmlConcesionario()}`;
}

function htmlMercado() {
  const j = yo();
  const b = barrioPorId(j.barrio);
  const soyAlcalde = b.alcalde === j.id;
  return `
    <h2 class="titulo-seccion">⚖ Mercado central</h2>
    <p class="nota">Aquí los barrios compran lo que les falta y venden lo que les sobra. El precio sube cuando el mercado tiene pocas existencias y baja cuando sobran.
      ${soyAlcalde ? `Operas con los fondos de ${esc(b.nombre)}: <strong>${dinero(b.fondos)}</strong>.` : 'Solo el alcalde de cada barrio puede comprar y vender.'}</p>
    <div class="rejilla">
      ${ciudad.mercado.map((m) => {
        const r = RECURSOS[m.recurso] || { icono: '', nombre: m.recurso };
        const precio = precioMercado(m);
        const tendencia = precio > m.base ? '📈 caro' : precio < m.base ? '📉 barato' : '➡ normal';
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
  const buscados = ciudad.jugadores.filter((x) => x.fama > 0).sort((a, c) => c.fama - a.fama).slice(0, 10);
  const medalla = (i) => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
  return `
    ${sinV14 ? '' : htmlTemporada(j)}
    <h2 class="titulo-seccion">🏆 Barrios más prósperos</h2>
    <p class="nota">La prosperidad suma los fondos, el valor del almacén, los edificios, las tiendas y los vecinos.</p>
    <div class="tabla-marco"><table>
      <thead><tr><th></th><th>Barrio</th><th>Alcalde</th><th>Vecinos</th><th>Edificios</th><th>Prosperidad</th></tr></thead>
      <tbody>${barrios.map(({ b, p }, i) => `<tr class="${j && j.barrio === b.id ? 'mio' : ''}">
        <td>${medalla(i)}</td><td>${esc(b.nombre)}</td><td>${b.alcalde ? esc(nombreDe(b.alcalde) || '—') : '—'}</td>
        <td>${vecinos(b).length}</td><td>${edificiosDe(b).length}</td><td>${p}</td></tr>`).join('')}</tbody>
    </table></div>
    ${ciudad.bandas.length ? `
    <h2 class="titulo-seccion">🤝 Bandas con más respeto</h2>
    <div class="tabla-marco"><table>
      <thead><tr><th></th><th>Banda</th><th>Jefe</th><th>Miembros</th><th>Respeto</th></tr></thead>
      <tbody>${[...ciudad.bandas].sort((a, c) => c.respeto - a.respeto).slice(0, 10).map((k, i) => `<tr class="${j && j.banda === k.id ? 'mio' : ''}">
        <td>${medalla(i)}</td><td>${esc(k.nombre)}</td><td>${esc(nombreDe(k.jefe) || '—')}</td>
        <td>${ciudad.jugadores.filter((x) => x.banda === k.id).length}</td><td>${k.respeto}</td></tr>`).join('')}</tbody>
    </table></div>` : ''}
    <h2 class="titulo-seccion">💰 Jugadores más ricos</h2>
    <div class="tabla-marco"><table>
      <thead><tr><th></th><th>Jugador</th><th>Barrio</th><th>Nivel</th><th>Patrimonio</th></tr></thead>
      <tbody>${jugadores.map(({ x, p }, i) => `<tr class="${j && j.id === x.id ? 'mio' : ''}">
        <td>${medalla(i)}</td><td><button data-accion="verVecino" data-id="${x.id}" class="enlace-nombre">${esc(x.nombre)}</button></td><td>${esc((barrioPorId(x.barrio) || {}).nombre || '')}</td>
        <td>${nivel(x)}</td><td>${dinero(p)}</td></tr>`).join('')}</tbody>
    </table></div>
    ${tiendas.length ? `
    <h2 class="titulo-seccion">🛍 Tiendas que más venden</h2>
    <div class="tabla-marco"><table>
      <thead><tr><th></th><th>Tienda</th><th>Dueño</th><th>Barrio</th><th>Ventas</th><th>Ingresos</th></tr></thead>
      <tbody>${tiendas.map((t, i) => `<tr class="${j && t.dueno === j.id ? 'mio' : ''}">
        <td>${medalla(i)}</td><td>${esc(t.icono)} ${esc(t.nombre)}</td><td>${esc(nombreDe(t.dueno) || '—')}</td>
        <td>${esc((barrioPorId(t.barrio) || {}).nombre || '')}</td><td>${t.ventas}</td><td>${dinero(t.ingresos)}</td></tr>`).join('')}</tbody>
    </table></div>` : ''}
    ${buscados.length ? `
    <h2 class="titulo-seccion">🕶 Los más buscados</h2>
    <div class="tabla-marco"><table>
      <thead><tr><th></th><th>Jugador</th><th>Barrio</th><th>Fama</th><th>Rango</th></tr></thead>
      <tbody>${buscados.map((x, i) => `<tr class="${j && j.id === x.id ? 'mio' : ''}">
        <td>${medalla(i)}</td><td><button data-accion="verVecino" data-id="${x.id}" class="enlace-nombre">${esc(x.nombre)}</button></td><td>${esc((barrioPorId(x.barrio) || {}).nombre || '')}</td>
        <td>${x.fama}</td><td>${rangoCriminal(x.fama)}</td></tr>`).join('')}</tbody>
    </table></div>` : ''}`;
}

function pintar() {
  // Recordar lo que se esté escribiendo para no perderlo al repintar
  const activo = document.activeElement;
  const foco = activo && activo.name && activo.form && activo.form.dataset.form
    ? { form: activo.form.dataset.form, clave: activo.form.dataset.clave, name: activo.name, value: activo.value }
    : null;

  $('#estado-jugador').innerHTML = htmlCabecera();
  $('#medidores').innerHTML = htmlMedidores() + (yo() && !sinV14 ? htmlEventoCiudad() : '');
  // El monedero da un saltito cuando cambia el dinero
  const jj = yo();
  if (jj) { if (pintar.dinero !== undefined && pintar.dinero !== jj.dinero) { const m = $('.monedero'); if (m) m.classList.add(jj.dinero > pintar.dinero ? 'sube' : 'baja'); } pintar.dinero = jj.dinero; }
  $('#nav').innerHTML = htmlNav();
  const j = yo();
  document.body.classList.toggle('con-nav', !!j);
  let html;
  const volverAyuda = `<button data-accion="ir" data-pagina="${j ? 'barrio' : 'mapa'}" class="plano volver">← Volver al juego</button>`;
  if (vista.pagina === 'ayuda' && $('#ayuda')) return;   // no cerrar las respuestas abiertas al llegar novedades
  if (recuperando && usuario) html = `
    <form data-form="nuevaClave" class="tarjeta nueva-clave">
      <h3>Elige una contraseña nueva</h3>
      <label>Contraseña nueva <input name="clave" type="password" minlength="6" required autocomplete="new-password"></label>
      <label>Repítela <input name="clave2" type="password" minlength="6" required autocomplete="new-password"></label>
      <div class="fila"><button>Guardar contraseña</button>
        <button type="button" data-accion="cancelarClave" class="plano">Ahora no</button></div>
    </form>`;
  else if (vista.pagina === 'ayuda') html = volverAyuda + htmlAyuda() + volverAyuda;
  else if (errorCarga) html = `<p class="nota vacio">No se pudo cargar la ciudad: ${esc(errorCarga)}</p>${SOLO ? '' : htmlOfertaSolo()}`;
  else if (!usuario) html = vista.pagina === 'barrio' && barrioPorId(vista.barrio)
    ? `<button data-accion="ir" data-pagina="mapa" class="plano volver">← Volver al mapa</button>${htmlBarrio(barrioPorId(vista.barrio))}`
    : htmlAcceso();
  else if (!j) html = htmlCrearPersonaje();
  else {
    const b = vista.pagina === 'barrio' ? barrioPorId(vista.barrio) : null;
    html = (dbVieja ? `<p class="evento"><span class="evento-icono">🛠</span><span><strong>Hay novedades por activar</strong><br>Oficios nuevos, más ocio y tiendas propias aparecerán cuando se ejecute de nuevo schema.sql en Supabase.</span></p>`
      : sinV4 ? `<p class="evento"><span class="evento-icono">🛠</span><span><strong>Hay novedades por activar</strong><br>La industria, los bajos fondos y los avatares aparecerán cuando se ejecute de nuevo schema.sql en Supabase.</span></p>` : sinV7 ? `<p class="evento"><span class="evento-icono">🗳</span><span><strong>Hay novedades por activar</strong><br>Las elecciones a la alcaldía aparecerán cuando se ejecute de nuevo schema.sql en Supabase.</span></p>` : '')
      + htmlCarcel(j) + htmlHospital(j) + htmlDeViaje(j) + (
      b ? htmlBarrio(b)
      : vista.pagina === 'vida' ? htmlVida()
      : vista.pagina === 'tiendas' ? htmlTiendas()
      : vista.pagina === 'mercado' ? htmlMercado()
      : vista.pagina === 'ranking' ? htmlRanking()
      : vista.pagina === 'vecino' ? htmlVecino()
      : htmlMapa());
  }
  $('#app').innerHTML = html;
  // Con muchas pestañas, dejar a la vista la que está abierta
  const pest = $('.segmentos .activa');
  if (pest && pest.parentElement.scrollWidth > pest.parentElement.clientWidth) {
    pest.parentElement.scrollLeft = pest.offsetLeft - (pest.parentElement.clientWidth - pest.offsetWidth) / 2;
  }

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
    revisarAvisos();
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
  if (SOLO) {
    document.body.classList.add('modo-un-jugador');
    $('#app').innerHTML = '<p class="nota vacio">Preparando tu ciudad… La primera vez puede tardar medio minuto.</p>';
    try {
      sb = await Solo.crear(recargarPronto);
    } catch (e) {
      $('#app').innerHTML = `<p class="nota vacio">No se pudo arrancar el modo un jugador en este navegador (${esc(e.message || e)}).</p>
        <p class="pie-sesion"><button data-accion="salir" class="plano">Volver al modo en línea</button></p>`;
      return;
    }
  } else {
    recuperando = /type=recovery/.test(location.hash);
    sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    sb.auth.onAuthStateChange((evento, sesion) => {
      if (evento !== 'PASSWORD_RECOVERY') return;
      recuperando = true;
      usuario = sesion ? sesion.user : usuario;
      pintar();
    });
  }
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
  let estabaPreso = false;
  let estabaFuera = false;
  let estabaEnRuta = false;
  let eventoAvisado = (sinV14 ? null : eventoCiudadEn(new Date()) || {}).tipo || null;
  setInterval(() => {
    $('#estado-jugador').innerHTML = htmlCabecera(); $('#medidores').innerHTML = htmlMedidores();
    const j = yo();
    const preso = !!(j && ((j.carcel_hasta && new Date(j.carcel_hasta) > new Date()) || (j.hospital_hasta && new Date(j.hospital_hasta) > new Date())));
    if (estabaPreso && !preso && !ocupado) pintar();
    estabaPreso = preso;
    // La expedición avanza: mover la cuenta atrás y avisar cuando el personaje vuelve
    const fuera = !!(j && j.explora_fin && new Date(j.explora_fin) > new Date());
    const cuenta = $('#cuenta-explora');
    if (cuenta && fuera) cuenta.textContent = quedan(j.explora_fin);
    if (estabaFuera && !fuera && j && j.explora_lugar) { avisar('Tu personaje ha vuelto de explorar: recoge lo que ha encontrado en Mi vida › Explorar.'); if (!ocupado) pintar(); }
    estabaFuera = fuera;
    // Viajes: la cuenta atrás y el aviso de llegada
    const enRuta = !!(j && j.viaje_hasta && new Date(j.viaje_hasta) > new Date());
    const ce = $('#cuenta-evento'); const ev = sinV14 ? null : eventoCiudadEn(new Date());
    if (ce && ev) ce.textContent = quedan(ev.fin); else if (!!ce !== !!ev && yo()) pintar();
    if (ev && ev.tipo !== eventoAvisado && yo()) notificar(`${EVENTOS_CIUDAD[ev.tipo].icono} ${EVENTOS_CIUDAD[ev.tipo].nombre}: ${EVENTOS_CIUDAD[ev.tipo].efecto}.`);
    eventoAvisado = ev ? ev.tipo : null;
    const cv = $('#cuenta-viaje');
    if (cv && enRuta) cv.textContent = quedan(j.viaje_hasta);
    if (estabaEnRuta && !enRuta && j && j.viaje_destino && !ocupado) {
      if (j.viaje_fase === 'vuelta') rpc('actualizar').then(cargar).then(pintar).catch(() => {}); else pintar();
    }
    estabaEnRuta = enRuta;
  }, 5000);

  // El mapa cambia de forma entre móvil y pantalla ancha
  let eraEstrecho = MAPA.estrecho();
  window.addEventListener('resize', () => {
    if (MAPA.estrecho() === eraEstrecho) return;
    eraEstrecho = MAPA.estrecho();
    if (vista.pagina === 'mapa' && !ocupado) pintar();
  });
})();
