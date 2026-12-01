-- Ra Stock : produits, entrepôts, quantités, mouvements, transferts,
-- inventaires et écarts, valorisation (prix moyen pondéré), alertes de stock
-- minimum, sorties depuis un devis accepté de Ra Devis.
-- Crée aussi la table des fournisseurs (responsable : Ra Achats), dont les
-- produits ont besoin.
--
-- Règles :
-- - quantités à 3 décimales ; montants en centimes ;
-- - un stock ne devient jamais négatif (sortie refusée : insufficient_stock) ;
-- - toute variation passe par un mouvement (journal en ajout seul) ;
-- - une entrée avec un coût met à jour le prix moyen pondéré du produit ;
-- - sous le minimum, les managers sont prévenus une fois (jusqu'au réassort).
-- Lecture : membres ; écriture : managers (mouvements, inventaires), admins
-- (suppression d'entrepôt).

-- ── 1. Fournisseurs (Ra Achats) ──────────────────────────────────────────
create table achats.suppliers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  contact_name text not null default '' check (char_length(contact_name) <= 200),
  email text not null default '' check (char_length(email) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  address text not null default '' check (char_length(address) <= 500),
  siret text not null default '' check (siret = '' or siret ~ '^[0-9]{14}$'),
  payment_days int not null default 30 check (payment_days between 0 and 180),
  notes text not null default '' check (char_length(notes) <= 2000),
  rating int check (rating between 1 and 5),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);
create policy "suppliers: membres" on achats.suppliers for select to authenticated using (pilot.is_member(org_id));
revoke insert, update, delete, truncate on achats.suppliers from anon, authenticated;

-- ── 2. Tables de Ra Stock ────────────────────────────────────────────────
create table stock.warehouses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  address text not null default '' check (char_length(address) <= 300),
  archived_at timestamptz,
  unique (org_id, name)
);

create table stock.products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  sku text not null check (sku ~ '^[A-Za-z0-9._/-]{1,40}$'),
  barcode text check (barcode is null or barcode ~ '^[0-9A-Za-z-]{4,40}$'),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  category text not null default '' check (char_length(category) <= 80),
  unit text not null default 'u' check (char_length(unit) between 1 and 20),
  cost_cents bigint not null default 0 check (cost_cents between 0 and 100000000000),
  price_cents bigint not null default 0 check (price_cents between 0 and 100000000000),
  min_qty numeric(14, 3) not null default 0 check (min_qty >= 0),
  reorder_qty numeric(14, 3) not null default 0 check (reorder_qty >= 0),
  supplier_id uuid references achats.suppliers (id) on delete set null,
  low_notified boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, sku)
);
create unique index products_barcode on stock.products (org_id, barcode) where barcode is not null;

create table stock.levels (
  product_id uuid not null references stock.products (id) on delete cascade,
  warehouse_id uuid not null references stock.warehouses (id) on delete cascade,
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  qty numeric(14, 3) not null default 0 check (qty >= 0),
  primary key (product_id, warehouse_id)
);

create table stock.movements (
  id bigint generated always as identity primary key,
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  product_id uuid not null references stock.products (id) on delete cascade,
  warehouse_id uuid not null references stock.warehouses (id) on delete cascade,
  kind text not null check (kind in ('in', 'out', 'transfer_in', 'transfer_out', 'adjust')),
  qty numeric(14, 3) not null check (qty <> 0),
  unit_cost_cents bigint,
  reason text not null default '' check (char_length(reason) <= 300),
  ref text not null default '' check (char_length(ref) <= 120),
  created_by uuid references auth.users (id) on delete set null,
  at timestamptz not null default now()
);
create index movements_org on stock.movements (org_id, at desc);
create index movements_product on stock.movements (product_id, at desc);

create table stock.inventories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  warehouse_id uuid not null references stock.warehouses (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'closed')),
  started_at timestamptz not null default now(),
  closed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null
);
create unique index inventories_open on stock.inventories (warehouse_id) where status = 'open';

create table stock.inventory_lines (
  inventory_id uuid not null references stock.inventories (id) on delete cascade,
  product_id uuid not null references stock.products (id) on delete cascade,
  expected_qty numeric(14, 3) not null,
  counted_qty numeric(14, 3) check (counted_qty is null or counted_qty >= 0),
  primary key (inventory_id, product_id)
);

