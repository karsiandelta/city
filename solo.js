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
  const botId = (n) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`;

  const NOMBRES = ['Lucía', 'Mateo', 'Carmen', 'Hugo', 'Paula', 'Íker', 'Noa', 'Dani', 'Valeria', 'Bruno', 'Elena',
    'Marcos', 'Sara', 'Leo', 'Aitana', 'Óscar', 'Irene', 'Rubén', 'Alba', 'Tomás'];
  const FRASES = ['¡Buenos días, barrio!', '¿Alguien sabe si hoy hay mercadillo?', 'El pan de hoy está buenísimo.',
    'Menudo turno llevo… necesito un café.', '¿Quién se apunta a dar un paseo por el parque?', 'A ver si el alcalde construye un cine.',
    'Estoy ahorrando para un patinete.', 'Hoy me ha tocado el rasca. Bueno, casi.', '¡Qué bien se vive aquí!',
    'Se buscan vecinos con ganas de trabajar.', 'El almacén anda justo de materiales.', '¿Habéis visto los precios del mercado?',
    'Me acabo de mudar, ¡hola a todos!', 'Voy a la biblioteca un rato.', 'Este fin de semana, reforma en casa.'];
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
  const comoBot = async (uid, nombre, args) => { try { return await accion(uid, nombre, args); } catch (e) { return null; } };
  const uno = async (sql, params) => (await db.query(sql, params)).rows[0] || null;

  // ---------- Vecinos simulados ----------
  // Llegan cuando el jugador ya tiene su barrio, de uno en uno y sin frenar
  // la partida: primero alcaldes para los barrios libres y luego más vecinos,
  // la mitad de ellos en tu barrio.
  const VECINOS = 18;
  async function llegaVecino() {
    const yo = await uno(`select barrio, nombre from public.jugadores where id = $1`, [YO]);
    if (!yo) return false;
    const hay = (await uno(`select count(*)::int as n from public.jugadores where id <> $1`, [YO])).n;
    if (hay >= VECINOS || hay >= NOMBRES.length) return false;
    const id = botId(hay + 1);
    const nombre = NOMBRES[hay].toLowerCase() === yo.nombre.toLowerCase() ? `${NOMBRES[hay]} II` : NOMBRES[hay];
    await db.query(`insert into auth.users values ($1) on conflict do nothing`, [id]);
    const libre = await uno(`select 1 as x from public.barrios where alcalde is null limit 1`);
    const barrio = libre ? null : (hay % 2 ? yo.barrio : azar(12));
    try { await comoBot(id, 'registrar', { p_nombre: nombre, p_barrio: barrio }); } catch (e) { return false; }
    await vivir(id);
    return true;
  }
  let poblando = false;
  async function poblar() {
    if (poblando) return;
    poblando = true;
    try {
      for (let i = 0; i < VECINOS; i++) {
        if (!(await enCola(llegaVecino))) break;
        if (i % 3 === 2) alCambiar();
      }
    } catch (e) { /* se reintenta en el siguiente latido */ }
    poblando = false;
    alCambiar();
  }

  // Un vecino simulado hace una cosa razonable según cómo esté
  async function vivir(id) {
    const j = await uno(`select j.*, (b.alcalde = j.id) as alcalde, b.fondos, b.alimentos, b.materiales, b.bienes,
        least(10, 1 + j.xp / 100) as nivel
      from public.jugadores j join public.barrios b on b.id = j.barrio where j.id = $1`, [id]);
    if (!j) return;
    await comoBot(id, 'actualizar');

    if (!j.casa && j.dinero >= 20) {
      const casa = await uno(`select e.id from public.edificios e where e.barrio = $1 and e.tipo = 'vivienda'
        and (select count(*) from public.jugadores x where x.casa = e.id) < e.capacidad order by random() limit 1`, [j.barrio]);
      if (casa) return comoBot(id, 'alquilar', { p_edificio: casa.id });
    }
    if (!j.trabajo) {
      const puesto = await uno(`select e.id from public.edificios e where e.barrio = $1 and e.puesto is not null
        and (select count(*) from public.jugadores x where x.trabajo = e.id) < e.plazas order by random() limit 1`, [j.barrio]);
      if (puesto) return comoBot(id, 'contratar', { p_edificio: puesto.id });
    }

    const tirada = Math.random();
    if (j.alcalde && tirada < 0.3) return gobernar(id, j);
    if (tirada < 0.38) return comoBot(id, 'decir', { p_texto: elige(FRASES) });
    if (tirada < 0.5) return comerciante(id, j);
    if (j.energia < 30) return comoBot(id, 'comprar', { p_producto: elige([1, 2, 3]) });
    if (j.felicidad < 50) {
      const sitio = await uno(`select id from public.edificios where barrio = $1 and tipo in ('parque', 'bar', 'cine')
        order by random() limit 1`, [j.barrio]);
      if (sitio) return comoBot(id, 'ocio', { p_edificio: sitio.id });
    }
    if (tirada < 0.6) return comoBot(id, 'encargo', { p_tipo: elige(['perros', 'reparto', 'pesca', 'chatarra']) });
    if (tirada < 0.66) return comoBot(id, 'rasca');
    return comoBot(id, 'trabajar');
  }

  // El alcalde simulado construye cuando puede y equilibra el almacén en el mercado
  async function gobernar(id, j) {
    if (j.materiales < 15 && j.fondos > 150) return comoBot(id, 'comerciar', { p_recurso: 'materiales', p_cantidad: 8 });
    if (j.alimentos < 15 && j.fondos > 100) return comoBot(id, 'comerciar', { p_recurso: 'alimentos', p_cantidad: 10 });
    for (const r of ['alimentos', 'materiales', 'bienes']) {
      if (j[r] > 90) return comoBot(id, 'comerciar', { p_recurso: r, p_cantidad: -15 });
    }
    if (j.fondos > 700) {
      return comoBot(id, 'construir', { p_tipo: elige(['vivienda', 'bar', 'cine', 'granja', 'fabrica', 'taller', 'mina',
        'biblioteca', 'gimnasio', 'parque', 'planta', 'tienda']) });
    }
    return null;
  }

  // Algunos vecinos abren tienda y la mantienen surtida, para que haya dónde comprar
  async function comerciante(id, j) {
    const t = await uno(`select * from public.tiendas where dueno = $1`, [id]);
    if (!t) {
      if (j.nivel < 2 || j.dinero < 320) return comoBot(id, 'trabajar');
      const libres = TIENDAS.filter(([n]) => n);
      const [nombre, icono] = elige(libres);
      return comoBot(id, 'abrir_tienda', { p_nombre: `${nombre} de ${j.nombre}`.slice(0, 24), p_icono: icono });
    }
    if (t.alimentos < 10 && j.dinero > 60) return comoBot(id, 'abastecer', { p_recurso: 'alimentos', p_cantidad: 10 });
    if (t.bienes < 5 && j.dinero > 150) return comoBot(id, 'abastecer', { p_recurso: 'bienes', p_cantidad: 5 });
    const p = await uno(`select p.id, p.precio from public.productos p where not p.basico
      and not exists (select 1 from public.ofertas o where o.tienda = $1 and o.producto = p.id) order by random() limit 1`, [t.id]);
    if (p) return comoBot(id, 'ofertar', { p_producto: p.id, p_precio: Math.round(p.precio * (0.9 + Math.random() * 0.4)) });
    return comoBot(id, 'trabajar');
  }

  function latido() {
    if (document.hidden) return;
    poblar();
    enCola(async () => {
      const bots = (await db.query(`select id from public.jugadores where id <> $1 order by random() limit 3`, [YO])).rows;
      for (const b of bots) await vivir(b.id);
    }).then(() => alCambiar(), () => {});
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
        return enCola(async () => {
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
    setInterval(latido, 12000);
    const sesion = { data: { session: { user: { id: YO } }, user: { id: YO } }, error: null };
    return {
      from: consulta,
      rpc: (nombre, args) => enCola(async () => {
        try {
          const data = await accion(YO, nombre, args);
          return { data, error: null };
        } catch (e) { return { data: null, error: { message: e.message } }; }
      }).then(async (r) => {
        // Al crear el personaje llegan los vecinos simulados
        if (nombre === 'registrar' && !r.error) poblar();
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

  return { activo, cambiar, crear, borrar };
})();
