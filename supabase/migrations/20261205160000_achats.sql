-- Ra Achats : fournisseurs (table créée avec Ra Stock), demandes d'achat et
-- validation, comparaison d'offres, bons de commande, réceptions (entrée dans
-- Ra Stock), factures fournisseurs (rapprochement avec le reçu), budgets
-- d'achat, réassort depuis les stocks bas, demande depuis un devis Ra Devis.
--
-- Règles :
-- - montants HT en centimes ;
-- - demande : draft → submitted → approved | rejected ; approved → ordered ;
--   au-delà du seuil de l'organisation, seul un admin valide ;
-- - commande : draft → sent → partial → received (ou cancelled) ; numéro
--   BC-AAAA-NNNN par organisation ; on ne reçoit pas plus que commandé ;
-- - une facture dont le HT diffère du reçu (± 1 %) est marquée « mismatch ».

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table achats.settings (
  org_id uuid primary key references pilot.organizations (id) on delete cascade,
  approval_threshold_cents bigint not null default 100000 check (approval_threshold_cents between 0 and 100000000000)
);

create table achats.budgets (
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  category text not null check (char_length(btrim(category)) between 1 and 80),
  amount_cents bigint not null check (amount_cents between 0 and 100000000000),
  primary key (org_id, year, category)
);

create table achats.requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  requester uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  category text not null default '' check (char_length(category) <= 80),
  needed_by date,
  justification text not null default '' check (char_length(justification) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected', 'ordered', 'cancelled')),
  estimated_cents bigint not null default 0,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  comment text not null default '' check (char_length(comment) <= 1000),
  source text not null default '' check (char_length(source) <= 120),
  created_at timestamptz not null default now()
);
create index requests_org on achats.requests (org_id, status, created_at desc);

create table achats.request_lines (
  request_id uuid not null references achats.requests (id) on delete cascade,
  position int not null check (position between 1 and 200),
  product_id uuid references stock.products (id) on delete set null,
  label text not null check (char_length(btrim(label)) between 1 and 300),
  qty numeric(14, 3) not null check (qty > 0),
  unit_cents bigint not null default 0 check (unit_cents between 0 and 100000000000),
  primary key (request_id, position)
);

create table achats.offers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  request_id uuid not null references achats.requests (id) on delete cascade,
  supplier_id uuid not null references achats.suppliers (id) on delete cascade,
  total_cents bigint not null check (total_cents between 0 and 100000000000),
  delay_days int not null default 0 check (delay_days between 0 and 365),
  note text not null default '' check (char_length(note) <= 1000),
  chosen boolean not null default false,
  unique (request_id, supplier_id)
);
create unique index offers_chosen on achats.offers (request_id) where chosen;

create table achats.orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  number text not null,
  supplier_id uuid not null references achats.suppliers (id) on delete restrict,
  request_id uuid references achats.requests (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'partial', 'received', 'cancelled')),
  category text not null default '' check (char_length(category) <= 80),
  ordered_on date,
  expected_on date,
  total_cents bigint not null default 0,
  note text not null default '' check (char_length(note) <= 1000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, number)
);
create index orders_org on achats.orders (org_id, status, created_at desc);

create table achats.order_lines (
  order_id uuid not null references achats.orders (id) on delete cascade,
  position int not null check (position between 1 and 200),
  product_id uuid references stock.products (id) on delete set null,
  label text not null check (char_length(btrim(label)) between 1 and 300),
  qty numeric(14, 3) not null check (qty > 0),
  unit_cents bigint not null check (unit_cents between 0 and 100000000000),
  received_qty numeric(14, 3) not null default 0 check (received_qty >= 0),
  primary key (order_id, position),
  check (received_qty <= qty)
);

create table achats.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  supplier_id uuid not null references achats.suppliers (id) on delete restrict,
  order_id uuid references achats.orders (id) on delete set null,
  number text not null check (char_length(btrim(number)) between 1 and 60),
  invoice_date date not null,
  due_date date,
  amount_ht_cents bigint not null check (amount_ht_cents between 0 and 100000000000),
  vat_cents bigint not null default 0 check (vat_cents between 0 and 100000000000),
  status text not null default 'to_check' check (status in ('to_check', 'mismatch', 'approved', 'paid', 'disputed')),
  created_at timestamptz not null default now(),
  unique (supplier_id, number)
);

