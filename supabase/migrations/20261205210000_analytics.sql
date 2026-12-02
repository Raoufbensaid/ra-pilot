-- Ra Analytics (dans Ra Pilot) : une seule passerelle en lecture,
-- pilot.analytics, réservée aux managers de l'organisation.
-- Elle ne lit pas les tables des apps : elle compte les événements publiés
-- dans pilot.events (le bus commun) et appelle les fonctions de tableau de
-- bord que chaque app expose déjà, avec les droits de la personne connectée.
-- Une app sans données ou inaccessible renvoie simplement null.

create function pilot.analytics_safe(p_sql text, p_org uuid, p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  execute p_sql into v using p_org, p_from, p_to;
  return v;
exception when others then
  return null;
end;
$$;

create function pilot.analytics(p_org uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days int;
  v_pfrom date;
  v_pto date;
  v_worked jsonb;
begin
  perform pilot.require_role(p_org, 'manager');
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_period'; end if;
  v_days := p_to - p_from + 1;
  v_pfrom := p_from - v_days;
  v_pto := p_from - 1;
  -- Heures pointées (Ra Time limite le calcul à 3 mois).
  if v_days <= 93 then
    v_worked := jsonb_build_object(
      'cur', coalesce((select sum(worked_min) from timeclock.period_totals(p_org, p_from, p_to)), 0),
      'prev', coalesce((select sum(worked_min) from timeclock.period_totals(p_org, v_pfrom, v_pto)), 0));
  end if;
  return jsonb_build_object(
    'from', p_from, 'to', p_to, 'prev_from', v_pfrom, 'prev_to', v_pto,
    'events', coalesce((select jsonb_object_agg(kind, jsonb_build_object('cur', cur, 'prev', prev))
                         from (select kind,
                                      count(*) filter (where created_at::date between p_from and p_to) cur,
                                      count(*) filter (where created_at::date between v_pfrom and v_pto) prev
                                 from pilot.events
                                where org_id = p_org and created_at >= v_pfrom and created_at < p_to + 1
                                group by kind) x), '{}'::jsonb),
    'sums', jsonb_build_object(
      'expense_approved_cents', pilot.analytics_sum(p_org, 'expense.approved', 'total_cents', p_from, p_to, v_pfrom, v_pto),
      'orders_cents', pilot.analytics_sum(p_org, 'achats.order_sent', 'total_cents', p_from, p_to, v_pfrom, v_pto),
      'invoices_paid_cents', pilot.analytics_sum(p_org, 'achats.invoice_paid', 'amount_ht_cents', p_from, p_to, v_pfrom, v_pto)),
    'worked_min', v_worked,
    'weekly', coalesce((select jsonb_agg(jsonb_build_object('week', w, 'app', app, 'count', n) order by w, app)
                         from (select date_trunc('week', created_at)::date w, app, count(*) n from pilot.events
                                where org_id = p_org and created_at >= p_from and created_at < p_to + 1
                                group by 1, 2) x), '[]'::jsonb),
    'snapshots', jsonb_build_object(
      'project', pilot.analytics_safe('select project.stats($1)', p_org, p_from, p_to),
      'support', pilot.analytics_safe('select support.stats($1)', p_org, p_from, p_to),
      'flow', pilot.analytics_safe('select flow.stats($1)', p_org, p_from, p_to),
      'stock', pilot.analytics_safe('select stock.dashboard($1)', p_org, p_from, p_to),
      'rh', pilot.analytics_safe('select rh.dashboard($1)', p_org, p_from, p_to),
      'docs', pilot.analytics_safe('select docs.stats($1)', p_org, p_from, p_to),
      'achats', pilot.analytics_safe('select achats.stats($1, extract(year from $3)::int)', p_org, p_from, p_to),
      'expense', pilot.analytics_safe('select expense.stats($1, $2, $3)', p_org, p_from, p_to)));
end;
$$;

create function pilot.analytics_sum(p_org uuid, p_kind text, p_field text, p_from date, p_to date, p_pfrom date, p_pto date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'cur', coalesce(sum((payload ->> p_field)::bigint) filter (where created_at::date between p_from and p_to), 0),
    'prev', coalesce(sum((payload ->> p_field)::bigint) filter (where created_at::date between p_pfrom and p_pto), 0))
    from pilot.events
   where org_id = p_org and kind = p_kind and created_at >= p_pfrom and created_at < p_to + 1
     and jsonb_typeof(payload -> p_field) = 'number';
$$;

revoke execute on function pilot.analytics_safe(text, uuid, date, date) from public, anon, authenticated;
revoke execute on function pilot.analytics_sum(uuid, text, text, date, date, date, date) from public, anon, authenticated;
revoke execute on function pilot.analytics(uuid, date, date) from public, anon;
grant execute on function pilot.analytics(uuid, date, date) to authenticated;
