-- Ra CRM V1 : contacts, journal, tâches, affaires, passerelle vers le tableau
-- de bord Ra Pilot.
--
-- Règles (les mêmes que @ra/crm-core) :
-- - montants en centimes entiers ;
-- - étapes : new, proposal, negotiation (ouvertes), won, lost (clôturées) ;
-- - une affaire clôturée reçoit sa date de clôture, effacée si elle se rouvre ;
-- - une affaire gagnée fait passer son contact au statut « client ».
-- Les tables ne s'écrivent que par les fonctions ci-dessous.

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table crm.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  company text not null default '' check (char_length(company) <= 200),
  email text not null default '' check (char_length(email) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  address text not null default '' check (char_length(address) <= 500),
  notes text not null default '' check (char_length(notes) <= 5000),
  status text not null default 'prospect' check (status in ('prospect', 'client', 'inactive')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index contacts_user on crm.contacts (user_id, name);

create table crm.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id uuid not null references crm.contacts (id) on delete cascade,
  kind text not null check (kind in ('call', 'email', 'meeting', 'note')),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  happened_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index activities_contact on crm.activities (contact_id, happened_on desc);

create table crm.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id uuid references crm.contacts (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  due_on date not null,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index tasks_user on crm.tasks (user_id, due_on);

create table crm.deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id uuid references crm.contacts (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  amount_cents bigint not null default 0 check (amount_cents between 0 and 100000000000),
  stage text not null default 'new'
    check (stage in ('new', 'proposal', 'negotiation', 'won', 'lost')),
  expected_on date,
  closed_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index deals_user on crm.deals (user_id, stage);

-- Lecture seule pour les clients de l'API, chacun ses lignes.
revoke insert, update, delete, truncate on all tables in schema crm from anon, authenticated;
revoke select on all tables in schema crm from anon;

create policy contacts_own on crm.contacts for select to authenticated
  using (user_id = (select auth.uid()));
create policy activities_own on crm.activities for select to authenticated
  using (user_id = (select auth.uid()));
create policy tasks_own on crm.tasks for select to authenticated
  using (user_id = (select auth.uid()));
create policy deals_own on crm.deals for select to authenticated
  using (user_id = (select auth.uid()));

-- ── 2. Aides internes ────────────────────────────────────────────────────
-- La personne connectée ; sinon « forbidden ».
create function crm.me()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v uuid := (select auth.uid());
begin
  if v is null then raise exception 'forbidden'; end if;
  return v;
end;
$$;

-- Un contact de la personne connectée (ou null) ; sinon « not_found ».
create function crm.check_contact(p_contact uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_contact is not null and not exists (
       select 1 from crm.contacts c where c.id = p_contact and c.user_id = (select auth.uid())) then
    raise exception 'not_found';
  end if;
  return p_contact;
end;
$$;

-- ── 3. Contacts ──────────────────────────────────────────────────────────
create function crm.save_contact(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := crm.me();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
begin
  if v_id is not null then
    perform crm.check_contact(v_id);
  end if;
  begin
    if v_id is null then
      insert into crm.contacts (user_id, name, company, email, phone, address, notes, status)
      values (v_user, btrim(coalesce(p ->> 'name', '')), btrim(coalesce(p ->> 'company', '')),
              btrim(coalesce(p ->> 'email', '')), btrim(coalesce(p ->> 'phone', '')),
              coalesce(p ->> 'address', ''), coalesce(p ->> 'notes', ''),
              coalesce(p ->> 'status', 'prospect'))
      returning id into v_id;
    else
      update crm.contacts
         set name = btrim(coalesce(p ->> 'name', '')), company = btrim(coalesce(p ->> 'company', '')),
             email = btrim(coalesce(p ->> 'email', '')), phone = btrim(coalesce(p ->> 'phone', '')),
             address = coalesce(p ->> 'address', ''), notes = coalesce(p ->> 'notes', ''),
             status = coalesce(p ->> 'status', status), updated_at = now()
       where id = v_id;
    end if;
  exception when check_violation or not_null_violation then
    raise exception 'invalid_contact';
  end;
  return v_id;
end;
$$;

create function crm.archive_contact(p_contact uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform crm.me();
  if p_contact is null then raise exception 'not_found'; end if;
  perform crm.check_contact(p_contact);
  update crm.contacts set archived_at = coalesce(archived_at, now()), updated_at = now()
   where id = p_contact;
end;
$$;

-- ── 4. Journal ───────────────────────────────────────────────────────────
create function crm.add_activity(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := crm.me();
  v_contact uuid := nullif(p ->> 'contact_id', '')::uuid;
  v_id uuid;
begin
  if v_contact is null then raise exception 'invalid_activity'; end if;
  perform crm.check_contact(v_contact);
  begin
    insert into crm.activities (user_id, contact_id, kind, body, happened_on)
    values (v_user, v_contact, p ->> 'kind', btrim(coalesce(p ->> 'body', '')),
            coalesce(nullif(p ->> 'happened_on', '')::date, current_date))
    returning id into v_id;
  exception when check_violation or not_null_violation or invalid_datetime_format
                 or datetime_field_overflow then
    raise exception 'invalid_activity';
  end;
  return v_id;
end;
$$;

create function crm.delete_activity(p_activity uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from crm.activities where id = p_activity and user_id = crm.me();
  if not found then raise exception 'not_found'; end if;
end;
$$;

-- ── 5. Tâches ────────────────────────────────────────────────────────────
create function crm.save_task(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := crm.me();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_contact uuid := crm.check_contact(nullif(p ->> 'contact_id', '')::uuid);
begin
  if v_id is not null and not exists (
       select 1 from crm.tasks t where t.id = v_id and t.user_id = v_user) then
    raise exception 'not_found';
  end if;
  begin
    if v_id is null then
      insert into crm.tasks (user_id, contact_id, title, due_on)
      values (v_user, v_contact, btrim(coalesce(p ->> 'title', '')), (p ->> 'due_on')::date)
      returning id into v_id;
    else
      update crm.tasks
         set contact_id = v_contact, title = btrim(coalesce(p ->> 'title', '')),
             due_on = (p ->> 'due_on')::date
       where id = v_id;
    end if;
  exception when check_violation or not_null_violation or invalid_datetime_format
                 or datetime_field_overflow then
    raise exception 'invalid_task';
  end;
  return v_id;
end;
$$;

create function crm.set_task_done(p_task uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update crm.tasks
     set done_at = case when p_done then coalesce(done_at, now()) end
   where id = p_task and user_id = crm.me();
  if not found then raise exception 'not_found'; end if;
end;
$$;

create function crm.delete_task(p_task uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from crm.tasks where id = p_task and user_id = crm.me();
  if not found then raise exception 'not_found'; end if;
end;
$$;

-- ── 6. Affaires ──────────────────────────────────────────────────────────
create function crm.save_deal(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := crm.me();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_contact uuid := crm.check_contact(nullif(p ->> 'contact_id', '')::uuid);
  v_stage text := coalesce(p ->> 'stage', 'new');
  v_old text;
begin
  if v_id is not null then
    select d.stage into v_old from crm.deals d where d.id = v_id and d.user_id = v_user for update;
    if not found then raise exception 'not_found'; end if;
  end if;
  begin
    if v_id is null then
      insert into crm.deals (user_id, contact_id, title, amount_cents, stage, expected_on, closed_on)
      values (v_user, v_contact, btrim(coalesce(p ->> 'title', '')),
              coalesce((p ->> 'amount_cents')::bigint, 0), v_stage,
              nullif(p ->> 'expected_on', '')::date,
              case when v_stage in ('won', 'lost') then current_date end)
      returning id into v_id;
    else
      update crm.deals
         set contact_id = v_contact, title = btrim(coalesce(p ->> 'title', '')),
             amount_cents = coalesce((p ->> 'amount_cents')::bigint, 0), stage = v_stage,
             expected_on = nullif(p ->> 'expected_on', '')::date,
             closed_on = case
                           when v_stage not in ('won', 'lost') then null
                           when v_stage = v_old then closed_on
                           else current_date
                         end,
             updated_at = now()
       where id = v_id;
    end if;
  exception when check_violation or not_null_violation or invalid_text_representation
                 or numeric_value_out_of_range or invalid_datetime_format
                 or datetime_field_overflow then
    raise exception 'invalid_deal';
  end;
  -- Affaire gagnée : le contact devient client.
  if v_stage = 'won' and v_contact is not null then
    update crm.contacts set status = 'client', updated_at = now()
     where id = v_contact and status <> 'client';
  end if;
  return v_id;
end;
$$;

create function crm.delete_deal(p_deal uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from crm.deals where id = p_deal and user_id = crm.me();
  if not found then raise exception 'not_found'; end if;
end;
$$;

-- ── 7. Passerelle Ra CRM → tableau de bord Ra Pilot ──────────────────────
-- Seulement les données de la personne connectée.
create function crm.pilot_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := crm.me();
  v_month date := date_trunc('month', current_date)::date;
begin
  return (
    with due as (
      select t.id, t.title, t.due_on, coalesce(c.name, '') as contact_name, t.contact_id
        from crm.tasks t left join crm.contacts c on c.id = t.contact_id
       where t.user_id = v_user and t.done_at is null and t.due_on <= current_date
    ),
    deals as (select * from crm.deals d where d.user_id = v_user)
    select jsonb_build_object(
      'action_count', (select count(*) from due),
      'actions', coalesce((select jsonb_agg(jsonb_build_object(
                    'kind', 'crm_task_due', 'task_id', x.id, 'title', x.title,
                    'contact_id', x.contact_id, 'contact_name', x.contact_name,
                    'due_on', x.due_on) order by x.due_on, x.title)
                  from (select * from due order by due_on, title limit 10) x), '[]'::jsonb),
      'overdue_count', (select count(*) from due where due_on < current_date),
      'open_cents', (select coalesce(sum(amount_cents), 0) from deals
                      where stage in ('new', 'proposal', 'negotiation')),
      'open_count', (select count(*) from deals where stage in ('new', 'proposal', 'negotiation')),
      'won_month_cents', (select coalesce(sum(amount_cents), 0) from deals
                           where stage = 'won' and closed_on >= v_month),
      'won_month_count', (select count(*) from deals where stage = 'won' and closed_on >= v_month)
    )
  );
end;
$$;

-- ── 8. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema crm from public, anon, authenticated;
grant execute on function
  crm.save_contact(jsonb), crm.archive_contact(uuid), crm.add_activity(jsonb),
  crm.delete_activity(uuid), crm.save_task(jsonb), crm.set_task_done(uuid, boolean),
  crm.delete_task(uuid), crm.save_deal(jsonb), crm.delete_deal(uuid), crm.pilot_dashboard()
to authenticated;
