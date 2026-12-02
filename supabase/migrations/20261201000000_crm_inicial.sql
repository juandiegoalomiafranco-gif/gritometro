-- Gritómetro · CRM inicial
--
-- Copia EXACTA de la migración aplicada en el proyecto de Supabase del evento
-- (versión remota 20261201112538, nombre "crm_gritometro_inicial"), verificada el
-- 2026-12-01 contra la base: tablas, checks, índices, RLS, políticas, permisos y
-- funciones coinciden. Sirve para recrear el CRM en otro proyecto (SQL Editor →
-- pegar y ejecutar, o `supabase db push`). Ver docs/CRM.md.
--
-- Nota para la CLI de Supabase: en el proyecto original la migración quedó
-- registrada con la versión 20261201112538. Si se enlaza ese proyecto con
-- `supabase link`, marcar esta como aplicada con
-- `supabase migration repair --status applied 20261201000000` (y
-- `--status reverted 20261201112538`) para que no se intente aplicar dos veces.

-- Gritómetro · CRM inicial
-- Modelo: el tótem (rol anon) SOLO puede llamar a registrar_partida() y top_del_dia().
-- Las tablas no tienen políticas para anon: nadie lee contactos sin ser staff.
-- Staff = usuario de Supabase Auth cuyo correo está en public.staff.

create table public.partidas (
  id uuid primary key,
  creado_en timestamptz not null default now(),
  jugado_en timestamptz not null,
  dia date not null,
  dispositivo text not null default 'totem-1' check (char_length(dispositivo) between 1 and 40),
  nombre text not null check (char_length(nombre) between 1 and 12),
  dificultad text not null check (dificultad in ('easy', 'medium', 'hard')),
  nivel smallint not null check (nivel between 1 and 5),
  nivel_nombre text not null check (char_length(nivel_nombre) between 1 and 24),
  puntaje integer not null check (puntaje between 0 and 200),
  pico smallint check (pico between 0 and 100),
  duracion_ms integer check (duracion_ms between 0 and 60000)
);
create index partidas_dia_puntaje_idx on public.partidas (dia, puntaje desc);
create index partidas_dia_dificultad_idx on public.partidas (dia, dificultad, puntaje desc);

