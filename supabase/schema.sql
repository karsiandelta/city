-- Ciudad de Barrios: base de datos completa (versión 2: economía).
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

-- =====================================================================
-- Permisos: todo el mundo puede LEER la ciudad; nadie puede escribir
-- directamente en las tablas. Los cambios solo se hacen con las
-- funciones de más abajo, que comprueban las reglas del juego.
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['barrios', 'edificios', 'jugadores', 'productos', 'registro', 'mercado', 'mensajes'] loop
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

insert into public.productos (id, nombre, precio, energia, felicidad, recurso, cantidad) values
  (1, 'Pan',          5,   10, 0,  'alimentos', 1),
  (2, 'Café',         8,   15, 0,  'alimentos', 1),
  (3, 'Menú del día', 15,  35, 0,  'alimentos', 2),
  (4, 'Ropa',         40,  0,  15, 'bienes',    1),
  (5, 'Muebles',      120, 0,  40, 'bienes',    3)
on conflict (id) do update set
  nombre = excluded.nombre, precio = excluded.precio, energia = excluded.energia,
  felicidad = excluded.felicidad, recurso = excluded.recurso, cantidad = excluded.cantidad;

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
  ('vivienda', 'tienda', 'bar', 'granja', 'fabrica', 'taller', 'oficina', 'parque', 'escuela'));

-- Cada barrio empieza con viviendas, una tienda, un lugar de trabajo y un parque
insert into public.edificios (barrio, tipo, nombre, capacidad, alquiler)
  select b.id, 'vivienda', 'Bloque 1', 6, 20 from public.barrios b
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

