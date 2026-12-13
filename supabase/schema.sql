-- Ciudad de Barrios: base de datos completa (versión 16: mascotas de compañía, padrinos y carteles de reclutamiento de las bandas).
-- Pégalo entero en Supabase > SQL Editor y pulsa "Run".
-- Se puede ejecutar más de una vez y actualiza una ciudad ya creada
-- sin borrar jugadores ni barrios.

-- =====================================================================
-- Tablas
-- =====================================================================
create table if not exists public.barrios (
  id       int primary key,
  nombre   text not null,
  color    text not null,
  alcalde  uuid,
  fondos   int  not null default 500,
  impuesto int  not null default 10 check (impuesto between 0 and 30)
);
-- Cada barrio destaca produciendo un recurso y tiene un almacén
alter table public.barrios add column if not exists especialidad text not null default 'alimentos';
alter table public.barrios add column if not exists alimentos  int not null default 40;
alter table public.barrios add column if not exists materiales int not null default 30;
alter table public.barrios add column if not exists bienes     int not null default 25;

create table if not exists public.edificios (
  id        uuid primary key default gen_random_uuid(),
  barrio    int  not null references public.barrios(id),
  tipo      text not null,
  nombre    text not null,
  capacidad int,   -- viviendas
  alquiler  int,   -- viviendas
  puesto    text,  -- lugares de trabajo
  salario   int,   -- lugares de trabajo
  plazas    int,   -- lugares de trabajo
  creado    timestamptz not null default now()
);

create table if not exists public.jugadores (
  id          uuid primary key references auth.users(id) on delete cascade,
  nombre      text not null,
  barrio      int  not null references public.barrios(id),
  dinero      int  not null default 100,
  energia     int  not null default 60,
  energia_ts  timestamptz not null default now(),
  casa        uuid references public.edificios(id) on delete set null,
  alquiler_ts timestamptz not null default now(),
  trabajo     uuid references public.edificios(id) on delete set null
);
alter table public.jugadores add column if not exists xp           int not null default 0;
alter table public.jugadores add column if not exists felicidad    int not null default 60;
alter table public.jugadores add column if not exists felicidad_ts timestamptz not null default now();
alter table public.jugadores add column if not exists banco        int not null default 0;
alter table public.jugadores add column if not exists banco_ts     timestamptz not null default now();
-- Versión 3: forma física (gimnasio) y antigüedad en el trabajo actual
alter table public.jugadores add column if not exists forma  int not null default 0;
alter table public.jugadores add column if not exists turnos int not null default 0;
-- Versión 4: fama criminal, cárcel, aspecto del avatar y de la casa, armario y reformas
alter table public.jugadores add column if not exists fama         int not null default 0;
alter table public.jugadores add column if not exists carcel_hasta timestamptz;
alter table public.jugadores add column if not exists aspecto      jsonb not null default '{}'::jsonb;
alter table public.jugadores add column if not exists armario      text[] not null default '{}';
alter table public.jugadores add column if not exists casa_nivel   int not null default 0;
create unique index if not exists jugadores_nombre_idx on public.jugadores (lower(nombre));

do $$ begin
  alter table public.barrios
    add constraint barrios_alcalde_fkey foreign key (alcalde)
    references public.jugadores(id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists public.productos (
  id      int primary key,
  nombre  text not null,
  precio  int  not null,
  energia int  not null
);
alter table public.productos add column if not exists felicidad int  not null default 0;
alter table public.productos add column if not exists recurso   text not null default 'alimentos';
alter table public.productos add column if not exists cantidad  int  not null default 1;
-- Versión 3: experiencia que da, si lo vende la tienda municipal y si exige tener casa
alter table public.productos add column if not exists xp     int     not null default 0;
alter table public.productos add column if not exists basico boolean not null default false;
alter table public.productos add column if not exists casa   boolean not null default false;

create table if not exists public.registro (
  id     bigint generated always as identity primary key,
  barrio int  not null references public.barrios(id),
  t      timestamptz not null default now(),
  texto  text not null
);
create index if not exists registro_barrio_idx on public.registro (barrio, t desc);

-- Mercado central de la ciudad: los precios suben cuando hay poco y bajan cuando sobra
create table if not exists public.mercado (
  recurso text primary key,
  base    int not null,
  stock   int not null
);

-- Chat de cada barrio
create table if not exists public.mensajes (
  id      bigint generated always as identity primary key,
  barrio  int  not null references public.barrios(id),
  jugador uuid not null references public.jugadores(id) on delete cascade,
  nombre  text not null,
  t       timestamptz not null default now(),
  texto   text not null
);
create index if not exists mensajes_barrio_idx on public.mensajes (barrio, id desc);

-- Tiendas de los jugadores: cada jugador puede abrir la suya, llenarla con
-- género del almacén del barrio y vender al precio que quiera.
create table if not exists public.tiendas (
  id        uuid primary key default gen_random_uuid(),
  dueno     uuid not null unique references public.jugadores(id) on delete cascade,
  barrio    int  not null references public.barrios(id),
  nombre    text not null,
  icono     text not null default '🏪',
  alimentos int  not null default 0,
  bienes    int  not null default 0,
  ventas    int  not null default 0,
  ingresos  int  not null default 0,
  creado    timestamptz not null default now()
);
create unique index if not exists tiendas_nombre_idx on public.tiendas (lower(nombre));

-- Lo que vende cada tienda y a qué precio
create table if not exists public.ofertas (
  tienda   uuid not null references public.tiendas(id) on delete cascade,
  producto int  not null references public.productos(id),
  precio   int  not null check (precio between 1 and 9999),
  primary key (tienda, producto)
);

-- Industria: minerales, piezas y productos. "receta" dice qué hace falta
-- para fabricar una unidad y "edificio", dónde se hace.
create table if not exists public.articulos (
  id       text primary key,
  nombre   text not null,
  tipo     text not null check (tipo in ('mineral', 'pieza', 'producto')),
  edificio text not null,
  energia  int  not null,
  receta   jsonb,
  precio   int  not null,
  orden    int  not null default 0
);

-- Lo que lleva encima cada jugador
create table if not exists public.inventario (
  jugador  uuid not null references public.jugadores(id) on delete cascade,
  articulo text not null references public.articulos(id),
  cantidad int  not null check (cantidad >= 0),
  primary key (jugador, articulo)
);

-- Artículos que un jugador vende en su tienda
create table if not exists public.anuncios (
  tienda   uuid not null references public.tiendas(id) on delete cascade,
  articulo text not null references public.articulos(id),
  precio   int  not null check (precio between 1 and 99999),
  cantidad int  not null check (cantidad >= 0),
  primary key (tienda, articulo)
);

-- Catálogo de ropa de pago y extras para la casa
create table if not exists public.prendas (
  id     text primary key,
  ranura text not null check (ranura in ('gorro', 'torso', 'gafas', 'casa')),
  nombre text not null,
  precio int  not null
);

-- Versión 6: oro. Es una segunda moneda que no se gana jugando: solo viendo
-- anuncios (con un tope diario) o comprando paquetes. Sirve para la
-- personalización especial del avatar (prendas con precio en "oro").
alter table public.jugadores add column if not exists oro          int not null default 0 check (oro >= 0);
alter table public.jugadores add column if not exists anuncio_ts   timestamptz;
alter table public.jugadores add column if not exists anuncios_dia date;
alter table public.jugadores add column if not exists anuncios_hoy int not null default 0;
alter table public.prendas add column if not exists oro int not null default 0;
alter table public.prendas drop constraint if exists prendas_ranura_check;
alter table public.prendas add constraint prendas_ranura_check
  check (ranura in ('gorro', 'torso', 'gafas', 'casa', 'pelo', 'espalda', 'mascota', 'efecto'));

-- Elecciones (versión 7): cada barrio vota a su alcalde cada cierto tiempo.
alter table public.jugadores add column if not exists visto timestamptz not null default now();
alter table public.barrios add column if not exists eleccion_fin timestamptz;
create table if not exists public.candidatos (
  jugador uuid primary key references public.jugadores (id) on delete cascade,
  barrio  int  not null references public.barrios (id),
  lema    text not null default '',
  creado  timestamptz not null default now()
);
create table if not exists public.votos (
  votante   uuid primary key references public.jugadores (id) on delete cascade,
  barrio    int  not null references public.barrios (id),
  candidato uuid not null references public.jugadores (id) on delete cascade,
  creado    timestamptz not null default now()
);
create index if not exists votos_candidato on public.votos (candidato);

-- Exploración (versión 8): el personaje sale de expedición y vuelve con
-- monedas, piezas y objetos de colección.
create table if not exists public.lugares (
  id       text primary key,
  nombre   text not null,
  icono    text not null,
  detalle  text not null,
  minutos  int  not null,
  energia  int  not null,
  nivel    int  not null default 1,
  min_oro  int  not null,     -- monedas (¤) que se encuentran, entre min y max
  max_oro  int  not null,
  orden    int  not null default 0
);
create table if not exists public.colecciones (
  id     text primary key,
  nombre text not null,
  icono  text not null,
  premio int  not null default 0,
  orden  int  not null default 0
);
-- rareza: 1 común, 2 raro, 3 épico, 4 único (solo existe uno en toda la ciudad)
create table if not exists public.hallazgos (
  id        text primary key,
  nombre    text not null,
  icono     text not null,
  coleccion text not null references public.colecciones (id),
  rareza    int  not null check (rareza between 1 and 4),
  lugar     text not null references public.lugares (id),
  valor     int  not null default 0,
  orden     int  not null default 0
);
create table if not exists public.hallados (
  jugador  uuid not null references public.jugadores (id) on delete cascade,
  hallazgo text not null references public.hallazgos (id),
  cantidad int  not null default 1 check (cantidad >= 1),
  creado   timestamptz not null default now(),
  primary key (jugador, hallazgo)
);
alter table public.jugadores add column if not exists explora_lugar text;
alter table public.jugadores add column if not exists explora_fin timestamptz;
alter table public.jugadores add column if not exists botin jsonb;
alter table public.jugadores add column if not exists completas text[] not null default '{}';

-- Combate (versión 9): atributos que se entrenan, peleas entre vecinos,
-- hospital y recompensas por cabeza.
alter table public.jugadores add column if not exists fuerza    int not null default 10;
alter table public.jugadores add column if not exists defensa   int not null default 10;
alter table public.jugadores add column if not exists velocidad int not null default 10;
alter table public.jugadores add column if not exists destreza  int not null default 10;
alter table public.jugadores add column if not exists hospital_hasta timestamptz;
alter table public.jugadores add column if not exists escudo_hasta   timestamptz;
alter table public.jugadores add column if not exists victorias int not null default 0;
alter table public.jugadores add column if not exists derrotas  int not null default 0;
create table if not exists public.combates (
  id       bigint generated always as identity primary key,
  atacante uuid not null references public.jugadores (id) on delete cascade,
  defensor uuid not null references public.jugadores (id) on delete cascade,
  modo     text not null,
  gana     boolean,            -- true: gana el atacante; false: el defensor; null: tablas
  asaltos  int  not null default 0,
  botin    int  not null default 0,
  creado   timestamptz not null default now()
);
-- Versión 10: viajes, bandas y guerras, estudios, casino, bolsa y medallas.
create table if not exists public.bandas (
  id      uuid primary key default gen_random_uuid(),
  nombre  text not null unique,
  lema    text not null default '',
  jefe    uuid references public.jugadores (id) on delete set null,
  fondos  int  not null default 0 check (fondos >= 0),
  respeto int  not null default 0,
  creado  timestamptz not null default now()
);
create table if not exists public.guerras (
  id        bigint generated always as identity primary key,
  atacante  uuid not null references public.bandas (id) on delete cascade,
  defensora uuid not null references public.bandas (id) on delete cascade,
  puntos_a  int  not null default 0,
  puntos_d  int  not null default 0,
  fin       timestamptz not null,
  cerrada   boolean not null default false,
  ganadora  uuid
);
create table if not exists public.destinos (
  id      text primary key,
  nombre  text not null,
  icono   text not null,
  detalle text not null,
  minutos int  not null,
  billete int  not null,
  nivel   int  not null,
  orden   int  not null default 0
);
create table if not exists public.mercancias (
  id      text primary key,
  nombre  text not null,
  icono   text not null,
  destino text not null references public.destinos (id),
  compra  int  not null,
  venta   int  not null,
  orden   int  not null default 0
);
create table if not exists public.maleta (
  jugador   uuid not null references public.jugadores (id) on delete cascade,
  mercancia text not null references public.mercancias (id),
  cantidad  int  not null check (cantidad >= 1),
  primary key (jugador, mercancia)
);
create table if not exists public.cursos (
  id      text primary key,
  nombre  text not null,
  icono   text not null,
  efecto  text not null,
  minutos int  not null,
  coste   int  not null,
  nivel   int  not null,
  orden   int  not null default 0
);
create table if not exists public.valores (
  id        text primary key,
  nombre    text not null,
  icono     text not null,
  precio    int  not null check (precio >= 1),
  historial int[] not null default '{}',
  ts        timestamptz not null default now(),
  orden     int  not null default 0
);
create table if not exists public.cartera (
  jugador  uuid not null references public.jugadores (id) on delete cascade,
  valor    text not null references public.valores (id),
  cantidad int  not null check (cantidad >= 1),
  coste    int  not null default 0,          -- lo que costaron en total las que quedan
  primary key (jugador, valor)
);
create table if not exists public.medallas (
  id      text primary key,
  nombre  text not null,
  icono   text not null,
  detalle text not null,
  orden   int  not null default 0
);
alter table public.jugadores add column if not exists banda uuid references public.bandas (id) on delete set null;
alter table public.jugadores add column if not exists viaje_destino text;
alter table public.jugadores add column if not exists viaje_fase text;
alter table public.jugadores add column if not exists viaje_hasta timestamptz;
alter table public.jugadores add column if not exists viajes int not null default 0;
alter table public.jugadores add column if not exists curso text;
alter table public.jugadores add column if not exists curso_fin timestamptz;
alter table public.jugadores add column if not exists titulos text[] not null default '{}';
alter table public.jugadores add column if not exists medallas text[] not null default '{}';
alter table public.jugadores add column if not exists ruleta_dia date;
alter table public.jugadores add column if not exists ruleta_hoy int not null default 0;

-- Versión 11: mejoras del vehículo, armas y protecciones, premio diario y misiones
create table if not exists public.mejoras (
  id      text primary key,
  nombre  text not null,
  icono   text not null,
  detalle text not null,
  precio  int  not null,
  nivel   int  not null,
  rapidez numeric not null default 0,   -- parte del tiempo de viaje que ahorra
  maleta  int  not null default 0,      -- huecos extra en la maleta
  defensa int  not null default 0,      -- % de daño que quita en las peleas
  orden   int  not null default 0
);
create table if not exists public.armas (
  id      text primary key,
  nombre  text not null,
  icono   text not null,
  tipo    text not null check (tipo in ('arma', 'armadura')),
  bono    int  not null,                -- % de daño que suma (arma) o quita (armadura)
  precio  int  not null,
  nivel   int  not null,
  fama    int  not null default 0,
  orden   int  not null default 0
);
create table if not exists public.arsenal (
  jugador uuid not null references public.jugadores (id) on delete cascade,
  arma    text not null references public.armas (id) on delete cascade,
  primary key (jugador, arma)
);
create table if not exists public.misiones (
  id      text primary key,
  nombre  text not null,
  icono   text not null,
  accion  text not null,
  meta    int  not null,
  premio  int  not null,
  xp      int  not null,
  orden   int  not null default 0
);
alter table public.jugadores add column if not exists tuning    text[] not null default '{}';
alter table public.jugadores add column if not exists arma      text;
alter table public.jugadores add column if not exists armadura  text;
alter table public.jugadores add column if not exists racha     int not null default 0;
alter table public.jugadores add column if not exists racha_dia date;
alter table public.jugadores add column if not exists tareas    jsonb not null default '{}'::jsonb;

-- Versión 15: golpes en equipo, subastas, préstamos, parejas y socios
create table if not exists public.planes (
  banda  uuid primary key references public.bandas (id) on delete cascade,
  tipo   text not null,
  jefe   uuid not null references public.jugadores (id) on delete cascade,
  equipo jsonb not null default '{}'::jsonb,       -- { id del jugador: papel }
  creado timestamptz not null default now()
);
create table if not exists public.subastas (
  id       bigint generated always as identity primary key,
  vendedor uuid not null references public.jugadores (id) on delete cascade,
  hallazgo text not null references public.hallazgos (id),
  salida   int  not null,
  puja     int  not null default 0,
  pujador  uuid references public.jugadores (id) on delete set null,
  fin      timestamptz not null,
  cerrada  boolean not null default false
);
create table if not exists public.prestamos (
  id       bigint generated always as identity primary key,
  de       uuid not null references public.jugadores (id) on delete cascade,
  a        uuid not null references public.jugadores (id) on delete cascade,
  cantidad int  not null,
  devolver int  not null,
  dias     int  not null,
  vence    timestamptz,
  estado   text not null default 'ofrecido' check (estado in ('ofrecido', 'activo', 'moroso', 'pagado'))
);
create table if not exists public.propuestas (
  de     uuid not null references public.jugadores (id) on delete cascade,
  a      uuid not null references public.jugadores (id) on delete cascade,
  tipo   text not null check (tipo in ('pareja', 'socio', 'padrino')),
  creado timestamptz not null default now(),
  primary key (de, tipo)
);
alter table public.jugadores add column if not exists pareja uuid references public.jugadores (id) on delete set null;
alter table public.jugadores add column if not exists socio  uuid references public.jugadores (id) on delete set null;

-- Versión 16: mascotas de compañía, padrinos y carteles de reclutamiento
alter table public.propuestas drop constraint if exists propuestas_tipo_check;
alter table public.propuestas add constraint propuestas_tipo_check check (tipo in ('pareja', 'socio', 'padrino'));
create table if not exists public.animales (
  id      text primary key,
  nombre  text not null,
  icono   text not null,
  precio  int  not null,
  bono    text not null,       -- animo, guardia, labia o brio
  detalle text not null,
  orden   int  not null
);
insert into public.animales (id, nombre, icono, precio, bono, detalle, orden) values
  ('gato',    'Gato',    '🐈',  400, 'animo',   'Cuidarlo te alegra el doble: +12 de felicidad al día.', 1),
  ('perro',   'Perro',   '🐕',  900, 'guardia', 'Te guarda las espaldas: recibes un 8 % menos de daño.', 2),
  ('loro',    'Loro',    '🦜', 1500, 'labia',   'Anima a la clientela: +4 % de sueldo.', 3),
  ('caballo', 'Caballo', '🐎', 4000, 'brio',    'Te mantiene en forma: +6 de energía máxima.', 4)
on conflict (id) do update set nombre = excluded.nombre, icono = excluded.icono, precio = excluded.precio,
  bono = excluded.bono, detalle = excluded.detalle, orden = excluded.orden;
alter table public.jugadores add column if not exists animal         text references public.animales (id);
alter table public.jugadores add column if not exists animal_nombre  text;
alter table public.jugadores add column if not exists animal_ts      timestamptz;
alter table public.jugadores add column if not exists animal_dia     date;
alter table public.jugadores add column if not exists animal_carino  int not null default 0;
alter table public.jugadores add column if not exists padrino        uuid references public.jugadores (id) on delete set null;
alter table public.jugadores add column if not exists padrino_pagado boolean not null default false;
create table if not exists public.carteles (
  banda  uuid primary key references public.bandas (id) on delete cascade,
  texto  text not null,
  hasta  timestamptz not null
);

-- Versión 14: propiedades, temporadas, oficios, concurso de barrios y cofre semanal
create table if not exists public.inmuebles (
  id      text primary key,
  nombre  text not null,
  icono   text not null,
  detalle text not null,
  precio  int  not null,
  renta   int  not null,      -- ¤ por hora
  tope    int  not null,      -- horas que acumula sin recoger
  nivel   int  not null,
  orden   int  not null default 0
);
create table if not exists public.propiedades (
  jugador  uuid not null references public.jugadores (id) on delete cascade,
  inmueble text not null references public.inmuebles (id) on delete cascade,
  recogido timestamptz not null default now(),
  primary key (jugador, inmueble)
);
create table if not exists public.temporadas (
  n       int primary key,
  inicio  timestamptz not null default now(),
  fin     timestamptz not null,
  cerrada boolean not null default false,
  podio   jsonb not null default '[]'::jsonb
);
create table if not exists public.semanas (
  semana  text primary key,
  ganador int references public.barrios (id),
  puntos  int not null default 0
);
alter table public.jugadores add column if not exists temp_xp0  int not null default 0;
alter table public.jugadores add column if not exists trofeos   text[] not null default '{}';
alter table public.jugadores add column if not exists oficio    text;
alter table public.jugadores add column if not exists oficio_cambios int not null default 0;
alter table public.jugadores add column if not exists semana    jsonb not null default '{}'::jsonb;
alter table public.barrios   add column if not exists puntos     int not null default 0;
alter table public.barrios   add column if not exists puntos_sem text;

-- Versión 13: la sede de cada banda y su sala de reuniones
create table if not exists public.sedes (
  id       text primary key,
  nombre   text not null,
  icono    text not null,
  detalle  text not null,
  precio   int  not null,
  plazas   int  not null,     -- cuántos miembros caben
  animo    int  not null,     -- felicidad que da reunirse (una vez al día)
  descanso int  not null,     -- energía que da reunirse
  botin    int  not null,     -- % de los fondos que se pierde al perder una guerra
  orden    int  not null default 0
);
-- Las bandas que ya existían conservan sus 12 plazas (bar clandestino); las nuevas eligen sede
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'bandas' and column_name = 'sede') then
    alter table public.bandas add column sede text not null default 'bar';
    alter table public.bandas alter column sede set default 'garaje';
  end if;
end $$;
alter table public.jugadores add column if not exists reunion_dia date;
-- Lo que se habla en la sede solo lo leen los miembros de esa banda
create table if not exists public.charla (
  id      bigint generated always as identity primary key,
  banda   uuid not null references public.bandas (id) on delete cascade,
  jugador uuid references public.jugadores (id) on delete set null,
  nombre  text not null,
  t       timestamptz not null default now(),
  texto   text not null
);
create index if not exists charla_banda on public.charla (banda, id desc);

-- Versión 12: invitaciones
alter table public.jugadores add column if not exists invitado_por   uuid references public.jugadores (id) on delete set null;
alter table public.jugadores add column if not exists invita_pagado  boolean not null default false;
alter table public.jugadores add column if not exists invitados      int not null default 0;

create table if not exists public.recompensas (
  id       bigint generated always as identity primary key,
  objetivo uuid not null references public.jugadores (id) on delete cascade,
  autor    uuid references public.jugadores (id) on delete set null,
  cantidad int  not null check (cantidad > 0),
  creado   timestamptz not null default now()
);

