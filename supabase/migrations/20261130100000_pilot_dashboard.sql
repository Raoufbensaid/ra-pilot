-- Passerelle Ra Budget → tableau de bord Ra Pilot.
--
-- Le portail ne lit jamais les tables de Ra Budget : il passe par cette seule
-- fonction, qui ne renvoie que les données du compte connecté :
-- - ses actions à traiter dans les Teams (détail accepté par Raouf le 30/11/2026) ;
-- - le strict nécessaire de ses dépenses des 9 derniers mois (date, total, et
--   pour chaque article son prix et sa catégorie, sans libellé ni magasin) et
--   ses parts de Team validées, pour que le portail calcule avec les mêmes
--   fonctions que le Bilan (@ra/insights) ;
-- - son budget mensuel et ce qui reste à recevoir ou à rembourser.
-- budget.pilot_summary() reste inchangée.

create function budget.pilot_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_from date := (date_trunc('month', current_date) - interval '8 months')::date;
  v_actions jsonb;
  v_count integer;
begin
  if v_user is null then
    raise exception 'forbidden';
  end if;

  with mine as (
    select m.id as member_id, m.team_id, t.name as team_name
      from budget.team_members m
      join budget.teams t on t.id = m.team_id
     where m.user_id = v_user and m.status = 'active' and t.status <> 'archived'
  ),
  actions as (
    -- Une dépense à valider : payeur ou bénéficiaire, sans réponse à la version en cours.
    select 'expense_to_approve' as kind, mi.team_id, mi.team_name, e.id as expense_id,
           e.title, e.total_cents::bigint as amount_cents, null::text as person, e.updated_at as at
      from mine mi
      join budget.expenses e on e.team_id = mi.team_id
     where e.status = 'pending' and e.cancelled_at is null
       and (e.paid_by = mi.member_id or exists (
             select 1 from budget.expense_beneficiaries b
              where b.expense_id = e.id and b.member_id = mi.member_id))
       and not exists (
             select 1 from budget.expense_approvals a
              where a.expense_id = e.id and a.member_id = mi.member_id and a.version = e.version)
    union all
    -- Un bilan de Team à valider.
    select 'settlement_to_approve', mi.team_id, mi.team_name, null, null,
           s.total_cents, null, s.created_at
      from mine mi
      join budget.team_settlements s on s.team_id = mi.team_id
     where s.status = 'pending'
       and not exists (
             select 1 from budget.settlement_approvals sa
              where sa.settlement_id = s.id and sa.member_id = mi.member_id)
    union all
    -- Un remboursement déclaré, à confirmer par le créancier.
    select 'repayment_to_confirm', mi.team_id, mi.team_name, null, null,
           coalesce(r.declared_cents, 0) - coalesce(r.confirmed_cents, 0),
           f.display_name, r.created_at
      from mine mi
      join budget.repayments r on r.team_id = mi.team_id and r.to_member = mi.member_id
      join budget.team_members f on f.id = r.from_member
     where r.status <> 'confirmed'
       and coalesce(r.declared_cents, 0) > coalesce(r.confirmed_cents, 0)
    union all
    -- Un remboursement à faire, pas encore déclaré en entier.
    select 'repayment_to_send', mi.team_id, mi.team_name, null, null,
           r.amount_cents - coalesce(r.declared_cents, 0),
           tm.display_name, r.created_at
      from mine mi
      join budget.repayments r on r.team_id = mi.team_id and r.from_member = mi.member_id
      join budget.team_members tm on tm.id = r.to_member
     where r.status <> 'confirmed'
       and coalesce(r.declared_cents, 0) < r.amount_cents
    union all
    -- Une invitation à rejoindre une Team.
    select 'team_invitation', i.team_id, t.name, null, null, null, null, i.created_at
      from budget.team_invitations i
      join budget.teams t on t.id = i.team_id
     where i.email = budget.my_confirmed_email()
       and i.accepted_at is null and i.declined_at is null and i.cancelled_at is null
  )
  select count(*)::integer,
         coalesce((select jsonb_agg(to_jsonb(x) order by x.at, x.kind)
                     from (select * from actions order by at, kind limit 10) x), '[]'::jsonb)
    into v_count, v_actions
    from actions;

  return jsonb_build_object(
    'today', current_date,
    'monthly_budget_cents', (select s.monthly_budget_cents from budget.settings s where s.user_id = v_user),
    'action_count', v_count,
    'actions', v_actions,
    'owed_cents', (
      select coalesce(sum(r.amount_cents - coalesce(r.confirmed_cents, 0)), 0)
        from budget.repayments r
        join budget.team_members m on m.id = r.to_member
       where m.user_id = v_user and r.status <> 'confirmed'),
    'owe_cents', (
      select coalesce(sum(r.amount_cents - coalesce(r.confirmed_cents, 0)), 0)
        from budget.repayments r
        join budget.team_members m on m.id = r.from_member
       where m.user_id = v_user and r.status <> 'confirmed'),
    'purchases', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'on', p.purchased_on,
               'total_paid_cents', p.total_paid_cents,
               'items', coalesce((
                 select jsonb_agg(jsonb_build_object('cents', i.total_price_cents, 'category', i.category_id)
                                  order by i.position)
                   from budget.purchase_items i where i.purchase_id = p.id), '[]'::jsonb))
             order by p.purchased_on, p.id)
        from budget.purchases p
       where p.user_id = v_user and p.purchased_on >= v_from), '[]'::jsonb),
    'team_shares', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.expense_id, 'on', s.spent_on, 'cents', s.share_cents, 'category', s.category_id)
             order by s.spent_on, s.expense_id)
        from budget.my_team_shares(v_from, null) s), '[]'::jsonb)
  );
end;
$$;

revoke execute on function budget.pilot_dashboard() from public, anon;
grant execute on function budget.pilot_dashboard() to authenticated;
