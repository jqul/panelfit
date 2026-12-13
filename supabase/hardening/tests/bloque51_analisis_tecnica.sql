-- Prueba de migrations/20261213000010_analisis_tecnica.sql
-- (el análisis de técnica es del entrenador; el cliente solo ve lo compartido y no puede compartirlo ni cambiarlo).
--
-- EJECUTAR SOLO EN UN BRANCH / ENTORNO DE PRUEBAS, NUNCA EN PRODUCCIÓN. Termina en ROLLBACK: no deja datos.
begin;
create temp table resultados (caso text, ok boolean, detalle text) on commit drop;
grant all on resultados to public;
alter table public.entrenadores disable trigger welcome_email_trigger;
insert into public.entrenadores (uid, email, "displayName", approved, rol, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 't1@test.local', 'Entrenador 1', true, 'trainer', 'trainer'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 't2@test.local', 'Entrenador 2', true, 'trainer', 'trainer');
insert into auth.users (id, email) values ('cccccccc-0000-0000-0000-000000000001', 'c1@test.local'), ('cccccccc-0000-0000-0000-000000000002', 'c2@test.local');
insert into public.clientes (id, "trainerId", name, token, auth_user_id) values
  ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Uno', 'tok-1', 'cccccccc-0000-0000-0000-000000000001'),
  ('11111111-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'Dos', 'tok-2', 'cccccccc-0000-0000-0000-000000000002');
insert into public.video_feedback (id, trainer_id, client_id, exercise_name, video_url, created_at) values
  ('vf1', 'aaaaaaaa-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'Press banca', 'x.mp4', 1);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare st text;
begin
  st := 'sin error';
  begin insert into public.analisis_tecnica (id, client_id, video_feedback_id, ejercicio, tipo, resumen) values
    ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'vf1', 'Press banca', 'banca', '{"reps":[{"n":1,"nota":92}]}');
  exception when others then st := sqlstate; end;
  insert into resultados values ('T1 el entrenador guarda un análisis', st = 'sin error', st);
  st := 'sin error';
  begin insert into public.analisis_tecnica (client_id, ejercicio, tipo, resumen) values ('11111111-0000-0000-0000-000000000001', 'Curl', 'curl', '{"reps":[]}');
  exception when others then st := sqlstate; end;
  insert into resultados values ('T2 un levantamiento desconocido no vale', st = '23514', st);
end $$;

select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare n int; st text;
begin
  select count(*) into n from public.analisis_tecnica;
  insert into resultados values ('T3 el cliente NO ve lo que no se ha compartido', n = 0, n::text);
  update public.analisis_tecnica set visible_cliente = true; get diagnostics n = row_count;
  insert into resultados values ('T4 ni puede compartírselo él', n = 0, n::text);
  st := 'sin error';
  begin insert into public.analisis_tecnica (client_id, ejercicio, tipo, resumen, visible_cliente) values ('11111111-0000-0000-0000-000000000001', 'Press banca', 'banca', '{"reps":[]}', true);
  exception when others then st := sqlstate; end;
  insert into resultados values ('T5 ni crear uno', st = '42501', st);
end $$;

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare n int;
begin
  select count(*) into n from public.analisis_tecnica;
  insert into resultados values ('T6 otro entrenador no lo ve', n = 0, n::text);
end $$;

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);
update public.analisis_tecnica set visible_cliente = true;

select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare n int;
begin
  select count(*) into n from public.analisis_tecnica;
  insert into resultados values ('T7 compartido, el cliente lo ve', n = 1, n::text);
  delete from public.analisis_tecnica; get diagnostics n = row_count;
  insert into resultados values ('T8 pero no lo puede borrar', n = 0, n::text);
end $$;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare n int;
begin
  select count(*) into n from public.analisis_tecnica;
  insert into resultados values ('T9 otro cliente no ve el compartido', n = 0, n::text);
end $$;

reset role;
delete from public.video_feedback where id = 'vf1';
do $$
declare n int; b boolean;
begin
  select count(*) into n from public.analisis_tecnica where video_feedback_id is null;
  insert into resultados values ('T10 si se borra el vídeo, el análisis se queda', n = 1, n::text);
  select exists (select 1 from public.client_data_tables() where tbl = 'analisis_tecnica') into b;
  insert into resultados values ('T11 entra en el RGPD', b, b::text);
end $$;
set local role anon;
do $$
declare st text;
begin
  st := 'sin error';
  begin perform 1 from public.analisis_tecnica; exception when others then st := sqlstate; end;
  insert into resultados values ('T12 sin sesión, nada', st = '42501', st);
end $$;
reset role;
select caso, case when ok then 'OK' else 'FALLO' end as resultado, detalle from resultados order by length(split_part(caso, ' ', 1)), caso;
rollback;