-- Un devis de Ra Devis ne sort du stock qu'une seule fois.
create table stock.quote_consumptions (
  quote_id uuid primary key references devis.quotes (id) on delete cascade,
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  warehouse_id uuid not null references stock.warehouses (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  at timestamptz not null default now()
);

create policy "warehouses: membres" on stock.warehouses for select to authenticated using (pilot.is_member(org_id));
create policy "products: membres" on stock.products for select to authenticated using (pilot.is_member(org_id));
create policy "levels: membres" on stock.levels for select to authenticated using (pilot.is_member(org_id));
create policy "movements: membres" on stock.movements for select to authenticated using (pilot.is_member(org_id));
create policy "inventories: membres" on stock.inventories for select to authenticated using (pilot.is_member(org_id));
create policy "inventory_lines: membres" on stock.inventory_lines for select to authenticated using (
  exists (select 1 from stock.inventories i where i.id = inventory_id and pilot.is_member(i.org_id)));
create policy "quote_consumptions: membres" on stock.quote_consumptions for select to authenticated using (pilot.is_member(org_id));
revoke insert, update, delete, truncate on stock.warehouses, stock.products, stock.levels, stock.movements,
  stock.inventories, stock.inventory_lines, stock.quote_consumptions from anon, authenticated;
create trigger movements_append_only before update or delete on stock.movements
  for each row when (pg_trigger_depth() = 0) execute function pilot.append_only();

-- ── 3. Cœur : appliquer un mouvement ─────────────────────────────────────
-- Interne : utilisée par les actions ci-dessous et par Ra Achats (réception).
create function stock.apply(p_org uuid, p_product uuid, p_warehouse uuid, p_kind text, p_qty numeric,
                            p_unit_cost bigint, p_reason text, p_ref text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p stock.products;
  v_total numeric;
  v_new numeric;
begin
  select * into v_p from stock.products where id = p_product and org_id = p_org for update;
  if v_p.id is null or not exists (select 1 from stock.warehouses where id = p_warehouse and org_id = p_org) then
    raise exception 'not_found';
  end if;
  if p_qty = 0 then raise exception 'invalid_qty'; end if;
  insert into stock.levels (product_id, warehouse_id, org_id, qty) values (p_product, p_warehouse, p_org, 0)
  on conflict do nothing;
  select coalesce(sum(qty), 0) into v_total from stock.levels where product_id = p_product;
  begin
    update stock.levels set qty = qty + p_qty where product_id = p_product and warehouse_id = p_warehouse
    returning qty into v_new;
  exception when check_violation then
    raise exception 'insufficient_stock';
  end;
  -- Prix moyen pondéré sur les entrées avec coût.
  if p_kind = 'in' and p_unit_cost is not null and p_qty > 0 then
    update stock.products
       set cost_cents = case when v_total <= 0 then p_unit_cost
                             else round((v_total * v_p.cost_cents + p_qty * p_unit_cost) / (v_total + p_qty)) end
     where id = p_product;
  end if;
  insert into stock.movements (org_id, product_id, warehouse_id, kind, qty, unit_cost_cents, reason, ref, created_by)
  values (p_org, p_product, p_warehouse, p_kind, p_qty, p_unit_cost, left(coalesce(p_reason, ''), 300),
          left(coalesce(p_ref, ''), 120), (select auth.uid()));
  -- Alerte de stock minimum (une fois, jusqu'au réassort).
  select coalesce(sum(qty), 0) into v_total from stock.levels where product_id = p_product;
  if v_p.min_qty > 0 and v_total <= v_p.min_qty and not v_p.low_notified then
    update stock.products set low_notified = true where id = p_product;
    perform pilot.notify_role(p_org, 'manager', 'stock', 'stock_low',
                              'Stock bas : ' || v_p.name || ' (' || trim(to_char(v_total, 'FM999999990.###')) || ' ' || v_p.unit || ')',
                              '', '/stock/products');
    perform pilot.emit(p_org, 'stock', 'stock.low', p_product::text,
                       jsonb_build_object('sku', v_p.sku, 'name', v_p.name, 'qty', v_total, 'min_qty', v_p.min_qty,
                                          'supplier_id', v_p.supplier_id, 'reorder_qty', v_p.reorder_qty));
  elsif v_total > v_p.min_qty and v_p.low_notified then
    update stock.products set low_notified = false where id = p_product;
  end if;
end;
$$;

-- ── 4. Entrepôts et produits ─────────────────────────────────────────────
create function stock.save_warehouse(p_org uuid, p_id uuid, p_name text, p_address text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  perform pilot.require_role(p_org, 'manager');
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'invalid_name'; end if;
  begin
    if v_id is null then
      insert into stock.warehouses (org_id, name, address) values (p_org, btrim(p_name), left(coalesce(p_address, ''), 300))
      returning id into v_id;
    else
      update stock.warehouses set name = btrim(p_name), address = left(coalesce(p_address, ''), 300)
       where id = v_id and org_id = p_org;
      if not found then raise exception 'not_found'; end if;
    end if;
  exception when unique_violation then raise exception 'duplicate_name';
  end;
  perform pilot.audit(p_org, 'stock', 'warehouse.save', 'warehouse', v_id::text);
  return v_id;
end;
$$;

create function stock.save_product(p_org uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_supplier uuid;
begin
  perform pilot.require_role(p_org, 'manager');
  begin
    v_supplier := nullif(p ->> 'supplier_id', '')::uuid;
  exception when others then raise exception 'invalid_product';
  end;
  if v_supplier is not null and not exists (select 1 from achats.suppliers where id = v_supplier and org_id = p_org) then
    raise exception 'not_found';
  end if;
  begin
    if v_id is null then
      insert into stock.products (org_id, sku, barcode, name, category, unit, cost_cents, price_cents, min_qty, reorder_qty, supplier_id)
      values (p_org, btrim(p ->> 'sku'), nullif(btrim(coalesce(p ->> 'barcode', '')), ''), btrim(p ->> 'name'),
              coalesce(p ->> 'category', ''), coalesce(nullif(p ->> 'unit', ''), 'u'), coalesce((p ->> 'cost_cents')::bigint, 0),
              coalesce((p ->> 'price_cents')::bigint, 0), coalesce((p ->> 'min_qty')::numeric, 0),
              coalesce((p ->> 'reorder_qty')::numeric, 0), v_supplier)
      returning id into v_id;
    else
      update stock.products set sku = btrim(p ->> 'sku'), barcode = nullif(btrim(coalesce(p ->> 'barcode', '')), ''),
             name = btrim(p ->> 'name'), category = coalesce(p ->> 'category', ''), unit = coalesce(nullif(p ->> 'unit', ''), 'u'),
             price_cents = coalesce((p ->> 'price_cents')::bigint, 0), min_qty = coalesce((p ->> 'min_qty')::numeric, 0),
             reorder_qty = coalesce((p ->> 'reorder_qty')::numeric, 0), supplier_id = v_supplier
       where id = v_id and org_id = p_org;
      if not found then raise exception 'not_found'; end if;
    end if;
  exception
    when unique_violation then raise exception 'duplicate_sku';
    when others then
      if sqlerrm = 'not_found' then raise; end if;
      raise exception 'invalid_product';
  end;
  perform pilot.audit(p_org, 'stock', 'product.save', 'product', v_id::text, jsonb_build_object('sku', p ->> 'sku'));
  return v_id;
end;
$$;

create function stock.archive_product(p_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from stock.products where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  update stock.products set archived_at = case when p_archived then now() end where id = p_id;
end;
$$;

-- Catalogue avec quantités par entrepôt et valeur.
create function stock.catalog(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'sku', p.sku, 'barcode', p.barcode, 'name', p.name, 'category', p.category, 'unit', p.unit,
      'cost_cents', p.cost_cents, 'price_cents', p.price_cents, 'min_qty', p.min_qty, 'reorder_qty', p.reorder_qty,
      'supplier_id', p.supplier_id, 'supplier_name', coalesce(s.name, ''), 'archived', p.archived_at is not null,
      'qty', coalesce((select sum(l.qty) from stock.levels l where l.product_id = p.id), 0),
      'levels', coalesce((select jsonb_object_agg(l.warehouse_id, l.qty) from stock.levels l where l.product_id = p.id), '{}'::jsonb))
      order by p.name)
    from stock.products p left join achats.suppliers s on s.id = p.supplier_id
   where p.org_id = p_org), '[]'::jsonb);
end;
$$;

-- Recherche par code-barres ou référence (lecteur ou appareil photo).
create function stock.find_code(p_org uuid, p_code text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform pilot.require_role(p_org, 'member');
  select id into v_id from stock.products
   where org_id = p_org and (barcode = btrim(p_code) or lower(sku) = lower(btrim(p_code))) limit 1;
  return v_id;
end;
$$;

-- ── 5. Mouvements ────────────────────────────────────────────────────────
create function stock.move(p_org uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text := p ->> 'kind';
  v_qty numeric;
  v_product uuid;
  v_wh uuid;
  v_to uuid;
  v_cost bigint;
begin
  perform pilot.require_role(p_org, 'manager');
  begin
    v_qty := (p ->> 'qty')::numeric;
    v_product := (p ->> 'product_id')::uuid;
    v_wh := (p ->> 'warehouse_id')::uuid;
    v_to := nullif(p ->> 'to_warehouse_id', '')::uuid;
    v_cost := nullif(p ->> 'unit_cost_cents', '')::bigint;
  exception when others then raise exception 'invalid_movement';
  end;
  if v_qty is null or v_qty <= 0 or v_qty > 100000000 then raise exception 'invalid_qty'; end if;
  if v_kind = 'in' then
    perform stock.apply(p_org, v_product, v_wh, 'in', v_qty, v_cost, p ->> 'reason', p ->> 'ref');
  elsif v_kind = 'out' then
    perform stock.apply(p_org, v_product, v_wh, 'out', -v_qty, null, p ->> 'reason', p ->> 'ref');
  elsif v_kind = 'transfer' then
    if v_to is null or v_to = v_wh then raise exception 'invalid_movement'; end if;
    perform stock.apply(p_org, v_product, v_wh, 'transfer_out', -v_qty, null, p ->> 'reason', p ->> 'ref');
    perform stock.apply(p_org, v_product, v_to, 'transfer_in', v_qty, null, p ->> 'reason', p ->> 'ref');
  else
    raise exception 'invalid_movement';
  end if;
end;
$$;

create function stock.movements_list(p_org uuid, p_product uuid, p_before bigint, p_limit int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', m.id, 'at', m.at, 'kind', m.kind, 'qty', m.qty, 'unit_cost_cents', m.unit_cost_cents,
      'reason', m.reason, 'ref', m.ref, 'product', p.name, 'sku', p.sku, 'warehouse', w.name,
      'by', coalesce(pilot.user_label(m.created_by), '')) order by m.id desc)
    from (select * from stock.movements x
           where x.org_id = p_org and (p_product is null or x.product_id = p_product)
             and (p_before is null or x.id < p_before)
           order by x.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) m
    join stock.products p on p.id = m.product_id join stock.warehouses w on w.id = m.warehouse_id), '[]'::jsonb);
end;
$$;

-- ── 6. Inventaires ───────────────────────────────────────────────────────
create function stock.start_inventory(p_org uuid, p_warehouse uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform pilot.require_role(p_org, 'manager');
  if not exists (select 1 from stock.warehouses where id = p_warehouse and org_id = p_org) then raise exception 'not_found'; end if;
  begin
    insert into stock.inventories (org_id, warehouse_id, created_by) values (p_org, p_warehouse, (select auth.uid()))
    returning id into v_id;
  exception when unique_violation then raise exception 'inventory_open';
  end;
  insert into stock.inventory_lines (inventory_id, product_id, expected_qty)
  select v_id, p.id, coalesce((select l.qty from stock.levels l where l.product_id = p.id and l.warehouse_id = p_warehouse), 0)
    from stock.products p where p.org_id = p_org and p.archived_at is null;
  perform pilot.audit(p_org, 'stock', 'inventory.start', 'inventory', v_id::text);
  return v_id;
end;
$$;

create function stock.inventory_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_i stock.inventories;
begin
  select * into v_i from stock.inventories where id = p_id;
  if v_i.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_i.org_id, 'member');
  return jsonb_build_object('id', v_i.id, 'warehouse_id', v_i.warehouse_id, 'status', v_i.status,
    'started_at', v_i.started_at, 'closed_at', v_i.closed_at,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('product_id', l.product_id, 'sku', p.sku, 'name', p.name,
                         'unit', p.unit, 'expected', l.expected_qty, 'counted', l.counted_qty) order by p.name)
                       from stock.inventory_lines l join stock.products p on p.id = l.product_id
                      where l.inventory_id = p_id), '[]'::jsonb));
