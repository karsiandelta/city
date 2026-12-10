-- Ciudad de Barrios: base de datos completa.
-- Pégalo entero en Supabase > SQL Editor y pulsa "Run".
-- Se puede ejecutar más de una vez sin romper nada.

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

create table if not exists public.edificios (
  id        uuid primary key default gen_random_uuid(),
  barrio    int  not null references public.barrios(id),
  tipo      text not null check (tipo in ('vivienda', 'tienda', 'empresa')),
  nombre    text not null,
  capacidad int,   -- viviendas
  alquiler  int,   -- viviendas
  puesto    text,  -- empresas
  salario   int,   -- empresas
  plazas    int,   -- empresas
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

create table if not exists public.registro (
  id     bigint generated always as identity primary key,
  barrio int  not null references public.barrios(id),
  t      timestamptz not null default now(),
  texto  text not null
);
create index if not exists registro_barrio_idx on public.registro (barrio, t desc);

-- =====================================================================
-- Permisos: todo el mundo puede LEER la ciudad; nadie puede escribir
-- directamente en las tablas. Los cambios solo se hacen con las
-- funciones de más abajo, que comprueban las reglas del juego.
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['barrios', 'edificios', 'jugadores', 'productos', 'registro'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists lectura_publica on public.%I', t);
    execute format('create policy lectura_publica on public.%I for select to anon, authenticated using (true)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end $$;

-- =====================================================================
-- Datos iniciales: 12 barrios, cada uno con vivienda, tienda y empresa
-- =====================================================================
insert into public.barrios (id, nombre, color) values
  (0, 'El Puerto', '#2f7fb8'),    (1, 'La Colina', '#6a9a3b'),
  (2, 'Mercado Viejo', '#c9793a'), (3, 'Las Fábricas', '#7b7f8c'),
  (4, 'El Jardín', '#3e9c78'),    (5, 'La Estación', '#a8623f'),
  (6, 'Barrio Alto', '#8a5fb0'),  (7, 'La Ribera', '#3b93a8'),
  (8, 'Los Olivos', '#8e9440'),   (9, 'San Telmo', '#b8576a'),
  (10, 'El Faro', '#c29a2e'),     (11, 'Villa Norte', '#5870b8')
on conflict (id) do nothing;

insert into public.productos (id, nombre, precio, energia) values
  (1, 'Pan', 5, 10), (2, 'Café', 8, 15), (3, 'Menú del día', 15, 35)
on conflict (id) do nothing;

insert into public.edificios (barrio, tipo, nombre, capacidad, alquiler)
  select b.id, 'vivienda', 'Bloque 1', 6, 20 from public.barrios b
  where not exists (select 1 from public.edificios e where e.barrio = b.id and e.tipo = 'vivienda');
insert into public.edificios (barrio, tipo, nombre)
  select b.id, 'tienda', 'Mercado 1' from public.barrios b
  where not exists (select 1 from public.edificios e where e.barrio = b.id and e.tipo = 'tienda');
insert into public.edificios (barrio, tipo, nombre, puesto, salario, plazas)
  select b.id, 'empresa', 'Taller 1', 'Operario', 40, 5 from public.barrios b
  where not exists (select 1 from public.edificios e where e.barrio = b.id and e.tipo = 'empresa');

-- =====================================================================
-- Funciones internas (no accesibles desde la web)
-- =====================================================================
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

-- Devuelve el jugador que hace la petición, ya puesto al día:
-- cobra los alquileres pendientes y recupera la energía por el tiempo pasado.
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

  update public.jugadores
     set dinero = j.dinero, energia = j.energia, energia_ts = j.energia_ts,
         casa = j.casa, alquiler_ts = j.alquiler_ts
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

-- Pone al día la energía y los alquileres del jugador
create or replace function public.actualizar()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform privado.jugador_actual();
end $$;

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

create or replace function public.contratar(p_edificio uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j public.jugadores := privado.jugador_actual();
  e public.edificios;
begin
  select * into e from public.edificios
   where id = p_edificio and barrio = j.barrio and tipo = 'empresa' for update;
  if not found then raise exception 'Esa empresa no es de tu barrio.'; end if;
  if j.trabajo = e.id then return; end if;
  if (select count(*) from public.jugadores where trabajo = e.id) >= e.plazas then
    raise exception 'No quedan plazas en esta empresa.';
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

-- Trabaja un turno: gasta 25 de energía y cobra el salario menos impuestos.
-- Devuelve lo que ha cobrado el jugador.
create or replace function public.trabajar()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j          public.jugadores := privado.jugador_actual();
  v_salario  int;
  v_impuesto int;
begin
  if j.trabajo is null then raise exception 'No tienes trabajo.'; end if;
  if j.energia < 25 then raise exception 'Estás agotado. Come algo o descansa.'; end if;
  select salario into v_salario from public.edificios where id = j.trabajo;
  select round(v_salario * impuesto / 100.0) into v_impuesto
    from public.barrios where id = j.barrio for update;
  update public.jugadores
     set energia = energia - 25, dinero = dinero + v_salario - v_impuesto
   where id = j.id;
  update public.barrios set fondos = fondos + v_impuesto where id = j.barrio;
  return v_salario - v_impuesto;
end $$;

create or replace function public.comprar(p_producto int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j     public.jugadores := privado.jugador_actual();
  p     public.productos;
  v_max int := case when j.casa is null then 60 else 100 end;
begin
  select * into p from public.productos where id = p_producto;
  if not found then raise exception 'Ese producto no existe.'; end if;
  if not exists (select 1 from public.edificios where barrio = j.barrio and tipo = 'tienda') then
    raise exception 'Tu barrio no tiene tiendas.';
  end if;
  if j.dinero < p.precio then raise exception 'No te llega el dinero.'; end if;
  if j.energia >= v_max then raise exception 'Ya tienes la energía al máximo.'; end if;
  update public.jugadores
     set dinero = dinero - p.precio, energia = least(v_max, energia + p.energia)
   where id = j.id;
  update public.barrios
     set fondos = fondos + round(p.precio * impuesto / 100.0)
   where id = j.barrio;
end $$;

-- Solo el alcalde: construye un edificio con los fondos del barrio
create or replace function public.construir(p_tipo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  j       public.jugadores := privado.jugador_actual();
  b       public.barrios;
  v_coste int;
  v_n     int;
  v_nom   text;
begin
  select * into b from public.barrios where id = j.barrio for update;
  if b.alcalde is distinct from j.id then raise exception 'Solo el alcalde puede construir.'; end if;
  v_coste := case p_tipo when 'vivienda' then 300 when 'tienda' then 400 when 'empresa' then 500 end;
  if v_coste is null then raise exception 'Tipo de edificio desconocido.'; end if;
  if b.fondos < v_coste then raise exception 'El barrio no tiene fondos suficientes.'; end if;
  select count(*) into v_n from public.edificios where barrio = b.id and tipo = p_tipo;

  if p_tipo = 'vivienda' then
    v_nom := (array['Bloque', 'Residencial', 'Edificio', 'Torre'])[v_n % 4 + 1] || ' ' || (v_n + 1);
    insert into public.edificios (barrio, tipo, nombre, capacidad, alquiler)
      values (b.id, p_tipo, v_nom, 6, 20);
  elsif p_tipo = 'tienda' then
    v_nom := (array['Mercado', 'Colmado', 'Bazar', 'Ultramarinos'])[v_n % 4 + 1] || ' ' || (v_n + 1);
    insert into public.edificios (barrio, tipo, nombre) values (b.id, p_tipo, v_nom);
  else
    v_nom := (array['Taller', 'Oficina', 'Almacén', 'Fábrica'])[v_n % 4 + 1] || ' ' || (v_n + 1);
    insert into public.edificios (barrio, tipo, nombre, puesto, salario, plazas)
      values (b.id, p_tipo, v_nom,
              (array['Operario', 'Administrativo', 'Mozo de almacén', 'Técnico'])[v_n % 4 + 1],
              40 + v_n * 5, 5);
  end if;

  update public.barrios set fondos = fondos - v_coste where id = b.id;
  insert into public.registro (barrio, texto) values (b.id, 'El alcalde inaugura ' || v_nom || '.');
end $$;

-- Solo el alcalde: fija el impuesto del barrio (0-30 %)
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

-- Solo los jugadores con sesión iniciada pueden ejecutar las acciones
do $$
declare f text;
begin
  foreach f in array array[
    'registrar(text, int)', 'actualizar()', 'alquilar(uuid)', 'dejar_casa()',
    'contratar(uuid)', 'dimitir()', 'trabajar()', 'comprar(int)',
    'construir(text)', 'fijar_impuesto(int)'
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
  foreach t in array array['barrios', 'edificios', 'jugadores', 'registro'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
