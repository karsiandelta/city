'use strict';

// Pantalla "Mi vida": resumen, avatar y casa, industria, bajos fondos y banco.
// Usa las utilidades y los datos de game.js (se cargan después, pero estas
// funciones solo se ejecutan al pintar).

const ICONO_ARTICULO = {
  hierro: '🪨', cobre: '🟠', silicio: '💎', acero: '🔩', cable: '🔌', chip: '💾',
  movil: '📱', ordenador: '💻', bici: '🚲', patinete: '🛴', coche: '🚗',
};
const VEHICULOS = ['bici', 'patinete', 'coche'];
const YACIMIENTOS = ['hierro', 'cobre', 'silicio'];
const NIVEL_CRIMEN = 4;
const REFORMAS = [200, 500, 1000];
const NOMBRE_CASA = ['Casita', 'Casa', 'Casa de dos plantas', 'Chalet'];

// Golpes: misma tabla que public.delinquir() en la base de datos
const GOLPES = {
  carterista: { icono: '👛', nombre: 'Robar carteras', nivel: 4, fama: 0, energia: 15, exito: 75, botin: '20–45', sube: 3, carcel: 5, multa: 30 },
  trapicheo: { icono: '📦', nombre: 'Vender contrabando', nivel: 4, fama: 5, energia: 20, exito: 70, botin: '50–90', sube: 5, carcel: 10, multa: 60 },
  robo: { icono: '🏪', nombre: 'Robar en un comercio', nivel: 5, fama: 15, energia: 25, exito: 60, botin: '100–180', sube: 8, carcel: 15, multa: 120 },
  coches: { icono: '🚗', nombre: 'Robar un coche', nivel: 6, fama: 30, energia: 30, exito: 50, botin: '200–350', sube: 12, carcel: 25, multa: 250 },
  atraco: { icono: '🏦', nombre: 'Atracar el banco', nivel: 8, fama: 50, energia: 40, exito: 40, botin: '500–900', sube: 20, carcel: 45, multa: 500 },
};
const rangoCriminal = (fama) => (fama >= 60 ? 'Capo' : fama >= 30 ? 'Delincuente' : fama >= 10 ? 'Sospechoso' : fama > 0 ? 'Con antecedentes' : 'Ciudadano ejemplar');

const articuloPorId = (id) => ciudad.articulos.find((a) => a.id === id);
const tengo = (id) => { const j = yo(); const f = j && ciudad.inventario.find((i) => i.jugador === j.id && i.articulo === id); return f ? f.cantidad : 0; };
const minutosCarcel = (j) => (j && j.carcel_hasta ? Math.max(0, Math.ceil((new Date(j.carcel_hasta).getTime() - Date.now()) / 60000)) : 0);
const yacimientoDe = (b) => YACIMIENTOS[((b.id % 3) + 3) % 3];
const hayEdificio = (b, tipo) => ciudad.edificios.some((e) => e.barrio === b.id && e.tipo === tipo);
const recetaTexto = (a) => Object.entries(a.receta || {}).map(([id, n]) => {
  const x = articuloPorId(id);
  const falta = tengo(id) < n;
  return `<span class="${falta ? 'falta' : 'ok'}">${n} ${ICONO_ARTICULO[id] || ''} ${esc(x ? x.nombre.toLowerCase() : id)} <small>(tienes ${tengo(id)})</small></span>`;
}).join(' + ');

const accionesExtra = {
  async extraer(_, d) {
    const n = await rpc('extraer', { p_mineral: d.id });
    avisar(`Has sacado ${n} de ${articuloPorId(d.id).nombre.toLowerCase()}.`);
  },
  async fabricar(_, d) {
    await rpc('fabricar', { p_articulo: d.id });
    avisar(`Fabricado: ${articuloPorId(d.id).nombre}.`);
  },
  async venderCentral(form) {
    const total = await rpc('vender_central', { p_articulo: form.dataset.clave, p_cantidad: entero(form.cantidad.value) });
    avisar(`Vendido al mayorista: +${dinero(total)}.`);
  },
  async comprarCentral(_, d) {
    const precio = await rpc('comprar_central', { p_articulo: d.id });
    avisar(`Comprado: ${articuloPorId(d.id).nombre} por ${dinero(precio)}.`);
  },
  async ponerVenta(form) {
    await rpc('poner_venta', { p_articulo: form.dataset.clave, p_cantidad: entero(form.cantidad.value), p_precio: entero(form.precio.value) });
    avisar('Puesto a la venta en tu tienda.');
  },
  async retirarVenta(_, d) { await rpc('retirar_venta', { p_articulo: d.id }); avisar('Retirado: vuelve a tu inventario.'); },
  async comprarArticulo(_, d) {
    await rpc('comprar_articulo', { p_tienda: d.tienda, p_articulo: d.id });
    avisar(`Comprado: ${articuloPorId(d.id).nombre}. Está en tu inventario.`);
  },

  async delinquir(_, d) {
    const r = await rpc('delinquir', { p_tipo: d.tipo });
    const g = GOLPES[d.tipo];
    avisar(r >= 0 ? `Golpe limpio: +${dinero(r)}.` : `🚔 ¡Te han pillado! Multa de ${dinero(-r)} y ${g.carcel} minutos de cárcel.`);
  },
  async explorar(_, d) {
    await rpc('explorar', { p_lugar: d.id });
    const l = ciudad.lugares.find((x) => x.id === d.id);
    avisar(`Tu personaje sale hacia ${l ? l.nombre : 'la expedición'}. Volverá en ${l ? l.minutos : '?'} min.`);
  },
  async volver() {
    const b = await rpc('volver');
    const n = (b.hallazgos || []).filter((h) => h.nuevo).length;
    avisar(`De vuelta: +${dinero((b.dinero || 0) + (b.premio || 0))}${n ? ` y ${n} ${n === 1 ? 'objeto nuevo' : 'objetos nuevos'} para tu colección` : ''}.`);
  },
  async venderRepetidos() { const c = await rpc('vender_repetidos'); avisar(`El anticuario te da ${dinero(c)} por los repetidos.`); },
  async entrenar(_, d) {
    const n = await rpc('entrenar', { p_atributo: d.id });
    avisar(`Entrenamiento hecho: +${n} de ${ATRIBUTOS[d.id].nombre.toLowerCase()}.`);
  },
  async atacar(_, d) {
    const r = await rpc('atacar', { p_objetivo: d.id, p_modo: d.modo });
    ultimoCombate = r;
    avisar(r.gana === true ? `Has ganado a ${r.rival} en ${r.asaltos} asaltos.${r.botin ? ` Le quitas ${dinero(r.botin)}.` : ''}${r.recompensa ? ` Cobras ${dinero(r.recompensa)} de recompensa.` : ''}`
      : r.gana === false ? `${r.rival} te ha tumbado en ${r.asaltos} asaltos: ${r.minutos} min de hospital.`
      : `Tablas tras ${r.asaltos} asaltos: ninguno cae.`);
  },
  async curarse() { const c = await rpc('curarse'); avisar(`Alta pagada (${dinero(c)}): estás en la calle.`); },
  async recompensa(form) {
    await rpc('poner_recompensa', { p_nombre: form.nombre.value, p_cantidad: entero(form.cantidad.value) });
    avisar('Recompensa publicada. Ahora, a esperar.');
  },
  async fianza() { const c = await rpc('fianza'); avisar(`Fianza pagada (${dinero(c)}): estás en la calle.`); },
  async abogado() { await rpc('abogado'); avisar('El abogado ha limpiado 10 puntos de tu fama criminal.'); },

  async comprarPrenda(_, d) {
    await rpc('comprar_prenda', { p_id: d.id });
    avisar('¡Tuyo! Ya puedes ponértelo.');
  },
  // Oro: ver un anuncio con premio o ir a la página de pago de un paquete
  async verAnuncio() {
    if (SOLO || typeof ORO.anuncio !== 'function') { avisar('Los anuncios con premio todavía no están activados.'); return; }
    let visto = false;
    try { visto = await ORO.anuncio(); } catch (e) { visto = false; }
    if (!visto) { avisar('El anuncio no se ha visto entero: no hay premio.'); return; }
    const n = await rpc('premio_anuncio');
    avisar(`¡Gracias! +${n} de oro.`);
  },
  comprarOro(_, d) {
    const p = ORO.paquetes[Number(d.id)];
    if (SOLO || !p || !p.enlace) { avisar('La compra de oro todavía no está activada.'); return; }
    window.open(`${p.enlace}${p.enlace.includes('?') ? '&' : '?'}client_reference_id=${encodeURIComponent(usuario.id)}`, '_blank', 'noopener');
    avisar('Cuando termines el pago, el oro aparecerá en tu cuenta en unos segundos.');
  },
  // Cambiar una parte del aspecto (color, estilo, prenda o vehículo)
  async aspecto(_, d) {
    const j = yo();
    await rpc('vestir', { p_aspecto: { ...(j.aspecto || {}), [d.clave]: d.valor } });
  },
  async extraCasa(_, d) {
    const j = yo();
    const extras = new Set(Array.isArray((j.aspecto || {}).extras) ? j.aspecto.extras : []);
    if (extras.has(d.id)) extras.delete(d.id); else extras.add(d.id);
    await rpc('vestir', { p_aspecto: { ...(j.aspecto || {}), extras: [...extras] } });
  },
  async reformar() { const c = await rpc('reformar'); avisar(`Reforma terminada (${dinero(c)}): tu casa ha crecido.`); },
};