end;
$$;

create function stock.inventories_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'warehouse', w.name, 'status', i.status,
                     'started_at', i.started_at, 'closed_at', i.closed_at) order by i.started_at desc)
                     from stock.inventories i join stock.warehouses w on w.id = i.warehouse_id
                    where i.org_id = p_org), '[]'::jsonb);
end;
$$;

create function stock.count_line(p_inventory uuid, p_product uuid, p_counted numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_i stock.inventories;
begin
  select * into v_i from stock.inventories where id = p_inventory;
  if v_i.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_i.org_id, 'manager');
  if v_i.status <> 'open' then raise exception 'inventory_closed'; end if;
  if p_counted is not null and (p_counted < 0 or p_counted > 100000000) then raise exception 'invalid_qty'; end if;
  update stock.inventory_lines set counted_qty = p_counted where inventory_id = p_inventory and product_id = p_product;
  if not found then raise exception 'not_found'; end if;
end;
$$;

-- Clôture : chaque écart compté devient un ajustement (stock réel au moment de la clôture).
create function stock.close_inventory(p_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_i stock.inventories;
  r record;
  v_now numeric;
  v_count int := 0;
begin
  select * into v_i from stock.inventories where id = p_id for update;
  if v_i.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_i.org_id, 'manager');
  if v_i.status <> 'open' then raise exception 'inventory_closed'; end if;
  for r in select l.product_id, l.counted_qty from stock.inventory_lines l
            where l.inventory_id = p_id and l.counted_qty is not null loop
    select coalesce((select qty from stock.levels where product_id = r.product_id and warehouse_id = v_i.warehouse_id), 0)
      into v_now;
    if r.counted_qty <> v_now then
      perform stock.apply(v_i.org_id, r.product_id, v_i.warehouse_id, 'adjust', r.counted_qty - v_now, null,
                          'Inventaire', 'inventaire ' || to_char(v_i.started_at, 'YYYY-MM-DD'));
      v_count := v_count + 1;
    end if;
  end loop;
  update stock.inventories set status = 'closed', closed_at = now() where id = p_id;
  perform pilot.audit(v_i.org_id, 'stock', 'inventory.close', 'inventory', p_id::text, jsonb_build_object('adjustments', v_count));
  return v_count;
