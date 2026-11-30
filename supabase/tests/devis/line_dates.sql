-- Test des dates de ligne de Ra Devis (transaction annulée : rien n'est enregistré).
-- Lancer : pnpm exec supabase db query --remote --yes -f supabase/tests/devis/line_dates.sql
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now());

create function pg_temp.expect_error(stmt text, code text) returns void
language plpgsql as $$
begin
  execute stmt;
  raise exception 'attendu : erreur %, obtenu : succès (%)', code, stmt;
exception when others then
  if sqlerrm <> code and sqlstate <> code then
    raise exception 'attendu : erreur %, obtenu : % (%)', code, sqlerrm, stmt;
  end if;
end $$;
grant execute on function pg_temp.expect_error(text, text) to authenticated;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

select devis.save_company('{"name":"Raouf Studio","vat_applicable":false}');
select set_config('t.c', devis.save_client('{"name":"Client dates"}')::text, true);

-- ── 1. Une date par ligne, facultative ──
select set_config('t.q', devis.save_quote(jsonb_build_object(
  'client_id', current_setting('t.c'),
  'lines', jsonb_build_array(
    jsonb_build_object('label', 'Transport', 'quantity', 1, 'unit', 'forfait',
                       'unit_price_cents', 10000, 'vat_rate', 0, 'date', '2026-12-03'),
    jsonb_build_object('label', 'Transport', 'quantity', 1, 'unit', 'forfait',
                       'unit_price_cents', 10000, 'vat_rate', 0, 'date', '2026-12-10'),
    jsonb_build_object('label', 'Frais', 'quantity', 1, 'unit', '',
                       'unit_price_cents', 500, 'vat_rate', 0))))::text, true);
do $$ declare d date[]; begin
  select array_agg(line_date order by position) into d
    from devis.quote_lines where quote_id = current_setting('t.q')::uuid;
  if d is distinct from array['2026-12-03', '2026-12-10', null]::date[] then
    raise exception '1 : dates 03/12, 10/12 et aucune attendues, obtenu %', d; end if;
end $$;

-- ── 2. Date impossible ou hors limites : devis refusé ──
select pg_temp.expect_error(format('select devis.save_quote(%L)', jsonb_build_object(
  'client_id', current_setting('t.c'), 'lines', jsonb_build_array(jsonb_build_object(
    'label', 'X', 'quantity', 1, 'unit_price_cents', 100, 'vat_rate', 0, 'date', '2026-02-31')))),
  'invalid_quote');
select pg_temp.expect_error(format('select devis.save_quote(%L)', jsonb_build_object(
  'client_id', current_setting('t.c'), 'lines', jsonb_build_array(jsonb_build_object(
    'label', 'X', 'quantity', 1, 'unit_price_cents', 100, 'vat_rate', 0, 'date', '1990-01-01')))),
  'invalid_quote');

-- ── 3. La duplication garde les dates ──
do $$ declare v_id uuid := devis.duplicate_quote(current_setting('t.q')::uuid); d date[]; begin
  select array_agg(line_date order by position) into d from devis.quote_lines where quote_id = v_id;
  if d is distinct from array['2026-12-03', '2026-12-10', null]::date[] then
    raise exception '3 : dates copiées attendues, obtenu %', d; end if;
end $$;

-- ── 4. La page du client montre les dates ──
select set_config('t.s', devis.send_quote(current_setting('t.q')::uuid)::text, true);
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$ declare v jsonb := devis.token_view_quote((current_setting('t.s')::jsonb) ->> 'token'); begin
  if v -> 'lines' -> 0 ->> 'date' <> '2026-12-03' or v -> 'lines' -> 1 ->> 'date' <> '2026-12-10'
     or (v -> 'lines' -> 2 -> 'date') <> 'null'::jsonb then
    raise exception '4 : dates sur la page publique, obtenu %', v -> 'lines'; end if;
end $$;
reset role;

select 'line_dates.sql : tout est bon' as resultat;
rollback;
