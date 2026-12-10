'use strict';

// Las reglas del juego viven en la base de datos (supabase/schema.sql).
// Estos valores solo se usan para mostrar textos y deben coincidir con ellas.
const CFG = {
  impuestoMax: 30,
  energiaConCasa: 100,
  energiaSinCasa: 60,
  energiaPorTurno: 25,
  msPorEnergia: 30 * 1000,
  costes: { vivienda: 300, tienda: 400, empresa: 500 },
};

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let ciudad = { barrios: [], edificios: [], jugadores: [], productos: [], registro: [] };
let usuario = null;           // cuenta con sesión iniciada (o null)
let vista = { barrio: null }; // barrio abierto en pantalla (null = mapa)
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
  return m;
}

// ---------- Consultas ----------
const yo = () => (usuario ? ciudad.jugadores.find((j) => j.id === usuario.id) : null) || null;
const barrioPorId = (id) => ciudad.barrios.find((b) => b.id === id);
const nombreDe = (id) => (ciudad.jugadores.find((j) => j.id === id) || {}).nombre;
const vecinos = (b) => ciudad.jugadores.filter((j) => j.barrio === b.id);
const barriosLibres = () => ciudad.barrios.filter((b) => !b.alcalde);
const energiaMax = (j) => (j.casa ? CFG.energiaConCasa : CFG.energiaSinCasa);

// Energía estimada ahora mismo (el servidor hace la misma cuenta al actuar)
function energiaAhora(j) {
  const puntos = Math.floor((Date.now() - new Date(j.energia_ts).getTime()) / CFG.msPorEnergia);
  return Math.min(energiaMax(j), j.energia + Math.max(0, puntos));
}

// ---------- Datos ----------
async function cargar() {
  const [barrios, edificios, jugadores, productos, registro] = await Promise.all([
    sb.from('barrios').select('*').order('id'),
    sb.from('edificios').select('*').order('creado'),
    sb.from('jugadores').select('*'),
    sb.from('productos').select('*').order('id'),
    sb.from('registro').select('*').order('id', { ascending: false }).limit(300),
  ]);
  const fallo = [barrios, edificios, jugadores, productos, registro].find((r) => r.error);
  if (fallo) { errorCarga = mensajeError(fallo.error); return; }
  errorCarga = null;
  ciudad = {
    barrios: barrios.data, edificios: edificios.data, jugadores: jugadores.data,
    productos: productos.data, registro: registro.data,
  };
}

async function rpc(nombre, args) {
  const { data, error } = await sb.rpc(nombre, args);
  if (error) throw error;
  return data;
}

// ---------- Acciones ----------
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
    vista.barrio = null;
  },

  async registrar(form) {
    const args = { p_nombre: form.nombre.value.trim() };
    if (form.barrio) args.p_barrio = Number(form.barrio.value);
    await rpc('registrar', args);
    await cargar();
    const j = yo();
    if (!j) return;
    const b = barrioPorId(j.barrio);
    vista.barrio = b.id;
    avisar(b.alcalde === j.id ? `Se te ha adjudicado ${b.nombre}. ¡Eres su alcalde!` : `Bienvenido a ${b.nombre}.`);
  },

  verMapa() { vista.barrio = null; },
  verBarrio(_, d) { vista.barrio = Number(d.barrio); },

  alquilar: (_, d) => rpc('alquilar', { p_edificio: d.id }),
  dejarCasa: () => rpc('dejar_casa'),
  contratar: (_, d) => rpc('contratar', { p_edificio: d.id }),
  dimitir: () => rpc('dimitir'),
  async trabajar() {
    const cobrado = await rpc('trabajar');
    avisar(`Turno hecho: +${dinero(cobrado)} después de impuestos.`);
  },
  comprar: (_, d) => rpc('comprar', { p_producto: Number(d.producto) }),
  construir: (_, d) => rpc('construir', { p_tipo: d.tipo }),
  impuesto: (form) => rpc('fijar_impuesto', { p_valor: Math.round(Number(form.valor.value) || 0) }),
};
const SOLO_VISTA = ['verMapa', 'verBarrio'];

// ---------- Pantallas ----------
function htmlCabecera() {
  const j = yo();
  if (!usuario) return '';
  if (!j) return '<button data-accion="salir" class="plano">Salir</button>';
  return `
    <span class="chip">👤 ${esc(j.nombre)}</span>
    <span class="chip">💰 ${dinero(j.dinero)}</span>
    <span class="chip">⚡ ${energiaAhora(j)}/${energiaMax(j)}</span>
    <button data-accion="salir" class="plano">Salir</button>`;
}