-- Zona del barrio a la que pertenece cada tipo de edificio
create or replace function privado.zona(p_tipo text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when p_tipo = 'vivienda' then 'residencial'
    when p_tipo in ('tienda', 'bar') then 'comercial'
    when p_tipo in ('granja', 'fabrica', 'taller', 'oficina') then 'industrial'
    when p_tipo in ('parque', 'escuela') then 'verde'
  end
$$;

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
  v_max := case when j.casa is null then 60 else 100 end;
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
      j.banco := j.banco + least(50, j.banco * 2 / 100);
      j.banco_ts := j.banco_ts + interval '1 day';
    end loop;
  end if;

  update public.jugadores
     set dinero = j.dinero, energia = j.energia, energia_ts = j.energia_ts,
         casa = j.casa, alquiler_ts = j.alquiler_ts,
         felicidad = j.felicidad, felicidad_ts = j.felicidad_ts,
         banco = j.banco, banco_ts = j.banco_ts
   where id = j.id;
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
  if exists (select 1 from public.jugadores where lower(nombre) = lower(v_nombre)) then
    raise exception 'Ese nombre ya está en uso.';
  end if;

  -- Un registro cada vez, para que dos jugadores no reciban el mismo barrio
  perform pg_advisory_xact_lock(7431);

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
  update public.jugadores set casa = null, energia = least(energia, 60) where id = j.id;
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
    raise exception 'El alcalde no puede abandonar su barrio.';
  end if;
  if j.dinero < 50 then raise exception 'La mudanza cuesta 50 ¤ y no te llega.'; end if;
  update public.jugadores
     set barrio = p_barrio, casa = null, trabajo = null,
         dinero = dinero - 50, energia = least(energia, 60)
   where id = j.id;
  insert into public.registro (barrio, texto) values
    (j.barrio, j.nombre || ' se marcha a ' || v_nuevo || '.'),
    (p_barrio, j.nombre || ' llega al barrio.');
end $$;

-- ---------- Trabajo ----------
create or replace function public.contratar(p_edificio uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  e public.edificios;
begin
  select * into e from public.edificios
   where id = p_edificio and barrio = j.barrio
     and tipo in ('granja', 'fabrica', 'taller', 'oficina') for update;
  if not found then raise exception 'Ese lugar de trabajo no es de tu barrio.'; end if;
  if j.trabajo = e.id then return; end if;
  if e.tipo = 'oficina' and privado.nivel(j.xp) < 3 then
    raise exception 'Para trabajar en una oficina necesitas nivel 3.';
  end if;
  if (select count(*) from public.jugadores where trabajo = e.id) >= e.plazas then
    raise exception 'No quedan plazas aquí.';
  end if;
  update public.jugadores set trabajo = e.id where id = j.id;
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
  update public.jugadores set trabajo = null where id = j.id;
end $$;

-- Trabaja un turno: gasta 25 de energía, produce recursos para el almacén
-- del barrio y cobra el salario menos impuestos. Devuelve lo cobrado.
--   Salario: +10 % por nivel; +20 % si felicidad >= 70; -20 % si < 30.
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
  if j.trabajo is null then raise exception 'No tienes trabajo.'; end if;
  if j.energia < 25 then raise exception 'Estás agotado. Come algo o descansa.'; end if;
  select * into e from public.edificios where id = j.trabajo;
  select * into b from public.barrios where id = j.barrio for update;
  select * into ev from privado.evento();

  v_mult := 1 + 0.1 * (privado.nivel(j.xp) - 1);
  if j.felicidad >= 70 then v_mult := v_mult * 1.2;
  elsif j.felicidad < 30 then v_mult := v_mult * 0.8; end if;
  if ev.barrio = b.id and ev.tipo = 'fiesta' then v_mult := v_mult * 1.5; end if;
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
       set materiales = materiales - 2, bienes = bienes + round(2 * v_prod) where id = b.id;
  end if;

  update public.jugadores
     set energia = energia - 25, dinero = dinero + v_bruto - v_impuesto,
         xp = xp + 10, felicidad = greatest(0, felicidad - 3)
   where id = j.id;
  update public.barrios set fondos = fondos + v_impuesto where id = b.id;
  return v_bruto - v_impuesto;
end $$;

-- Estudiar en la escuela del barrio: 15 ¤ y 20 de energía a cambio de experiencia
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
  update public.jugadores set dinero = dinero - 15, energia = energia - 20, xp = xp + 25 where id = j.id;
  update public.barrios set fondos = fondos + 7 where id = j.barrio;
end $$;

-- ---------- Tiendas y ocio ----------
-- Comprar en la tienda del barrio. El producto sale del almacén del barrio;
-- cuanto menos queda, más caro (hasta el doble). La mitad del precio va a
-- los fondos del barrio.
create or replace function public.comprar(p_producto int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.jugadores := privado.jugador_actual();
  p        public.productos;
  b        public.barrios;
  ev       record;
  v_max    int := case when j.casa is null then 60 else 100 end;
  v_stock  int;
  v_precio int;
begin
  select * into p from public.productos where id = p_producto;
  if not found then raise exception 'Ese producto no existe.'; end if;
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
  if j.dinero < v_precio then raise exception 'No te llega el dinero.'; end if;
  if p.id = 5 and j.casa is null then raise exception 'Necesitas una casa donde poner los muebles.'; end if;
  if p.energia > 0 and p.felicidad = 0 and j.energia >= v_max then
    raise exception 'Ya tienes la energía al máximo.';
  end if;
  if p.felicidad > 0 and p.energia = 0 and j.felicidad >= 100 then
    raise exception 'Ya no puedes ser más feliz.';
  end if;

  update public.jugadores
     set dinero = dinero - v_precio,
         energia = least(v_max, energia + p.energia),
         felicidad = least(100, felicidad + p.felicidad)
   where id = j.id;
  update public.barrios
     set fondos = fondos + v_precio / 2,
         alimentos  = alimentos  - case when p.recurso = 'alimentos'  then p.cantidad else 0 end,
         materiales = materiales - case when p.recurso = 'materiales' then p.cantidad else 0 end,
         bienes     = bienes     - case when p.recurso = 'bienes'     then p.cantidad else 0 end
   where id = b.id;
end $$;

-- Ocio: pasear por el parque (5 de energía) o tomar algo en el bar (12 ¤)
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
begin
  select * into e from public.edificios
   where id = p_edificio and barrio = j.barrio and tipo in ('parque', 'bar');
  if not found then raise exception 'Ese sitio no está en tu barrio.'; end if;
  if j.felicidad >= 100 then raise exception 'Ya no puedes ser más feliz.'; end if;
  select * into b from public.barrios where id = j.barrio for update;
  select * into ev from privado.evento();
  if ev.barrio = b.id and ev.tipo = 'feria' then v_mult := 2; end if;

  if e.tipo = 'parque' then
    if j.energia < 5 then raise exception 'Estás demasiado cansado para pasear.'; end if;
    update public.jugadores
       set energia = energia - 5, felicidad = least(100, felicidad + 10 * v_mult) where id = j.id;
  else
    if j.dinero < 12 then raise exception 'No te llega para la consumición.'; end if;
    if b.alimentos < 1 then raise exception 'El bar se ha quedado sin género.'; end if;
    update public.jugadores
       set dinero = dinero - 12, felicidad = least(100, felicidad + 25 * v_mult) where id = j.id;
    update public.barrios set fondos = fondos + 6, alimentos = alimentos - 1 where id = b.id;
  end if;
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
-- Cada zona tiene solares limitados: 4 residenciales, 4 comerciales,
-- 4 industriales y 3 verdes.
create or replace function public.construir(p_tipo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  b       public.barrios;
  v_zona  text := privado.zona(p_tipo);
  v_coste int;
  v_mat   int;
  v_n     int;
  v_cap   int;
  v_nom   text;
begin
  select * into b from public.barrios where id = j.barrio for update;
  if b.alcalde is distinct from j.id then raise exception 'Solo el alcalde puede construir.'; end if;
  if v_zona is null then raise exception 'Tipo de edificio desconocido.'; end if;

  select c, m into v_coste, v_mat from (values
    ('vivienda', 300, 10), ('tienda', 400, 10), ('bar', 350, 10),
    ('granja', 400, 8), ('fabrica', 500, 10), ('taller', 500, 12), ('oficina', 800, 20),
    ('parque', 200, 5), ('escuela', 600, 15)
  ) as costes(t, c, m) where t = p_tipo;

  select count(*) into v_n from public.edificios where barrio = b.id and privado.zona(tipo) = v_zona;
  v_cap := case v_zona when 'verde' then 3 else 4 end;
  if v_n >= v_cap then
    raise exception 'No quedan solares libres en la zona %.', v_zona;
  end if;
  if b.fondos < v_coste then raise exception 'El barrio no tiene fondos suficientes.'; end if;
  if b.materiales < v_mat then
    raise exception 'Faltan materiales: hacen falta % y el barrio tiene %.', v_mat, b.materiales;
  end if;

  select count(*) into v_n from public.edificios where barrio = b.id and tipo = p_tipo;
  v_nom := case p_tipo
    when 'vivienda' then 'Bloque' when 'tienda' then 'Mercado' when 'bar' then 'Bar'
    when 'granja' then 'Granja' when 'fabrica' then 'Fábrica' when 'taller' then 'Taller'
    when 'oficina' then 'Oficina' when 'parque' then 'Parque' else 'Escuela' end || ' ' || (v_n + 1);

  if p_tipo = 'vivienda' then
    insert into public.edificios (barrio, tipo, nombre, capacidad, alquiler) values (b.id, p_tipo, v_nom, 6, 20);
  elsif v_zona = 'industrial' then
    insert into public.edificios (barrio, tipo, nombre, puesto, salario, plazas) values (
      b.id, p_tipo, v_nom,
      case p_tipo when 'granja' then 'Agricultor' when 'fabrica' then 'Operario'
                  when 'taller' then 'Artesano' else 'Administrativo' end,
      case p_tipo when 'granja' then 35 when 'fabrica' then 40 when 'taller' then 45 else 70 end, 5);
  else
    insert into public.edificios (barrio, tipo, nombre) values (b.id, p_tipo, v_nom);
  end if;

  update public.barrios set fondos = fondos - v_coste, materiales = materiales - v_mat where id = b.id;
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

-- Solo los jugadores con sesión iniciada pueden ejecutar las acciones
do $$
declare f text;
begin
  foreach f in array array[
    'registrar(text, int)', 'actualizar()', 'alquilar(uuid)', 'dejar_casa()', 'mudarse(int)',
    'contratar(uuid)', 'dimitir()', 'trabajar()', 'estudiar()', 'comprar(int)', 'ocio(uuid)',
    'depositar(int)', 'retirar(int)', 'pagar(text, int)', 'decir(text)',
    'construir(text)', 'fijar_impuesto(int)', 'comerciar(text, int)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- Tiempo real: avisar a las webs abiertas cuando algo cambia
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['barrios', 'edificios', 'jugadores', 'registro', 'mercado', 'mensajes'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
