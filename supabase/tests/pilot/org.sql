-- Socle des organisations (transaction annulée) : isolation, rôles, dernier
-- owner, invitations, équipes, notifications, audit en ajout seul.
-- Lancer : pnpm exec supabase db query --remote --yes -f supabase/tests/pilot/org.sql
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000c', 'c@test.local', 'authenticated', 'authenticated', now());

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

-- ── 1. Organisation personnelle, unique et idempotente ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.perso', pilot.ensure_personal_org()::text, true);
select pg_temp.check(pilot.ensure_personal_org()::text = current_setting('t.perso'), '1 : même org perso');
select pg_temp.check((select count(*) from pilot.my_orgs()) = 1, '1 : une org pour A');
select pg_temp.check((select role from pilot.my_orgs()) = 'owner', '1 : A owner');
-- ── 2. Créer une organisation ──
select set_config('t.org', pilot.create_org('Atelier Ra')::text, true);
select pg_temp.expect_error('select pilot.create_org('' '')', 'invalid_name');
select pg_temp.check((select count(*) from pilot.my_orgs()) = 2, '2 : deux orgs pour A');
reset role;

-- ── 3. Isolation : B ne voit rien de l'organisation de A ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((select count(*) from pilot.organizations) = 0, '3 : B ne voit aucune org');
select pg_temp.check((select count(*) from pilot.memberships) = 0, '3 : B ne voit aucun membre');
select pg_temp.expect_error(format('select * from pilot.org_members(%L)', current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(format('select pilot.rename_org(%L, ''Pirate'')', current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(
  format('select pilot.invite_to_org(%L, ''b@test.local'', ''admin'')', current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(
  format('insert into pilot.memberships (org_id, user_id, role) values (%L, ''00000000-0000-4000-a000-00000000000b'', ''owner'')',
         current_setting('t.org')), '42501');
reset role;

-- ── 4. Invitation : seul le bon compte l'accepte ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.token', pilot.invite_to_org(current_setting('t.org')::uuid, 'B@test.local', 'member'), true);
select pg_temp.expect_error(
  format('select pilot.invite_to_org(%L, ''pas-un-email'', ''member'')', current_setting('t.org')), 'invalid_email');
select pg_temp.expect_error(
  format('select pilot.invite_to_org(%L, ''c@test.local'', ''owner'')', current_setting('t.org')), 'invalid_role');
select pg_temp.check((select count(*) from pilot.org_invitations_list(current_setting('t.org')::uuid)
                       where status = 'pending') = 1, '4 : une invitation en attente');
reset role;
select pg_temp.login('c');
set local role authenticated;
select pg_temp.expect_error(format('select pilot.accept_org_invitation(%L)', current_setting('t.token')), 'wrong_account');
select pg_temp.expect_error('select pilot.accept_org_invitation(''faux'')', 'invalid_invitation');
reset role;
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check(pilot.accept_org_invitation(current_setting('t.token'))::text = current_setting('t.org'), '4 : B accepte');
select pg_temp.expect_error(format('select pilot.accept_org_invitation(%L)', current_setting('t.token')), 'invalid_invitation');
select pg_temp.check((select role from pilot.my_orgs() where id = current_setting('t.org')::uuid) = 'member', '4 : B member');
-- Un member ne voit pas les e-mails des autres, ni l'audit, ni les invitations.
select pg_temp.check((select email from pilot.org_members(current_setting('t.org')::uuid)
                       where user_id = '00000000-0000-4000-a000-00000000000a') = '', '4 : e-mail caché à B');
select pg_temp.expect_error(format('select * from pilot.org_audit(%L)', current_setting('t.org')), 'forbidden');
select pg_temp.check((select count(*) from pilot.org_invitations) = 0, '4 : B ne lit pas les invitations');
-- Un member ne change pas les rôles.
select pg_temp.expect_error(
  format('select pilot.set_member(%L, ''00000000-0000-4000-a000-00000000000b'', ''admin'', '''')',
         current_setting('t.org')), 'forbidden');
reset role;

-- ── 5. Rôles : dernier owner protégé ──
select pg_temp.login('a');
set local role authenticated;
select pilot.set_member(current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'manager', 'Chef d''atelier');
select pg_temp.check((select role from pilot.org_members(current_setting('t.org')::uuid)
                       where user_id = '00000000-0000-4000-a000-00000000000b') = 'manager', '5 : B manager');
select pg_temp.expect_error(
  format('select pilot.set_member(%L, ''00000000-0000-4000-a000-00000000000a'', ''admin'', '''')',
         current_setting('t.org')), 'last_owner');
select pg_temp.expect_error(
  format('select pilot.remove_member(%L, ''00000000-0000-4000-a000-00000000000a'')', current_setting('t.org')),
  'last_owner');
reset role;

-- ── 6. Équipes : membres de l'organisation seulement ──
select pg_temp.login('b');
set local role authenticated;
select set_config('t.team', pilot.save_team(current_setting('t.org')::uuid, null, 'Atelier',
  array['00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b']::uuid[])::text, true);
select pg_temp.expect_error(
  format('select pilot.save_team(%L, null, ''Intrus'', array[''00000000-0000-4000-a000-00000000000c'']::uuid[])',
         current_setting('t.org')), 'not_member');
select pg_temp.expect_error(
  format('select pilot.save_team(%L, null, ''Atelier'', ''{}'')', current_setting('t.org')), 'duplicate_name');
select pg_temp.check((select cardinality(member_ids) from pilot.org_teams(current_setting('t.org')::uuid)) = 2,
                     '6 : deux membres dans l''équipe');
reset role;

-- ── 7. Notifications : chacun les siennes, jamais hors de l'organisation ──
select pilot.notify(current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'time', 'test', 'Bonjour B');
select pilot.notify(current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000c', 'time', 'test', 'Pour C');
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((select count(*) from pilot.my_notifications()) = 1, '7 : une notification pour B');
select pilot.read_notifications(null);
select pg_temp.check((select read_at is not null from pilot.my_notifications() limit 1), '7 : lue');
reset role;
select pg_temp.login('c');
set local role authenticated;
select pg_temp.check((select count(*) from pilot.my_notifications()) = 0, '7 : rien pour C (pas membre)');
reset role;

-- ── 8. Audit : lisible par les admins, jamais modifiable ──
select pg_temp.login('a');
set local role authenticated;
select pg_temp.check((select count(*) from pilot.org_audit(current_setting('t.org')::uuid)) >= 4,
                     '8 : actions journalisées');
select pg_temp.expect_error('delete from pilot.audit_log', '42501');
reset role;
select pg_temp.expect_error('update pilot.audit_log set action = ''x''', 'append_only');

-- ── 9. B quitte, puis A retire personne d'autre ──
select pg_temp.login('b');
set local role authenticated;
select pilot.remove_member(current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b');
select pg_temp.check((select count(*) from pilot.my_orgs()) = 0, '9 : B n''est plus membre');
select pg_temp.check((select count(*) from pilot.teams) = 0, '9 : B ne voit plus les équipes');
reset role;

-- ── 10. Pas d'oracle d'appartenance : la version interne reste fermée ──
select pg_temp.login('c');
set local role authenticated;
select pg_temp.expect_error(
  format('select pilot.is_member_of(%L, ''00000000-0000-4000-a000-00000000000a'')', current_setting('t.org')),
  '42501');
select pg_temp.check(not pilot.is_member(current_setting('t.org')::uuid), '10 : C pas membre');
reset role;

-- ── 11. Sans compte : rien ──
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select pg_temp.expect_error('select * from pilot.my_orgs()', '42501');
select pg_temp.expect_error('select pilot.ensure_personal_org()', '42501');
reset role;

select 'org : tous les tests passent' as resultat;
rollback;
