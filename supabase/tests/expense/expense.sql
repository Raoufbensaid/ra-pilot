-- Ra Expense (transaction annulée) : notes, kilomètres calculés par la base,
-- plafonds, justificatif exigé, circuit, remboursement, stockage, isolation.
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000d', 'd@test.local', 'authenticated', 'authenticated', now());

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
create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'échec : %', label; end if;
end $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon;

select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Bureau')::text, true);
select expense.save_settings(current_setting('t.org')::uuid,
  '{"mileage_rates":{"3":0.529,"4":0.606,"5":0.636,"6":0.665,"7":0.697},"caps":{"meal":2000},"receipt_above_cents":1500}');
reset role;
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member');

-- ── 1. B crée une note : repas au-dessus du plafond, kilomètres calculés ──
select pg_temp.login('b');
set local role authenticated;
select set_config('t.rep', expense.save_report(current_setting('t.org')::uuid, null, 'Salon de Lyon')::text, true);
select pg_temp.check((expense.save_item(current_setting('t.rep')::uuid, null, jsonb_build_object(
  'day', current_date, 'category', 'meal', 'merchant', 'Brasserie', 'amount_cents', 2500)) ->> 'over_cap')::boolean,
  '1 : repas au-dessus du plafond signalé');
select pg_temp.check((expense.save_item(current_setting('t.rep')::uuid, null, jsonb_build_object(
  'day', current_date, 'category', 'mileage', 'km', 100, 'cv', 5, 'amount_cents', 999999)) ->> 'amount_cents')::int = 6360,
  '1 : 100 km en 5 CV = 63,60 € (montant saisi ignoré)');
select pg_temp.check((expense.report_get(current_setting('t.rep')::uuid) ->> 'total_cents')::int = 8860, '1 : total 88,60 €');
select pg_temp.expect_error(format('select expense.save_item(%L, null, ''{"day":"2026-01-01","category":"casino","amount_cents":100}'')',
  current_setting('t.rep')), 'invalid_item');
select pg_temp.expect_error(format('select expense.save_item(%L, null, %L)', current_setting('t.rep'), jsonb_build_object(
  'day', current_date, 'category', 'hotel', 'amount_cents', 9000,
  'receipt_path', current_setting('t.org') || '/00000000-0000-4000-a000-00000000000a/x.jpg')), 'invalid_receipt');

-- ── 2. Justificatif exigé au-dessus de 15 € ──
select pg_temp.expect_error(format('select expense.submit_report(%L)', current_setting('t.rep')), 'receipt_missing');
reset role;
insert into storage.objects (bucket_id, name, owner_id, metadata)
values ('expense-receipts', current_setting('t.org') || '/00000000-0000-4000-a000-00000000000b/ticket1.jpg',
        '00000000-0000-4000-a000-00000000000b', '{"size":1000,"mimetype":"image/jpeg"}');
select pg_temp.login('b');
set local role authenticated;
select expense.save_item(current_setting('t.rep')::uuid,
  (select (x ->> 'id')::uuid from jsonb_array_elements(expense.report_get(current_setting('t.rep')::uuid) -> 'items') x
    where x ->> 'category' = 'meal'),
  jsonb_build_object('day', current_date, 'category', 'meal', 'merchant', 'Brasserie', 'amount_cents', 2500,
                     'receipt_path', current_setting('t.org') || '/00000000-0000-4000-a000-00000000000b/ticket1.jpg'));
-- Le même justificatif ne sert pas deux fois.
select pg_temp.expect_error(format('select expense.save_item(%L, null, %L)', current_setting('t.rep'), jsonb_build_object(
  'day', current_date, 'category', 'meal', 'amount_cents', 2500,
  'receipt_path', current_setting('t.org') || '/00000000-0000-4000-a000-00000000000b/ticket1.jpg')), 'receipt_used');
-- Un justificatif utilisé ne se supprime pas.
select pg_temp.check(expense.receipt_in_use(current_setting('t.org') || '/00000000-0000-4000-a000-00000000000b/ticket1.jpg'),
  '2 : justificatif marqué utilisé (règle de suppression)');
select expense.submit_report(current_setting('t.rep')::uuid);
select pg_temp.expect_error(format('select expense.save_item(%L, null, ''{"day":"2026-01-01","category":"meal","amount_cents":100}'')',
  current_setting('t.rep')), 'locked');
select pg_temp.expect_error(format('select expense.decide_report(%L, true, '''')', current_setting('t.rep')), 'forbidden');
select pg_temp.expect_error(format('select expense.reports_list(%L, ''team'')', current_setting('t.org')), 'forbidden');
reset role;

-- ── 3. A valide puis rembourse ; passerelle Ra Budget ──
select pg_temp.login('a');
set local role authenticated;
select pg_temp.check((select count(*) from pilot.my_notifications() where kind = 'report_submitted') = 1, '3 : A prévenu');
select expense.decide_report(current_setting('t.rep')::uuid, true, '');
select pg_temp.check((expense.stats(current_setting('t.org')::uuid, current_date - 30, current_date) ->> 'to_pay_cents')::int = 8860,
  '3 : 88,60 € à rembourser');
reset role;
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((expense.my_reimbursements() ->> 'owed_cents')::int = 8860, '3 : B voit ce qu''on lui doit');
select pg_temp.expect_error(format('select expense.mark_paid(%L)', current_setting('t.rep')), 'forbidden');
reset role;
select pg_temp.login('a');
set local role authenticated;
select expense.mark_paid(current_setting('t.rep')::uuid);
select pg_temp.check((select count(*) from expense.accounting(current_setting('t.org')::uuid, current_date - 1, current_date)) = 2,
  '3 : deux lignes comptables');
reset role;
select pg_temp.check((select count(*) from pilot.events where kind = 'expense.reimbursed') = 1, '3 : événement publié');

-- ── 4. Stockage : chacun son dossier ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.expect_error(format('insert into storage.objects (bucket_id, name, owner_id) values (''expense-receipts'', %L, ''00000000-0000-4000-a000-00000000000b'')',
  current_setting('t.org') || '/00000000-0000-4000-a000-00000000000a/pirate.jpg'), '42501');
reset role;
select pg_temp.login('d');
set local role authenticated;
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'expense-receipts') = 0, '4 : D ne voit aucun justificatif');
select pg_temp.check((select count(*) from expense.reports) = 0, '4 : D ne voit aucune note');
select pg_temp.expect_error(format('select expense.report_get(%L)', current_setting('t.rep')), 'not_found');
select pg_temp.expect_error(format('select expense.save_report(%L, null, ''x'')', current_setting('t.org')), 'forbidden');
reset role;

select 'expense : tous les tests passent' as resultat;
rollback;
