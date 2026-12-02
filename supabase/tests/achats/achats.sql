-- Ra Achats (transaction annulée) : fournisseurs, demande et seuil de
-- validation, offres, commande numérotée, réception dans Ra Stock (sans
-- dépasser le commandé), facture rapprochée, budgets, réassort, Ra Devis.
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000c', 'c@test.local', 'authenticated', 'authenticated', now()),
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

-- A admin, C manager, B membre ; D dehors.
select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Atelier')::text, true);
select achats.save_settings(current_setting('t.org')::uuid, 50000);
select set_config('t.sup', achats.save_supplier(current_setting('t.org')::uuid, null,
  '{"name":"Visserie du Nord","siret":"12345678901234","payment_days":45}')::text, true);
select pg_temp.expect_error(format('select achats.save_supplier(%L, null, ''{"name":"X","siret":"123"}'')', current_setting('t.org')), 'invalid_supplier');
select set_config('t.wh', stock.save_warehouse(current_setting('t.org')::uuid, null, 'Dépôt', '')::text, true);
select set_config('t.p', stock.save_product(current_setting('t.org')::uuid, null,
  jsonb_build_object('sku', 'VIS-6', 'name', 'Vis 6 mm', 'min_qty', 10, 'reorder_qty', 50, 'supplier_id', current_setting('t.sup')))::text, true);
