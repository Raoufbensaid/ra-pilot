-- Ra Support (transaction annulée) : formulaire public, classement par
-- règles, limites anti-abus, suivi par jeton, réponses et délais, note de
-- satisfaction, règles d'automatisation, base de connaissances, Ra CRM, isolation.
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

select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Boutique')::text, true);
select set_config('t.key', support.get_settings(current_setting('t.org')::uuid) ->> 'public_key', true);
reset role;
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member');

-- ── 1. Classement par règles, identique à @ra/support-core ──
select pg_temp.check((select category = 'billing' and priority = 'high'
  from support.auto_classify('Facture en double — on m''a prélevé deux fois, remboursement svp')), '1 : facturation, haute');
select pg_temp.check((select category = 'bug' and priority = 'urgent'
  from support.auto_classify('Site en panne ! Plus rien ne marche, c''est urgent')), '1 : panne urgente');
select pg_temp.check((select category = 'account' from support.auto_classify('Cannot login: password reset does not work')), '1 : compte');
select pg_temp.check((select category = 'question' and priority = 'normal' from support.auto_classify('Bonjour, une petite question')), '1 : neutre');

-- ── 2. Dépôt public (sans compte) et limites ──
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select pg_temp.check((support.public_form(current_setting('t.key')) ->> 'org_name') = 'Boutique', '2 : formulaire public');
select pg_temp.expect_error('select support.public_form(''mauvaise-cle'')', 'invalid_link');
select set_config('t.tok', support.submit_public(current_setting('t.key'), 'Jean Client', 'Jean@Client.test',
  'Facture en double', 'On m''a prélevé deux fois, remboursement svp', 'form'), true);
select pg_temp.expect_error(format('select support.submit_public(%L, ''X'', ''pas-une-adresse'', ''s'', ''b'', ''form'')', current_setting('t.key')), 'invalid_ticket');
select support.submit_public(current_setting('t.key'), 'Spam', 'spam@x.test', 'S' || n, 'corps', 'chat') from generate_series(1, 5) n;
select pg_temp.expect_error(format('select support.submit_public(%L, ''Spam'', ''spam@x.test'', ''S6'', ''corps'', ''form'')', current_setting('t.key')), 'rate_limited');
select pg_temp.check((support.public_ticket(current_setting('t.tok')) ->> 'status') = 'new', '2 : suivi par jeton');
select pg_temp.expect_error('select support.public_ticket(''AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'')', 'invalid_link');
select pg_temp.expect_error('select support.tickets_list(null, null)', '42501');
select pg_temp.expect_error('select count(*) from support.tickets', '42501');
reset role;

select set_config('t.t1', (select id::text from support.tickets where requester_email = 'jean@client.test'), true);
select pg_temp.check((select category = 'billing' and priority = 'high' and number = 1 and sla_due_at is not null
  from support.tickets where id = current_setting('t.t1')::uuid), '2 : classée, numérotée, avec délai');
select pg_temp.check((select count(*) from pilot.notifications where kind = 'ticket_new'
  and user_id = '00000000-0000-4000-a000-00000000000a') >= 1, '2 : responsable prévenu');

-- ── 3. Réponse de l'équipe, note interne, réponse du client, résolution, satisfaction ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check(jsonb_array_length(support.tickets_list(current_setting('t.org')::uuid, 'unassigned')) = 6, '3 : 6 demandes à prendre');
select support.reply(current_setting('t.t1')::uuid, 'Note : vérifier la banque', true, null);
select pg_temp.check((select first_response_at is null from support.tickets where id = current_setting('t.t1')::uuid), '3 : une note interne ne compte pas');
select support.reply(current_setting('t.t1')::uuid, 'Bonjour Jean, nous regardons.', false, null);
select pg_temp.check((select status = 'pending' and first_response_at is not null
  and assignee = '00000000-0000-4000-a000-00000000000b' from support.tickets where id = current_setting('t.t1')::uuid), '3 : réponse, en attente, prise en charge');
reset role;