end;
$$;

-- ── 7. Ra Devis → sortie de stock ────────────────────────────────────────
-- Devis acceptés de la personne connectée (Ra Devis est rattaché à chaque compte).
create function stock.my_accepted_quotes(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', q.id, 'number', q.number, 'title', q.title, 'client', coalesce(q.client_snapshot ->> 'name', ''),
      'issued_on', q.issued_on, 'consumed', exists (select 1 from stock.quote_consumptions c where c.quote_id = q.id),
      'lines', (select jsonb_agg(jsonb_build_object('position', l.position, 'label', l.label, 'quantity', l.quantity,
                                                    'unit', l.unit) order by l.position)
                  from devis.quote_lines l where l.quote_id = q.id))
      order by q.issued_on desc)
    from devis.quotes q where q.user_id = (select auth.uid()) and q.status = 'accepted'), '[]'::jsonb);
end;
$$;

-- Sortie des lignes d'un devis accepté : [{product_id, qty}], une seule fois par devis.
create function stock.consume_quote(p_org uuid, p_quote uuid, p_warehouse uuid, p_lines jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q devis.quotes;
  x jsonb;
  v_n int := 0;
begin
  perform pilot.require_role(p_org, 'manager');
  select * into v_q from devis.quotes where id = p_quote;
  if v_q.id is null or v_q.user_id is distinct from (select auth.uid()) then raise exception 'not_found'; end if;
  if v_q.status <> 'accepted' then raise exception 'invalid_state'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 200 then
    raise exception 'invalid_movement';
  end if;
  begin
    insert into stock.quote_consumptions (quote_id, org_id, warehouse_id, created_by)
    values (p_quote, p_org, p_warehouse, (select auth.uid()));
  exception when unique_violation then raise exception 'already_consumed';
  end;
  for x in select * from jsonb_array_elements(p_lines) loop
    begin
      perform stock.apply(p_org, (x ->> 'product_id')::uuid, p_warehouse, 'out', -((x ->> 'qty')::numeric), null,
                          'Devis accepté', 'devis ' || coalesce(v_q.number, v_q.id::text));
    exception when invalid_text_representation then raise exception 'invalid_movement';
    end;
    v_n := v_n + 1;
  end loop;
  perform pilot.audit(p_org, 'stock', 'quote.consume', 'quote', p_quote::text, jsonb_build_object('lines', v_n));
  return v_n;
end;
$$;

-- ── 8. Tableau de bord et passerelle Ra Analytics ────────────────────────
create function stock.dashboard(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return jsonb_build_object(
    'products', (select count(*) from stock.products where org_id = p_org and archived_at is null),
    'value_cents', (select coalesce(round(sum(l.qty * p.cost_cents)), 0)
                      from stock.levels l join stock.products p on p.id = l.product_id where l.org_id = p_org),
    'sale_value_cents', (select coalesce(round(sum(l.qty * p.price_cents)), 0)
                           from stock.levels l join stock.products p on p.id = l.product_id where l.org_id = p_org),
    'low', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'sku', p.sku, 'name', p.name, 'unit', p.unit,
                              'qty', q.qty, 'min_qty', p.min_qty, 'reorder_qty', p.reorder_qty, 'supplier_id', p.supplier_id)
                              order by p.name)
                       from stock.products p
                       cross join lateral (select coalesce(sum(qty), 0) qty from stock.levels where product_id = p.id) q
                      where p.org_id = p_org and p.archived_at is null and p.min_qty > 0 and q.qty <= p.min_qty), '[]'::jsonb),
    'by_warehouse', coalesce((select jsonb_agg(jsonb_build_object('name', w.name, 'value_cents', v) order by v desc)
                                from (select w.name, coalesce(round(sum(l.qty * p.cost_cents)), 0) v
                                        from stock.warehouses w
                                        left join stock.levels l on l.warehouse_id = w.id
                                        left join stock.products p on p.id = l.product_id
                                       where w.org_id = p_org and w.archived_at is null group by w.name) w), '[]'::jsonb),
    'movements_30d', (select count(*) from stock.movements where org_id = p_org and at > now() - interval '30 days'),
    'out_30d_cents', (select coalesce(round(sum(-m.qty * p.cost_cents)), 0) from stock.movements m
                        join stock.products p on p.id = m.product_id
                       where m.org_id = p_org and m.kind = 'out' and m.at > now() - interval '30 days'));
end;
$$;

create function stock.warehouses_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'address', address,
                     'archived', archived_at is not null) order by name)
                     from stock.warehouses where org_id = p_org), '[]'::jsonb);
end;
$$;

-- ── 9. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema stock from public, anon, authenticated;
grant execute on function
  stock.save_warehouse(uuid, uuid, text, text), stock.warehouses_list(uuid), stock.save_product(uuid, uuid, jsonb),
  stock.archive_product(uuid, boolean), stock.catalog(uuid), stock.find_code(uuid, text), stock.move(uuid, jsonb),
  stock.movements_list(uuid, uuid, bigint, int), stock.start_inventory(uuid, uuid), stock.inventory_get(uuid),
  stock.inventories_list(uuid), stock.count_line(uuid, uuid, numeric), stock.close_inventory(uuid),
  stock.my_accepted_quotes(uuid), stock.consume_quote(uuid, uuid, uuid, jsonb), stock.dashboard(uuid)
to authenticated;
