-- Gritómetro · CRM: endurecimiento tras la revisión de seguridad (2026-12-01)
--
-- Aplicada en el proyecto del evento con apply_migration (versión remota
-- 20261201174538, nombre "crm_endurecimiento_revision"). Con la CLI:
-- `supabase migration repair --status applied 20261201120000` y
-- `--status reverted 20261201174538` para que no se aplique dos veces.
-- Cambios:
--  1. Mínimo privilegio: sin TRUNCATE/REFERENCES/TRIGGER para anon y authenticated.
--  2. public.autorizaciones: cada contacto apunta (FK) al texto exacto que aceptó.
--  3. public.dispositivos: solo los tótems registrados pueden registrar partidas
--     y solo sus partidas salen en el top público.
--  4. public.nombres_bloqueados: nombres ofensivos se guardan como "JUGADOR".
--  5. es_staff(): exige usuario de Auth con correo CONFIRMADO (no confía solo en el JWT).
--  6. registrar_partida():
--     - el contacto solo se adjunta a una partida creada en esta llamada o a una
--       del MISMO dispositivo creada hace menos de 30 min (antes, con el id de
--       top_del_dia, cualquiera podía pegar un contacto falso a otra partida);
--     - versión de autorización validada contra public.autorizaciones;
--     - acepta_en acotada (no se acepta cualquier fecha del cliente);
--     - corrige el reloj del tótem con `enviado_en` (desfase > 2 min);
--     - un contacto inválido ya no tumba la partida (se descarta solo el contacto);
--     - límite de 20 partidas nuevas por dispositivo por minuto (PT429, el
--       cliente lo trata como transitorio y reintenta).
--  7. top_del_dia(): ya NO devuelve el id real; devuelve `ref` opaca y `es_mia`
--     para la partida p_mi_id.
--  8. resumen_dia(): agrega por_nivel_dificultad.

-- 1. Mínimo privilegio -------------------------------------------------------
revoke truncate, references, trigger on public.partidas, public.contactos, public.staff
  from anon, authenticated;