create policy "settings: membres" on achats.settings for select to authenticated using (pilot.is_member(org_id));
create policy "budgets: membres" on achats.budgets for select to authenticated using (pilot.is_member(org_id));
create policy "requests: les siennes ou manager" on achats.requests for select to authenticated
  using (requester = (select auth.uid()) and pilot.is_member(org_id) or pilot.has_role(org_id, 'manager'));
create policy "request_lines: comme la demande" on achats.request_lines for select to authenticated using (
  exists (select 1 from achats.requests r where r.id = request_id
          and (r.requester = (select auth.uid()) and pilot.is_member(r.org_id) or pilot.has_role(r.org_id, 'manager'))));
create policy "offers: managers" on achats.offers for select to authenticated using (pilot.has_role(org_id, 'manager'));
create policy "orders: managers" on achats.orders for select to authenticated using (pilot.has_role(org_id, 'manager'));
create policy "order_lines: managers" on achats.order_lines for select to authenticated using (
  exists (select 1 from achats.orders o where o.id = order_id and pilot.has_role(o.org_id, 'manager')));
create policy "invoices: managers" on achats.invoices for select to authenticated using (pilot.has_role(org_id, 'manager'));
revoke insert, update, delete, truncate on achats.settings, achats.budgets, achats.requests, achats.request_lines,
  achats.offers, achats.orders, achats.order_lines, achats.invoices from anon, authenticated;

-- ── 2. Fournisseurs ──────────────────────────────────────────────────────
create function achats.save_supplier(p_org uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  perform pilot.require_role(p_org, 'manager');
  begin
    if v_id is null then
      insert into achats.suppliers (org_id, name, contact_name, email, phone, address, siret, payment_days, notes, rating)
      values (p_org, btrim(p ->> 'name'), coalesce(p ->> 'contact_name', ''), coalesce(p ->> 'email', ''),
              coalesce(p ->> 'phone', ''), coalesce(p ->> 'address', ''), coalesce(p ->> 'siret', ''),
              coalesce((p ->> 'payment_days')::int, 30), coalesce(p ->> 'notes', ''), nullif(p ->> 'rating', '')::int)
      returning id into v_id;
    else
      update achats.suppliers set name = btrim(p ->> 'name'), contact_name = coalesce(p ->> 'contact_name', ''),
             email = coalesce(p ->> 'email', ''), phone = coalesce(p ->> 'phone', ''), address = coalesce(p ->> 'address', ''),
             siret = coalesce(p ->> 'siret', ''), payment_days = coalesce((p ->> 'payment_days')::int, 30),
             notes = coalesce(p ->> 'notes', ''), rating = nullif(p ->> 'rating', '')::int
       where id = v_id and org_id = p_org;
      if not found then raise exception 'not_found'; end if;
    end if;
  exception
    when unique_violation then raise exception 'duplicate_name';
    when others then
      if sqlerrm = 'not_found' then raise; end if;
      raise exception 'invalid_supplier';
  end;
  perform pilot.audit(p_org, 'achats', 'supplier.save', 'supplier', v_id::text);
  return v_id;
end;
$$;

create function achats.archive_supplier(p_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from achats.suppliers where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  update achats.suppliers set archived_at = case when p_archived then now() end where id = p_id;
end;
$$;

create function achats.suppliers_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(to_jsonb(s) - 'org_id' || jsonb_build_object(
      'spend_year_cents', (select coalesce(sum(o.total_cents), 0) from achats.orders o where o.supplier_id = s.id
                            and o.status <> 'cancelled' and extract(year from coalesce(o.ordered_on, o.created_at::date)) = extract(year from current_date)),
      'open_orders', (select count(*) from achats.orders o where o.supplier_id = s.id and o.status in ('sent', 'partial')),
      'late_orders', (select count(*) from achats.orders o where o.supplier_id = s.id and o.status in ('sent', 'partial')
                        and o.expected_on < current_date)) order by s.name)
    from achats.suppliers s where s.org_id = p_org), '[]'::jsonb);
end;
$$;

-- ── 3. Demandes d'achat ──────────────────────────────────────────────────
create function achats.load_request(p_id uuid)
returns achats.requests
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_r achats.requests;
begin
  select * into v_r from achats.requests where id = p_id;
  if v_r.id is null then raise exception 'not_found'; end if;
  if not ((v_r.requester = (select auth.uid()) and pilot.is_member(v_r.org_id)) or pilot.has_role(v_r.org_id, 'manager')) then
    raise exception 'not_found';
  end if;
  return v_r;