reset role;
insert into pilot.memberships (org_id, user_id, role) values
  (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member'),
  (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000c', 'manager');

-- ── 1. Demande de B : 100 vis à 8 € = 800 € (au-dessus du seuil de 500 €) ──
select pg_temp.login('b');
set local role authenticated;
select set_config('t.req', achats.save_request(current_setting('t.org')::uuid, null, jsonb_build_object(
  'title', 'Vis pour chantier', 'category', 'Fournitures',
  'lines', jsonb_build_array(jsonb_build_object('product_id', current_setting('t.p'), 'label', 'Vis 6 mm', 'qty', 100, 'unit_cents', 800))))::text, true);
select pg_temp.check((achats.request_get(current_setting('t.req')::uuid) ->> 'estimated_cents')::int = 80000, '1 : estimation 800 €');
select achats.submit_request(current_setting('t.req')::uuid);
select pg_temp.expect_error(format('select achats.decide_request(%L, true, '''')', current_setting('t.req')), 'forbidden');
reset role;
select pg_temp.login('c');
set local role authenticated;
select pg_temp.expect_error(format('select achats.decide_request(%L, true, '''')', current_setting('t.req')), 'admin_required');
reset role;
select pg_temp.login('a');
set local role authenticated;
select achats.decide_request(current_setting('t.req')::uuid, true, '');

-- ── 2. Offres : la moins chère est choisie ──
select achats.save_offer(current_setting('t.req')::uuid, current_setting('t.sup')::uuid, 75000, 5, '');
select achats.choose_offer((select (x ->> 'id')::uuid from jsonb_array_elements(achats.request_get(current_setting('t.req')::uuid) -> 'offers') x));
select pg_temp.check((select bool_and((x ->> 'chosen')::boolean) from jsonb_array_elements(achats.request_get(current_setting('t.req')::uuid) -> 'offers') x),
  '2 : offre choisie');

-- ── 3. Commande numérotée depuis la demande ──
select set_config('t.ord', achats.create_order(current_setting('t.org')::uuid, jsonb_build_object(
  'supplier_id', current_setting('t.sup'), 'request_id', current_setting('t.req'), 'expected_on', current_date - 1))::text, true);
select pg_temp.check((achats.order_get(current_setting('t.ord')::uuid) ->> 'number') = 'BC-' || to_char(current_date, 'YYYY') || '-0001', '3 : numéro BC');
select pg_temp.check((achats.request_get(current_setting('t.req')::uuid) ->> 'status') = 'ordered', '3 : demande commandée');
select pg_temp.expect_error(format('select achats.receive(%L, %L, ''[{"position":1,"qty":10}]'')', current_setting('t.ord'), current_setting('t.wh')), 'invalid_state');
select achats.set_order_status(current_setting('t.ord')::uuid, 'sent');
select pg_temp.check((achats.stats(current_setting('t.org')::uuid, extract(year from current_date)::int) ->> 'late_orders')::int = 1, '3 : commande en retard');

-- ── 4. Réception partielle dans Ra Stock, jamais plus que commandé ──
select achats.receive(current_setting('t.ord')::uuid, current_setting('t.wh')::uuid, '[{"position":1,"qty":60}]');
select pg_temp.check((achats.order_get(current_setting('t.ord')::uuid) ->> 'status') = 'partial', '4 : réception partielle');
select pg_temp.expect_error(format('select achats.receive(%L, %L, ''[{"position":1,"qty":41}]'')', current_setting('t.ord'), current_setting('t.wh')), 'over_reception');
select pg_temp.check((select (x ->> 'qty')::numeric from jsonb_array_elements(stock.catalog(current_setting('t.org')::uuid)) x) = 60, '4 : 60 vis en stock');
select pg_temp.check((select (x ->> 'cost_cents')::int from jsonb_array_elements(stock.catalog(current_setting('t.org')::uuid)) x) = 800, '4 : coût repris');

-- ── 5. Facture : écart avec le reçu détecté ──
select set_config('t.inv', achats.save_invoice(current_setting('t.org')::uuid, jsonb_build_object(
  'supplier_id', current_setting('t.sup'), 'order_id', current_setting('t.ord'), 'number', 'F-778',
  'invoice_date', current_date, 'amount_ht_cents', 80000))::text, true);
select pg_temp.check((select x ->> 'status' from jsonb_array_elements(achats.invoices_list(current_setting('t.org')::uuid)) x) = 'mismatch',
  '5 : facture 800 € pour 480 € reçus → écart');
select pg_temp.expect_error(format('select achats.save_invoice(%L, %L)', current_setting('t.org'), jsonb_build_object(
  'supplier_id', current_setting('t.sup'), 'number', 'F-778', 'invoice_date', current_date, 'amount_ht_cents', 1)), 'duplicate_invoice');
select pg_temp.expect_error(format('select achats.set_invoice_status(%L, ''paid'')', current_setting('t.inv')), 'invalid_state');
-- Une facture en écart ne se valide que par un admin ; une facture payée ne bouge plus.
reset role;
select pg_temp.login('c');
set local role authenticated;
select pg_temp.expect_error(format('select achats.set_invoice_status(%L, ''approved'')', current_setting('t.inv')), 'forbidden');
reset role;
select pg_temp.login('a');
set local role authenticated;
select achats.set_invoice_status(current_setting('t.inv')::uuid, 'approved');
select achats.set_invoice_status(current_setting('t.inv')::uuid, 'paid');
select pg_temp.expect_error(format('select achats.set_invoice_status(%L, ''disputed'')', current_setting('t.inv')), 'invalid_state');

-- ── 6. Budgets, réassort, Ra Devis ──
select achats.save_budget(current_setting('t.org')::uuid, extract(year from current_date)::int, 'Fournitures', 500000);
select pg_temp.check((achats.stats(current_setting('t.org')::uuid, extract(year from current_date)::int) -> 'budgets' -> 0 ->> 'spent_cents')::int = 80000,
  '6 : budget consommé');
select pg_temp.check(jsonb_array_length(achats.reorder_suggestions(current_setting('t.org')::uuid)) = 0, '6 : rien à réassortir (60 > 10)');
reset role;
insert into devis.quotes (id, user_id, number, status, title, valid_until, vat_applicable)
values ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-00000000000a', 'D-2026-0100', 'accepted', 'Pose', current_date + 30, true);
insert into devis.quote_lines (quote_id, position, label, quantity, unit_price_cents, vat_rate)
values ('00000000-0000-4000-b000-000000000002', 1, 'Plaques de plâtre', 12, 900, 2000);
select pg_temp.login('a');
set local role authenticated;
select set_config('t.req2', achats.request_from_quote(current_setting('t.org')::uuid, '00000000-0000-4000-b000-000000000002')::text, true);
select pg_temp.check((achats.request_get(current_setting('t.req2')::uuid) -> 'lines' -> 0 ->> 'label') = 'Plaques de plâtre',
  '6 : demande depuis le devis');
reset role;

-- ── 7. Isolation et rôles ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.expect_error(format('select achats.orders_list(%L)', current_setting('t.org')), 'forbidden');
select pg_temp.check((select count(*) from achats.orders) = 0, '7 : B ne lit pas les commandes');
reset role;
select pg_temp.login('d');
set local role authenticated;
select pg_temp.expect_error(format('select achats.request_get(%L)', current_setting('t.req')), 'not_found');
select pg_temp.expect_error(format('select achats.suppliers_list(%L)', current_setting('t.org')), 'forbidden');
reset role;

select 'achats : tous les tests passent' as resultat;
rollback;
