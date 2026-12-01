-- Ra Expense : notes de frais, dépenses et justificatifs, indemnités
-- kilométriques, plafonds, circuit de validation, remboursement, exports.
--
-- Règles (les mêmes que @ra/expense-core) :
-- - montants en centimes ; une indemnité kilométrique est calculée par la base
--   (km × barème de la puissance fiscale), jamais saisie ;
-- - une dépense au-dessus du plafond de sa catégorie est signalée (pas refusée) ;
-- - au-dessus du seuil, une dépense (hors kilomètres) exige un justificatif ;
-- - circuit : draft → submitted → approved | rejected (→ draft) ; approved → paid ;
-- - la note va d'abord au manager indiqué dans Ra RH, sinon à tous les managers.
-- Justificatifs : bucket privé « expense-receipts », chemin <org>/<user>/<fichier>.

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table expense.settings (
  org_id uuid primary key references pilot.organizations (id) on delete cascade,
  mileage_rates jsonb not null default '{"3":0.529,"4":0.606,"5":0.636,"6":0.665,"7":0.697}'::jsonb,
  caps jsonb not null default '{}'::jsonb,
  receipt_above_cents int not null default 0 check (receipt_above_cents between 0 and 10000000),
  updated_at timestamptz not null default now()
);

create table expense.reports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected', 'paid')),
  total_cents bigint not null default 0,
  submitted_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  comment text not null default '' check (char_length(comment) <= 1000),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_org on expense.reports (org_id, status, created_at desc);

create table expense.items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  report_id uuid not null references expense.reports (id) on delete cascade,
  day date not null,
  category text not null check (category in ('meal', 'hotel', 'transport', 'fuel', 'toll', 'parking', 'mileage', 'other')),
  merchant text not null default '' check (char_length(merchant) <= 120),
  amount_cents bigint not null check (amount_cents between 0 and 100000000),
  vat_cents bigint not null default 0 check (vat_cents between 0 and 100000000),
  km numeric(8, 1) check (km is null or km between 0 and 100000),
  cv int check (cv is null or cv between 1 and 50),
  receipt_path text check (receipt_path is null or char_length(receipt_path) <= 300),
  note text not null default '' check (char_length(note) <= 500),
  over_cap boolean not null default false,
  created_at timestamptz not null default now()
);
create index items_report on expense.items (report_id, day);
-- Un justificatif ne sert qu'à une seule dépense (pas de double remboursement).
create unique index items_receipt on expense.items (receipt_path) where receipt_path is not null;

create policy "reports: les siennes ou manager" on expense.reports
  for select to authenticated using (user_id = (select auth.uid()) and pilot.is_member(org_id)
                                     or pilot.has_role(org_id, 'manager'));
create policy "items: celles de ses notes ou manager" on expense.items
  for select to authenticated using (exists (select 1 from expense.reports r where r.id = report_id
    and (r.user_id = (select auth.uid()) and pilot.is_member(r.org_id) or pilot.has_role(r.org_id, 'manager'))));
create policy "settings: membres" on expense.settings
  for select to authenticated using (pilot.is_member(org_id));
revoke insert, update, delete, truncate on expense.settings, expense.reports, expense.items from anon, authenticated;

-- ── 2. Justificatifs (stockage privé) ────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expense-receipts', 'expense-receipts', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

-- Organisation et compte d'un chemin « <org>/<user>/<fichier> » (null si invalide).
create function expense.path_org(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp|pdf)$'
              then split_part(p_name, '/', 1)::uuid end;
$$;

create function expense.path_user(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when expense.path_org(p_name) is not null then split_part(p_name, '/', 2)::uuid end;
$$;

-- Vrai si un justificatif est rattaché à une dépense (sans tenir compte de la RLS).
create function expense.receipt_in_use(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from expense.items i where i.receipt_path = p_name);
$$;

grant execute on function expense.path_org(text), expense.path_user(text) to authenticated;

create policy "expense-receipts: déposer dans son dossier" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'expense-receipts' and expense.path_user(name) = (select auth.uid())
    and pilot.is_member(expense.path_org(name)));
create policy "expense-receipts: lire les siens ou en manager" on storage.objects
  for select to authenticated using (
    bucket_id = 'expense-receipts' and (
      (expense.path_user(name) = (select auth.uid()) and pilot.is_member(expense.path_org(name)))
      or pilot.has_role(expense.path_org(name), 'manager')));
