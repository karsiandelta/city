'use strict';

// Preguntas frecuentes. Las cifras salen de las mismas tablas que usa el
// juego (game.js, vida.js y los datos cargados) para que no se queden viejas.

// Puesto de trabajo de cada edificio: nombre, sueldo base y plazas (igual que privado.tipos() en la base de datos)
const PUESTOS = {
  tienda: ['Dependiente', 30, 3], bar: ['Camarero', 32, 3], cine: ['Taquillero', 36, 2], gimnasio: ['Monitor', 44, 2],
  granja: ['Agricultor', 35, 5], fabrica: ['Operario', 40, 5], taller: ['Artesano', 45, 5], oficina: ['Administrativo', 70, 5],
  mina: ['Minero', 48, 4], planta: ['Técnico', 54, 4], montaje: ['Montador', 60, 4], parque: ['Jardinero', 28, 2],
  escuela: ['Profesor', 62, 2], biblioteca: ['Bibliotecario', 46, 2], clinica: ['Médico', 88, 2],
};

// Lo que aporta un edificio al barrio, para mostrarlo antes de construirlo
function infoObra(tipo) {
  const t = TIPOS[tipo], p = PUESTOS[tipo], l = [];
  if (tipo === 'vivienda') l.push('🏠 6 pisos de alquiler a 20 ¤ al día', '⚡ Quien vive aquí tiene 100 de energía máxima en vez de 60', '💰 Los alquileres van a los fondos del barrio');
  if (tipo === 'tienda') l.push('🛒 Los vecinos compran pan, café, menú, ropa y muebles', '💰 La mitad de cada venta va a los fondos del barrio');
  if (t.actividad) l.push(`✨ ${t.actividad.boton}: ${t.actividad.efecto}`
    + ` (${[t.actividad.precio ? dinero(t.actividad.precio) : '', t.actividad.energia ? `${t.actividad.energia} ⚡` : ''].filter(Boolean).join(' y ') || 'gratis'})`);
  if (t.actividad && t.actividad.precio) l.push('💰 La mitad de lo que se paga va a los fondos del barrio');
  if (t.produce) l.push(`📦 Cada turno trabajado da +${t.base} ${RECURSOS[t.produce].icono} al almacén${tipo === 'taller' ? ' (gasta 2 🧱)' : ''}`, '⭐ Un 50 % más si es la especialidad del barrio');
  if (t.industria) l.push(`⚙ ${t.industria}`);
  if (tipo === 'oficina') l.push('💼 No produce nada, pero da los empleos mejor pagados de la industria');
  if (p) l.push(`👷 Empleo: ${p[2]} plazas de ${p[0].toLowerCase()} a ${dinero(p[1])} por turno${t.nivel > 1 ? ` (pide nivel ${t.nivel})` : ''}`);
  return l;
}

