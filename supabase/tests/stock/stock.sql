-- Ra Stock (transaction annulée) : produits, entrées / sorties / transferts,
-- stock jamais négatif, prix moyen pondéré, alerte de minimum, inventaire et
-- écarts, sortie depuis un devis accepté (une seule fois), isolation.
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
create function pg_temp.qty(p_product text) returns numeric language sql as $$
  select (x ->> 'qty')::numeric from jsonb_array_elements(stock.catalog(current_setting('t.org')::uuid)) x
   where x ->> 'id' = p_product;
$$;
grant execute on function pg_temp.qty(text) to authenticated;

select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Atelier')::text, true);
select set_config('t.w1', stock.save_warehouse(current_setting('t.org')::uuid, null, 'Dépôt', '')::text, true);
select set_config('t.w2', stock.save_warehouse(current_setting('t.org')::uuid, null, 'Boutique', '')::text, true);
select set_config('t.p', stock.save_product(current_setting('t.org')::uuid, null,
  '{"sku":"VIS-6","barcode":"3700000000017","name":"Vis 6 mm","unit":"boîte","min_qty":5,"reorder_qty":20}')::text, true);
reset role;
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member');

-- ── 1. Produits : références uniques, recherche par code ──
select pg_temp.login('a');
set local role authenticated;
select pg_temp.expect_error(format('select stock.save_product(%L, null, ''{"sku":"VIS-6","name":"Doublon"}'')', current_setting('t.org')), 'duplicate_sku');
select pg_temp.expect_error(format('select stock.save_product(%L, null, ''{"sku":"a b","name":"X"}'')', current_setting('t.org')), 'invalid_product');
select pg_temp.check(stock.find_code(current_setting('t.org')::uuid, '3700000000017')::text = current_setting('t.p'), '1 : trouvé par code-barres');
select pg_temp.check(stock.find_code(current_setting('t.org')::uuid, 'vis-6')::text = current_setting('t.p'), '1 : trouvé par référence');

-- ── 2. Entrées, prix moyen pondéré, sortie, stock jamais négatif ──
select stock.move(current_setting('t.org')::uuid, jsonb_build_object('kind', 'in', 'product_id', current_setting('t.p'),
  'warehouse_id', current_setting('t.w1'), 'qty', 10, 'unit_cost_cents', 1000));
select stock.move(current_setting('t.org')::uuid, jsonb_build_object('kind', 'in', 'product_id', current_setting('t.p'),
  'warehouse_id', current_setting('t.w1'), 'qty', 10, 'unit_cost_cents', 2000));
select pg_temp.check((select (x ->> 'cost_cents')::int from jsonb_array_elements(stock.catalog(current_setting('t.org')::uuid)) x) = 1500,
  '2 : prix moyen 15 €');
select pg_temp.expect_error(format('select stock.move(%L, %L)', current_setting('t.org'), jsonb_build_object('kind', 'out',
  'product_id', current_setting('t.p'), 'warehouse_id', current_setting('t.w2'), 'qty', 1)), 'insufficient_stock');
select stock.move(current_setting('t.org')::uuid, jsonb_build_object('kind', 'transfer', 'product_id', current_setting('t.p'),
  'warehouse_id', current_setting('t.w1'), 'to_warehouse_id', current_setting('t.w2'), 'qty', 4));
select pg_temp.check(pg_temp.qty(current_setting('t.p')) = 20, '2 : transfert sans changer le total');
select pg_temp.check((stock.dashboard(current_setting('t.org')::uuid) ->> 'value_cents')::int = 30000, '2 : valeur 300 €');

-- ── 3. Alerte de minimum, une seule fois ──
select stock.move(current_setting('t.org')::uuid, jsonb_build_object('kind', 'out', 'product_id', current_setting('t.p'),
  'warehouse_id', current_setting('t.w1'), 'qty', 14));
select stock.move(current_setting('t.org')::uuid, jsonb_build_object('kind', 'out', 'product_id', current_setting('t.p'),
  'warehouse_id', current_setting('t.w1'), 'qty', 1));
reset role;
select pg_temp.check((select count(*) from pilot.events where kind = 'stock.low') = 1, '3 : une seule alerte');
select pg_temp.login('a');
set local role authenticated;
select pg_temp.check(jsonb_array_length(stock.dashboard(current_setting('t.org')::uuid) -> 'low') = 1, '3 : produit en alerte');

-- ── 4. Inventaire : écart → ajustement ──
select set_config('t.inv', stock.start_inventory(current_setting('t.org')::uuid, current_setting('t.w2')::uuid)::text, true);
select pg_temp.expect_error(format('select stock.start_inventory(%L, %L)', current_setting('t.org'), current_setting('t.w2')), 'inventory_open');
select stock.count_line(current_setting('t.inv')::uuid, current_setting('t.p')::uuid, 3);
select pg_temp.check(stock.close_inventory(current_setting('t.inv')::uuid) = 1, '4 : un ajustement');
select pg_temp.check(pg_temp.qty(current_setting('t.p')) = 4, '4 : stock corrigé (1 + 3)');
reset role;
select pg_temp.expect_error('update stock.movements set qty = 1', 'append_only');

-- ── 5. Devis accepté → sortie, une seule fois ──
insert into devis.quotes (id, user_id, number, status, title, valid_until, vat_applicable)
values ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000a', 'D-2026-0099', 'accepted', 'Chantier', current_date + 30, true);
insert into devis.quote_lines (quote_id, position, label, quantity, unit_price_cents, vat_rate)
values ('00000000-0000-4000-b000-000000000001', 1, 'Vis 6 mm', 2, 1500, 2000);
select pg_temp.login('a');
set local role authenticated;
select pg_temp.check(jsonb_array_length(stock.my_accepted_quotes(current_setting('t.org')::uuid)) = 1, '5 : devis visible');
select stock.consume_quote(current_setting('t.org')::uuid, '00000000-0000-4000-b000-000000000001', current_setting('t.w2')::uuid,
  jsonb_build_array(jsonb_build_object('product_id', current_setting('t.p'), 'qty', 2)));
select pg_temp.expect_error(format('select stock.consume_quote(%L, ''00000000-0000-4000-b000-000000000001'', %L, %L)',
  current_setting('t.org'), current_setting('t.w2'), jsonb_build_array(jsonb_build_object('product_id', current_setting('t.p'), 'qty', 1))),
  'already_consumed');
select pg_temp.check(pg_temp.qty(current_setting('t.p')) = 2, '5 : sortie faite');
reset role;

-- ── 6. Rôles et isolation ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check(jsonb_array_length(stock.catalog(current_setting('t.org')::uuid)) = 1, '6 : B lit le catalogue');
select pg_temp.expect_error(format('select stock.move(%L, ''{}'')', current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(format('select stock.my_accepted_quotes(%L)', current_setting('t.org')), 'forbidden');
reset role;
select pg_temp.login('d');
set local role authenticated;
select pg_temp.check((select count(*) from stock.products) = 0, '6 : D ne voit aucun produit');
select pg_temp.check((select count(*) from achats.suppliers) = 0, '6 : D ne voit aucun fournisseur');
select pg_temp.expect_error(format('select stock.catalog(%L)', current_setting('t.org')), 'forbidden');
reset role;

select 'stock : tous les tests passent' as resultat;
rollback;
