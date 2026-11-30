-- Test de la passerelle budget.pilot_dashboard (tableau de bord Ra Pilot).
-- Transaction annulée : rien n'est enregistré.
-- Lancer : pnpm exec supabase db query --remote --yes -f supabase/tests/pilot/dashboard.sql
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

create function pg_temp.kinds(d jsonb) returns text language sql as $$
  select coalesce(string_agg(a ->> 'kind', ',' order by a ->> 'kind'), '')
    from jsonb_array_elements(d -> 'actions') a;
$$;
grant execute on function pg_temp.kinds(jsonb) to authenticated;

-- ── 1. Compte neuf : tout est vide, rien ne casse ──
select pg_temp.login('d');
set local role authenticated;
do $$ declare d jsonb := budget.pilot_dashboard(); begin
  if (d ->> 'action_count')::int <> 0 or jsonb_array_length(d -> 'actions') <> 0 then
    raise exception '1 : aucune action attendue, obtenu %', d; end if;
  if jsonb_array_length(d -> 'purchases') <> 0 or jsonb_array_length(d -> 'team_shares') <> 0 then
    raise exception '1 : aucune dépense attendue, obtenu %', d; end if;
  if (d ->> 'owed_cents')::bigint <> 0 or (d ->> 'owe_cents')::bigint <> 0 then
    raise exception '1 : aucun remboursement attendu, obtenu %', d; end if;
  if d -> 'monthly_budget_cents' <> 'null'::jsonb then raise exception '1 : pas de budget, obtenu %', d; end if;
  if (d ->> 'today')::date <> current_date then raise exception '1 : date du jour attendue'; end if;
end $$;
reset role;

-- ── 2. Dépenses : les 9 derniers mois seulement, sans libellé ni magasin ──
insert into budget.purchases (id, user_id, source, merchant, purchased_on, total_paid_cents) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000a', 'text', 'Paul', current_date, 1400),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-00000000000a', 'text', null,
   (date_trunc('month', current_date) - interval '9 months')::date, 777),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-00000000000b', 'text', null, current_date, 500);
insert into budget.purchase_items (purchase_id, user_id, position, raw_label, name, quantity, unit,
                                   total_price_cents, price_source, category_id, confidence) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000a', 1, 'baguette', 'baguette', 1, 'piece', 120, 'declared', 'alimentation', 1),
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-00000000000a', 2, 'café', 'café', 1, 'piece', null, 'declared', 'restauration', 1);
insert into budget.settings (user_id, monthly_budget_cents) values ('00000000-0000-4000-a000-00000000000a', 60000);

select pg_temp.login('a');
set local role authenticated;
do $$ declare d jsonb := budget.pilot_dashboard(); p jsonb; begin
  if jsonb_array_length(d -> 'purchases') <> 1 then raise exception '2 : une dépense récente pour A, obtenu %', d -> 'purchases'; end if;
  p := d -> 'purchases' -> 0;
  if (p ->> 'total_paid_cents')::int <> 1400 or p ->> 'on' <> current_date::text then raise exception '2 : dépense attendue, obtenu %', p; end if;
  if p -> 'items' <> '[{"cents": 120, "category": "alimentation"}, {"cents": null, "category": "restauration"}]'::jsonb then
    raise exception '2 : articles réduits au prix et à la catégorie, obtenu %', p -> 'items'; end if;
  if p ? 'merchant' or p::text like '%baguette%' then raise exception '2 : ni magasin ni libellé, obtenu %', p; end if;
  if (d ->> 'monthly_budget_cents')::int <> 60000 then raise exception '2 : budget de A attendu, obtenu %', d; end if;
end $$;
reset role;

