-- Análisis de técnica por vídeo: la herramienta es del entrenador. Aquí solo se guardan los números de cada serie
-- (repeticiones, nota, velocidad, recorrido y avisos), nunca el vídeo. El cliente no los ve salvo que el entrenador
-- comparta ese análisis (visible_cliente); por eso no van en `registros`, que el cliente lee entero.
create table if not exists public.analisis_tecnica (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.clientes(id) on delete cascade,
  -- El vídeo que mandó el cliente, si salió de uno (si se borra, el análisis se queda)
  video_feedback_id text references public.video_feedback(id) on delete set null,
  ejercicio         text not null check (char_length(ejercicio) between 1 and 120),
  fecha             date not null default current_date,
  tipo              text not null check (tipo in ('sentadilla', 'banca', 'muerto')),
  resumen           jsonb not null check (jsonb_typeof(resumen->'reps') = 'array' and pg_column_size(resumen) < 20000),
  visible_cliente   boolean not null default false,
  created_at        timestamptz not null default now()
);
create index if not exists analisis_tecnica_client_idx on public.analisis_tecnica (client_id, fecha desc);
create index if not exists analisis_tecnica_video_idx on public.analisis_tecnica (video_feedback_id) where video_feedback_id is not null;

alter table public.analisis_tecnica enable row level security;

create policy "entrenador_gestiona_analisis_tecnica" on public.analisis_tecnica
  for all to authenticated
  using (exists (select 1 from public.clientes c where c.id = analisis_tecnica.client_id
    and (c."trainerId" = (select auth.uid()) or public.is_team_member_of(c."trainerId"))))
  with check (exists (select 1 from public.clientes c where c.id = analisis_tecnica.client_id
    and (c."trainerId" = (select auth.uid()) or public.is_team_member_of(c."trainerId"))));

create policy "cliente_ve_analisis_compartido" on public.analisis_tecnica
  for select to authenticated
  using (visible_cliente and exists (select 1 from public.clientes c where c.id = analisis_tecnica.client_id
    and c.auth_user_id = (select auth.uid())));

revoke all on public.analisis_tecnica from anon;

-- RGPD: entra en la exportación y en el borrado completo del cliente.
create or replace function public.client_data_tables()
 returns table(tbl text, col text)
 language sql
 immutable
 set search_path to 'public'
as $function$
  values
    ('actividades', 'client_id'), ('analisis_tecnica', 'client_id'), ('archivos_cliente', 'client_id'),
    ('ausencias', 'client_id'), ('bonos_cliente', 'client_id'), ('calendario_enlaces', 'client_id'),
    ('checkins', 'clientId'), ('ciclo_tracking', 'client_id'), ('citas', 'client_id'),
    ('clase_plazas', 'client_id'),
    ('cohorte_clientes', 'client_id'), ('decisiones_entrenador', 'client_id'), ('descansos', 'client_id'), ('dietas', 'cliente_id'), ('encuestas', 'cliente_id'),
    ('eventos_cliente', 'client_id'),
    ('exercise_usage_events', 'client_id'), ('foto_sessions', 'client_id'), ('fotos', 'cliente_id'),
    ('fv_profile_trials', 'client_id'), ('habitos', 'clientId'), ('notas_antes_sesion', 'client_id'), ('notas_privadas_cliente', 'client_id'),
    ('notificaciones', 'client_id'),
    ('plan_history', 'clientId'), ('planes', 'clientId'), ('programacion_mensajes', 'clientId'),
    ('progress_photos', 'clientId'), ('push_subscriptions', 'client_id'), ('readiness_checkins', 'clientId'),
    ('recordatorios_enviados', 'client_id'),
    ('registros', 'clientId'), ('registros_dolor', 'clientId'), ('registros_habitos', 'clientId'),
    ('registros_peso', 'clientId'), ('session_load', 'client_id'), ('session_reactions', 'clientId'),
    ('solicitudes_programacion', 'client_id'),
    ('strava_conexiones', 'client_id'),
    ('survey_responses', 'client_id'), ('survey_schedules', 'client_id'),
    ('tareas_cliente', 'client_id'), ('tareas_hechas', 'client_id'), ('test_resultados', 'client_id'),
    ('valoraciones', 'client_id'), ('video_feedback', 'client_id'), ('waivers', 'clientId'),
    ('weekly_reviews', 'clientId')
$function$;
