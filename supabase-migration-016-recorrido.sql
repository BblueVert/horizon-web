-- HORIZON — migración 016: recorrido de las visitas en la web (landing, /demo y /agendar)
-- Proyecto Supabase de HORIZON (dkitbnrpwmwrfnmztdfc). No depende de otras tablas. Idempotente.
--
-- Cada fila es algo que pasó en una visita: abrió una página, vio una sección, tocó un botón, se fue.
-- "visita" es un número al azar que dura lo que dura la pestaña. No se guarda IP, nombre, correo,
-- teléfono ni nada que la persona escriba.
-- Todo pasa por api/recorrido.js con service role: sin acceso anon ni authenticated.

create table if not exists public.web_eventos (
  id          bigint generated always as identity primary key,
  visita      uuid        not null,
  pagina      text        not null check (char_length(pagina) between 1 and 80),
  tipo        text        not null check (tipo in ('vista','seccion','tiempo','salida','clic','duda','rubro',
                                                   'calculadora','respuesta','campo','error','demo_reserva','sin_presupuesto','agendo')),
  detalle     text        check (char_length(detalle) <= 120),
  valor       integer     check (valor between 0 and 86400000),
  t           integer     not null default 0 check (t between 0 and 604800),  -- segundos desde que empezó la visita
  origen      text        check (char_length(origen) <= 100),                 -- fuente / campaña / anuncio
  dispositivo text        check (dispositivo in ('celular','tablet','computador')),
  created_at  timestamptz not null default now()
);
create index if not exists web_eventos_visita_idx on public.web_eventos(visita, id);
create index if not exists web_eventos_fecha_idx  on public.web_eventos(created_at desc);

alter table public.web_eventos enable row level security;
-- Sin policies a propósito: solo service_role (api/recorrido.js) lee y escribe.
revoke all on public.web_eventos from anon, authenticated;
grant select, insert on public.web_eventos to service_role;

-- Resumen para /ops/recorrido. Cuenta solo visitas que entraron por la portada:
-- deja fuera a quien abre una demo o /agendar desde el enlace de una propuesta.
create or replace function public.recorrido_resumen(p_dias integer default 30, p_origen text default null)
returns jsonb language sql stable set search_path = '' as $$
with ev as (
  select * from public.web_eventos where created_at >= now() - make_interval(days => least(greatest(p_dias, 1), 400))
), base as (
  select visita, min(created_at) as inicio,
         coalesce(nullif(max(origen), ''), 'directo') as origen, max(dispositivo) as dispositivo,
         coalesce(sum(valor) filter (where tipo = 'tiempo'), 0) as segundos,
         bool_or(tipo = 'seccion' and pagina = '/' and detalle <> 'portada')   as bajo,
         bool_or(tipo = 'seccion' and detalle = 'como-funciona')               as sistema,
         bool_or(tipo = 'seccion' and detalle = 'precios')                     as precios,
         bool_or(tipo = 'vista'   and pagina like '/demo/%')                   as demo,
         bool_or(tipo = 'clic'    and detalle = 'whatsapp')                    as whatsapp,
         bool_or(tipo = 'vista'   and pagina = '/agendar')                     as agendar,
         bool_or(tipo = 'clic'    and detalle = 'btnQ')                        as preguntas,
         bool_or(tipo = 'agendo')                                              as agendo
  from ev group by visita
  having (array_agg(pagina order by id) filter (where tipo = 'vista'))[1] = '/'
), v as (select * from base where p_origen is null or origen = p_origen),
e as (select ev.* from ev join v using (visita)),
ultimo as (
  select distinct on (visita) visita, pagina, detalle from e
  where tipo in ('seccion', 'salida') order by visita, id desc
)
select jsonb_build_object(
  'total', (select jsonb_build_object(
     'visitas', count(*), 'bajo', count(*) filter (where bajo), 'sistema', count(*) filter (where sistema),
     'precios', count(*) filter (where precios), 'demo', count(*) filter (where demo),
     'whatsapp', count(*) filter (where whatsapp), 'agendar', count(*) filter (where agendar),
     'preguntas', count(*) filter (where preguntas), 'agendo', count(*) filter (where agendo),
     'segundos', percentile_cont(0.5) within group (order by segundos)) from v),
  'carga_ms', (select percentile_cont(0.5) within group (order by valor) from e where tipo = 'vista' and pagina = '/' and valor > 0),
  'origenes', (select coalesce(jsonb_agg(distinct origen), '[]') from base),
  'anuncios', (select coalesce(jsonb_agg(x order by x.visitas desc), '[]') from (
     select origen, count(*) visitas, count(*) filter (where bajo) bajo, count(*) filter (where precios) precios,
            count(*) filter (where demo) demo, count(*) filter (where whatsapp) whatsapp,
            count(*) filter (where agendar) agendar, count(*) filter (where agendo) agendo,
            percentile_cont(0.5) within group (order by segundos) segundos
     from v group by origen order by count(*) desc limit 60) x),
  'dispositivos', (select coalesce(jsonb_agg(x order by x.visitas desc), '[]') from (
     select coalesce(dispositivo, 'sin dato') dispositivo, count(*) visitas, count(*) filter (where agendo) agendo from v group by 1) x),
  'salidas', (select coalesce(jsonb_agg(x order by x.visitas desc), '[]') from (
     select u.pagina, u.detalle, count(*) visitas from ultimo u join v using (visita) where not v.agendo group by 1, 2 order by 3 desc limit 20) x),
  'secciones', (select coalesce(jsonb_agg(x order by x.visitas desc), '[]') from (
     select pagina, detalle, count(*) visitas, round(avg(s)) segundos from (
       select visita, pagina, detalle, sum(valor) s from e where tipo = 'tiempo' group by 1, 2, 3) q
     group by 1, 2 order by 3 desc limit 30) x),
  'detalles', (select coalesce(jsonb_agg(x order by x.visitas desc), '[]') from (
     select tipo, pagina, detalle, count(distinct visita) visitas from e
     where tipo in ('clic', 'duda', 'rubro', 'respuesta', 'campo', 'error', 'demo_reserva', 'sin_presupuesto')
     group by 1, 2, 3 order by 4 desc limit 150) x),
  'calculadora', (select jsonb_build_object('visitas', count(*),
     'mensajes', percentile_cont(0.5) within group (order by split_part(detalle, '|', 1)::int),
     'sin_respuesta', percentile_cont(0.5) within group (order by split_part(detalle, '|', 2)::int),
     'precio', percentile_cont(0.5) within group (order by split_part(detalle, '|', 3)::int))
     from (select distinct on (visita) detalle from e where tipo = 'calculadora' and detalle ~ '^\d{1,7}\|\d{1,7}\|\d{1,7}$' order by visita, id desc) c),
  'ultimas', (select coalesce(jsonb_agg(x order by x.inicio desc), '[]') from (
     select v.inicio, v.origen, v.dispositivo, v.segundos, v.agendo,
       (select jsonb_agg(jsonb_build_object('tipo', p.tipo, 'pagina', p.pagina, 'detalle', p.detalle, 't', p.t) order by p.id)
        from (select * from e where e.visita = v.visita and tipo not in ('tiempo', 'campo') order by id limit 60) p) pasos
     from v order by v.inicio desc limit 25) x)
);
$$;
revoke all on function public.recorrido_resumen(integer, text) from public, anon, authenticated;
grant execute on function public.recorrido_resumen(integer, text) to service_role;