// ---------- Resumen ----------
function htmlResumen(j, b) {
  const casa = ciudad.edificios.find((e) => e.id === j.casa);
  const trabajo = ciudad.edificios.find((e) => e.id === j.trabajo);
  const energia = energiaAhora(j);
  const turnos = j.turnos || 0;
  const preso = minutosCarcel(j) > 0;

  const encargos = Object.entries(ENCARGOS).filter(([tipo]) => !sinV4 || !['programar', 'comunidad'].includes(tipo)).map(([tipo, c]) => {
    let paga = c.paga;
    if (tipo === 'reparto') paga = tengo('coche') ? paga * 2 : (tengo('patinete') || tengo('bici')) ? Math.round(paga * 1.5) : paga;
    const neto = paga - Math.round(paga * b.impuesto / 100);
    const pide = c.nivel && nivel(j) < c.nivel ? `Nivel ${c.nivel}`
      : tipo === 'programar' && !tengo('ordenador') ? 'Sin 💻'
      : tipo === 'comunidad' && !(j.fama > 0) ? 'Sin fama' : '';
    return `<li>
      <span class="encargo-icono">${c.icono}</span>
      <span class="encargo-texto"><strong>${c.nombre}</strong>
        <small>−${c.energia} ⚡${paga ? ` · +${dinero(neto)}` : ''}${c.extra ? ` · ${c.extra}` : ''}${c.nivel ? ` · nivel ${c.nivel}` : ''}</small></span>
      <button data-accion="encargo" data-tipo="${tipo}" class="plano" ${pide || preso || energia < c.energia ? 'disabled' : ''}>${pide || 'Hacer'}</button>
    </li>`;
  }).join('');

  return `
    <div class="rejilla">
      <article class="tarjeta">
        <h3>🏠 Casa</h3>
        ${casa ? `<p><strong>${esc(casa.nombre)}</strong> · ${dinero(casa.alquiler)} al día</p>
          <p class="nota">Con casa tu energía llega a ${energiaMax(j)}. Decórala y refórmala en «Avatar y casa».</p>`
          : `<p>No tienes casa.</p><p class="nota">Sin casa tu energía se queda en ${CFG.energiaSinCasa}. Alquila un piso en la zona residencial de tu barrio.</p>
          <button data-accion="ir" data-pagina="barrio" class="plano">Buscar piso</button>`}
      </article>
      <article class="tarjeta">
        <h3>💼 Trabajo</h3>
        ${trabajo ? `<p><strong>${esc(trabajo.puesto)}</strong> en ${esc(trabajo.nombre)}</p>
          <p class="nota">${rango(turnos)} · ${turnos} ${turnos === 1 ? 'turno' : 'turnos'} de antigüedad (+${Math.min(25, turnos)} % de sueldo, máximo 25 %)</p>
          <div class="fila"><button data-accion="trabajar" ${preso || energia < CFG.energiaPorTurno ? 'disabled' : ''}>Trabajar un turno · +${dinero(salarioEstimado(trabajo, j, b))}</button>
          <button data-accion="dimitir" class="plano">Dimitir</button></div>
          ${energia < CFG.energiaPorTurno ? `<p class="nota">Te faltan ${CFG.energiaPorTurno - energia} ⚡: come algo o espera un poco.</p>` : ''}`
          : `<p>Estás sin empleo.</p><p class="nota">Casi todos los edificios del barrio ofrecen un puesto. Mientras tanto puedes hacer encargos.</p>
          <button data-accion="ir" data-pagina="barrio" class="plano">Buscar trabajo</button>`}
      </article>
    </div>

    ${dbVieja ? '' : `
    <h3 class="titulo-seccion">🧰 Encargos sueltos</h3>
    <p class="nota">Trabajillos sin contrato: pagan menos que un empleo, pero están siempre disponibles. Con vehículo, repartir paga más.</p>
    <ul class="encargos tarjeta">${encargos}</ul>

    <h3 class="titulo-seccion">🍀 Rasca de la suerte</h3>
    <article class="tarjeta rasca">
      <p>Cada boleto cuesta ${dinero(CFG.rasca)}. Premios de 10, 40 y hasta <strong>250 ¤</strong>.</p>
      <button data-accion="rasca" ${j.dinero < CFG.rasca ? 'disabled' : ''}>Rascar un boleto</button>
    </article>`}`;
}