end;
$$;

-- Crée ou met à jour une demande et ses lignes [{label, qty, unit_cents, product_id}].
create function achats.save_request(p_org uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_r achats.requests;
  x jsonb;
  v_pos int := 0;
begin
  perform pilot.require_role(p_org, 'member');
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 or jsonb_array_length(p -> 'lines') > 200 then
    raise exception 'invalid_request';
  end if;
  if v_id is not null then
    v_r := achats.load_request(v_id);
    if v_r.requester <> (select auth.uid()) or v_r.status not in ('draft', 'rejected') then raise exception 'locked'; end if;
  end if;
  begin
    if v_id is null then
      insert into achats.requests (org_id, requester, title, category, needed_by, justification, source)
      values (p_org, (select auth.uid()), btrim(p ->> 'title'), coalesce(p ->> 'category', ''),
              nullif(p ->> 'needed_by', '')::date, coalesce(p ->> 'justification', ''), left(coalesce(p ->> 'source', ''), 120))
      returning id into v_id;
    else
      update achats.requests set title = btrim(p ->> 'title'), category = coalesce(p ->> 'category', ''),
             needed_by = nullif(p ->> 'needed_by', '')::date, justification = coalesce(p ->> 'justification', ''), status = 'draft'
       where id = v_id;
      delete from achats.request_lines where request_id = v_id;
    end if;
    for x in select * from jsonb_array_elements(p -> 'lines') loop
      v_pos := v_pos + 1;
      if nullif(x ->> 'product_id', '') is not null and not exists (
           select 1 from stock.products where id = (x ->> 'product_id')::uuid and org_id = p_org) then
        raise exception 'invalid_request';
      end if;
      insert into achats.request_lines (request_id, position, product_id, label, qty, unit_cents)
      values (v_id, v_pos, nullif(x ->> 'product_id', '')::uuid, btrim(x ->> 'label'), (x ->> 'qty')::numeric,
              coalesce((x ->> 'unit_cents')::bigint, 0));
    end loop;
  exception when others then
    if sqlerrm in ('locked', 'not_found') then raise; end if;
    raise exception 'invalid_request';
  end;
  update achats.requests set estimated_cents = (select coalesce(round(sum(qty * unit_cents)), 0) from achats.request_lines where request_id = v_id)
   where id = v_id;
  return v_id;
end;
$$;

create function achats.submit_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r achats.requests := achats.load_request(p_id);
begin
  if v_r.requester <> (select auth.uid()) or v_r.status not in ('draft', 'rejected') then raise exception 'invalid_state'; end if;
  update achats.requests set status = 'submitted', comment = '', decided_by = null, decided_at = null where id = p_id;
  perform pilot.notify_role(v_r.org_id, 'manager', 'achats', 'request_submitted',
                            'Demande d''achat à valider : ' || v_r.title, '', '/achats/requests');
  perform pilot.audit(v_r.org_id, 'achats', 'request.submit', 'request', p_id::text,
                      jsonb_build_object('estimated_cents', v_r.estimated_cents));
end;
$$;

create function achats.decide_request(p_id uuid, p_approve boolean, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r achats.requests;
  v_threshold bigint;
begin
  select * into v_r from achats.requests where id = p_id for update;
  if v_r.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_r.org_id, 'manager');
  if v_r.status <> 'submitted' then raise exception 'invalid_state'; end if;
  if v_r.requester = (select auth.uid()) and not pilot.has_role(v_r.org_id, 'admin') then raise exception 'self_approval'; end if;
  select coalesce((select approval_threshold_cents from achats.settings where org_id = v_r.org_id), 100000) into v_threshold;
  if p_approve and v_r.estimated_cents > v_threshold and not pilot.has_role(v_r.org_id, 'admin') then
    raise exception 'admin_required';
  end if;
  if not p_approve and char_length(btrim(coalesce(p_comment, ''))) = 0 then raise exception 'comment_required'; end if;
  update achats.requests set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = (select auth.uid()), decided_at = now(), comment = left(btrim(coalesce(p_comment, '')), 1000)
   where id = p_id;
  perform pilot.notify(v_r.org_id, v_r.requester, 'achats', case when p_approve then 'request_approved' else 'request_rejected' end,
                       case when p_approve then 'Demande d''achat validée : ' else 'Demande d''achat refusée : ' end || v_r.title,
                       btrim(coalesce(p_comment, '')), '/achats/requests');
  perform pilot.audit(v_r.org_id, 'achats', case when p_approve then 'request.approve' else 'request.reject' end, 'request', p_id::text);
end;
$$;

create function achats.cancel_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r achats.requests := achats.load_request(p_id);
begin
  if v_r.requester <> (select auth.uid()) and not pilot.has_role(v_r.org_id, 'manager') then raise exception 'forbidden'; end if;
  if v_r.status in ('ordered', 'cancelled') then raise exception 'invalid_state'; end if;
  update achats.requests set status = 'cancelled' where id = p_id;
end;
$$;

create function achats.requests_list(p_org uuid, p_scope text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  if p_scope not in ('mine', 'all') then raise exception 'invalid_scope'; end if;
  if p_scope = 'all' then perform pilot.require_role(p_org, 'manager'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'title', r.title, 'category', r.category, 'status', r.status, 'estimated_cents', r.estimated_cents,
      'needed_by', r.needed_by, 'requester_label', pilot.user_label(r.requester), 'created_at', r.created_at,
      'comment', r.comment, 'source', r.source, 'mine', r.requester = (select auth.uid()),
      'offers', (select count(*) from achats.offers o where o.request_id = r.id)) order by r.created_at desc)
    from achats.requests r
   where r.org_id = p_org and (p_scope = 'all' or r.requester = (select auth.uid())) limit 500), '[]'::jsonb);