-- ── 3. Team : seule la personne qui doit valider voit l'action ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.team', budget.create_team('Coloc', '🏠')::text, true);
select set_config('t.am', (select id from budget.team_members where team_id = current_setting('t.team')::uuid and user_id = auth.uid())::text, true);
select set_config('t.invb', budget.invite_member(current_setting('t.team')::uuid, 'b@test.local')::text, true);
select set_config('t.invc', budget.invite_member(current_setting('t.team')::uuid, 'c@test.local')::text, true);
select budget.invite_member(current_setting('t.team')::uuid, 'd@test.local');
reset role;
select pg_temp.login('b');
set local role authenticated;
select set_config('t.bm', budget.respond_invitation(current_setting('t.invb')::uuid, true)::text, true);
reset role;
select pg_temp.login('c');
set local role authenticated;
select set_config('t.cm', budget.respond_invitation(current_setting('t.invc')::uuid, true)::text, true);
reset role;

select pg_temp.login('a');
set local role authenticated;
select set_config('t.e1', budget.create_expense(current_setting('t.team')::uuid, jsonb_build_object(
  'paid_by', current_setting('t.am'), 'title', 'Courses Lidl', 'spent_on', current_date, 'total_cents', 1200,
  'category_id', 'alimentation', 'split_mode', 'equal',
  'beneficiaries', jsonb_build_array(jsonb_build_object('member_id', current_setting('t.am')),
                                     jsonb_build_object('member_id', current_setting('t.bm')))))::text, true);
do $$ declare d jsonb := budget.pilot_dashboard(); begin
  if pg_temp.kinds(d) <> '' then raise exception '3 : A a validé en créant, obtenu %', d -> 'actions'; end if;
end $$;
reset role;

select pg_temp.login('b');
set local role authenticated;
do $$ declare d jsonb := budget.pilot_dashboard(); a jsonb; begin
  if pg_temp.kinds(d) <> 'expense_to_approve' or (d ->> 'action_count')::int <> 1 then
    raise exception '3 : une dépense à valider pour B, obtenu %', d -> 'actions'; end if;
  a := d -> 'actions' -> 0;
  if a ->> 'title' <> 'Courses Lidl' or a ->> 'team_name' <> 'Coloc' or (a ->> 'amount_cents')::int <> 1200
     or a ->> 'expense_id' <> current_setting('t.e1') or a ->> 'team_id' <> current_setting('t.team') then
    raise exception '3 : détail de l''action attendu, obtenu %', a; end if;
end $$;
select budget.approve_expense(current_setting('t.e1')::uuid,
  (select version from budget.expenses where id = current_setting('t.e1')::uuid));
do $$ declare d jsonb := budget.pilot_dashboard(); begin
  if pg_temp.kinds(d) <> '' then raise exception '3 : plus rien après validation, obtenu %', d -> 'actions'; end if;
  if jsonb_array_length(d -> 'team_shares') <> 1 or (d -> 'team_shares' -> 0 ->> 'cents')::int <> 600 then
    raise exception '3 : la part validée de B (6 €), obtenu %', d -> 'team_shares'; end if;
end $$;
reset role;

select pg_temp.login('c');
set local role authenticated;
do $$ declare d jsonb := budget.pilot_dashboard(); begin
  if pg_temp.kinds(d) <> '' then raise exception '3 : C n''est pas concerné, obtenu %', d -> 'actions'; end if;
end $$;
reset role;

-- ── 4. Invitation en attente ──
select pg_temp.login('d');
set local role authenticated;
do $$ declare d jsonb := budget.pilot_dashboard(); begin
  if pg_temp.kinds(d) <> 'team_invitation' or d -> 'actions' -> 0 ->> 'team_name' <> 'Coloc' then
    raise exception '4 : une invitation pour D, obtenu %', d -> 'actions'; end if;
end $$;
reset role;

-- ── 5. Une personne retirée de la Team ne voit plus ses actions ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.e2', budget.create_expense(current_setting('t.team')::uuid, jsonb_build_object(
  'paid_by', current_setting('t.am'), 'title', 'Pizza', 'spent_on', current_date, 'total_cents', 900,
  'category_id', 'restauration', 'split_mode', 'equal',
  'beneficiaries', jsonb_build_array(jsonb_build_object('member_id', current_setting('t.am')),
                                     jsonb_build_object('member_id', current_setting('t.cm')))))::text, true);