// ---------- Avatar y casa ----------
function htmlAvatar(j) {
  const a = Pixel.completo(j.aspecto, j.nombre);
  const armario = new Set(j.armario || []);
  const prendas = (ranura) => ciudad.prendas.filter((p) => p.ranura === ranura).sort((x, y) => (x.oro || 0) - (y.oro || 0) || x.precio - y.precio);

  const colores = (clave, paleta, nombre) => `<div class="opciones" role="group" aria-label="${nombre}">
    ${paleta.map((c) => `<button data-accion="aspecto" data-clave="${clave}" data-valor="${c}" class="muestra ${a[clave] === c ? 'elegida' : ''}"
      style="--c:${c}" aria-label="${nombre} ${c}" aria-pressed="${a[clave] === c}"></button>`).join('')}</div>`;

  // Estilos gratis + prendas del catálogo (las que no tienes muestran el precio)
  const estilos = (clave, gratis, ranura, vacio) => `<div class="opciones">
    ${vacio ? `<button data-accion="aspecto" data-clave="${clave}" data-valor="" class="opcion ${!a[clave] ? 'elegida' : ''}">${vacio}</button>` : ''}
    ${Object.entries(gratis).map(([id, nombre]) =>
      `<button data-accion="aspecto" data-clave="${clave}" data-valor="${id}" class="opcion ${a[clave] === id ? 'elegida' : ''}">${nombre}</button>`).join('')}
    ${prendas(ranura).map((p) => (armario.has(p.id)
      ? `<button data-accion="aspecto" data-clave="${clave}" data-valor="${p.id}" class="opcion ${a[clave] === p.id ? 'elegida' : ''}">${esc(p.nombre)}</button>`
      : p.oro > 0
        ? `<button data-accion="comprarPrenda" data-id="${p.id}" class="opcion comprar de-oro" ${(j.oro || 0) < p.oro ? 'disabled' : ''} title="${(j.oro || 0) < p.oro ? `Te faltan ${p.oro - (j.oro || 0)} de oro` : 'Comprar con oro'}">${esc(p.nombre)} <small>${p.oro} 🪙</small></button>`
        : `<button data-accion="comprarPrenda" data-id="${p.id}" class="opcion comprar" ${j.dinero < p.precio ? 'disabled' : ''}>${esc(p.nombre)} <small>${dinero(p.precio)}</small></button>`)).join('')}
  </div>`;

  // Cómo conseguir oro. Hasta que se configuren los anuncios y los pagos (config.js) sale como "Próximamente".
  const hayAnuncios = !SOLO && typeof ORO.anuncio === 'function';
  const hoy = new Date().toISOString().slice(0, 10);
  const vistos = j.anuncios_dia === hoy ? (j.anuncios_hoy || 0) : 0;
  const hayOro = ciudad.prendas.some((p) => p.oro > 0);
  const panelOro = !hayOro ? '' : `
    <h3 class="titulo-seccion">🪙 Oro</h3>
    <div class="tarjeta ajustes panel-oro">
      <p class="oro-saldo"><strong>${j.oro || 0}</strong> de oro</p>
      <p class="nota">El oro sirve para la personalización especial (lo que lleva 🪙). No se gana jugando: solo viendo anuncios o comprando paquetes. No da ventajas en el juego: es solo estética.</p>
      ${SOLO ? '<p class="nota">En el modo de un jugador no hay anuncios ni compras: el oro solo se consigue en el modo en línea.</p>' : `
      <div class="opciones">
        <button data-accion="verAnuncio" ${hayAnuncios && vistos < 6 ? '' : 'disabled'}>📺 Ver un anuncio <small>+5 🪙${hayAnuncios ? ` · ${6 - vistos} hoy` : ' · próximamente'}</small></button>
        ${ORO.paquetes.map((p, i) => `<button data-accion="comprarOro" data-id="${i}" class="plano" ${p.enlace ? '' : 'disabled'}>${p.oro} 🪙 <small>${p.enlace ? esc(p.precio) : 'próximamente'}</small></button>`).join('')}
      </div>`}
    </div>`;

  const misVehiculos = VEHICULOS.filter((v) => tengo(v) > 0);
  const nivelCasa = j.casa_nivel || 0;
  const extras = new Set(a.extras);

  return `
    <div class="editor">
      <div class="editor-vista">
        ${Pixel.escena(j)}
        <div class="editor-avatar">${Pixel.avatar(j.aspecto, j.nombre)}</div>
      </div>
      <p class="nota">Los colores y los estilos básicos son gratis. Lo que lleva precio se compra una vez y es tuyo para siempre: con ¤ lo normal y con 🪙 lo especial. Tus vecinos te ven así en la calle del barrio.</p>
    </div>
    ${panelOro}

    <h3 class="titulo-seccion">🧑 Tu avatar</h3>
    <div class="tarjeta ajustes">
      <h4>Piel</h4>${colores('piel', Pixel.PALETAS.piel, 'Piel')}
      <h4>Ojos</h4>${colores('ojos_color', Pixel.PALETAS.ojos, 'Color de ojos')}
      <h4>Expresión</h4>${estilos('expresion', Pixel.ESTILOS.expresion, '—')}
      <h4>Peinado</h4>${estilos('pelo', Pixel.ESTILOS.pelo, 'pelo')}${colores('pelo_color', Pixel.PALETAS.pelo, 'Color de pelo')}
      <h4>Barba y bigote</h4>${estilos('cara', Pixel.ESTILOS.cara, '—', 'Afeitado')}
      <h4>Parte de arriba</h4>${estilos('torso', Pixel.ESTILOS.torso, 'torso')}${colores('torso_color', Pixel.PALETAS.ropa, 'Color de la parte de arriba')}
      <h4>Pantalón</h4>${colores('pantalon_color', Pixel.PALETAS.ropa, 'Color del pantalón')}
      <h4>Zapatos</h4>${colores('zapatos_color', Pixel.PALETAS.ropa, 'Color de los zapatos')}
      <h4>Gorro</h4>${estilos('gorro', {}, 'gorro', 'Ninguno')}${colores('gorro_color', Pixel.PALETAS.ropa, 'Color del gorro')}
      <h4>Gafas</h4>${estilos('gafas', {}, 'gafas', 'Ninguna')}
      ${hayOro ? `
      <h4>A la espalda</h4>${estilos('espalda', {}, 'espalda', 'Nada')}${a.espalda === 'capa' ? colores('espalda_color', Pixel.PALETAS.ropa, 'Color de la capa') : ''}
      <h4>Mascota</h4>${estilos('mascota', {}, 'mascota', 'Ninguna')}
      <h4>Efecto</h4>${estilos('efecto', {}, 'efecto', 'Ninguno')}` : ''}
    </div>

    <h3 class="titulo-seccion">🛴 Tu vehículo</h3>
    <div class="tarjeta ajustes">
      ${misVehiculos.length ? `<div class="opciones">
        <button data-accion="aspecto" data-clave="vehiculo" data-valor="" class="opcion ${!a.vehiculo ? 'elegida' : ''}">A pie</button>
        ${misVehiculos.map((v) => `<button data-accion="aspecto" data-clave="vehiculo" data-valor="${v}" class="opcion vehiculo-opcion ${a.vehiculo === v ? 'elegida' : ''}">
          ${Pixel.vehiculo(v, a.vehiculo_color)}${esc(articuloPorId(v).nombre)}</button>`).join('')}
      </div>
      <h4>Color</h4>${colores('vehiculo_color', Pixel.PALETAS.ropa, 'Color del vehículo')}`
      : `<p>Todavía no tienes vehículo.</p>
        <p class="nota">Móntalo tú en la nave de montaje (pestaña Industria) o cómpralo en la pestaña Tiendas: bicicleta, patinete o coche. Con vehículo, los repartos pagan más.</p>`}
    </div>

    <h3 class="titulo-seccion">🏡 Tu casa por fuera</h3>
    <div class="tarjeta ajustes">
      ${j.casa ? `
      <p><strong>${NOMBRE_CASA[nivelCasa]}</strong> · energía máxima +${nivelCasa * 5}</p>
      ${nivelCasa < 3 ? `<button data-accion="reformar" ${j.dinero < REFORMAS[nivelCasa] ? 'disabled' : ''}>Reformar: pasar a ${NOMBRE_CASA[nivelCasa + 1].toLowerCase()} <small>${dinero(REFORMAS[nivelCasa])} · +5 ⚡ máx.</small></button>`
        : '<p class="nota">Tu casa ya está al máximo.</p>'}
      <h4>Fachada</h4>${colores('pared', Pixel.PALETAS.pared, 'Color de la fachada')}
      <h4>Tejado</h4>${colores('tejado', Pixel.PALETAS.tejado, 'Color del tejado')}
      <h4>Puerta</h4>${colores('puerta', Pixel.PALETAS.puerta, 'Color de la puerta')}
      <h4>Extras</h4>
      <div class="opciones">${prendas('casa').map((p) => (armario.has(p.id)
        ? `<button data-accion="extraCasa" data-id="${p.id}" class="opcion ${extras.has(p.id) ? 'elegida' : ''}" aria-pressed="${extras.has(p.id)}">${esc(p.nombre)}</button>`
        : `<button data-accion="comprarPrenda" data-id="${p.id}" class="opcion comprar" ${j.dinero < p.precio ? 'disabled' : ''}>${esc(p.nombre)} <small>${dinero(p.precio)}</small></button>`)).join('')}</div>`
      : `<p>Ahora mismo vives en una tienda de campaña.</p>
        <p class="nota">Alquila un piso en tu barrio y podrás pintar la fachada, reformarla y añadirle jardín, garaje o piscina.</p>
        <button data-accion="ir" data-pagina="barrio" class="plano">Buscar piso</button>`}
    </div>`;
}