set local role anon;
select pg_temp.check(not (support.public_ticket(current_setting('t.tok'))::text like '%vérifier la banque%'), '3 : la note interne reste interne');
select pg_temp.expect_error(format('select support.public_rate(%L, 5, '''')', current_setting('t.tok')), 'not_solved');
select support.public_reply(current_setting('t.tok'), 'Merci, j''attends.');
reset role;
select pg_temp.check((select status = 'open' from support.tickets where id = current_setting('t.t1')::uuid), '3 : le client relance');
select pg_temp.check((select count(*) from pilot.notifications where kind = 'ticket_reply'
  and user_id = '00000000-0000-4000-a000-00000000000b') = 1, '3 : la personne assignée est prévenue');

select pg_temp.login('b');
set local role authenticated;
select support.reply(current_setting('t.t1')::uuid, 'Remboursement fait.', false, 'solved');
reset role;
set local role anon;
select support.public_rate(current_setting('t.tok'), 4, 'Rapide');
select pg_temp.expect_error(format('select support.public_rate(%L, 5, '''')', current_setting('t.tok')), 'already_rated');
reset role;
select pg_temp.check((select count(*) from pilot.events where kind = 'support.ticket_solved') = 1, '3 : événement résolu');

-- ── 4. Règles d'automatisation, base de connaissances, réglages ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.expect_error(format('select support.save_rule(%L, null, ''{"name":"x","keyword":"livraison"}'')', current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(format('select support.save_settings(%L, true, ''{"low":10,"normal":10,"high":10,"urgent":10}'')', current_setting('t.org')), 'forbidden');
select pg_temp.check((support.get_settings(current_setting('t.org')::uuid) ->> 'public_key') is null, '4 : clé publique réservée aux admins');
reset role;
select pg_temp.login('a');
set local role authenticated;
select support.save_rule(current_setting('t.org')::uuid, null,
  '{"name":"Livraisons","keyword":"livraison","set_category":"other","set_priority":"high","set_assignee":"00000000-0000-4000-a000-00000000000b"}');
select set_config('t.t2', support.create_ticket(current_setting('t.org')::uuid,
  '{"subject":"Où est ma livraison ?","body":"Colis pas reçu","requester_name":"Lou","requester_email":"lou@client.test","channel":"phone"}')::text, true);
select pg_temp.check((select category = 'other' and priority = 'high' and assignee = '00000000-0000-4000-a000-00000000000b'
  from support.tickets where id = current_setting('t.t2')::uuid), '4 : la règle a classé et assigné');
select support.save_article(current_setting('t.org')::uuid, null, '{"title":"Délais de livraison","body":"48 h","published":true}');
select support.save_article(current_setting('t.org')::uuid, null, '{"title":"Brouillon","body":"interne","published":false}');
reset role;
set local role anon;
select pg_temp.check(jsonb_array_length(support.public_form(current_setting('t.key')) -> 'articles') = 1, '4 : seuls les articles publiés sont publics');
reset role;
select pg_temp.login('a');
set local role authenticated;
select support.save_settings(current_setting('t.org')::uuid, false, '{"low":2880,"normal":1440,"high":240,"urgent":60}');
reset role;
set local role anon;
select pg_temp.expect_error(format('select support.public_form(%L)', current_setting('t.key')), 'invalid_link');
reset role;

-- ── 5. Ra CRM : le demandeur entre dans le carnet de la personne ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check(support.crm_match(current_setting('t.t1')::uuid) is null, '5 : inconnu du CRM');
select support.to_crm(current_setting('t.t1')::uuid);
select pg_temp.check((support.crm_match(current_setting('t.t1')::uuid) ->> 'name') = 'Jean Client', '5 : contact créé');
reset role;
select pg_temp.check((select count(*) from crm.contacts where email = 'jean@client.test'
  and user_id = '00000000-0000-4000-a000-00000000000b') = 1, '5 : dans le carnet de B seulement');

-- ── 6. Isolation ──
select pg_temp.login('d');
set local role authenticated;
select pg_temp.check((select count(*) from support.tickets) = 0, '6 : D ne voit aucune demande');
select pg_temp.expect_error(format('select support.ticket_get(%L)', current_setting('t.t1')), 'not_found');
select pg_temp.expect_error(format('select support.reply(%L, ''x'', false, null)', current_setting('t.t1')), 'not_found');
select pg_temp.expect_error(format('select support.to_crm(%L)', current_setting('t.t1')), 'not_found');
reset role;

select 'support : tous les tests passent' as resultat;
rollback;