end;
$$;

create function achats.request_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_r achats.requests := achats.load_request(p_id);
begin
  return to_jsonb(v_r) || jsonb_build_object(
    'requester_label', pilot.user_label(v_r.requester), 'mine', v_r.requester = (select auth.uid()),
    'threshold_cents', coalesce((select approval_threshold_cents from achats.settings where org_id = v_r.org_id), 100000),
    'lines', coalesce((select jsonb_agg(to_jsonb(l) - 'request_id' order by l.position) from achats.request_lines l
                        where l.request_id = p_id), '[]'::jsonb),
    'offers', case when pilot.has_role(v_r.org_id, 'manager') then coalesce((
       select jsonb_agg(to_jsonb(o) - 'org_id' || jsonb_build_object('supplier_name', s.name) order by o.total_cents)
         from achats.offers o join achats.suppliers s on s.id = o.supplier_id where o.request_id = p_id), '[]'::jsonb)
       else '[]'::jsonb end);
end;
$$;

-- ── 4. Offres ────────────────────────────────────────────────────────────
create function achats.save_offer(p_request uuid, p_supplier uuid, p_total bigint, p_delay int, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r achats.requests;
  v_id uuid;
begin
  select * into v_r from achats.requests where id = p_request;
  if v_r.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_r.org_id, 'manager');
  if not exists (select 1 from achats.suppliers where id = p_supplier and org_id = v_r.org_id) then raise exception 'not_found'; end if;
  if p_total is null or p_total < 0 or coalesce(p_delay, 0) not between 0 and 365 then raise exception 'invalid_offer'; end if;
  insert into achats.offers (org_id, request_id, supplier_id, total_cents, delay_days, note)
  values (v_r.org_id, p_request, p_supplier, p_total, coalesce(p_delay, 0), left(coalesce(p_note, ''), 1000))
  on conflict (request_id, supplier_id) do update set total_cents = excluded.total_cents, delay_days = excluded.delay_days,
    note = excluded.note
  returning id into v_id;
  return v_id;
end;
$$;

create function achats.choose_offer(p_offer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_o achats.offers;
begin
  select * into v_o from achats.offers where id = p_offer;
  if v_o.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_o.org_id, 'manager');
  update achats.offers set chosen = false where request_id = v_o.request_id and chosen;
  update achats.offers set chosen = true where id = p_offer;
  perform pilot.audit(v_o.org_id, 'achats', 'offer.choose', 'request', v_o.request_id::text,
                      jsonb_build_object('offer_id', p_offer, 'supplier_id', v_o.supplier_id));
end;
$$;