// ---------- Industria ----------
// ---------- Explorar: expediciones y álbum de colecciones ----------
const RAREZAS = { 1: 'Común', 2: 'Raro', 3: 'Épico', 4: 'Único' };

function htmlBotin(b) {
  if (!b || !b.lugar) return '';
  const l = ciudad.lugares.find((x) => x.id === b.lugar);
  const cosas = [
    `<li><span class="b-icono">¤</span> ${dinero(b.dinero || 0)} en monedas sueltas</li>`,
    `<li><span class="b-icono">★</span> +${b.xp || 0} de experiencia</li>`,
    ...(b.articulos || []).map((a) => { const x = articuloPorId(a.id); return `<li><span class="b-icono">${ICONO_ARTICULO[a.id] || '📦'}</span> ${a.n} × ${esc(x ? x.nombre : a.id)} <small>(al inventario)</small></li>`; }),
    ...(b.hallazgos || []).map((h) => {
      const x = ciudad.hallazgos.find((y) => y.id === h.id);
      return x ? `<li class="r${x.rareza}"><span class="b-icono">${x.icono}</span> ${esc(x.nombre)} <small>${RAREZAS[x.rareza]}${h.nuevo ? ' · ¡nuevo!' : ' · repetido'}</small></li>` : '';
    }),
    ...(b.colecciones || []).map((id) => { const c = ciudad.colecciones.find((y) => y.id === id); return c ? `<li class="r3"><span class="b-icono">🏆</span> ¡Colección «${esc(c.nombre)}» completa! +${dinero(c.premio)}</li>` : ''; }),
  ];
  return `<section class="tarjeta botin"><h3>Última expedición${l ? `: ${esc(l.nombre)}` : ''}</h3><ul>${cosas.join('')}</ul></section>`;
}

