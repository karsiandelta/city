'use strict';

// Modo un jugador. La ciudad entera vive en este navegador: se usa PGlite
// (PostgreSQL compilado para funcionar dentro de la página) y se le carga el
// mismo supabase/schema.sql que usa el multijugador, así que las reglas son
// exactamente las mismas. La partida se guarda en el dispositivo (IndexedDB).
// Para que la ciudad no esté vacía, unos vecinos simulados viven en ella
// usando las mismas acciones que un jugador real.
const Solo = (() => {
  const CLAVE = 'ciudad-modo';
  const BASE = 'idb://ciudad-solo';
  const YO = '00000000-0000-4000-8000-000000000001';
  const botId = (n) => `00000000-0000-4000-8000-${String(100 + n).padStart(12, '0')}`;

  const NOMBRES = ['Lucía', 'Mateo', 'Carmen', 'Hugo', 'Paula', 'Íker', 'Noa', 'Dani', 'Valeria', 'Bruno', 'Elena',
    'Marcos', 'Sara', 'Leo', 'Aitana', 'Óscar', 'Irene', 'Rubén', 'Alba', 'Tomás', 'Nerea', 'Gael', 'Lola', 'Adrián',
    'Martina', 'Pablo', 'Inés', 'Samuel', 'Claudia', 'Héctor', 'Olivia', 'Jorge', 'Vera', 'Álvaro', 'Julia', 'Nico',
    'Candela', 'Raúl', 'Emma', 'Víctor', 'Abril', 'Diego', 'Rocío', 'Izan', 'Carla', 'Andrés', 'Mía', 'Sergio', 'Blanca',
    'Guille', 'Ariadna', 'Joel', 'Celia', 'Manu', 'Triana', 'Unai', 'Nora', 'Fran', 'Jimena', 'Darío', 'Lara', 'Enzo',
    'Paloma', 'Saúl', 'Greta', 'Iván', 'Macarena', 'Teo', 'Ainhoa', 'Curro', 'Estela', 'Biel'];
  // Cada vecino tiene su forma de ser, que decide a qué dedica el tiempo
  const CARACTERES = ['currante', 'comerciante', 'estudioso', 'fiestero', 'industrial', 'currante', 'pillo', 'ahorrador'];
  const TIENDAS = [['La Tahona', '🥖'], ['Dulce Esquina', '🎂'], ['El Rincón', '🎁'], ['Pizzería Roma', '🍕'],
    ['Café Central', '☕'], ['Helados Polo', '🍦'], ['Libros y Más', '📚'], ['Zapas', '👟']];

  const activo = () => { try { return localStorage.getItem(CLAVE) === 'solo'; } catch (e) { return false; } };
  function cambiar(solo) {
    try { if (solo) localStorage.setItem(CLAVE, 'solo'); else localStorage.removeItem(CLAVE); } catch (e) { /* sin almacenamiento */ }
    location.reload();
  }

  let db = null;
  let alCambiar = () => {};

  // Las consultas van de una en una: así un vecino simulado nunca se cuela
  // a mitad de una acción del jugador.
  let cola = Promise.resolve();
  const enCola = (fn) => { const p = cola.then(fn, fn); cola = p.catch(() => {}); return p; };
  // Lo que pide el jugador va siempre por delante de los vecinos simulados:
  // ellos esperan a que no quede nada suyo pendiente (ni recién terminado)
  let delJugador = 0;
  let ultimoJugador = 0;
  const jugador = (fn) => {
    delJugador++;
    const fin = () => { delJugador--; ultimoJugador = Date.now(); };
    const p = enCola(fn);
    p.then(fin, fin);
    return p;
  };
  const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function cederPaso() {
    while (delJugador > 0 || Date.now() - ultimoJugador < 600) await pausa(120);
  }

  const azar = (n) => Math.floor(Math.random() * n);
  const elige = (lista) => lista[azar(lista.length)];
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return String(h); };

  async function preparar() {
    const { PGlite } = await import('./vendor/pglite/index.js');
    db = new PGlite(BASE);
    await db.waitReady;
    const respuesta = await fetch('supabase/schema.sql', { cache: 'no-cache' });
    if (!respuesta.ok) throw new Error('No se pudieron cargar las reglas del juego.');
    const reglas = await respuesta.text();
    const version = hash(reglas);

    // Lo mínimo de Supabase que el script da por hecho: usuarios, roles y auth.uid()
    await db.exec(`
      do $$ begin create role anon; exception when duplicate_object then null; end $$;
      do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
      do $$ begin create publication supabase_realtime; exception when duplicate_object then null; end $$;
      create schema if not exists auth;
      create table if not exists auth.users (id uuid primary key);
      create or replace function auth.uid() returns uuid language sql stable
        as $f$ select nullif(current_setting('solo.uid', true), '')::uuid $f$;
      create schema if not exists solo;
      create table if not exists solo.estado (clave text primary key, valor text not null);
      create table if not exists solo.vecinos (id uuid primary key, caracter text not null, desfase int not null default 0);
    `);
    const { rows } = await db.query(`select valor from solo.estado where clave = 'version'`);
    if (!rows.length || rows[0].valor !== version) {
      await db.exec(reglas);
      await db.query(`insert into solo.estado values ('version', $1)
                      on conflict (clave) do update set valor = excluded.valor`, [version]);
    }
    await db.query(`insert into auth.users values ($1) on conflict do nothing`, [YO]);
    await db.query(`select set_config('solo.uid', $1, false)`, [YO]);
  }

  // Ejecuta una acción del juego en nombre de un jugador (o de un vecino simulado)
  async function accion(uid, nombre, args) {
    if (!/^[a-z_]+$/.test(nombre)) throw new Error('Acción desconocida.');
    const claves = Object.keys(args || {}).filter((k) => args[k] !== undefined);
    if (claves.some((k) => !/^[a-z_]+$/.test(k))) throw new Error('Acción desconocida.');
    const valores = claves.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
    const lista = claves.map((k, i) => `${k} => $${i + 1}`).join(', ');
    await db.query(`select set_config('solo.uid', $1, false)`, [uid]);
    try {
      const { rows } = await db.query(`select public.${nombre}(${lista}) as r`, valores);
      const r = rows[0] ? rows[0].r : null;
      return r === '' ? null : r;
    } finally {
      if (uid !== YO) await db.query(`select set_config('solo.uid', $1, false)`, [YO]);
    }
  }
  // Errores que no son "del juego" (reglas que dicen que no): sirven para las pruebas
  const raros = [];
  const anota = (nombre, e) => { if (e && e.code !== 'P0001' && raros.length < 50) raros.push(`${nombre}: ${e.message}`); };
  const comoBot = async (uid, nombre, args) => { try { return await accion(uid, nombre, args); } catch (e) { anota(nombre, e); return null; } };
  const intenta = async (uid, nombre, args) => { try { await accion(uid, nombre, args); return true; } catch (e) { anota(nombre, e); return false; } };
  const uno = async (sql, params) => (await db.query(sql, params)).rows[0] || null;
  const todos = async (sql, params) => (await db.query(sql, params)).rows;
  const estado = async (clave) => { const r = await uno(`select valor from solo.estado where clave = $1`, [clave]); return r ? r.valor : null; };
  const guarda = (clave, valor) => db.query(`insert into solo.estado values ($1, $2)
    on conflict (clave) do update set valor = excluded.valor`, [clave, String(valor)]);
  const baraja = (lista) => [...lista].sort(() => Math.random() - 0.5);

  // ---------- Vecinos simulados ----------
  // Se comportan como jugadores de verdad: tienen carácter y horario, atienden
  // primero sus necesidades (casa, trabajo, comer, pasarlo bien), compran en
  // las tiendas (también en la tuya), montan negocios, charlan con sentido y
  // te contestan. La ciudad empieza con sus alcaldes y unos pocos vecinos, y
  // va llegando gente nueva con el tiempo, también mientras no juegas.
  const FUNDADORES = 14;                 // 11 alcaldes y 3 vecinos en tu barrio
  const MAXIMO = 1000;                   // vecinos simulados como mucho
  const PRIMEROS = 26;                   // hasta aquí llega uno cada 4 minutos...
  const CADA_LLEGADA = 4 * 60 * 1000;
  const CADA_LLEGADA_LENTA = 2 * 60 * 1000;    // ...y después, uno cada 2, mientras haya pisos libres
  // Los 72 primeros se llaman por su nombre; después, nombre e inicial: «Lucía B.»
  const INICIALES = 'BCDFGLMNPRSTVZAEHJ';
  const nombreVecino = (i) => (i < NOMBRES.length ? NOMBRES[i]
    : `${NOMBRES[i % NOMBRES.length]} ${INICIALES[(Math.floor(i / NOMBRES.length) - 1) % INICIALES.length]}.`);

  async function objetivo() {
    let inicio = await estado('inicio');
    if (!inicio) { inicio = Date.now(); await guarda('inicio', inicio); }
    const t = Date.now() - Number(inicio);
    const rapido = (PRIMEROS - FUNDADORES) * CADA_LLEGADA;
    return Math.min(MAXIMO, t <= rapido ? FUNDADORES + Math.floor(t / CADA_LLEGADA)
      : PRIMEROS + Math.floor((t - rapido) / CADA_LLEGADA_LENTA));
  }

  function aspectoAlAzar() {
    const P = Pixel.PALETAS;
    return {
      piel: elige(P.piel), pelo: elige(Object.keys(Pixel.ESTILOS.pelo)), pelo_color: elige(P.pelo),
      torso: elige(['liso', 'liso', 'rayas']), torso_color: elige(P.ropa), pantalon_color: elige(['#2b3a67', '#20242c', '#5a4632', '#3d4654', '#8a8f98']),
      pared: elige(P.pared), tejado: elige(P.tejado), puerta: elige(P.puerta),
    };
  }
  async function ponte(id, cambios) {
    const r = await uno(`select aspecto from public.jugadores where id = $1`, [id]);
    const a = { ...((r && r.aspecto) || {}) };
    for (const [k, v] of Object.entries(cambios)) a[k] = k === 'extras' ? [...new Set([...(a.extras || []), ...v])] : v;
    return intenta(id, 'vestir', { p_aspecto: a });
  }

  async function llegaVecino() {
    const yo = await uno(`select barrio, nombre from public.jugadores where id = $1`, [YO]);
    if (!yo) return false;
    const hay = (await uno(`select count(*)::int as n from public.jugadores where id <> $1`, [YO])).n;
    if (hay >= await objetivo()) return false;
    const id = botId(hay + 1);
    const nombre = nombreVecino(hay).toLowerCase() === yo.nombre.toLowerCase() ? `${nombreVecino(hay)} II`.slice(0, 16) : nombreVecino(hay);
    await db.query(`insert into auth.users values ($1) on conflict do nothing`, [id]);
    const libre = await uno(`select 1 as x from public.barrios where alcalde is null limit 1`);
    let barrio = libre ? null : (hay < FUNDADORES || Math.random() < (hay < PRIMEROS ? 0.4 : 0.1) ? yo.barrio : azar(12));
    if (hay >= PRIMEROS) {
      // La ciudad ya es grande: solo viene gente nueva donde queda algún piso libre
      const sitio = () => todos(`select e.barrio from public.edificios e where e.tipo = 'vivienda'
        group by e.barrio having sum(e.capacidad) > (select count(*) from public.jugadores x where x.barrio = e.barrio and x.casa is not null)`);
      let conSitio = await sitio();
      // Si casi no quedan pisos, los alcaldes vecinos levantan otro bloque antes de que llegue más gente
      if (conSitio.length < 3 && await ampliar()) conSitio = await sitio();
      if (!conSitio.length) return false;
      if (!conSitio.some((b) => b.barrio === barrio)) barrio = elige(conSitio).barrio;
    }
    if (!(await intenta(id, 'registrar', { p_nombre: nombre, p_barrio: barrio }))) return false;
    await db.query(`insert into solo.vecinos values ($1, $2, $3) on conflict do nothing`,
      [id, CARACTERES[hay % CARACTERES.length], azar(5) - 2]);
    await intenta(id, 'vestir', { p_aspecto: aspectoAlAzar() });
    await vivir(id, { callado: true, sinHorario: true });
    if (hay >= FUNDADORES) {
      const j = await leer(id);
      if (j) await di(id, elige([`¡Hola! Soy ${j.nombre}, me acabo de mudar a ${j.barrio_nombre}.`, 'Vecina nueva por aquí. ¿Dónde se desayuna bien en este barrio?',
        `Recién llegado a ${j.barrio_nombre}. ¿Algún consejo para encontrar trabajo?`, '¡Buenas! Acabo de llegar con las maletas. Encantado.']));
    }
    return true;
  }
  // Los alcaldes simulados de los barrios llenos construyen otro bloque (si les quedan solares y fondos)
  async function ampliar() {
    const llenos = await todos(`select b.id, b.alcalde, b.fondos, b.materiales from public.barrios b
      where b.alcalde is not null and b.alcalde <> $1
        and (select count(*) from public.edificios e where e.barrio = b.id and e.tipo = 'vivienda') < $2
        and (select coalesce(sum(e.capacidad), 0) from public.edificios e where e.barrio = b.id and e.tipo = 'vivienda')
            - (select count(*) from public.jugadores x where x.barrio = b.id and x.casa is not null) < 3`, [YO, ZONAS.residencial.solares]);
    let hecho = false;
    for (const b of llenos) {
      const t = TIPOS.vivienda;
      if (b.materiales < t.mat) await intenta(b.alcalde, 'comerciar', { p_recurso: 'materiales', p_cantidad: t.mat - b.materiales + 2 });
      if (await intenta(b.alcalde, 'construir', { p_tipo: 'vivienda' })) hecho = true;
    }
    return hecho;
  }
  let poblando = false;
  async function poblar() {
    if (poblando) return;
    poblando = true;
    let llegados = 0;
    try {
      for (let i = 0; i < MAXIMO; i++) {
        await cederPaso();
        if (!(await enCola(llegaVecino))) break;
        if (i % 3 === 2) alCambiar();
        // Pasada la fundación, la gente llega de pocos en pocos (aunque lleves horas sin entrar)
        if (++llegados >= 3 && (await enCola(() => uno(`select count(*)::int as n from public.jugadores`))).n > FUNDADORES + 1) break;
      }
    } catch (e) { /* se reintenta en el siguiente latido */ }
    poblando = false;
    alCambiar();
  }

  const leer = (id) => uno(`select j.*, coalesce(v.caracter, 'currante') as caracter, coalesce(v.desfase, 0) as desfase,
      (b.alcalde = j.id) as alcalde, b.fondos, b.alimentos, b.materiales, b.bienes, b.impuesto, b.nombre as barrio_nombre,
      least(10, 1 + j.xp / 100) as nivel, (j.carcel_hasta is not null and j.carcel_hasta > now()) as preso
    from public.jugadores j join public.barrios b on b.id = j.barrio left join solo.vecinos v on v.id = j.id
    where j.id = $1`, [id]);
  const hayEn = async (barrio, tipo) => !!(await uno(`select 1 as x from public.edificios where barrio = $1 and tipo = $2 limit 1`, [barrio, tipo]));
  const lugar = (barrio, tipo) => uno(`select id from public.edificios where barrio = $1 and tipo = $2 order by random() limit 1`, [barrio, tipo]);

  // Momento del día de cada vecino (unos madrugan y otros trasnochan)
  function fase(desfase) {
    const h = (new Date().getHours() - desfase + 24) % 24;
    return h < 7 ? 'noche' : h < 13 ? 'manana' : h < 16 ? 'mediodia' : h < 20 ? 'tarde' : 'velada';
  }

  // ----- Lo que dicen -----
  async function di(id, texto) {
    const j = await uno(`select barrio from public.jugadores where id = $1`, [id]);
    if (!j || !texto) return false;
    // No repetir lo que ya se ha dicho hace poco en el barrio
    const reciente = await uno(`select 1 as x from (select texto from public.mensajes where barrio = $1 order by id desc limit 15) m
      where m.texto = $2`, [j.barrio, texto]);
    if (reciente) return false;
    return intenta(id, 'decir', { p_texto: texto.slice(0, 200) });
  }
  const sinTildes = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const NOMBRE_EVENTO = { fiesta: 'fiesta mayor', mercadillo: 'mercadillo', cosecha: 'racha productiva', feria: 'feria' };

  // Algo que decir según cómo le va y cómo está el barrio
  async function ocurrencia(j, f) {
    const ev = await uno(`select e.barrio, e.tipo, b.nombre from privado.evento() e join public.barrios b on b.id = e.barrio`);
    const curro = j.trabajo ? await uno(`select nombre, puesto from public.edificios where id = $1`, [j.trabajo]) : null;
    const tienda = await uno(`select nombre from public.tiendas where dueno = $1`, [j.id]);
    const o = [];
    o.push(...{
      manana: ['¡Buenos días, barrio!', 'Buenos días. Primer café y a trabajar.', 'Qué sueño… ¿alguien más ha madrugado?'],
      mediodia: ['¿Qué hay hoy de menú del día?', 'Hora de comer, que con el estómago vacío no rindo.', 'Buen provecho a todos.'],
      tarde: ['¿Qué tal lleváis la tarde?', 'Un turno más y lo dejo por hoy.', 'Se me está haciendo larga la tarde.'],
      velada: ['¿Quién se apunta a tomar algo?', 'Por fin en casa. Menudo día.', 'Buenas noches, vecinos.'],
      noche: ['¿Alguien despierto a estas horas?', 'No puedo dormir. Mañana estaré para el arrastre.'],
    }[f]);
    if (ev && ev.barrio === j.barrio) o.push(`¡Hoy hay ${NOMBRE_EVENTO[ev.tipo]} en el barrio! Hay que aprovechar.`, `Con la ${NOMBRE_EVENTO[ev.tipo]} de hoy se nota el ambiente.`);
    else if (ev) o.push(`Dicen que hoy hay ${NOMBRE_EVENTO[ev.tipo]} en ${ev.nombre}. Qué envidia.`);
    if (curro) o.push(`Hoy en ${curro.nombre} no hemos parado.`, `Ser ${curro.puesto.toLowerCase()} tiene lo suyo, pero paga las facturas.`);
    else o.push('Sigo sin trabajo. Si alguien sabe de algo, que avise.');
    if (!j.casa) o.push('Necesito encontrar piso ya, así no hay quien descanse.');
    if (j.energia < 35) o.push('Estoy reventado. Necesito un café doble.', 'No me queda energía ni para subir las escaleras.');
    if (j.felicidad > 80) o.push('¡Qué bien se vive aquí!', 'Hoy estoy de un humor estupendo.');
    if (j.felicidad < 40) o.push('Llevo una racha regular. Me hace falta un plan.', 'Necesito desconectar un poco.');
    if (j.impuesto >= 18) o.push(`Con el ${j.impuesto} % de impuestos no hay quien ahorre.`, `¿El ${j.impuesto} % de impuestos? El alcalde se está pasando.`);
    if (j.impuesto <= 6) o.push(`Da gusto cobrar con solo un ${j.impuesto} % de impuestos.`);
    if (j.alimentos < 15) o.push('En el mercado casi no queda comida. Hacen falta manos en la granja.', 'Los precios del pan están por las nubes.');
    if (j.materiales < 10) o.push('El almacén anda justo de materiales; así no se puede construir nada.');
    if (j.dinero > 600) o.push('Estoy pensando en darme un capricho.', 'Este mes he ahorrado bastante.');
    if (j.dinero < 25) o.push('Estoy sin blanca hasta el próximo turno.', 'A ver si cobro pronto, que no me llega.');
    if (tienda) o.push(`Pasaos por «${tienda.nombre}», que tengo género fresco.`, `En «${tienda.nombre}» hay buenos precios hoy.`);
    if (j.fama >= 30) o.push('Yo no he sido. Que conste.', 'Últimamente veo mucha policía por el barrio…');
    if (j.caracter === 'estudioso') o.push('He sacado un libro buenísimo de la biblioteca.', 'Estudiando un poco cada día se llega lejos.');
    if (j.caracter === 'industrial') o.push('¿Alguien vende acero? Pago bien.', 'Algún día fabricaré mi propio coche.');
    if (j.caracter === 'ahorrador') o.push('El dinero, al banco: un 2 % al día no es poco.');
    if (j.caracter === 'fiestero') o.push('¿Plan para esta noche? Yo invito a la primera.', 'Este barrio necesita más fiestas.');
    if (j.alcalde) o.push('Como alcalde, escucho propuestas: ¿qué le falta al barrio?', `Las arcas del barrio tienen ${j.fondos} ¤. Poco a poco.`);
    return elige(o);
  }

  // Respuesta a lo que ha dicho otra persona (tú o un vecino)
  async function respuesta(j, m) {
    const t = sinTildes(m.texto), n = m.nombre, tuyo = m.jugador === YO;
    if (/trabaj|curro|empleo|puesto|sueldo/.test(t)) {
      const v = await uno(`select e.nombre, e.puesto, e.salario from public.edificios e where e.barrio = $1 and e.puesto is not null
        and (select count(*) from public.jugadores x where x.trabajo = e.id) < e.plazas order by e.salario desc limit 1`, [j.barrio]);
      return v ? `En ${v.nombre} buscan ${v.puesto.toLowerCase()}: pagan ${v.salario} ¤ por turno.` : 'Ahora mismo está todo cogido. Harían falta más negocios en el barrio.';
    }
    if (/tienda|vend|compr|precio|oferta|genero/.test(t)) {
      const suya = await uno(`select nombre from public.tiendas where dueno = $1`, [m.jugador]);
      return suya ? elige([`Luego me paso por «${suya.nombre}» a ver qué tienes.`, `En «${suya.nombre}» compré el otro día. Si no subes precios, vuelvo.`])
        : elige(['Si alguien abre una tienda con buenos precios, yo compro.', 'Aquí hace falta de todo: helados, pizzas, libros…']);
    }
    if (/pele|atac|atrac|paliza|hospital|recompensa|gimnasio|entren/.test(t)) {
      const top = await uno(`select nombre, victorias from public.jugadores where victorias > 0 order by victorias desc limit 1`);
      return elige([
        top ? `Cuidado con ${top.nombre}: lleva ${top.victorias} peleas ganadas.` : 'Aquí de momento nadie se ha pegado con nadie. Que dure.',
        'Yo meto el dinero en el banco: lo que llevas encima te lo pueden atracar.',
        j.fuerza + j.defensa + j.velocidad + j.destreza > 60 ? 'Llevo unas semanas de gimnasio. Tú verás si me buscas.' : 'Tendría que ir más al gimnasio, la verdad.']);
    }
    if (/explor|expedici|colecci|[áa]lbum|objeto|pieza [úu]nica|tesoro/.test(t)) {
      const mio = await uno(`select count(*)::int as n from public.hallados where jugador = $1`, [j.id]);
      const libre = await uno(`select l.nombre from public.hallazgos h join public.lugares l on l.id = h.lugar
        where h.rareza = 4 and not exists (select 1 from public.hallados y where y.hallazgo = h.id) order by random() limit 1`);
      return elige([
        mio.n ? `Llevo ${mio.n} objetos en el álbum. Me faltan los difíciles.` : 'Yo aún no he salido a explorar. ¿Merece la pena?',
        libre ? `Dicen que en ${libre.nombre} hay una pieza única que nadie ha encontrado todavía.` : 'Las piezas únicas ya tienen todas dueño, por lo que cuentan.',
        'Los túneles del metro viejo dan lo mejor, pero hay que tener nivel.']);
    }
    if (/elecci|vot[oaeá]|candidat|urna|campa[ñn]a/.test(t)) {
      const c = await todos(`select x.nombre, c.jugador from public.candidatos c join public.jugadores x on x.id = c.jugador where c.barrio = $1`, [j.barrio]);
      if (!c.length) return elige(['Aún no se ha presentado nadie. ¿Te animas tú?', 'Sin candidatos no hay elecciones que valgan: sigue el alcalde.']);
      if (c.some((x) => x.jugador === m.jugador)) return j.impuesto >= 16 ? 'Si prometes bajar los impuestos, tienes mi voto.' : elige(['Me lo pienso. ¿Qué vas a construir?', 'Convénceme: ¿qué harías con las arcas del barrio?']);
      return `Se presenta${c.length > 1 ? 'n' : ''} ${c.map((x) => x.nombre).join(' y ')}. Yo todavía le doy vueltas.`;
    }
    if (/alcalde|impuesto|constru|obra|solar/.test(t)) {
      const falta = [];
      for (const [tipo, nombre] of [['bar', 'un bar'], ['cine', 'un cine'], ['biblioteca', 'una biblioteca'], ['gimnasio', 'un gimnasio'], ['mina', 'una mina'], ['escuela', 'una escuela']]) {
        if (!(await hayEn(j.barrio, tipo))) falta.push(nombre);
      }
      if (j.impuesto >= 18) return `Lo primero, bajar ese ${j.impuesto} % de impuestos.`;
      return falta.length ? `A este barrio le vendría bien ${elige(falta)}.` : 'La verdad es que el barrio está bastante completo.';
    }
    if (/cine|bar|parque|fiesta|plan|quedamos|paseo|tomar algo|cerveza/.test(t)) return elige(['¡Me apunto!', 'Yo voy, pero salgo tarde de trabajar.', 'Cuenta conmigo.', 'Hoy no puedo, estoy sin un duro.']);
    if (/dinero|pasta|prest|pobre|caro|rico/.test(t)) return elige(['Aquí el que no trabaja no come.', 'Yo voy justo también, no creas.', 'Mételo en el banco, que da intereses.']);
    if (/policia|carcel|robo|robar|ladron/.test(t)) return elige(['Yo de eso no sé nada…', 'Cuidado, que luego te fichan y no te contratan en ningún sitio.']);
    if (/\b(hola|buenas|buenos dias|hey|saludos|que tal)\b/.test(t)) return elige([`¡Hola, ${n}! ¿Qué tal va el día?`, `¡Buenas, ${n}!`, `Hombre, ${n}. Por aquí, tirando.`]);
    if (/adios|hasta luego|hasta manana|buenas noches|me voy/.test(t)) return elige([`¡Hasta luego, ${n}!`, `Descansa, ${n}.`, 'Nos vemos por el barrio.']);
    if (/gracias/.test(t)) return elige(['¡A ti!', 'Para eso estamos.', 'Nada, hombre.']);
    if (/\?/.test(m.texto)) return elige(['Ni idea, la verdad.', 'Pregúntale al alcalde, que para eso está.', 'Yo diría que sí.', 'Uf, depende del día.']);
    if (!tuyo && Math.random() < 0.5) return null;
    return elige([`Ya ves, ${n}.`, 'Totalmente de acuerdo.', 'Ja, ja, qué cosas tienes.', 'Eso mismo pensaba yo.', 'Pues sí.', `Bien dicho, ${n}.`]);
  }

  async function charlar(id, j, f) {
    // A veces contesta a lo último que se ha dicho en su barrio
    const m = await uno(`select * from public.mensajes where barrio = $1 order by id desc limit 1`, [j.barrio]);
    if (m && m.jugador !== id && Date.now() - new Date(m.t).getTime() < 10 * 60 * 1000 && Math.random() < 0.4) {
      const r = await respuesta(j, m);
      if (r && await di(id, r)) return true;
    }
    return di(id, await ocurrencia(j, f));
  }

  // Cuando tú escribes en el chat, algún vecino de tu barrio te contesta
  async function contestarte() {
    const yo = await uno(`select barrio from public.jugadores where id = $1`, [YO]);
    const m = yo && await uno(`select * from public.mensajes where jugador = $1 order by id desc limit 1`, [YO]);
    if (!m) return;
    const cerca = await todos(`select id from public.jugadores where id <> $1 and barrio = $2
      and (carcel_hasta is null or carcel_hasta < now()) order by random() limit $3`, [YO, yo.barrio, Math.random() < 0.35 ? 2 : 1]);
    for (const v of cerca) {
      const j = await leer(v.id);
      const r = j && await respuesta(j, m);
      if (r) await di(v.id, r);
    }
  }

  // ----- Necesidades -----
  async function buscaTrabajo(id, j, soloMejor) {
    const actual = soloMejor && j.trabajo ? await uno(`select salario from public.edificios where id = $1`, [j.trabajo]) : null;
    const puestos = await todos(`select e.id, e.salario from public.edificios e where e.barrio = $1 and e.puesto is not null
      and e.id is distinct from $2 and (select count(*) from public.jugadores x where x.trabajo = e.id) < e.plazas
      order by e.salario desc limit 5`, [j.barrio, j.trabajo]);
    for (const p of puestos) {
      if (actual && p.salario < actual.salario * 1.25) break;
      if (await intenta(id, 'contratar', { p_edificio: p.id })) return true;
    }
    return false;
  }

  // Compra en la tienda de otro jugador (la tuya incluida) si el precio es razonable
  async function compraEnTienda(id, j, condicion) {
    const o = await uno(`select o.tienda, o.producto from public.ofertas o
        join public.tiendas t on t.id = o.tienda join public.productos p on p.id = o.producto
      where t.dueno <> $1 and o.precio <= $2 and o.precio <= p.precio * 1.4 and (not p.casa or $4::boolean)
        and (case p.recurso when 'alimentos' then t.alimentos else t.bienes end) >= p.cantidad and ${condicion}
      order by (t.barrio = $3) desc, random() limit 1`, [id, j.dinero, j.barrio, !!j.casa]);
    return !!o && intenta(id, 'comprar_en', { p_tienda: o.tienda, p_producto: o.producto });
  }

  async function come(id, j) {
    if (Math.random() < 0.5 && await compraEnTienda(id, j, 'p.energia > 0')) return true;
    const plato = j.dinero >= 25 ? 3 : j.dinero >= 12 ? 2 : 1;
    if (await intenta(id, 'comprar', { p_producto: plato })) return true;
    return compraEnTienda(id, j, 'p.energia > 0');
  }

  async function seDivierte(id, j) {
    if (j.felicidad >= 100) return false;
    if (Math.random() < 0.4 && await compraEnTienda(id, j, 'p.felicidad > 0')) return true;
    const gustos = j.dinero > 60 ? ['cine', 'bar', 'parque'] : j.dinero > 20 ? ['bar', 'parque'] : ['parque'];
    for (const tipo of gustos) {
      const sitio = await lugar(j.barrio, tipo);
      if (sitio && await intenta(id, 'ocio', { p_edificio: sitio.id })) return true;
    }
    if (j.dinero > 90 && await intenta(id, 'comprar', { p_producto: 4 })) return true;
    return intenta(id, 'encargo', { p_tipo: 'perros' });
  }

  async function mudanza(id, j) {
    const destino = await uno(`select b.id from public.barrios b where b.id <> $1 and exists (
        select 1 from public.edificios e where e.barrio = b.id and e.tipo = 'vivienda'
          and (select count(*) from public.jugadores x where x.casa = e.id) < e.capacidad)
      order by b.impuesto, random() limit 1`, [j.barrio]);
    return !!destino && intenta(id, 'mudarse', { p_barrio: destino.id });
  }

  // ----- A qué dedican el tiempo -----
  async function deCompras(id, j) {
    // Algo grande: un vehículo, un ordenador o un móvil a la venta en alguna tienda
    const a = await uno(`select a.tienda, a.articulo, x.tipo from public.anuncios a
        join public.tiendas t on t.id = a.tienda join public.articulos x on x.id = a.articulo
      where t.dueno <> $1 and a.cantidad > 0 and a.precio <= x.precio * 1.3 and a.precio * 2 <= $2
        and ((x.tipo = 'producto' and not exists (select 1 from public.inventario i
               where i.jugador = $1 and i.articulo = a.articulo and i.cantidad > 0))
          or (x.tipo <> 'producto' and $3::boolean and a.precio <= x.precio))
      order by random() limit 1`, [id, j.dinero, j.caracter === 'industrial']);
    if (a && await intenta(id, 'comprar_articulo', { p_tienda: a.tienda, p_articulo: a.articulo })) {
      if (['coche', 'bici', 'patinete'].includes(a.articulo)) {
        await ponte(id, { vehiculo: a.articulo });
        await di(id, elige([`¡Me he comprado ${a.articulo === 'bici' ? 'una bici' : `un ${a.articulo}`}! Se acabó ir andando.`, 'Estreno vehículo. A ver quién me alcanza ahora.']));
      }
      return true;
    }
    if (j.felicidad < 90 && await compraEnTienda(id, j, '(p.felicidad > 0 or p.xp > 0)')) return true;
    return false;
  }

  async function caprichos(id, j) {
    if (j.casa && j.casa_nivel < 3 && j.dinero > [200, 500, 1000][j.casa_nivel] * 2.5 && await intenta(id, 'reformar')) return true;
    const p = await uno(`select id, ranura from public.prendas where oro = 0 and precio * 3 <= $1 and not (id = any ($2::text[]))
      and (ranura <> 'casa' or $3::boolean) order by random() limit 1`, [j.dinero, j.armario || [], !!j.casa]);
    if (!p || !(await intenta(id, 'comprar_prenda', { p_id: p.id }))) return false;
    await ponte(id, p.ranura === 'casa' ? { extras: [p.id] } : { [p.ranura]: p.id });
    return true;
  }

  async function estudia(id, j) {
    if (j.nivel >= 10) return false;
    if (j.dinero > 60 && j.energia >= 20 && await hayEn(j.barrio, 'escuela') && await intenta(id, 'estudiar')) return true;
    const biblio = await lugar(j.barrio, 'biblioteca');
    if (biblio && await intenta(id, 'ocio', { p_edificio: biblio.id })) return true;
    return compraEnTienda(id, j, 'p.xp > 0');
  }

  async function banco(id, j) {
    if (j.dinero > 250) return intenta(id, 'depositar', { p_cantidad: Math.floor(j.dinero * (j.caracter === 'ahorrador' ? 0.6 : 0.4)) });
    return false;
  }

  // Tendero: abre su tienda, la surte, ajusta precios y vende lo que fabrica
  async function comerciante(id, j) {
    const t = await uno(`select * from public.tiendas where dueno = $1`, [id]);
    if (!t) {
      if (j.nivel < 2 || j.dinero < 330 || (j.caracter !== 'comerciante' && Math.random() < 0.95)) return false;
      const [nombre, icono] = elige(TIENDAS);
      if (!(await intenta(id, 'abrir_tienda', { p_nombre: `${nombre} de ${j.nombre}`.slice(0, 24), p_icono: icono }))) return false;
      await di(id, `¡He abierto «${`${nombre} de ${j.nombre}`.slice(0, 24)}»! Os espero a todos.`);
      return true;
    }
    if (t.alimentos < 10 && j.dinero > 60 && await intenta(id, 'abastecer', { p_recurso: 'alimentos', p_cantidad: 10 })) return true;
    if (t.bienes < 5 && j.dinero > 150 && await intenta(id, 'abastecer', { p_recurso: 'bienes', p_cantidad: 5 })) return true;
    const sobra = await uno(`select i.articulo, i.cantidad, x.precio from public.inventario i join public.articulos x on x.id = i.articulo
      where i.jugador = $1 and i.cantidad > case when i.articulo in ('coche', 'bici', 'patinete', 'ordenador') then 1 else 0 end
        and x.tipo = 'producto' order by random() limit 1`, [id]);
    if (sobra && await intenta(id, 'poner_venta', { p_articulo: sobra.articulo, p_cantidad: 1, p_precio: Math.round(sobra.precio * (0.9 + Math.random() * 0.25)) })) return true;
    // Catálogo: productos que la tienda municipal no vende, con un margen razonable
    const nOfertas = (await uno(`select count(*)::int as n from public.ofertas where tienda = $1`, [t.id])).n;
    const p = nOfertas < 5 ? await uno(`select p.id, p.precio from public.productos p where not p.basico
      and not exists (select 1 from public.ofertas o where o.tienda = $1 and o.producto = p.id) order by random() limit 1`, [t.id])
      : await uno(`select p.id, p.precio from public.ofertas o join public.productos p on p.id = o.producto where o.tienda = $1 order by random() limit 1`, [t.id]);
    if (p && Math.random() < (nOfertas < 5 ? 1 : 0.3)) return intenta(id, 'ofertar', { p_producto: p.id, p_precio: Math.max(1, Math.round(p.precio * (0.95 + Math.random() * 0.35))) });
    return false;
  }

  // Industria: extrae, transforma, monta y vende según lo que haya en su barrio
  async function industria(id, j) {
    const planta = await hayEn(j.barrio, 'planta'), montaje = await hayEn(j.barrio, 'montaje'), mina = await hayEn(j.barrio, 'mina');
    const tengo = await todos(`select i.articulo, i.cantidad, x.tipo, x.precio from public.inventario i
      join public.articulos x on x.id = i.articulo where i.jugador = $1 and i.cantidad > 0`, [id]);
    const guardo = (a) => (['coche', 'bici', 'patinete', 'ordenador'].includes(a) ? 1 : 0);
    const vendible = tengo.filter((x) => (x.tipo === 'producto' && x.cantidad > guardo(x.articulo))
      || (x.tipo === 'mineral' && !planta) || (x.tipo === 'pieza' && !montaje));
    if (vendible.length && Math.random() < 0.4) {
      const x = elige(vendible);
      const n = x.cantidad - (x.tipo === 'producto' ? guardo(x.articulo) : 0);
      const tienda = await uno(`select id from public.tiendas where dueno = $1`, [id]);
      if (tienda && Math.random() < 0.6) return intenta(id, 'poner_venta', { p_articulo: x.articulo, p_cantidad: n, p_precio: Math.round(x.precio * (0.85 + Math.random() * 0.3)) });
      return intenta(id, 'vender_central', { p_articulo: x.articulo, p_cantidad: Math.min(100, n) });
    }
    if (j.energia < 25) return false;
    if (montaje) {
      for (const a of baraja(['bici', 'patinete', 'movil', 'ordenador', 'coche'])) {
        if (await intenta(id, 'fabricar', { p_articulo: a })) {
          if (['coche', 'bici', 'patinete'].includes(a) && !tengo.some((x) => x.articulo === a)) await ponte(id, { vehiculo: a });
          return true;
        }
      }
    }
    if (planta) {
      for (const a of baraja(['acero', 'cable', 'chip'])) if (await intenta(id, 'fabricar', { p_articulo: a })) return true;
    }
    if (mina) {
      const propio = ['hierro', 'cobre', 'silicio'][((j.barrio % 3) + 3) % 3];
      return intenta(id, 'extraer', { p_mineral: Math.random() < 0.7 ? propio : elige(['hierro', 'cobre', 'silicio']) });
    }
    return false;
  }

  // Bajos fondos: el pillo se la juega, y cuando se ve muy fichado intenta limpiarse
  async function golpe(id, j) {
    if (j.nivel < 4) return false;
    if (j.fama >= 45 && Math.random() < 0.5) {
      if (j.dinero > 200 && await intenta(id, 'abogado')) return true;
      return intenta(id, 'encargo', { p_tipo: 'comunidad' });
    }
    const posibles = [['carterista', 4, 0, 15], ['trapicheo', 4, 5, 20], ['robo', 5, 15, 25], ['coches', 6, 30, 30], ['atraco', 8, 50, 40]]
      .filter(([, nivel, fama, energia]) => j.nivel >= nivel && j.fama >= fama && j.energia >= energia);
    if (!posibles.length) return false;
    const [tipo] = posibles[Math.max(0, posibles.length - 1 - azar(2))];
    const r = await comoBot(id, 'delinquir', { p_tipo: tipo });
    if (r === null) return false;
    if (r < 0) await di(id, elige(['Me han pillado… nos vemos en un rato.', 'Esto es un malentendido, agente.', 'Avisad a mi abogado.']));
    return true;
  }

  // Combate: casi todos entrenan algo; los pendencieros buscan pelea con
  // quien ven más flojo o con quien tiene precio por su cabeza
  const poder = (x) => x.fuerza + x.defensa + x.velocidad + x.destreza;
  async function entrena(id, j) {
    const flojo = ['fuerza', 'defensa', 'velocidad', 'destreza'].sort((a, b) => j[a] - j[b])[Math.random() < 0.6 ? 0 : azar(4)];
    return intenta(id, 'entrenar', { p_atributo: flojo });
  }
  // Tratos con otros vecinos: responde a propuestas y préstamos, se apunta a los golpes de su banda y puja en subastas
  async function tratos(id, j) {
    const pr = await uno(`select p.tipo, x.nombre from public.propuestas p join public.jugadores x on x.id = p.de where p.a = $1 limit 1`, [id]);
    if (pr) return intenta(id, 'responder_propuesta', { p_nombre: pr.nombre, p_tipo: pr.tipo, p_acepta: Math.random() < 0.7 });
    const of = await uno(`select id, cantidad, devolver from public.prestamos where a = $1 and estado = 'ofrecido' limit 1`, [id]);
    if (of) return intenta(id, 'responder_prestamo', { p_id: of.id, p_acepta: of.devolver <= of.cantidad * 1.25 && Math.random() < 0.8 });
    const debo = await uno(`select id, devolver from public.prestamos where a = $1 and estado in ('activo', 'moroso') limit 1`, [id]);
    if (debo && j.dinero >= debo.devolver) return intenta(id, 'devolver_prestamo', { p_id: debo.id });
    // Los veteranos se ofrecen de padrinos a algún novato
    if (j.nivel >= 6 && Math.random() < 0.15) {
      const nov = await uno(`select nombre from public.jugadores x where x.id <> $1 and x.padrino is null and privado.nivel(x.xp) < 4
        and not exists (select 1 from public.propuestas p where p.a = x.id and p.tipo = 'padrino') order by random() limit 1`, [id]);
      if (nov && await intenta(id, 'proponer', { p_nombre: nov.nombre, p_tipo: 'padrino' })) return true;
    }
    if (j.banda && j.nivel >= 4 && j.oficio !== 'policia') {
      const plan = await uno(`select tipo, jefe, equipo from public.planes where banda = $1`, [j.banda]);
      if (plan) {
        const eq = plan.equipo || {};
        if (plan.jefe === id && Object.keys(eq).length >= (plan.tipo === 'joyeria' ? 3 : 4)) return intenta(id, 'ejecutar_golpe');
        if (!eq[id] && j.energia >= 30) {
          const libre = ['conductor', 'vigilante', 'cerrajero', 'musculo'].find((p) => !Object.values(eq).includes(p));
          if (libre) return intenta(id, 'apuntarse_golpe', { p_papel: libre });
        }
      } else if (Math.random() < 0.15 && (await uno(`select count(*)::int as n from public.jugadores where banda = $1`, [j.banda])).n >= 3) {
        return intenta(id, 'planear_golpe', { p_tipo: 'joyeria' });
      }
    }
    if (j.dinero > 600 && Math.random() < 0.3) {
      const s = await uno(`select id, salida, puja, pujador from public.subastas where not cerrada and fin > now() and vendedor <> $1 and (pujador is null or pujador <> $1) order by random() limit 1`, [id]);
      if (s) { const min = s.pujador ? s.puja + Math.max(1, Math.floor(s.puja / 20)) : s.salida; if (min <= j.dinero * 0.4) return intenta(id, 'pujar', { p_subasta: s.id, p_cantidad: min }); }
    }
    return false;
  }

  // Oficio y propiedades: cobra rentas, compra algún inmueble, elige oficio a nivel 5 y lo ejerce
  const NOMBRES_MASCOTA = ['Luna', 'Coco', 'Toby', 'Nala', 'Rayo', 'Canela', 'Trufa', 'Chispa', 'Lola', 'Pipo', 'Mora', 'Bruno'];
  async function carrera(id, j) {
    // Mascota: la cuida cada día y, si le sobra el dinero, adopta una
    if (j.animal && j.dinero >= 40 && await uno(`select 1 as x from public.jugadores where id = $1 and animal_dia is distinct from current_date`, [id])) return intenta(id, 'cuidar_mascota');
    if (!j.animal && j.dinero > 1200 && Math.random() < 0.3) {
      const a = await uno(`select id from public.animales where precio <= $1 order by random() limit 1`, [Math.floor(j.dinero * 0.4)]);
      if (a && await intenta(id, 'adoptar', { p_animal: a.id, p_nombre: elige(NOMBRES_MASCOTA) })) return true;
    }
    if (await uno(`select 1 as x from public.propiedades where jugador = $1 and recogido < now() - interval '1 hour' limit 1`, [id])) return intenta(id, 'recoger_rentas');
    if (j.nivel >= 5 && !j.oficio && Math.random() < 0.6) {
      const o = j.caracter === 'pillo' || j.fama >= 10 ? elige(['comerciante', 'mecanico']) : elige(['comerciante', 'mecanico', 'medico', 'policia']);
      return intenta(id, 'elegir_oficio', { p_oficio: o });
    }
    if (j.oficio === 'medico' && j.energia >= 10) {
      const p = await uno(`select nombre from public.jugadores where id <> $1 and hospital_hasta > now() order by random() limit 1`, [id]);
      if (p) return intenta(id, 'atender', { p_nombre: p.nombre });
    }
    if (j.oficio === 'policia' && j.energia >= 30 && Math.random() < 0.6) {
      const p = await uno(`select nombre from public.jugadores where id <> $1 and fama >= 20 and (carcel_hasta is null or carcel_hasta < now())
        and (hospital_hasta is null or hospital_hasta < now()) and viaje_destino is null and (escudo_hasta is null or escudo_hasta < now()) order by random() limit 1`, [id]);
      if (p) return intenta(id, 'detener', { p_nombre: p.nombre });
    }
    if (j.dinero > 1500 && Math.random() < 0.3) {
      const i = await uno(`select i.id from public.inmuebles i where i.nivel <= $2 and i.precio <= $3
        and not exists (select 1 from public.propiedades p where p.jugador = $1 and p.inmueble = i.id) order by i.precio desc limit 1`, [id, j.nivel, Math.floor(j.dinero * 0.6)]);
      if (i) return intenta(id, 'comprar_inmueble', { p_inmueble: i.id });
    }
    return false;
  }

  // De vez en cuando un vecino con ahorros se compra un arma, una protección o una mejora para su vehículo
  async function equiparse(id, j) {
    if (j.nivel < 3 || j.dinero < 400) return false;
    if (Math.random() < 0.5) {
      const a = await uno(`select a.id from public.armas a where a.nivel <= $2 and a.fama <= $3 and a.precio <= $4
          and not exists (select 1 from public.arsenal s where s.jugador = $1 and s.arma = a.id) order by a.bono desc limit 1`,
        [id, j.nivel, j.fama || 0, Math.floor(j.dinero * 0.5)]);
      return !!a && intenta(id, 'comprar_arma', { p_arma: a.id });
    }
    const m = await uno(`select m.id from public.mejoras m where m.nivel <= $2 and m.precio <= $3
        and m.id <> all ((select tuning from public.jugadores where id = $1)::text[])
        and exists (select 1 from public.inventario i where i.jugador = $1 and i.articulo in ('bici', 'patinete', 'coche'))
      order by m.precio limit 1`, [id, j.nivel, Math.floor(j.dinero * 0.5)]);
    return !!m && intenta(id, 'mejorar_vehiculo', { p_mejora: m.id });
  }

  async function pelea(id, j) {
    if (j.nivel < 3 || j.energia < 40) return false;
    if (Math.random() < 0.15 && await equiparse(id, j)) return true;
    const rivales = await todos(`select x.id, x.nombre, x.dinero, x.fuerza, x.defensa, x.velocidad, x.destreza,
        coalesce((select sum(cantidad) from public.recompensas r where r.objetivo = x.id), 0)::int as precio
      from public.jugadores x
      where x.id <> $1 and x.xp >= 200 and (x.hospital_hasta is null or x.hospital_hasta < now())
        and (x.carcel_hasta is null or x.carcel_hasta < now()) and (x.escudo_hasta is null or x.escudo_hasta < now())
        and x.viaje_destino is null and (x.banda is null or x.banda is distinct from $2)
      order by random() limit 6`, [id, j.banda]);
    const presa = rivales.filter((x) => poder(x) < poder(j) * (x.precio ? 1.25 : 1.05)).sort((a, b) => b.precio - a.precio || poder(a) - poder(b))[0];
    if (!presa) return false;
    let r = null;
    try { r = await accion(id, 'atacar', { p_objetivo: presa.id, p_modo: presa.dinero > 150 ? 'atraco' : elige(['paliza', 'paliza', 'hospital']) }); }
    catch (e) { anota('atacar', e); return false; }
    if (r && Math.random() < 0.4) {
      await di(id, r.gana === true ? elige([`${presa.nombre}, nada personal.`, `Que alguien lleve a ${presa.nombre} al hospital.`, 'Hoy no era su día.'])
        : r.gana === false ? elige(['Vale, me he pasado de listo…', `${presa.nombre} pega más de lo que parece.`]) : 'Lo dejamos en tablas. Por hoy.');
    }
    return true;
  }
  async function alta(id, j) {
    if (j.dinero > 200 && Math.random() < 0.3) return intenta(id, 'curarse');
    return false;
  }

  // Viajes, estudios, bandas, bolsa y casino: los vecinos también los usan
  async function viaje(id, j) {
    if (j.viaje_destino) {
      if (new Date(j.viaje_hasta) > new Date() || j.viaje_fase !== 'ida') return false;
      const m = await uno(`select id, compra from public.mercancias where destino = $1 and compra <= $2 order by (venta - compra) desc limit 1`, [j.viaje_destino, j.dinero]);
      if (m) await intenta(id, 'comprar_mercancia', { p_id: m.id, p_cantidad: Math.max(1, Math.min(6, Math.floor(j.dinero / m.compra))) });
      return intenta(id, 'regresar');
    }
    if (await uno(`select 1 as x from public.maleta where jugador = $1 limit 1`, [id])) return intenta(id, 'vender_maleta');
    const d = await uno(`select d.id from public.destinos d where d.nivel <= $1 and d.billete + 6 * (select min(compra) from public.mercancias m where m.destino = d.id) <= $2
      order by d.minutos desc limit 1`, [j.nivel, Math.floor(j.dinero * 0.7)]);
    return !!d && intenta(id, 'viajar', { p_destino: d.id });
  }
  async function curso(id, j) {
    if (j.curso) return false;
    const c = await uno(`select id from public.cursos where nivel <= $1 and coste <= $2 and id <> all ($3::text[]) order by orden limit 1`, [j.nivel, Math.floor(j.dinero * 0.6), j.titulos || []]);
    return !!c && intenta(id, 'matricularse', { p_curso: c.id });
  }
  const BANDAS = ['Los del Muelle', 'La Vieja Guardia', 'Hermanos de la Ribera', 'Los Tranquilos', 'Sombras del Faro', 'La Cuadrilla'];
  async function bandas(id, j) {
    if (!j.banda) {
      // Las bandas con cartel de reclutamiento se ven las primeras
      const k = await uno(`select b.id, b.nombre from public.bandas b
        where (select count(*) from public.jugadores x where x.banda = b.id) < least(8, (select plazas from public.sedes s where s.id = b.sede))
        order by exists (select 1 from public.carteles c where c.banda = b.id and c.hasta > now()) desc, random() limit 1`);
      const total = await uno(`select count(*)::int as n from public.bandas`);
      if (j.nivel >= 4 && j.dinero > 1600 && total.n < 4 && (j.caracter === 'pillo' || Math.random() < 0.2)) {
        const libre = BANDAS.find((n) => true) && baraja(BANDAS)[0];
        const sede = j.dinero > 5200 ? 'bar' : j.dinero > 3200 ? 'almacen' : 'garaje';
        if (await intenta(id, 'crear_banda', { p_nombre: libre, p_lema: '', p_sede: sede })) { await di(id, `He fundado «${libre}». Quien quiera entrar, que se apunte.`); return true; }
      }
      return !!k && Math.random() < 0.5 && intenta(id, 'unirse_banda', { p_banda: k.id });
    }
    const mia = await uno(`select b.*, (b.jefe = $1) as jefe_yo, (select count(*)::int from public.jugadores x where x.banda = b.id) as somos,
        (select plazas from public.sedes s where s.id = b.sede) as plazas from public.bandas b where b.id = $2`, [id, j.banda]);
    if (!mia) return false;
    // Pasarse por la sede una vez al día y, de vez en cuando, decir algo en la sala
    if (Math.random() < 0.5 && await intenta(id, 'reunirse')) {
      if (Math.random() < 0.5) await intenta(id, 'decir_banda', { p_texto: elige(['Buenas. ¿Qué se cuece hoy?', 'Paso un rato por aquí y sigo con lo mío.', '¿Alguien entrena luego? Me apunto.',
        'He visto a los de la otra banda rondando. Ojo.', 'Si hace falta aportar a los fondos, avisad.', '¿Cuándo es la próxima guerra? Tengo ganas.', 'Aquí se está mejor que en casa.']) });
      return true;
    }
    // Si falta gente y hay fondos, el jefe pone un cartel de reclutamiento
    if (mia.jefe_yo && mia.somos < Math.min(8, mia.plazas) && mia.fondos >= 400 && Math.random() < 0.4
        && !(await uno(`select 1 as x from public.carteles where banda = $1 and hasta > now()`, [mia.id]))) {
      if (await intenta(id, 'anunciar_banda', { p_texto: elige(['Buscamos gente activa para golpes y guerras. Se reparte bien.', 'Hay sitio en la sede: quien quiera compañía y respeto, que entre.',
        'Se busca gente de palabra. Aquí nos cubrimos las espaldas.', 'Banda seria busca vecinos con ganas. Nivel 3 y poco miedo.']) })) return true;
    }
    // Si la sede se queda pequeña y hay fondos, el jefe muda la banda a una mayor
    if (mia.jefe_yo && mia.somos >= mia.plazas - 1) {
      const mejor = await uno(`select id, nombre from public.sedes where plazas > $1 and precio <= $2 order by plazas limit 1`, [mia.plazas, mia.fondos - 500]);
      if (mejor && await intenta(id, 'mudar_sede', { p_sede: mejor.id })) { await di(id, `«${mia.nombre}» se muda: ahora nos reunimos en ${mejor.nombre.toLowerCase()}.`); return true; }
    }
    if (mia.jefe_yo && mia.fondos >= 900 && Math.random() < 0.25) {
      const r = await uno(`select id, nombre from public.bandas where id <> $1 order by random() limit 1`, [mia.id]);
      if (r && await intenta(id, 'declarar_guerra', { p_banda: r.id })) { await di(id, `«${mia.nombre}» está en guerra con «${r.nombre}». Avisados quedáis.`); return true; }
    }
    return j.dinero > 400 && Math.random() < 0.3 && intenta(id, 'donar_banda', { p_cantidad: 50 });
  }
  async function bolsa(id, j) {
    const mio = await uno(`select c.valor, c.cantidad, c.coste, v.precio from public.cartera c join public.valores v on v.id = c.valor where c.jugador = $1 order by random() limit 1`, [id]);
    if (mio && (mio.precio * mio.cantidad > mio.coste * 1.08 || Math.random() < 0.1)) return intenta(id, 'vender_acciones', { p_valor: mio.valor, p_cantidad: mio.cantidad });
    if (j.dinero < 500) return false;
    const v = await uno(`select id, precio from public.valores order by random() limit 1`);
    return intenta(id, 'comprar_acciones', { p_valor: v.id, p_cantidad: Math.max(1, Math.floor(j.dinero * 0.15 / v.precio)) });
  }
  const casino = (id, j) => (j.dinero < 120 ? false : intenta(id, 'ruleta', { p_apuesta: elige([10, 20, 50]), p_a: Math.random() < 0.85 ? elige(['rojo', 'negro', 'par', 'impar']) : String(azar(37)) }));

  // Exploración: los vecinos también salen de expedición, vuelven con sus
  // hallazgos (y a veces presumen) y venden los repetidos
  async function explora(id, j) {
    if (j.explora_lugar) {
      if (new Date(j.explora_fin) > new Date()) return false;
      let botin = null;
      try { botin = await accion(id, 'volver'); } catch (e) { anota('volver', e); return false; }
      const nuevos = ((botin && botin.hallazgos) || []).filter((h) => h.nuevo).map((h) => h.id);
      if (nuevos.length && Math.random() < 0.35) {
        const h = await uno(`select h.nombre, h.rareza, l.nombre as lugar from public.hallazgos h join public.lugares l on l.id = h.lugar where h.id = $1`, [nuevos[nuevos.length - 1]]);
        if (h) await di(id, h.rareza >= 3 ? `¡Mirad lo que he encontrado en ${h.lugar}: ${h.nombre}!`
          : elige([`He vuelto de ${h.lugar} con esto: ${h.nombre}.`, `Para la colección: ${h.nombre}. No está mal el paseo.`]));
      }
      if (Math.random() < 0.3) await intenta(id, 'vender_repetidos');
      return true;
    }
    const l = await uno(`select id from public.lugares where nivel <= $1 and energia <= $2 order by random() limit 1`, [j.nivel, j.energia - 15]);
    return !!l && intenta(id, 'explorar', { p_lugar: l.id });
  }

  // Política: los vecinos con casa votan según cómo les va con el alcalde
  // (impuestos y ánimo) y algunos se animan a presentarse
  const LEMAS = {
    currante: ['Trabajo para todos', 'Más empleo y mejores sueldos'], comerciante: ['Un barrio abierto al comercio', 'Menos tasas a las tiendas'],
    estudioso: ['Biblioteca y escuela para todos', 'Un barrio que piensa'], fiestero: ['Más bares y más fiestas', 'Un cine en cada esquina'],
    industrial: ['Industria fuerte, barrio fuerte', 'Mina, planta y montaje ya'], pillo: ['Vive y deja vivir', 'Menos preguntas, más oportunidades'],
    ahorrador: ['Cuentas claras y arcas llenas', 'Ni un ¤ malgastado'],
  };
  async function politica(id, j) {
    if (!j.casa) return false;
    const cands = await todos(`select c.jugador, (c.jugador = b.alcalde) as alcalde from public.candidatos c
      join public.barrios b on b.id = c.barrio where c.barrio = $1`, [j.barrio]);
    const soy = cands.some((c) => c.jugador === id);
    const voto = await uno(`select candidato from public.votos where votante = $1`, [id]);
    if (!soy && cands.length < 3 && j.dinero >= 150) {
      const ganas = j.alcalde ? (cands.length ? 0.9 : 0.12)
        : (j.impuesto >= 16 ? 0.25 : 0.06) * (j.nivel >= 3 ? 1.5 : 1);
      if (Math.random() < ganas) {
        const lema = j.alcalde ? elige(['Lo hecho, hecho está: sigamos', 'Experiencia al frente del barrio'])
          : j.impuesto >= 16 ? `Bajar el ${j.impuesto} % de impuestos` : elige(LEMAS[j.caracter] || LEMAS.currante);
        if (!(await intenta(id, 'presentarse', { p_lema: lema }))) return false;
        await intenta(id, 'votar', { p_candidato: id });
        await di(id, j.alcalde ? 'Me presento a la reelección. Espero contar con vuestro voto.'
          : elige([`Me presento a la alcaldía: «${lema}». ¿Quién me vota?`, `He presentado candidatura. Mi lema: «${lema}».`]));
        return true;
      }
    }
    if (!cands.length) return false;
    if (soy) return !voto && intenta(id, 'votar', { p_candidato: id });
    if (voto && Math.random() < 0.8) return false;                // casi nadie cambia de opinión
    const actual = cands.find((c) => c.alcalde);
    const otros = cands.filter((c) => !c.alcalde);
    const descontento = 0.35 + (j.impuesto - 10) / 12 + (j.felicidad < 50 ? 0.25 : 0);
    const elegido = actual && (!otros.length || Math.random() > descontento) ? actual : elige(otros.length ? otros : cands);
    return intenta(id, 'votar', { p_candidato: elegido.jugador });
  }

  // El alcalde atiende lo que le falta al barrio: abastece el almacén, ajusta
  // los impuestos a cómo van las arcas y construye lo más necesario
  async function gobernar(id, j) {
    if (j.materiales < 12 && j.fondos > 200) return intenta(id, 'comerciar', { p_recurso: 'materiales', p_cantidad: 10 });
    if (j.alimentos < 15 && j.fondos > 120) return intenta(id, 'comerciar', { p_recurso: 'alimentos', p_cantidad: 12 });
    if (j.bienes < 8 && j.fondos > 300) return intenta(id, 'comerciar', { p_recurso: 'bienes', p_cantidad: 6 });
    for (const r of ['alimentos', 'materiales', 'bienes']) {
      if (j[r] > 110) return intenta(id, 'comerciar', { p_recurso: r, p_cantidad: -20 });
    }
    if (Math.random() < 0.12) {
      if (j.fondos < 200 && j.impuesto < 18) return intenta(id, 'fijar_impuesto', { p_valor: j.impuesto + 2 });
      if (j.fondos > 2500 && j.impuesto > 6) return intenta(id, 'fijar_impuesto', { p_valor: j.impuesto - 2 });
    }
    const hay = {};
    for (const e of await todos(`select tipo, count(*)::int as n from public.edificios where barrio = $1 group by tipo`, [j.barrio])) hay[e.tipo] = e.n;
    const pisos = await uno(`select coalesce(sum(e.capacidad), 0)::int - (select count(*) from public.jugadores x where x.barrio = $1 and x.casa is not null)::int as libres
      from public.edificios e where e.barrio = $1 and e.tipo = 'vivienda'`, [j.barrio]);
    const deseos = [];
    if (pisos.libres < 2) deseos.push('vivienda');
    deseos.push(...['bar', 'biblioteca', 'mina', 'gimnasio', 'cine', 'planta', 'escuela', 'montaje', 'clinica', 'oficina'].filter((t) => !hay[t]));
    if (!deseos.length) deseos.push(elige(['granja', 'fabrica', 'taller']));
    for (const tipo of deseos) {
      const t = TIPOS[tipo];
      const enZona = Object.entries(hay).reduce((s, [k, n]) => s + (TIPOS[k] && TIPOS[k].zona === t.zona ? n : 0), 0);
      if (enZona >= ZONAS[t.zona].solares) continue;
      if (j.fondos < t.coste + 200) return false;                // ahorra para la siguiente obra
      if (j.materiales < t.mat) return intenta(id, 'comerciar', { p_recurso: 'materiales', p_cantidad: Math.min(50, t.mat - j.materiales + 2) });
      if (!(await intenta(id, 'construir', { p_tipo: tipo }))) return false;
      await di(id, elige([`Vecinos: el barrio estrena ${t.nombre.toLowerCase()}. ¡A disfrutarlo!`, `Inaugurado: ${t.nombre.toLowerCase()} nuevo en el barrio.`]));
      return true;
    }
    return false;
  }

  // Un rato en la vida de un vecino: primero lo urgente y luego lo que le apetece
  // según su carácter y la hora
  async function vivir(id, op = {}) {
    await intenta(id, 'actualizar');
    const j = await leer(id);
    if (!j) return;
    const c = j.caracter;
    const f = op.sinHorario ? elige(['manana', 'mediodia', 'tarde', 'velada']) : fase(j.desfase);

    if (j.hospital_hasta && new Date(j.hospital_hasta) > new Date()) { await alta(id, j); return; }
    if (j.viaje_destino) { await viaje(id, j); return; }
    if (j.preso) {
      if (j.dinero > 150 && Math.random() < 0.4 && await intenta(id, 'fianza') && !op.callado) await di(id, 'He pagado la fianza. Ya estoy fuera, no preguntéis.');
      return;
    }
    // De noche casi todos duermen; los trasnochadores, algo menos
    if (f === 'noche' && Math.random() > (c === 'fiestero' || c === 'pillo' ? 0.35 : 0.08)) return;

    // De vez en cuando atiende sus tratos (propuestas, préstamos, golpes de banda, pujas) y su carrera (oficio, rentas)
    if (Math.random() < 0.2 && (await tratos(id, j) || await carrera(id, j))) return;
    if (j.dinero < 25 && j.banco > 0 && await intenta(id, 'retirar', { p_cantidad: Math.min(j.banco, 120) })) return;
    if (!j.casa && j.dinero >= 20) {
      const casa = await uno(`select e.id from public.edificios e where e.barrio = $1 and e.tipo = 'vivienda'
        and (select count(*) from public.jugadores x where x.casa = e.id) < e.capacidad order by random() limit 1`, [j.barrio]);
      if (casa && await intenta(id, 'alquilar', { p_edificio: casa.id })) return;
      if (!casa && !j.alcalde && j.dinero >= 90 && Math.random() < 0.15 && await mudanza(id, j)) return;
    }
    if (!j.trabajo && await buscaTrabajo(id, j)) return;
    if (j.energia < 30) {
      if (await come(id, j)) return;
      if (j.energia < 25) {                                       // sin fuerzas y sin dinero: toca descansar
        if (!op.callado && Math.random() < 0.15) await charlar(id, j, fase(j.desfase));
        return;
      }
    }
    if (j.felicidad < 45 && await seDivierte(id, j)) return;

    const peso = {
      trabajar: 5 * { manana: 1.4, mediodia: 0.7, tarde: 1.2, velada: 0.4, noche: 0.3 }[f],
      encargo: 0.8,
      charlar: op.callado ? 0 : { manana: 0.5, mediodia: 0.8, tarde: 0.6, velada: 1.4, noche: 0.6 }[f],
      ocio: j.felicidad < 85 ? { manana: 0.2, mediodia: 0.5, tarde: 0.7, velada: 2, noche: 1.5 }[f] : 0,
      compras: 0.8, estudiar: 0.5, gimnasio: j.forma < 20 ? 0.25 : 0, tienda: 0.5, industria: 0.5, golpe: 0,
      rasca: 0.12, banco: 0.3, caprichos: 0.25, mejorar: 0.2, gobernar: j.alcalde ? 1.6 : 0,
      politica: j.casa ? 0.3 : 0,
      explora: j.explora_lugar ? 1.2 : 0.45,
      entrena: 0.3, pelea: 0.04,
      viaje: j.nivel >= 2 ? 0.12 : 0, curso: j.curso ? 0 : 0.15, bandas: j.nivel >= 3 ? 0.12 : 0, bolsa: 0.1, casino: 0.03,
    };
    if (c === 'currante') peso.trabajar *= 1.5;
    if (c === 'comerciante') { peso.tienda *= 5; peso.compras *= 1.3; }
    if (c === 'estudioso') peso.estudiar *= 5;
    if (c === 'fiestero') { peso.ocio *= 2.5; peso.charlar *= 2; peso.trabajar *= 0.7; }
    if (c === 'industrial') peso.industria *= 6;
    if (c === 'pillo') { peso.pelea = 0.5; peso.entrena *= 2; peso.bandas *= 3; }
    if (c === 'comerciante') peso.viaje *= 4;
    if (c === 'estudioso') peso.curso *= 4;
    if (c === 'ahorrador') peso.bolsa *= 4;
    if (c === 'fiestero') peso.casino *= 6;
    if (c === 'fiestero') peso.pelea = 0.15;
    if (c === 'pillo') { peso.golpe = j.nivel >= 4 ? 1.5 : 0; peso.rasca *= 4; peso.estudiar *= 2; }
    if (await uno(`select 1 as x from public.tiendas where dueno = $1`, [id])) peso.tienda *= 3;
    if (c === 'ahorrador') { peso.banco *= 4; peso.caprichos *= 0.3; peso.ocio *= 0.6; }

    let tirada = Math.random() * Object.values(peso).reduce((s, x) => s + x, 0);
    const plan = Object.keys(peso).find((k) => (tirada -= peso[k]) < 0) || 'trabajar';
    const hecho = await ({
      trabajar: () => intenta(id, 'trabajar'),
      encargo: () => intenta(id, 'encargo', { p_tipo: elige(j.nivel >= 3 ? ['perros', 'reparto', 'pesca', 'chatarra', 'clases', 'programar'] : ['perros', 'reparto', 'pesca', 'chatarra']) }),
      charlar: () => charlar(id, j, fase(j.desfase)),
      ocio: () => seDivierte(id, j),
      compras: () => deCompras(id, j),
      estudiar: () => estudia(id, j),
      gimnasio: async () => { const g = await lugar(j.barrio, 'gimnasio'); return !!g && intenta(id, 'ocio', { p_edificio: g.id }); },
      tienda: async () => { let algo = false; for (let i = 0; i < 3 && await comerciante(id, await leer(id)); i++) algo = true; return algo; },
      industria: () => industria(id, j),
      golpe: () => golpe(id, j),
      rasca: () => intenta(id, 'rasca'),
      banco: async () => (await carrera(id, j)) || banco(id, j),
      caprichos: async () => (await tratos(id, j)) || caprichos(id, j),
      mejorar: () => buscaTrabajo(id, j, true),
      gobernar: () => gobernar(id, j),
      politica: () => politica(id, j),
      explora: () => explora(id, j),
      entrena: () => entrena(id, j),
      pelea: () => pelea(id, j),
      viaje: () => viaje(id, j),
      curso: () => curso(id, j),
      bandas: () => bandas(id, j),
      bolsa: () => bolsa(id, j),
      casino: () => casino(id, j),
    }[plan])();
    if (!hecho && plan !== 'trabajar' && plan !== 'charlar') await intenta(id, 'trabajar');
  }

  // Hace vivir un rato a varios vecinos al azar
  async function ronda(n, op) {
    // Con más vecinos, más gente se mueve en cada ronda (para que nadie se quede parado)
    const total = await enCola(() => uno(`select count(*)::int as n from public.jugadores where id <> $1`, [YO]));
    const cuantos = Math.max(n, Math.min(12, Math.ceil(total.n / 9)));
    const bots = await enCola(() => todos(`select id from public.jugadores where id <> $1 order by random() limit $2`, [YO, cuantos]));
    for (const b of bots) { await cederPaso(); await enCola(() => vivir(b.id, op)); }
  }

  // La ciudad sigue su vida mientras no estás: al volver se simula lo ocurrido
  // (hasta un tope, y casi sin llenar el chat)
  let visto = 0;
  async function ponerseAlDia(ms) {
    const rondas = Math.min(20, Math.floor(ms / 60000 / 2));
    for (let i = 0; i < rondas; i++) {
      await ronda(3, { sinHorario: true, callado: Math.random() < 0.85 });
      if (i % 10 === 9) alCambiar();
    }
    if (rondas) alCambiar();
  }

  let enRonda = false;
  let latidos = 0;
  function latido() {
    if (document.hidden || enRonda) return;
    const fuera = visto ? Date.now() - visto : 0;
    visto = Date.now();
    enCola(() => guarda('visto', visto)).catch(() => {});
    // De vez en cuando se tiran las noticias, mensajes y peleas más viejos para que la partida no engorde sin fin
    if (++latidos % 50 === 5) {
      enCola(() => db.exec(`
        delete from public.registro where id < (select max(id) from public.registro) - 3000;
        delete from public.mensajes where id < (select max(id) from public.mensajes) - 1500;
        delete from public.combates where id < (select max(id) from public.combates) - 3000;`)).catch(() => {});
    }
    poblar();
    enRonda = true;
    const fin = () => { enRonda = false; visto = Date.now(); alCambiar(); };
    (fuera > 3 * 60 * 1000 ? ponerseAlDia(fuera) : ronda(3)).then(fin, fin);
  }

  // Para las pruebas: hace pasar n rondas seguidas y devuelve los errores inesperados
  async function simular(n, op) {
    if (op && op.recuento) await db.exec(`update public.barrios set eleccion_fin = now()`);   // para probar las elecciones
    if (op && op.prueba) await db.exec(op.prueba);   // preparar situaciones en las pruebas automáticas
    if (op && op.regreso) await db.exec(`update public.jugadores set explora_fin = now() where explora_fin is not null`);   // y las expediciones
    for (let i = 0; op && i < (op.llegan || 0); i++) if (!(await enCola(llegaVecino))) break;   // y la llegada de vecinos
    for (let i = 0; i < n; i++) await ronda(3, op);
    alCambiar();
    return raros.slice();
  }

  // ---------- Cliente con la misma forma que el de Supabase ----------
  function consulta(tabla) {
    const q = { orden: '', limite: '' };
    const api = {
      select: () => api,
      order(col, op) {
        if (/^[a-z_]+$/.test(col)) q.orden = ` order by ${col} ${op && op.ascending === false ? 'desc' : 'asc'}`;
        return api;
      },
      limit(n) { q.limite = ` limit ${Number(n) || 1}`; return api; },
      then(ok, mal) {
        return jugador(async () => {
          if (!/^[a-z_]+$/.test(tabla)) return { data: null, error: { message: 'Tabla desconocida.' } };
          try {
            const { rows } = await db.query(`select * from public.${tabla}${q.orden}${q.limite}`);
            return { data: rows, error: null };
          } catch (e) { return { data: null, error: { message: e.message } }; }
        }).then(ok, mal);
      },
    };
    return api;
  }

  async function crear(avisarCambio) {
    alCambiar = avisarCambio || alCambiar;
    await preparar();
    visto = Number(await estado('visto')) || 0;
    setTimeout(latido, 4000);
    setInterval(latido, 12000);
    const sesion = { data: { session: { user: { id: YO } }, user: { id: YO } }, error: null };
    return {
      from: consulta,
      rpc: (nombre, args) => jugador(async () => {
        try {
          const data = await accion(YO, nombre, args);
          return { data, error: null };
        } catch (e) { return { data: null, error: { message: e.message } }; }
      }).then(async (r) => {
        // Al crear el personaje llegan los vecinos simulados
        if (nombre === 'registrar' && !r.error) poblar();
        // Si escribes en el chat, algún vecino te contesta al poco
        if (nombre === 'decir' && !r.error) {
          setTimeout(() => enCola(contestarte).then(() => alCambiar(), () => {}), 2500 + azar(3500));
        }
        return r;
      }),
      auth: {
        getSession: async () => sesion,
        signUp: async () => sesion,
        signInWithPassword: async () => sesion,
        signOut: async () => ({ error: null }),
      },
      channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
    };
  }

  // Borra la partida guardada en este dispositivo
  async function borrar() {
    try { if (db) await db.close(); } catch (e) { /* ya cerrada */ }
    await new Promise((ok) => {
      const req = indexedDB.deleteDatabase('/pglite/ciudad-solo');
      req.onsuccess = req.onerror = req.onblocked = () => ok();
    });
    location.reload();
  }

  return { activo, cambiar, crear, borrar, simular };
})();