reset role;
select pg_temp.login('c');
set local role authenticated;
do $$ begin
  if pg_temp.kinds(budget.pilot_dashboard()) <> 'expense_to_approve' then raise exception '5 : C doit valider la pizza'; end if;
end $$;
reset role;
update budget.team_members set status = 'removed' where id = current_setting('t.cm')::uuid;
select pg_temp.login('c');
set local role authenticated;
do $$ begin
  if pg_temp.kinds(budget.pilot_dashboard()) <> '' then raise exception '5 : plus d''action après le retrait de C'; end if;
end $$;
reset role;

-- ── 6. Remboursements : à faire, à confirmer, et soldes ──
insert into budget.team_settlements (id, team_id, requested_by, status, expenses, total_cents)
values ('00000000-0000-4000-c000-000000000001', current_setting('t.team')::uuid,
        current_setting('t.am')::uuid, 'approved', '[]'::jsonb, 3000);
insert into budget.repayments (settlement_id, team_id, position, from_member, to_member,
                               amount_cents, declared_cents, confirmed_cents, status) values
  ('00000000-0000-4000-c000-000000000001', current_setting('t.team')::uuid, 1,
   current_setting('t.bm')::uuid, current_setting('t.am')::uuid, 2000, 2000, 500, 'partial'),
  ('00000000-0000-4000-c000-000000000001', current_setting('t.team')::uuid, 2,
   current_setting('t.am')::uuid, current_setting('t.bm')::uuid, 1000, 0, 0, 'pending');
select pg_temp.login('a');
set local role authenticated;
do $$ declare d jsonb := budget.pilot_dashboard(); begin
  if pg_temp.kinds(d) <> 'repayment_to_confirm,repayment_to_send' then
    raise exception '6 : à confirmer et à faire pour A, obtenu %', d -> 'actions'; end if;
  if (d ->> 'owed_cents')::bigint <> 1500 or (d ->> 'owe_cents')::bigint <> 1000 then
    raise exception '6 : on doit 15 € à A, A doit 10 €, obtenu %', d; end if;
  if exists (select 1 from jsonb_array_elements(d -> 'actions') a
              where a ->> 'kind' = 'repayment_to_confirm' and ((a ->> 'amount_cents')::int <> 1500 or a ->> 'person' is null)) then
    raise exception '6 : 15 € à confirmer, avec le nom du payeur, obtenu %', d -> 'actions'; end if;
end $$;
reset role;

-- ── 7. Plus de 10 actions : 10 lignes, le vrai total (B paie, A doit valider) ──
select pg_temp.login('b');
set local role authenticated;
select budget.create_expense(current_setting('t.team')::uuid, jsonb_build_object(
  'paid_by', current_setting('t.bm'), 'title', 'Lot ' || n, 'spent_on', current_date, 'total_cents', 100,
  'category_id', null, 'split_mode', 'equal',
  'beneficiaries', jsonb_build_array(jsonb_build_object('member_id', current_setting('t.am')))))
  from generate_series(1, 11) n;
reset role;
select pg_temp.login('a');
set local role authenticated;
do $$ declare d jsonb := budget.pilot_dashboard(); begin
  if jsonb_array_length(d -> 'actions') <> 10 then raise exception '7 : 10 lignes attendues, obtenu %', jsonb_array_length(d -> 'actions'); end if;
  if (d ->> 'action_count')::int < 13 then raise exception '7 : au moins 13 actions au total, obtenu %', d ->> 'action_count'; end if;
end $$;
reset role;

-- ── 8. Sans compte : refusé ──
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select pg_temp.expect_error('select budget.pilot_dashboard()', '42501');
reset role;

select 'dashboard.sql : tout est bon' as resultat;
rollback;