function htmlMapa() {
  const j = yo();
  return `
    <div class="mapa">
      ${ciudad.barrios.map((b) => {
        const n = vecinos(b).length;
        const mio = j && j.barrio === b.id;
        return `
          <button class="parcela ${mio ? 'mio' : ''}" style="--color:${esc(b.color)}" data-accion="verBarrio" data-barrio="${b.id}">
            <strong>${esc(b.nombre)}</strong>
            <span>${b.alcalde ? `Alcalde: ${esc(nombreDe(b.alcalde) || '—')}` : 'Sin adjudicar'}</span>
            <span>${n} ${n === 1 ? 'vecino' : 'vecinos'}</span>
            ${mio ? '<em>Tu barrio</em>' : ''}
          </button>`;
      }).join('')}
    </div>`;
}

function htmlAcceso() {
  const libres = barriosLibres().length;
  return `
    <section class="intro">
      <p>Regístrate y recibe tu barrio. Vive, trabaja y haz crecer su economía.</p>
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

function htmlEdificio(e, esMio) {
  const j = yo();
  if (e.tipo === 'vivienda') {
    const inquilinos = ciudad.jugadores.filter((x) => x.casa === e.id);
    const vivoAqui = esMio && j.casa === e.id;
    return `
      <article class="tarjeta edificio">
        <h3>🏠 ${esc(e.nombre)}</h3>
        <p>Alquiler: ${dinero(e.alquiler)}/día · ${inquilinos.length}/${e.capacidad} pisos ocupados</p>
        <p class="nota">${inquilinos.length ? `Viven aquí: ${inquilinos.map((x) => esc(x.nombre)).join(', ')}` : 'Aún no vive nadie.'}</p>
        ${esMio ? (vivoAqui
          ? '<button data-accion="dejarCasa" class="plano">Dejar el piso</button>'
          : `<button data-accion="alquilar" data-id="${e.id}">Alquilar piso</button>`) : ''}
      </article>`;
  }
  if (e.tipo === 'tienda') {
    return `
      <article class="tarjeta edificio">
        <h3>🛒 ${esc(e.nombre)}</h3>
        <ul class="productos">
          ${ciudad.productos.map((p) => `
            <li><span>${esc(p.nombre)} <small>+${p.energia} ⚡</small></span>
              ${esMio ? `<button data-accion="comprar" data-producto="${p.id}">${dinero(p.precio)}</button>`
                      : `<span>${dinero(p.precio)}</span>`}</li>`).join('')}
        </ul>
      </article>`;
  }
  const empleados = ciudad.jugadores.filter((x) => x.trabajo === e.id);
  const trabajoAqui = esMio && j.trabajo === e.id;
  return `
    <article class="tarjeta edificio">
      <h3>🏭 ${esc(e.nombre)}</h3>
      <p>${esc(e.puesto)} · ${dinero(e.salario)} por turno · ${empleados.length}/${e.plazas} plazas</p>
      <p class="nota">${empleados.length ? `Plantilla: ${empleados.map((x) => esc(x.nombre)).join(', ')}` : 'Sin empleados todavía.'}</p>
      ${esMio ? (trabajoAqui
        ? `<button data-accion="trabajar">Trabajar un turno (−${CFG.energiaPorTurno} ⚡)</button>
           <button data-accion="dimitir" class="plano">Dimitir</button>`
        : `<button data-accion="contratar" data-id="${e.id}">Pedir el puesto</button>`) : ''}
    </article>`;
}

function htmlBarrio(b) {
  const j = yo();
  const esMio = !!j && j.barrio === b.id;
  const soyAlcalde = esMio && b.alcalde === j.id;
  const porTipo = (t) => ciudad.edificios
    .filter((e) => e.barrio === b.id && e.tipo === t)
    .map((e) => htmlEdificio(e, esMio)).join('');
  const registro = ciudad.registro.filter((r) => r.barrio === b.id).slice(0, 30);
  return `
    <nav class="migas"><button data-accion="verMapa" class="plano">← Mapa de la ciudad</button></nav>
    <section class="cabecera-barrio" style="--color:${esc(b.color)}">
      <h2>${esc(b.nombre)}</h2>
      <div class="datos">
        <span>Alcalde: <strong>${b.alcalde ? esc(nombreDe(b.alcalde) || '—') : '—'}</strong></span>
        <span>Fondos: <strong>${dinero(b.fondos)}</strong></span>
        <span>Impuestos: <strong>${b.impuesto}%</strong></span>
        <span>Vecinos: <strong>${vecinos(b).length}</strong></span>
      </div>
    </section>
    ${!esMio && j ? '<p class="nota">Estás de visita: solo puedes vivir, trabajar y comprar en tu propio barrio.</p>' : ''}
    ${soyAlcalde ? `
      <section class="tarjeta alcaldia">
        <h3>🏛️ Alcaldía</h3>
        <div class="fila">
          <button data-accion="construir" data-tipo="vivienda">Construir viviendas (${dinero(CFG.costes.vivienda)})</button>
          <button data-accion="construir" data-tipo="tienda">Abrir tienda (${dinero(CFG.costes.tienda)})</button>
          <button data-accion="construir" data-tipo="empresa">Crear empresa (${dinero(CFG.costes.empresa)})</button>
        </div>
        <form data-form="impuesto" class="fila">
          <label>Impuestos (0–${CFG.impuestoMax}%)
            <input name="valor" type="number" min="0" max="${CFG.impuestoMax}" value="${b.impuesto}"></label>
          <button>Aplicar</button>
        </form>
      </section>` : ''}
    <h3 class="titulo-seccion">Viviendas</h3><div class="rejilla">${porTipo('vivienda')}</div>
    <h3 class="titulo-seccion">Tiendas</h3><div class="rejilla">${porTipo('tienda')}</div>
    <h3 class="titulo-seccion">Trabajos</h3><div class="rejilla">${porTipo('empresa')}</div>
    <h3 class="titulo-seccion">Vida del barrio</h3>
    <ul class="registro">
      ${registro.length ? registro.map((r) =>
        `<li><time>${new Date(r.t).toLocaleString('es')}</time> ${esc(r.texto)}</li>`).join('')
        : '<li>Todavía no ha pasado nada.</li>'}
    </ul>`;
}

function pintar() {
  $('#estado-jugador').innerHTML = htmlCabecera();
  const b = vista.barrio !== null ? barrioPorId(vista.barrio) : null;
  let html;
  if (errorCarga) {
    html = `<p class="nota">No se pudo cargar la ciudad: ${esc(errorCarga)}</p>`;
  } else if (b) html = htmlBarrio(b);
  else if (yo()) html = `<h2 class="titulo-seccion">La ciudad</h2>${htmlMapa()}`;
  else if (usuario) html = htmlCrearPersonaje();
  else html = htmlAcceso();
  $('#app').innerHTML = html;
}

let ocupado = false;
async function ejecutar(nombre, a, b) {
  if (!acciones[nombre] || ocupado) return;
  if (SOLO_VISTA.includes(nombre)) { acciones[nombre](a, b); pintar(); return; }
  ocupado = true;
  try {
    await acciones[nombre](a, b);
  } catch (e) {
    // Si algo falla, se deja la pantalla como está (no se borra lo escrito)
    avisar(mensajeError(e));
    ocupado = false;
    return;
  }
  await cargar();
  if (yo() && vista.barrio === null && ['crearCuenta', 'entrar'].includes(nombre)) vista.barrio = yo().barrio;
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
    // No repintar mientras alguien escribe en un formulario
    const activo = document.activeElement;
    if (activo && $('#app').contains(activo) && /^(INPUT|SELECT)$/.test(activo.tagName)) {
      $('#estado-jugador').innerHTML = htmlCabecera();
    } else {
      pintar();
    }
  }, 400);
}

// ---------- Arranque ----------
document.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-accion]');
  if (btn) ejecutar(btn.dataset.accion, null, btn.dataset);
});
document.addEventListener('submit', (ev) => {
  const form = ev.target.closest('[data-form]');
  if (!form) return;
  ev.preventDefault();
  ejecutar(form.dataset.form, form);
});

(async function iniciar() {
  const { data } = await sb.auth.getSession();
  usuario = data.session ? data.session.user : null;
  await cargar();
  if (yo()) {
    // Pone al día alquileres y energía tras el tiempo sin jugar
    try { await rpc('actualizar'); await cargar(); } catch (e) { /* se reintentará al actuar */ }
    vista.barrio = yo().barrio;
  }
  pintar();

  sb.channel('ciudad')
    .on('postgres_changes', { event: '*', schema: 'public' }, recargarPronto)
    .subscribe();

  // La energía sube sola: refrescar la cabecera de vez en cuando
  setInterval(() => { $('#estado-jugador').innerHTML = htmlCabecera(); }, 5000);
})();