function htmlExplorar(j) {
  const mios = ciudad.hallados.filter((h) => h.jugador === j.id);
  const tengoDe = (id) => { const f = mios.find((h) => h.hallazgo === id); return f ? f.cantidad : 0; };
  const lugarDe = (id) => ciudad.lugares.find((l) => l.id === id);
  const fuera = j.explora_lugar ? lugarDe(j.explora_lugar) : null;
  const haVuelto = fuera && new Date(j.explora_fin) <= new Date();
  const preso = minutosCarcel(j) > 0;

  const estado = !fuera ? '' : `<section class="tarjeta expedicion ${haVuelto ? 'lista' : ''}">
      <span class="exp-icono">${fuera.icono}</span>
      <div><h3>${haVuelto ? `Ha vuelto de ${esc(fuera.nombre)}` : `Explorando ${esc(fuera.nombre)}`}</h3>
        <p class="nota">${haVuelto ? 'Trae la mochila llena: mira qué ha encontrado.' : `Vuelve en <strong id="cuenta-explora">${quedan(j.explora_fin)}</strong>. Mientras tanto puedes seguir con tu vida.`}</p></div>
      ${haVuelto ? '<button data-accion="volver">Abrir la mochila</button>' : ''}
    </section>`;

  const tarjetaLugar = (l) => {
    const falta = nivel(j) < l.nivel ? `Nivel ${l.nivel}` : j.energia < l.energia ? 'Sin energía' : '';
    const cosas = ciudad.hallazgos.filter((h) => h.lugar === l.id && h.rareza < 4);
    const vistos = cosas.filter((h) => tengoDe(h.id)).length;
    const unica = ciudad.hallazgos.find((h) => h.lugar === l.id && h.rareza === 4);
    const dueno = unica && ciudad.hallados.find((h) => h.hallazgo === unica.id);
    const duenoNombre = dueno && (ciudad.jugadores.find((x) => x.id === dueno.jugador) || {}).nombre;
    return `<article class="tarjeta lugar${nivel(j) < l.nivel ? ' cerrado' : ''}">
      <div class="lugar-cab"><span class="exp-icono">${l.icono}</span>
        <div><h3>${esc(l.nombre)}</h3><p class="nota">${esc(l.detalle)}</p></div></div>
      <p class="lugar-datos"><span>⏱ ${l.minutos} min</span><span>⚡ ${l.energia}</span><span>¤ ${l.min_oro}–${l.max_oro}</span><span>Nv ${l.nivel}</span></p>
      <p class="nota">Descubierto: ${vistos}/${cosas.length} objetos${unica ? ` · Pieza única: ${dueno ? (dueno.jugador === j.id ? '<strong>la tienes tú</strong>' : `la tiene ${esc(duenoNombre || 'otro vecino')}`) : 'sin encontrar'}` : ''}</p>
      <button data-accion="explorar" data-id="${l.id}" ${fuera || falta || preso ? 'disabled' : ''}>${fuera ? 'Ya hay una expedición' : preso ? 'En la cárcel' : falta || 'Explorar'}</button>
    </article>`;
  };

  const repetidos = mios.reduce((s, h) => { const x = ciudad.hallazgos.find((y) => y.id === h.hallazgo); return s + (h.cantidad - 1) * (x ? x.valor : 0); }, 0);
  const album = ciudad.colecciones.map((c) => {
    const piezas = ciudad.hallazgos.filter((h) => h.coleccion === c.id);
    const n = piezas.filter((h) => tengoDe(h.id)).length;
    const completa = (j.completas || []).includes(c.id);
    return `<section class="tarjeta coleccion${completa ? ' completa' : ''}">
      <div class="elec-cab"><h3>${c.icono} ${esc(c.nombre)}</h3>
        <span class="chip">${n}/${piezas.length}${c.premio ? ` · ${completa ? 'premio cobrado' : `premio ${dinero(c.premio)}`}` : ''}</span></div>
      ${c.id === 'unicos' ? '<p class="nota">De cada una solo existe un ejemplar en toda la ciudad: es de quien la encuentra primero.</p>' : ''}
      <ul class="piezas">${piezas.map((h) => {
        const k = tengoDe(h.id);
        const l = lugarDe(h.lugar);
        const otro = !k && h.rareza === 4 && ciudad.hallados.find((y) => y.hallazgo === h.id);
        const otroNombre = otro && (ciudad.jugadores.find((x) => x.id === otro.jugador) || {}).nombre;
        return `<li class="pieza r${h.rareza}${k ? '' : ' falta'}">
          <span class="pieza-icono">${k ? h.icono : '?'}</span>
          <span class="pieza-texto"><strong>${k ? esc(h.nombre) : '???'}</strong>
            <small>${RAREZAS[h.rareza]} · ${l ? esc(l.nombre) : ''}${k > 1 ? ` · ×${k}` : ''}${otro ? ` · la tiene ${esc(otroNombre || 'otro vecino')}` : ''}</small></span>
        </li>`;
      }).join('')}</ul>
    </section>`;
  }).join('');

  const total = ciudad.hallazgos.length;
  return `
    <p class="nota">Manda a tu personaje de expedición: gasta energía, tarda un rato real y vuelve con monedas, piezas para la industria y objetos de colección. Solo puede haber una expedición a la vez.</p>
    ${estado}
    ${haVuelto ? '' : htmlBotin(j.botin)}
    <h3 class="titulo-seccion">🧭 Lugares</h3>
    <div class="rejilla">${ciudad.lugares.map(tarjetaLugar).join('')}</div>
    <h3 class="titulo-seccion">📚 Tu álbum <small>${mios.length}/${total}</small></h3>
    ${repetidos > 0 ? `<p class="fila"><span class="nota">Tienes objetos repetidos: el anticuario te los compra (te quedas uno de cada).</span>
      <button data-accion="venderRepetidos" class="plano">Vender repetidos (${dinero(repetidos)})</button></p>` : ''}
    ${album}`;
}

// ---------- Combate: atributos, peleas, hospital y recompensas ----------
const ATRIBUTOS = {
  fuerza: { icono: '💪', nombre: 'Fuerza', para: 'Cuánto daño haces' },
  defensa: { icono: '🛡', nombre: 'Defensa', para: 'Cuánto daño aguantas' },
  velocidad: { icono: '⚡', nombre: 'Velocidad', para: 'Acertar tus golpes' },
  destreza: { icono: '🎯', nombre: 'Destreza', para: 'Esquivar los del rival' },
};
const MODOS_ATAQUE = { paliza: 'Paliza', atraco: 'Atracar', hospital: 'Hospitalizar' };
let ultimoCombate = null;
const minutosHospital = (j) => (j && j.hospital_hasta ? Math.max(0, Math.ceil((new Date(j.hospital_hasta).getTime() - Date.now()) / 60000)) : 0);
const minutosEscudo = (j) => (j && j.escudo_hasta ? Math.max(0, Math.ceil((new Date(j.escudo_hasta).getTime() - Date.now()) / 60000)) : 0);
const poder = (x) => (x.fuerza || 10) + (x.defensa || 10) + (x.velocidad || 10) + (x.destreza || 10);

function htmlHospital(j) {
  const min = minutosHospital(j);
  if (!min) return '';
  const coste = 10 + 5 * min;
  return `<p class="evento carcel"><span class="evento-icono">🏥</span>
    <span><strong>Estás en el hospital: te quedan ${min} min</strong><br>No puedes trabajar, entrenar, explorar ni pelear.</span>
    <button data-accion="curarse" ${j.dinero < coste ? 'disabled' : ''}>Pagar el alta <small>${dinero(coste)}</small></button></p>`;
}