-- ── 5. Bons de commande et réceptions ────────────────────────────────────
-- Commande : depuis une demande validée (lignes reprises) ou saisie directe.
create function achats.create_order(p_org uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_number text;
  v_supplier uuid;
  v_request uuid;
  v_r achats.requests;
  x jsonb;
  v_pos int := 0;
  v_lines jsonb := p -> 'lines';
begin
  perform pilot.require_role(p_org, 'manager');
  begin
    v_supplier := (p ->> 'supplier_id')::uuid;
    v_request := nullif(p ->> 'request_id', '')::uuid;
  exception when others then raise exception 'invalid_order';
  end;
  if not exists (select 1 from achats.suppliers where id = v_supplier and org_id = p_org and archived_at is null) then
    raise exception 'not_found';
  end if;
  if v_request is not null then
    select * into v_r from achats.requests where id = v_request and org_id = p_org for update;
    if v_r.id is null then raise exception 'not_found'; end if;
    if v_r.status <> 'approved' then raise exception 'request_not_approved'; end if;
    if v_lines is null or jsonb_array_length(v_lines) = 0 then
      select jsonb_agg(jsonb_build_object('product_id', product_id, 'label', label, 'qty', qty, 'unit_cents', unit_cents) order by position)
        into v_lines from achats.request_lines where request_id = v_request;
    end if;
  end if;
  if jsonb_typeof(v_lines) <> 'array' or jsonb_array_length(v_lines) = 0 or jsonb_array_length(v_lines) > 200 then
    raise exception 'invalid_order';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('achats/order/' || p_org, 0));
  v_number := 'BC-' || to_char(current_date, 'YYYY') || '-' || lpad((
    select count(*) + 1 from achats.orders where org_id = p_org and number like 'BC-' || to_char(current_date, 'YYYY') || '-%')::text, 4, '0');
  begin
    insert into achats.orders (org_id, number, supplier_id, request_id, category, expected_on, note, created_by)
    values (p_org, v_number, v_supplier, v_request, coalesce(nullif(p ->> 'category', ''), v_r.category, ''),
            nullif(p ->> 'expected_on', '')::date, coalesce(p ->> 'note', ''), (select auth.uid()))
    returning id into v_id;
    for x in select * from jsonb_array_elements(v_lines) loop
      v_pos := v_pos + 1;
      if nullif(x ->> 'product_id', '') is not null and not exists (
           select 1 from stock.products where id = (x ->> 'product_id')::uuid and org_id = p_org) then
        raise exception 'invalid_order';
      end if;
      insert into achats.order_lines (order_id, position, product_id, label, qty, unit_cents)
      values (v_id, v_pos, nullif(x ->> 'product_id', '')::uuid, btrim(x ->> 'label'), (x ->> 'qty')::numeric,
              coalesce((x ->> 'unit_cents')::bigint, 0));
    end loop;
  exception when others then
    if sqlerrm = 'not_found' then raise; end if;
    raise exception 'invalid_order';
  end;
  update achats.orders set total_cents = (select coalesce(round(sum(qty * unit_cents)), 0) from achats.order_lines where order_id = v_id)
   where id = v_id;
  if v_request is not null then update achats.requests set status = 'ordered' where id = v_request; end if;
  perform pilot.audit(p_org, 'achats', 'order.create', 'order', v_id::text, jsonb_build_object('number', v_number));
  return v_id;
end;
$$;

create function achats.set_order_status(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_o achats.orders;
begin
  select * into v_o from achats.orders where id = p_id for update;
  if v_o.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_o.org_id, 'manager');
  if p_status = 'sent' and v_o.status = 'draft' then
    update achats.orders set status = 'sent', ordered_on = current_date where id = p_id;
    perform pilot.emit(v_o.org_id, 'achats', 'achats.order_sent', p_id::text,
                       jsonb_build_object('number', v_o.number, 'total_cents', v_o.total_cents));
  elsif p_status = 'cancelled' and v_o.status in ('draft', 'sent') then
    update achats.orders set status = 'cancelled' where id = p_id;
  else
    raise exception 'invalid_state';
  end if;
  perform pilot.audit(v_o.org_id, 'achats', 'order.' || p_status, 'order', p_id::text);
end;
$$;