create table public.contactos (
  partida_id uuid primary key references public.partidas (id) on delete cascade,
  creado_en timestamptz not null default now(),
  celular text check (celular ~ '^\+?[0-9]{7,15}$'),
  correo text check (char_length(correo) <= 120 and correo ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  acepta_datos boolean not null check (acepta_datos),
  acepta_en timestamptz not null,
  version_autorizacion text not null check (char_length(version_autorizacion) between 1 and 40),
  check (celular is not null or correo is not null)
);

create table public.staff (
  email text primary key check (email = lower(email)),
  creado_en timestamptz not null default now()
);

alter table public.partidas enable row level security;
alter table public.contactos enable row level security;
alter table public.staff enable row level security;

-- Defensa en profundidad: sin permisos directos para anon.
revoke all on public.partidas, public.contactos, public.staff from anon;
revoke all on public.staff from authenticated;
revoke insert, update, delete on public.contactos from authenticated;
revoke insert, update on public.partidas from authenticated;

create or replace function public.es_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff s
    where s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke execute on function public.es_staff() from public, anon;
grant execute on function public.es_staff() to authenticated;

create policy "staff lee partidas" on public.partidas
  for select to authenticated using ((select public.es_staff()));
create policy "staff borra partidas" on public.partidas
  for delete to authenticated using ((select public.es_staff()));
create policy "staff lee contactos" on public.contactos
  for select to authenticated using ((select public.es_staff()));

-- Día de la activación en hora de Colombia.
create or replace function public.dia_bogota(t timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$ select (t at time zone 'America/Bogota')::date $$;

-- Registro idempotente (el tótem reintenta desde su cola sin duplicar).
create or replace function public.registrar_partida(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v_jugado timestamptz := coalesce((p ->> 'jugado_en')::timestamptz, now());
  v_puntaje int := (p ->> 'puntaje')::int;
  v_dia date;
  v_pos int;
  c jsonb := p -> 'contacto';
begin
  if v_id is null then raise exception 'falta id'; end if;
  -- Reloj del tótem desfasado o registro muy viejo: se usa la hora del servidor.
  if v_jugado > now() + interval '10 minutes' or v_jugado < now() - interval '3 days' then
    v_jugado := now();
  end if;
  v_dia := public.dia_bogota(v_jugado);

  insert into public.partidas (id, jugado_en, dia, dispositivo, nombre, dificultad, nivel, nivel_nombre, puntaje, pico, duracion_ms)
  values (
    v_id, v_jugado, v_dia,
    coalesce(nullif(p ->> 'dispositivo', ''), 'totem-1'),
    upper(btrim(p ->> 'nombre')),
    p ->> 'dificultad',
    (p ->> 'nivel')::smallint,
    p ->> 'nivel_nombre',
    v_puntaje,
    (p ->> 'pico')::smallint,
    (p ->> 'duracion_ms')::int
  )
  on conflict (id) do nothing;

  if c is not null and jsonb_typeof(c) = 'object' and coalesce((c ->> 'acepta_datos')::boolean, false) then
    insert into public.contactos (partida_id, celular, correo, acepta_datos, acepta_en, version_autorizacion)
    values (
      v_id,
      nullif(regexp_replace(coalesce(c ->> 'celular', ''), '[^0-9+]', '', 'g'), ''),
      nullif(lower(btrim(coalesce(c ->> 'correo', ''))), ''),
      true,
      coalesce((c ->> 'acepta_en')::timestamptz, now()),
      coalesce(nullif(c ->> 'version_autorizacion', ''), 'v0-borrador')
    )
    on conflict (partida_id) do nothing;
  end if;

  select count(*) + 1 into v_pos
  from public.partidas
  where dia = v_dia and puntaje > (select puntaje from public.partidas where id = v_id);

  return jsonb_build_object('id', v_id, 'dia', v_dia, 'posicion', v_pos);
end;
$$;
revoke execute on function public.registrar_partida(jsonb) from public;
grant execute on function public.registrar_partida(jsonb) to anon, authenticated;

-- Ranking público del día: sin datos de contacto.
create or replace function public.top_del_dia(p_dificultad text default null, p_limite int default 10)
returns table (id uuid, nombre text, puntaje int, nivel smallint, nivel_nombre text, dificultad text, jugado_en timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select pa.id, pa.nombre, pa.puntaje, pa.nivel, pa.nivel_nombre, pa.dificultad, pa.jugado_en
  from public.partidas pa
  where pa.dia = public.dia_bogota(now())
    and (p_dificultad is null or pa.dificultad = p_dificultad)
  order by pa.puntaje desc, pa.jugado_en asc
  limit least(greatest(coalesce(p_limite, 10), 1), 50);
$$;
revoke execute on function public.top_del_dia(text, int) from public;
grant execute on function public.top_del_dia(text, int) to anon, authenticated;

-- Resumen para el CRM (solo staff).
create or replace function public.resumen_dia(p_dia date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d date := coalesce(p_dia, public.dia_bogota(now()));
  r jsonb;
begin
  if not public.es_staff() then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'dia', d,
    'partidas', (select count(*) from public.partidas where dia = d),
    'jugadores', (select count(distinct nombre) from public.partidas where dia = d),
    'contactos', (select count(*) from public.contactos c join public.partidas pa on pa.id = c.partida_id where pa.dia = d),
    'promedio', (select coalesce(round(avg(puntaje)), 0) from public.partidas where dia = d),
    'record', (select jsonb_build_object('nombre', nombre, 'puntaje', puntaje, 'nivel_nombre', nivel_nombre, 'dificultad', dificultad)
               from public.partidas where dia = d order by puntaje desc, jugado_en asc limit 1),
    'primera', (select min(jugado_en) from public.partidas where dia = d),
    'ultima', (select max(jugado_en) from public.partidas where dia = d),
    'por_dificultad', coalesce((select jsonb_object_agg(dificultad, jsonb_build_object('partidas', n, 'promedio', prom, 'maximo', mx))
               from (select dificultad, count(*) n, round(avg(puntaje)) prom, max(puntaje) mx from public.partidas where dia = d group by dificultad) x), '{}'::jsonb),
    'por_nivel', coalesce((select jsonb_object_agg(nivel_nombre, n)
               from (select nivel_nombre, count(*) n from public.partidas where dia = d group by nivel_nombre) x), '{}'::jsonb),
    'por_hora', coalesce((select jsonb_agg(jsonb_build_object('hora', h, 'partidas', n) order by h)
               from (select extract(hour from jugado_en at time zone 'America/Bogota')::int h, count(*) n
                     from public.partidas where dia = d group by 1) x), '[]'::jsonb),
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'partidas', n) order by dia desc)
               from (select dia, count(*) n from public.partidas group by dia order by dia desc limit 60) x), '[]'::jsonb)
  ) into r;
  return r;
end;
$$;
revoke execute on function public.resumen_dia(date) from public, anon;
grant execute on function public.resumen_dia(date) to authenticated;