function htmlAyuda() {
  const tabla = (cab, filas) => `<div class="tabla-marco"><table><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead>
    <tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const lista = (xs) => `<ul>${xs.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  const d = (n) => dinero(n);

  const tablaEdificios = tabla(['Edificio', 'Zona', 'Cuesta', 'Para qué sirve'], Object.entries(TIPOS).map(([k, t]) => [
    `${Pixel.edificio(k, 'mini-sprite')} ${t.nombre}`, ZONAS[t.zona].nombre.replace('Zona ', ''), `${d(t.coste)} + ${t.mat} 🧱`,
    k === 'vivienda' ? '6 pisos de alquiler' : k === 'tienda' ? 'Tienda municipal: comida y básicos'
      : t.produce ? `Trabajo que produce ${RECURSOS[t.produce].nombre.toLowerCase()}`
      : t.industria ? t.industria : k === 'oficina' ? 'Solo trabajo, pero bien pagado'
      : `${t.actividad.boton}: ${t.actividad.efecto}`]));

  const tablaPuestos = tabla(['Puesto', 'Dónde', 'Sueldo base', 'Plazas', 'Nivel'], Object.entries(PUESTOS)
    .sort((a, b) => a[1][1] - b[1][1]).map(([k, [p, s, n]]) => [p, TIPOS[k].nombre, d(s), n, TIPOS[k].nivel || 1]));

  const tablaEncargos = tabla(['Encargo', 'Energía', 'Paga', 'Nivel', 'Extra'], Object.values(ENCARGOS).map((e) =>
    [`${e.icono} ${e.nombre}`, `−${e.energia} ⚡`, e.paga ? d(e.paga) : '—', e.nivel || 1, e.extra || '']));

  const efecto = (p) => [p.energia ? `+${p.energia} ⚡` : '', p.felicidad ? `+${p.felicidad} 😊` : '', p.xp ? `+${p.xp} ⭐` : ''].filter(Boolean).join(' ');
  const tablaProductos = ciudad.productos.length ? tabla(['Producto', 'Efecto', 'Precio orientativo', 'Gasta', 'Se vende en'],
    [...ciudad.productos].sort((a, b) => a.id - b.id).map((p) => [
      `${ICONO_PRODUCTO[p.id] || ''} ${esc(p.nombre)}${p.casa ? ' 🏠' : ''}`, efecto(p), d(p.precio),
      `${p.cantidad} ${RECURSOS[p.recurso] ? RECURSOS[p.recurso].icono : ''}`, p.basico ? 'Tienda municipal y tiendas de vecinos' : 'Solo tiendas de vecinos'])) : '';

  const nombreArt = (id) => { const a = articuloPorId(id); return `${ICONO_ARTICULO[id] || ''} ${a ? esc(a.nombre) : id}`; };
  const tablaArticulos = ciudad.articulos.length ? tabla(['Artículo', 'Se hace en', 'Energía', 'Necesita', 'El mayorista te paga', 'El mayorista lo vende'],
    [...ciudad.articulos].sort((a, b) => a.orden - b.orden).map((a) => [
      nombreArt(a.id), TIPOS[a.edificio] ? TIPOS[a.edificio].nombre : a.edificio, `−${a.energia} ⚡`,
      a.receta ? Object.entries(a.receta).map(([id, n]) => `${n} ${nombreArt(id)}`).join(' + ') : 'Nada: se extrae',
      d(Math.round(a.precio * 0.6)), a.tipo === 'producto' ? d(Math.round(a.precio * 1.5)) : '—'])) : '';

  const yacimientos = YACIMIENTOS.map((m) => `<strong>${nombreArt(m)}</strong>: ${ciudad.barrios.filter((b) => b.id >= 0 && yacimientoDe(b) === m).map((b) => esc(b.nombre)).join(', ')}`);
  const especialidades = Object.entries(RECURSOS).map(([k, r]) => `<strong>${r.icono} ${r.nombre}</strong>: ${ciudad.barrios.filter((b) => b.especialidad === k).map((b) => esc(b.nombre)).join(', ')}`);

  const tablaGolpes = tabla(['Golpe', 'Nivel', 'Fama mínima', 'Energía', 'Éxito', 'Botín', 'Si te pillan'], Object.values(GOLPES).map((g) =>
    [`${g.icono} ${g.nombre}`, g.nivel, g.fama, `−${g.energia} ⚡`, `${g.exito} %`, `${g.botin} ¤`, `${g.carcel} min y hasta ${d(g.multa)}`]));

  const tablaPrendas = ciudad.prendas.length ? tabla(['Artículo', 'Tipo', 'Precio'], ciudad.prendas.filter((p) => !(p.oro > 0)).sort((a, b) => a.precio - b.precio).map((p) =>
    [esc(p.nombre), { gorro: 'Cabeza', torso: 'Ropa', gafas: 'Gafas', casa: 'Para la casa' }[p.ranura] || p.ranura, d(p.precio)])) : '';

  const RANURAS = { gorro: 'Cabeza', torso: 'Ropa', gafas: 'Gafas', casa: 'Para la casa', pelo: 'Peinado', espalda: 'A la espalda', mascota: 'Mascota', efecto: 'Efecto' };
  const tablaOro = ciudad.prendas.some((p) => p.oro > 0) ? tabla(['Artículo', 'Tipo', 'Precio'], ciudad.prendas.filter((p) => p.oro > 0).sort((a, b) => a.oro - b.oro).map((p) =>
    [esc(p.nombre), RANURAS[p.ranura] || p.ranura, `${p.oro} 🪙`])) : '';
  const tablaEventos = tabla(['Evento', 'Efecto en ese barrio durante el día'], Object.values(EVENTOS).map((e) => [`${e.icono} ${e.nombre}`, e.efecto]));

  const temas = [
    ['🚀', 'Primeros pasos', [
      ['¿Qué es Ciudad de Barrios?', `<p>Un juego de vida y gestión. La ciudad tiene 12 barrios. Tú eres un vecino: alquilas un piso, trabajas, comes, te diviertes, ahorras, abres una tienda, fabricas cosas… y, si eres alcalde, además diriges tu barrio. Todo lo que haces mueve la economía: tu alquiler, tus compras y tus impuestos van a las arcas del barrio, y con ellas el alcalde construye más cosas.</p>`],
      ['¿Cuál es el objetivo?', `<p>No hay un final. Puedes proponerte lo que quieras: ser el más rico, tener la mejor tienda, montar una industria, que tu barrio sea el más próspero o ser el delincuente más buscado. La pestaña <strong>Ranking</strong> compara todo eso.</p>`],
      ['¿Cómo empiezo?', `<ol><li>Crea una cuenta con email y contraseña (o pulsa «Jugar en solitario»).</li><li>Elige un nombre de 3 a 16 letras. Es único y no se puede cambiar después.</li><li>Empiezas con <strong>${d(100)}</strong>, 60 de energía, 60 de felicidad y nivel 1.</li></ol>
        <p>Lo primero que conviene hacer: <strong>alquilar un piso</strong> (${d(20)}), <strong>pedir un puesto de trabajo</strong> y <strong>trabajar turnos</strong>. Cuando te quedes sin energía, come algo en el Mercado o espera a que se recupere sola.</p>`],
      ['¿Qué barrio me toca?', `<p>Mientras queden barrios sin alcalde, se te adjudica el siguiente libre y <strong>tú eres su alcalde</strong>. Cuando los 12 tienen alcalde, los nuevos jugadores eligen a cuál unirse como vecinos.</p>`],
      ['¿Es gratis? ¿Hay compras con dinero real?', `<p>Jugar es gratis y todo lo que afecta al juego (dinero, trabajo, casas, tiendas, industria…) se consigue solo jugando. Lo único de pago es el <strong>oro 🪙</strong>, que sirve exclusivamente para personalización especial del avatar y no da ninguna ventaja.</p>`],
      ['¿Qué significa cada pestaña?', lista([
        '<strong>Ciudad</strong>: el mapa con los 12 barrios. Toca uno para visitarlo.',
        '<strong>Barrio</strong>: tu barrio: sus edificios (Lugares), las tiendas de vecinos y la gente con su chat.',
        '<strong>Mi vida</strong>: tu resumen, encargos, avatar y casa, industria, bajos fondos y banco.',
        '<strong>Tiendas</strong>: todas las tiendas de jugadores de la ciudad y la gestión de la tuya.',
        '<strong>Mercado</strong>: el mercado central de recursos y el mayorista.',
        '<strong>Ranking</strong>: clasificaciones de barrios, jugadores, tiendas y los más buscados.'])],
    ]],
    ['📊', 'Energía, felicidad, nivel y dinero', [
      ['¿Qué es la energía ⚡ y cómo se recupera?', `<p>Casi todo cuesta energía: trabajar un turno gasta ${CFG.energiaPorTurno}. Se recupera sola: <strong>1 punto cada 30 segundos</strong>, también cuando no estás jugando. Además puedes comer (pan, café, menú, pizza…) o pedir una revisión en la Clínica, que la deja al máximo.</p>`],
      ['¿Cuál es mi energía máxima?', lista([
        `Sin casa: <strong>${CFG.energiaSinCasa}</strong>. Con casa: <strong>${CFG.energiaConCasa}</strong>.`,
        `Cada sesión de gimnasio suma +1, hasta +${CFG.formaMax}.`,
        'Cada reforma de tu casa suma +5 (hay 3 reformas), solo mientras tengas casa.',
        'El máximo absoluto es 135.'])],
      ['¿Para qué sirve la felicidad 😊?', `<p>Va de 0 a 100 y <strong>baja 1 punto cada 15 minutos</strong> (y 3 por cada turno de trabajo). Afecta a tu sueldo: con 70 o más cobras un <strong>20 % más</strong>; con menos de 30, un <strong>20 % menos</strong>. Se sube con ocio (parque, bar, cine), comprando ropa, muebles, helados, juguetes… o paseando perros.</p>`],
      ['¿Cómo subo de nivel ⭐?', `<p>Cada 100 puntos de experiencia subes un nivel, hasta el <strong>nivel 10</strong>. Dan experiencia: trabajar (+10 por turno), los encargos (+2 a +8), leer en la Biblioteca (+12), estudiar en la Escuela (+40), los libros (+20), extraer mineral (+4), fabricar (+6 las piezas, +15 los productos) y los golpes que salen bien (+5).</p>`],
      ['¿Qué desbloquea cada nivel?', lista([
        'Cada nivel: <strong>+10 % de sueldo</strong>.',
        `Nivel ${CFG.nivelTienda}: abrir tu propia tienda; puestos de monitor, técnico y bibliotecario.`,
        'Nivel 3: administrativo y montador; encargos de clases particulares y programar.',
        `Nivel 4: profesor; los bajos fondos.`,
        'Nivel 5: médico; robar en comercios. Nivel 6: robar coches. Nivel 8: atracar el banco.'])],
      ['¿Qué pasa mientras no juego?', `<p>El tiempo sigue: tu energía se recupera, tu felicidad baja, se cobra el alquiler cada día, tu banco da intereses y, si estabas en la cárcel, la condena va corriendo. Tu dinero y tus cosas no los toca nadie.</p>`],
    ]],
    ['🏠', 'Vivienda', [
      ['¿Para qué quiero una casa?', `<p>Con casa tu energía máxima pasa de ${CFG.energiaSinCasa} a ${CFG.energiaConCasa}, puedes comprar muebles y videoconsola (marcados con 🏠) y puedes reformarla y decorarla.</p>`],
      ['¿Cuánto cuesta?', `<p>El alquiler son <strong>${d(20)} al día</strong>. Pagas el primer día al entrar y después se cobra solo cada 24 horas, estés conectado o no. Ese dinero va a los fondos de tu barrio.</p>`],
      ['¿Qué pasa si no puedo pagar el alquiler?', `<p>Te desahucian: pierdes el piso (sale en las noticias del barrio) y tu energía máxima vuelve a ${CFG.energiaSinCasa}. Puedes volver a alquilar cuando tengas dinero. Las reformas que hubieras hecho se conservan para tu próxima casa.</p>`],
      ['¿Cuánta gente cabe en un bloque?', `<p>6 vecinos por bloque en línea y 24 en el modo de un jugador. Si está lleno, el alcalde tiene que construir otro (caben hasta 4 edificios en la zona residencial).</p>`],
      ['¿Cómo reformo y decoro mi casa?', `<p>En <strong>Mi vida → Avatar y casa</strong>. Hay tres reformas (${REFORMAS.map(d).join(', ')}): cada una hace la casa más grande y da +5 de energía máxima. También puedes cambiar los colores de pared, tejado y puerta gratis y comprar extras (chimenea, valla, jardín, garaje, piscina).</p>`],
      ['¿Puedo cambiarme de barrio?', `<p>Sí: visita otro barrio desde el mapa y pulsa mudarte. Cuesta <strong>${d(CFG.mudanza)}</strong> y pierdes tu piso y tu trabajo (tendrás que buscarlos en el barrio nuevo). El alcalde no puede abandonar su barrio. Tu tienda, si tienes, se queda en el barrio donde la abriste.</p>`],
    ]],
    ['💼', 'Trabajo y encargos', [
      ['¿Cómo consigo trabajo?', `<p>En <strong>Barrio → Lugares</strong>, casi todos los edificios ofrecen un puesto: pulsa «Pedir el puesto». Solo puedes trabajar en edificios de tu barrio, tener un puesto a la vez, y cada edificio tiene plazas limitadas. Algunos piden nivel.</p>${tablaPuestos}`],
      ['¿Cuánto cobro por turno?', `<p>Cada turno gasta ${CFG.energiaPorTurno} de energía y da +10 de experiencia. El sueldo base se multiplica por:</p>${lista([
        '<strong>Nivel</strong>: +10 % por cada nivel por encima del 1.',
        '<strong>Antigüedad</strong>: +1 % por cada turno hecho en ese puesto, hasta +25 %. Si cambias de trabajo, vuelve a cero.',
        '<strong>Felicidad</strong>: +20 % con 70 o más; −20 % con menos de 30.',
        '<strong>Fiesta mayor</strong> en tu barrio: +50 % ese día.'])}<p>De ahí se descuenta el impuesto de tu barrio (lo fija el alcalde, entre 0 y ${CFG.impuestoMax} %), que va a los fondos del barrio.</p>`],
      ['¿Qué producen la granja, la fábrica y el taller?', `<p>Además de pagarte, cada turno añade recursos al almacén del barrio: la granja +4 🌾, la fábrica +3 🧱 y el taller +3 📦 (el taller gasta 2 🧱 por turno; si no hay, se para). Si es la especialidad del barrio, produce un 50 % más, y el doble si ese día hay racha productiva.</p>`],
      ['¿Qué son los encargos?', `<p>Trabajillos sueltos en <strong>Mi vida</strong>, sin necesidad de contrato. También pagan impuesto.</p>${tablaEncargos}<p>Repartir paga el doble si tienes coche y un 50 % más con bici o patinete. Programar exige tener un ordenador.</p>`],
      ['¿Puedo dejar el trabajo?', `<p>Sí, con «Dimitir», sin coste. Pierdes la antigüedad acumulada.</p>`],
    ]],
    ['🛒', 'Comer, comprar y divertirse', [
      ['¿Dónde compro comida?', `<p>En el <strong>Mercado</strong> de tu barrio (la tienda municipal) o en las tiendas de otros jugadores. Lo que compras se consume al momento: no se guarda.</p>${tablaProductos}<p>Los productos con 🏠 necesitan que tengas casa. No te dejan comprar algo que no vas a aprovechar (por ejemplo, comida con la energía al máximo).</p>`],
      ['¿Por qué un producto sale «escaso» o «agotado»?', `<p>La tienda municipal vende del almacén del barrio. Cuando quedan menos de 30 unidades de ese recurso, el precio sube poco a poco hasta el doble; si no queda suficiente, se agota. Lo arreglan los vecinos trabajando en granjas y talleres o el alcalde comprando en el Mercado central.</p>`],
      ['¿Qué puedo hacer para divertirme o mejorar?', tabla(['Lugar', 'Qué haces', 'Efecto', 'Cuesta'], Object.entries(TIPOS).filter(([, t]) => t.actividad).map(([, t]) =>
        [t.nombre, t.actividad.boton, t.actividad.efecto, [t.actividad.precio ? d(t.actividad.precio) : '', t.actividad.energia ? `${t.actividad.energia} ⚡` : ''].filter(Boolean).join(' y ') || 'Gratis'])) + '<p>Solo puedes usar los lugares de tu propio barrio. El bar gasta 1 🌾 del almacén por consumición.</p>'],
      ['¿Qué es el rasca?', `<p>Un boleto de ${d(CFG.rasca)} en Mi vida. Premios: 1 % de probabilidad de ${d(250)}, 10 % de ${d(40)} y 20 % de ${d(10)} (recuperas lo jugado). A la larga se pierde dinero.</p>`],
    ]],
    ['🏪', 'Tu propia tienda', [
      ['¿Cómo abro una tienda?', `<p>En la pestaña <strong>Tiendas</strong>. Necesitas nivel ${CFG.nivelTienda} y ${d(CFG.licenciaTienda)} para la licencia. Eliges nombre (3 a 24 letras, único) e icono. Solo puedes tener una, y queda en el barrio donde la abras.</p>`],
      ['¿Cómo funciona?', `<ol><li><strong>Abastecer</strong>: compras alimentos o bienes del almacén de tu barrio al precio del Mercado central (hasta 50 por compra; en la trastienda caben ${CFG.trastiendaMax} de cada).</li><li><strong>Poner precios</strong>: eliges qué productos vendes y a cuánto (de 1 a 9999 ¤). Puedes vender productos que la tienda municipal no tiene: helado, pizza, tarta, libro, juguete, zapatillas y videoconsola.</li><li><strong>Vender</strong>: cuando un jugador compra, se gasta el género de tu trastienda y tú cobras el precio menos el impuesto del barrio.</li></ol>`],
      ['¿Quién puede comprar en mi tienda?', `<p>Cualquier jugador de la ciudad, viva donde viva. Tú no puedes comprar en tu propia tienda.</p>`],
      ['¿Cómo sé si gano dinero?', `<p>Al poner precios se muestra lo que te cuesta a ti cada unidad. Pon el precio por encima de ese coste más el impuesto. El ranking muestra las tiendas con más ingresos.</p>`],
      ['¿Puedo vender lo que fabrico?', `<p>Sí: minerales, piezas, móviles, ordenadores y vehículos se pueden poner a la venta en tu tienda al precio que quieras (hasta 99999 ¤). Si los retiras, vuelven a tu inventario.</p>`],
      ['¿Qué pasa si cierro la tienda?', `<p>Los artículos que tenías anunciados vuelven a tu inventario, pero <strong>pierdes el género de la trastienda y la licencia no se devuelve</strong>.</p>`],
    ]],
    ['⚙', 'Industria', [
      ['¿Cómo funciona la cadena de producción?', `<p>Tiene tres pasos, cada uno en un edificio que debe existir <strong>en tu barrio</strong> (los construye el alcalde). No hace falta estar contratado en ellos.</p><ol><li><strong>Mina</strong>: extraes mineral (hierro, cobre, silicio).</li><li><strong>Planta</strong>: conviertes mineral en piezas (acero, cable, chips).</li><li><strong>Montaje</strong>: con piezas montas productos (móvil, ordenador, bici, patinete, coche).</li></ol>${tablaArticulos}<p>Todo se hace desde <strong>Mi vida → Industria</strong> y va a tu inventario personal.</p>`],
      ['¿Cuánto mineral saco?', `<p>2 unidades por extracción (20 ⚡), o <strong>4 si es el yacimiento de tu barrio</strong>:</p>${lista(yacimientos)}`],
      ['¿Qué hago con lo que fabrico?', lista([
        'Venderlo al <strong>mayorista</strong> (pestaña Mercado): paga el 60 % del valor, menos impuestos. Es dinero seguro e inmediato.',
        'Ponerlo a la venta en <strong>tu tienda</strong> al precio que quieras para otros jugadores.',
        'Usarlo: los vehículos y el ordenador tienen utilidad (ver abajo).'])],
      ['¿Y si mi barrio no tiene mina o planta?', `<p>Puedes comprar minerales y piezas a otros jugadores en sus tiendas, pedirle al alcalde que construya, o mudarte. El mayorista también vende productos terminados, pero un 50 % más caros.</p>`],
      ['¿Para qué sirven los vehículos, el ordenador y el móvil?', lista([
        '<strong>Bici, patinete y coche</strong>: se pueden lucir con tu avatar y mejoran la paga de repartir paquetes (+50 % bici o patinete, doble con coche).',
        '<strong>Ordenador</strong>: permite el encargo de programar, el mejor pagado.',
        '<strong>Móvil</strong>: de momento es solo para vender; da buen dinero.',
        'Si vendes el vehículo que llevabas puesto, desaparece de tu avatar.'])],
    ]],
    ['🕶', 'Bajos fondos y cárcel', [
      ['¿Cómo funciona el crimen?', `<p>Desde el nivel ${NIVEL_CRIMEN}, en <strong>Mi vida → Bajos fondos</strong>. Cada golpe tiene una probabilidad de éxito. Los golpes grandes exigen fama criminal, que se gana dando golpes pequeños.</p>${tablaGolpes}<p>Cuanta más fama tienes, más te vigilan: la probabilidad de éxito baja un punto por cada 4 de fama (nunca menos del 15 %).</p>`],
      ['¿Qué pasa si me pillan?', lista([
        'Pagas una multa (como mucho, el dinero que lleves en mano: lo del banco está a salvo).',
        'Vas a la cárcel los minutos indicados y sale en las noticias del barrio.',
        'Pierdes 10 de felicidad y aun así te sube algo la fama.'])],
      ['¿Qué no puedo hacer en la cárcel?', `<p>Trabajar, hacer encargos, pedir un puesto, extraer, fabricar ni dar golpes. Sí puedes comer, comprar, usar el banco, chatear y gestionar tu tienda.</p>`],
      ['¿Cómo salgo antes?', `<p>Pagando la <strong>fianza</strong>: ${d(10)} más ${d(6)} por cada minuto que te quede. O esperando: el aviso desaparece solo al cumplir.</p>`],
      ['¿Qué es la fama criminal y cómo la bajo?', `<p>Va de 0 a 100 y da tu rango (de «Ciudadano ejemplar» a «Capo»). Con <strong>30 o más no te contratan</strong> en escuela, clínica, oficina ni biblioteca, y apareces en «Los más buscados» del ranking. Se baja con el encargo de <strong>servicio comunitario</strong> (−5) o pagando al <strong>abogado</strong> (${d(80)}, −10).</p>`],
      ['¿A quién robo?', `<p>A nadie en concreto: no se puede robar a otros jugadores. La única excepción es «robar en un comercio», que saca el botín de los fondos de tu propio barrio.</p>`],
    ]],
    ['🧑‍🎨', 'Avatar y ropa', [
      ['¿Cómo cambio mi personaje?', `<p>En <strong>Mi vida → Avatar y casa</strong> (o tocando tu cara arriba). Cambiar piel, ojos, expresión, peinado, barba y colores es gratis. Tu avatar se ve en el chat, en la lista de vecinos y en el mapa.</p>`],
      ['¿Qué se puede comprar con dinero del juego?', `${tablaPrendas}<p>Se compra una vez y es tuyo para siempre; puedes ponértelo y quitártelo cuando quieras. La mitad del precio va a los fondos del barrio.</p>`],
      ['¿Qué es el oro 🪙 y cómo se consigue?', `<p>Es una segunda moneda para la <strong>personalización especial</strong>: peinados, trajes, alas, capas, mascotas y efectos. <strong>No se gana jugando</strong>: solo viendo anuncios (+5 de oro por anuncio, hasta 6 al día) o comprando paquetes con dinero real. Es solo estética: no da energía, dinero ni ventajas. Tu oro y las opciones están en <strong>Mi vida → Avatar y casa</strong>.</p><p>Si ves «próximamente» en los botones, es que los anuncios o los pagos aún no están activados. En el modo de un jugador no hay oro.</p>`],
      ['¿Qué se puede comprar con oro?', `${tablaOro}<p>Como el resto de prendas, se compra una vez y es tuyo para siempre. El oro no se puede pasar a otros jugadores ni cambiar por dinero del juego.</p>`],
    ]],
    ['🏦', 'Banco y pagos', [
      ['¿Para qué sirve el banco?', `<p>En <strong>Mi vida → Banco</strong>. Lo que ingresas da un <strong>2 % de interés al día</strong> (máximo ${d(50)} diarios) y está a salvo de las multas. Ingresar y retirar es gratis e inmediato. Para pagar cualquier cosa necesitas el dinero en mano.</p>`],
      ['¿Puedo dar dinero a otro jugador?', `<p>Sí, desde el banco: escribes su nombre exacto y la cantidad. No hay comisión. Sirve para préstamos, regalos o tratos entre jugadores (por ejemplo, pagar a alguien para que te fabrique algo).</p>`],
    ]],
    ['🏛', 'Alcaldes y economía del barrio', [
      ['¿Qué hace un alcalde?', lista([
        '<strong>Construir</strong> en los solares libres con fondos y materiales del barrio.',
        `<strong>Fijar el impuesto</strong> (0 a ${CFG.impuestoMax} %) sobre sueldos, encargos y ventas.`,
        '<strong>Comerciar</strong> recursos del almacén en el Mercado central.',
        'Además es un vecino más: trabaja, compra y vive como todos.'])],
      ['¿Con qué empieza cada barrio?', `<p>Con ${d(500)} de fondos, un impuesto del 10 %, un almacén con 40 🌾, 30 🧱 y 25 📦, y cuatro edificios: un bloque de viviendas, un mercado, un parque y la industria de su especialidad.</p>${lista(especialidades)}`],
      ['¿De dónde salen los fondos del barrio?', lista([
        'Los alquileres (íntegros) y los impuestos.',
        'La mitad de lo que se gasta en la tienda municipal, el ocio, la ropa, las reformas y las licencias de tienda.',
        'Lo que pagan las tiendas al abastecerse, las multas y las fianzas.',
        'Lo que el alcalde venda en el Mercado central.'])],
      ['¿Qué se puede construir?', `<p>Cada zona tiene solares limitados: ${Object.values(ZONAS).map((z) => `${z.nombre.replace('Zona ', '')} ${z.solares}`).join(', ')}. Los edificios no se pueden derribar, así que conviene pensarlo.</p>${tablaEdificios}`],
      ['¿Qué impuesto conviene?', `<p>Alto llena las arcas pero los vecinos cobran menos y pueden mudarse; bajo atrae gente y tiendas. Los vecinos ven el impuesto de cada barrio antes de mudarse.</p>`],
      ['¿Cómo funciona el Mercado central?', `<p>Solo los alcaldes compran y venden ahí, en nombre del barrio (hasta 50 unidades por operación). El precio de cada recurso <strong>sube cuando hay poco y baja cuando sobra</strong>, y cambia con cada compra o venta de cualquier barrio. Comprar lleva un recargo del 10 % y vender un descuento del 10 %. Los dueños de tiendas se abastecen a ese mismo precio.</p>`],
      ['¿Cómo funcionan las elecciones?', `<p>Cada barrio vota a su alcalde <strong>cada 7 días</strong> (cada día en el modo de un jugador). La urna está en la página del barrio, con la cuenta atrás hasta el recuento.</p>${lista([
        `<strong>Presentarse</strong> cuesta ${d(50)} de tasas (van a los fondos del barrio) y puedes poner un lema de campaña de hasta 80 letras. Puedes cambiar el lema gratis o retirarte cuando quieras.`,
        '<strong>Votar</strong> es gratis, el voto es público y puedes cambiarlo hasta el recuento. Los candidatos también votan (a sí mismos, si quieren).',
        'Para votar o presentarte tienes que estar empadronado: <strong>tener casa alquilada en el barrio</strong>.',
        'El recuento se hace solo cuando vence el plazo: gana quien tenga más votos, y hace falta al menos uno.',
        'En caso de empate sigue el alcalde actual si está entre los empatados; si no, gana quien se presentó antes.',
        'Tras el recuento se borran votos y candidaturas y empieza una campaña nueva.'])}`],
      ['¿Qué pasa si nadie se presenta o nadie vota?', `<p>El alcalde continúa. La excepción: si el alcalde lleva <strong>más de 7 días sin entrar al juego</strong>, en el siguiente recuento le releva automáticamente el vecino activo de más nivel, para que ningún barrio se quede abandonado.</p>`],
      ['¿Puedo dejar de ser alcalde o echar a uno?', `<p>Se le echa en las urnas: preséntate (o apoya a otro candidato) y consigue más votos que él. Un alcalde no puede dimitir ni mudarse mientras lo sea; deja el cargo cuando pierde unas elecciones, y entonces vuelve a ser un vecino más. Si te mudas de barrio pierdes tu candidatura y tu voto.</p>`],
    ]],
    ['🥊', 'Combate, hospital y recompensas', [
      ['¿Cómo funcionan los atributos de combate?', `<p>Tienes cuatro y todos empiezan en 10. Se entrenan en <strong>Mi vida › Combate</strong> si tu barrio tiene gimnasio: cada sesión gasta 10 de energía y sube el atributo de 1 a 4 puntos (más cuanto más feliz estás).</p>${tabla(['Atributo', 'Para qué sirve'], [
        ['💪 Fuerza', 'El daño de tus golpes.'], ['🛡 Defensa', 'Reduce el daño que recibes.'],
        ['⚡ Velocidad', 'Probabilidad de acertar.'], ['🎯 Destreza', 'Probabilidad de esquivar.']])}`],
      ['¿Cómo ataco a otro vecino?', `<p>Desde la lista de rivales de Mi vida › Combate. Los dos tenéis que ser de <strong>nivel 3 o más</strong> y atacar gasta 25 de energía. La pelea se resuelve sola, por asaltos: tu velocidad contra su destreza decide si aciertas, y tu fuerza contra su defensa cuánto daño haces. Cada uno tiene 100 de vida más 10 por nivel. Si tras 30 asaltos nadie cae, son tablas.</p>${tabla(['Ataque', 'Si ganas'], [
        ['Paliza', 'El rival pasa 10 min en el hospital y tú ganas 15 de experiencia.'],
        ['Atracar', 'Le quitas del 5 al 15 % del dinero que lleve encima (máximo 2000 ¤), 5 min de hospital para él y +3 de fama criminal para ti.'],
        ['Hospitalizar', 'El rival pasa 30 min en el hospital.']])}<p>Si pierdes, quien pasa 15 min en el hospital eres tú, y el rival gana experiencia.</p>`],
      ['¿Cómo me protejo?', lista([
        'Por debajo del nivel 3 nadie puede atacarte.',
        'Después de recibir un ataque quedas <strong>protegido una hora</strong>.',
        'El dinero del <strong>banco</strong> no se puede robar: lleva encima solo lo que vayas a gastar.',
        'Entrena defensa y destreza: los atacantes eligen presas más flojas que ellos.',
        'En el hospital o en la cárcel nadie puede atacarte.'])],
      ['¿Qué pasa en el hospital?', `<p>No puedes trabajar, hacer encargos, entrenar, explorar, fabricar ni pelear hasta que te den el alta. Puedes esperar o pagarla: ${d(10)} más ${d(5)} por cada minuto que falte. Sí puedes comprar, chatear, votar y gestionar tu tienda.</p>`],
      ['¿Qué son las recompensas?', `<p>Puedes poner precio a la cabeza de cualquier vecino (de ${d(50)} a ${d(5000)}). El dinero queda en depósito y lo cobra el primero que le gane una pelea, del tipo que sea. Es anónimo, y los vecinos con recompensa aparecen los primeros en la lista de rivales.</p>`],
    ]],
    ['🧳', 'Viajes, estudios, bolsa y casino', [
      ['¿Cómo funcionan los viajes?', `<p>En <strong>Mi vida › Viajar</strong> compras un billete y tu personaje sale de la ciudad. Al llegar puedes comprar género que aquí no hay, hasta llenar la maleta (6 cosas, 9 con el curso de Idiomas). Cuando quieras, pulsas volver (tarda lo mismo que la ida) y, ya en casa, un mayorista te compra toda la maleta.</p>${tabla(['Destino', 'Trayecto', 'Billete', 'Nivel', 'Género (allí → aquí)'],
        (ciudad.destinos || []).map((x) => [`${x.icono} ${esc(x.nombre)}`, `${x.minutos} min`, d(x.billete), x.nivel,
          (ciudad.mercancias || []).filter((m) => m.destino === x.id).map((m) => `${esc(m.nombre)} ${m.compra} → ${m.venta} ¤`).join(', ')]))}
        <p>Mientras estás fuera no puedes trabajar, hacer encargos, entrenar, explorar ni pelear, pero nadie puede atacarte. Cada venta de maleta da 10 de experiencia.</p>`],
      ['¿Qué cursos puedo estudiar?', `<p>En <strong>Mi vida › Estudios</strong>. Pagas la matrícula, el curso avanza solo (aunque cierres el juego) y al terminar te deja una ventaja para siempre. Solo uno a la vez.</p>${tabla(['Curso', 'Dura', 'Matrícula', 'Nivel', 'Ventaja'],
        (ciudad.cursos || []).map((c) => [`${c.icono} ${esc(c.nombre)}`, c.minutos >= 60 ? `${c.minutos / 60} h` : `${c.minutos} min`, d(c.coste), c.nivel, esc(c.efecto)]))}`],
      ['¿Cómo funciona la bolsa?', `<p>En <strong>Mi vida › Banco</strong> cotizan cinco empresas. El precio de cada una se mueve solo una vez por hora, hasta un 6 % arriba o abajo, sin que nadie pueda saber hacia dónde: puedes ganar o perder. Comprar y vender lleva un 1 % de comisión (ninguna con el curso de Finanzas). El gráfico enseña las últimas horas.</p>`],
      ['¿Y el casino?', `<p>También en Mi vida › Banco: una ruleta del 0 al 36. Apostando a rojo, negro, par o impar doblas la apuesta si aciertas; a un número concreto cobras 36 veces. La apuesta va de ${d(5)} a ${d(500)} y hay un tope de <strong>20 tiradas al día</strong>. Como en cualquier casino, a la larga gana la casa.</p>`],
      ['¿Qué son las medallas?', `<p>Logros que se quedan para siempre en tu ficha (Mi vida › Resumen) y salen en las noticias del barrio cuando los consigues.</p>${tabla(['Medalla', 'Cómo se gana'],
        (ciudad.medallas || []).map((m) => [`${m.icono} ${esc(m.nombre)}`, esc(m.detalle)]))}`],
    ]],
    ['🎯', 'Premio diario, misiones, taller y armas', [
      ['¿Qué es el premio diario?', `<p>En <strong>Mi vida › Resumen</strong> puedes recoger un premio una vez al día: ${d(30)} más ${d(15)} por cada día seguido que lleves (hasta el séptimo), 20 de energía y algo de experiencia. Cada séptimo día seguido trae una paga extra de ${d(150)}. Si un día no entras, la racha vuelve a empezar.</p>`],
      ['¿Cómo funcionan las misiones?', `<p>Cada día tienes estas misiones. El contador avanza solo mientras juegas y, al completarla, pulsas <strong>Cobrar</strong>. Vuelven a empezar cada día, igual que el premio diario (el día cambia a medianoche en hora universal: la una o las dos de la madrugada en España).</p>${tabla(['Misión', 'Premio', 'Experiencia'],
        (ciudad.misiones || []).map((m) => [`${m.icono} ${esc(m.nombre)}`, d(m.premio), m.xp]))}`],
      ['¿Cómo invito a mis amigos?', `<p>En el modo multijugador, al final de <strong>Mi vida › Resumen</strong> tienes tu enlace de invitación y botones para compartirlo. Quien cree su personaje entrando por tu enlace empieza con ${d(100)} de más, y tú cobras ${d(200)} cuando esa persona llegue a nivel 3. Si alguien entró sin el enlace, puede escribir tu nombre en ese mismo apartado mientras esté por debajo del nivel 3. Solo se puede tener un padrino.</p>`],
      ['¿Para qué sirve tener vehículo?', `<p>Además de pagar más en los repartos, si lo llevas puesto (Mi vida › Avatar y casa) los <strong>viajes y las expediciones duran menos</strong>: con bicicleta un 10 % menos, con patinete un 15 % y con coche un 30 %. También ayuda a huir en los golpes: +3 puntos de éxito (+6 con coche).</p>`],
      ['¿Qué mejoras tiene el taller?', `<p>Debajo de tu vehículo, en Mi vida › Avatar y casa. Se compran una sola vez y sirven para cualquier vehículo que lleves puesto; a pie no cuentan. Por mucho que mejores, un trayecto nunca baja del 40 % de su duración.</p>${tabla(['Mejora', 'Qué hace', 'Precio', 'Nivel'],
        (ciudad.mejoras || []).map((m) => [`${m.icono} ${esc(m.nombre)}`, esc(m.detalle), d(m.precio), m.nivel]))}<p>El color del vehículo lo eliges gratis en el mismo sitio.</p>`],
      ['¿Dónde consigo armas?', `<p>En el mercado negro de <strong>Mi vida › Bajos fondos</strong> (nivel 4). Un arma hace más daño en las peleas y sube la probabilidad de éxito de los golpes (un punto por cada 4 % de daño, hasta 12). Una protección reduce el daño que recibes. Llevas un arma y una protección a la vez, y lo que compras no se pierde ni se gasta. Algunas solo te las venden con fama criminal.</p>${tabla(['Objeto', 'Efecto', 'Precio', 'Nivel', 'Fama'],
        (ciudad.armas || []).map((a) => [`${a.icono} ${esc(a.nombre)}`, a.tipo === 'arma' ? `+${a.bono} % de daño` : `−${a.bono} % de daño recibido`, d(a.precio), a.nivel, a.fama || '—']))}<p>Entre la protección y el chasis reforzado nunca se quita más de la mitad del daño.</p>`],
    ]],
    ['🏆', 'Temporadas, propiedades, oficios y eventos', [
      ['¿Qué son las temporadas?', `<p>Cada tres semanas (tres días en el modo de un jugador) se cierra una clasificación: gana quien más experiencia haya conseguido en ese tiempo. El podio se lleva ${d(3000)}, ${d(1500)} y ${d(750)} y un trofeo que queda para siempre en su vitrina. Después todos vuelven a empezar de cero en la clasificación (no pierdes nivel ni dinero). Se ve en la página Ranking.</p>`],
      ['¿Qué es el concurso de barrios?', `<p>Cada turno de trabajo, encargo, expedición, entrenamiento, golpe, pelea ganada o misión cobrada suma puntos a tu barrio. Al cambiar la semana, el barrio con más puntos recibe ${d(1000)} para sus arcas y ${d(150)} cada vecino.</p>`],
      ['¿Cómo funcionan las propiedades?', `<p>En <strong>Mi vida › Carrera</strong> puedes comprar propiedades que pagan renta cada hora, también cuando no estás. Solo acumulan unas horas, así que hay que pasar a cobrar.</p>${tabla(['Propiedad', 'Precio', 'Renta', 'Acumula', 'Nivel'],
        (ciudad.inmuebles || []).map((i) => [`${i.icono} ${esc(i.nombre)}`, d(i.precio), `${d(i.renta)}/h`, `${i.tope} h`, i.nivel]))}`],
      ['¿Qué oficios hay?', `<p>A nivel 5 eliges oficio en Mi vida › Carrera. El primero es gratis; cambiar cuesta ${d(2000)}.</p>${tabla(['Oficio', 'Ventaja'], [
        ['🧳 Comerciante', 'Vende la maleta de los viajes un 15 % más cara.'], ['🔧 Mecánico', 'Mejoras del vehículo un 30 % más baratas y trayectos un 5 % más cortos.'],
        ['🩺 Médico', `Su alta es gratis y cobra (de ${d(20)} a ${d(150)}) por dar el alta a otros vecinos.`],
        ['🚓 Policía', 'Detiene a quien tenga 20 o más de fama criminal: 15 min de cárcel para el detenido y 4 ¤ por punto de fama para el agente. Si falla, 5 min de hospital. No puede dar golpes ni entrar con 10 o más de fama.']])}`],
      ['¿Qué son los eventos de ciudad?', `<p>Tres veces al día, durante dos horas, hay una ventaja para toda la ciudad. Empiezan a las 12:00, 18:00 y 21:00 en hora universal (una o dos horas más en España) y se anuncian en una franja bajo la cabecera.</p>${tabla(['Evento', 'Ventaja'], [
        ['🚚 Furgón blindado', 'Los golpes dan un 50 % más.'], ['💼 Feria de empleo', 'Los sueldos suben un 30 %.'], ['🏷 Rebajas', 'Armas y mejoras un 20 % más baratas.'], ['🏋 Entrenador invitado', 'Cada sesión de gimnasio da un punto más.']])}`],
      ['¿Qué es el cofre semanal?', `<p>Si cobras 15 misiones diarias en la misma semana, en Mi vida › Resumen se abre un cofre con entre ${d(300)} y ${d(700)} y 40 de experiencia.</p>`],
      ['¿Qué es la vitrina?', '<p>Toca el nombre de cualquier vecino (en la calle de su barrio o en el Ranking) para ver su ficha: trofeos de temporada, piezas únicas, colecciones completas, medallas y propiedades. Desde ahí también puedes regalarle dinero, ofrecerle un préstamo o proponerle ser pareja o socio.</p>'],
    ]],
    ['🐾', 'Mascotas, padrinos, carteles y avisos', [
      ['¿Qué es la mascota de compañía?', `<p>Un animal que vive contigo; se adopta en <strong>Mi vida › Resumen</strong> con dinero del juego (no con oro) y aparece en tu ficha. Cuidarlo cuesta ${d(15)} una vez al día y da felicidad. Su ventaja solo cuenta si lo has cuidado en las últimas 48 horas.</p>${tabla(['Mascota', 'Precio', 'Ventaja'], [
        ['🐈 Gato', d(400), 'cuidarlo da +12 de felicidad en vez de +6'], ['🐕 Perro', d(900), '8 % menos de daño en las peleas'], ['🦜 Loro', d(1500), '+4 % de sueldo'], ['🐎 Caballo', d(4000), '+6 de energía máxima']])}
        <p>Solo se puede tener una. Es distinta de las mascotas de adorno del avatar, que son de oro y no dan ventajas.</p>`],
      ['¿Cómo se apadrina a un novato?', `<p>Si tienes <strong>nivel 6</strong>, abre la ficha de un vecino de nivel 1 a 3 que no tenga padrino y ofrécete. Es gratis. Si acepta, tu ahijado cobra un <strong>10 % más de sueldo</strong> hasta el nivel 6 y, cuando llegue, tú cobras ${d(400)}. Puedes tener hasta tres ahijados a la vez; cada vecino solo tiene un padrino en su vida.</p>`],
      ['¿Cómo recluto gente para mi banda?', `<p>El jefe puede poner un <strong>cartel de reclutamiento</strong> en <strong>Mi vida › Banda</strong>: un texto de hasta 140 letras que cuesta ${d(150)} de los fondos de la banda y dura dos días. Sale en el diario de la ciudad y encabeza la lista de bandas de todos los vecinos sin banda, con un botón para unirse. Se puede renovar o quitar cuando se quiera.</p>`],
      ['¿El juego me avisa si pasa algo?', '<p>Si activas los avisos al final de <strong>Mi vida › Resumen</strong>, el navegador te avisa cuando te atacan, te proponen algo o empieza un evento de ciudad, <strong>mientras tengas el juego abierto</strong> en otra pestaña o en segundo plano. Con el juego cerrado no llegan avisos: lo que pasó lo verás en «Mientras no estabas» al volver.</p>'],
    ]],
    ['💍', 'Golpes en equipo, subastas, préstamos y parejas', [
      ['¿Cómo se da un golpe en equipo?', `<p>En <strong>Mi vida › Banda</strong>. Un miembro de nivel 4 lo planea, los demás se apuntan con un papel distinto y quien lo planeó da la orden cuando hay gente suficiente (libre y con 30 de energía). El botín se reparte a partes iguales; si sale mal, todos a la cárcel.</p>${tabla(['Golpe', 'Personas', 'Éxito de base', 'Botín', 'Cárcel'], [
        ['💎 La joyería', 3, '45 %', '2400–3600 ¤', '30 min'], ['🚚 El furgón blindado', 4, '35 %', '5000–8000 ¤', '45 min']])}
        <p>Suben la probabilidad: el conductor con vehículo (+6, o +12 con coche), el vigilante por su destreza y el cerrajero por su velocidad (hasta +10 cada uno), el músculo por su arma (hasta +12) y cada persona de más (+3). Nunca pasa del 90 %.</p>`],
      ['¿Cómo funcionan las subastas?', '<p>Al final de <strong>Mi vida › Explorar</strong>. Puedes sacar a subasta cualquier objeto de colección (también las piezas únicas) durante 24 horas (2 en un jugador). Cada puja debe superar a la anterior al menos un 5 %; el dinero queda retenido y se devuelve si alguien te supera. Una puja en los últimos minutos alarga la subasta 5 minutos. La casa se queda el 5 % y, si nadie puja, el objeto vuelve a su dueño.</p>'],
      ['¿Puedo prestar o regalar dinero?', `<p>Sí, en <strong>Mi vida › Banco</strong> o desde la ficha de un vecino. Un préstamo va de ${d(50)} a ${d(20000)}, con hasta un 50 % de interés y de 1 a 14 días de plazo; el dinero se aparta al ofrecerlo y vuelve si el otro lo rechaza. Si vence sin pagar, se cobra automáticamente lo que el deudor tenga (en mano y en el banco) y, si no alcanza, queda marcado como moroso en su ficha hasta saldar la deuda.</p>`],
      ['¿Para qué sirve tener pareja o socio?', `<p>Desde la ficha de otro vecino puedes pedirle matrimonio (el anillo cuesta ${d(500)}) o proponerle ser socios (la notaría, ${d(300)}). Si acepta: la pareja da +5 de energía máxima a los dos y el socio +5 % de sueldo a los dos. Solo se puede tener una pareja y un socio. Se puede romper cuando se quiera; el dinero de la propuesta no se devuelve.</p>`],
      ['¿Cómo apago los sonidos?', '<p>Con el botón «Sonido» al final de Mi vida › Resumen.</p>'],
    ]],
    ['🤝', 'Bandas y guerras', [
      ['¿Qué es la sede de la banda?', `<p>El sitio donde se reúne la banda. El fundador la elige al crearla (se paga aparte de los ${d(1000)} de fundación) y más adelante el jefe puede mudarla pagando con los fondos comunes. De la sede dependen cuántos miembros caben, lo que da pasarse por allí (una vez al día cada miembro) y qué parte de los fondos os quitan si perdéis una guerra. Dentro hay una sala de reuniones: un chat que solo leen los miembros.</p>${tabla(['Sede', 'Precio', 'Miembros', 'Reunirse', 'Si perdéis una guerra'],
        (ciudad.sedes || []).map((s) => [`${s.icono} ${esc(s.nombre)}`, s.precio ? d(s.precio) : 'Gratis', s.plazas, `+${s.animo} de felicidad${s.descanso ? `, +${s.descanso} de energía` : ''}`, `−${s.botin} % de los fondos`]))}`],
      ['¿Qué es una banda?', `<p>Un grupo de vecinos de cualquier barrio (cuántos caben depende de su sede). Los miembros no pueden atacarse entre sí, cada pelea que gana uno suma 1 de respeto a la banda, y hay una clasificación de bandas en el Ranking. Se gestiona en <strong>Mi vida › Banda</strong>.</p>`],
      ['¿Cómo fundo o entro en una?', lista([
        `<strong>Fundar</strong>: nivel 4 y ${d(1000)}, que quedan como fondos de la banda. Quien la funda es el jefe.`,
        '<strong>Entrar</strong>: nivel 3 y que queden plazas. La entrada es libre; el jefe puede expulsar a quien quiera.',
        '<strong>Salir</strong>: cuando quieras. Si se va el jefe manda el miembro de más nivel; si no queda nadie, la banda se disuelve.',
        'Cualquier miembro puede <strong>aportar dinero</strong> a los fondos.'])],
      ['¿Cómo funcionan las guerras?', `<p>El jefe puede declarar la guerra a otra banda por ${d(500)} de los fondos. Dura <strong>24 horas</strong> y cada banda solo puede tener una a la vez. Cada pelea ganada a un miembro de la banda rival vale un punto (también si te atacan y pierden). Al terminar, la que tenga más puntos gana 10 de respeto y se queda con el 20 % de los fondos de la perdedora. Si empatan, no pasa nada.</p>`],
    ]],
    ['🧭', 'Explorar y coleccionar', [
      ['¿Cómo mando a mi personaje a explorar?', `<p>En <strong>Mi vida › Explorar</strong> eliges un lugar. La expedición gasta energía al salir y tarda un rato real; mientras tanto puedes seguir trabajando, comprando o lo que quieras. Solo puede haber una expedición a la vez. Cuando vuelve, pulsa <strong>Abrir la mochila</strong> para recoger lo encontrado (no caduca: te espera aunque cierres el juego).</p>`],
      ['¿Qué lugares hay?', tabla(['Lugar', 'Tarda', 'Energía', 'Nivel', 'Monedas'],
        (ciudad.lugares || []).map((l) => [`${l.icono} ${esc(l.nombre)}`, `${l.minutos} min`, l.energia, l.nivel, `${l.min_oro}–${l.max_oro} ¤`]))
        + '<p>En la cárcel no se puede salir de expedición.</p>'],
      ['¿Qué puedo encontrar?', lista([
        'Siempre <strong>monedas</strong> y algo de <strong>experiencia</strong> (más cuanto más larga es la expedición).',
        'Casi la mitad de las veces, <strong>minerales o piezas</strong> (hierro, cobre, acero, chips…) que van a tu inventario y sirven para fabricar o vender.',
        'Uno o dos <strong>objetos de colección</strong> propios de ese lugar: periódicos antiguos, monedas, fósiles, maquinaria… 62 % comunes, 28 % raros y 10 % épicos.',
        'Con un 4 % de suerte, la <strong>pieza única</strong> del lugar, si nadie la tiene todavía.'])],
      ['¿Qué son las colecciones?', `<p>Los objetos se agrupan en colecciones de seis. Cada una reparte sus piezas por varios lugares, así que hay que explorar distintos sitios. Al completar una cobras su premio (una sola vez) y 60 de experiencia, y sale en las noticias del barrio.</p>${tabla(['Colección', 'Objetos', 'Premio'],
        (ciudad.colecciones || []).map((c) => [`${c.icono} ${esc(c.nombre)}`, (ciudad.hallazgos || []).filter((h) => h.coleccion === c.id).length, c.premio ? d(c.premio) : '—']))}`],
      ['¿Qué son las piezas únicas?', `<p>Hay una en cada lugar y <strong>solo existe un ejemplar en toda la ciudad</strong>: se la queda quien la encuentra primero, da 100 de experiencia extra y todos ven quién la tiene. No se pueden vender ni perder.</p>`],
      ['¿Qué hago con los repetidos?', `<p>El anticuario (botón «Vender repetidos» del álbum) te los compra todos de golpe y te deja uno de cada: ${d(8)} los comunes, ${d(25)} los raros y ${d(80)} los épicos.</p>`],
    ]],
    ['🎉', 'Eventos, ranking y vida social', [
      ['¿Qué son los eventos del día?', `<p>Cada día (cambia a la 1:00 o 2:00 de la madrugada, hora peninsular) un barrio distinto tiene un evento. Se anuncia arriba del mapa.</p>${tablaEventos}`],
      ['¿Cómo se calcula el ranking?', lista([
        '<strong>Barrios</strong>: fondos + valor del almacén + 300 por edificio + 150 por tienda + 100 por vecino.',
        '<strong>Jugadores</strong>: dinero en mano más banco.',
        '<strong>Tiendas</strong>: ingresos totales.',
        '<strong>Los más buscados</strong>: fama criminal.'])],
      ['¿Cómo hablo con otros jugadores?', `<p>En <strong>Barrio → Vecinos y chat</strong> está el chat de tu barrio (mensajes de hasta 200 letras). Ahí también ves quién vive en el barrio y las noticias: quién se muda, a quién contratan, qué se inaugura o a quién detienen.</p>`],
    ]],
    ['🎮', 'Modo de un jugador', [
      ['¿Qué es?', `<p>Una partida privada, con las mismas reglas, que funciona dentro de tu navegador. Se entra con «Jugar en solitario» en la pantalla de inicio. La primera vez descarga unos 17 MB.</p>`],
      ['¿Quiénes son los demás vecinos?', `<p>Son vecinos simulados que se comportan como jugadores: la ciudad empieza con un alcalde en cada barrio y tres vecinos en el tuyo, y después va llegando gente nueva: uno cada 4 minutos hasta ser 26 y, después, uno cada 2 minutos mientras queden pisos libres en algún barrio, hasta <strong>1000 vecinos</strong>. Para que quepan, en este modo cada bloque tiene 24 pisos (en línea son 6) y cada edificio cuatro veces más puestos de trabajo. Con tanta gente no todos se mueven a la vez: en cada momento actúa un grupo distinto.</p>${lista([
        'Cada uno tiene su <strong>carácter</strong>: currantes, comerciantes, estudiosos, fiesteros, industriales, ahorradores y algún pillo.',
        'Siguen un <strong>horario</strong> con la hora real: trabajan sobre todo por la mañana y por la tarde, salen por la noche y de madrugada casi todos duermen.',
        'Atienden sus necesidades: buscan piso y el trabajo mejor pagado, comen cuando están cansados y se divierten cuando están tristes.',
        '<strong>Compran en las tiendas, también en la tuya</strong>, si el precio es razonable (hasta un 40 % sobre el orientativo), y compran vehículos y ordenadores que pongas a la venta.',
        'Abren tiendas, fabrican, ahorran en el banco, compran ropa, reforman su casa y alguno acaba en la cárcel.',
        'Los alcaldes construyen lo que le falta a su barrio y ajustan los impuestos.',
        'Hablan en el chat de lo que les pasa de verdad y <strong>te contestan</strong> si escribes.'])}`],
      ['¿Pasa el tiempo si no juego?', `<p>Sí. Al volver, la ciudad se pone al día: los vecinos han trabajado, comprado y construido mientras no estabas (se simula como mucho el equivalente a un buen rato, para no hacerte esperar), y pueden haber llegado vecinos nuevos.</p>`],
      ['¿Dónde se guarda la partida?', `<p>Solo en ese dispositivo y ese navegador. Si borras los datos del navegador o juegas en modo incógnito, se pierde. No se mezcla con el multijugador: son dos partidas distintas.</p>`],
      ['¿Cómo vuelvo al modo en línea o empiezo de cero?', `<p>En <strong>Mi vida</strong>, abajo del todo: «Salir al modo en línea» (la partida se conserva) y «Borrar la partida».</p>`],
    ]],
    ['🛟', 'Cuenta y problemas', [
      ['No me llega el email de confirmación', `<p>Mira en la carpeta de correo no deseado. Hasta que pulses el enlace no podrás entrar.</p>`],
      ['He olvidado la contraseña', `<p>Todavía no hay recuperación automática: avisa al administrador del juego.</p>`],
      ['Me sale «La base de datos no está actualizada»', `<p>Es un aviso para el administrador: hay que volver a ejecutar el archivo <code>schema.sql</code> en Supabase. No se pierde nada.</p>`],
      ['No veo los últimos cambios o algo se queda colgado', `<p>Recarga la página. Si sigue igual, recarga sin caché (en el móvil, cierra la pestaña y vuelve a abrirla).</p>`],
      ['¿Puedo jugar en el móvil? ¿Se puede instalar?', `<p>Sí, está pensado para móvil. Puedes usar «Añadir a pantalla de inicio» en el menú del navegador para tenerlo como una app.</p>`],
      ['¿Puedo tener dos personajes?', `<p>Uno por cuenta. El nombre no se puede cambiar ni el personaje borrar desde el juego.</p>`],
    ]],
    ['💡', 'Consejos', [
      ['Trucos para empezar bien', lista([
        'Alquila piso cuanto antes: 40 puntos más de energía son casi dos turnos extra por recarga.',
        'Mantén la felicidad por encima de 70: el paseo por el parque es casi gratis y supone un 20 % más de sueldo.',
        'No cambies de trabajo sin motivo: la antigüedad llega a dar un 25 % más.',
        'Lee en la biblioteca cuando te sobre un poco de energía: subir de nivel sube todos tus sueldos.',
        'Guarda en el banco lo que no vayas a gastar: da intereses y las multas no lo tocan.',
        'El menú del día es la comida que más energía da por moneda.',
        'Si eres alcalde, construye pronto una biblioteca y un bar: retienen a los vecinos y dan ingresos al barrio.'])],
    ]],
  ];

  return `<section id="ayuda">
    <h2 class="titulo-seccion">❓ Preguntas frecuentes</h2>
    <p class="nota">Todo lo que se puede hacer en el juego y cómo funciona. Toca una pregunta para ver la respuesta.</p>
    <input id="buscar-ayuda" type="search" placeholder="Buscar: alquiler, cárcel, tienda…" aria-label="Buscar en las preguntas frecuentes">
    <nav class="ayuda-indice" aria-label="Temas">${temas.map(([icono, titulo], i) => `<a href="#tema-${i}">${icono} ${titulo}</a>`).join('')}</nav>
    <p id="ayuda-vacio" class="nota vacio" hidden>Nada coincide con esa búsqueda.</p>
    ${temas.map(([icono, titulo, preguntas], i) => `<section class="ayuda-tema" id="tema-${i}">
      <h3>${icono} ${titulo}</h3>
      ${preguntas.map(([p, r]) => `<details><summary>${p}</summary><div class="respuesta">${r}</div></details>`).join('')}
    </section>`).join('')}
  </section>`;
}

// Buscador: muestra solo las preguntas que contienen el texto
document.addEventListener('input', (ev) => {
  if (ev.target.id !== 'buscar-ayuda') return;
  const limpio = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const q = limpio(ev.target.value.trim());
  let alguno = false;
  document.querySelectorAll('.ayuda-tema').forEach((tema) => {
    let visibles = 0;
    tema.querySelectorAll('details').forEach((det) => {
      const ok = !q || limpio(det.textContent).includes(q);
      det.hidden = !ok;
      det.open = !!q && ok;
      if (ok) visibles++;
    });
    tema.hidden = !visibles;
    if (visibles) alguno = true;
  });
  document.querySelector('.ayuda-indice').hidden = !!q;
  document.getElementById('ayuda-vacio').hidden = alguno;
});
