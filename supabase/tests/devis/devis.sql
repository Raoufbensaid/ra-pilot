-- Test de Ra Devis (transaction annulée : rien n'est enregistré).
-- Lancer : pnpm exec supabase db query --remote --yes -f supabase/tests/devis/devis.sql
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.local', 'authenticated', 'authenticated', now());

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
grant execute on function pg_temp.expect_error(text, text) to authenticated, anon;

create function pg_temp.login(p_letter text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"00000000-0000-4000-a000-00000000000%s","role":"authenticated"}', p_letter), true);
$$;

create function pg_temp.v(p text) returns uuid language sql as $$ select current_setting(p)::uuid $$;
grant execute on function pg_temp.v(text) to authenticated;

create function pg_temp.q(p text) returns devis.quotes language sql as $$
  select * from devis.quotes where id = current_setting(p)::uuid
$$;
grant execute on function pg_temp.q(text) to authenticated;

create function pg_temp.line(p_label text, p_qty numeric, p_price bigint, p_rate int) returns jsonb
language sql as $$
  select jsonb_build_object('label', p_label, 'quantity', p_qty, 'unit', 'u',
                            'unit_price_cents', p_price, 'vat_rate', p_rate)
$$;
grant execute on function pg_temp.line(text, numeric, bigint, int) to authenticated;

-- ── 1. Envoi refusé sans entreprise, puis entreprise et client ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.c1', devis.save_client('{"name":"Boulangerie Paul","email":"paul@test.local","address":"1 rue du Pain"}')::text, true);
select set_config('t.q0', devis.save_quote(jsonb_build_object(
  'client_id', current_setting('t.c1'), 'title', 'Site web',
  'lines', jsonb_build_array(pg_temp.line('Maquette', 1, 50000, 2000))))::text, true);
select pg_temp.expect_error(format('select devis.send_quote(%L)', current_setting('t.q0')), 'company_missing');
select devis.save_company('{"name":"Raouf Studio","address":"Lyon","siret":"123 456 789 00010","vat_applicable":true,"payment_terms":"30 jours","validity_days":15}');
do $$ begin
  if (select validity_days from devis.company) <> 15 then raise exception '1 : validité de 15 jours attendue'; end if;
end $$;

-- ── 2. Totaux : mêmes exemples que @ra/devis-core ──
select set_config('t.q1', devis.save_quote(jsonb_build_object(
  'client_id', current_setting('t.c1'), 'title', 'Exemple TVA',
  'lines', jsonb_build_array(
    pg_temp.line('A', 1, 1001, 2000), pg_temp.line('B', 1, 1001, 2000), pg_temp.line('C', 2, 500, 550))))::text, true);
do $$ declare q devis.quotes := pg_temp.q('t.q1'); begin
  if q.ht_cents <> 3002 or q.vat_cents <> 455 or q.ttc_cents <> 3457 then
    raise exception '2 : 30,02 HT, 4,55 TVA, 34,57 TTC attendus, obtenu % % %', q.ht_cents, q.vat_cents, q.ttc_cents; end if;
  if q.vat_by_rate <> '[{"rate": 550, "base_cents": 1000, "vat_cents": 55}, {"rate": 2000, "base_cents": 2002, "vat_cents": 400}]'::jsonb then
    raise exception '2 : TVA par taux, obtenu %', q.vat_by_rate; end if;
  if q.valid_until <> q.issued_on + 15 then raise exception '2 : validité de 15 jours, obtenu %', q.valid_until; end if;
  if q.status <> 'draft' or q.number is not null then raise exception '2 : brouillon sans numéro attendu'; end if;
end $$;
select devis.save_quote(jsonb_build_object('id', current_setting('t.q1'), 'client_id', current_setting('t.c1'),
  'lines', jsonb_build_array(pg_temp.line('Tiers', 0.333, 1000, 2000), pg_temp.line('Demi', 1.5, 15, 2000),
                             pg_temp.line('Dix centimes', 1, 10, 2000), pg_temp.line('Dix centimes', 1, 10, 2000),
                             pg_temp.line('Dix centimes', 1, 10, 2000))));
do $$ declare q devis.quotes := pg_temp.q('t.q1'); begin
  -- 333 + 23 + 30 = 386 HT ; TVA 20 % de 386 = 77,2 → 77.
  if q.ht_cents <> 386 or q.vat_cents <> 77 or q.ttc_cents <> 463 then
    raise exception '2 : arrondis attendus 386 / 77 / 463, obtenu % % %', q.ht_cents, q.vat_cents, q.ttc_cents; end if;
  if (select count(*) from devis.quote_lines where quote_id = q.id) <> 5 then raise exception '2 : 5 lignes'; end if;
end $$;
select pg_temp.expect_error(format('select devis.save_quote(%L)', jsonb_build_object(
  'client_id', current_setting('t.c1'), 'lines', jsonb_build_array(pg_temp.line('X', 0, 100, 2000)))), 'invalid_quote');
select pg_temp.expect_error(format('select devis.save_quote(%L)', jsonb_build_object(
  'client_id', current_setting('t.c1'), 'lines', jsonb_build_array(pg_temp.line('X', 1, 100, 1900)))), 'invalid_quote');
select pg_temp.expect_error(format('select devis.save_quote(%L)', jsonb_build_object(
  'client_id', current_setting('t.c1'), 'lines', jsonb_build_array(pg_temp.line('  ', 1, 100, 2000)))), 'invalid_quote');

-- ── 3. Envoi : numéro continu, devis figé, lien ──
select pg_temp.expect_error(format('select devis.send_quote(%L)',
  devis.save_quote(jsonb_build_object('client_id', current_setting('t.c1'), 'lines', '[]'::jsonb)))::text, 'invalid_quote');
select set_config('t.s1', devis.send_quote(pg_temp.v('t.q0'))::text, true);
select set_config('t.s2', devis.send_quote(pg_temp.v('t.q1'))::text, true);
do $$ declare
  y text := extract(year from current_date)::text;
  s1 jsonb := current_setting('t.s1')::jsonb; s2 jsonb := current_setting('t.s2')::jsonb;
  q devis.quotes := pg_temp.q('t.q0');
begin
  if s1 ->> 'number' <> 'D-' || y || '-0001' or s2 ->> 'number' <> 'D-' || y || '-0002' then
    raise exception '3 : numéros 0001 puis 0002 attendus, obtenu % %', s1, s2; end if;
  if char_length(s1 ->> 'token') < 40 then raise exception '3 : jeton long attendu'; end if;
  if q.status <> 'sent' or q.client_snapshot ->> 'name' <> 'Boulangerie Paul'
     or q.company_snapshot ->> 'siret' <> '123 456 789 00010' then
    raise exception '3 : devis figé avec entreprise et client, obtenu %', row_to_json(q); end if;
end $$;
select pg_temp.expect_error(format('select devis.save_quote(%L)', jsonb_build_object(
  'id', current_setting('t.q0'), 'client_id', current_setting('t.c1'), 'lines', '[]'::jsonb)), 'quote_locked');
select pg_temp.expect_error(format('select devis.delete_quote(%L)', current_setting('t.q0')), 'quote_locked');
select pg_temp.expect_error(format('select devis.send_quote(%L)', current_setting('t.q0')), 'quote_locked');
-- Le client change après l'envoi : le devis garde ce qui a été envoyé.
select devis.save_client(jsonb_build_object('id', current_setting('t.c1'), 'name', 'Paul SAS'));
do $$ begin
  if (pg_temp.q('t.q0')).client_snapshot ->> 'name' <> 'Boulangerie Paul' then raise exception '3 : copie du client figée'; end if;
end $$;
reset role;

-- ── 4. Isolation : B ne voit ni ne modifie rien de A ──
select pg_temp.login('b');
set local role authenticated;
do $$ begin
  if (select count(*) from devis.quotes) + (select count(*) from devis.clients)
     + (select count(*) from devis.company) + (select count(*) from devis.quote_lines) <> 0 then
    raise exception '4 : B ne lit rien de A'; end if;
end $$;
select pg_temp.expect_error(format('select devis.duplicate_quote(%L)', current_setting('t.q0')), 'not_found');
select pg_temp.expect_error(format('select devis.save_quote(%L)', jsonb_build_object(
  'client_id', current_setting('t.c1'), 'lines', '[]'::jsonb)), 'not_found');
select pg_temp.expect_error('insert into devis.clients (name) values (''x'')', '42501');
select pg_temp.expect_error(format('update devis.quotes set ttc_cents = 1 where id = %L', current_setting('t.q0')), '42501');
-- B a son propre compteur : son premier devis porte le numéro 0001.
select devis.save_company('{"name":"B"}');
select set_config('t.cb', devis.save_client('{"name":"Client de B"}')::text, true);
do $$ declare id uuid := devis.save_quote(jsonb_build_object('client_id', current_setting('t.cb'),
  'lines', jsonb_build_array(pg_temp.line('X', 1, 100, 0)))); begin
  if (devis.send_quote(id)) ->> 'number' not like '%-0001' then raise exception '4 : compteur propre à B'; end if;
end $$;
reset role;

-- ── 5. Page publique : lecture, mauvais jeton, refus des réponses invalides ──
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$ declare v jsonb := devis.token_view_quote((current_setting('t.s1')::jsonb) ->> 'token'); begin
  if v ->> 'state' <> 'sent' or v ->> 'title' <> 'Site web' or (v ->> 'ttc_cents')::int <> 60000
     or v -> 'company' ->> 'name' <> 'Raouf Studio' or jsonb_array_length(v -> 'lines') <> 1 then
    raise exception '5 : devis lisible par le lien, obtenu %', v; end if;
  if devis.token_view_quote('faux') ->> 'state' <> 'invalid' then raise exception '5 : jeton faux'; end if;
end $$;
select pg_temp.expect_error('select devis.token_respond_quote(''faux'', true, ''Paul'')', 'invalid_token');
select pg_temp.expect_error(format('select devis.token_respond_quote(%L, true, %L)',
  (current_setting('t.s1')::jsonb) ->> 'token', ' '), 'name_required');
select pg_temp.expect_error('select * from devis.quotes', '42501');
select pg_temp.expect_error('select devis.save_client(''{"name":"x"}'')', '42501');
select pg_temp.expect_error('select devis.pilot_dashboard()', '42501');

-- ── 6. Acceptation par le lien, puis réponse unique ──
do $$ declare v jsonb := devis.token_respond_quote((current_setting('t.s1')::jsonb) ->> 'token', true, 'Paul Martin'); begin
  if v ->> 'state' <> 'accepted' or v ->> 'responder_name' <> 'Paul Martin' then
    raise exception '6 : accepté par Paul Martin, obtenu %', v; end if;
end $$;
select pg_temp.expect_error(format('select devis.token_respond_quote(%L, false, null)',
  (current_setting('t.s1')::jsonb) ->> 'token'), 'already_answered');
-- Refus sans nom.
do $$ begin
  if devis.token_respond_quote((current_setting('t.s2')::jsonb) ->> 'token', false, null) ->> 'state' <> 'refused' then
    raise exception '6 : refus attendu'; end if;
end $$;
reset role;

-- ── 7. Expiration, nouveau lien, statut noté à la main, duplication ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.q3', devis.save_quote(jsonb_build_object('client_id', current_setting('t.c1'),
  'lines', jsonb_build_array(pg_temp.line('X', 1, 1000, 2000))))::text, true);