function htmlCombate(j, b) {
  const hayGim = hayEdificio(b, 'gimnasio');
  const fuera = minutosCarcel(j) > 0 || minutosHospital(j) > 0;
  const nombreDe = (id) => (ciudad.jugadores.find((x) => x.id === id) || {}).nombre || 'alguien';
  const precio = (id) => ciudad.recompensas.filter((r) => r.objetivo === id).reduce((s, r) => s + r.cantidad, 0);

  const atributos = Object.entries(ATRIBUTOS).map(([id, a]) => `<article class="tarjeta atributo">
      <span class="atr-icono">${a.icono}</span>
      <div><h3>${a.nombre}</h3><p class="nota">${a.para}</p></div>
      <strong class="atr-valor">${j[id] || 10}</strong>
      <button data-accion="entrenar" data-id="${id}" class="plano" ${!hayGim || fuera || j.energia < 10 ? 'disabled' : ''}>Entrenar <small>⚡10</small></button>
    </article>`).join('');

  const rivales = ciudad.jugadores.filter((x) => x.id !== j.id && nivel(x) >= 3)
    .sort((x, y) => precio(y.id) - precio(x.id) || (x.barrio === j.barrio ? -1 : 0) - (y.barrio === j.barrio ? -1 : 0) || poder(x) - poder(y)).slice(0, 40);
  const fila = (x) => {
    const hosp = minutosHospital(x), esc2 = minutosEscudo(x), preso = minutosCarcel(x);
    const estado = hosp ? `En el hospital ${hosp} min` : preso ? 'En la cárcel' : esc2 ? `Protegido ${esc2} min` : '';
    const rel = poder(x) / poder(j);
    const pinta = rel > 1.4 ? 'Muy peligroso' : rel > 1.1 ? 'Más fuerte que tú' : rel > 0.9 ? 'Parejo' : rel > 0.6 ? 'Más flojo que tú' : 'Presa fácil';
    const rec = precio(x.id);
    const no = fuera || !!estado || nivel(j) < 3 || j.energia < 25;
    return `<li class="rival">
      <div class="rival-quien"><strong>${esc(x.nombre)}</strong> <span class="nota">Nv ${nivel(x)} · ${esc(barrioPorId(x.barrio).nombre)}</span>
        <small>${estado || pinta}${rec ? ` · <span class="precio-cabeza">recompensa ${dinero(rec)}</span>` : ''} · ${x.victorias || 0}V/${x.derrotas || 0}D</small></div>
      <div class="rival-botones">${Object.entries(MODOS_ATAQUE).map(([m, t]) => `<button data-accion="atacar" data-id="${x.id}" data-modo="${m}" class="plano" ${no ? 'disabled' : ''}>${t}</button>`).join('')}</div>
    </li>`;
  };

  const mias = ciudad.combates.filter((c) => c.atacante === j.id || c.defensor === j.id).slice(0, 8);
  const parte = (c) => {
    const ataco = c.atacante === j.id;
    const gane = c.gana === null ? null : c.gana === ataco;
    return `<li class="${gane === null ? '' : gane ? 'gano' : 'pierdo'}">${ataco ? `Atacaste a <strong>${esc(nombreDe(c.defensor))}</strong>` : `<strong>${esc(nombreDe(c.atacante))}</strong> te atacó`}
      (${MODOS_ATAQUE[c.modo] ? MODOS_ATAQUE[c.modo].toLowerCase() : c.modo}) · ${gane === null ? 'tablas' : gane ? 'ganaste' : 'perdiste'} en ${c.asaltos} asaltos${c.botin ? ` · ${ataco === (c.gana === true) ? '+' : '−'}${dinero(c.botin)}` : ''}</li>`;
  };
  const u = ultimoCombate;

  return `
    <p class="nota">Entrena en el gimnasio, mide a tus rivales y decide si merece la pena. El dinero del banco está a salvo de los atracos; el que llevas encima, no.</p>
    <section class="tarjeta marcador"><div class="datos-fila">
      <div><dt>Victorias</dt><dd>${j.victorias || 0}</dd></div><div><dt>Derrotas</dt><dd>${j.derrotas || 0}</dd></div>
      <div><dt>Poder total</dt><dd>${poder(j)}</dd></div><div><dt>Vida en pelea</dt><dd>${100 + 10 * nivel(j)}</dd></div>
      <div><dt>Precio por tu cabeza</dt><dd>${dinero(precio(j.id))}</dd></div></div>
      ${minutosEscudo(j) ? `<p class="nota">🛡 Te han atacado hace poco: nadie puede volver a hacerlo en ${minutosEscudo(j)} min.</p>` : ''}
    </section>
    ${u ? `<section class="tarjeta botin"><h3>Última pelea: ${u.gana === true ? 'victoria' : u.gana === false ? 'derrota' : 'tablas'} contra ${esc(u.rival)}</h3>
      <ul><li>${u.asaltos} asaltos · te quedó ${u.vida} de vida · al rival, ${u.vida_rival}</li>
      ${u.botin ? `<li class="r3">Botín del atraco: ${dinero(u.botin)}</li>` : ''}${u.recompensa ? `<li class="r3">Recompensa cobrada: ${dinero(u.recompensa)}</li>` : ''}</ul></section>` : ''}
    <h3 class="titulo-seccion">🏋 Gimnasio</h3>
    ${hayGim ? '<p class="nota">Cada sesión gasta 10 de energía y sube el atributo de 1 a 4 puntos: cuanto más feliz estás, más rinde.</p>'
      : `<p class="nota vacio">Tu barrio no tiene gimnasio. ${b.alcalde === j.id ? 'Constrúyelo en la zona comercial del barrio.' : 'Pídele al alcalde que construya uno.'}</p>`}
    <div class="rejilla atributos">${atributos}</div>
    <h3 class="titulo-seccion">🥊 Rivales</h3>
    ${nivel(j) < 3 ? '<p class="nota vacio">Las peleas se abren a nivel 3. Hasta entonces nadie puede atacarte a ti tampoco.</p>' : `
      <p class="nota">Atacar gasta 25 de energía. <strong>Paliza</strong>: 10 min de hospital para el rival y más experiencia. <strong>Atracar</strong>: le quitas del 5 al 15 % de lo que lleve encima. <strong>Hospitalizar</strong>: 30 min fuera de juego. Si pierdes, 15 min de hospital para ti.</p>
      ${rivales.length ? `<ul class="rivales">${rivales.map(fila).join('')}</ul>` : '<p class="nota vacio">Todavía no hay vecinos de nivel 3 a los que retar.</p>'}`}
    <h3 class="titulo-seccion">💰 Recompensas</h3>
    <form data-form="recompensa" class="fila">
      <label>Vecino <input name="nombre" required maxlength="24" placeholder="Nombre exacto"></label>
      <label>Recompensa (50–5000 ¤) <input name="cantidad" type="number" min="50" max="5000" value="100" required></label>
      <button>Poner precio a su cabeza</button>
    </form>
    <p class="nota">La cobra el primero que le gane una pelea. Nadie sabrá que la pusiste tú.</p>
    <h3 class="titulo-seccion">📋 Tus últimas peleas</h3>
    ${mias.length ? `<ul class="partes">${mias.map(parte).join('')}</ul>` : '<p class="nota vacio">Aún no te has peleado con nadie.</p>'}`;
}

function htmlInventario(j) {
  const mio = ciudad.inventario.filter((i) => i.jugador === j.id && i.cantidad > 0)
    .map((i) => ({ i, a: articuloPorId(i.articulo) })).filter((x) => x.a).sort((x, y) => x.a.orden - y.a.orden);
  return mio.length
    ? `<div class="almacen">${mio.map(({ i, a }) => `<span class="chip">${ICONO_ARTICULO[a.id] || ''} ${i.cantidad} <small>${esc(a.nombre.toLowerCase())}</small></span>`).join('')}</div>`
    : '<p class="nota">Tu inventario está vacío.</p>';
}