-- =====================================================================
-- Permisos: todo el mundo puede LEER la ciudad; nadie puede escribir
-- directamente en las tablas. Los cambios solo se hacen con las
-- funciones de más abajo, que comprueban las reglas del juego.
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['barrios', 'edificios', 'jugadores', 'productos', 'registro', 'mercado', 'mensajes', 'tiendas', 'ofertas',
                                'articulos', 'inventario', 'anuncios', 'prendas', 'candidatos', 'votos',
                                'lugares', 'colecciones', 'hallazgos', 'hallados', 'combates', 'recompensas',
                                'bandas', 'guerras', 'destinos', 'mercancias', 'maleta', 'cursos', 'valores', 'cartera', 'medallas',
                                'mejoras', 'armas', 'arsenal', 'misiones', 'sedes',
                                'inmuebles', 'propiedades', 'temporadas', 'semanas',
                                'planes', 'subastas', 'prestamos', 'propuestas', 'animales', 'carteles'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists lectura_publica on public.%I', t);
    execute format('create policy lectura_publica on public.%I for select to anon, authenticated using (true)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end $$;

-- =====================================================================
-- Datos iniciales
-- =====================================================================
insert into public.barrios (id, nombre, color) values
  (0, 'El Puerto', '#2f7fb8'),    (1, 'La Colina', '#6a9a3b'),
  (2, 'Mercado Viejo', '#c9793a'), (3, 'Las Fábricas', '#7b7f8c'),
  (4, 'El Jardín', '#3e9c78'),    (5, 'La Estación', '#a8623f'),
  (6, 'Barrio Alto', '#8a5fb0'),  (7, 'La Ribera', '#3b93a8'),
  (8, 'Los Olivos', '#8e9440'),   (9, 'San Telmo', '#b8576a'),
  (10, 'El Faro', '#c29a2e'),     (11, 'Villa Norte', '#5870b8')
on conflict (id) do nothing;

update public.barrios set especialidad = case
  when id in (0, 1, 4, 7, 8) then 'alimentos'
  when id in (3, 5, 10, 11)  then 'materiales'
  else 'bienes' end;

-- Los "básicos" se venden en la tienda municipal; el resto, solo en tiendas de jugadores.
-- En esas tiendas el precio lo pone el dueño: el de aquí es orientativo.
insert into public.productos (id, nombre, precio, energia, felicidad, xp, recurso, cantidad, basico, casa) values
  (1,  'Pan',          5,   10, 0,  0,  'alimentos', 1, true,  false),
  (2,  'Café',         8,   15, 0,  0,  'alimentos', 1, true,  false),
  (3,  'Menú del día', 15,  35, 0,  0,  'alimentos', 2, true,  false),
  (4,  'Ropa',         40,  0,  15, 0,  'bienes',    1, true,  false),
  (5,  'Muebles',      120, 0,  40, 0,  'bienes',    3, true,  true),
  (6,  'Helado',       9,   0,  10, 0,  'alimentos', 1, false, false),
  (7,  'Pizza',        20,  30, 8,  0,  'alimentos', 2, false, false),
  (8,  'Tarta',        28,  15, 20, 0,  'alimentos', 3, false, false),
  (9,  'Libro',        35,  0,  0,  20, 'bienes',    1, false, false),
  (10, 'Juguete',      30,  0,  18, 0,  'bienes',    1, false, false),
  (11, 'Zapatillas',   60,  0,  28, 0,  'bienes',    2, false, false),
  (12, 'Videoconsola', 220, 0,  70, 0,  'bienes',    5, false, true)
on conflict (id) do update set
  nombre = excluded.nombre, precio = excluded.precio, energia = excluded.energia,
  felicidad = excluded.felicidad, xp = excluded.xp, recurso = excluded.recurso,
  cantidad = excluded.cantidad, basico = excluded.basico, casa = excluded.casa;

insert into public.articulos (id, nombre, tipo, edificio, energia, receta, precio, orden) values
  ('hierro',    'Hierro',    'mineral',  'mina',    20, null, 10, 1),
  ('cobre',     'Cobre',     'mineral',  'mina',    20, null, 12, 2),
  ('silicio',   'Silicio',   'mineral',  'mina',    20, null, 14, 3),
  ('acero',     'Acero',     'pieza',    'planta',  15, '{"hierro": 2}', 40, 4),
  ('cable',     'Cable',     'pieza',    'planta',  15, '{"cobre": 2}', 45, 5),
  ('chip',      'Chip',      'pieza',    'planta',  15, '{"silicio": 2, "cobre": 1}', 70, 6),
  ('movil',     'Móvil',     'producto', 'montaje', 25, '{"chip": 1, "cable": 1}', 220, 7),
  ('ordenador', 'Ordenador', 'producto', 'montaje', 25, '{"chip": 2, "acero": 1, "cable": 1}', 420, 8),
  ('bici',      'Bicicleta', 'producto', 'montaje', 25, '{"acero": 3}', 210, 9),
  ('patinete',  'Patinete',  'producto', 'montaje', 25, '{"acero": 2, "cable": 1}', 240, 10),
  ('coche',     'Coche',     'producto', 'montaje', 25, '{"acero": 6, "chip": 2, "cable": 3}', 1300, 11)
on conflict (id) do update set
  nombre = excluded.nombre, tipo = excluded.tipo, edificio = excluded.edificio,
  energia = excluded.energia, receta = excluded.receta, precio = excluded.precio, orden = excluded.orden;

insert into public.inmuebles (id, nombre, icono, detalle, precio, renta, tope, nivel, orden) values
  ('garaje',   'Plaza de garaje',  '🅿', 'Se la alquilas a un vecino con coche.',                 600,   4,   12, 2, 1),
  ('trastero', 'Trastero',         '📦', 'Siempre hay alguien a quien le sobran cajas.',          1500,  9,   12, 3, 2),
  ('piso',     'Piso de alquiler', '🏢', 'Un inquilino formal que paga cada hora.',               5000,  28,  12, 5, 3),
  ('local',    'Local comercial',  '🏬', 'A pie de calle, en la zona buena.',                     12000, 62,  10, 7, 4),
  ('nave',     'Nave industrial',  '🏭', 'Renta alta, pero hay que pasar a cobrar más a menudo.', 30000, 150, 8,  9, 5)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, detalle = excluded.detalle, precio = excluded.precio,
  renta = excluded.renta, tope = excluded.tope, nivel = excluded.nivel, orden = excluded.orden;

insert into public.sedes (id, nombre, icono, detalle, precio, plazas, animo, descanso, botin, orden) values
  ('garaje',  'Garaje',           '🚪', 'Un local prestado para empezar. Caben pocos, pero es gratis.',                 0,     6,  5,  0,  20, 1),
  ('almacen', 'Almacén',          '🏭', 'Una nave en el polígono: sitio de sobra para guardar cosas y echar un rato.',  1500,  10, 8,  5,  20, 2),
  ('bar',     'Bar clandestino',  '🍻', 'Trastienda con barra propia: reunirse aquí levanta el ánimo a cualquiera.',    3500,  12, 15, 5,  18, 3),
  ('mansion', 'Mansión',          '🏰', 'Una casa enorme en las afueras, con jardín, sofás y caja fuerte.',             9000,  16, 20, 15, 15, 4),
  ('bunker',  'Búnker',           '🪖', 'Bajo tierra y con puerta blindada: aquí los fondos están casi a salvo.',       20000, 20, 12, 20, 8,  5)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, detalle = excluded.detalle, precio = excluded.precio,
  plazas = excluded.plazas, animo = excluded.animo, descanso = excluded.descanso, botin = excluded.botin, orden = excluded.orden;

insert into public.mejoras (id, nombre, icono, detalle, precio, nivel, rapidez, maleta, defensa, orden) values
  ('ruedas',   'Neumáticos nuevos',  '🛞', 'Ruedas que agarran: viajes y expediciones un 8 % más cortos.',   250,  2, 0.08, 0, 0,  1),
  ('gps',      'Navegador',          '🧭', 'Nunca más te pierdes: otro 7 % menos de camino.',                350,  3, 0.07, 0, 0,  2),
  ('maletero', 'Portaequipajes',     '🧳', 'Tres huecos más en la maleta cuando viajas.',                    400,  3, 0,    3, 0,  3),
  ('motor',    'Motor trucado',      '🔧', 'El taller le saca todo lo que tiene: un 15 % más rápido.',       700,  5, 0.15, 0, 0,  4),
  ('blindaje', 'Chasis reforzado',   '🛡', 'Te cubre en las peleas: recibes un 10 % menos de daño.',         1100, 6, 0,    0, 10, 5),
  ('turbo',    'Turbo',              '🚀', 'Para quien ya lo tiene todo: otro 10 % menos de tiempo.',        2400, 8, 0.10, 0, 0,  6)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, detalle = excluded.detalle, precio = excluded.precio,
  nivel = excluded.nivel, rapidez = excluded.rapidez, maleta = excluded.maleta, defensa = excluded.defensa, orden = excluded.orden;

insert into public.armas (id, nombre, icono, tipo, bono, precio, nivel, fama, orden) values
  ('navaja',   'Navaja',              '🔪', 'arma',     8,  150,  3, 0,  1),
  ('bate',     'Bate de béisbol',     '🏏', 'arma',     15, 400,  4, 0,  2),
  ('cadena',   'Cadena',              '⛓', 'arma',     22, 900,  5, 10, 3),
  ('pistola',  'Pistola',             '🔫', 'arma',     35, 2500, 7, 30, 4),
  ('escopeta', 'Escopeta recortada',  '💥', 'arma',     50, 6000, 9, 50, 5),
  ('cuero',    'Chaqueta de cuero',   '🧥', 'armadura', 10, 300,  3, 0,  6),
  ('casco',    'Casco de moto',       '⛑', 'armadura', 18, 800,  5, 0,  7),
  ('chaleco',  'Chaleco antibalas',   '🦺', 'armadura', 30, 3000, 7, 20, 8)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, tipo = excluded.tipo, bono = excluded.bono,
  precio = excluded.precio, nivel = excluded.nivel, fama = excluded.fama, orden = excluded.orden;

insert into public.misiones (id, nombre, icono, accion, meta, premio, xp, orden) values
  ('currante',   'Haz 5 turnos de trabajo',         '💼', 'trabajar', 5, 60,  15, 1),
  ('recados',    'Completa 3 encargos',             '📦', 'encargo',  3, 50,  10, 2),
  ('explorador', 'Vuelve de 2 expediciones',        '🧭', 'explorar', 2, 80,  15, 3),
  ('gimnasio',   'Entrena 4 veces',                 '🏋', 'entrenar', 4, 50,  10, 4),
  ('viajante',   'Vende una maleta de mercancías',  '🧳', 'viaje',    1, 150, 20, 5),
  ('golpes',     'Da 2 golpes sin que te pillen',   '🕶', 'golpe',    2, 110, 15, 6),
  ('pelea',      'Gana una pelea',                  '🥊', 'pelea',    1, 100, 15, 7)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, accion = excluded.accion, meta = excluded.meta,
  premio = excluded.premio, xp = excluded.xp, orden = excluded.orden;

insert into public.destinos (id, nombre, icono, detalle, minutos, billete, nivel, orden) values
  ('sierra',   'Pueblo de la sierra', '⛰', 'Un autobús de línea y productos de la tierra.',          15,  20,  2, 1),
  ('costa',    'Ciudad de la costa',  '🏖', 'El tren de cercanías llega hasta la lonja.',             30,  50,  3, 2),
  ('capital',  'La capital',          '🏙', 'Tiendas de lujo a una hora en tren rápido.',             60,  120, 5, 3),
  ('ultramar', 'Puerto de ultramar',  '🚢', 'Un vuelo largo a un mercado que aquí no existe.',        120, 300, 7, 4)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, detalle = excluded.detalle, minutos = excluded.minutos,
  billete = excluded.billete, nivel = excluded.nivel, orden = excluded.orden;

insert into public.mercancias (id, nombre, icono, destino, compra, venta, orden) values
  ('queso',    'Queso curado',     '🧀', 'sierra',   30,  52,   1),
  ('miel',     'Miel de romero',   '🍯', 'sierra',   45,  72,   2),
  ('conserva', 'Conservas finas',  '🥫', 'costa',    60,  108,  3),
  ('perla',    'Perlas',           '🦪', 'costa',    150, 235,  4),
  ('perfume',  'Perfume',          '🧴', 'capital',  180, 300,  5),
  ('reloj',    'Relojes',          '⌚', 'capital',  300, 470,  6),
  ('especias', 'Especias',         '🌶', 'ultramar', 400, 690,  7),
  ('seda',     'Seda',             '🧵', 'ultramar', 700, 1130, 8)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, destino = excluded.destino,
  compra = excluded.compra, venta = excluded.venta, orden = excluded.orden;

insert into public.cursos (id, nombre, icono, efecto, minutos, coste, nivel, orden) values
  ('orientacion', 'Orientación y montaña', '🧭', 'Tus expediciones duran un 20 % menos.',                       60,  150,  2, 1),
  ('auxilios',    'Primeros auxilios',     '🩹', 'Pasas la mitad de tiempo en el hospital.',                    120, 300,  3, 2),
  ('defensa',     'Defensa personal',      '🥋', '+15 a fuerza, defensa, velocidad y destreza al terminar.',    180, 500,  3, 3),
  ('idiomas',     'Idiomas',               '🗣', 'En la maleta te caben 9 mercancías en vez de 6.',             240, 700,  4, 4),
  ('finanzas',    'Finanzas',              '📈', 'El banco te paga hasta 100 ¤ de interés al día y la bolsa no te cobra comisión.', 480, 1200, 5, 5)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, efecto = excluded.efecto, minutos = excluded.minutos,
  coste = excluded.coste, nivel = excluded.nivel, orden = excluded.orden;

insert into public.valores (id, nombre, icono, precio, orden) values
  ('cine',      'Estudios Ribera',        '🎬', 25,  1),
  ('astillero', 'Astilleros del Puerto',  '⚓', 40,  2),
  ('minera',    'Minera del Norte',       '⛏', 60,  3),
  ('electrica', 'Eléctrica Central',      '💡', 85,  4),
  ('banco',     'Banco de los Barrios',   '🏦', 120, 5)
on conflict (id) do update set nombre = excluded.nombre, icono = excluded.icono, orden = excluded.orden;

insert into public.medallas (id, nombre, icono, detalle, orden) values
  ('nivel5',     'Vecino veterano',    '⭐', 'Llega al nivel 5.',                              1),
  ('nivel10',    'Leyenda del barrio', '🌟', 'Llega al nivel 10.',                             2),
  ('rico',       'Acomodado',          '💶', 'Reúne 5000 ¤ entre el bolsillo y el banco.',     3),
  ('millonario', 'Potentado',          '💎', 'Reúne 50000 ¤ entre el bolsillo y el banco.',    4),
  ('alcalde',    'Vara de mando',      '🏛', 'Sé alcalde de un barrio.',                       5),
  ('tendero',    'Tendero',            '🏪', 'Abre tu propia tienda.',                         6),
  ('luchador',   'Luchador',           '🥊', 'Gana 10 peleas.',                                7),
  ('campeon',    'Campeón',            '🏆', 'Gana 50 peleas.',                                8),
  ('explorador', 'Coleccionista',      '📚', 'Completa una colección.',                        9),
  ('museo',      'Museo propio',       '🖼', 'Completa las seis colecciones.',                 10),
  ('unico',      'Pieza única',        '👑', 'Encuentra una pieza única.',                     11),
  ('viajero',    'Trotamundos',        '🧳', 'Vuelve de 5 viajes.',                            12),
  ('titulado',   'Titulado',           '🎓', 'Termina 3 cursos.',                              13),
  ('banda',      'De la banda',        '🤝', 'Forma parte de una banda.',                      14),
  ('inversor',   'Inversor',           '📈', 'Ten acciones de las cinco empresas a la vez.',   15),
  ('pleno',      'Pleno',              '🎰', 'Acierta un número en la ruleta.',                16)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, detalle = excluded.detalle, orden = excluded.orden;

insert into public.lugares (id, nombre, icono, detalle, minutos, energia, nivel, min_oro, max_oro, orden) values
  ('ribera',   'Orillas del río',         '🎣', 'Entre juncos y barcas varadas el río deja de todo.',            10, 10, 1, 3,  12,  1),
  ('casco',    'Casco antiguo',           '🏚', 'Desvanes, rastros y portales con un siglo de polvo.',           20, 14, 1, 5,  20,  2),
  ('poligono', 'Polígono abandonado',     '🏭', 'Naves cerradas hace décadas: chatarra, piezas y máquinas.',     30, 18, 2, 8,  30,  3),
  ('bosque',   'Bosque de las afueras',   '🌲', 'Senderos, cuevas y claros donde casi nadie llega.',             45, 22, 3, 10, 40,  4),
  ('tuneles',  'Túneles del metro viejo', '🚇', 'La línea que nunca se inauguró, a oscuras bajo la ciudad.',     60, 28, 4, 20, 70,  5),
  ('faro',     'Faro del acantilado',     '🗼', 'Una caminata larga hasta el faro apagado y sus calas.',         90, 35, 6, 40, 120, 6)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, detalle = excluded.detalle, minutos = excluded.minutos,
  energia = excluded.energia, nivel = excluded.nivel, min_oro = excluded.min_oro, max_oro = excluded.max_oro, orden = excluded.orden;

insert into public.colecciones (id, nombre, icono, premio, orden) values
  ('prensa',    'Hemeroteca',            '📰', 250, 1),
  ('monedas',   'Numismática',           '🪙', 300, 2),
  ('natural',   'Gabinete natural',      '🦋', 300, 3),
  ('industria', 'Museo industrial',      '⚙', 350, 4),
  ('subsuelo',  'Secretos del subsuelo', '🗝', 450, 5),
  ('mar',       'Recuerdos del mar',     '⚓', 500, 6),
  ('unicos',    'Piezas únicas',         '👑', 0,   7)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, premio = excluded.premio, orden = excluded.orden;

insert into public.hallazgos (id, nombre, icono, coleccion, rareza, lugar, valor, orden) values
  ('gaceta1898',  'La Gaceta, 1898: «Llega el tranvía»',          '📰', 'prensa', 1, 'casco',    8,  1),
  ('heraldo1923', 'El Heraldo, 1923: «Se inaugura el mercado»',   '📰', 'prensa', 1, 'casco',    8,  2),
  ('diario1947',  'Diario del Puerto, 1947: «La gran riada»',     '📰', 'prensa', 1, 'ribera',   8,  3),
  ('obrero1931',  'El Obrero, 1931: «Huelga en Las Fábricas»',    '📰', 'prensa', 2, 'poligono', 25, 4),
  ('noche1962',   'La Noche, 1962: «El metro que nunca abrió»',   '📰', 'prensa', 2, 'tuneles',  25, 5),
  ('numero1',     'Número 1 de La Gaceta, 1871',                  '🗞', 'prensa', 3, 'casco',    80, 6),
  ('peseta1869',  'Peseta de 1869',                               '🪙', 'monedas', 1, 'casco',   8,  1),
  ('fichacasino', 'Ficha del viejo casino',                       '🎰', 'monedas', 1, 'casco',   8,  2),
  ('realplata',   'Real de plata',                                '🪙', 'monedas', 1, 'ribera',  8,  3),
  ('tokenmetro',  'Ficha de metro sin estrenar',                  '🎟', 'monedas', 2, 'tuneles', 25, 4),
  ('romana',      'Moneda romana',                                '🏛', 'monedas', 2, 'ribera',  25, 5),
  ('doblon',      'Doblón de oro',                                '💰', 'monedas', 3, 'faro',    80, 6),
  ('pluma',       'Pluma de búho real',                           '🪶', 'natural', 1, 'bosque',  8,  1),
  ('trebol',      'Trébol de cuatro hojas',                       '🍀', 'natural', 1, 'bosque',  8,  2),
  ('caracola',    'Caracola gigante',                             '🐚', 'natural', 1, 'ribera',  8,  3),
  ('geoda',       'Geoda de cuarzo',                              '💎', 'natural', 2, 'bosque',  25, 4),
  ('amonites',    'Fósil de amonites',                            '🐌', 'natural', 2, 'faro',    25, 5),
  ('ambar',       'Ámbar con un insecto dentro',                  '🦋', 'natural', 3, 'bosque',  80, 6),
  ('engranaje',   'Engranaje de bronce',                          '⚙', 'industria', 1, 'poligono', 8,  1),
  ('bombilla',    'Bombilla de filamento',                        '💡', 'industria', 1, 'poligono', 8,  2),
  ('placa',       'Placa de la Fundición Central',                '🏷', 'industria', 1, 'poligono', 8,  3),
  ('manometro',   'Manómetro de caldera',                         '⏱', 'industria', 2, 'poligono', 25, 4),
  ('valvula',     'Válvula de radio',                             '📻', 'industria', 2, 'tuneles',  25, 5),
  ('plano',       'Plano de una locomotora',                      '📐', 'industria', 3, 'tuneles',  80, 6),
  ('llave',       'Llave oxidada sin cerradura',                  '🗝', 'subsuelo', 1, 'tuneles',  8,  1),
  ('billete1931', 'Billete de metro de 1931',                     '🎫', 'subsuelo', 1, 'tuneles',  8,  2),
  ('azulejo',     'Azulejo de una estación fantasma',             '🧱', 'subsuelo', 1, 'casco',    8,  3),
  ('farol',       'Farol de minero',                              '🏮', 'subsuelo', 2, 'tuneles',  25, 4),
  ('cartel',      'Cartel esmaltado «Andén 2»',                   '🪧', 'subsuelo', 2, 'poligono', 25, 5),
  ('mapatuneles', 'Mapa secreto de los túneles',                  '🗺', 'subsuelo', 3, 'tuneles',  80, 6),
  ('botella',     'Botella con un mensaje',                       '🍾', 'mar', 1, 'ribera', 8,  1),
  ('ancla',       'Ancla en miniatura',                           '⚓', 'mar', 1, 'faro',   8,  2),
  ('nudo',        'Tabla de nudos marineros',                     '🪢', 'mar', 1, 'faro',   8,  3),
  ('brujula',     'Brújula de latón',                             '🧭', 'mar', 2, 'faro',   25, 4),
  ('catalejo',    'Catalejo de capitán',                          '🔭', 'mar', 2, 'ribera', 25, 5),
  ('bitacora',    'Cuaderno de bitácora',                         '📓', 'mar', 3, 'faro',   80, 6),
  ('sirena',      'La Sirena de bronce',                          '🧜', 'unicos', 4, 'ribera',   0, 1),
  ('acta',        'Acta fundacional de la ciudad',                '📜', 'unicos', 4, 'casco',    0, 2),
  ('motor',       'Prototipo del primer motor',                   '🛞', 'unicos', 4, 'poligono', 0, 3),
  ('meteorito',   'Meteorito de las afueras',                     '☄', 'unicos', 4, 'bosque',   0, 4),
  ('maestra',     'Llave maestra de la ciudad',                   '🔑', 'unicos', 4, 'tuneles',  0, 5),
  ('farero',      'Diario del último farero',                     '📔', 'unicos', 4, 'faro',     0, 6)
on conflict (id) do update set
  nombre = excluded.nombre, icono = excluded.icono, coleccion = excluded.coleccion, rareza = excluded.rareza,
  lugar = excluded.lugar, valor = excluded.valor, orden = excluded.orden;

insert into public.prendas (id, ranura, nombre, precio) values
  ('gorra',     'gorro', 'Gorra',              40),
  ('sombrero',  'gorro', 'Sombrero',           80),
  ('casco',     'gorro', 'Casco',              90),
  ('corona',    'gorro', 'Corona',             600),
  ('sudadera',  'torso', 'Sudadera',           60),
  ('traje',     'torso', 'Traje',              150),
  ('cuero',     'torso', 'Chaqueta de cuero',  200),
  ('gafas',     'gafas', 'Gafas',              30),
  ('gafas_sol', 'gafas', 'Gafas de sol',       70),
  ('chimenea',  'casa',  'Chimenea',           60),
  ('valla',     'casa',  'Valla',              80),
  ('jardin',    'casa',  'Jardín con flores',  120),
  ('garaje',    'casa',  'Garaje',             400),
  ('piscina',   'casa',  'Piscina',            700)
on conflict (id) do update set
  ranura = excluded.ranura, nombre = excluded.nombre, precio = excluded.precio;

-- Personalización especial: se paga con oro
insert into public.prendas (id, ranura, nombre, precio, oro) values
  ('tupe',       'pelo',    'Tupé',               0, 15),
  ('mono',       'pelo',    'Moño',               0, 15),
  ('punta',      'pelo',    'Pelo de punta',      0, 20),
  ('melena',     'pelo',    'Melena larga',       0, 25),
  ('orejas',     'gorro',   'Orejas de gato',     0, 25),
  ('chistera',   'gorro',   'Chistera',           0, 30),
  ('halo',       'gorro',   'Halo',               0, 50),
  ('kimono',     'torso',   'Kimono',             0, 35),
  ('superheroe', 'torso',   'Traje de superhéroe', 0, 40),
  ('armadura',   'torso',   'Armadura',           0, 60),
  ('monoculo',   'gafas',   'Monóculo',           0, 20),
  ('visor',      'gafas',   'Visor futurista',    0, 25),
  ('capa',       'espalda', 'Capa',               0, 30),
  ('cohete',     'espalda', 'Mochila cohete',     0, 60),
  ('alas',       'espalda', 'Alas',               0, 80),
  ('perro',      'mascota', 'Perro',              0, 50),
  ('gato',       'mascota', 'Gato',               0, 50),
  ('dragon',     'mascota', 'Dragón',             0, 90),
  ('neon',       'efecto',  'Contorno de neón',   0, 80),
  ('aura',       'efecto',  'Aura dorada',        0, 100)
on conflict (id) do update set
  ranura = excluded.ranura, nombre = excluded.nombre, precio = excluded.precio, oro = excluded.oro;

insert into public.mercado (recurso, base, stock) values
  ('alimentos', 4, 100), ('materiales', 8, 100), ('bienes', 20, 100)
on conflict (recurso) do nothing;

-- Las "empresas" de la primera versión pasan a ser granja, fábrica o taller
alter table public.edificios drop constraint if exists edificios_tipo_check;
update public.edificios e set
  tipo   = case b.especialidad when 'alimentos' then 'granja' when 'materiales' then 'fabrica' else 'taller' end,
  nombre = case b.especialidad when 'alimentos' then 'Granja' when 'materiales' then 'Fábrica' else 'Taller' end
           || ' ' || split_part(e.nombre, ' ', 2),
  puesto = case b.especialidad when 'alimentos' then 'Agricultor' when 'materiales' then 'Operario' else 'Artesano' end
from public.barrios b
where b.id = e.barrio and e.tipo = 'empresa';
alter table public.edificios add constraint edificios_tipo_check check (tipo in
  ('vivienda', 'tienda', 'bar', 'cine', 'gimnasio', 'granja', 'fabrica', 'taller', 'oficina',
   'parque', 'escuela', 'biblioteca', 'clinica', 'mina', 'planta', 'montaje'));

-- Cada barrio empieza con viviendas, una tienda, un lugar de trabajo y un parque
insert into public.edificios (barrio, tipo, nombre, capacidad, alquiler)
  select b.id, 'vivienda', 'Bloque 1', 6, 20 from public.barrios b   -- (en un jugador se amplía más abajo)
  where not exists (select 1 from public.edificios e where e.barrio = b.id and e.tipo = 'vivienda');
insert into public.edificios (barrio, tipo, nombre)
  select b.id, 'tienda', 'Mercado 1' from public.barrios b
  where not exists (select 1 from public.edificios e where e.barrio = b.id and e.tipo = 'tienda');
insert into public.edificios (barrio, tipo, nombre, puesto, salario, plazas)
  select b.id,
         case b.especialidad when 'alimentos' then 'granja' when 'materiales' then 'fabrica' else 'taller' end,
         case b.especialidad when 'alimentos' then 'Granja 1' when 'materiales' then 'Fábrica 1' else 'Taller 1' end,
         case b.especialidad when 'alimentos' then 'Agricultor' when 'materiales' then 'Operario' else 'Artesano' end,
         case b.especialidad when 'alimentos' then 35 when 'materiales' then 40 else 45 end, 5
  from public.barrios b
  where not exists (select 1 from public.edificios e
                    where e.barrio = b.id and e.tipo in ('granja', 'fabrica', 'taller', 'oficina'));
insert into public.edificios (barrio, tipo, nombre)
  select b.id, 'parque', 'Parque 1' from public.barrios b
  where not exists (select 1 from public.edificios e where e.barrio = b.id and e.tipo = 'parque');

-- =====================================================================
-- Funciones internas (no accesibles desde la web)
-- =====================================================================
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

-- Catálogo de edificios: zona, coste de construcción (fondos + materiales) y
-- el puesto de trabajo que ofrece cada uno (salario base, plazas y nivel mínimo).
create or replace function privado.tipos()
returns table (tipo text, zona text, nombre text, coste int, mat int,
               puesto text, salario int, plazas int, nivel int)
language sql immutable set search_path = ''
as $$
  values
    ('tienda',     'comercial',   'Mercado',    400, 10, 'Dependiente',    30, 3, 1),
    ('bar',        'comercial',   'Bar',        350, 10, 'Camarero',       32, 3, 1),
    ('cine',       'comercial',   'Cine',       550, 14, 'Taquillero',     36, 2, 1),
    ('gimnasio',   'comercial',   'Gimnasio',   500, 12, 'Monitor',        44, 2, 2),
    ('granja',     'industrial',  'Granja',     400, 8,  'Agricultor',     35, 5, 1),
    ('fabrica',    'industrial',  'Fábrica',    500, 10, 'Operario',       40, 5, 1),
    ('taller',     'industrial',  'Taller',     500, 12, 'Artesano',       45, 5, 1),
    ('oficina',    'industrial',  'Oficina',    800, 20, 'Administrativo', 70, 5, 3),
    ('mina',       'industrial',  'Mina',       600, 15, 'Minero',         48, 4, 1),
    ('planta',     'industrial',  'Planta',     700, 18, 'Técnico',        54, 4, 2),
    ('montaje',    'industrial',  'Montaje',    900, 22, 'Montador',       60, 4, 3),
    ('parque',     'verde',       'Parque',     200, 5,  'Jardinero',      28, 2, 1),
    ('escuela',    'verde',       'Escuela',    600, 15, 'Profesor',       62, 2, 4),
    ('biblioteca', 'verde',       'Biblioteca', 450, 12, 'Bibliotecario',  46, 2, 2),
    ('clinica',    'verde',       'Clínica',    900, 22, 'Médico',         88, 2, 5),
    ('vivienda',   'residencial', 'Bloque',     300, 10, null,             null, null, 1)
$$;

-- Zona del barrio a la que pertenece cada tipo de edificio
create or replace function privado.zona(p_tipo text)
returns text language sql immutable set search_path = ''
as $$ select t.zona from privado.tipos() t where t.tipo = p_tipo $$;

-- Solares de cada zona
create or replace function privado.solares(p_zona text)
returns int language sql immutable set search_path = ''
as $$ select case p_zona when 'residencial' then 4 when 'comercial' then 6
                         when 'industrial' then 7 when 'verde' then 4 end $$;

-- Energía máxima: 100 con casa, 60 sin ella, más la forma física (gimnasio)
create or replace function privado.energia_max(p_con_casa boolean, p_forma int)
returns int language sql immutable set search_path = ''
as $$ select case when p_con_casa then 100 else 60 end + coalesce(p_forma, 0) $$;

-- Energía máxima de un jugador, contando las reformas de su casa (+5 por nivel)
create or replace function privado.emax(j public.jugadores)
returns int language sql stable set search_path = ''
as $$ select privado.energia_max(j.casa is not null, j.forma)
           + case when j.casa is not null then 5 * coalesce(j.casa_nivel, 0) else 0 end
           + case when j.pareja is not null then 5 else 0 end
           + case when j.animal = 'caballo' and j.animal_ts > now() - interval '48 hours' then 6 else 0 end $$;

-- Yacimiento de cada barrio: su mina saca el doble de ese mineral
create or replace function privado.yacimiento(p_barrio int)
returns text language sql immutable set search_path = ''
as $$ select (array['hierro', 'cobre', 'silicio'])[1 + (((p_barrio % 3) + 3) % 3)] $$;

-- Cuántas unidades de un artículo lleva un jugador
create or replace function privado.tiene(p_jugador uuid, p_articulo text)
returns int language sql stable security definer set search_path = ''
as $$ select coalesce((select cantidad from public.inventario
                        where jugador = p_jugador and articulo = p_articulo), 0) $$;

-- Sumar (o restar, con cantidad negativa) artículos al inventario
create or replace function privado.dar(p_jugador uuid, p_articulo text, p_n int)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.inventario (jugador, articulo, cantidad) values (p_jugador, p_articulo, greatest(p_n, 0))
  on conflict (jugador, articulo) do update set cantidad = public.inventario.cantidad + p_n;
  delete from public.inventario where jugador = p_jugador and articulo = p_articulo and cantidad = 0;
end $$;

-- Si el jugador ya no tiene el vehículo que lleva puesto (lo vendió), se baja de él
create or replace function privado.revisar_vehiculo(p_jugador uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.jugadores j
     set aspecto = j.aspecto - 'vehiculo'
   where j.id = p_jugador
     and coalesce(j.aspecto ->> 'vehiculo', '') <> ''
     and privado.tiene(j.id, j.aspecto ->> 'vehiculo') < 1;
end $$;

-- Cuánto dura un trayecto según el vehículo que lleves puesto y sus mejoras:
-- a pie 1; bicicleta 0,9; patinete 0,85; coche 0,7; cada mejora resta lo suyo
-- (nunca menos de 0,4). Sin vehículo las mejoras no cuentan.
create or replace function privado.rapidez(j public.jugadores)
returns numeric language sql stable security definer set search_path = ''
as $$
  select case when coalesce(j.aspecto ->> 'vehiculo', '') = '' then 1
    else greatest(0.4,
      case j.aspecto ->> 'vehiculo' when 'coche' then 0.7 when 'patinete' then 0.85 else 0.9 end
      - coalesce((select sum(m.rapidez) from public.mejoras m where m.id = any (j.tuning)), 0)
      - case when j.oficio = 'mecanico' then 0.05 else 0 end) end
$$;

-- Huecos de la maleta: 6, más 3 con el título de idiomas, más el portaequipajes
create or replace function privado.cabe(j public.jugadores)
returns int language sql stable security definer set search_path = ''
as $$
  select 6 + case when 'idiomas' = any (j.titulos) then 3 else 0 end
    + case when coalesce(j.aspecto ->> 'vehiculo', '') = '' then 0
      else coalesce((select sum(m.maleta) from public.mejoras m where m.id = any (j.tuning)), 0)::int end
$$;

-- % de daño que suma el arma equipada
create or replace function privado.ataque(j public.jugadores)
returns numeric language sql stable security definer set search_path = ''
as $$ select 1 + coalesce((select a.bono from public.armas a where a.id = j.arma), 0) / 100.0 $$;

-- Parte del daño que llega tras la protección equipada y el chasis reforzado (como mucho quita la mitad)
create or replace function privado.proteccion(j public.jugadores)
returns numeric language sql stable security definer set search_path = ''
as $$
  select 1 - least(50,
      coalesce((select a.bono from public.armas a where a.id = j.armadura), 0)
      + case when j.animal = 'perro' and j.animal_ts > now() - interval '48 hours' then 8 else 0 end
      + case when coalesce(j.aspecto ->> 'vehiculo', '') = '' then 0
        else coalesce((select sum(m.defensa) from public.mejoras m where m.id = any (j.tuning)), 0) end) / 100.0
$$;

-- Evento de ciudad: tres veces al día (12, 18 y 21 h en hora universal) hay dos horas de ventaja para todos.
--   furgon: los golpes dan un 50 % más      feria: los sueldos suben un 30 %
--   rebajas: armas y mejoras un 20 % más baratas      entrenador: cada sesión de gimnasio da un punto más
create or replace function privado.evento_ciudad()
returns text language sql stable set search_path = ''
as $$
  select case when s.slot is null then null
    else (array['furgon', 'feria', 'rebajas', 'entrenador'])[1 + ((extract(doy from s.t)::int * 3 + s.slot) % 4)] end
  from (select x.t, case when extract(hour from x.t)::int in (12, 13) then 0 when extract(hour from x.t)::int in (18, 19) then 1
                         when extract(hour from x.t)::int in (21, 22) then 2 end as slot
          from (select now() at time zone 'utc' as t) x) s
$$;

create or replace function privado.semana()
returns text language sql stable set search_path = ''
as $$ select to_char((now() at time zone 'utc')::date, 'IYYY-"S"IW') $$;

-- Apuntar un avance en las misiones de hoy (el contador se pone a cero cada día)
create or replace function privado.avanza(p_jugador uuid, p_accion text, p_n int default 1)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  t jsonb;
begin
  select tareas into t from public.jugadores where id = p_jugador;
  if t is null or t ->> 'dia' is distinct from current_date::text then
    t := jsonb_build_object('dia', current_date::text, 'cobradas', '[]'::jsonb);
  end if;
  t := jsonb_set(t, array[p_accion], to_jsonb(coalesce((t ->> p_accion)::int, 0) + p_n));
  update public.jugadores set tareas = t where id = p_jugador;
  -- Cada cosa que haces suma un punto a tu barrio en el concurso de la semana
  update public.barrios b set puntos = b.puntos + p_n from public.jugadores x where x.id = p_jugador and b.id = x.barrio;
end $$;

-- Temporadas: cada tres semanas (tres días en un jugador) se premia a quien más experiencia ha ganado
create or replace function privado.temporadas()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  t       public.temporadas;
  r       record;
  i       int := 0;
  v_podio jsonb := '[]'::jsonb;
  v_plazo interval := case when to_regnamespace('solo') is null then interval '21 days' else interval '3 days' end;
begin
  if exists (select 1 from public.temporadas where not cerrada and fin > now()) then return; end if;
  select * into t from public.temporadas where not cerrada order by n desc limit 1 for update;
  if not found then
    if exists (select 1 from public.temporadas) then return; end if;
    insert into public.temporadas (n, fin) values (1, now() + v_plazo) on conflict do nothing;
    update public.jugadores set temp_xp0 = xp where temp_xp0 <> xp;
    return;
  end if;
  for r in select x.id, x.nombre, x.barrio, x.xp - x.temp_xp0 as p from public.jugadores x
            where x.xp - x.temp_xp0 > 0 order by p desc, x.id limit 3 loop
    i := i + 1;
    update public.jugadores
       set dinero = dinero + (array[3000, 1500, 750])[i],
           trofeos = trofeos || ((array['🥇 Campeón', '🥈 Subcampeón', '🥉 Tercer puesto'])[i] || ' de la temporada ' || t.n)
     where id = r.id;
    v_podio := v_podio || jsonb_build_object('nombre', r.nombre, 'puntos', r.p);
    insert into public.registro (barrio, texto) values (r.barrio,
      '🏆 Temporada ' || t.n || ': ' || r.nombre || ' queda ' || (array['primero', 'segundo', 'tercero'])[i] || ' y gana ' || (array[3000, 1500, 750])[i] || ' ¤.');
  end loop;
  update public.temporadas set cerrada = true, podio = v_podio where n = t.n;
  insert into public.temporadas (n, fin) values (t.n + 1, now() + v_plazo);
  update public.jugadores set temp_xp0 = xp where temp_xp0 <> xp;
end $$;

-- Subastas que han terminado: la pieza va al mejor postor y el vendedor cobra (menos un 5 % de comisión)
create or replace function privado.cerrar_subastas()
returns void
language plpgsql security definer set search_path = ''
as $$
declare s public.subastas;
begin
  if not exists (select 1 from public.subastas where not cerrada and fin <= now()) then return; end if;
  for s in select * from public.subastas where not cerrada and fin <= now() for update loop
    insert into public.hallados (jugador, hallazgo) values (coalesce(s.pujador, s.vendedor), s.hallazgo)
      on conflict (jugador, hallazgo) do update set cantidad = public.hallados.cantidad + 1;
    if s.pujador is not null then
      update public.jugadores set dinero = dinero + s.puja - s.puja / 20 where id = s.vendedor;
      insert into public.registro (barrio, texto)
        select x.barrio, '🔨 ' || x.nombre || ' se lleva en subasta «' || h.nombre || '» por ' || s.puja || ' ¤.'
          from public.jugadores x, public.hallazgos h where x.id = s.pujador and h.id = s.hallazgo;
    end if;
    update public.subastas set cerrada = true where id = s.id;
  end loop;
end $$;

-- Concurso de barrios: al cambiar la semana gana el barrio con más puntos
create or replace function privado.cerrar_semana()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  g record;
  v_sem text := privado.semana();
begin
  if not exists (select 1 from public.barrios where puntos_sem is distinct from v_sem) then return; end if;
  select b.id, b.nombre, b.puntos, b.puntos_sem into g from public.barrios b
   where b.puntos_sem is not null and b.puntos > 0 order by b.puntos desc, b.id limit 1;
  if found then
    update public.jugadores set dinero = dinero + 150 where barrio = g.id;
    update public.barrios set fondos = fondos + 1000 where id = g.id;
    insert into public.semanas (semana, ganador, puntos) values (g.puntos_sem, g.id, g.puntos) on conflict do nothing;
    insert into public.registro (barrio, texto)
      select b.id, '🏅 ' || g.nombre || ' gana el concurso de barrios de la semana con ' || g.puntos || ' puntos: 150 ¤ para cada vecino.' from public.barrios b;
  end if;
  update public.barrios set puntos = 0, puntos_sem = v_sem where puntos_sem is distinct from v_sem;
end $$;

-- En la cárcel no se puede trabajar, hacer encargos ni dar golpes
create or replace function privado.libre(j public.jugadores)
returns void
language plpgsql set search_path = ''
as $$
begin
  if j.carcel_hasta is not null and j.carcel_hasta > now() then
    raise exception 'Estás en la cárcel: te quedan % min. Espera o paga la fianza.',
      ceil(extract(epoch from (j.carcel_hasta - now())) / 60);
  end if;
  if j.hospital_hasta is not null and j.hospital_hasta > now() then
    raise exception 'Estás en el hospital: te quedan % min. Espera o paga el alta.',
      ceil(extract(epoch from (j.hospital_hasta - now())) / 60);
  end if;
  if j.viaje_destino is not null then
    raise exception 'Estás de viaje: eso tendrá que esperar a que vuelvas a la ciudad.';
  end if;
end $$;

-- ---------- Bolsa, guerras y medallas: cosas que avanzan solas ----------
-- Las acciones se mueven una vez por hora (un paseo aleatorio de ±6 %)
create or replace function privado.mover_bolsa()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v public.valores;
  n int;
begin
  if not exists (select 1 from public.valores where ts <= now() - interval '1 hour') then return; end if;
  for v in select * from public.valores where ts <= now() - interval '1 hour' for update loop
    n := least(24, floor(extract(epoch from (now() - v.ts)) / 3600)::int);
    for i in 1 .. n loop
      v.historial := (v.historial || v.precio)[greatest(1, coalesce(array_length(v.historial, 1), 0) - 22):];
      v.precio := greatest(5, least(5000, round(v.precio * (1 + (random() - 0.495) * 0.12))::int));
    end loop;
    update public.valores set precio = v.precio, historial = v.historial,
           ts = case when n >= 24 then now() else v.ts + n * interval '1 hour' end
     where id = v.id;
  end loop;
end $$;

-- Al acabar una guerra gana la banda con más puntos: +10 de respeto y el
-- 20 % de los fondos de la perdedora
create or replace function privado.cerrar_guerras()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  g      public.guerras;
  v_gana uuid;
  v_pier uuid;
  v_bot  int;
  v_ng   text;
  v_np   text;
begin
  if not exists (select 1 from public.guerras where not cerrada and fin <= now()) then return; end if;
  for g in select * from public.guerras where not cerrada and fin <= now() for update loop
    v_gana := case when g.puntos_a > g.puntos_d then g.atacante when g.puntos_d > g.puntos_a then g.defensora end;
    if v_gana is not null then
      v_pier := case when v_gana = g.atacante then g.defensora else g.atacante end;
      select k.fondos * coalesce((select s.botin from public.sedes s where s.id = k.sede), 20) / 100, k.nombre
        into v_bot, v_np from public.bandas k where k.id = v_pier;
      update public.bandas set fondos = fondos - v_bot where id = v_pier;
      update public.bandas set fondos = fondos + v_bot, respeto = respeto + 10 where id = v_gana returning nombre into v_ng;
      insert into public.registro (barrio, texto)
        select x.barrio, '⚔ «' || v_ng || '» gana la guerra a «' || v_np || '» (' || greatest(g.puntos_a, g.puntos_d) || ' a '
               || least(g.puntos_a, g.puntos_d) || ') y se lleva ' || v_bot || ' ¤.'
          from public.bandas k join public.jugadores x on x.id = k.jefe where k.id in (v_gana, v_pier);
    end if;
    update public.guerras set cerrada = true, ganadora = v_gana where id = g.id;
  end loop;
end $$;

-- Medallas que el jugador se ha ganado ya (las que tenía no se pierden)
create or replace function privado.medallas(j public.jugadores)
returns text[]
language plpgsql security definer set search_path = ''
as $$
declare
  v_tiene text[] := j.medallas;
  v_nueva text;
  v_pat   int := j.dinero + j.banco;
  v_niv   int := privado.nivel(j.xp);
begin
  for v_nueva in
    select m.id from public.medallas m
     where m.id <> all (v_tiene) and case m.id
       when 'nivel5'     then v_niv >= 5
       when 'nivel10'    then v_niv >= 10
       when 'rico'       then v_pat >= 5000
       when 'millonario' then v_pat >= 50000
       when 'alcalde'    then exists (select 1 from public.barrios where alcalde = j.id)
       when 'tendero'    then exists (select 1 from public.tiendas where dueno = j.id)
       when 'luchador'   then j.victorias >= 10
       when 'campeon'    then j.victorias >= 50
       when 'explorador' then coalesce(array_length(j.completas, 1), 0) >= 1
       when 'museo'      then coalesce(array_length(j.completas, 1), 0) >= 6
       when 'unico'      then exists (select 1 from public.hallados y join public.hallazgos x on x.id = y.hallazgo
                                       where y.jugador = j.id and x.rareza = 4)
       when 'viajero'    then j.viajes >= 5
       when 'titulado'   then coalesce(array_length(j.titulos, 1), 0) >= 3
       when 'banda'      then j.banda is not null
       when 'inversor'   then (select count(*) from public.cartera where jugador = j.id) >= (select count(*) from public.valores)
       else false end
     order by m.orden
  loop
    v_tiene := v_tiene || v_nueva;
    insert into public.registro (barrio, texto)
      select j.barrio, '🎖 ' || j.nombre || ' gana la medalla «' || m.nombre || '».' from public.medallas m where m.id = v_nueva;
  end loop;
  return v_tiene;
end $$;

-- En el modo de un jugador la ciudad llega a tener 1000 vecinos simulados:
-- allí cada bloque tiene cuatro veces más pisos y cada edificio cuatro veces
-- más puestos de trabajo.
create or replace function privado.escala()
returns int language sql stable set search_path = ''
as $$ select case when to_regnamespace('solo') is null then 1 else 4 end $$;

-- Los edificios de servicios de versiones anteriores también dan trabajo
update public.edificios e
   set puesto = t.puesto, salario = t.salario, plazas = t.plazas
  from privado.tipos() t
 where t.tipo = e.tipo and t.puesto is not null and e.puesto is null;
update public.edificios e set plazas = t.plazas * privado.escala()
  from privado.tipos() t
 where t.tipo = e.tipo and t.puesto is not null and e.plazas is distinct from t.plazas * privado.escala();
update public.edificios set capacidad = 6 * privado.escala()
 where tipo = 'vivienda' and capacidad is distinct from 6 * privado.escala();

create or replace function privado.nivel(p_xp int)
returns int language sql immutable set search_path = ''
as $$ select least(10, 1 + p_xp / 100) $$;

-- Evento del día: cada día (hora UTC) un barrio distinto tiene una ventaja.
--   fiesta: salarios +50 %     mercadillo: precios de tienda -30 %
--   cosecha: producción x2     feria: el ocio da el doble de felicidad
create or replace function privado.evento(out barrio int, out tipo text)
language sql stable set search_path = ''
as $$
  select ((d * 7) % 12)::int, (array['fiesta', 'mercadillo', 'cosecha', 'feria'])[(d % 4) + 1]
  from (select ((now() at time zone 'utc')::date - date '2026-01-01') as d) x
$$;

-- ---------- Elecciones ----------
-- Cada cuánto se vota (en el modo de un jugador, que no tiene semanas por delante, cada día)
create or replace function privado.plazo_eleccion()
returns interval language sql stable set search_path = ''
as $$
  select case when to_regnamespace('solo') is null then interval '7 days' else interval '1 day' end;
$$;

update public.barrios set eleccion_fin = now() + privado.plazo_eleccion() where eleccion_fin is null;

-- Si ha llegado el día, cuenta los votos del barrio y nombra alcalde.
--  · Gana el candidato con más votos (hace falta al menos uno). En caso de
--    empate sigue el alcalde actual si está entre los empatados y, si no,
--    gana quien se presentó antes.
--  · Si nadie recibe votos, el alcalde sigue... salvo que lleve más de
--    7 días sin aparecer: entonces le releva el vecino activo con más nivel.
create or replace function privado.escrutinio(p_barrio int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  b       public.barrios;
  v_gan   uuid;
  v_votos int;
  v_total int;
  v_nom   text;
  v_visto timestamptz;
begin
  if not exists (select 1 from public.barrios
                  where id = p_barrio and (eleccion_fin is null or eleccion_fin <= now())) then
    return;
  end if;
  select * into b from public.barrios where id = p_barrio for update;
  if b.eleccion_fin is null then
    update public.barrios set eleccion_fin = now() + privado.plazo_eleccion() where id = p_barrio;
    return;
  end if;
  if b.eleccion_fin > now() then return; end if;

  -- Solo cuentan los candidatos y los votantes que siguen viviendo aquí
  delete from public.candidatos c
   where c.barrio = p_barrio
     and not exists (select 1 from public.jugadores x where x.id = c.jugador and x.barrio = p_barrio);
  delete from public.votos v
   where v.barrio = p_barrio
     and (not exists (select 1 from public.jugadores x where x.id = v.votante and x.barrio = p_barrio)
       or not exists (select 1 from public.candidatos c where c.jugador = v.candidato and c.barrio = p_barrio));

  select count(*) into v_total from public.votos where barrio = p_barrio;
  select c.jugador, count(v.votante) into v_gan, v_votos
    from public.candidatos c
    left join public.votos v on v.candidato = c.jugador
   where c.barrio = p_barrio
   group by c.jugador, c.creado
   order by count(v.votante) desc, (c.jugador is not distinct from b.alcalde) desc, c.creado
   limit 1;

  if v_gan is not null and v_votos > 0 then
    select nombre into v_nom from public.jugadores where id = v_gan;
    if v_gan is distinct from b.alcalde then
      update public.barrios set alcalde = v_gan where id = p_barrio;
      insert into public.registro (barrio, texto) values (p_barrio,
        '🗳 Elecciones: ' || v_nom || ' gana con ' || v_votos || ' de ' || v_total || ' votos y es el nuevo alcalde.');
    else
      insert into public.registro (barrio, texto) values (p_barrio,
        '🗳 Elecciones: ' || v_nom || ' revalida la alcaldía con ' || v_votos || ' de ' || v_total || ' votos.');
    end if;
  else
    select visto into v_visto from public.jugadores where id = b.alcalde;
    if b.alcalde is null or v_visto < now() - interval '7 days' then
      select x.id, x.nombre into v_gan, v_nom from public.jugadores x
       where x.barrio = p_barrio and x.id is distinct from b.alcalde
         and x.visto > now() - interval '3 days'
       order by x.xp desc, x.visto desc, x.id limit 1;
      if v_gan is not null then
        update public.barrios set alcalde = v_gan where id = p_barrio;
        insert into public.registro (barrio, texto) values (p_barrio,
          '🗳 El alcalde lleva días sin aparecer: ' || v_nom || ' asume la alcaldía.');
      end if;
    elsif exists (select 1 from public.candidatos where barrio = p_barrio) then
      insert into public.registro (barrio, texto) values (p_barrio,
        '🗳 Elecciones sin votos: el alcalde continúa.');
    end if;
  end if;

  delete from public.votos where barrio = p_barrio;
  delete from public.candidatos where barrio = p_barrio;
  update public.barrios set eleccion_fin = now() + privado.plazo_eleccion() where id = p_barrio;
end $$;

-- Devuelve el jugador que hace la petición, ya puesto al día: alquileres,
-- energía, felicidad e intereses del banco según el tiempo transcurrido.
create or replace function privado.jugador_actual()
returns public.jugadores
language plpgsql security definer set search_path = ''
as $$
declare
  j     public.jugadores;
  v_alq int;
  v_nom text;
  v_max int;
  v_pts int;
  r_p   record;
  v_c   int;
  v_c2  int;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.';
  end if;
  select * into j from public.jugadores where id = auth.uid() for update;
  if not found then
    raise exception 'Todavía no tienes personaje.';
  end if;

  -- Alquiler: se cobra por cada día real transcurrido
  while j.casa is not null and now() - j.alquiler_ts >= interval '1 day' loop
    select e.alquiler, e.nombre into v_alq, v_nom from public.edificios e where e.id = j.casa;
    j.alquiler_ts := j.alquiler_ts + interval '1 day';
    if j.dinero >= v_alq then
      j.dinero := j.dinero - v_alq;
      update public.barrios set fondos = fondos + v_alq where id = j.barrio;
    else
      j.casa := null;
      insert into public.registro (barrio, texto)
        values (j.barrio, j.nombre || ' ha sido desahuciado de ' || v_nom || ' por impago.');
    end if;
  end loop;

  -- Energía: 1 punto cada 30 segundos, hasta el máximo
  v_max := privado.emax(j);
  v_pts := floor(extract(epoch from (now() - j.energia_ts)) / 30);
  if v_pts > 0 then
    j.energia := least(v_max, j.energia + v_pts);
    j.energia_ts := j.energia_ts + v_pts * interval '30 seconds';
  end if;
  if j.energia >= v_max then
    j.energia := v_max;
    j.energia_ts := now();
  end if;

  -- Felicidad: baja 1 punto cada 15 minutos
  v_pts := floor(extract(epoch from (now() - j.felicidad_ts)) / 900);
  if v_pts > 0 then
    j.felicidad := greatest(0, j.felicidad - v_pts);
    j.felicidad_ts := j.felicidad_ts + v_pts * interval '15 minutes';
  end if;

  -- Banco: 2 % de interés al día, con un máximo de 50 por día
  if j.banco <= 0 then
    j.banco_ts := now();
  else
    while now() - j.banco_ts >= interval '1 day' loop
      j.banco := j.banco + least(case when 'finanzas' = any (j.titulos) then 100 else 50 end, j.banco * 2 / 100);
      j.banco_ts := j.banco_ts + interval '1 day';
    end loop;
  end if;

  -- Viajes: al terminar la vuelta, ya está en casa
  if j.viaje_fase = 'vuelta' and j.viaje_hasta <= now() then
    j.viaje_destino := null; j.viaje_fase := null; j.viaje_hasta := null;
    j.viajes := j.viajes + 1;
  end if;

  -- Estudios: el curso termina solo y deja su título
  if j.curso is not null and j.curso_fin <= now() then
    if j.curso <> all (j.titulos) then
      j.titulos := j.titulos || j.curso;
      if j.curso = 'defensa' then
        j.fuerza := j.fuerza + 15; j.defensa := j.defensa + 15;
        j.velocidad := j.velocidad + 15; j.destreza := j.destreza + 15;
      end if;
      insert into public.registro (barrio, texto)
        select j.barrio, '🎓 ' || j.nombre || ' termina el curso de ' || c.nombre || '.' from public.cursos c where c.id = j.curso;
    end if;
    j.curso := null; j.curso_fin := null;
  end if;

  -- Préstamos vencidos: se cobra lo que haya (en mano y en el banco); si no llega, queda como moroso
  for r_p in select * from public.prestamos p where p.a = j.id and p.estado in ('activo', 'moroso') and p.vence <= now() for update loop
    v_c := least(r_p.devolver, j.dinero); j.dinero := j.dinero - v_c;
    v_c2 := least(r_p.devolver - v_c, j.banco); j.banco := j.banco - v_c2;
    if v_c + v_c2 > 0 then update public.jugadores set dinero = dinero + v_c + v_c2 where id = r_p.de; end if;
    update public.prestamos set devolver = devolver - v_c - v_c2,
           estado = case when devolver - v_c - v_c2 <= 0 then 'pagado' else 'moroso' end where id = r_p.id;
    if r_p.estado = 'activo' and r_p.devolver - v_c - v_c2 > 0 then
      insert into public.registro (barrio, texto)
        select j.barrio, '📉 ' || j.nombre || ' no ha devuelto a tiempo un préstamo de ' || x.nombre || ': queda como moroso.' from public.jugadores x where x.id = r_p.de;
    end if;
  end loop;

  -- Invitaciones: cuando el invitado llega a nivel 3, quien le invitó cobra 200 ¤
  if j.invitado_por is not null and not j.invita_pagado and privado.nivel(j.xp) >= 3 then
    update public.jugadores set dinero = dinero + 200, invitados = invitados + 1 where id = j.invitado_por;
    update public.jugadores set invita_pagado = true where id = j.id;
    insert into public.registro (barrio, texto)
      select x.barrio, '🤝 ' || x.nombre || ' cobra 200 ¤ por traer a ' || j.nombre || ' a la ciudad.'
        from public.jugadores x where x.id = j.invitado_por;
  end if;

  -- Padrinos: cuando el ahijado llega a nivel 6, se gradúa y su padrino cobra 400 ¤
  if j.padrino is not null and not j.padrino_pagado and privado.nivel(j.xp) >= 6 then
    update public.jugadores set dinero = dinero + 400 where id = j.padrino;
    update public.jugadores set padrino_pagado = true where id = j.id;
    insert into public.registro (barrio, texto)
      select x.barrio, '🎓 ' || j.nombre || ' ya se vale solo: su padrino ' || x.nombre || ' cobra 400 ¤ por enseñarle.'
        from public.jugadores x where x.id = j.padrino;
  end if;

  j.medallas := privado.medallas(j);
  update public.jugadores
     set dinero = j.dinero, energia = j.energia, energia_ts = j.energia_ts,
         casa = j.casa, alquiler_ts = j.alquiler_ts,
         felicidad = j.felicidad, felicidad_ts = j.felicidad_ts,
         banco = j.banco, banco_ts = j.banco_ts, visto = now(),
         viaje_destino = j.viaje_destino, viaje_fase = j.viaje_fase, viaje_hasta = j.viaje_hasta, viajes = j.viajes,
         curso = j.curso, curso_fin = j.curso_fin, titulos = j.titulos, medallas = j.medallas,
         fuerza = j.fuerza, defensa = j.defensa, velocidad = j.velocidad, destreza = j.destreza
   where id = j.id;
  perform privado.mover_bolsa();
  perform privado.cerrar_guerras();
  perform privado.temporadas();
  perform privado.cerrar_subastas();
  perform privado.cerrar_semana();
  perform privado.escrutinio(j.barrio);
  return j;
end $$;

-- =====================================================================
-- Acciones del juego (lo único que la web puede ejecutar)
-- =====================================================================

-- Crea el personaje. Si queda un barrio sin alcalde se le adjudica;
-- si no, entra como vecino en el barrio que elija.
create or replace function public.registrar(p_nombre text, p_barrio int default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_barrio int;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if exists (select 1 from public.jugadores where id = v_uid) then
    raise exception 'Ya tienes un personaje.';
  end if;
  if char_length(v_nombre) < 3 or char_length(v_nombre) > 16 then
    raise exception 'El nombre debe tener entre 3 y 16 caracteres.';
  end if;
  -- Un registro cada vez, para que dos jugadores no reciban el mismo barrio
  -- ni el mismo nombre
  perform pg_advisory_xact_lock(7431);
  if exists (select 1 from public.jugadores where lower(nombre) = lower(v_nombre)) then
    raise exception 'Ese nombre ya está en uso.';
  end if;

  select id into v_barrio from public.barrios where alcalde is null order by id limit 1;
  if v_barrio is not null then
    insert into public.jugadores (id, nombre, barrio) values (v_uid, v_nombre, v_barrio);
    update public.barrios set alcalde = v_uid where id = v_barrio;
    insert into public.registro (barrio, texto)
      values (v_barrio, v_nombre || ' funda el barrio y es su primer alcalde.');
  else
    if p_barrio is null or not exists (select 1 from public.barrios where id = p_barrio) then
      raise exception 'Todos los barrios tienen alcalde: elige a cuál quieres unirte.';
    end if;
    insert into public.jugadores (id, nombre, barrio) values (v_uid, v_nombre, p_barrio);
    insert into public.registro (barrio, texto) values (p_barrio, v_nombre || ' se une al barrio.');
  end if;
end $$;

-- Pone al día al jugador (energía, alquileres, felicidad, intereses)
create or replace function public.actualizar()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform privado.jugador_actual();
end $$;

-- ---------- Vivienda ----------
create or replace function public.alquilar(p_edificio uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  e public.edificios;
begin
  select * into e from public.edificios
   where id = p_edificio and barrio = j.barrio and tipo = 'vivienda' for update;
  if not found then raise exception 'Ese edificio no es una vivienda de tu barrio.'; end if;
  if j.casa = e.id then return; end if;
  if (select count(*) from public.jugadores where casa = e.id) >= e.capacidad then
    raise exception 'No quedan pisos libres en este edificio.';
  end if;
  if j.dinero < e.alquiler then
    raise exception 'No tienes dinero para el primer alquiler.';
  end if;
  update public.jugadores
     set casa = e.id, dinero = dinero - e.alquiler, alquiler_ts = now()
   where id = j.id;
  update public.barrios set fondos = fondos + e.alquiler where id = j.barrio;
  insert into public.registro (barrio, texto) values (j.barrio, j.nombre || ' se muda a ' || e.nombre || '.');
end $$;

create or replace function public.dejar_casa()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
begin
  update public.jugadores set casa = null, energia = least(energia, 60 + j.forma) where id = j.id;
end $$;

-- Cambiarse a otro barrio: cuesta 50 y se pierde la casa y el trabajo
create or replace function public.mudarse(p_barrio int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  v_nuevo text;
begin
  if p_barrio = j.barrio then raise exception 'Ya vives en ese barrio.'; end if;
  select nombre into v_nuevo from public.barrios where id = p_barrio;
  if not found then raise exception 'Ese barrio no existe.'; end if;
  if exists (select 1 from public.barrios where id = j.barrio and alcalde = j.id) then
    raise exception 'El alcalde no puede abandonar su barrio: antes tiene que perder unas elecciones.';
  end if;
  if j.dinero < 50 then raise exception 'La mudanza cuesta 50 ¤ y no te llega.'; end if;
  update public.jugadores
     set barrio = p_barrio, casa = null, trabajo = null, turnos = 0,
         dinero = dinero - 50, energia = least(energia, 60 + j.forma)
   where id = j.id;
  delete from public.candidatos where jugador = j.id;
  delete from public.votos where votante = j.id or candidato = j.id;
  insert into public.registro (barrio, texto) values
    (j.barrio, j.nombre || ' se marcha a ' || v_nuevo || '.'),
    (p_barrio, j.nombre || ' llega al barrio.');
end $$;

-- ---------- Trabajo ----------
-- Casi todos los edificios dan trabajo. Algunos puestos piden un nivel mínimo.
create or replace function public.contratar(p_edificio uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  e public.edificios;
  v_nivel int;
begin
  select * into e from public.edificios
   where id = p_edificio and barrio = j.barrio and puesto is not null for update;
  if not found then raise exception 'Ese lugar de trabajo no es de tu barrio.'; end if;
  if j.trabajo = e.id then return; end if;
  perform privado.libre(j);
  if j.fama >= 30 and e.tipo in ('escuela', 'clinica', 'oficina', 'biblioteca') then
    raise exception 'Con tus antecedentes no te contratan aquí: limpia tu fama criminal primero.';
  end if;
  select t.nivel into v_nivel from privado.tipos() t where t.tipo = e.tipo;
  if privado.nivel(j.xp) < coalesce(v_nivel, 1) then
    raise exception 'Para ser % necesitas nivel %.', lower(e.puesto), v_nivel;
  end if;
  if (select count(*) from public.jugadores where trabajo = e.id) >= e.plazas then
    raise exception 'No quedan plazas aquí.';
  end if;
  update public.jugadores set trabajo = e.id, turnos = 0 where id = j.id;
  insert into public.registro (barrio, texto)
    values (j.barrio, j.nombre || ' empieza a trabajar de ' || lower(e.puesto) || ' en ' || e.nombre || '.');
end $$;

create or replace function public.dimitir()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
begin
  update public.jugadores set trabajo = null, turnos = 0 where id = j.id;
end $$;

-- Trabaja un turno: gasta 25 de energía, produce recursos para el almacén
-- del barrio y cobra el salario menos impuestos. Devuelve lo cobrado.
--   Salario: +10 % por nivel; +1 % por turno de antigüedad (máx. +25 %);
--   +20 % si felicidad >= 70; -20 % si < 30.
--   Producción: +50 % si es la especialidad del barrio.
create or replace function public.trabajar()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j          public.jugadores := privado.jugador_actual();
  e          public.edificios;
  b          public.barrios;
  ev         record;
  v_mult     numeric;
  v_prod     numeric := 1;
  v_bruto    int;
  v_impuesto int;
  v_recurso  text;
begin
  perform privado.libre(j);
  if j.trabajo is null then raise exception 'No tienes trabajo.'; end if;
  if j.energia < 25 then raise exception 'Estás agotado. Come algo o descansa.'; end if;
  select * into e from public.edificios where id = j.trabajo;
  select * into b from public.barrios where id = j.barrio for update;
  select * into ev from privado.evento();

  v_mult := (1 + 0.1 * (privado.nivel(j.xp) - 1)) * (1 + least(25, j.turnos) / 100.0);
  if j.felicidad >= 70 then v_mult := v_mult * 1.2;
  elsif j.felicidad < 30 then v_mult := v_mult * 0.8; end if;
  if ev.barrio = b.id and ev.tipo = 'fiesta' then v_mult := v_mult * 1.5; end if;
  if privado.evento_ciudad() = 'feria' then v_mult := v_mult * 1.3; end if;
  if j.socio is not null then v_mult := v_mult * 1.05; end if;
  if j.animal = 'loro' and j.animal_ts > now() - interval '48 hours' then v_mult := v_mult * 1.04; end if;
  if j.padrino is not null and not j.padrino_pagado then v_mult := v_mult * 1.10; end if;
  v_bruto := round(e.salario * v_mult);
  v_impuesto := round(v_bruto * b.impuesto / 100.0);

  v_recurso := case e.tipo when 'granja' then 'alimentos' when 'fabrica' then 'materiales'
                           when 'taller' then 'bienes' end;
  if v_recurso = b.especialidad then v_prod := v_prod * 1.5; end if;
  if ev.barrio = b.id and ev.tipo = 'cosecha' then v_prod := v_prod * 2; end if;

  if e.tipo = 'granja' then
    update public.barrios set alimentos = alimentos + round(4 * v_prod) where id = b.id;
  elsif e.tipo = 'fabrica' then
    update public.barrios set materiales = materiales + round(3 * v_prod) where id = b.id;
  elsif e.tipo = 'taller' then
    if b.materiales < 2 then
      raise exception 'El taller está parado: el barrio no tiene materiales.';
    end if;
    update public.barrios
       set materiales = materiales - 2, bienes = bienes + round(3 * v_prod) where id = b.id;
  end if;

  update public.jugadores
     set energia = energia - 25, dinero = dinero + v_bruto - v_impuesto,
         xp = xp + 10, turnos = turnos + 1, felicidad = greatest(0, felicidad - 3)
   where id = j.id;
  update public.barrios set fondos = fondos + v_impuesto where id = b.id;
  perform privado.avanza(j.id, 'trabajar');
  return v_bruto - v_impuesto;
end $$;

-- Estudiar en la escuela del barrio: 15 ¤ y 20 de energía a cambio de 40 de experiencia
create or replace function public.estudiar()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
begin
  if not exists (select 1 from public.edificios where barrio = j.barrio and tipo = 'escuela') then
    raise exception 'Tu barrio no tiene escuela.';
  end if;
  if j.dinero < 15 then raise exception 'La clase cuesta 15 ¤ y no te llega.'; end if;
  if j.energia < 20 then raise exception 'Estás demasiado cansado para estudiar.'; end if;
  update public.jugadores set dinero = dinero - 15, energia = energia - 20, xp = xp + 40 where id = j.id;
  update public.barrios set fondos = fondos + 7 where id = j.barrio;
end $$;

-- ---------- Tiendas y ocio ----------
-- Aplica al comprador el efecto de un producto y le cobra. Lo usan la tienda
-- municipal y las tiendas de los jugadores.
create or replace function privado.consumir(j public.jugadores, p public.productos, p_precio int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_max int := privado.emax(j);
begin
  if j.dinero < p_precio then raise exception 'No te llega el dinero.'; end if;
  if p.casa and j.casa is null then
    raise exception 'Necesitas una casa donde poner eso.';
  end if;
  if p.xp = 0 and (p.energia = 0 or j.energia >= v_max) and (p.felicidad = 0 or j.felicidad >= 100) then
    raise exception 'Ahora no lo necesitas: ya estás al máximo.';
  end if;
  update public.jugadores
     set dinero = dinero - p_precio,
         energia = least(v_max, energia + p.energia),
         felicidad = least(100, felicidad + p.felicidad),
         xp = xp + p.xp
   where id = j.id;
end $$;

-- Comprar en la tienda municipal del barrio (solo productos básicos). El
-- producto sale del almacén del barrio; cuanto menos queda, más caro (hasta
-- el doble). La mitad del precio va a los fondos del barrio.
create or replace function public.comprar(p_producto int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  p        public.productos;
  b        public.barrios;
  ev       record;
  v_stock  int;
  v_precio int;
begin
  select * into p from public.productos where id = p_producto and basico;
  if not found then raise exception 'La tienda municipal no vende ese producto.'; end if;
  if not exists (select 1 from public.edificios where barrio = j.barrio and tipo = 'tienda') then
    raise exception 'Tu barrio no tiene tiendas.';
  end if;
  select * into b from public.barrios where id = j.barrio for update;
  select * into ev from privado.evento();

  v_stock := case p.recurso when 'alimentos' then b.alimentos when 'materiales' then b.materiales else b.bienes end;
  if v_stock < p.cantidad then
    raise exception 'Agotado: faltan existencias en el almacén del barrio.';
  end if;
  v_precio := round(p.precio * (1 + greatest(0, 30 - v_stock) / 30.0)
                    * case when ev.barrio = b.id and ev.tipo = 'mercadillo' then 0.7 else 1 end);
  perform privado.consumir(j, p, v_precio);
  update public.barrios
     set fondos = fondos + v_precio / 2,
         alimentos  = alimentos  - case when p.recurso = 'alimentos'  then p.cantidad else 0 end,
         materiales = materiales - case when p.recurso = 'materiales' then p.cantidad else 0 end,
         bienes     = bienes     - case when p.recurso = 'bienes'     then p.cantidad else 0 end
   where id = b.id;
end $$;

-- Ocio y actividades en los edificios del barrio:
--   parque: pasear (5 de energía, +10 felicidad)
--   bar: tomar algo (12 ¤, +25 felicidad)
--   cine: ver una película (20 ¤, +35 felicidad)
--   gimnasio: entrenar (10 ¤ y 20 de energía; +8 felicidad y +1 de forma física,
--             que sube la energía máxima hasta +20)
--   biblioteca: leer (10 de energía, +12 de experiencia)
--   clínica: revisión (30 ¤, energía al máximo)
create or replace function public.ocio(p_edificio uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j      public.jugadores := privado.jugador_actual();
  e      public.edificios;
  b      public.barrios;
  ev     record;
  v_mult int := 1;
  v_max  int := privado.emax(j);
begin
  select * into e from public.edificios
   where id = p_edificio and barrio = j.barrio
     and tipo in ('parque', 'bar', 'cine', 'gimnasio', 'biblioteca', 'clinica');
  if not found then raise exception 'Ese sitio no está en tu barrio.'; end if;
  if e.tipo in ('parque', 'bar', 'cine') and j.felicidad >= 100 then
    raise exception 'Ya no puedes ser más feliz.';
  end if;
  select * into b from public.barrios where id = j.barrio for update;
  select * into ev from privado.evento();
  if ev.barrio = b.id and ev.tipo = 'feria' then v_mult := 2; end if;

  if e.tipo = 'parque' then
    if j.energia < 5 then raise exception 'Estás demasiado cansado para pasear.'; end if;
    update public.jugadores
       set energia = energia - 5, felicidad = least(100, felicidad + 10 * v_mult) where id = j.id;
  elsif e.tipo = 'bar' then
    if j.dinero < 12 then raise exception 'No te llega para la consumición.'; end if;
    if b.alimentos < 1 then raise exception 'El bar se ha quedado sin género.'; end if;
    update public.jugadores
       set dinero = dinero - 12, felicidad = least(100, felicidad + 25 * v_mult) where id = j.id;
    update public.barrios set fondos = fondos + 6, alimentos = alimentos - 1 where id = b.id;
  elsif e.tipo = 'cine' then
    if j.dinero < 20 then raise exception 'La entrada cuesta 20 ¤ y no te llega.'; end if;
    update public.jugadores
       set dinero = dinero - 20, felicidad = least(100, felicidad + 35 * v_mult) where id = j.id;
    update public.barrios set fondos = fondos + 10 where id = b.id;
  elsif e.tipo = 'gimnasio' then
    if j.dinero < 10 then raise exception 'La sesión cuesta 10 ¤ y no te llega.'; end if;
    if j.energia < 20 then raise exception 'Estás demasiado cansado para entrenar.'; end if;
    update public.jugadores
       set dinero = dinero - 10, energia = energia - 20,
           felicidad = least(100, felicidad + 8 * v_mult), forma = least(20, forma + 1)
     where id = j.id;
    update public.barrios set fondos = fondos + 5 where id = b.id;
  elsif e.tipo = 'biblioteca' then
    if j.energia < 10 then raise exception 'Estás demasiado cansado para leer.'; end if;
    update public.jugadores set energia = energia - 10, xp = xp + 12 where id = j.id;
  else
    if j.energia >= v_max then raise exception 'Estás como una rosa: no necesitas revisión.'; end if;
    if j.dinero < 30 then raise exception 'La revisión cuesta 30 ¤ y no te llega.'; end if;
    update public.jugadores set dinero = dinero - 30, energia = v_max, energia_ts = now() where id = j.id;
    update public.barrios set fondos = fondos + 15 where id = b.id;
  end if;
end $$;

-- ---------- Encargos sueltos ----------
-- Trabajillos que cualquiera puede hacer sin estar contratado. Pagan menos
-- que un empleo, pero algunos llenan el almacén del barrio. Se paga el
-- impuesto del barrio. Devuelve lo cobrado.
--   Repartir paga más con vehículo (bici o patinete ×1,5; coche ×2).
--   Programar pide tener un ordenador. El servicio comunitario no paga,
--   pero limpia 5 puntos de fama criminal.
create or replace function public.encargo(p_tipo text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j          public.jugadores := privado.jugador_actual();
  b          public.barrios;
  c          record;
  v_paga     int;
  v_impuesto int;
begin
  perform privado.libre(j);
  select * into c from (values
    ('perros',    10, 7,  3, 5, 1, 0, 0),
    ('reparto',   15, 14, 5, 0, 1, 0, 0),
    ('pesca',     20, 8,  4, 3, 1, 3, 0),
    ('chatarra',  20, 9,  4, 0, 1, 0, 2),
    ('clases',    20, 28, 6, 0, 3, 0, 0),
    ('programar', 20, 45, 8, 0, 3, 0, 0),
    ('comunidad', 20, 0,  2, 0, 1, 0, 0)
  ) as x(tipo, energia, paga, xp, felicidad, nivel, alimentos, materiales) where x.tipo = p_tipo;
  if not found then raise exception 'Ese encargo no existe.'; end if;
  if privado.nivel(j.xp) < c.nivel then raise exception 'Ese encargo pide nivel %.', c.nivel; end if;
  if j.energia < c.energia then raise exception 'Estás demasiado cansado para ese encargo.'; end if;
  if p_tipo = 'programar' and privado.tiene(j.id, 'ordenador') < 1 then
    raise exception 'Para programar necesitas un ordenador.';
  end if;
  if p_tipo = 'comunidad' and j.fama <= 0 then
    raise exception 'No tienes nada que limpiar: tu expediente está en blanco.';
  end if;

  v_paga := c.paga;
  if p_tipo = 'reparto' then
    if privado.tiene(j.id, 'coche') > 0 then v_paga := v_paga * 2;
    elsif privado.tiene(j.id, 'patinete') + privado.tiene(j.id, 'bici') > 0 then v_paga := round(v_paga * 1.5);
    end if;
  end if;

  select * into b from public.barrios where id = j.barrio for update;
  v_impuesto := round(v_paga * b.impuesto / 100.0);
  update public.jugadores
     set energia = energia - c.energia, dinero = dinero + v_paga - v_impuesto,
         xp = xp + c.xp, felicidad = least(100, felicidad + c.felicidad),
         fama = greatest(0, fama - case when p_tipo = 'comunidad' then 5 else 0 end)
   where id = j.id;
  update public.barrios
     set fondos = fondos + v_impuesto,
         alimentos = alimentos + c.alimentos, materiales = materiales + c.materiales
   where id = b.id;
  perform privado.avanza(j.id, 'encargo');
  return v_paga - v_impuesto;
end $$;

-- ---------- Industria: de la mina al producto ----------
-- Cada jugador tiene su inventario. La cadena es:
--   mina (mineral) -> planta (piezas) -> nave de montaje (producto final)
-- Hace falta que el barrio tenga el edificio correspondiente.

-- Extraer mineral en la mina del barrio: 20 de energía, 2 unidades (4 si es
-- el yacimiento propio del barrio). Devuelve las unidades extraídas.
create or replace function public.extraer(p_mineral text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j   public.jugadores := privado.jugador_actual();
  v_n int := 2;
begin
  perform privado.libre(j);
  if not exists (select 1 from public.articulos where id = p_mineral and tipo = 'mineral') then
    raise exception 'Ese mineral no existe.';
  end if;
  if not exists (select 1 from public.edificios where barrio = j.barrio and tipo = 'mina') then
    raise exception 'Tu barrio no tiene mina: el alcalde puede construir una.';
  end if;
  if j.energia < 20 then raise exception 'Estás demasiado cansado para picar.'; end if;
  if privado.yacimiento(j.barrio) = p_mineral then v_n := 4; end if;
  update public.jugadores set energia = energia - 20, xp = xp + 4 where id = j.id;
  perform privado.dar(j.id, p_mineral, v_n);
  return v_n;
end $$;

-- Fabricar una pieza (en la planta) o montar un producto (en la nave de
-- montaje) con lo que llevas en el inventario.
create or replace function public.fabricar(p_articulo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  a public.articulos;
  i record;
begin
  perform privado.libre(j);
  select * into a from public.articulos where id = p_articulo and receta is not null;
  if not found then raise exception 'Eso no se puede fabricar.'; end if;
  if not exists (select 1 from public.edificios where barrio = j.barrio and tipo = a.edificio) then
    raise exception 'Tu barrio no tiene %: el alcalde puede construirla.',
      case a.edificio when 'planta' then 'planta industrial' else 'nave de montaje' end;
  end if;
  if j.energia < a.energia then raise exception 'Estás demasiado cansado para eso.'; end if;
  for i in select key as articulo, value::int as n from jsonb_each_text(a.receta) loop
    if privado.tiene(j.id, i.articulo) < i.n then
      raise exception 'Te falta %: necesitas % y tienes %.',
        (select lower(nombre) from public.articulos where id = i.articulo), i.n, privado.tiene(j.id, i.articulo);
    end if;
  end loop;
  for i in select key as articulo, value::int as n from jsonb_each_text(a.receta) loop
    perform privado.dar(j.id, i.articulo, -i.n);
  end loop;
  perform privado.dar(j.id, a.id, 1);
  update public.jugadores
     set energia = energia - a.energia, xp = xp + case when a.tipo = 'producto' then 15 else 6 end
   where id = j.id;
end $$;

-- Vender al mayorista de la ciudad: paga el 60 % del precio orientativo,
-- menos el impuesto del barrio. Devuelve lo cobrado.
create or replace function public.vender_central(p_articulo text, p_cantidad int)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j          public.jugadores := privado.jugador_actual();
  a          public.articulos;
  v_total    int;
  v_impuesto int;
begin
  select * into a from public.articulos where id = p_articulo;
  if not found then raise exception 'Ese artículo no existe.'; end if;
  if p_cantidad is null or p_cantidad < 1 or p_cantidad > 100 then
    raise exception 'Indica una cantidad entre 1 y 100.';
  end if;
  if privado.tiene(j.id, a.id) < p_cantidad then raise exception 'No tienes tantos.'; end if;
  v_total := round(a.precio * 0.6)::int * p_cantidad;
  select round(v_total * b.impuesto / 100.0) into v_impuesto from public.barrios b where b.id = j.barrio;
  perform privado.dar(j.id, a.id, -p_cantidad);
  perform privado.revisar_vehiculo(j.id);
  update public.jugadores set dinero = dinero + v_total - v_impuesto where id = j.id;
  update public.barrios set fondos = fondos + v_impuesto where id = j.barrio;
  return v_total - v_impuesto;
end $$;

-- Comprar un producto terminado en el concesionario de la ciudad: cuesta
-- un 50 % más que el precio orientativo (en las tiendas de vecinos suele
-- salir más barato).
create or replace function public.comprar_central(p_articulo text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  a        public.articulos;
  v_precio int;
begin
  select * into a from public.articulos where id = p_articulo and tipo = 'producto';
  if not found then raise exception 'El concesionario solo vende productos terminados.'; end if;
  v_precio := round(a.precio * 1.5);
  if j.dinero < v_precio then raise exception 'Cuesta % ¤ y no te llega.', v_precio; end if;
  update public.jugadores set dinero = dinero - v_precio where id = j.id;
  perform privado.dar(j.id, a.id, 1);
  return v_precio;
end $$;

-- Poner artículos de tu inventario a la venta en tu tienda, con tu precio
create or replace function public.poner_venta(p_articulo text, p_cantidad int, p_precio int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  t public.tiendas;
begin
  select * into t from public.tiendas where dueno = j.id;
  if not found then raise exception 'Para vender a otros jugadores necesitas abrir una tienda.'; end if;
  if not exists (select 1 from public.articulos where id = p_articulo) then
    raise exception 'Ese artículo no existe.';
  end if;
  if p_cantidad is null or p_cantidad < 1 then raise exception 'Indica cuántos quieres poner a la venta.'; end if;
  if p_precio is null or p_precio < 1 or p_precio > 99999 then
    raise exception 'Pon un precio entre 1 y 99999 ¤.';
  end if;
  if privado.tiene(j.id, p_articulo) < p_cantidad then raise exception 'No tienes tantos.'; end if;
  perform privado.dar(j.id, p_articulo, -p_cantidad);
  perform privado.revisar_vehiculo(j.id);
  insert into public.anuncios (tienda, articulo, precio, cantidad)
    values (t.id, p_articulo, p_precio, p_cantidad)
  on conflict (tienda, articulo)
    do update set precio = excluded.precio, cantidad = public.anuncios.cantidad + excluded.cantidad;
end $$;

-- Retirar un artículo de la venta: vuelve a tu inventario
create or replace function public.retirar_venta(p_articulo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  n public.anuncios;
begin
  delete from public.anuncios
   where articulo = p_articulo and tienda = (select id from public.tiendas where dueno = j.id)
  returning * into n;
  if not found then raise exception 'No tienes eso a la venta.'; end if;
  perform privado.dar(j.id, p_articulo, n.cantidad);
end $$;

-- Comprar un artículo en la tienda de otro jugador
create or replace function public.comprar_articulo(p_tienda uuid, p_articulo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j      public.jugadores := privado.jugador_actual();
  t      public.tiendas;
  n      public.anuncios;
  v_tasa int;
begin
  select * into t from public.tiendas where id = p_tienda for update;
  if not found then raise exception 'Esa tienda ya no existe.'; end if;
  if t.dueno = j.id then raise exception 'Es tu tienda: retira el artículo si lo quieres de vuelta.'; end if;
  select * into n from public.anuncios where tienda = t.id and articulo = p_articulo and cantidad > 0;
  if not found then raise exception 'Agotado: ya no queda ninguno.'; end if;
  if j.dinero < n.precio then raise exception 'No te llega el dinero.'; end if;

  select round(n.precio * b.impuesto / 100.0) into v_tasa from public.barrios b where b.id = t.barrio;
  update public.jugadores set dinero = dinero - n.precio where id = j.id;
  update public.jugadores set dinero = dinero + n.precio - v_tasa where id = t.dueno;
  update public.barrios set fondos = fondos + v_tasa where id = t.barrio;
  update public.tiendas set ventas = ventas + 1, ingresos = ingresos + n.precio where id = t.id;
  if n.cantidad <= 1 then
    delete from public.anuncios where tienda = t.id and articulo = p_articulo;
  else
    update public.anuncios set cantidad = cantidad - 1 where tienda = t.id and articulo = p_articulo;
  end if;
  perform privado.dar(j.id, p_articulo, 1);
end $$;

-- ---------- Vida criminal ----------
-- Se desbloquea al nivel 4. Cada golpe sube tu fama criminal (0-100): con
-- más fama se abren golpes mayores, pero también es más fácil que te pillen
-- y algunos trabajos dejan de contratarte. Si te pillan: multa y cárcel.
-- Devuelve el botín, o la multa en negativo si te detienen.
create or replace function public.delinquir(p_tipo text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  b        public.barrios;
  c        record;
  v_exito  numeric;
  v_botin  int;
  v_multa  int;
begin
  perform privado.libre(j);
  if privado.nivel(j.xp) < 4 then
    raise exception 'Los bajos fondos no se fían de los recién llegados: vuelve con nivel 4.';
  end if;
  if j.oficio = 'policia' then raise exception 'Eres policía: si quieres dar golpes, cambia antes de oficio.'; end if;
  select * into c from (values
    ('carterista', 4, 0,  15, 0.75, 20,  45,  3,  5,  30,  'robar carteras'),
    ('trapicheo',  4, 5,  20, 0.70, 50,  90,  5,  10, 60,  'vender mercancía de contrabando'),
    ('robo',       5, 15, 25, 0.60, 100, 180, 8,  15, 120, 'robar en un comercio'),
    ('coches',     6, 30, 30, 0.50, 200, 350, 12, 25, 250, 'robar un coche'),
    ('atraco',     8, 50, 40, 0.40, 500, 900, 20, 45, 500, 'atracar el banco')
  ) as x(tipo, nivel, fama, energia, exito, minimo, maximo, sube, carcel, multa, texto) where x.tipo = p_tipo;
  if not found then raise exception 'Ese golpe no existe.'; end if;
  if privado.nivel(j.xp) < c.nivel then raise exception 'Ese golpe pide nivel %.', c.nivel; end if;
  if j.fama < c.fama then
    raise exception 'Nadie te da ese trabajo todavía: necesitas % de fama criminal.', c.fama;
  end if;
  if j.energia < c.energia then raise exception 'Estás demasiado cansado para dar un golpe.'; end if;

  select * into b from public.barrios where id = j.barrio for update;
  -- El arma equipada impone (hasta +12 puntos) y un vehículo facilita la huida (+3; el coche, +6)
  v_exito := least(0.9, greatest(0.15, c.exito - j.fama / 400.0)
    + least(0.12, (privado.ataque(j) - 1) / 4)
    + case coalesce(j.aspecto ->> 'vehiculo', '') when '' then 0 when 'coche' then 0.06 else 0.03 end);

  if random() < v_exito then
    v_botin := c.minimo + floor(random() * (c.maximo - c.minimo + 1))::int;
    if privado.evento_ciudad() = 'furgon' then v_botin := round(v_botin * 1.5); end if;
    -- Robar en un comercio sale de los fondos del barrio
    if p_tipo = 'robo' then
      v_botin := least(v_botin, b.fondos);
      update public.barrios set fondos = fondos - v_botin where id = b.id;
    end if;
    update public.jugadores
       set energia = energia - c.energia, dinero = dinero + v_botin,
           fama = least(100, fama + c.sube), xp = xp + 5
     where id = j.id;
    perform privado.avanza(j.id, 'golpe');
    return v_botin;
  end if;

  v_multa := least(j.dinero, c.multa);
  update public.jugadores
     set energia = energia - c.energia, dinero = dinero - v_multa,
         fama = least(100, fama + (c.sube + 1) / 2),
         felicidad = greatest(0, felicidad - 10),
         carcel_hasta = now() + c.carcel * interval '1 minute'
   where id = j.id;
  update public.barrios set fondos = fondos + v_multa where id = b.id;
  insert into public.registro (barrio, texto)
    values (b.id, j.nombre || ' ha sido detenido por ' || c.texto || ': ' || c.carcel || ' minutos de cárcel.');
  return -v_multa;
end $$;

-- Pagar la fianza para salir ya de la cárcel: 10 ¤ más 6 ¤ por minuto que quede
create or replace function public.fianza()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  v_coste int;
begin
  if j.carcel_hasta is null or j.carcel_hasta <= now() then
    raise exception 'No estás en la cárcel.';
  end if;
  v_coste := 10 + 6 * ceil(extract(epoch from (j.carcel_hasta - now())) / 60)::int;
  if j.dinero < v_coste then raise exception 'La fianza son % ¤ y no te llega.', v_coste; end if;
  update public.jugadores set dinero = dinero - v_coste, carcel_hasta = null where id = j.id;
  update public.barrios set fondos = fondos + v_coste where id = j.barrio;
  return v_coste;
end $$;

-- Un abogado limpia 10 puntos de fama criminal por 80 ¤
create or replace function public.abogado()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
begin
  if j.fama <= 0 then raise exception 'Tu expediente ya está en blanco.'; end if;
  if j.dinero < 80 then raise exception 'El abogado cobra 80 ¤ y no te llega.'; end if;
  update public.jugadores set dinero = dinero - 80, fama = greatest(0, fama - 10) where id = j.id;
end $$;

-- ---------- Avatar, ropa, vehículo y casa ----------
-- Comprar una prenda o un extra para la casa: queda en tu armario para siempre
create or replace function public.comprar_prenda(p_id text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  p public.prendas;
begin
  select * into p from public.prendas where id = p_id;
  if not found then raise exception 'Eso no está en el catálogo.'; end if;
  if p.id = any (j.armario) then raise exception 'Ya lo tienes.'; end if;
  if p.oro > 0 then
    if j.oro < p.oro then raise exception 'Cuesta % de oro y tienes %.', p.oro, j.oro; end if;
    update public.jugadores set oro = oro - p.oro, armario = array_append(armario, p.id) where id = j.id;
    return;
  end if;
  if j.dinero < p.precio then raise exception 'Cuesta % ¤ y no te llega.', p.precio; end if;
  update public.jugadores set dinero = dinero - p.precio, armario = array_append(armario, p.id) where id = j.id;
  update public.barrios set fondos = fondos + p.precio / 2 where id = j.barrio;
end $$;

-- ---------- Oro ----------
-- Premio por ver un anuncio. La web solo lo pide cuando el anuncio se ha visto
-- entero; aquí se limita a 6 al día y uno cada 2 minutos para que no se abuse.
create or replace function public.premio_anuncio()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j     public.jugadores := privado.jugador_actual();
  v_hoy date := (now() at time zone 'utc')::date;
  v_n   int;
begin
  v_n := case when j.anuncios_dia = v_hoy then j.anuncios_hoy else 0 end;
  if v_n >= 6 then raise exception 'Ya has visto todos los anuncios de hoy. Mañana habrá más.'; end if;
  if j.anuncio_ts is not null and now() - j.anuncio_ts < interval '2 minutes' then
    raise exception 'Espera un par de minutos antes del siguiente anuncio.';
  end if;
  update public.jugadores
     set oro = oro + 5, anuncio_ts = now(), anuncios_dia = v_hoy, anuncios_hoy = v_n + 1
   where id = j.id;
  return 5;
end $$;

-- Abono de un paquete de oro comprado. NO se puede llamar desde la web: solo
-- desde el servidor de pagos (rol service_role), que la invoca cuando el cobro
-- está confirmado. "p_ref" es el identificador del pago: si se repite el
-- aviso del mismo pago, no se abona dos veces.
create table if not exists privado.pagos (
  ref      text primary key,
  jugador  uuid not null,
  oro      int  not null check (oro > 0),
  t        timestamptz not null default now()
);
create or replace function public.abonar_oro(p_jugador uuid, p_oro int, p_ref text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if p_oro is null or p_oro < 1 or p_oro > 100000 or coalesce(btrim(p_ref), '') = '' then
    raise exception 'Abono no válido.';
  end if;
  if not exists (select 1 from public.jugadores where id = p_jugador) then
    raise exception 'Ese jugador no existe.';
  end if;
  insert into privado.pagos (ref, jugador, oro) values (p_ref, p_jugador, p_oro) on conflict (ref) do nothing;
  if not found then return false; end if;
  update public.jugadores set oro = oro + p_oro where id = p_jugador;
  return true;
end $$;
revoke all on function public.abonar_oro(uuid, int, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.abonar_oro(uuid, int, text) to service_role;
  end if;
end $$;

-- Guardar el aspecto del avatar y de la casa. Los colores y los estilos
-- básicos son gratis; las prendas del catálogo hay que tenerlas en el
-- armario y el vehículo, en el inventario.
create or replace function public.vestir(p_aspecto jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  r record;
  x text;
begin
  if p_aspecto is null or jsonb_typeof(p_aspecto) <> 'object' or octet_length(p_aspecto::text) > 800 then
    raise exception 'Aspecto no válido.';
  end if;
  for r in select key, value from jsonb_each(p_aspecto) loop
    if r.key not in ('piel', 'pelo', 'pelo_color', 'torso', 'torso_color', 'pantalon_color', 'zapatos_color',
                     'gorro', 'gorro_color', 'gafas', 'vehiculo', 'vehiculo_color',
                     'pared', 'tejado', 'puerta', 'extras',
                     'ojos_color', 'cara', 'expresion', 'espalda', 'espalda_color', 'mascota', 'efecto') then
      raise exception 'Aspecto no válido.';
    end if;
    if r.key = 'extras' then
      if jsonb_typeof(r.value) <> 'array' or jsonb_array_length(r.value) > 8 then
        raise exception 'Aspecto no válido.';
      end if;
      for x in select jsonb_array_elements_text(r.value) loop
        if not exists (select 1 from public.prendas where id = x and ranura = 'casa') or not (x = any (j.armario)) then
          raise exception 'Ese extra para la casa aún no es tuyo.';
        end if;
      end loop;
    else
      if jsonb_typeof(r.value) <> 'string' or (r.value #>> '{}') !~ '^[#a-z0-9_]{0,20}$' then
        raise exception 'Aspecto no válido.';
      end if;
      x := r.value #>> '{}';
      if r.key = 'vehiculo' and x <> '' and privado.tiene(j.id, x) < 1 then
        raise exception 'No tienes ese vehículo.';
      end if;
      if exists (select 1 from public.prendas where id = x and ranura = r.key) and not (x = any (j.armario)) then
        raise exception 'Esa prenda aún no es tuya: cómprala primero.';
      end if;
    end if;
  end loop;
  update public.jugadores set aspecto = p_aspecto where id = j.id;
end $$;

-- Reformar la vivienda: tres niveles (200, 500 y 1000 ¤). Cada nivel hace la
-- casa más grande por fuera y da +5 de energía máxima.
create or replace function public.reformar()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  v_coste int;
begin
  if j.casa is null then raise exception 'Primero necesitas una casa.'; end if;
  if j.casa_nivel >= 3 then raise exception 'Tu casa ya no se puede mejorar más.'; end if;
  v_coste := (array[200, 500, 1000])[j.casa_nivel + 1];
  if j.dinero < v_coste then raise exception 'La reforma cuesta % ¤ y no te llega.', v_coste; end if;
  update public.jugadores set dinero = dinero - v_coste, casa_nivel = casa_nivel + 1 where id = j.id;
  update public.barrios set fondos = fondos + v_coste / 2 where id = j.barrio;
  insert into public.registro (barrio, texto) values (j.barrio, j.nombre || ' ha reformado su casa.');
  return v_coste;
end $$;

-- Rasca de la suerte: 10 ¤ el boleto. Devuelve el premio (0 si no toca).
--   1 % gana 250 ¤, 10 % gana 40 ¤ y 20 % recupera los 10 ¤.
create or replace function public.rasca()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  v_azar   float := random();
  v_premio int;
begin
  if j.dinero < 10 then raise exception 'El rasca cuesta 10 ¤ y no te llega.'; end if;
  v_premio := case when v_azar < 0.01 then 250 when v_azar < 0.11 then 40
                   when v_azar < 0.31 then 10 else 0 end;
  update public.jugadores set dinero = dinero - 10 + v_premio where id = j.id;
  update public.barrios set fondos = fondos + 2 where id = j.barrio;
  if v_premio >= 250 then
    insert into public.registro (barrio, texto)
      values (j.barrio, '¡' || j.nombre || ' gana ' || v_premio || ' ¤ con un rasca!');
  end if;
  return v_premio;
end $$;

-- ---------- Tiendas de los jugadores ----------
-- Abrir tienda propia en tu barrio: nivel 2 y 250 ¤ de licencia (la mitad va
-- a los fondos del barrio). Una tienda por jugador.
create or replace function public.abrir_tienda(p_nombre text, p_icono text default '🏪')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_icono  text := coalesce(p_icono, '🏪');
begin
  if exists (select 1 from public.tiendas where dueno = j.id) then
    raise exception 'Ya tienes una tienda.';
  end if;
  if privado.nivel(j.xp) < 2 then raise exception 'Para abrir una tienda necesitas nivel 2.'; end if;
  if char_length(v_nombre) < 3 or char_length(v_nombre) > 24 then
    raise exception 'El nombre de la tienda debe tener entre 3 y 24 caracteres.';
  end if;
  if exists (select 1 from public.tiendas where lower(nombre) = lower(v_nombre)) then
    raise exception 'Ya hay una tienda con ese nombre.';
  end if;
  if v_icono not in ('🏪', '🥖', '☕', '🍕', '🍦', '🎂', '👗', '👟', '📚', '🎮', '🧸', '🎁') then
    v_icono := '🏪';
  end if;
  if j.dinero < 250 then raise exception 'La licencia cuesta 250 ¤ y no te llega.'; end if;

  update public.jugadores set dinero = dinero - 250 where id = j.id;
  update public.barrios set fondos = fondos + 125 where id = j.barrio;
  insert into public.tiendas (dueno, barrio, nombre, icono) values (j.id, j.barrio, v_nombre, v_icono);
  insert into public.registro (barrio, texto)
    values (j.barrio, j.nombre || ' abre la tienda «' || v_nombre || '».');
end $$;

-- Cerrar la tienda: se pierde el género de la trastienda, pero los artículos
-- fabricados que estaban a la venta vuelven al inventario del dueño
create or replace function public.cerrar_tienda()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  t public.tiendas;
  n record;
begin
  for n in select a.articulo, a.cantidad from public.anuncios a
            join public.tiendas x on x.id = a.tienda where x.dueno = j.id and a.cantidad > 0 loop
    perform privado.dar(j.id, n.articulo, n.cantidad);
  end loop;
  delete from public.tiendas where dueno = j.id returning * into t;
  if not found then raise exception 'No tienes ninguna tienda.'; end if;
  insert into public.registro (barrio, texto)
    values (t.barrio, j.nombre || ' cierra la tienda «' || t.nombre || '».');
end $$;

-- Llenar la tienda: el dueño compra alimentos o bienes al almacén del barrio
-- donde está la tienda, al precio actual del mercado central. El dinero va a
-- los fondos del barrio. Devuelve lo pagado.
create or replace function public.abastecer(p_recurso text, p_cantidad int)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  t        public.tiendas;
  b        public.barrios;
  m        public.mercado;
  v_stock  int;
  v_total  int;
begin
  if p_recurso is null or p_recurso not in ('alimentos', 'bienes') then
    raise exception 'Las tiendas solo trabajan con alimentos y bienes.';
  end if;
  if p_cantidad is null or p_cantidad < 1 or p_cantidad > 50 then
    raise exception 'Indica una cantidad entre 1 y 50.';
  end if;
  select * into t from public.tiendas where dueno = j.id for update;
  if not found then raise exception 'No tienes ninguna tienda.'; end if;
  select * into b from public.barrios where id = t.barrio for update;
  select * into m from public.mercado where recurso = p_recurso;

  v_stock := case p_recurso when 'alimentos' then b.alimentos else b.bienes end;
  if v_stock < p_cantidad then
    raise exception 'El almacén del barrio solo tiene % de %.', v_stock, p_recurso;
  end if;
  if (case p_recurso when 'alimentos' then t.alimentos else t.bienes end) + p_cantidad > 200 then
    raise exception 'En la trastienda no cabe tanto (máximo 200).';
  end if;
  v_total := p_cantidad * greatest(1, round(m.base * 150.0 / (50 + m.stock)))::int;
  if j.dinero < v_total then raise exception 'Te hacen falta % ¤ y no te llega.', v_total; end if;

  update public.jugadores set dinero = dinero - v_total where id = j.id;
  update public.barrios
     set fondos = fondos + v_total,
         alimentos = alimentos - case when p_recurso = 'alimentos' then p_cantidad else 0 end,
         bienes    = bienes    - case when p_recurso = 'bienes'    then p_cantidad else 0 end
   where id = b.id;
  update public.tiendas
     set alimentos = alimentos + case when p_recurso = 'alimentos' then p_cantidad else 0 end,
         bienes    = bienes    + case when p_recurso = 'bienes'    then p_cantidad else 0 end
   where id = t.id;
  return v_total;
end $$;

-- Poner un producto a la venta con tu precio (1-9999). Con precio 0 o vacío
-- se retira del escaparate.
create or replace function public.ofertar(p_producto int, p_precio int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  t public.tiendas;
begin
  select * into t from public.tiendas where dueno = j.id;
  if not found then raise exception 'No tienes ninguna tienda.'; end if;
  if not exists (select 1 from public.productos where id = p_producto) then
    raise exception 'Ese producto no existe.';
  end if;
  if p_precio is null or p_precio < 1 then
    delete from public.ofertas where tienda = t.id and producto = p_producto;
    return;
  end if;
  if p_precio > 9999 then raise exception 'El precio máximo es 9999 ¤.'; end if;
  insert into public.ofertas (tienda, producto, precio) values (t.id, p_producto, p_precio)
  on conflict (tienda, producto) do update set precio = excluded.precio;
end $$;

-- Comprar en la tienda de un jugador, esté en el barrio que esté. El dueño
-- cobra el precio menos el impuesto del barrio donde está la tienda.
create or replace function public.comprar_en(p_tienda uuid, p_producto int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  t       public.tiendas;
  o       public.ofertas;
  p       public.productos;
  v_stock int;
  v_tasa  int;
begin
  select * into t from public.tiendas where id = p_tienda for update;
  if not found then raise exception 'Esa tienda ya no existe.'; end if;
  if t.dueno = j.id then raise exception 'No puedes comprar en tu propia tienda.'; end if;
  select * into o from public.ofertas where tienda = t.id and producto = p_producto;
  if not found then raise exception 'Esa tienda no vende ese producto.'; end if;
  select * into p from public.productos where id = p_producto;

  v_stock := case p.recurso when 'alimentos' then t.alimentos else t.bienes end;
  if v_stock < p.cantidad then raise exception 'Agotado: la tienda no tiene género.'; end if;
  perform privado.consumir(j, p, o.precio);

  select round(o.precio * b.impuesto / 100.0) into v_tasa from public.barrios b where b.id = t.barrio;
  update public.jugadores set dinero = dinero + o.precio - v_tasa where id = t.dueno;
  update public.barrios set fondos = fondos + v_tasa where id = t.barrio;
  update public.tiendas
     set alimentos = alimentos - case when p.recurso = 'alimentos' then p.cantidad else 0 end,
         bienes    = bienes    - case when p.recurso = 'bienes'    then p.cantidad else 0 end,
         ventas = ventas + 1, ingresos = ingresos + o.precio
   where id = t.id;
end $$;

-- ---------- Banco y pagos ----------
create or replace function public.depositar(p_cantidad int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
begin
  if p_cantidad is null or p_cantidad < 1 then raise exception 'Indica una cantidad válida.'; end if;
  if j.dinero < p_cantidad then raise exception 'No tienes tanto dinero en mano.'; end if;
  update public.jugadores set dinero = dinero - p_cantidad, banco = banco + p_cantidad where id = j.id;
end $$;

create or replace function public.retirar(p_cantidad int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
begin
  if p_cantidad is null or p_cantidad < 1 then raise exception 'Indica una cantidad válida.'; end if;
  if j.banco < p_cantidad then raise exception 'No tienes tanto dinero en el banco.'; end if;
  update public.jugadores set dinero = dinero + p_cantidad, banco = banco - p_cantidad where id = j.id;
end $$;

-- Enviar dinero a otro jugador
create or replace function public.pagar(p_nombre text, p_cantidad int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j         public.jugadores := privado.jugador_actual();
  v_destino uuid;
begin
  if p_cantidad is null or p_cantidad < 1 then raise exception 'Indica una cantidad válida.'; end if;
  select id into v_destino from public.jugadores where lower(nombre) = lower(btrim(coalesce(p_nombre, '')));
  if not found then raise exception 'No existe ningún jugador con ese nombre.'; end if;
  if v_destino = j.id then raise exception 'No puedes pagarte a ti mismo.'; end if;
  if j.dinero < p_cantidad then raise exception 'No tienes tanto dinero en mano.'; end if;
  update public.jugadores set dinero = dinero - p_cantidad where id = j.id;
  update public.jugadores set dinero = dinero + p_cantidad where id = v_destino;
end $$;

-- ---------- Chat del barrio ----------
create or replace function public.decir(p_texto text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  v_texto text := btrim(coalesce(p_texto, ''));
begin
  if char_length(v_texto) < 1 or char_length(v_texto) > 200 then
    raise exception 'El mensaje debe tener entre 1 y 200 caracteres.';
  end if;
  if exists (select 1 from public.mensajes where jugador = j.id and t > now() - interval '3 seconds') then
    raise exception 'Espera un momento antes de escribir otra vez.';
  end if;
  insert into public.mensajes (barrio, jugador, nombre, texto) values (j.barrio, j.id, j.nombre, v_texto);
end $$;

-- ---------- Alcaldía ----------
-- Construir en un solar libre: cuesta fondos y materiales del barrio.
-- Cada zona tiene solares limitados: 4 residenciales, 6 comerciales,
-- 7 industriales y 4 verdes.
create or replace function public.construir(p_tipo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j     public.jugadores := privado.jugador_actual();
  b     public.barrios;
  t     record;
  v_n   int;
  v_nom text;
begin
  select * into b from public.barrios where id = j.barrio for update;
  if b.alcalde is distinct from j.id then raise exception 'Solo el alcalde puede construir.'; end if;
  select * into t from privado.tipos() x where x.tipo = p_tipo;
  if not found then raise exception 'Tipo de edificio desconocido.'; end if;

  select count(*) into v_n from public.edificios where barrio = b.id and privado.zona(tipo) = t.zona;
  if v_n >= privado.solares(t.zona) then
    raise exception 'No quedan solares libres en la zona %.', t.zona;
  end if;
  if b.fondos < t.coste then raise exception 'El barrio no tiene fondos suficientes.'; end if;
  if b.materiales < t.mat then
    raise exception 'Faltan materiales: hacen falta % y el barrio tiene %.', t.mat, b.materiales;
  end if;

  select count(*) into v_n from public.edificios where barrio = b.id and tipo = p_tipo;
  v_nom := t.nombre || ' ' || (v_n + 1);

  if p_tipo = 'vivienda' then
    insert into public.edificios (barrio, tipo, nombre, capacidad, alquiler) values (b.id, p_tipo, v_nom, 6 * privado.escala(), 20);
  else
    insert into public.edificios (barrio, tipo, nombre, puesto, salario, plazas)
      values (b.id, p_tipo, v_nom, t.puesto, t.salario, t.plazas * privado.escala());
  end if;

  update public.barrios set fondos = fondos - t.coste, materiales = materiales - t.mat where id = b.id;
  insert into public.registro (barrio, texto) values (b.id, 'El alcalde inaugura ' || v_nom || '.');
end $$;

-- Fijar el impuesto sobre los salarios (0-30 %)
create or replace function public.fijar_impuesto(p_valor int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  v int := greatest(0, least(30, coalesce(p_valor, 0)));
begin
  update public.barrios set impuesto = v where id = j.barrio and alcalde = j.id;
  if not found then raise exception 'Solo el alcalde puede cambiar los impuestos.'; end if;
  insert into public.registro (barrio, texto)
    values (j.barrio, 'El alcalde fija los impuestos en el ' || v || '%.');
end $$;

-- Comerciar con el mercado central usando los fondos y el almacén del barrio.
-- p_cantidad positiva = comprar; negativa = vender. El precio cambia con cada
-- unidad: precio = base * 150 / (50 + existencias del mercado); se compra un
-- 10 % por encima y se vende un 10 % por debajo. Devuelve el dinero movido.
create or replace function public.comerciar(p_recurso text, p_cantidad int)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  b        public.barrios;
  m        public.mercado;
  v_n      int := abs(coalesce(p_cantidad, 0));
  v_stock  int;
  v_precio int;
  v_total  int := 0;
begin
  if v_n < 1 or v_n > 50 then raise exception 'Indica una cantidad entre 1 y 50.'; end if;
  select * into b from public.barrios where id = j.barrio for update;
  if b.alcalde is distinct from j.id then raise exception 'Solo el alcalde puede comerciar en nombre del barrio.'; end if;
  select * into m from public.mercado where recurso = p_recurso for update;
  if not found then raise exception 'Ese recurso no existe.'; end if;
  v_stock := case p_recurso when 'alimentos' then b.alimentos when 'materiales' then b.materiales else b.bienes end;

  for i in 1..v_n loop
    v_precio := greatest(1, round(m.base * 150.0 / (50 + m.stock)));
    if p_cantidad > 0 then
      v_precio := ceil(v_precio * 1.1);
      if m.stock < 1 then raise exception 'El mercado no tiene tantas existencias.'; end if;
      if b.fondos < v_total + v_precio then raise exception 'El barrio no tiene fondos para tanto.'; end if;
      m.stock := m.stock - 1;
    else
      v_precio := floor(v_precio * 0.9);
      if v_stock < i then raise exception 'El almacén del barrio no tiene tantas existencias.'; end if;
      m.stock := m.stock + 1;
    end if;
    v_total := v_total + v_precio;
  end loop;

  update public.mercado set stock = m.stock where recurso = p_recurso;
  if p_cantidad > 0 then
    update public.barrios set fondos = fondos - v_total,
      alimentos  = alimentos  + case when p_recurso = 'alimentos'  then v_n else 0 end,
      materiales = materiales + case when p_recurso = 'materiales' then v_n else 0 end,
      bienes     = bienes     + case when p_recurso = 'bienes'     then v_n else 0 end
    where id = b.id;
    insert into public.registro (barrio, texto)
      values (b.id, 'El barrio compra ' || v_n || ' de ' || p_recurso || ' en el mercado por ' || v_total || ' ¤.');
  else
    update public.barrios set fondos = fondos + v_total,
      alimentos  = alimentos  - case when p_recurso = 'alimentos'  then v_n else 0 end,
      materiales = materiales - case when p_recurso = 'materiales' then v_n else 0 end,
      bienes     = bienes     - case when p_recurso = 'bienes'     then v_n else 0 end
    where id = b.id;
    insert into public.registro (barrio, texto)
      values (b.id, 'El barrio vende ' || v_n || ' de ' || p_recurso || ' en el mercado por ' || v_total || ' ¤.');
  end if;
  return v_total;
end $$;

-- ---------- Elecciones: acciones ----------
-- Para presentarse y para votar hay que estar empadronado: tener casa en el barrio.
create or replace function public.presentarse(p_lema text default '')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j      public.jugadores := privado.jugador_actual();
  v_lema text := left(btrim(regexp_replace(coalesce(p_lema, ''), '\s+', ' ', 'g')), 80);
begin
  if j.casa is null then raise exception 'Para presentarte necesitas tener casa en el barrio.'; end if;
  if exists (select 1 from public.candidatos where jugador = j.id) then
    update public.candidatos set lema = v_lema where jugador = j.id;
    return;
  end if;
  if j.dinero < 50 then raise exception 'Presentarse cuesta 50 ¤ de tasas y no te llega.'; end if;
  update public.jugadores set dinero = dinero - 50 where id = j.id;
  update public.barrios set fondos = fondos + 50 where id = j.barrio;
  insert into public.candidatos (jugador, barrio, lema) values (j.id, j.barrio, v_lema);
  insert into public.registro (barrio, texto) values (j.barrio,
    '🗳 ' || j.nombre || ' se presenta a la alcaldía' || case when v_lema <> '' then ': «' || v_lema || '»' else '.' end);
end $$;

create or replace function public.retirar_candidatura()
returns void
language plpgsql security definer set search_path = ''
as $$
declare j public.jugadores := privado.jugador_actual();
begin
  delete from public.candidatos where jugador = j.id;
  if not found then raise exception 'No te has presentado a las elecciones.'; end if;
  delete from public.votos where candidato = j.id;
  insert into public.registro (barrio, texto) values (j.barrio, '🗳 ' || j.nombre || ' retira su candidatura.');
end $$;

-- El voto es público y se puede cambiar hasta el día del recuento.
create or replace function public.votar(p_candidato uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare j public.jugadores := privado.jugador_actual();
begin
  if j.casa is null then raise exception 'Para votar necesitas tener casa en el barrio.'; end if;
  if not exists (select 1 from public.candidatos c
                   join public.jugadores x on x.id = c.jugador and x.barrio = c.barrio
                  where c.jugador = p_candidato and c.barrio = j.barrio) then
    raise exception 'Ese vecino no es candidato en tu barrio.';
  end if;
  insert into public.votos (votante, barrio, candidato) values (j.id, j.barrio, p_candidato)
    on conflict (votante) do update set barrio = excluded.barrio, candidato = excluded.candidato, creado = now();
end $$;

-- ---------- Exploración ----------
-- Salir de expedición: cuesta energía y tarda un rato real. Mientras tanto el
-- personaje sigue pudiendo hacer su vida; al volver hay que recoger el botín.
create or replace function public.explorar(p_lugar text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  l public.lugares;
begin
  perform privado.libre(j);
  if j.explora_lugar is not null then
    raise exception 'Ya tienes una expedición en marcha: recoge antes lo que has encontrado.';
  end if;
  select * into l from public.lugares where id = p_lugar;
  if not found then raise exception 'Ese lugar no existe.'; end if;
  if privado.nivel(j.xp) < l.nivel then raise exception 'Para explorar % necesitas nivel %.', l.nombre, l.nivel; end if;
  if j.energia < l.energia then raise exception 'Estás sin fuerzas: esta expedición pide % de energía.', l.energia; end if;
  update public.jugadores
     set energia = energia - l.energia, explora_lugar = l.id,
         explora_fin = now() + l.minutos * interval '1 minute' * privado.rapidez(j)
                       * case when 'orientacion' = any (j.titulos) then 0.8 else 1 end
   where id = j.id;
end $$;

-- Volver de la expedición y repartir el botín:
--  · siempre algo de dinero y experiencia;
--  · a veces minerales o piezas para la industria;
--  · uno o dos objetos de colección de ese lugar (62 % común, 28 % raro, 10 % épico);
--  · un 4 % de dar con la pieza única del lugar, si nadie en la ciudad la tiene.
-- Completar una colección da su premio en dinero y 60 de experiencia.
create or replace function public.volver()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  l        public.lugares;
  h        public.hallazgos;
  c        public.colecciones;
  v_mon    int;
  v_xp     int;
  v_art    text;
  v_n      int;
  v_r      float;
  v_nuevo  boolean;
  v_arts   jsonb := '[]'::jsonb;
  v_halls  jsonb := '[]'::jsonb;
  v_cols   jsonb := '[]'::jsonb;
  v_premio int := 0;
  v_botin  jsonb;
begin
  if j.explora_lugar is null then raise exception 'No tienes ninguna expedición en marcha.'; end if;
  if j.explora_fin > now() then
    raise exception 'Tu personaje aún no ha vuelto: le quedan % min.',
      ceil(extract(epoch from (j.explora_fin - now())) / 60);
  end if;
  select * into l from public.lugares where id = j.explora_lugar;
  if not found then
    update public.jugadores set explora_lugar = null, explora_fin = null where id = j.id;
    return '{}'::jsonb;
  end if;

  v_mon := l.min_oro + floor(random() * (l.max_oro - l.min_oro + 1))::int;
  v_xp  := 4 + l.minutos / 6;

  -- Minerales y piezas
  if random() < 0.45 then
    v_art := case when l.nivel >= 2 and random() < 0.35 then 'pieza' else 'mineral' end;
    select a.id into v_art from public.articulos a where a.tipo = v_art order by random() limit 1;
    if v_art is not null then
      v_n := 1 + (random() < 0.3)::int;
      perform privado.dar(j.id, v_art, v_n);
      v_arts := v_arts || jsonb_build_object('id', v_art, 'n', v_n);
    end if;
  end if;

  -- Objetos de colección
  for i in 1 .. 1 + (random() < 0.35)::int loop
    v_r := random();
    select * into h from public.hallazgos x
     where x.lugar = l.id and x.rareza <= case when v_r < 0.62 then 1 when v_r < 0.90 then 2 else 3 end
     order by x.rareza desc, random() limit 1;
    if found then
      v_nuevo := not exists (select 1 from public.hallados where jugador = j.id and hallazgo = h.id);
      insert into public.hallados (jugador, hallazgo) values (j.id, h.id)
        on conflict (jugador, hallazgo) do update set cantidad = public.hallados.cantidad + 1;
      v_halls := v_halls || jsonb_build_object('id', h.id, 'nuevo', v_nuevo);
    end if;
  end loop;

  -- La pieza única del lugar
  if random() < 0.04 then
    select * into h from public.hallazgos x
     where x.lugar = l.id and x.rareza = 4
       and not exists (select 1 from public.hallados y where y.hallazgo = x.id)
       and not exists (select 1 from public.subastas s where s.hallazgo = x.id and not s.cerrada)
     limit 1 for update;
    if found then
      insert into public.hallados (jugador, hallazgo) values (j.id, h.id);
      v_halls := v_halls || jsonb_build_object('id', h.id, 'nuevo', true);
      v_xp := v_xp + 100;
      insert into public.registro (barrio, texto) values (j.barrio,
        '👑 ¡' || j.nombre || ' encuentra «' || h.nombre || '» en ' || l.nombre || '! Solo hay una en toda la ciudad.');
    end if;
  end if;

  -- Colecciones recién completadas
  for c in select * from public.colecciones k
            where k.premio > 0 and k.id <> all (j.completas)
              and not exists (select 1 from public.hallazgos x
                               where x.coleccion = k.id
                                 and not exists (select 1 from public.hallados y where y.jugador = j.id and y.hallazgo = x.id))
  loop
    v_premio := v_premio + c.premio;
    v_xp := v_xp + 60;
    v_cols := v_cols || to_jsonb(c.id);
    j.completas := j.completas || c.id;
    insert into public.registro (barrio, texto) values (j.barrio,
      '🏆 ' || j.nombre || ' completa la colección «' || c.nombre || '».');
  end loop;

  v_botin := jsonb_build_object('lugar', l.id, 'dinero', v_mon, 'premio', v_premio, 'xp', v_xp,
    'articulos', v_arts, 'hallazgos', v_halls, 'colecciones', v_cols);
  update public.jugadores
     set dinero = dinero + v_mon + v_premio, xp = xp + v_xp, completas = j.completas,
         explora_lugar = null, explora_fin = null, botin = v_botin
   where id = j.id;
  perform privado.avanza(j.id, 'explorar');
  return v_botin;
end $$;

-- Vender a un anticuario todos los objetos repetidos (se conserva uno de cada)
create or replace function public.vender_repetidos()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  v_total int;
begin
  select coalesce(sum((y.cantidad - 1) * x.valor), 0)::int into v_total
    from public.hallados y join public.hallazgos x on x.id = y.hallazgo
   where y.jugador = j.id and y.cantidad > 1;
  if v_total <= 0 then raise exception 'No tienes objetos repetidos que vender.'; end if;
  update public.hallados set cantidad = 1 where jugador = j.id and cantidad > 1;
  update public.jugadores set dinero = dinero + v_total where id = j.id;
  return v_total;
end $$;

-- ---------- Combate ----------
-- Entrenar un atributo en el gimnasio del barrio: 10 de energía. Se progresa
-- más cuanto más contento estás.
create or replace function public.entrenar(p_atributo text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j     public.jugadores := privado.jugador_actual();
  v_sube int;
begin
  perform privado.libre(j);
  if p_atributo not in ('fuerza', 'defensa', 'velocidad', 'destreza') then raise exception 'Ese atributo no existe.'; end if;
  if not exists (select 1 from public.edificios where barrio = j.barrio and tipo = 'gimnasio') then
    raise exception 'Tu barrio no tiene gimnasio: el alcalde puede construir uno.';
  end if;
  if j.energia < 10 then raise exception 'Estás sin fuerzas: entrenar pide 10 de energía.'; end if;
  v_sube := 1 + floor(random() * 2)::int + j.felicidad / 34 + case when privado.evento_ciudad() = 'entrenador' then 1 else 0 end;
  update public.jugadores
     set energia = energia - 10, xp = xp + 2,
         fuerza    = fuerza    + case when p_atributo = 'fuerza'    then v_sube else 0 end,
         defensa   = defensa   + case when p_atributo = 'defensa'   then v_sube else 0 end,
         velocidad = velocidad + case when p_atributo = 'velocidad' then v_sube else 0 end,
         destreza  = destreza  + case when p_atributo = 'destreza'  then v_sube else 0 end
   where id = j.id;
  perform privado.avanza(j.id, 'entrenar');
  return v_sube;
end $$;

-- Atacar a otro vecino (nivel 3 los dos, 25 de energía). La pelea se resuelve
-- por asaltos: la velocidad del que pega contra la destreza del que esquiva
-- decide si acierta; la fuerza contra la defensa, cuánto daño hace.
--  · 'paliza':   el rival pasa 10 min en el hospital y tú ganas experiencia.
--  · 'atraco':   le quitas entre el 5 y el 15 % del dinero que lleve encima
--                (el del banco está a salvo); 5 min de hospital.
--  · 'hospital': lo mandas 30 min al hospital.
-- Si pierdes, el que acaba 15 min en el hospital eres tú. Quien recibe un
-- ataque queda protegido una hora. Si ganas, cobras las recompensas que
-- hubiera por su cabeza.
create or replace function public.atacar(p_objetivo uuid, p_modo text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  o        public.jugadores;
  v_va     int;
  v_vo     int;
  v_pa     float;
  v_po     float;
  v_asalto int := 0;
  v_gana   boolean;
  v_botin  int := 0;
  v_rec    int := 0;
  v_min    int := 0;
  v_da     numeric;
  v_do     numeric;
begin
  perform privado.libre(j);
  if p_modo not in ('paliza', 'atraco', 'hospital') then raise exception 'Esa forma de atacar no existe.'; end if;
  if p_objetivo = j.id then raise exception 'No puedes atacarte a ti mismo.'; end if;
  if privado.nivel(j.xp) < 3 then raise exception 'Para pelear necesitas nivel 3.'; end if;
  if j.energia < 25 then raise exception 'Estás sin fuerzas: atacar pide 25 de energía.'; end if;
  select * into o from public.jugadores where id = p_objetivo for update;
  if not found then raise exception 'Ese vecino no existe.'; end if;
  if privado.nivel(o.xp) < 3 then raise exception '% es nuevo en la ciudad: no se puede atacar a nadie por debajo del nivel 3.', o.nombre; end if;
  if o.hospital_hasta is not null and o.hospital_hasta > now() then raise exception '% ya está en el hospital.', o.nombre; end if;
  if o.carcel_hasta is not null and o.carcel_hasta > now() then raise exception '% está en la cárcel: ahí no llegas.', o.nombre; end if;
  if o.viaje_destino is not null then raise exception '% está de viaje, fuera de la ciudad.', o.nombre; end if;
  if j.banda is not null and j.banda = o.banda then raise exception '% es de tu banda.', o.nombre; end if;
  if o.escudo_hasta is not null and o.escudo_hasta > now() then
    raise exception '% ha sido atacado hace poco y está protegido % min más.', o.nombre,
      ceil(extract(epoch from (o.escudo_hasta - now())) / 60);
  end if;

  v_da := privado.ataque(j) * privado.proteccion(o);
  v_do := privado.ataque(o) * privado.proteccion(j);
  v_va := 100 + 10 * privado.nivel(j.xp);
  v_vo := 100 + 10 * privado.nivel(o.xp);
  v_pa := least(0.85, greatest(0.2, j.velocidad::float / (j.velocidad + o.destreza)));
  v_po := least(0.85, greatest(0.2, o.velocidad::float / (o.velocidad + j.destreza)));
  while v_asalto < 30 and v_va > 0 and v_vo > 0 loop
    v_asalto := v_asalto + 1;
    if random() < v_pa then
      v_vo := v_vo - greatest(1, round((10 + random() * 14) * 2 * j.fuerza / (j.fuerza + o.defensa) * v_da)::int);
    end if;
    if v_vo > 0 and random() < v_po then
      v_va := v_va - greatest(1, round((10 + random() * 14) * 2 * o.fuerza / (o.fuerza + j.defensa) * v_do)::int);
    end if;
  end loop;
  v_gana := case when v_vo <= 0 then true when v_va <= 0 then false else null end;

  update public.jugadores set energia = energia - 25 where id = j.id;
  if v_gana then
    v_min := case p_modo when 'paliza' then 10 when 'atraco' then 5 else 30 end;
    if 'auxilios' = any (o.titulos) then v_min := (v_min + 1) / 2; end if;
    if j.banda is not null then
      update public.bandas set respeto = respeto + 1 where id = j.banda;
      update public.guerras set puntos_a = puntos_a + 1 where not cerrada and fin > now() and atacante = j.banda and defensora = o.banda;
      update public.guerras set puntos_d = puntos_d + 1 where not cerrada and fin > now() and defensora = j.banda and atacante = o.banda;
    end if;
    if p_modo = 'atraco' then
      v_botin := least(2000, (o.dinero * (5 + floor(random() * 11)) / 100)::int);
    end if;
    select coalesce(sum(cantidad), 0)::int into v_rec from public.recompensas where objetivo = o.id;
    delete from public.recompensas where objetivo = o.id;
    update public.jugadores
       set dinero = dinero - v_botin, derrotas = derrotas + 1,
           hospital_hasta = now() + v_min * interval '1 minute',
           escudo_hasta = now() + interval '60 minutes'
     where id = o.id;
    update public.jugadores
       set dinero = dinero + v_botin + v_rec, victorias = victorias + 1,
           xp = xp + case p_modo when 'paliza' then 15 else 8 end,
           fama = least(100, fama + case when p_modo = 'atraco' then 3 else 0 end)
     where id = j.id;
    perform privado.avanza(j.id, 'pelea');
    insert into public.registro (barrio, texto) values (o.barrio,
      '🥊 ' || j.nombre || case p_modo when 'atraco' then ' atraca a ' else ' manda al hospital a ' end || o.nombre
      || case when v_rec > 0 then ' y cobra ' || v_rec || ' ¤ de recompensa.' else '.' end);
  elsif v_gana = false then
    v_min := case when 'auxilios' = any (j.titulos) then 8 else 15 end;
    if o.banda is not null and j.banda is not null then
      update public.guerras set puntos_a = puntos_a + 1 where not cerrada and fin > now() and atacante = o.banda and defensora = j.banda;
      update public.guerras set puntos_d = puntos_d + 1 where not cerrada and fin > now() and defensora = o.banda and atacante = j.banda;
    end if;
    update public.jugadores set derrotas = derrotas + 1, hospital_hasta = now() + v_min * interval '1 minute' where id = j.id;
    update public.jugadores set victorias = victorias + 1, xp = xp + 10, escudo_hasta = now() + interval '60 minutes' where id = o.id;
    insert into public.registro (barrio, texto) values (o.barrio,
      '🥊 ' || j.nombre || ' ataca a ' || o.nombre || ' y acaba en el hospital.');
  else
    update public.jugadores set escudo_hasta = now() + interval '60 minutes' where id = o.id;
  end if;
  insert into public.combates (atacante, defensor, modo, gana, asaltos, botin)
    values (j.id, o.id, p_modo, v_gana, v_asalto, v_botin + v_rec);
  return jsonb_build_object('gana', v_gana, 'asaltos', v_asalto, 'botin', v_botin, 'recompensa', v_rec,
    'minutos', v_min, 'rival', o.nombre, 'vida', greatest(v_va, 0), 'vida_rival', greatest(v_vo, 0));
end $$;

-- Pagar el alta del hospital: 10 ¤ más 5 ¤ por minuto que falte
create or replace function public.curarse()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  v_coste int;
begin
  if j.hospital_hasta is null or j.hospital_hasta <= now() then raise exception 'No estás en el hospital.'; end if;
  v_coste := 10 + 5 * ceil(extract(epoch from (j.hospital_hasta - now())) / 60)::int;
  if j.oficio = 'medico' then v_coste := 0; end if;
  if j.dinero < v_coste then raise exception 'El alta cuesta % ¤ y no te llega.', v_coste; end if;
  update public.jugadores set dinero = dinero - v_coste, hospital_hasta = null where id = j.id;
  update public.barrios set fondos = fondos + v_coste / 2 where id = j.barrio;
  return v_coste;
end $$;

-- Ofrecer una recompensa por la cabeza de otro vecino: la cobra quien le gane una pelea
create or replace function public.poner_recompensa(p_nombre text, p_cantidad int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  o public.jugadores;
begin
  if p_cantidad is null or p_cantidad < 50 or p_cantidad > 5000 then raise exception 'La recompensa tiene que estar entre 50 y 5000 ¤.'; end if;
  select * into o from public.jugadores where lower(nombre) = lower(btrim(p_nombre));
  if not found then raise exception 'No hay ningún vecino con ese nombre.'; end if;
  if o.id = j.id then raise exception 'No puedes ponerte precio a ti mismo.'; end if;
  if j.dinero < p_cantidad then raise exception 'No llevas tanto dinero encima.'; end if;
  update public.jugadores set dinero = dinero - p_cantidad where id = j.id;
  insert into public.recompensas (objetivo, autor, cantidad) values (o.id, j.id, p_cantidad);
  insert into public.registro (barrio, texto) values (o.barrio,
    '💰 Alguien ofrece ' || p_cantidad || ' ¤ de recompensa por ' || o.nombre || '.');
end $$;

-- ---------- Viajes ----------
-- Se paga el billete y el personaje sale de la ciudad: hasta que vuelva no
-- puede trabajar, entrenar, explorar ni pelear (y nadie puede atacarle).
create or replace function public.viajar(p_destino text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  d public.destinos;
begin
  perform privado.libre(j);
  select * into d from public.destinos where id = p_destino;
  if not found then raise exception 'Ese destino no existe.'; end if;
  if privado.nivel(j.xp) < d.nivel then raise exception 'Para viajar a % necesitas nivel %.', d.nombre, d.nivel; end if;
  if j.dinero < d.billete then raise exception 'El billete cuesta % ¤ y no te llega.', d.billete; end if;
  update public.jugadores
     set dinero = dinero - d.billete, viaje_destino = d.id, viaje_fase = 'ida',
         viaje_hasta = now() + d.minutos * privado.rapidez(j) * interval '1 minute'
   where id = j.id;
  update public.barrios set fondos = fondos + d.billete / 2 where id = j.barrio;
end $$;

create or replace function public.comprar_mercancia(p_id text, p_cantidad int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j      public.jugadores := privado.jugador_actual();
  m      public.mercancias;
  v_cabe int;
  v_hay  int;
begin
  if j.viaje_fase is distinct from 'ida' or j.viaje_hasta > now() then raise exception 'Solo puedes comprar cuando hayas llegado a tu destino.'; end if;
  select * into m from public.mercancias where id = p_id and destino = j.viaje_destino;
  if not found then raise exception 'Eso no se vende aquí.'; end if;
  if p_cantidad is null or p_cantidad < 1 then raise exception 'Indica cuántas unidades quieres.'; end if;
  v_cabe := privado.cabe(j);
  select coalesce(sum(cantidad), 0)::int into v_hay from public.maleta where jugador = j.id;
  if v_hay + p_cantidad > v_cabe then raise exception 'En la maleta solo caben % cosas y llevas %.', v_cabe, v_hay; end if;
  if j.dinero < m.compra * p_cantidad then raise exception 'No te llega: son % ¤.', m.compra * p_cantidad; end if;
  update public.jugadores set dinero = dinero - m.compra * p_cantidad where id = j.id;
  insert into public.maleta (jugador, mercancia, cantidad) values (j.id, m.id, p_cantidad)
    on conflict (jugador, mercancia) do update set cantidad = public.maleta.cantidad + excluded.cantidad;
end $$;

create or replace function public.regresar()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  d public.destinos;
begin
  if j.viaje_fase is distinct from 'ida' then raise exception 'No estás en ningún destino.'; end if;
  if j.viaje_hasta > now() then raise exception 'Todavía vas de camino.'; end if;
  select * into d from public.destinos where id = j.viaje_destino;
  update public.jugadores set viaje_fase = 'vuelta', viaje_hasta = now() + coalesce(d.minutos, 1) * privado.rapidez(j) * interval '1 minute' where id = j.id;
end $$;

-- De vuelta en la ciudad, un mayorista compra todo lo que traes en la maleta
create or replace function public.vender_maleta()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  v_total int;
begin
  if j.viaje_destino is not null then raise exception 'Vende cuando estés de vuelta en la ciudad.'; end if;
  select coalesce(sum(x.cantidad * m.venta), 0)::int into v_total
    from public.maleta x join public.mercancias m on m.id = x.mercancia where x.jugador = j.id;
  if v_total <= 0 then raise exception 'Tu maleta está vacía.'; end if;
  if j.oficio = 'comerciante' then v_total := round(v_total * 1.15); end if;
  delete from public.maleta where jugador = j.id;
  update public.jugadores set dinero = dinero + v_total, xp = xp + 10 where id = j.id;
  perform privado.avanza(j.id, 'viaje');
  return v_total;
end $$;

-- ---------- Taller de vehículos ----------
-- Las mejoras se compran una vez y valen para cualquier vehículo que lleves puesto.
create or replace function public.mejorar_vehiculo(p_mejora text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  m public.mejoras;
begin
  select * into m from public.mejoras where id = p_mejora;
  if not found then raise exception 'Esa mejora no existe.'; end if;
  m.precio := round(m.precio * case when j.oficio = 'mecanico' then 0.7 else 1 end * case when privado.evento_ciudad() = 'rebajas' then 0.8 else 1 end);
  if m.id = any (j.tuning) then raise exception 'Ya tienes montado: %.', m.nombre; end if;
  if privado.tiene(j.id, 'bici') + privado.tiene(j.id, 'patinete') + privado.tiene(j.id, 'coche') < 1 then
    raise exception 'Primero necesitas un vehículo: fabrícalo o cómpralo en una tienda de vehículos.';
  end if;
  if privado.nivel(j.xp) < m.nivel then raise exception '% pide nivel %.', m.nombre, m.nivel; end if;
  if j.dinero < m.precio then raise exception 'El taller cobra % ¤ y no te llega.', m.precio; end if;
  update public.jugadores set dinero = dinero - m.precio, tuning = tuning || m.id where id = j.id;
  update public.barrios set fondos = fondos + m.precio / 4 where id = j.barrio;
end $$;

-- ---------- Mercado negro: armas y protecciones ----------
create or replace function public.comprar_arma(p_arma text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  a public.armas;
begin
  select * into a from public.armas where id = p_arma;
  if not found then raise exception 'Eso no se vende aquí.'; end if;
  if privado.evento_ciudad() = 'rebajas' then a.precio := round(a.precio * 0.8); end if;
  if exists (select 1 from public.arsenal where jugador = j.id and arma = a.id) then raise exception 'Ya tienes: %.', a.nombre; end if;
  if privado.nivel(j.xp) < a.nivel then raise exception '% pide nivel %.', a.nombre, a.nivel; end if;
  if j.fama < a.fama then raise exception 'A ti no te venden eso todavía: necesitas % de fama criminal.', a.fama; end if;
  if j.dinero < a.precio then raise exception 'Cuesta % ¤ y no te llega.', a.precio; end if;
  insert into public.arsenal (jugador, arma) values (j.id, a.id);
  -- Lo recién comprado se equipa si es mejor que lo que llevas
  update public.jugadores x
     set dinero = dinero - a.precio,
         arma = case when a.tipo = 'arma' and coalesce((select bono from public.armas where id = x.arma), 0) < a.bono then a.id else x.arma end,
         armadura = case when a.tipo = 'armadura' and coalesce((select bono from public.armas where id = x.armadura), 0) < a.bono then a.id else x.armadura end
   where x.id = j.id;
end $$;

-- Equipar algo del arsenal; con el mismo objeto otra vez, se guarda
create or replace function public.equipar(p_arma text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  a public.armas;
begin
  select a2.* into a from public.armas a2 join public.arsenal s on s.arma = a2.id where s.jugador = j.id and a2.id = p_arma;
  if not found then raise exception 'No tienes eso.'; end if;
  if a.tipo = 'arma' then
    update public.jugadores set arma = case when arma = a.id then null else a.id end where id = j.id;
  else
    update public.jugadores set armadura = case when armadura = a.id then null else a.id end where id = j.id;
  end if;
end $$;

-- ---------- Golpes en equipo ----------
-- La banda prepara un golpe grande: cada miembro se apunta con un papel y el que lo planeó da la orden.
--   joyeria: 3 personas, 45 % de base, 2400–3600 ¤      furgon: 4 personas, 35 % de base, 5000–8000 ¤
-- Suman: el conductor con vehículo (+6, o +12 con coche), el vigilante por destreza y el cerrajero por
-- velocidad (hasta +10 cada uno), el músculo por su arma (hasta +12) y cada persona de más (+3).
create or replace function public.planear_golpe(p_tipo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare j public.jugadores := privado.jugador_actual();
begin
  if j.banda is null then raise exception 'Los golpes grandes se dan en banda.'; end if;
  if p_tipo not in ('joyeria', 'furgon') then raise exception 'Ese golpe no existe.'; end if;
  if privado.nivel(j.xp) < 4 then raise exception 'Para planear un golpe necesitas nivel 4.'; end if;
  if j.oficio = 'policia' then raise exception 'Eres policía: tú no planeas golpes.'; end if;
  if exists (select 1 from public.planes where banda = j.banda) then raise exception 'Tu banda ya tiene un golpe en preparación.'; end if;
  insert into public.planes (banda, tipo, jefe) values (j.banda, p_tipo, j.id);
  insert into public.charla (banda, jugador, nombre, texto) values (j.banda, null, 'Aviso',
    j.nombre || ' prepara un golpe: ' || case p_tipo when 'joyeria' then 'la joyería' else 'el furgón blindado' end || '. Apuntaos con un papel.');
end $$;

create or replace function public.apuntarse_golpe(p_papel text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  p public.planes;
begin
  perform privado.libre(j);
  if p_papel not in ('conductor', 'vigilante', 'cerrajero', 'musculo') then raise exception 'Ese papel no existe.'; end if;
  select * into p from public.planes where banda = j.banda for update;
  if not found then raise exception 'Tu banda no tiene ningún golpe en preparación.'; end if;
  if privado.nivel(j.xp) < 4 then raise exception 'Para entrar en el golpe necesitas nivel 4.'; end if;
  if j.oficio = 'policia' then raise exception 'Eres policía: no puedes entrar en el golpe.'; end if;
  if j.energia < 30 then raise exception 'El golpe pide 30 de energía.'; end if;
  if exists (select 1 from jsonb_each_text(p.equipo) e where e.value = p_papel and e.key <> j.id::text) then raise exception 'Ese papel ya está cogido.'; end if;
  update public.planes set equipo = equipo || jsonb_build_object(j.id::text, p_papel) where banda = p.banda;
end $$;

create or replace function public.cancelar_golpe()
returns void
language plpgsql security definer set search_path = ''
as $$
declare j public.jugadores := privado.jugador_actual();
begin
  delete from public.planes p where p.banda = j.banda
     and (p.jefe = j.id or exists (select 1 from public.bandas b where b.id = p.banda and b.jefe = j.id));
  if not found then raise exception 'Solo quien planeó el golpe (o el jefe de la banda) puede cancelarlo.'; end if;
end $$;

create or replace function public.ejecutar_golpe()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  p       public.planes;
  m       record;
  v_ids   uuid[] := '{}';
  v_min   int;
  v_p     numeric;
  v_botin int;
  v_parte int;
  v_carcel int;
  v_ok    boolean;
begin
  select * into p from public.planes where banda = j.banda for update;
  if not found then raise exception 'Tu banda no tiene ningún golpe en preparación.'; end if;
  if p.jefe <> j.id then raise exception 'La orden la da quien planeó el golpe.'; end if;
  v_min := case p.tipo when 'joyeria' then 3 else 4 end;
  v_p := case p.tipo when 'joyeria' then 0.45 else 0.35 end;
  v_carcel := case p.tipo when 'joyeria' then 30 else 45 end;
  for m in select x.*, e.value as papel from jsonb_each_text(p.equipo) e join public.jugadores x on x.id = e.key::uuid
            where x.banda = p.banda and x.energia >= 30 and x.viaje_destino is null
              and (x.carcel_hasta is null or x.carcel_hasta <= now()) and (x.hospital_hasta is null or x.hospital_hasta <= now())
            for update of x loop
    v_ids := v_ids || m.id;
    v_p := v_p + case m.papel
      when 'conductor' then case coalesce(m.aspecto ->> 'vehiculo', '') when '' then 0 when 'coche' then 0.12 else 0.06 end
      when 'vigilante' then least(0.10, m.destreza / 1000.0)
      when 'cerrajero' then least(0.10, m.velocidad / 1000.0)
      else least(0.12, coalesce((select a.bono from public.armas a where a.id = m.arma), 0) / 400.0) end;
  end loop;
  if coalesce(array_length(v_ids, 1), 0) < v_min then
    raise exception 'Hacen falta % personas listas (libres y con 30 de energía) y sois %.', v_min, coalesce(array_length(v_ids, 1), 0);
  end if;
  v_p := least(0.9, v_p + 0.03 * (array_length(v_ids, 1) - v_min));
  v_ok := random() < v_p;
  delete from public.planes where banda = p.banda;
  if v_ok then
    v_botin := case p.tipo when 'joyeria' then 2400 + floor(random() * 1201)::int else 5000 + floor(random() * 3001)::int end;
    if privado.evento_ciudad() = 'furgon' then v_botin := round(v_botin * 1.5); end if;
    v_parte := v_botin / array_length(v_ids, 1);
    update public.jugadores set energia = energia - 30, dinero = dinero + v_parte, fama = least(100, fama + 8), xp = xp + 20 where id = any (v_ids);
    update public.bandas set respeto = respeto + 5 where id = p.banda;
    insert into public.registro (barrio, texto)
      select j.barrio, '💰 «' || b.nombre || '» da el golpe ' || case p.tipo when 'joyeria' then 'de la joyería' else 'del furgón blindado' end || ' y se reparte ' || v_botin || ' ¤.' from public.bandas b where b.id = p.banda;
  else
    v_parte := 0;
    update public.jugadores set energia = energia - 30, fama = least(100, fama + 4), felicidad = greatest(0, felicidad - 10),
           carcel_hasta = now() + v_carcel * interval '1 minute' where id = any (v_ids);
    insert into public.registro (barrio, texto)
      select j.barrio, '🚔 El golpe de «' || b.nombre || '» sale mal: ' || array_length(v_ids, 1) || ' detenidos, ' || v_carcel || ' minutos de cárcel.' from public.bandas b where b.id = p.banda;
  end if;
  insert into public.charla (banda, jugador, nombre, texto) values (p.banda, null, 'Aviso',
    case when v_ok then 'Golpe limpio: ' || v_parte || ' ¤ por cabeza.' else 'Nos han pillado. A la cárcel ' || v_carcel || ' minutos.' end);
  return jsonb_build_object('ok', v_ok, 'parte', v_parte, 'gente', array_length(v_ids, 1), 'carcel', v_carcel, 'prob', round(v_p * 100));
end $$;

-- ---------- Subastas de objetos de colección ----------
create or replace function public.subastar(p_hallazgo text, p_salida int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  v_plazo interval := case when to_regnamespace('solo') is null then interval '24 hours' else interval '2 hours' end;
begin
  if p_salida is null or p_salida < 10 or p_salida > 100000 then raise exception 'El precio de salida debe estar entre 10 y 100000 ¤.'; end if;
  if (select count(*) from public.subastas where vendedor = j.id and not cerrada) >= 3 then raise exception 'Solo puedes tener 3 subastas abiertas a la vez.'; end if;
  update public.hallados set cantidad = cantidad - 1 where jugador = j.id and hallazgo = p_hallazgo and cantidad > 1;
  if not found then
    delete from public.hallados where jugador = j.id and hallazgo = p_hallazgo;
    if not found then raise exception 'No tienes ese objeto.'; end if;
  end if;
  insert into public.subastas (vendedor, hallazgo, salida, fin) values (j.id, p_hallazgo, p_salida, now() + v_plazo);
  insert into public.registro (barrio, texto)
    select j.barrio, '🔨 ' || j.nombre || ' saca a subasta «' || h.nombre || '» desde ' || p_salida || ' ¤.' from public.hallazgos h where h.id = p_hallazgo;
end $$;

-- Pujar: el dinero queda retenido y se devuelve si alguien te supera (cada puja, un 5 % más como mínimo)
create or replace function public.pujar(p_subasta bigint, p_cantidad int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  s public.subastas;
  v_min int;
  v_pago int;
begin
  select * into s from public.subastas where id = p_subasta for update;
  if not found or s.cerrada or s.fin <= now() then raise exception 'Esa subasta ya ha terminado.'; end if;
  if s.vendedor = j.id then raise exception 'No puedes pujar en tu propia subasta.'; end if;
  v_min := case when s.pujador is null then s.salida else s.puja + greatest(1, s.puja / 20) end;
  if p_cantidad is null or p_cantidad < v_min then raise exception 'La puja mínima ahora es de % ¤.', v_min; end if;
  v_pago := p_cantidad - case when s.pujador = j.id then s.puja else 0 end;
  if j.dinero < v_pago then raise exception 'No llevas tanto dinero encima.'; end if;
  if s.pujador is not null and s.pujador <> j.id then update public.jugadores set dinero = dinero + s.puja where id = s.pujador; end if;
  update public.jugadores set dinero = dinero - v_pago where id = j.id;
  update public.subastas set puja = p_cantidad, pujador = j.id, fin = greatest(fin, now() + interval '5 minutes') where id = s.id;
end $$;

-- ---------- Préstamos entre vecinos ----------
create or replace function public.ofrecer_prestamo(p_nombre text, p_cantidad int, p_interes int, p_dias int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  o uuid;
begin
  if p_cantidad is null or p_cantidad < 50 or p_cantidad > 20000 then raise exception 'Se puede prestar entre 50 y 20000 ¤.'; end if;
  if p_interes is null or p_interes < 0 or p_interes > 50 then raise exception 'El interés va del 0 al 50 %%.'; end if;
  if p_dias is null or p_dias < 1 or p_dias > 14 then raise exception 'El plazo va de 1 a 14 días.'; end if;
  select id into o from public.jugadores where lower(nombre) = lower(btrim(coalesce(p_nombre, '')));
  if not found then raise exception 'No hay ningún vecino con ese nombre.'; end if;
  if o = j.id then raise exception 'No puedes prestarte a ti mismo.'; end if;
  if (select count(*) from public.prestamos where de = j.id and estado = 'ofrecido') >= 5 then raise exception 'Tienes demasiadas ofertas pendientes: retira alguna.'; end if;
  if j.dinero < p_cantidad then raise exception 'No llevas tanto dinero encima.'; end if;
  update public.jugadores set dinero = dinero - p_cantidad where id = j.id;
  insert into public.prestamos (de, a, cantidad, devolver, dias) values (j.id, o, p_cantidad, round(p_cantidad * (1 + p_interes / 100.0)), p_dias);
end $$;

-- Quien recibe la oferta la acepta o la rechaza; quien la hizo puede retirarla mientras no se acepte
create or replace function public.responder_prestamo(p_id bigint, p_acepta boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  p public.prestamos;
begin
  select * into p from public.prestamos where id = p_id and estado = 'ofrecido' and (a = j.id or de = j.id) for update;
  if not found then raise exception 'Esa oferta ya no está disponible.'; end if;
  if coalesce(p_acepta, false) and p.a = j.id then
    update public.jugadores set dinero = dinero + p.cantidad where id = j.id;
    update public.prestamos set estado = 'activo', vence = now() + p.dias * interval '1 day' where id = p.id;
  else
    if coalesce(p_acepta, false) then raise exception 'Tu propia oferta solo puedes retirarla.'; end if;
    update public.jugadores set dinero = dinero + p.cantidad where id = p.de;
    delete from public.prestamos where id = p.id;
  end if;
end $$;

-- Devolver (todo o lo que lleves encima)
create or replace function public.devolver_prestamo(p_id bigint)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  p public.prestamos;
  v int;
begin
  select * into p from public.prestamos where id = p_id and a = j.id and estado in ('activo', 'moroso') for update;
  if not found then raise exception 'No tienes ese préstamo pendiente.'; end if;
  v := least(p.devolver, j.dinero);
  if v <= 0 then raise exception 'No llevas dinero encima para devolver.'; end if;
  update public.jugadores set dinero = dinero - v where id = j.id;
  update public.jugadores set dinero = dinero + v where id = p.de;
  update public.prestamos set devolver = devolver - v, estado = case when devolver - v <= 0 then 'pagado' else estado end where id = p.id;
  return v;
end $$;

-- ---------- Parejas y socios ----------
-- Pareja: +5 de energía máxima para los dos (el anillo cuesta 500 ¤).
-- Socio: +5 % de sueldo para los dos (la notaría cuesta 300 ¤).
create or replace function public.proponer(p_nombre text, p_tipo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  o public.jugadores;
  v_coste int;
begin
  if p_tipo not in ('pareja', 'socio', 'padrino') then raise exception 'Eso no se puede proponer.'; end if;
  select * into o from public.jugadores where lower(nombre) = lower(btrim(coalesce(p_nombre, '')));
  if not found then raise exception 'No hay ningún vecino con ese nombre.'; end if;
  if o.id = j.id then raise exception 'Eso tendrá que ser con otra persona.'; end if;
  if p_tipo = 'padrino' then
    -- Quien propone es el veterano: se ofrece a apadrinar a un novato
    if privado.nivel(j.xp) < 6 then raise exception 'Para apadrinar a alguien necesitas nivel 6.'; end if;
    if privado.nivel(o.xp) >= 4 then raise exception '% ya no es novato: solo se apadrina por debajo del nivel 4.', o.nombre; end if;
    if o.padrino is not null then raise exception '% ya tiene o ha tenido padrino.', o.nombre; end if;
    if (select count(*) from public.jugadores x where x.padrino = j.id and not x.padrino_pagado) >= 3 then raise exception 'Ya tienes tres ahijados: espera a que alguno se gradúe.'; end if;
    if exists (select 1 from public.propuestas where de = j.id and tipo = 'padrino') then raise exception 'Ya tienes una oferta de padrino pendiente: retírala antes.'; end if;
    insert into public.propuestas (de, a, tipo) values (j.id, o.id, 'padrino');
    return;
  end if;
  if (p_tipo = 'pareja' and j.pareja is not null) or (p_tipo = 'socio' and j.socio is not null) then raise exception 'Ya tienes %: rompe antes el vínculo.', p_tipo; end if;
  if (p_tipo = 'pareja' and o.pareja is not null) or (p_tipo = 'socio' and o.socio is not null) then raise exception '% ya tiene %.', o.nombre, p_tipo; end if;
  if exists (select 1 from public.propuestas where de = j.id and tipo = p_tipo) then raise exception 'Ya tienes una propuesta pendiente: retírala antes.'; end if;
  v_coste := case p_tipo when 'pareja' then 500 else 300 end;
  if j.dinero < v_coste then raise exception 'Hacen falta % ¤ y no te llega.', v_coste; end if;
  update public.jugadores set dinero = dinero - v_coste where id = j.id;
  insert into public.propuestas (de, a, tipo) values (j.id, o.id, p_tipo);
end $$;

-- Responder a una propuesta recibida, o retirar la propia (p_acepta = false)
create or replace function public.responder_propuesta(p_nombre text, p_tipo text, p_acepta boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  o public.jugadores;
begin
  select * into o from public.jugadores where lower(nombre) = lower(btrim(coalesce(p_nombre, ''))) for update;
  if not found then raise exception 'No hay ningún vecino con ese nombre.'; end if;
  if not coalesce(p_acepta, false) then
    delete from public.propuestas where tipo = p_tipo and ((de = o.id and a = j.id) or (de = j.id and a = o.id));
    if not found then raise exception 'No hay ninguna propuesta pendiente con %.', o.nombre; end if;
    return;
  end if;
  delete from public.propuestas where tipo = p_tipo and de = o.id and a = j.id;
  if not found then raise exception '% no te ha propuesto nada.', o.nombre; end if;
  if p_tipo = 'padrino' then
    if j.padrino is not null then raise exception 'Ya tienes o has tenido padrino.'; end if;
    if privado.nivel(j.xp) >= 6 then raise exception 'Ya no te hace falta padrino.'; end if;
    update public.jugadores set padrino = o.id, padrino_pagado = false where id = j.id;
    insert into public.registro (barrio, texto) values (j.barrio, '🎓 ' || o.nombre || ' apadrina a ' || j.nombre || ' y le enseña cómo va la ciudad.');
    delete from public.propuestas where tipo = 'padrino' and a = j.id;
    return;
  elsif p_tipo = 'pareja' then
    if j.pareja is not null or o.pareja is not null then raise exception 'Uno de los dos ya tiene pareja.'; end if;
    update public.jugadores set pareja = case when id = j.id then o.id else j.id end, felicidad = least(100, felicidad + 20) where id in (j.id, o.id);
    insert into public.registro (barrio, texto) values (j.barrio, '💍 ' || o.nombre || ' y ' || j.nombre || ' se casan. ¡Vivan los novios!');
  else
    if j.socio is not null or o.socio is not null then raise exception 'Uno de los dos ya tiene socio.'; end if;
    update public.jugadores set socio = case when id = j.id then o.id else j.id end where id in (j.id, o.id);
    insert into public.registro (barrio, texto) values (j.barrio, '🤝 ' || o.nombre || ' y ' || j.nombre || ' se hacen socios.');
  end if;
  delete from public.propuestas where tipo = p_tipo and (de in (j.id, o.id) or a in (j.id, o.id));
end $$;

create or replace function public.romper(p_tipo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  v_otro uuid;
begin
  if p_tipo = 'pareja' then
    v_otro := j.pareja;
    if v_otro is null then raise exception 'No tienes pareja.'; end if;
    update public.jugadores set pareja = null, felicidad = greatest(0, felicidad - 15) where id in (j.id, v_otro);
  elsif p_tipo = 'socio' then
    v_otro := j.socio;
    if v_otro is null then raise exception 'No tienes socio.'; end if;
    update public.jugadores set socio = null where id in (j.id, v_otro);
  elsif p_tipo = 'padrino' then
    v_otro := j.padrino;
    if v_otro is null or j.padrino_pagado then raise exception 'No tienes padrino del que despedirte.'; end if;
    update public.jugadores set padrino = null where id = j.id;
    insert into public.registro (barrio, texto)
      select j.barrio, '🎓 ' || j.nombre || ' deja de ser ahijado de ' || x.nombre || '.' from public.jugadores x where x.id = v_otro;
    return;
  else raise exception 'Eso no existe.';
  end if;
  insert into public.registro (barrio, texto)
    select j.barrio, case p_tipo when 'pareja' then '💔 ' else '📄 ' end || j.nombre || ' y ' || x.nombre || case p_tipo when 'pareja' then ' se separan.' else ' disuelven su sociedad.' end
      from public.jugadores x where x.id = v_otro;
end $$;

-- ---------- Cofre semanal ----------
-- Con 15 misiones cobradas en la semana se abre un cofre: de 300 a 700 ¤ y 40 de experiencia
create or replace function public.abrir_cofre()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  v int;
begin
  if j.semana ->> 'sem' is distinct from privado.semana() or coalesce((j.semana ->> 'n')::int, 0) < 15 then
    raise exception 'El cofre se abre con 15 misiones cobradas en la semana.';
  end if;
  if coalesce((j.semana ->> 'abierto')::boolean, false) then raise exception 'Ya has abierto el cofre de esta semana.'; end if;
  v := 300 + floor(random() * 401)::int;
  update public.jugadores set dinero = dinero + v, xp = xp + 40, semana = jsonb_set(semana, '{abierto}', 'true'::jsonb) where id = j.id;
  return v;
end $$;

-- ---------- Propiedades que rinden solas ----------
create or replace function public.comprar_inmueble(p_inmueble text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  i public.inmuebles;
begin
  select * into i from public.inmuebles where id = p_inmueble;
  if not found then raise exception 'Esa propiedad no existe.'; end if;
  if exists (select 1 from public.propiedades where jugador = j.id and inmueble = i.id) then raise exception 'Ya tienes: %.', i.nombre; end if;
  if privado.nivel(j.xp) < i.nivel then raise exception '% pide nivel %.', i.nombre, i.nivel; end if;
  if j.dinero < i.precio then raise exception 'Cuesta % ¤ y no te llega.', i.precio; end if;
  update public.jugadores set dinero = dinero - i.precio where id = j.id;
  update public.barrios set fondos = fondos + i.precio / 10 where id = j.barrio;
  insert into public.propiedades (jugador, inmueble) values (j.id, i.id);
  insert into public.registro (barrio, texto) values (j.barrio, '🔑 ' || j.nombre || ' compra una propiedad: ' || i.nombre || '.');
end $$;

-- Cobrar las rentas: cada propiedad paga por hora completa y solo acumula hasta su tope
create or replace function public.recoger_rentas()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  r       record;
  v_h     int;
  v_total int := 0;
begin
  for r in select p.inmueble, p.recogido, i.renta, i.tope from public.propiedades p join public.inmuebles i on i.id = p.inmueble
            where p.jugador = j.id for update of p loop
    v_h := floor(extract(epoch from (now() - r.recogido)) / 3600)::int;
    if v_h < 1 then continue; end if;
    v_total := v_total + r.renta * least(v_h, r.tope);
    update public.propiedades
       set recogido = case when v_h >= r.tope then now() else r.recogido + v_h * interval '1 hour' end
     where jugador = j.id and inmueble = r.inmueble;
  end loop;
  if v_total <= 0 then raise exception 'Todavía no hay rentas que cobrar: se pagan por hora completa.'; end if;
  update public.jugadores set dinero = dinero + v_total where id = j.id;
  return v_total;
end $$;

-- ---------- Oficios ----------
-- A nivel 5 se elige oficio. El primero es gratis; cambiar cuesta 2000 ¤.
--   comerciante: vende la maleta un 15 % más cara      mecanico: mejoras un 30 % más baratas y trayectos un 5 % más cortos
--   medico: su alta es gratis y cobra por atender a otros      policia: detiene a quien tiene fama criminal (y no puede dar golpes)
create or replace function public.elegir_oficio(p_oficio text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  v_coste int;
begin
  if p_oficio not in ('comerciante', 'mecanico', 'medico', 'policia') then raise exception 'Ese oficio no existe.'; end if;
  if privado.nivel(j.xp) < 5 then raise exception 'Los oficios se eligen a nivel 5.'; end if;
  if j.oficio = p_oficio then raise exception 'Ese ya es tu oficio.'; end if;
  if p_oficio = 'policia' and j.fama >= 10 then raise exception 'Con % de fama criminal no te admiten en la policía: bájala de 10.', j.fama; end if;
  v_coste := case when j.oficio is null then 0 else 2000 end;
  if j.dinero < v_coste then raise exception 'Cambiar de oficio cuesta % ¤ y no te llega.', v_coste; end if;
  update public.jugadores set dinero = dinero - v_coste, oficio = p_oficio, oficio_cambios = oficio_cambios + 1 where id = j.id;
  insert into public.registro (barrio, texto) values (j.barrio, '🎓 ' || j.nombre || ' empieza a trabajar de ' ||
    case p_oficio when 'comerciante' then 'comerciante' when 'mecanico' then 'mecánico' when 'medico' then 'médico' else 'policía' end || '.');
end $$;

-- El médico da el alta a un vecino hospitalizado y cobra del ayuntamiento
create or replace function public.atender(p_nombre text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  o public.jugadores;
  v int;
begin
  perform privado.libre(j);
  if j.oficio is distinct from 'medico' then raise exception 'Solo los médicos pueden dar altas.'; end if;
  if j.energia < 10 then raise exception 'Estás sin fuerzas: atender pide 10 de energía.'; end if;
  select * into o from public.jugadores where lower(nombre) = lower(trim(p_nombre)) for update;
  if not found then raise exception 'No hay ningún vecino con ese nombre.'; end if;
  if o.id = j.id then raise exception 'A ti ya te sale gratis el alta.'; end if;
  if o.hospital_hasta is null or o.hospital_hasta <= now() then raise exception '% no está en el hospital.', o.nombre; end if;
  v := least(150, 20 + 3 * ceil(extract(epoch from (o.hospital_hasta - now())) / 60)::int);
  update public.jugadores set hospital_hasta = null where id = o.id;
  update public.jugadores set energia = energia - 10, dinero = dinero + v, xp = xp + 5 where id = j.id;
  insert into public.registro (barrio, texto) values (o.barrio, '🩺 ' || j.nombre || ' da el alta a ' || o.nombre || '.');
  return v;
end $$;

-- El policía intenta detener a alguien con fama criminal (20 o más)
create or replace function public.detener(p_nombre text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  o public.jugadores;
  v_p float;
  v   int;
begin
  perform privado.libre(j);
  if j.oficio is distinct from 'policia' then raise exception 'Solo la policía puede detener a alguien.'; end if;
  if j.energia < 20 then raise exception 'Estás sin fuerzas: una detención pide 20 de energía.'; end if;
  select * into o from public.jugadores where lower(nombre) = lower(trim(p_nombre)) for update;
  if not found then raise exception 'No hay ningún vecino con ese nombre.'; end if;
  if o.id = j.id then raise exception 'No puedes detenerte a ti mismo.'; end if;
  if o.fama < 20 then raise exception '% no tiene bastante fama criminal para una orden de detención (hacen falta 20).', o.nombre; end if;
  if o.carcel_hasta is not null and o.carcel_hasta > now() then raise exception '% ya está en la cárcel.', o.nombre; end if;
  if o.hospital_hasta is not null and o.hospital_hasta > now() then raise exception '% está en el hospital.', o.nombre; end if;
  if o.viaje_destino is not null then raise exception '% está de viaje, fuera de la ciudad.', o.nombre; end if;
  if o.escudo_hasta is not null and o.escudo_hasta > now() then raise exception '% ha tenido lío hace poco: espera a que se confíe.', o.nombre; end if;
  v_p := least(0.85, greatest(0.2, 0.15 + (j.velocidad + j.destreza)::float / (j.velocidad + j.destreza + o.velocidad + o.destreza)));
  update public.jugadores set energia = energia - 20 where id = j.id;
  if random() < v_p then
    v := 4 * o.fama;
    update public.jugadores set carcel_hasta = now() + interval '15 minutes', fama = greatest(0, fama - 10),
           escudo_hasta = now() + interval '60 minutes' where id = o.id;
    update public.jugadores set dinero = dinero + v, xp = xp + 12 where id = j.id;
    perform privado.avanza(j.id, 'pelea');
    insert into public.registro (barrio, texto) values (o.barrio, '🚓 El agente ' || j.nombre || ' detiene a ' || o.nombre || ': 15 minutos de cárcel.');
    return jsonb_build_object('ok', true, 'premio', v, 'nombre', o.nombre);
  end if;
  update public.jugadores set hospital_hasta = now() + interval '5 minutes' where id = j.id;
  update public.jugadores set escudo_hasta = now() + interval '30 minutes' where id = o.id;
  insert into public.registro (barrio, texto) values (o.barrio, '🚓 ' || o.nombre || ' se le escapa al agente ' || j.nombre || '.');
  return jsonb_build_object('ok', false, 'premio', 0, 'nombre', o.nombre);
end $$;

-- ---------- La sede de la banda ----------
-- El jefe puede mudar la banda a otra sede; se paga con los fondos de la banda
create or replace function public.mudar_sede(p_sede text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  b public.bandas;
  s public.sedes;
  n int;
begin
  if j.banda is null then raise exception 'No estás en ninguna banda.'; end if;
  select * into b from public.bandas where id = j.banda for update;
  if b.jefe is distinct from j.id then raise exception 'Solo el jefe decide dónde se reúne la banda.'; end if;
  select * into s from public.sedes where id = p_sede;
  if not found then raise exception 'Esa sede no existe.'; end if;
  if s.id = b.sede then raise exception 'La banda ya se reúne ahí.'; end if;
  select count(*) into n from public.jugadores where banda = b.id;
  if n > s.plazas then raise exception 'Sois % y en % solo caben %.', n, s.nombre, s.plazas; end if;
  if b.fondos < s.precio then raise exception '% cuesta % ¤ y la banda tiene % ¤ en fondos.', s.nombre, s.precio, b.fondos; end if;
  update public.bandas set fondos = fondos - s.precio, sede = s.id where id = b.id;
  insert into public.charla (banda, jugador, nombre, texto) values (b.id, null, 'Aviso', j.nombre || ' ha mudado la banda: nueva sede, ' || s.nombre || '.');
  insert into public.registro (barrio, texto) values (j.barrio, '🤝 «' || b.nombre || '» estrena sede: ' || s.icono || ' ' || s.nombre || '.');
end $$;

-- Pasarse por la sede una vez al día: sube el ánimo y, según la sede, la energía
create or replace function public.reunirse()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  s public.sedes;
begin
  perform privado.libre(j);
  if j.banda is null then raise exception 'No estás en ninguna banda.'; end if;
  if j.reunion_dia = current_date then raise exception 'Hoy ya te has pasado por la sede: vuelve mañana.'; end if;
  select x.* into s from public.sedes x join public.bandas b on b.sede = x.id where b.id = j.banda;
  if not found then raise exception 'Tu banda no tiene sede.'; end if;
  update public.jugadores
     set felicidad = least(100, felicidad + s.animo),
         energia = greatest(energia, least(privado.emax(j), energia + s.descanso)),
         reunion_dia = current_date
   where id = j.id;
  return jsonb_build_object('animo', s.animo, 'descanso', s.descanso, 'sede', s.nombre);
end $$;

-- Hablar en la sala de reuniones (solo lo ven los miembros)
create or replace function public.decir_banda(p_texto text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  v_texto text := btrim(coalesce(p_texto, ''));
begin
  if j.banda is null then raise exception 'No estás en ninguna banda.'; end if;
  if char_length(v_texto) < 1 or char_length(v_texto) > 200 then
    raise exception 'El mensaje debe tener entre 1 y 200 caracteres.';
  end if;
  if exists (select 1 from public.charla where jugador = j.id and t > now() - interval '3 seconds') then
    raise exception 'Espera un momento antes de escribir otra vez.';
  end if;
  insert into public.charla (banda, jugador, nombre, texto) values (j.banda, j.id, j.nombre, v_texto);
  delete from public.charla where banda = j.banda
     and id <= (select id from public.charla where banda = j.banda order by id desc offset 200 limit 1);
end $$;

-- ---------- Invitaciones ----------
-- Un jugador recién llegado (por debajo del nivel 3) dice quién le invitó:
-- recibe 100 ¤ de bienvenida y, cuando llegue a nivel 3, su padrino cobra 200 ¤.
create or replace function public.canjear_invitacion(p_nombre text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  p public.jugadores;
begin
  if j.invitado_por is not null then raise exception 'Ya has dicho quién te invitó.'; end if;
  if privado.nivel(j.xp) >= 3 then raise exception 'Las invitaciones son para recién llegados (por debajo del nivel 3).'; end if;
  select * into p from public.jugadores where lower(nombre) = lower(trim(p_nombre));
  if not found then raise exception 'No hay ningún vecino con ese nombre.'; end if;
  if p.id = j.id then raise exception 'No puedes invitarte a ti mismo.'; end if;
  if p.invitado_por = j.id then raise exception 'A % le invitaste tú.', p.nombre; end if;
  update public.jugadores set invitado_por = p.id, dinero = dinero + 100 where id = j.id;
  return p.nombre;
end $$;

-- ---------- Premio diario y misiones ----------
-- Una vez al día: 30 ¤ más 15 por cada día seguido (hasta 7) y 20 de energía.
-- Cada séptimo día seguido hay paga extra de 150 ¤.
create or replace function public.premio_diario()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  v_racha  int;
  v_dinero int;
begin
  if j.racha_dia = current_date then raise exception 'Ya has recogido el premio de hoy: vuelve mañana.'; end if;
  v_racha := case when j.racha_dia = current_date - 1 then j.racha + 1 else 1 end;
  v_dinero := 30 + 15 * least(v_racha, 7) + case when v_racha % 7 = 0 then 150 else 0 end;
  update public.jugadores
     set dinero = dinero + v_dinero, energia = greatest(energia, least(privado.emax(j), energia + 20)),
         xp = xp + 5, racha = v_racha, racha_dia = current_date
   where id = j.id;
  return jsonb_build_object('racha', v_racha, 'dinero', v_dinero);
end $$;

create or replace function public.cobrar_mision(p_mision text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  m public.misiones;
  t jsonb;
begin
  select * into m from public.misiones where id = p_mision;
  if not found then raise exception 'Esa misión no existe.'; end if;
  t := j.tareas;
  if t ->> 'dia' is distinct from current_date::text or coalesce((t ->> m.accion)::int, 0) < m.meta then
    raise exception 'Todavía no has completado esa misión.';
  end if;
  if coalesce(t -> 'cobradas', '[]'::jsonb) ? m.id then raise exception 'Esa misión ya está cobrada.'; end if;
  t := jsonb_set(t, '{cobradas}', coalesce(t -> 'cobradas', '[]'::jsonb) || to_jsonb(m.id));
  update public.jugadores
     set dinero = dinero + m.premio, xp = xp + m.xp, tareas = t,
         semana = case when semana ->> 'sem' = privado.semana()
                       then jsonb_set(semana, '{n}', to_jsonb(coalesce((semana ->> 'n')::int, 0) + 1))
                       else jsonb_build_object('sem', privado.semana(), 'n', 1, 'abierto', false) end
   where id = j.id;
  update public.barrios set puntos = puntos + 2 where id = j.barrio;
  return m.premio;
end $$;

-- ---------- Estudios ----------
create or replace function public.matricularse(p_curso text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  c public.cursos;
begin
  select * into c from public.cursos where id = p_curso;
  if not found then raise exception 'Ese curso no existe.'; end if;
  if c.id = any (j.titulos) then raise exception 'Ya tienes ese título.'; end if;
  if j.curso is not null then raise exception 'Ya estás matriculado en un curso: termínalo antes.'; end if;
  if privado.nivel(j.xp) < c.nivel then raise exception 'Ese curso pide nivel %.', c.nivel; end if;
  if j.dinero < c.coste then raise exception 'La matrícula cuesta % ¤ y no te llega.', c.coste; end if;
  update public.jugadores set dinero = dinero - c.coste, curso = c.id, curso_fin = now() + c.minutos * interval '1 minute' where id = j.id;
  update public.barrios set fondos = fondos + c.coste / 2 where id = j.barrio;
end $$;

-- ---------- Casino ----------
-- Ruleta europea (0 al 36). A color o a par/impar se dobla la apuesta; a un
-- número se cobra 36 veces. Apuesta máxima 500 ¤ y 20 tiradas al día.
create or replace function public.ruleta(p_apuesta int, p_a text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  v_n      int := floor(random() * 37)::int;
  v_rojo   boolean;
  v_premio int := 0;
  v_hoy    int;
begin
  if p_apuesta is null or p_apuesta < 5 or p_apuesta > 500 then raise exception 'La apuesta tiene que estar entre 5 y 500 ¤.'; end if;
  if p_a is null or not (p_a in ('rojo', 'negro', 'par', 'impar') or p_a ~ '^([0-9]|[12][0-9]|3[0-6])$') then
    raise exception 'Apuesta a rojo, negro, par, impar o a un número del 0 al 36.';
  end if;
  if j.dinero < p_apuesta then raise exception 'No llevas tanto dinero encima.'; end if;
  v_hoy := case when j.ruleta_dia = (now() at time zone 'utc')::date then j.ruleta_hoy else 0 end;
  if v_hoy >= 20 then raise exception 'El casino no te deja jugar más por hoy: 20 tiradas al día.'; end if;
  v_rojo := v_n in (1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36);
  v_premio := case
    when p_a = 'rojo'  and v_rojo then p_apuesta * 2
    when p_a = 'negro' and v_n > 0 and not v_rojo then p_apuesta * 2
    when p_a = 'par'   and v_n > 0 and v_n % 2 = 0 then p_apuesta * 2
    when p_a = 'impar' and v_n % 2 = 1 then p_apuesta * 2
    when p_a = v_n::text then p_apuesta * 36
    else 0 end;
  update public.jugadores
     set dinero = dinero - p_apuesta + v_premio, ruleta_dia = (now() at time zone 'utc')::date, ruleta_hoy = v_hoy + 1,
         medallas = case when p_a = v_n::text and 'pleno' <> all (medallas) then medallas || 'pleno'::text else medallas end
   where id = j.id;
  if v_premio = 0 then update public.barrios set fondos = fondos + p_apuesta / 2 where id = j.barrio; end if;
  if p_a = v_n::text then
    insert into public.registro (barrio, texto) values (j.barrio, '🎰 ¡' || j.nombre || ' acierta el ' || v_n || ' en la ruleta y gana ' || v_premio || ' ¤!');
  end if;
  return jsonb_build_object('numero', v_n, 'color', case when v_n = 0 then 'verde' when v_rojo then 'rojo' else 'negro' end,
    'premio', v_premio, 'quedan', 19 - v_hoy);
end $$;

-- ---------- Bolsa ----------
-- Comprar y vender acciones al precio del momento, con un 1 % de comisión
create or replace function public.comprar_acciones(p_valor text, p_cantidad int)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  v       public.valores;
  v_coste int;
begin
  select * into v from public.valores where id = p_valor;
  if not found then raise exception 'Esa empresa no cotiza.'; end if;
  if p_cantidad is null or p_cantidad < 1 or p_cantidad > 1000 then raise exception 'Puedes comprar de 1 a 1000 acciones cada vez.'; end if;
  v_coste := v.precio * p_cantidad;
  if 'finanzas' <> all (j.titulos) then v_coste := v_coste + greatest(1, v_coste / 100); end if;
  if j.dinero < v_coste then raise exception 'Son % ¤ y no te llega.', v_coste; end if;
  update public.jugadores set dinero = dinero - v_coste where id = j.id;
  insert into public.cartera (jugador, valor, cantidad, coste) values (j.id, v.id, p_cantidad, v_coste)
    on conflict (jugador, valor) do update set cantidad = public.cartera.cantidad + excluded.cantidad, coste = public.cartera.coste + excluded.coste;
  return v_coste;
end $$;

create or replace function public.vender_acciones(p_valor text, p_cantidad int)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  v       public.valores;
  c       public.cartera;
  v_cobra int;
begin
  select * into v from public.valores where id = p_valor;
  if not found then raise exception 'Esa empresa no cotiza.'; end if;
  select * into c from public.cartera where jugador = j.id and valor = v.id for update;
  if not found or p_cantidad is null or p_cantidad < 1 or p_cantidad > c.cantidad then raise exception 'No tienes tantas acciones de %.', v.nombre; end if;
  v_cobra := v.precio * p_cantidad;
  if 'finanzas' <> all (j.titulos) then v_cobra := v_cobra - v_cobra / 100; end if;
  if p_cantidad = c.cantidad then
    delete from public.cartera where jugador = j.id and valor = v.id;
  else
    update public.cartera set cantidad = cantidad - p_cantidad, coste = coste - coste * p_cantidad / c.cantidad
     where jugador = j.id and valor = v.id;
  end if;
  update public.jugadores set dinero = dinero + v_cobra where id = j.id;
  return v_cobra;
end $$;

-- ---------- Bandas ----------
-- Fundar una banda: nivel 4 y 1000 ¤, que quedan como fondos de la banda
drop function if exists public.crear_banda(text, text);
-- ---------- Mascotas de compañía ----------
-- Se compran con dinero del juego. Su ventaja solo cuenta si se la ha cuidado en las últimas 48 horas.
create or replace function public.adoptar(p_animal text, p_nombre text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  a public.animales;
  v_nombre text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
begin
  select * into a from public.animales where id = p_animal;
  if not found then raise exception 'Ese animal no está en la protectora.'; end if;
  if j.animal is not null then raise exception 'Ya tienes a %: despídete antes de adoptar a otro.', j.animal_nombre; end if;
  if char_length(v_nombre) < 2 or char_length(v_nombre) > 16 then raise exception 'El nombre debe tener entre 2 y 16 letras.'; end if;
  if j.dinero < a.precio then raise exception 'Adoptar un % cuesta % ¤ y no te llega.', lower(a.nombre), a.precio; end if;
  update public.jugadores set dinero = dinero - a.precio, animal = a.id, animal_nombre = v_nombre,
         animal_ts = now(), animal_dia = null, animal_carino = 0 where id = j.id;
  insert into public.registro (barrio, texto) values (j.barrio, a.icono || ' ' || j.nombre || ' adopta a ' || v_nombre || '.');
end $$;

-- Cuidarla una vez al día: cuesta 15 ¤ de comida, alegra y mantiene activa su ventaja
create or replace function public.cuidar_mascota()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  v_animo int;
begin
  if j.animal is null then raise exception 'No tienes mascota.'; end if;
  if j.animal_dia = current_date then raise exception '% ya ha comido y paseado hoy: vuelve mañana.', j.animal_nombre; end if;
  if j.dinero < 15 then raise exception 'La comida cuesta 15 ¤ y no te llega.'; end if;
  v_animo := case when j.animal = 'gato' then 12 else 6 end;
  update public.jugadores set dinero = dinero - 15, felicidad = least(100, felicidad + v_animo),
         animal_ts = now(), animal_dia = current_date, animal_carino = animal_carino + 1 where id = j.id;
  return v_animo;
end $$;

create or replace function public.soltar_mascota()
returns void
language plpgsql security definer set search_path = ''
as $$
declare j public.jugadores := privado.jugador_actual();
begin
  if j.animal is null then raise exception 'No tienes mascota.'; end if;
  update public.jugadores set animal = null, animal_nombre = null, animal_ts = null, animal_dia = null, animal_carino = 0,
         felicidad = greatest(0, felicidad - 10) where id = j.id;
end $$;

-- ---------- Carteles de reclutamiento ----------
-- El jefe paga 150 ¤ de los fondos de la banda y el cartel queda dos días en el tablón de la ciudad.
create or replace function public.anunciar_banda(p_texto text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  b public.bandas;
  v_texto text := btrim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g'));
begin
  select * into b from public.bandas where id = j.banda for update;
  if not found then raise exception 'No estás en ninguna banda.'; end if;
  if b.jefe is distinct from j.id then raise exception 'Solo el jefe puede poner el cartel.'; end if;
  if char_length(v_texto) < 10 or char_length(v_texto) > 140 then raise exception 'El cartel debe tener entre 10 y 140 letras.'; end if;
  if b.fondos < 150 then raise exception 'El cartel cuesta 150 ¤ de los fondos de la banda y no hay bastante.'; end if;
  delete from public.carteles where hasta <= now();
  update public.bandas set fondos = fondos - 150 where id = b.id;
  insert into public.carteles (banda, texto, hasta) values (b.id, v_texto, now() + interval '48 hours')
    on conflict (banda) do update set texto = excluded.texto, hasta = excluded.hasta;
  insert into public.registro (barrio, texto) values (j.barrio, '📢 «' || b.nombre || '» busca gente: ' || v_texto);
end $$;

create or replace function public.retirar_cartel()
returns void
language plpgsql security definer set search_path = ''
as $$
declare j public.jugadores := privado.jugador_actual();
begin
  if not exists (select 1 from public.bandas where id = j.banda and jefe = j.id) then raise exception 'Solo el jefe puede quitar el cartel.'; end if;
  delete from public.carteles where banda = j.banda;
  if not found then raise exception 'Tu banda no tiene ningún cartel puesto.'; end if;
end $$;

create or replace function public.crear_banda(p_nombre text, p_lema text default '', p_sede text default 'garaje')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  v_nombre text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  v_id     uuid;
  s        public.sedes;
begin
  select * into s from public.sedes where id = coalesce(p_sede, 'garaje');
  if not found then raise exception 'Esa sede no existe.'; end if;
  if j.banda is not null then raise exception 'Ya estás en una banda: sal antes de fundar otra.'; end if;
  if privado.nivel(j.xp) < 4 then raise exception 'Para fundar una banda necesitas nivel 4.'; end if;
  if char_length(v_nombre) < 3 or char_length(v_nombre) > 24 then raise exception 'El nombre debe tener entre 3 y 24 letras.'; end if;
  if exists (select 1 from public.bandas where lower(nombre) = lower(v_nombre)) then raise exception 'Ya hay una banda con ese nombre.'; end if;
  if j.dinero < 1000 + s.precio then
    raise exception 'Fundar una banda cuesta 1000 ¤%: no te llega.', case when s.precio > 0 then ' más ' || s.precio || ' ¤ de la sede (' || s.nombre || ')' else '' end;
  end if;
  update public.jugadores set dinero = dinero - 1000 - s.precio where id = j.id;
  insert into public.bandas (nombre, lema, jefe, fondos, sede) values (v_nombre, left(btrim(coalesce(p_lema, '')), 80), j.id, 1000, s.id) returning id into v_id;
  update public.jugadores set banda = v_id where id = j.id;
  insert into public.registro (barrio, texto) values (j.barrio,
    '🤝 ' || j.nombre || ' funda la banda «' || v_nombre || '» y la instala en ' || case s.id when 'garaje' then 'un garaje' when 'almacen' then 'un almacén' when 'bar' then 'un bar clandestino' when 'mansion' then 'una mansión' else 'un búnker' end || '.');
end $$;

create or replace function public.unirse_banda(p_banda uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  b public.bandas;
  v_plazas int;
begin
  if j.banda is not null then raise exception 'Ya estás en una banda.'; end if;
  if privado.nivel(j.xp) < 3 then raise exception 'Para entrar en una banda necesitas nivel 3.'; end if;
  select * into b from public.bandas where id = p_banda for update;
  if not found then raise exception 'Esa banda ya no existe.'; end if;
  v_plazas := coalesce((select plazas from public.sedes where id = b.sede), 12);
  if (select count(*) from public.jugadores where banda = b.id) >= v_plazas then
    raise exception '«%» está completa: en su sede solo caben % miembros.', b.nombre, v_plazas;
  end if;
  update public.jugadores set banda = b.id where id = j.id;
  if b.jefe is null then update public.bandas set jefe = j.id where id = b.id; end if;
  insert into public.registro (barrio, texto) values (j.barrio, '🤝 ' || j.nombre || ' entra en «' || b.nombre || '».');
end $$;

-- Salir de la banda. Si se va el jefe, manda el miembro de más nivel; si no queda nadie, la banda se disuelve.
create or replace function public.salir_banda()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  b       public.bandas;
  v_nuevo uuid;
begin
  if j.banda is null then raise exception 'No estás en ninguna banda.'; end if;
  select * into b from public.bandas where id = j.banda for update;
  update public.jugadores set banda = null where id = j.id;
  if b.jefe = j.id then
    select id into v_nuevo from public.jugadores where banda = b.id order by xp desc, id limit 1;
    if v_nuevo is null then
      delete from public.bandas where id = b.id;
      insert into public.registro (barrio, texto) values (j.barrio, '🤝 La banda «' || b.nombre || '» se disuelve.');
    else
      update public.bandas set jefe = v_nuevo where id = b.id;
    end if;
  end if;
end $$;

create or replace function public.donar_banda(p_cantidad int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare j public.jugadores := privado.jugador_actual();
begin
  if j.banda is null then raise exception 'No estás en ninguna banda.'; end if;
  if p_cantidad is null or p_cantidad < 1 then raise exception 'Indica cuánto quieres aportar.'; end if;
  if j.dinero < p_cantidad then raise exception 'No llevas tanto dinero encima.'; end if;
  update public.jugadores set dinero = dinero - p_cantidad where id = j.id;
  update public.bandas set fondos = fondos + p_cantidad where id = j.banda;
end $$;

create or replace function public.expulsar(p_nombre text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  o public.jugadores;
begin
  if j.banda is null or not exists (select 1 from public.bandas where id = j.banda and jefe = j.id) then
    raise exception 'Solo el jefe puede expulsar a alguien.';
  end if;
  select * into o from public.jugadores where lower(nombre) = lower(btrim(p_nombre)) and banda = j.banda;
  if not found then raise exception 'No hay nadie con ese nombre en tu banda.'; end if;
  if o.id = j.id then raise exception 'Para irte tú, usa «Salir de la banda».'; end if;
  update public.jugadores set banda = null where id = o.id;
end $$;

-- Declarar la guerra (solo el jefe): 500 ¤ de los fondos y 24 horas. Cada
-- pelea ganada a un miembro de la otra banda es un punto.
create or replace function public.declarar_guerra(p_banda uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  b public.bandas;
  r public.bandas;
begin
  select * into b from public.bandas where id = j.banda and jefe = j.id for update;
  if not found then raise exception 'Solo el jefe de una banda puede declarar una guerra.'; end if;
  select * into r from public.bandas where id = p_banda;
  if not found or r.id = b.id then raise exception 'Elige otra banda.'; end if;
  if exists (select 1 from public.guerras where not cerrada and (b.id in (atacante, defensora) or r.id in (atacante, defensora))) then
    raise exception 'Una de las dos bandas ya está en guerra.';
  end if;
  if b.fondos < 500 then raise exception 'Declarar una guerra cuesta 500 ¤ de los fondos de la banda.'; end if;
  update public.bandas set fondos = fondos - 500 where id = b.id;
  insert into public.guerras (atacante, defensora, fin) values (b.id, r.id, now() + interval '24 hours');
  insert into public.registro (barrio, texto) values (j.barrio, '⚔ «' || b.nombre || '» declara la guerra a «' || r.nombre || '». Dura 24 horas.');
end $$;

-- Solo los jugadores con sesión iniciada pueden ejecutar las acciones
do $$
declare f text;
begin
  foreach f in array array[
    'registrar(text, int)', 'actualizar()', 'alquilar(uuid)', 'dejar_casa()', 'mudarse(int)',
    'contratar(uuid)', 'dimitir()', 'trabajar()', 'estudiar()', 'comprar(int)', 'ocio(uuid)',
    'depositar(int)', 'retirar(int)', 'pagar(text, int)', 'decir(text)',
    'construir(text)', 'fijar_impuesto(int)', 'comerciar(text, int)',
    'encargo(text)', 'rasca()', 'abrir_tienda(text, text)', 'cerrar_tienda()',
    'abastecer(text, int)', 'ofertar(int, int)', 'comprar_en(uuid, int)',
    'extraer(text)', 'fabricar(text)', 'vender_central(text, int)', 'comprar_central(text)',
    'poner_venta(text, int, int)', 'retirar_venta(text)', 'comprar_articulo(uuid, text)',
    'delinquir(text)', 'fianza()', 'abogado()',
    'comprar_prenda(text)', 'vestir(jsonb)', 'reformar()', 'premio_anuncio()',
    'presentarse(text)', 'retirar_candidatura()', 'votar(uuid)',
    'explorar(text)', 'volver()', 'vender_repetidos()',
    'entrenar(text)', 'atacar(uuid, text)', 'curarse()', 'poner_recompensa(text, int)',
    'viajar(text)', 'comprar_mercancia(text, int)', 'regresar()', 'vender_maleta()', 'matricularse(text)',
    'ruleta(int, text)', 'comprar_acciones(text, int)', 'vender_acciones(text, int)',
    'crear_banda(text, text, text)', 'mudar_sede(text)', 'reunirse()', 'decir_banda(text)', 'unirse_banda(uuid)', 'salir_banda()', 'donar_banda(int)', 'expulsar(text)', 'declarar_guerra(uuid)',
    'mejorar_vehiculo(text)', 'comprar_arma(text)', 'equipar(text)', 'premio_diario()', 'cobrar_mision(text)', 'canjear_invitacion(text)',
    'planear_golpe(text)', 'apuntarse_golpe(text)', 'cancelar_golpe()', 'ejecutar_golpe()', 'subastar(text, int)', 'pujar(bigint, int)',
    'ofrecer_prestamo(text, int, int, int)', 'responder_prestamo(bigint, boolean)', 'devolver_prestamo(bigint)',
    'proponer(text, text)', 'responder_propuesta(text, text, boolean)', 'romper(text)',
    'abrir_cofre()', 'comprar_inmueble(text)', 'recoger_rentas()', 'elegir_oficio(text)', 'atender(text)', 'detener(text)',
    'adoptar(text, text)', 'cuidar_mascota()', 'soltar_mascota()', 'anunciar_banda(text)', 'retirar_cartel()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- La charla de una banda solo la pueden leer sus miembros
alter table public.charla enable row level security;
drop policy if exists solo_mi_banda on public.charla;
create policy solo_mi_banda on public.charla for select to authenticated
  using (banda = (select x.banda from public.jugadores x where x.id = auth.uid()));
revoke all on public.charla from anon, authenticated;
grant select on public.charla to authenticated;

-- =====================================================================
-- Tiempo real: avisar a las webs abiertas cuando algo cambia
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['barrios', 'edificios', 'jugadores', 'registro', 'mercado', 'mensajes', 'tiendas', 'ofertas',
                                'inventario', 'anuncios', 'candidatos', 'votos', 'hallados', 'combates', 'recompensas',
                                'bandas', 'guerras', 'maleta', 'valores', 'cartera', 'arsenal', 'charla', 'propiedades', 'temporadas', 'planes', 'subastas', 'prestamos', 'propuestas', 'carteles'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