select set_config('t.s3', devis.send_quote(pg_temp.v('t.q3'))::text, true);
reset role;
update devis.quotes set valid_until = current_date - 1, issued_on = current_date - 1 where id = pg_temp.v('t.q3');
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$ begin
  if devis.token_view_quote((current_setting('t.s3')::jsonb) ->> 'token') ->> 'state' <> 'expired' then
    raise exception '7 : expiré attendu'; end if;
end $$;
select pg_temp.expect_error(format('select devis.token_respond_quote(%L, true, %L)',
  (current_setting('t.s3')::jsonb) ->> 'token', 'Paul'), 'expired');
reset role;
update devis.quotes set valid_until = current_date + 30 where id = pg_temp.v('t.q3');
select pg_temp.login('a');
set local role authenticated;
select set_config('t.l2', devis.renew_link(pg_temp.v('t.q3')), true);
do $$ begin
  if devis.token_view_quote((current_setting('t.s3')::jsonb) ->> 'token') ->> 'state' <> 'invalid' then
    raise exception '7 : l''ancien lien ne marche plus'; end if;
  if devis.token_view_quote(current_setting('t.l2')) ->> 'state' <> 'sent' then
    raise exception '7 : le nouveau lien marche'; end if;
end $$;
select devis.set_quote_status(pg_temp.v('t.q3'), 'accepted');
do $$ begin
  if (pg_temp.q('t.q3')).status <> 'accepted' or (pg_temp.q('t.q3')).response_via <> 'owner' then
    raise exception '7 : accepté à la main'; end if;
