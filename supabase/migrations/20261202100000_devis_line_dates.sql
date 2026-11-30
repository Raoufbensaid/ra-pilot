-- Ra Devis : une date facultative par ligne, pour distinguer les lignes
-- (ex. deux transports à des jours différents).

alter table devis.quote_lines
  add column line_date date
  check (line_date between date '2000-01-01' and date '2100-12-31');

-- Enregistrement : lit « date » sur chaque ligne (vide ou absente : pas de date).
create or replace function devis.save_quote(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_quote devis.quotes;
  v_client uuid := nullif(p ->> 'client_id', '')::uuid;
  v_issued date := coalesce((p ->> 'issued_on')::date, current_date);
  v_valid date;
  v_company devis.company;
  v_line jsonb;
  v_pos integer := 0;
begin
  if v_user is null then raise exception 'forbidden'; end if;
  if v_client is not null and not exists (
       select 1 from devis.clients c where c.id = v_client and c.user_id = v_user) then
    raise exception 'not_found';
  end if;
  if jsonb_typeof(coalesce(p -> 'lines', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p -> 'lines', '[]'::jsonb)) > 200 then
    raise exception 'invalid_quote';
  end if;
  select * into v_company from devis.company c where c.user_id = v_user;
  v_valid := coalesce((p ->> 'valid_until')::date,
                      v_issued + coalesce(v_company.validity_days, 30));
  if v_valid < v_issued then raise exception 'invalid_quote'; end if;

  if v_id is null then
    insert into devis.quotes (user_id, client_id, title, issued_on, valid_until, notes, vat_applicable)
    values (v_user, v_client, btrim(coalesce(p ->> 'title', '')), v_issued, v_valid,
            coalesce(p ->> 'notes', ''), coalesce(v_company.vat_applicable, false))
    returning id into v_id;
  else
    v_quote := devis.my_quote(v_id);
    if v_quote.status <> 'draft' then raise exception 'quote_locked'; end if;
    update devis.quotes
       set client_id = v_client, title = btrim(coalesce(p ->> 'title', '')), issued_on = v_issued,
           valid_until = v_valid, notes = coalesce(p ->> 'notes', ''),
           vat_applicable = coalesce(v_company.vat_applicable, false), updated_at = now()
     where id = v_id;
    delete from devis.quote_lines where quote_id = v_id;
  end if;

  for v_line in select * from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) loop
    v_pos := v_pos + 1;
    begin
      insert into devis.quote_lines (quote_id, position, label, quantity, unit, unit_price_cents,
                                     vat_rate, line_date)
      values (v_id, v_pos, btrim(v_line ->> 'label'), round((v_line ->> 'quantity')::numeric, 3),
              btrim(coalesce(v_line ->> 'unit', '')), (v_line ->> 'unit_price_cents')::bigint,
              coalesce((v_line ->> 'vat_rate')::integer, 0),
              nullif(btrim(coalesce(v_line ->> 'date', '')), '')::date);
    exception when check_violation or not_null_violation or invalid_text_representation
                   or numeric_value_out_of_range or invalid_datetime_format
                   or datetime_field_overflow then
      raise exception 'invalid_quote';
    end;
  end loop;
  perform devis.refresh_totals(v_id);
  return v_id;
end;
$$;

-- Duplication : les dates des lignes sont gardées.
create or replace function devis.duplicate_quote(p_quote uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v devis.quotes := devis.my_quote(p_quote);
  v_days integer;
  v_id uuid;
begin
  select coalesce(c.validity_days, 30) into v_days from devis.company c where c.user_id = v.user_id;
  insert into devis.quotes (user_id, client_id, title, issued_on, valid_until, notes, vat_applicable)
  values (v.user_id,
          (select c.id from devis.clients c where c.id = v.client_id and c.archived_at is null),
          v.title, current_date, current_date + coalesce(v_days, 30), v.notes,
          coalesce((select c.vat_applicable from devis.company c where c.user_id = v.user_id), false))
  returning id into v_id;
  insert into devis.quote_lines (quote_id, position, label, quantity, unit, unit_price_cents,
                                 vat_rate, line_date)
  select v_id, l.position, l.label, l.quantity, l.unit, l.unit_price_cents, l.vat_rate, l.line_date
    from devis.quote_lines l where l.quote_id = p_quote;
  perform devis.refresh_totals(v_id);
  return v_id;
end;
$$;

-- Page du client : chaque ligne porte sa date (ou null).
create or replace function devis.token_view_quote(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v devis.quotes := devis.quote_by_token(p_token);
begin
  if v.id is null then
    return jsonb_build_object('state', 'invalid');
  end if;
  return jsonb_build_object(
    'state', case when v.status = 'sent' and v.valid_until < current_date then 'expired' else v.status end,
    'number', v.number, 'title', v.title, 'issued_on', v.issued_on, 'valid_until', v.valid_until,
    'notes', v.notes, 'vat_applicable', v.vat_applicable,
    'ht_cents', v.ht_cents, 'vat_cents', v.vat_cents, 'ttc_cents', v.ttc_cents,
    'vat_by_rate', v.vat_by_rate, 'company', v.company_snapshot, 'client', v.client_snapshot,
    'responded_at', v.responded_at, 'responder_name', v.responder_name,
    'lines', coalesce((select jsonb_agg(jsonb_build_object(
                 'label', l.label, 'quantity', l.quantity, 'unit', l.unit,
                 'unit_price_cents', l.unit_price_cents, 'vat_rate', l.vat_rate,
                 'date', l.line_date,
                 'total_cents', devis.line_total(l.quantity, l.unit_price_cents)) order by l.position)
               from devis.quote_lines l where l.quote_id = v.id), '[]'::jsonb));
end;
$$;