function htmlIndustria(j, b) {
  const energia = energiaAhora(j);
  const preso = minutosCarcel(j) > 0;
  const soyAlcalde = b.alcalde === j.id;
  const falta = (tipo, nombre) => `<p class="nota vacio">${esc(b.nombre)} no tiene ${nombre}. ${soyAlcalde
    ? 'Constrúyela en la zona industrial de tu barrio.' : 'Pídele al alcalde que la construya en la zona industrial.'}</p>`;
  const de = (tipo) => ciudad.articulos.filter((a) => a.tipo === tipo).sort((x, y) => x.orden - y.orden);
  const yac = yacimientoDe(b);

  const fila = (a) => {
    const puedo = Object.entries(a.receta || {}).every(([id, n]) => tengo(id) >= n);
    return `<li>
      <span class="encargo-icono">${ICONO_ARTICULO[a.id] || ''}</span>
      <span class="encargo-texto"><strong>${esc(a.nombre)}</strong> <small>tienes ${tengo(a.id)} · vale unos ${dinero(a.precio)}</small>
        <small class="receta">${recetaTexto(a)}</small></span>
      <button data-accion="fabricar" data-id="${a.id}" ${!puedo || preso || energia < a.energia ? 'disabled' : ''}>${a.tipo === 'producto' ? 'Montar' : 'Fabricar'} <small>−${a.energia} ⚡</small></button>
    </li>`;
  };

  const vendibles = ciudad.inventario.filter((i) => i.jugador === j.id && i.cantidad > 0)
    .map((i) => ({ i, a: articuloPorId(i.articulo) })).filter((x) => x.a).sort((x, y) => x.a.orden - y.a.orden);

  return `
    <ol class="cadena" aria-label="Cadena de producción">
      <li><span>⛏</span>Mina<small>mineral</small></li>
      <li><span>🏗</span>Planta<small>piezas</small></li>
      <li><span>🛠</span>Montaje<small>producto</small></li>
      <li><span>🛍</span>Venta<small>tienda o mayorista</small></li>
    </ol>

    <h3 class="titulo-seccion">🎒 Tu inventario</h3>
    ${htmlInventario(j)}

    <h3 class="titulo-seccion">⛏ Mina</h3>
    ${hayEdificio(b, 'mina') ? `
      <p class="nota">Cada bajada cuesta 20 ⚡ y saca 2 unidades. El yacimiento de ${esc(b.nombre)} es de <strong>${esc(articuloPorId(yac).nombre.toLowerCase())}</strong>: de eso sacas el doble.</p>
      <div class="rejilla minerales">${de('mineral').map((a) => `
        <button data-accion="extraer" data-id="${a.id}" class="mineral ${a.id === yac ? 'rico' : ''}" ${preso || energia < 20 ? 'disabled' : ''}>
          <span class="encargo-icono">${ICONO_ARTICULO[a.id]}</span>
          <strong>Extraer ${esc(a.nombre.toLowerCase())}</strong>
          <small>+${a.id === yac ? 4 : 2} · tienes ${tengo(a.id)}</small>
        </button>`).join('')}</div>` : falta('mina', 'mina')}

    <h3 class="titulo-seccion">🏗 Planta industrial</h3>
    ${hayEdificio(b, 'planta') ? `<ul class="encargos tarjeta">${de('pieza').map(fila).join('')}</ul>` : falta('planta', 'planta industrial')}

    <h3 class="titulo-seccion">🛠 Nave de montaje</h3>
    ${hayEdificio(b, 'montaje') ? `<ul class="encargos tarjeta">${de('producto').map(fila).join('')}</ul>` : falta('montaje', 'nave de montaje')}

    <h3 class="titulo-seccion">💶 Vender al mayorista</h3>
    <p class="nota">El mayorista de la ciudad compra de todo al 60 % de su valor. Sacarás más vendiéndolo en tu propia tienda (pestaña Tiendas).</p>
    ${vendibles.length ? `<div class="tarjeta escaparate">${vendibles.map(({ i, a }) => `
      <form data-form="venderCentral" data-clave="${a.id}" class="escaparate-fila venta-fila">
        <span class="escaparate-nombre">${ICONO_ARTICULO[a.id] || ''} <strong>${esc(a.nombre)}</strong> <small>tienes ${i.cantidad} · ${dinero(Math.round(a.precio * 0.6))} la unidad</small></span>
        <input name="cantidad" type="number" min="1" max="${i.cantidad}" value="1" required aria-label="Cantidad de ${esc(a.nombre)}">
        <button class="plano">Vender</button>
      </form>`).join('')}</div>` : '<p class="nota vacio">No tienes nada que vender todavía.</p>'}`;
}

// ---------- Bajos fondos ----------
function htmlCrimen(j, b) {
  const nv = nivel(j);
  if (nv < NIVEL_CRIMEN) {
    return `<section class="tarjeta bajos bloqueado">
      <h3>🔒 Los bajos fondos</h3>
      <p>Aquí nadie se fía de los recién llegados. Vuelve cuando seas <strong>nivel ${NIVEL_CRIMEN}</strong> (ahora eres nivel ${nv}).</p>
      <p class="nota">Sube de nivel trabajando, estudiando o leyendo en la biblioteca.</p>
    </section>`;
  }
  const fama = j.fama || 0;
  const energia = energiaAhora(j);
  const min = minutosCarcel(j);
  return `
    <section class="tarjeta bajos">
      <h3>🕶 Tu expediente</h3>
      <p class="precio">${fama} <small>de fama criminal · ${rangoCriminal(fama)}</small></p>
      <div class="barra-fama" role="img" aria-label="Fama criminal ${fama} de 100"><i style="width:${fama}%"></i></div>
      <p class="nota">Cada golpe sube tu fama. Con más fama te ofrecen golpes mayores, pero te pillan antes y, a partir de 30, la escuela, la clínica, la oficina y la biblioteca no te contratan.</p>
      <div class="fila">
        <button data-accion="abogado" class="plano" ${fama <= 0 || j.dinero < 80 ? 'disabled' : ''}>Pagar un abogado <small>80 ¤ · −10 de fama</small></button>
        <button data-accion="encargo" data-tipo="comunidad" class="plano" ${fama <= 0 || min > 0 || energia < 20 ? 'disabled' : ''}>Servicio comunitario <small>−20 ⚡ · −5 de fama</small></button>
      </div>
    </section>

    <h3 class="titulo-seccion">Golpes</h3>
    <ul class="encargos tarjeta golpes">
      ${Object.entries(GOLPES).map(([tipo, g]) => {
        const exito = Math.max(15, Math.round(g.exito - fama / 4));
        const pide = nv < g.nivel ? `Nivel ${g.nivel}` : fama < g.fama ? `Fama ${g.fama}` : '';
        return `<li class="${pide ? 'cerrado' : ''}">
          <span class="encargo-icono">${g.icono}</span>
          <span class="encargo-texto"><strong>${g.nombre}</strong>
            <small>−${g.energia} ⚡ · botín ${g.botin} ¤ · ${exito} % de éxito · +${g.sube} de fama</small>
            <small>Si te pillan: ${dinero(g.multa)} de multa y ${g.carcel} min de cárcel</small></span>
          <button data-accion="delinquir" data-tipo="${tipo}" class="peligro-boton" ${pide || min > 0 || energia < g.energia ? 'disabled' : ''}>${pide || 'Dar el golpe'}</button>
        </li>`;
      }).join('')}
    </ul>`;
}