end $$;
select pg_temp.expect_error(format('select devis.set_quote_status(%L, %L)', current_setting('t.q3'), 'draft'), 'invalid_status');
do $$ declare v_id uuid := devis.duplicate_quote(pg_temp.v('t.q3')); q devis.quotes; begin
  select * into q from devis.quotes where quotes.id = v_id;
  if q.status <> 'draft' or q.number is not null or q.ttc_cents <> 1200
     or (select count(*) from devis.quote_lines where quote_id = v_id) <> 1 then
    raise exception '7 : copie en brouillon attendue, obtenu %', row_to_json(q); end if;
  perform devis.delete_quote(v_id);
end $$;
select devis.archive_client(pg_temp.v('t.c1'));
do $$ begin
  if (select archived_at from devis.clients where id = pg_temp.v('t.c1')) is null then raise exception '7 : client archivé'; end if;
end $$;

-- ── 8. Passerelle Ra Pilot : devis à relancer et chiffres ──
select set_config('t.q4', devis.save_quote(jsonb_build_object('client_id', current_setting('t.c1'),
  'lines', jsonb_build_array(pg_temp.line('Suivi', 1, 10000, 2000))))::text, true);
select devis.send_quote(pg_temp.v('t.q4'));
reset role;
update devis.quotes set sent_at = now() - interval '10 days' where id = pg_temp.v('t.q4');
select pg_temp.login('a');
set local role authenticated;
do $$ declare d jsonb := devis.pilot_dashboard(); begin
  if (d ->> 'action_count')::int <> 1 or d -> 'actions' -> 0 ->> 'kind' <> 'quote_to_follow_up'
     or (d -> 'actions' -> 0 ->> 'amount_cents')::int <> 12000
     or d -> 'actions' -> 0 ->> 'client_name' <> 'Paul SAS' then
    raise exception '8 : un devis à relancer, obtenu %', d; end if;
  if (d ->> 'pending_cents')::bigint <> 12000 or (d ->> 'pending_count')::int <> 1 then
    raise exception '8 : 120 € en attente, obtenu %', d; end if;
  if (d ->> 'accepted_month_cents')::bigint <> 61200 or (d ->> 'accepted_month_count')::int <> 2 then
    raise exception '8 : 612 € acceptés ce mois (600 + 12), obtenu %', d; end if;
  if (d ->> 'answered_90')::int <> 3 or (d ->> 'accepted_90')::int <> 2 then
    raise exception '8 : 2 acceptés sur 3 réponses, obtenu %', d; end if;
end $$;
reset role;

-- ── 9. Franchise de TVA : aucune TVA, même avec des taux sur les lignes ──
select pg_temp.login('a');
set local role authenticated;
select devis.save_company('{"name":"Raouf Studio","vat_applicable":false}');
do $$ declare v_id uuid := devis.save_quote(jsonb_build_object('client_id', devis.save_client('{"name":"Franchise"}'),
  'lines', jsonb_build_array(pg_temp.line('X', 2, 4000, 2000)))); q devis.quotes; begin
  select * into q from devis.quotes where quotes.id = v_id;
  if q.vat_applicable or q.ht_cents <> 8000 or q.vat_cents <> 0 or q.ttc_cents <> 8000 or q.vat_by_rate <> '[]'::jsonb then
    raise exception '9 : 80 € sans TVA attendus, obtenu %', row_to_json(q); end if;
end $$;
reset role;

select 'devis.sql : tout est bon' as resultat;
rollback;