-- 2. Versiones de la autorización ------------------------------------------
create table public.autorizaciones (
  version text primary key check (char_length(version) between 1 and 40),
  texto_corto text not null,
  texto_completo text not null,
  vigente boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table public.autorizaciones enable row level security;
revoke all on public.autorizaciones from anon, authenticated;
grant select on public.autorizaciones to authenticated;
create policy "staff lee autorizaciones" on public.autorizaciones
  for select to authenticated using ((select public.es_staff()));

-- BORRADOR pendiente de aprobación legal (ver lib/crm/autorizacion.ts).
-- El texto debe ser IDÉNTICO al de la app (lo comprueba autorizacion.test.ts).
insert into public.autorizaciones (version, texto_corto, texto_completo) values (
  'v1-borrador-2026-12',
  $corto$Autorizo a Tecnoquímicas S.A. a tratar mi celular y/o correo para contactarme sobre el Gritómetro Noraver Garganta y enviarme información de sus marcas, según su Política de Tratamiento de Datos Personales (Ley 1581 de 2012).$corto$,
  $completo$De manera libre, previa, expresa e informada autorizo a TECNOQUÍMICAS S.A., [NIT por confirmar], con domicilio en [ciudad y dirección por confirmar], como responsable del tratamiento, para recolectar, almacenar, usar y suprimir los datos que entrego en esta actividad (nombre o apodo, número de celular y/o correo electrónico y el resultado de mi partida).

Finalidades: (1) contactarme en relación con el Gritómetro Noraver Garganta, incluida la entrega de premios si aplica; (2) enviarme información comercial, promocional y de bienestar de Noraver y otras marcas de Tecnoquímicas por celular, mensajería o correo; (3) elaborar estadísticas sobre la actividad.

Mis datos podrán ser tratados por terceros encargados que presten servicios a Tecnoquímicas (por ejemplo, proveedores de tecnología o de la activación), bajo las mismas finalidades y con las medidas de seguridad debidas.

Como titular tengo derecho a conocer, actualizar, rectificar y suprimir mis datos, a solicitar prueba de esta autorización, a revocarla, a ser informado del uso que se da a mis datos y a presentar quejas ante la Superintendencia de Industria y Comercio. Puedo ejercer estos derechos en [correo o canal de atención por confirmar]. La Política de Tratamiento de Datos Personales está disponible en [enlace por confirmar].

Entregar mis datos es voluntario: puedo jugar y aparecer en el ranking sin dejar celular ni correo. Declaro que soy mayor de edad o que cuento con la autorización de mi representante legal.$completo$
);

alter table public.contactos
  add constraint contactos_version_autorizacion_fkey
  foreign key (version_autorizacion) references public.autorizaciones (version);

-- 3. Dispositivos registrados -------------------------------------------------
create table public.dispositivos (
  id text primary key check (char_length(id) between 1 and 40),
  descripcion text,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table public.dispositivos enable row level security;
revoke all on public.dispositivos from anon, authenticated;
grant select on public.dispositivos to authenticated;
create policy "staff lee dispositivos" on public.dispositivos
  for select to authenticated using ((select public.es_staff()));
insert into public.dispositivos (id, descripcion) values ('totem-1', 'Tótem principal');

create index partidas_dispositivo_creado_idx on public.partidas (dispositivo, creado_en desc);

-- 4. Nombres bloqueados -------------------------------------------------------
-- patron en MAYÚSCULAS sin tildes. exacta = true compara palabra completa
-- (evita falsos positivos como VERGARA o MARICARMEN); false busca la
-- secuencia dentro del nombre sin espacios.
create table public.nombres_bloqueados (
  patron text primary key check (patron ~ '^[A-ZÑ]{2,20}$'),
  exacta boolean not null default false
);
alter table public.nombres_bloqueados enable row level security;
revoke all on public.nombres_bloqueados from anon, authenticated;
grant select on public.nombres_bloqueados to authenticated;
create policy "staff lee nombres bloqueados" on public.nombres_bloqueados
  for select to authenticated using ((select public.es_staff()));
insert into public.nombres_bloqueados (patron, exacta) values
  ('HIJUEPUTA', false), ('HIJODEPUTA', false), ('HPTA', false), ('GONORREA', false),
  ('MALPARIDO', false), ('MALPARIDA', false), ('CARECHIMBA', false), ('CAREMONDA', false),
  ('PIROBO', false), ('PIROBA', false), ('CACORRO', false), ('MIERDA', false),
  ('PUTA', false), ('PUTO', false), ('HITLER', false), ('PORNO', false),
  ('MARICA', true), ('MARIKA', true), ('MARICON', true), ('CULO', true), ('VERGA', true),
  ('MONDA', true), ('PERRA', true), ('ZORRA', true), ('NAZI', true), ('SEXO', true),
  ('PENE', true), ('POLLA', true), ('PICHA', true), ('CHUCHA', true), ('COÑO', true),
  ('HP', true), ('HDP', true);

create or replace function public.normalizar_nombre(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    translate(upper(coalesce(t, '')), 'ÁÉÍÓÚÜÀÈÌÒÙ0134578@$', 'AEIOUUAEIOUOIEASTBAS'),
    '[^A-ZÑ ]', '', 'g')
$$;

create or replace function public.nombre_bloqueado(t text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with n as (select public.normalizar_nombre(t) as v)
  select exists (
    select 1 from public.nombres_bloqueados b, n
    where (b.exacta and b.patron = any (string_to_array(n.v, ' ')))
       or (not b.exacta and replace(n.v, ' ', '') like '%' || b.patron || '%')
  );
$$;
revoke execute on function public.normalizar_nombre(text) from public, anon, authenticated;
revoke execute on function public.nombre_bloqueado(text) from public, anon, authenticated;

-- 5. es_staff: usuario real de Auth, con correo confirmado --------------------
create or replace function public.es_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.staff s on s.email = lower(u.email)
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until < now())
  );
$$;

-- 6. registrar_partida ---------------------------------------------------------
create or replace function public.registrar_partida(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v_disp text := coalesce(nullif(btrim(p ->> 'dispositivo'), ''), 'totem-1');
  v_jugado timestamptz := coalesce((p ->> 'jugado_en')::timestamptz, now());
  v_enviado timestamptz := (p ->> 'enviado_en')::timestamptz;
  v_desfase interval := interval '0';
  v_nombre text := left(upper(btrim(coalesce(p ->> 'nombre', ''))), 12);
  v_nuevo uuid;
  v_par record;
  v_pos int;
  v_acepta timestamptz;
  v_version text;
  c jsonb := p -> 'contacto';
begin
  if v_id is null then raise exception 'falta id'; end if;

  if not exists (select 1 from public.dispositivos d where d.id = v_disp and d.activo) then
    -- Transitorio para el cliente: la partida queda en la cola del tótem
    -- hasta que el staff registre el dispositivo.
    raise exception 'dispositivo no registrado: %', v_disp using errcode = 'PT403';
  end if;

  -- Límite simple contra inundaciones (los reintentos de un id existente no cuentan).
  if not exists (select 1 from public.partidas where id = v_id)
     and (select count(*) from public.partidas pa
          where pa.dispositivo = v_disp and pa.creado_en > now() - interval '1 minute') >= 20 then
    raise exception 'demasiadas partidas seguidas desde %', v_disp using errcode = 'PT429';
  end if;

  -- Reloj del tótem: si al enviar estaba desfasado más de 2 min, se corrige.
  if v_enviado is not null then
    v_desfase := now() - v_enviado;
    if abs(extract(epoch from v_desfase)) <= 120 then
      v_desfase := interval '0';
    end if;
    v_jugado := v_jugado + v_desfase;
  end if;
  -- Fecha imposible o muy vieja: se usa la hora del servidor.
  if v_jugado > now() + interval '10 minutes' or v_jugado < now() - interval '3 days' then
    v_jugado := now();
  end if;

  if v_nombre = '' or public.nombre_bloqueado(v_nombre) then
    v_nombre := 'JUGADOR';
  end if;

  insert into public.partidas (id, jugado_en, dia, dispositivo, nombre, dificultad, nivel, nivel_nombre, puntaje, pico, duracion_ms)
  values (
    v_id, v_jugado, public.dia_bogota(v_jugado), v_disp, v_nombre,
    p ->> 'dificultad',
    (p ->> 'nivel')::smallint,
    p ->> 'nivel_nombre',
    (p ->> 'puntaje')::int,
    (p ->> 'pico')::smallint,
    (p ->> 'duracion_ms')::int
  )
  on conflict (id) do nothing
  returning id into v_nuevo;

  select pa.dia, pa.puntaje, pa.jugado_en, pa.dispositivo, pa.creado_en
    into v_par
    from public.partidas pa where pa.id = v_id;

  -- Contacto: solo si la persona aceptó, y solo para una partida creada en
  -- esta llamada o recién creada por el MISMO dispositivo (la versión sin
  -- contacto puede llegar antes desde la cola del tótem).
  if c is not null and jsonb_typeof(c) = 'object' and (c ->> 'acepta_datos') = 'true'
     and (v_nuevo is not null
          or (v_par.dispositivo = v_disp and v_par.creado_en > now() - interval '30 minutes')) then
    begin
      v_version := c ->> 'version_autorizacion';
      if exists (select 1 from public.autorizaciones a where a.version = v_version) then
        v_acepta := (c ->> 'acepta_en')::timestamptz + v_desfase;
        -- La aceptación ocurre en /contact, justo después de jugar.
        if v_acepta is null
           or v_acepta < v_par.jugado_en - interval '5 minutes'
           or v_acepta > v_par.jugado_en + interval '2 hours'
           or v_acepta > now() + interval '1 minute' then
          v_acepta := now();
        end if;
        insert into public.contactos (partida_id, celular, correo, acepta_datos, acepta_en, version_autorizacion)
        values (
          v_id,
          nullif(regexp_replace(coalesce(c ->> 'celular', ''), '[^0-9+]', '', 'g'), ''),
          nullif(lower(btrim(coalesce(c ->> 'correo', ''))), ''),
          true,
          least(v_acepta, now()),
          v_version
        )
        on conflict (partida_id) do nothing;
      end if;
    exception when integrity_constraint_violation or data_exception then
      -- Un contacto inválido no tumba la partida.
      raise warning 'contacto descartado para %: %', v_id, sqlerrm;
    end;
  end if;

  select count(*) + 1 into v_pos
  from public.partidas pa
  join public.dispositivos d on d.id = pa.dispositivo and d.activo
  where pa.dia = v_par.dia and pa.puntaje > v_par.puntaje;

  return jsonb_build_object('id', v_id, 'dia', v_par.dia, 'posicion', v_pos);
end;
$$;
revoke execute on function public.registrar_partida(jsonb) from public;
grant execute on function public.registrar_partida(jsonb) to anon, authenticated;

-- 7. top_del_dia sin ids reales -------------------------------------------------
drop function public.top_del_dia(text, int);
create function public.top_del_dia(
  p_dificultad text default null,
  p_limite int default 10,
  p_mi_id uuid default null
)
returns table (ref text, es_mia boolean, nombre text, puntaje int, nivel smallint, nivel_nombre text, dificultad text, jugado_en timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select left(md5(pa.id::text), 12), coalesce(pa.id = p_mi_id, false),
         pa.nombre, pa.puntaje, pa.nivel, pa.nivel_nombre, pa.dificultad, pa.jugado_en
  from public.partidas pa
  join public.dispositivos d on d.id = pa.dispositivo and d.activo
  where pa.dia = public.dia_bogota(now())
    and (p_dificultad is null or pa.dificultad = p_dificultad)
  order by pa.puntaje desc, pa.jugado_en asc
  limit least(greatest(coalesce(p_limite, 10), 1), 50);
$$;
revoke execute on function public.top_del_dia(text, int, uuid) from public;
grant execute on function public.top_del_dia(text, int, uuid) to anon, authenticated;

-- 8. resumen_dia con niveles por dificultad ----------------------------------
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
    'por_nivel_dificultad', coalesce((select jsonb_agg(jsonb_build_object('dificultad', dificultad, 'nivel', nivel, 'nivel_nombre', nivel_nombre, 'partidas', n) order by dificultad, nivel)
               from (select dificultad, nivel, max(nivel_nombre) nivel_nombre, count(*) n from public.partidas where dia = d group by dificultad, nivel) x), '[]'::jsonb),
    'por_hora', coalesce((select jsonb_agg(jsonb_build_object('hora', h, 'partidas', n) order by h)
               from (select extract(hour from jugado_en at time zone 'America/Bogota')::int h, count(*) n
                     from public.partidas where dia = d group by 1) x), '[]'::jsonb),
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'partidas', n) order by dia desc)
               from (select dia, count(*) n from public.partidas group by dia order by dia desc limit 60) x), '[]'::jsonb)
  ) into r;
  return r;
end;
$$;