-- Réception : [{position, qty}] dans un entrepôt ; les lignes liées à un produit entrent dans Ra Stock.
create function achats.receive(p_order uuid, p_warehouse uuid, p_lines jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_o achats.orders;
  v_l achats.order_lines;
  x jsonb;
  v_qty numeric;
begin
  select * into v_o from achats.orders where id = p_order for update;
  if v_o.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_o.org_id, 'manager');
  if v_o.status not in ('sent', 'partial') then raise exception 'invalid_state'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'invalid_reception'; end if;
  for x in select * from jsonb_array_elements(p_lines) loop
    begin
      v_qty := (x ->> 'qty')::numeric;
    exception when others then raise exception 'invalid_reception';
    end;
    if v_qty is null or v_qty <= 0 then continue; end if;
    select * into v_l from achats.order_lines where order_id = p_order and position = (x ->> 'position')::int for update;
    if v_l.order_id is null then raise exception 'invalid_reception'; end if;
    if v_l.received_qty + v_qty > v_l.qty then raise exception 'over_reception'; end if;
    update achats.order_lines set received_qty = received_qty + v_qty where order_id = p_order and position = v_l.position;
    if v_l.product_id is not null then
      perform stock.apply(v_o.org_id, v_l.product_id, p_warehouse, 'in', v_qty, v_l.unit_cents, 'Réception', v_o.number);
    end if;
  end loop;
  update achats.orders set status = case when not exists (
      select 1 from achats.order_lines where order_id = p_order and received_qty < qty) then 'received' else 'partial' end
   where id = p_order;
  perform pilot.audit(v_o.org_id, 'achats', 'order.receive', 'order', p_order::text, p_lines);
end;
$$;

create function achats.orders_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', o.id, 'number', o.number, 'supplier_name', s.name, 'status', o.status, 'total_cents', o.total_cents,
      'ordered_on', o.ordered_on, 'expected_on', o.expected_on, 'category', o.category,
      'late', o.status in ('sent', 'partial') and o.expected_on < current_date) order by o.created_at desc)
    from achats.orders o join achats.suppliers s on s.id = o.supplier_id where o.org_id = p_org limit 500), '[]'::jsonb);
end;
$$;

create function achats.order_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_o achats.orders;
begin
  select * into v_o from achats.orders where id = p_id;
  if v_o.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_o.org_id, 'manager');
  return to_jsonb(v_o) || jsonb_build_object(
    'supplier', (select to_jsonb(s) - 'org_id' from achats.suppliers s where s.id = v_o.supplier_id),
    'lines', coalesce((select jsonb_agg(to_jsonb(l) - 'order_id' order by l.position) from achats.order_lines l where l.order_id = p_id), '[]'::jsonb),
    'received_cents', (select coalesce(round(sum(received_qty * unit_cents)), 0) from achats.order_lines where order_id = p_id),
    'invoices', coalesce((select jsonb_agg(to_jsonb(i) - 'org_id' order by i.invoice_date) from achats.invoices i where i.order_id = p_id), '[]'::jsonb));
end;
$$;