// ---------- Banco ----------
function htmlBanco(j) {
  const interes = Math.min(50, Math.floor((j.banco || 0) * 2 / 100));
  return `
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

function htmlVida() {
  const j = yo();
  const b = barrioPorId(j.barrio);
  const secciones = sinV4
    ? [['resumen', 'Resumen'], ['banco', 'Banco']]
    : [['resumen', 'Resumen'], ...(sinV8 ? [] : [['explorar', 'Explorar']]), ...(sinV9 ? [] : [['combate', 'Combate']]), ['avatar', 'Avatar y casa'], ['industria', 'Industria'], ['crimen', 'Bajos fondos'], ['banco', 'Banco']];
  const seccion = secciones.some(([c]) => c === vista.seccion) ? vista.seccion : 'resumen';
  return `
    <section class="ficha">
      <span class="ficha-avatar">${Pixel.avatar(j.aspecto, j.nombre)}</span>
      <div>
        <h2>${esc(j.nombre)}</h2>
        <p>Nivel ${nivel(j)} · vecino de ${esc(b.nombre)}${b.alcalde === j.id ? ' · 🏛 alcalde' : ''}</p>
        <p class="nota">💪 Forma física ${j.forma || 0}/${CFG.formaMax} · energía máxima ${energiaMax(j)}${j.fama > 0 ? ` · 🕶 ${rangoCriminal(j.fama)}` : ''}</p>
      </div>
    </section>
    <div class="segmentos" role="tablist">
      ${secciones.map(([clave, texto]) => `<button data-accion="seccion" data-seccion="${clave}" class="${seccion === clave ? 'activa' : ''}" role="tab" aria-selected="${seccion === clave}">${texto}</button>`).join('')}
    </div>
    ${seccion === 'explorar' ? htmlExplorar(j)
      : seccion === 'combate' ? htmlCombate(j, b)
      : seccion === 'avatar' ? htmlAvatar(j)
      : seccion === 'industria' ? htmlIndustria(j, b)
      : seccion === 'crimen' ? htmlCrimen(j, b)
      : seccion === 'banco' ? htmlBanco(j)
      : htmlResumen(j, b)}
    <p class="pie-sesion">${SOLO
      ? `<button data-accion="salir" class="plano">Salir al modo en línea</button>
         <button data-accion="borrarPartida" class="plano peligro">Borrar la partida</button>`
      : '<button data-accion="salir" class="plano">Cerrar sesión</button>'}</p>`;
}

// ---------- Trozos que usan otras pantallas ----------
// Aviso de cárcel, visible en todas las páginas mientras dure la condena
function htmlCarcel(j) {
  const min = minutosCarcel(j);
  if (!min) return '';
  const coste = 10 + 6 * min;
  return `<p class="evento carcel"><span class="evento-icono">🚔</span>
    <span><strong>Estás en la cárcel: te quedan ${min} min</strong><br>No puedes trabajar, hacer encargos ni dar golpes.</span>
    <button data-accion="fianza" ${j.dinero < coste ? 'disabled' : ''}>Pagar fianza <small>${dinero(coste)}</small></button></p>`;
}

// La calle del barrio: cada vecino delante de su casa
function htmlCalle(gente, b) {
  if (!gente.length) return '<p class="nota">Este barrio aún no tiene vecinos.</p>';
  return `<ul class="calle">${gente.map((x) => `<li>
    ${Pixel.escena(x)}
    <span><strong>${b.alcalde === x.id ? '🏛 ' : ''}${esc(x.nombre)}</strong> · Nv ${nivel(x)}${x.fama >= 30 ? ' · 🕶' : ''}</span>
  </li>`).join('')}</ul>`;
}

// Artículos de industria que vende la tienda de un jugador
function htmlAnunciosTienda(t) {
  const j = yo();
  const anuncios = ciudad.anuncios.filter((n) => n.tienda === t.id && n.cantidad > 0)
    .map((n) => ({ n, a: articuloPorId(n.articulo) })).filter((x) => x.a).sort((x, y) => x.a.orden - y.a.orden);
  if (!anuncios.length) return '';
  return `<ul class="productos">${anuncios.map(({ n, a }) => `<li>
    <span>${ICONO_ARTICULO[a.id] || ''} ${esc(a.nombre)} <small>quedan ${n.cantidad}</small></span>
    ${j && t.dueno !== j.id ? `<button data-accion="comprarArticulo" data-tienda="${t.id}" data-id="${a.id}" class="precio-boton">${dinero(n.precio)}</button>`
      : `<span>${dinero(n.precio)}</span>`}</li>`).join('')}</ul>`;
}

// En "Tu tienda": poner a la venta lo que has fabricado
function htmlVentaArticulos(t) {
  const j = yo();
  const mios = ciudad.inventario.filter((i) => i.jugador === j.id && i.cantidad > 0)
    .map((i) => ({ i, a: articuloPorId(i.articulo) })).filter((x) => x.a).sort((x, y) => x.a.orden - y.a.orden);
  const puestos = ciudad.anuncios.filter((n) => n.tienda === t.id && n.cantidad > 0);
  return `
    <h4>Tu producción</h4>
    <p class="nota">Vende aquí lo que sacas de la mina o fabricas: minerales, piezas, ordenadores, vehículos…</p>
    ${puestos.length ? `<ul class="productos">${puestos.map((n) => { const a = articuloPorId(n.articulo); return a ? `<li>
      <span>${ICONO_ARTICULO[a.id] || ''} ${esc(a.nombre)} <small>${n.cantidad} a la venta · ${dinero(n.precio)}</small></span>
      <button data-accion="retirarVenta" data-id="${a.id}" class="plano precio-boton">Retirar</button></li>` : ''; }).join('')}</ul>` : ''}
    ${mios.length ? `<div class="escaparate">${mios.map(({ i, a }) => `
      <form data-form="ponerVenta" data-clave="${a.id}" class="escaparate-fila articulo-fila">
        <span class="escaparate-nombre">${ICONO_ARTICULO[a.id] || ''} <strong>${esc(a.nombre)}</strong> <small>tienes ${i.cantidad} · vale unos ${dinero(a.precio)}</small></span>
        <label>Cantidad <input name="cantidad" type="number" min="1" max="${i.cantidad}" value="1" required></label>
        <label>Precio <input name="precio" type="number" min="1" max="99999" placeholder="${a.precio}" required></label>
        <button>Vender</button>
      </form>`).join('')}</div>` : '<p class="nota">No llevas nada fabricado encima. Pásate por la pestaña Industria de «Mi vida».</p>'}`;
}

function htmlConcesionario() {
  const j = yo();
  const productos = ciudad.articulos.filter((a) => a.tipo === 'producto').sort((x, y) => x.orden - y.orden);
  return `
    <h2 class="titulo-seccion">🏬 Concesionario de la ciudad</h2>
    <p class="nota">Siempre tiene de todo, pero cobra un 50 % más de lo que valen las cosas. Si un vecino lo fabrica y lo vende en su tienda, te saldrá mejor.</p>
    <ul class="productos tarjeta">${productos.map((a) => {
      const precio = Math.round(a.precio * 1.5);
      return `<li><span>${ICONO_ARTICULO[a.id] || ''} ${esc(a.nombre)} <small>tienes ${tengo(a.id)}</small></span>
        <button data-accion="comprarCentral" data-id="${a.id}" class="precio-boton" ${j.dinero < precio ? 'disabled' : ''}>${dinero(precio)}</button></li>`;
    }).join('')}</ul>`;
}