create policy "expense-receipts: retirer un des siens non utilisé" on storage.objects
  for delete to authenticated using (
    bucket_id = 'expense-receipts' and expense.path_user(name) = (select auth.uid())
    and pilot.is_member(expense.path_org(name)) and not expense.receipt_in_use(name));

-- ── 3. Aides ─────────────────────────────────────────────────────────────
create function expense.cfg(p_org uuid)
returns expense.settings
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s from expense.settings s where s.org_id = p_org),
                  row(p_org, '{"3":0.529,"4":0.606,"5":0.636,"6":0.665,"7":0.697}'::jsonb, '{}'::jsonb, 0, now())::expense.settings);
$$;

create function expense.load(p_id uuid, p_owner_only boolean)
returns expense.reports
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_r expense.reports;
begin
  select * into v_r from expense.reports where id = p_id;
  if v_r.id is null then raise exception 'not_found'; end if;
  if v_r.user_id = (select auth.uid()) and pilot.is_member(v_r.org_id) then return v_r; end if;
  if not p_owner_only and pilot.has_role(v_r.org_id, 'manager') then return v_r; end if;
  raise exception 'not_found';
end;
$$;

create function expense.refresh_total(p_report uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update expense.reports set total_cents = coalesce((select sum(amount_cents) from expense.items where report_id = p_report), 0)
   where id = p_report;
$$;

-- ── 4. Réglages ──────────────────────────────────────────────────────────
create function expense.get_settings(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v expense.settings;
begin
  perform pilot.require_role(p_org, 'member');
  v := expense.cfg(p_org);
  return jsonb_build_object('mileage_rates', v.mileage_rates, 'caps', v.caps, 'receipt_above_cents', v.receipt_above_cents);
end;
$$;

create function expense.save_settings(p_org uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
begin
  perform pilot.require_role(p_org, 'admin');
  if jsonb_typeof(p -> 'mileage_rates') <> 'object' or jsonb_typeof(p -> 'caps') <> 'object' then
    raise exception 'invalid_settings';
  end if;
  for k in select jsonb_object_keys(p -> 'mileage_rates') loop
    if k !~ '^[3-7]$' or jsonb_typeof(p -> 'mileage_rates' -> k) <> 'number'
       or (p -> 'mileage_rates' ->> k)::numeric not between 0 and 5 then raise exception 'invalid_settings'; end if;
  end loop;
  for k in select jsonb_object_keys(p -> 'caps') loop
    if k not in ('meal', 'hotel', 'transport', 'fuel', 'toll', 'parking', 'other')
       or jsonb_typeof(p -> 'caps' -> k) <> 'number' or (p -> 'caps' ->> k)::bigint not between 0 and 100000000 then
      raise exception 'invalid_settings';
    end if;
  end loop;
  begin
    insert into expense.settings (org_id, mileage_rates, caps, receipt_above_cents)
    values (p_org, p -> 'mileage_rates', p -> 'caps', coalesce((p ->> 'receipt_above_cents')::int, 0))
    on conflict (org_id) do update set mileage_rates = excluded.mileage_rates, caps = excluded.caps,
      receipt_above_cents = excluded.receipt_above_cents, updated_at = now();
  exception when others then raise exception 'invalid_settings';
  end;
  perform pilot.audit(p_org, 'expense', 'settings.save', 'settings', p_org::text, p);
end;
$$;

-- ── 5. Notes de frais ────────────────────────────────────────────────────
create function expense.reports_list(p_org uuid, p_scope text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  if p_scope not in ('mine', 'team') then raise exception 'invalid_scope'; end if;
  if p_scope = 'team' then perform pilot.require_role(p_org, 'manager'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'user_id', r.user_id, 'user_label', pilot.user_label(r.user_id), 'title', r.title,
      'status', r.status, 'total_cents', r.total_cents, 'submitted_at', r.submitted_at, 'paid_at', r.paid_at,
      'comment', r.comment, 'created_at', r.created_at,
      'items', (select count(*) from expense.items i where i.report_id = r.id),
      'over_cap', exists (select 1 from expense.items i where i.report_id = r.id and i.over_cap))
      order by r.created_at desc)
    from expense.reports r
   where r.org_id = p_org and (p_scope = 'team' or r.user_id = (select auth.uid()))
   limit 500), '[]'::jsonb);
end;
$$;

create function expense.report_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_r expense.reports := expense.load(p_id, false);
begin
  return jsonb_build_object(
    'id', v_r.id, 'org_id', v_r.org_id, 'user_id', v_r.user_id, 'user_label', pilot.user_label(v_r.user_id),
    'title', v_r.title, 'status', v_r.status, 'total_cents', v_r.total_cents, 'comment', v_r.comment,
    'submitted_at', v_r.submitted_at, 'paid_at', v_r.paid_at, 'mine', v_r.user_id = (select auth.uid()),
    'items', coalesce((select jsonb_agg(to_jsonb(i) - 'org_id' order by i.day, i.created_at)
                         from expense.items i where i.report_id = p_id), '[]'::jsonb));
end;
$$;

create function expense.save_report(p_org uuid, p_id uuid, p_title text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_r expense.reports;
begin
  perform pilot.require_role(p_org, 'member');
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'invalid_title'; end if;
  if v_id is null then
    insert into expense.reports (org_id, user_id, title) values (p_org, (select auth.uid()), btrim(p_title))
    returning id into v_id;
  else
    v_r := expense.load(v_id, true);
    if v_r.status not in ('draft', 'rejected') then raise exception 'locked'; end if;
    update expense.reports set title = btrim(p_title) where id = v_id;
  end if;
  return v_id;
end;
$$;

create function expense.delete_report(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r expense.reports := expense.load(p_id, true);
begin
  if v_r.status not in ('draft', 'rejected') then raise exception 'locked'; end if;
  delete from expense.reports where id = p_id;
end;
$$;

-- Ajoute ou modifie une dépense d'une note en brouillon (ou renvoyée).
create function expense.save_item(p_report uuid, p_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r expense.reports := expense.load(p_report, true);
  v_cfg expense.settings := expense.cfg(v_r.org_id);
  v_id uuid := p_id;
  v_cat text := p ->> 'category';
  v_amount bigint;
  v_km numeric;
  v_cv int;
  v_receipt text := nullif(p ->> 'receipt_path', '');
  v_cap bigint;
begin
  if v_r.status not in ('draft', 'rejected') then raise exception 'locked'; end if;
  if v_cat not in ('meal', 'hotel', 'transport', 'fuel', 'toll', 'parking', 'mileage', 'other') then
    raise exception 'invalid_item';
  end if;
  begin
    if v_cat = 'mileage' then
      v_km := (p ->> 'km')::numeric;
      v_cv := (p ->> 'cv')::int;
      if v_km is null or v_km <= 0 or v_cv is null then raise exception 'invalid_item'; end if;
      v_amount := round(v_km * coalesce((v_cfg.mileage_rates ->> least(7, greatest(3, v_cv))::text)::numeric, 0) * 100);
    else
      v_amount := (p ->> 'amount_cents')::bigint;
    end if;
    if v_amount is null or v_amount < 0 or (p ->> 'day')::date is null or abs((p ->> 'day')::date - current_date) > 400 then
      raise exception 'invalid_item';
    end if;
  exception when others then raise exception 'invalid_item';
  end;
  if v_receipt is not null then
    if expense.path_user(v_receipt) is distinct from v_r.user_id or expense.path_org(v_receipt) is distinct from v_r.org_id
       or not exists (select 1 from storage.objects o where o.bucket_id = 'expense-receipts' and o.name = v_receipt) then
      raise exception 'invalid_receipt';
    end if;
    if exists (select 1 from expense.items i where i.receipt_path = v_receipt and i.id is distinct from v_id) then
      raise exception 'receipt_used';
    end if;
  end if;
  v_cap := (v_cfg.caps ->> v_cat)::bigint;
  begin
    if v_id is null then
      insert into expense.items (org_id, report_id, day, category, merchant, amount_cents, vat_cents, km, cv, receipt_path, note, over_cap)
      values (v_r.org_id, p_report, (p ->> 'day')::date, v_cat, left(coalesce(p ->> 'merchant', ''), 120), v_amount,
              coalesce((p ->> 'vat_cents')::bigint, 0), v_km, v_cv, v_receipt, left(coalesce(p ->> 'note', ''), 500),
              v_cap is not null and v_amount > v_cap)
      returning id into v_id;
    else
      update expense.items set day = (p ->> 'day')::date, category = v_cat, merchant = left(coalesce(p ->> 'merchant', ''), 120),
             amount_cents = v_amount, vat_cents = coalesce((p ->> 'vat_cents')::bigint, 0), km = v_km, cv = v_cv,
             receipt_path = v_receipt, note = left(coalesce(p ->> 'note', ''), 500),
             over_cap = v_cap is not null and v_amount > v_cap
       where id = v_id and report_id = p_report;
      if not found then raise exception 'not_found'; end if;
    end if;
  exception when others then
    if sqlerrm = 'not_found' then raise; end if;
    raise exception 'invalid_item';
  end;
  perform expense.refresh_total(p_report);
  return jsonb_build_object('id', v_id, 'amount_cents', v_amount, 'over_cap', v_cap is not null and v_amount > v_cap);
end;
$$;

create function expense.delete_item(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report uuid;
  v_r expense.reports;
begin
  select report_id into v_report from expense.items where id = p_id;
  if v_report is null then raise exception 'not_found'; end if;
  v_r := expense.load(v_report, true);
  if v_r.status not in ('draft', 'rejected') then raise exception 'locked'; end if;
  delete from expense.items where id = p_id;
  perform expense.refresh_total(v_report);
end;
$$;

create function expense.submit_report(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r expense.reports := expense.load(p_id, true);
  v_cfg expense.settings := expense.cfg(v_r.org_id);
  v_manager uuid;
begin
  if v_r.status not in ('draft', 'rejected') then raise exception 'invalid_state'; end if;
  if not exists (select 1 from expense.items where report_id = p_id) then raise exception 'empty_report'; end if;
  if exists (select 1 from expense.items i where i.report_id = p_id and i.category <> 'mileage'
                and i.receipt_path is null and i.amount_cents > v_cfg.receipt_above_cents) then
    raise exception 'receipt_missing';
  end if;
  update expense.reports set status = 'submitted', submitted_at = now(), comment = '', decided_by = null, decided_at = null
   where id = p_id;
  select e.manager_user_id into v_manager from rh.employees e
   where e.org_id = v_r.org_id and e.user_id = v_r.user_id and e.manager_user_id is not null;
  if v_manager is not null and v_manager <> v_r.user_id then
    perform pilot.notify(v_r.org_id, v_manager, 'expense', 'report_submitted',
                         pilot.user_label(v_r.user_id) || ' envoie une note de frais : ' || v_r.title, '', '/expense/approvals');
  else
    perform pilot.notify_role(v_r.org_id, 'manager', 'expense', 'report_submitted',
                              pilot.user_label(v_r.user_id) || ' envoie une note de frais : ' || v_r.title, '', '/expense/approvals');
  end if;
  perform pilot.audit(v_r.org_id, 'expense', 'report.submit', 'report', p_id::text,
                      jsonb_build_object('total_cents', v_r.total_cents));
end;
$$;

create function expense.decide_report(p_id uuid, p_approve boolean, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r expense.reports;
begin
  select * into v_r from expense.reports where id = p_id for update;
  if v_r.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_r.org_id, 'manager');
  if v_r.user_id = (select auth.uid()) and not pilot.has_role(v_r.org_id, 'admin') then raise exception 'self_approval'; end if;
  if v_r.status <> 'submitted' then raise exception 'invalid_state'; end if;
  if not p_approve and char_length(btrim(coalesce(p_comment, ''))) = 0 then raise exception 'comment_required'; end if;
  update expense.reports set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = (select auth.uid()), decided_at = now(), comment = left(btrim(coalesce(p_comment, '')), 1000)
   where id = p_id;
  perform pilot.notify(v_r.org_id, v_r.user_id, 'expense', case when p_approve then 'report_approved' else 'report_rejected' end,
                       case when p_approve then 'Note de frais validée : ' else 'Note de frais à revoir : ' end || v_r.title,
                       btrim(coalesce(p_comment, '')), '/expense/report/' || p_id);
  perform pilot.audit(v_r.org_id, 'expense', case when p_approve then 'report.approve' else 'report.reject' end,
                      'report', p_id::text);
  if p_approve then
    perform pilot.emit(v_r.org_id, 'expense', 'expense.approved', p_id::text,
                       jsonb_build_object('user_id', v_r.user_id, 'total_cents', v_r.total_cents, 'title', v_r.title));
  end if;
end;
$$;

create function expense.mark_paid(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r expense.reports;
begin
  select * into v_r from expense.reports where id = p_id for update;
  if v_r.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_r.org_id, 'admin');
  if v_r.status <> 'approved' then raise exception 'invalid_state'; end if;
  update expense.reports set status = 'paid', paid_at = now() where id = p_id;
  perform pilot.notify(v_r.org_id, v_r.user_id, 'expense', 'report_paid', 'Note de frais remboursée : ' || v_r.title, '',
                       '/expense/report/' || p_id);
  perform pilot.audit(v_r.org_id, 'expense', 'report.paid', 'report', p_id::text, jsonb_build_object('total_cents', v_r.total_cents));
  perform pilot.emit(v_r.org_id, 'expense', 'expense.reimbursed', p_id::text,
                     jsonb_build_object('user_id', v_r.user_id, 'total_cents', v_r.total_cents));
end;
$$;

-- Lignes comptables d'une période (notes validées ou payées), pour l'export.
create function expense.accounting(p_org uuid, p_from date, p_to date)
returns table (day date, user_label text, report_title text, category text, merchant text, amount_cents bigint,
               vat_cents bigint, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'admin');
  if p_to < p_from or p_to - p_from > 370 then raise exception 'invalid_period'; end if;
  return query
  select i.day, pilot.user_label(r.user_id), r.title, i.category, i.merchant, i.amount_cents, i.vat_cents, r.status
    from expense.items i join expense.reports r on r.id = i.report_id
   where r.org_id = p_org and r.status in ('approved', 'paid') and i.day between p_from and p_to
   order by i.day, r.title;
end;
$$;

-- ── 6. Passerelles ───────────────────────────────────────────────────────
-- Tableau de bord et Ra Analytics : dépenses par catégorie et par mois.
create function expense.stats(p_org uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  if p_to < p_from or p_to - p_from > 740 then raise exception 'invalid_period'; end if;
  return jsonb_build_object(
    'total_cents', (select coalesce(sum(i.amount_cents), 0) from expense.items i join expense.reports r on r.id = i.report_id
                     where r.org_id = p_org and r.status in ('approved', 'paid') and i.day between p_from and p_to),
    'to_approve_cents', (select coalesce(sum(total_cents), 0) from expense.reports where org_id = p_org and status = 'submitted'),
    'to_approve_count', (select count(*) from expense.reports where org_id = p_org and status = 'submitted'),
    'to_pay_cents', (select coalesce(sum(total_cents), 0) from expense.reports where org_id = p_org and status = 'approved'),
    'over_cap_count', (select count(*) from expense.items i join expense.reports r on r.id = i.report_id
                        where r.org_id = p_org and i.over_cap and i.day between p_from and p_to),
    'by_category', coalesce((select jsonb_agg(jsonb_build_object('category', category, 'cents', cents) order by cents desc)
                               from (select i.category, sum(i.amount_cents) cents from expense.items i
                                       join expense.reports r on r.id = i.report_id
                                      where r.org_id = p_org and r.status in ('approved', 'paid') and i.day between p_from and p_to
                                      group by 1) x), '[]'::jsonb),
    'by_month', coalesce((select jsonb_agg(jsonb_build_object('month', m, 'cents', cents) order by m)
                            from (select to_char(i.day, 'YYYY-MM') m, sum(i.amount_cents) cents from expense.items i
                                    join expense.reports r on r.id = i.report_id
                                   where r.org_id = p_org and r.status in ('approved', 'paid') and i.day between p_from and p_to
                                   group by 1) x), '[]'::jsonb),
    'by_user', coalesce((select jsonb_agg(jsonb_build_object('label', pilot.user_label(u), 'cents', cents) order by cents desc)
                           from (select r.user_id u, sum(i.amount_cents) cents from expense.items i
                                   join expense.reports r on r.id = i.report_id
                                  where r.org_id = p_org and r.status in ('approved', 'paid') and i.day between p_from and p_to
                                  group by 1) x), '[]'::jsonb));
end;
$$;

-- Ra Budget : ce que tes organisations te doivent (notes validées, pas encore remboursées).
create function expense.my_reimbursements()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'owed_cents', coalesce(sum(r.total_cents) filter (where r.status = 'approved'), 0),
    'pending_cents', coalesce(sum(r.total_cents) filter (where r.status = 'submitted'), 0),
    'paid_month_cents', coalesce(sum(r.total_cents) filter (where r.status = 'paid'
                                   and r.paid_at >= date_trunc('month', now())), 0))
    from expense.reports r
   where r.user_id = (select auth.uid()) and pilot.is_member(r.org_id);
$$;

-- ── 7. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema expense from public, anon, authenticated;
grant execute on function expense.path_org(text), expense.path_user(text), expense.receipt_in_use(text)
  to authenticated;
grant execute on function
  expense.get_settings(uuid), expense.save_settings(uuid, jsonb), expense.reports_list(uuid, text),
  expense.report_get(uuid), expense.save_report(uuid, uuid, text), expense.delete_report(uuid),
  expense.save_item(uuid, uuid, jsonb), expense.delete_item(uuid), expense.submit_report(uuid),
  expense.decide_report(uuid, boolean, text), expense.mark_paid(uuid), expense.accounting(uuid, date, date),
  expense.stats(uuid, date, date), expense.my_reimbursements()
to authenticated;