-- ── 6. Factures fournisseurs ─────────────────────────────────────────────
create function achats.save_invoice(p_org uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_order uuid;
  v_supplier uuid;
  v_received bigint;
  v_ht bigint;
begin
  perform pilot.require_role(p_org, 'manager');
  begin
    v_supplier := (p ->> 'supplier_id')::uuid;
    v_order := nullif(p ->> 'order_id', '')::uuid;
    v_ht := (p ->> 'amount_ht_cents')::bigint;
  exception when others then raise exception 'invalid_invoice';
  end;
  if not exists (select 1 from achats.suppliers where id = v_supplier and org_id = p_org) then raise exception 'not_found'; end if;
  if v_order is not null and not exists (select 1 from achats.orders where id = v_order and org_id = p_org and supplier_id = v_supplier) then
    raise exception 'not_found';
  end if;
  if v_order is not null then
    select coalesce(round(sum(received_qty * unit_cents)), 0) into v_received from achats.order_lines where order_id = v_order;
  end if;
  begin
    insert into achats.invoices (org_id, supplier_id, order_id, number, invoice_date, due_date, amount_ht_cents, vat_cents, status)
    values (p_org, v_supplier, v_order, btrim(p ->> 'number'), (p ->> 'invoice_date')::date, nullif(p ->> 'due_date', '')::date,
            v_ht, coalesce((p ->> 'vat_cents')::bigint, 0),
            case when v_order is not null and abs(v_ht - v_received) > greatest(100, v_received / 100) then 'mismatch' else 'to_check' end)
    returning id into v_id;
  exception
    when unique_violation then raise exception 'duplicate_invoice';
    when others then raise exception 'invalid_invoice';
  end;
  perform pilot.audit(p_org, 'achats', 'invoice.save', 'invoice', v_id::text, jsonb_build_object('amount_ht_cents', v_ht));
  return v_id;
end;
$$;

create function achats.set_invoice_status(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_i achats.invoices;
begin
  select * into v_i from achats.invoices where id = p_id for update;
  if v_i.id is null then raise exception 'not_found'; end if;
  -- Transitions permises : to_check / mismatch / disputed → approved | disputed ;
  -- approved → paid | disputed. « paid » est définitif. Payer, ou valider une
  -- facture en écart avec le reçu, est réservé à un admin.
  if not (
    (v_i.status in ('to_check', 'mismatch', 'disputed') and p_status = 'approved')
    or (v_i.status in ('to_check', 'mismatch', 'approved') and p_status = 'disputed')
    or (v_i.status = 'approved' and p_status = 'paid')
  ) then
    raise exception 'invalid_state';
  end if;
  perform pilot.require_role(v_i.org_id,
    case when p_status = 'paid' or (p_status = 'approved' and v_i.status in ('mismatch', 'disputed')) then 'admin'
         else 'manager' end);
  update achats.invoices set status = p_status where id = p_id;
  perform pilot.audit(v_i.org_id, 'achats', 'invoice.' || p_status, 'invoice', p_id::text);
  if p_status = 'paid' then
    perform pilot.emit(v_i.org_id, 'achats', 'achats.invoice_paid', p_id::text,
                       jsonb_build_object('amount_ht_cents', v_i.amount_ht_cents, 'supplier_id', v_i.supplier_id));
  end if;
end;
$$;

create function achats.invoices_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return coalesce((select jsonb_agg(to_jsonb(i) - 'org_id' || jsonb_build_object('supplier_name', s.name,
      'order_number', o.number, 'overdue', i.status in ('to_check', 'approved', 'mismatch') and i.due_date < current_date)
      order by i.invoice_date desc)
    from achats.invoices i join achats.suppliers s on s.id = i.supplier_id left join achats.orders o on o.id = i.order_id
   where i.org_id = p_org limit 500), '[]'::jsonb);
end;
$$;

-- ── 7. Budgets, statistiques, réassort, Ra Devis ─────────────────────────
create function achats.save_budget(p_org uuid, p_year int, p_category text, p_amount bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'admin');
  if p_year not between 2000 and 2100 or char_length(btrim(coalesce(p_category, ''))) not between 1 and 80
     or p_amount is null or p_amount < 0 then
    raise exception 'invalid_budget';
  end if;
  insert into achats.budgets (org_id, year, category, amount_cents) values (p_org, p_year, btrim(p_category), p_amount)
  on conflict (org_id, year, category) do update set amount_cents = excluded.amount_cents;
end;
$$;

create function achats.save_settings(p_org uuid, p_threshold bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'admin');
  if p_threshold is null or p_threshold < 0 then raise exception 'invalid_settings'; end if;
  insert into achats.settings (org_id, approval_threshold_cents) values (p_org, p_threshold)
  on conflict (org_id) do update set approval_threshold_cents = excluded.approval_threshold_cents;
end;
$$;

create function achats.stats(p_org uuid, p_year int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return jsonb_build_object(
    'threshold_cents', coalesce((select approval_threshold_cents from achats.settings where org_id = p_org), 100000),
    'spend_cents', (select coalesce(sum(total_cents), 0) from achats.orders where org_id = p_org and status <> 'cancelled'
                     and status <> 'draft' and extract(year from coalesce(ordered_on, created_at::date)) = p_year),
    'open_orders', (select count(*) from achats.orders where org_id = p_org and status in ('sent', 'partial')),
    'late_orders', (select count(*) from achats.orders where org_id = p_org and status in ('sent', 'partial') and expected_on < current_date),
    'requests_pending', (select count(*) from achats.requests where org_id = p_org and status = 'submitted'),
    'invoices_to_pay_cents', (select coalesce(sum(amount_ht_cents + vat_cents), 0) from achats.invoices
                               where org_id = p_org and status in ('to_check', 'approved', 'mismatch')),
    'invoices_mismatch', (select count(*) from achats.invoices where org_id = p_org and status = 'mismatch'),
    'by_supplier', coalesce((select jsonb_agg(jsonb_build_object('name', n, 'cents', c) order by c desc)
                               from (select s.name n, sum(o.total_cents) c from achats.orders o join achats.suppliers s on s.id = o.supplier_id
                                      where o.org_id = p_org and o.status not in ('cancelled', 'draft')
                                        and extract(year from coalesce(o.ordered_on, o.created_at::date)) = p_year group by 1) x), '[]'::jsonb),
    'budgets', coalesce((select jsonb_agg(jsonb_build_object('category', b.category, 'budget_cents', b.amount_cents,
                           'spent_cents', (select coalesce(sum(o.total_cents), 0) from achats.orders o where o.org_id = p_org
                                            and o.category = b.category and o.status not in ('cancelled', 'draft')
                                            and extract(year from coalesce(o.ordered_on, o.created_at::date)) = p_year))
                           order by b.category)
                         from achats.budgets b where b.org_id = p_org and b.year = p_year), '[]'::jsonb));
end;
$$;

-- Produits sous leur minimum (Ra Stock), avec leur fournisseur habituel.
create function achats.reorder_suggestions(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return coalesce((select jsonb_agg(jsonb_build_object('product_id', p.id, 'sku', p.sku, 'name', p.name, 'unit', p.unit,
      'qty', q.qty, 'min_qty', p.min_qty, 'reorder_qty', greatest(p.reorder_qty, p.min_qty - q.qty), 'cost_cents', p.cost_cents,
      'supplier_id', p.supplier_id, 'supplier_name', coalesce(s.name, '')) order by s.name nulls last, p.name)
    from stock.products p
    cross join lateral (select coalesce(sum(qty), 0) qty from stock.levels where product_id = p.id) q
    left join achats.suppliers s on s.id = p.supplier_id
   where p.org_id = p_org and p.archived_at is null and p.min_qty > 0 and q.qty <= p.min_qty), '[]'::jsonb);
end;
$$;

-- Demande d'achat préremplie depuis un devis accepté de la personne (Ra Devis).
create function achats.request_from_quote(p_org uuid, p_quote uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q devis.quotes;
begin
  perform pilot.require_role(p_org, 'member');
  select * into v_q from devis.quotes where id = p_quote;
  if v_q.id is null or v_q.user_id is distinct from (select auth.uid()) or v_q.status <> 'accepted' then raise exception 'not_found'; end if;
  return achats.save_request(p_org, null, jsonb_build_object(
    'title', 'Achats pour le devis ' || coalesce(v_q.number, ''), 'source', 'devis ' || coalesce(v_q.number, v_q.id::text),
    'lines', (select jsonb_agg(jsonb_build_object('label', l.label, 'qty', l.quantity, 'unit_cents', 0) order by l.position)
                from devis.quote_lines l where l.quote_id = p_quote)));
end;
$$;

create function achats.my_accepted_quotes(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'number', q.number, 'title', q.title,
                     'client', coalesce(q.client_snapshot ->> 'name', '')) order by q.issued_on desc)
                     from devis.quotes q where q.user_id = (select auth.uid()) and q.status = 'accepted'), '[]'::jsonb);
end;
$$;

-- ── 8. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema achats from public, anon, authenticated;
grant execute on function
  achats.save_supplier(uuid, uuid, jsonb), achats.archive_supplier(uuid, boolean), achats.suppliers_list(uuid),
  achats.save_request(uuid, uuid, jsonb), achats.submit_request(uuid), achats.decide_request(uuid, boolean, text),
  achats.cancel_request(uuid), achats.requests_list(uuid, text), achats.request_get(uuid),
  achats.save_offer(uuid, uuid, bigint, int, text), achats.choose_offer(uuid), achats.create_order(uuid, jsonb),
  achats.set_order_status(uuid, text), achats.receive(uuid, uuid, jsonb), achats.orders_list(uuid), achats.order_get(uuid),
  achats.save_invoice(uuid, jsonb), achats.set_invoice_status(uuid, text), achats.invoices_list(uuid),
  achats.save_budget(uuid, int, text, bigint), achats.save_settings(uuid, bigint), achats.stats(uuid, int),
  achats.reorder_suggestions(uuid), achats.request_from_quote(uuid, uuid), achats.my_accepted_quotes(uuid)
to authenticated;
