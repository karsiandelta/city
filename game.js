'use strict';

// ---------- Configuración del juego ----------
const CFG = {
  dineroInicial: 100,
  fondosIniciales: 500,
  impuestoInicial: 10,       // %
  impuestoMax: 30,
  energiaConCasa: 100,
  energiaSinCasa: 60,
  energiaPorTurno: 25,
  msPorEnergia: 30 * 1000,   // 1 punto de energía cada 30 s
  msAlquiler: 24 * 60 * 60 * 1000, // el alquiler se cobra cada día real
  costes: { vivienda: 300, tienda: 400, empresa: 500 },
};

const BARRIOS = [
  ['El Puerto', '#2f7fb8'], ['La Colina', '#6a9a3b'], ['Mercado Viejo', '#c9793a'],
  ['Las Fábricas', '#7b7f8c'], ['El Jardín', '#3e9c78'], ['La Estación', '#a8623f'],
  ['Barrio Alto', '#8a5fb0'], ['La Ribera', '#3b93a8'], ['Los Olivos', '#8e9440'],
  ['San Telmo', '#b8576a'], ['El Faro', '#c29a2e'], ['Villa Norte', '#5870b8'],
];

const PRODUCTOS = [
  { nombre: 'Pan', precio: 5, energia: 10 },
  { nombre: 'Café', precio: 8, energia: 15 },
  { nombre: 'Menú del día', precio: 15, energia: 35 },
];

const NOMBRES = {
  vivienda: ['Bloque', 'Residencial', 'Edificio', 'Torre'],
  tienda: ['Mercado', 'Colmado', 'Bazar', 'Ultramarinos'],
  empresa: ['Taller', 'Oficina', 'Almacén', 'Fábrica'],
};
const PUESTOS = ['Operario', 'Administrativo', 'Mozo de almacén', 'Técnico'];

let estado = null;
let vista = { barrio: null }; // barrio abierto en pantalla (null = mapa)

// ---------- Utilidades ----------
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const dinero = (n) => `${Math.floor(n)} ¤`;
let nextId = () => `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function hash(texto) {
  const datos = new TextEncoder().encode(texto);
  const buf = await crypto.subtle.digest('SHA-256', datos);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

let avisoTimer;
function avisar(msg) {
  const el = $('#aviso');
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => el.classList.remove('visible'), 2800);
}

// ---------- Creación de la ciudad ----------
function crearEdificio(tipo, n) {
  const nombre = `${NOMBRES[tipo][n % NOMBRES[tipo].length]} ${n + 1}`;
  const base = { id: nextId(), tipo, nombre };
  if (tipo === 'vivienda') return { ...base, capacidad: 6, alquiler: 20, inquilinos: [] };
  if (tipo === 'tienda') return { ...base, productos: PRODUCTOS.map((p) => ({ ...p })) };
  return { ...base, puesto: PUESTOS[n % PUESTOS.length], salario: 40 + n * 5, plazas: 5, empleados: [] };
}

function crearCiudad() {
  return {
    version: 1,
    sesion: null,
    jugadores: {},
    barrios: BARRIOS.map(([nombre, color], id) => ({
      id, nombre, color,
      alcalde: null,
      fondos: CFG.fondosIniciales,
      impuesto: CFG.impuestoInicial,
      edificios: [crearEdificio('vivienda', 0), crearEdificio('tienda', 0), crearEdificio('empresa', 0)],
      registro: [],
    })),
  };
}

// ---------- Consultas ----------
const yo = () => (estado.sesion ? estado.jugadores[estado.sesion] : null);
const barrioDe = (j) => estado.barrios[j.barrio];
const vecinos = (b) => Object.values(estado.jugadores).filter((j) => j.barrio === b.id);
const barriosLibres = () => estado.barrios.filter((b) => !b.alcalde);
const energiaMax = (j) => (j.casa ? CFG.energiaConCasa : CFG.energiaSinCasa);
const edificio = (b, id) => b.edificios.find((e) => e.id === id);

function anotar(b, texto) {
  b.registro.unshift({ t: Date.now(), texto });
  b.registro.length = Math.min(b.registro.length, 30);
}

// ---------- Paso del tiempo ----------
function actualizarJugador(j, ahora) {
  // Energía que se recupera con el tiempo
  const max = energiaMax(j);
  const puntos = Math.floor((ahora - j.energiaTs) / CFG.msPorEnergia);
  if (puntos > 0) {
    j.energia = Math.min(max, j.energia + puntos);
    j.energiaTs += puntos * CFG.msPorEnergia;
  }
  if (j.energia >= max) { j.energia = max; j.energiaTs = ahora; }

  // Alquiler diario
  while (j.casa && ahora - j.alquilerTs >= CFG.msAlquiler) {
    const b = barrioDe(j);
    const casa = edificio(b, j.casa);
    if (!casa) { j.casa = null; break; }
    j.alquilerTs += CFG.msAlquiler;
    if (j.dinero >= casa.alquiler) {
      j.dinero -= casa.alquiler;
      b.fondos += casa.alquiler;
    } else {
      casa.inquilinos = casa.inquilinos.filter((n) => n !== j.nombre);
      j.casa = null;
      anotar(b, `${j.nombre} ha sido desahuciado de ${casa.nombre} por impago.`);
    }
  }
}

function tic() {
  const ahora = Date.now();
  Object.values(estado.jugadores).forEach((j) => actualizarJugador(j, ahora));
}

// ---------- Acciones ----------
const acciones = {
  async registrar(form) {
    const nombre = form.nombre.value.trim();
    const clave = form.clave.value;
    if (nombre.length < 3 || nombre.length > 16) return avisar('El nombre debe tener entre 3 y 16 caracteres.');
    if (clave.length < 4) return avisar('La contraseña debe tener al menos 4 caracteres.');
    const existente = Object.keys(estado.jugadores).find((n) => n.toLowerCase() === nombre.toLowerCase());
    if (existente) return avisar('Ese nombre ya está registrado. Usa "Entrar".');

    const libres = barriosLibres();
    let b;
    let esAlcalde = false;
    if (libres.length) {
      b = libres[0];
      esAlcalde = true;
    } else {
      b = estado.barrios[Number(form.barrio.value)];
      if (!b) return avisar('Elige el barrio al que quieres unirte.');
    }

    const ahora = Date.now();
    estado.jugadores[nombre] = {
      nombre, hash: await hash(`${nombre}:${clave}`),
      barrio: b.id, dinero: CFG.dineroInicial,
      energia: CFG.energiaSinCasa, energiaTs: ahora,
      casa: null, alquilerTs: ahora, trabajo: null,
    };
    if (esAlcalde) {
      b.alcalde = nombre;
      anotar(b, `${nombre} funda el barrio y es su primer alcalde.`);
    } else {
      anotar(b, `${nombre} se une al barrio.`);
    }
    estado.sesion = nombre;
    vista.barrio = b.id;
    avisar(esAlcalde ? `Se te ha adjudicado ${b.nombre}. ¡Eres su alcalde!` : `Bienvenido a ${b.nombre}.`);
  },

  async entrar(form) {
    const nombre = form.nombre.value.trim();
    const real = Object.keys(estado.jugadores).find((n) => n.toLowerCase() === nombre.toLowerCase());
    const j = real && estado.jugadores[real];
    if (!j || j.hash !== await hash(`${real}:${form.clave.value}`)) return avisar('Nombre o contraseña incorrectos.');
    estado.sesion = real;
    vista.barrio = j.barrio;
  },

  salir() { estado.sesion = null; vista.barrio = null; },
  verMapa() { vista.barrio = null; },
  verBarrio(_, d) { vista.barrio = Number(d.barrio); },

  alquilar(_, d) {
    const j = yo(); const b = barrioDe(j); const casa = edificio(b, d.id);
    if (j.casa === casa.id) return;
    if (casa.inquilinos.length >= casa.capacidad) return avisar('No quedan pisos libres en este edificio.');
    if (j.dinero < casa.alquiler) return avisar('No tienes dinero para el primer alquiler.');
    acciones.dejarCasa();
    j.dinero -= casa.alquiler;
    b.fondos += casa.alquiler;
    j.casa = casa.id;
    j.alquilerTs = Date.now();
    casa.inquilinos.push(j.nombre);
    anotar(b, `${j.nombre} se muda a ${casa.nombre}.`);
  },

  dejarCasa() {
    const j = yo(); if (!j.casa) return;
    const casa = edificio(barrioDe(j), j.casa);
    if (casa) casa.inquilinos = casa.inquilinos.filter((n) => n !== j.nombre);
    j.casa = null;
    j.energia = Math.min(j.energia, energiaMax(j));
  },

  contratar(_, d) {
    const j = yo(); const b = barrioDe(j); const emp = edificio(b, d.id);
    if (emp.empleados.length >= emp.plazas) return avisar('No quedan plazas en esta empresa.');
    acciones.dimitir();
    j.trabajo = emp.id;
    emp.empleados.push(j.nombre);
    anotar(b, `${j.nombre} empieza a trabajar de ${emp.puesto.toLowerCase()} en ${emp.nombre}.`);
  },

  dimitir() {
    const j = yo(); if (!j.trabajo) return;
    const emp = edificio(barrioDe(j), j.trabajo);
    if (emp) emp.empleados = emp.empleados.filter((n) => n !== j.nombre);
    j.trabajo = null;
  },

  trabajar() {
    const j = yo(); const b = barrioDe(j); const emp = edificio(b, j.trabajo);
    if (!emp) return;
    if (j.energia < CFG.energiaPorTurno) return avisar('Estás agotado. Come algo o descansa.');
    const impuesto = Math.round(emp.salario * b.impuesto / 100);
    j.energia -= CFG.energiaPorTurno;
    j.energiaTs = Math.max(j.energiaTs, Date.now() - CFG.msPorEnergia + 1);
    j.dinero += emp.salario - impuesto;
    b.fondos += impuesto;
    avisar(`Turno hecho: +${dinero(emp.salario - impuesto)} (impuestos: ${dinero(impuesto)}).`);
  },

  comprar(_, d) {
    const j = yo(); const b = barrioDe(j);
    const p = edificio(b, d.id).productos[Number(d.producto)];
    if (j.dinero < p.precio) return avisar('No te llega el dinero.');
    if (j.energia >= energiaMax(j)) return avisar('Ya tienes la energía al máximo.');
    j.dinero -= p.precio;
    b.fondos += Math.round(p.precio * b.impuesto / 100);
    j.energia = Math.min(energiaMax(j), j.energia + p.energia);
    avisar(`${p.nombre}: +${p.energia} de energía.`);
  },

  // --- Solo el alcalde ---
  construir(_, d) {
    const j = yo(); const b = barrioDe(j);
    if (b.alcalde !== j.nombre) return;
    const coste = CFG.costes[d.tipo];
    if (b.fondos < coste) return avisar('El barrio no tiene fondos suficientes.');
    b.fondos -= coste;
    const n = b.edificios.filter((e) => e.tipo === d.tipo).length;
    const nuevo = crearEdificio(d.tipo, n);
    b.edificios.push(nuevo);
    anotar(b, `El alcalde inaugura ${nuevo.nombre}.`);
  },

  impuesto(form) {
    const j = yo(); const b = barrioDe(j);
    if (b.alcalde !== j.nombre) return;
    const v = Math.max(0, Math.min(CFG.impuestoMax, Math.round(Number(form.valor.value) || 0)));
    b.impuesto = v;
    anotar(b, `El alcalde fija los impuestos en el ${v}%.`);
  },
};

// ---------- Pantallas ----------
function htmlCabecera() {
  const j = yo();
  if (!j) return '';
  return `
    <span class="chip">👤 ${esc(j.nombre)}</span>
    <span class="chip">💰 ${dinero(j.dinero)}</span>
    <span class="chip">⚡ ${j.energia}/${energiaMax(j)}</span>
    <button data-accion="salir" class="plano">Salir</button>`;
}

function htmlMapa() {
  const j = yo();
  return `
    <div class="mapa">
      ${estado.barrios.map((b) => {
        const n = vecinos(b).length;
        const mio = j && j.barrio === b.id;
        return `
          <button class="parcela ${mio ? 'mio' : ''}" style="--color:${b.color}" data-accion="verBarrio" data-barrio="${b.id}">
            <strong>${esc(b.nombre)}</strong>
            <span>${b.alcalde ? `Alcalde: ${esc(b.alcalde)}` : 'Sin adjudicar'}</span>
            <span>${n} ${n === 1 ? 'vecino' : 'vecinos'}</span>
            ${mio ? '<em>Tu barrio</em>' : ''}
          </button>`;
      }).join('')}
    </div>`;
}

function htmlAcceso() {
  const libres = barriosLibres().length;
  const llena = libres === 0;
  return `
    <section class="intro">
      <p>Regístrate y recibe tu barrio. Vive, trabaja y haz crecer su economía.</p>
      <p class="nota">${llena
        ? 'Todos los barrios tienen alcalde: elige a cuál quieres unirte.'
        : `Quedan <strong>${libres}</strong> de ${estado.barrios.length} barrios por adjudicar.`}</p>
    </section>
    <div class="acceso">
      <form data-form="registrar" class="tarjeta">
        <h2>Registrarse</h2>
        <label>Nombre <input name="nombre" maxlength="16" required autocomplete="username"></label>
        <label>Contraseña <input name="clave" type="password" required autocomplete="new-password"></label>
        ${llena ? `<label>Barrio
          <select name="barrio">${estado.barrios.map((b) =>
            `<option value="${b.id}">${esc(b.nombre)} (${vecinos(b).length} vecinos)</option>`).join('')}
          </select></label>` : ''}
        <button>Crear cuenta</button>
      </form>
      <form data-form="entrar" class="tarjeta">
        <h2>Entrar</h2>
        <label>Nombre <input name="nombre" required autocomplete="username"></label>
        <label>Contraseña <input name="clave" type="password" required autocomplete="current-password"></label>
        <button>Entrar</button>
      </form>
    </div>
    <h2 class="titulo-seccion">La ciudad</h2>
    ${htmlMapa()}`;
}

function htmlEdificio(b, e, esMio) {
  const j = yo();
  if (e.tipo === 'vivienda') {
    const vivoAqui = esMio && j.casa === e.id;
    return `
      <article class="tarjeta edificio">
        <h3>🏠 ${esc(e.nombre)}</h3>
        <p>Alquiler: ${dinero(e.alquiler)}/día · ${e.inquilinos.length}/${e.capacidad} pisos ocupados</p>
        <p class="nota">${e.inquilinos.length ? `Viven aquí: ${e.inquilinos.map(esc).join(', ')}` : 'Aún no vive nadie.'}</p>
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
          ${e.productos.map((p, i) => `
            <li><span>${esc(p.nombre)} <small>+${p.energia} ⚡</small></span>
              ${esMio ? `<button data-accion="comprar" data-id="${e.id}" data-producto="${i}">${dinero(p.precio)}</button>`
                      : `<span>${dinero(p.precio)}</span>`}</li>`).join('')}
        </ul>
      </article>`;
  }
  const trabajoAqui = esMio && j.trabajo === e.id;
  return `
    <article class="tarjeta edificio">
      <h3>🏭 ${esc(e.nombre)}</h3>
      <p>${esc(e.puesto)} · ${dinero(e.salario)} por turno · ${e.empleados.length}/${e.plazas} plazas</p>
      <p class="nota">${e.empleados.length ? `Plantilla: ${e.empleados.map(esc).join(', ')}` : 'Sin empleados todavía.'}</p>
      ${esMio ? (trabajoAqui
        ? `<button data-accion="trabajar">Trabajar un turno (−${CFG.energiaPorTurno} ⚡)</button>
           <button data-accion="dimitir" class="plano">Dimitir</button>`
        : `<button data-accion="contratar" data-id="${e.id}">Pedir el puesto</button>`) : ''}
    </article>`;
}

function htmlBarrio(b) {
  const j = yo();
  const esMio = !!j && j.barrio === b.id;
  const soyAlcalde = esMio && b.alcalde === j.nombre;
  const lista = vecinos(b);
  const porTipo = (t) => b.edificios.filter((e) => e.tipo === t).map((e) => htmlEdificio(b, e, esMio)).join('');
  return `
    <nav class="migas"><button data-accion="verMapa" class="plano">← Mapa de la ciudad</button></nav>
    <section class="cabecera-barrio" style="--color:${b.color}">
      <h2>${esc(b.nombre)}</h2>
      <div class="datos">
        <span>Alcalde: <strong>${b.alcalde ? esc(b.alcalde) : '—'}</strong></span>
        <span>Fondos: <strong>${dinero(b.fondos)}</strong></span>
        <span>Impuestos: <strong>${b.impuesto}%</strong></span>
        <span>Vecinos: <strong>${lista.length}</strong></span>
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
      ${b.registro.length ? b.registro.map((r) =>
        `<li><time>${new Date(r.t).toLocaleString('es')}</time> ${esc(r.texto)}</li>`).join('')
        : '<li>Todavía no ha pasado nada.</li>'}
    </ul>`;
}

function pintar() {
  tic();
  $('#estado-jugador').innerHTML = htmlCabecera();
  const b = vista.barrio !== null ? estado.barrios[vista.barrio] : null;
  let html;
  if (b) html = htmlBarrio(b);
  else if (yo()) html = `<h2 class="titulo-seccion">La ciudad</h2>${htmlMapa()}`;
  else html = htmlAcceso();
  $('#app').innerHTML = html;
}

// Solo refresca la cabecera (para no borrar lo que se esté escribiendo en un formulario)
function refrescarCabecera() {
  if (!yo()) return;
  tic();
  $('#estado-jugador').innerHTML = htmlCabecera();
}

async function ejecutar(nombre, a, b) {
  if (!acciones[nombre]) return;
  tic();
  await acciones[nombre](a, b);
  await Store.guardar(estado);
  pintar();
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
  estado = (await Store.cargar()) || crearCiudad();
  if (estado.sesion && !estado.jugadores[estado.sesion]) estado.sesion = null;
  if (yo()) vista.barrio = yo().barrio;
  pintar();
  setInterval(refrescarCabecera, 5000);
})();
