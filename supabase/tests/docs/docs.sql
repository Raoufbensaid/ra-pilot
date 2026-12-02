-- Ra Docs (transaction annulée) : dossiers, versions (fichier relu dans le
-- stockage), visibilité, dossier RH lisible par le salarié, recherche,
-- conservation, partage par lien, stockage, isolation.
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
grant execute on function pg_temp.expect_error(text, text) to authenticated, anon, service_role;
create function pg_temp.login(p_letter text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"00000000-0000-4000-a000-00000000000%s","role":"authenticated"}', p_letter), true);
$$;
create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'échec : %', label; end if;
end $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon, service_role;

select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Cabinet')::text, true);
select set_config('t.fold', docs.save_folder(current_setting('t.org')::uuid, null, null, 'Contrats')::text, true);
select pg_temp.expect_error(format('select docs.save_folder(%L, null, null, ''contrats'')', current_setting('t.org')), 'duplicate_name');
select set_config('t.doc', docs.save_document(current_setting('t.org')::uuid, null, jsonb_build_object(
  'title', 'Contrat de bail', 'folder_id', current_setting('t.fold'), 'tags', jsonb_build_array('Bail', 'juridique'),
  'retention_until', current_date + 365))::text, true);
select set_config('t.priv', docs.save_document(current_setting('t.org')::uuid, null, jsonb_build_object(
  'title', 'Notes direction', 'visibility', 'private'))::text, true);
reset role;
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member');
-- Fichier déposé dans le stockage, puis enregistré comme version 1.
insert into storage.objects (bucket_id, name, owner_id, metadata)
values ('docs-files', current_setting('t.org') || '/' || current_setting('t.doc') || '/v1.pdf',
        '00000000-0000-4000-a000-00000000000a', '{"size":2048,"mimetype":"application/pdf"}');

-- ── 1. Versions ──
select pg_temp.login('a');
set local role authenticated;
select pg_temp.check(docs.add_version(current_setting('t.doc')::uuid, current_setting('t.org') || '/' || current_setting('t.doc') || '/v1.pdf',
  'bail.pdf', 'Signé') = 1, '1 : version 1');
select pg_temp.expect_error(format('select docs.add_version(%L, %L, ''x.pdf'', '''')', current_setting('t.doc'),
  current_setting('t.org') || '/' || current_setting('t.doc') || '/absent.pdf'), 'invalid_file');
select pg_temp.expect_error(format('select docs.add_version(%L, %L, ''x.pdf'', '''')', current_setting('t.doc'),
  current_setting('t.org') || '/' || current_setting('t.priv') || '/v1.pdf'), 'invalid_file');
select pg_temp.check((docs.document_get(current_setting('t.doc')::uuid) -> 'versions' -> 0 ->> 'mime') = 'application/pdf', '1 : type relu du stockage');

-- ── 2. Recherche et visibilité ──
select pg_temp.check(jsonb_array_length(docs.search(current_setting('t.org')::uuid, '{"q":"bail"}')) = 1, '2 : trouvé par titre');
select pg_temp.check(jsonb_array_length(docs.search(current_setting('t.org')::uuid, '{"tag":"juridique"}')) = 1, '2 : trouvé par étiquette');
select pg_temp.check(jsonb_array_length(docs.search(current_setting('t.org')::uuid, '{"mime":"application/pdf"}')) = 1, '2 : trouvé par type');
reset role;
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check(jsonb_array_length(docs.search(current_setting('t.org')::uuid, '{}')) = 1, '2 : B ne voit pas le document privé');
select pg_temp.expect_error(format('select docs.document_get(%L)', current_setting('t.priv')), 'not_found');
select pg_temp.expect_error(format('select docs.save_document(%L, %L, ''{"title":"Piraté"}'')', current_setting('t.org'), current_setting('t.doc')), 'forbidden');
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'docs-files') = 1, '2 : B lit le fichier visible');
reset role;

-- ── 3. Dossier RH : privé, mais lisible par le salarié lui-même ──
insert into rh.employees (id, org_id, user_id, first_name, last_name)
values ('00000000-0000-4000-c000-000000000001', current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'Inès', 'Martin');
select pg_temp.login('a');
set local role authenticated;
select set_config('t.rh', docs.save_document(current_setting('t.org')::uuid, null, jsonb_build_object(
  'title', 'Contrat de travail', 'entity_kind', 'employee', 'entity_id', '00000000-0000-4000-c000-000000000001'))::text, true);
reset role;
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((docs.document_get(current_setting('t.rh')::uuid) ->> 'visibility') = 'private', '3 : privé par défaut');
select pg_temp.check(docs.count_for(current_setting('t.org')::uuid, 'employee', '00000000-0000-4000-c000-000000000001') = 1, '3 : B voit son document RH');
select pg_temp.expect_error(format('select docs.save_document(%L, null, ''{"title":"x","entity_kind":"employee","entity_id":"y"}'')',
  current_setting('t.org')), 'forbidden');
reset role;

-- ── 4. Conservation, partage par lien ──
select pg_temp.login('a');
set local role authenticated;
select pg_temp.expect_error(format('select docs.delete_document(%L)', current_setting('t.doc')), 'retention');
-- Un non-admin ne vide pas la date de conservation.
reset role;
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000d', 'manager');
select pg_temp.login('d');
set local role authenticated;
select docs.save_document(current_setting('t.org')::uuid, current_setting('t.doc')::uuid, '{"title":"Contrat de bail","retention_until":""}');
select pg_temp.check((docs.document_get(current_setting('t.doc')::uuid) ->> 'retention_until') is not null, '4 : conservation gardée');
reset role;
delete from pilot.memberships where user_id = '00000000-0000-4000-a000-00000000000d';
select pg_temp.login('a');
set local role authenticated;
select pg_temp.expect_error(format('select docs.create_share(%L, now() + interval ''40 days'', 2)', current_setting('t.doc')), 'invalid_expiry');
select set_config('t.token', docs.create_share(current_setting('t.doc')::uuid, now() + interval '1 day', 1), true);
-- Personne d'autre que la clé serveur n'ouvre un lien directement.
select pg_temp.expect_error(format('select docs.share_claim(%L)', current_setting('t.token')), '42501');
reset role;
set local role service_role;
select pg_temp.check((docs.share_claim(current_setting('t.token')) ->> 'path') like current_setting('t.org') || '/%', '4 : chemin délivré');
select pg_temp.expect_error(format('select docs.share_claim(%L)', current_setting('t.token')), 'invalid_link');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select pg_temp.expect_error('select docs.share_claim(''faux'')', '42501');
reset role;

-- ── 5. Isolation ──
select pg_temp.login('d');
set local role authenticated;
select pg_temp.check((select count(*) from docs.documents) = 0, '5 : D ne voit aucun document');
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'docs-files') = 0, '5 : D ne voit aucun fichier');
select pg_temp.expect_error(format('select docs.document_get(%L)', current_setting('t.doc')), 'not_found');
select pg_temp.expect_error(format('insert into storage.objects (bucket_id, name, owner_id) values (''docs-files'', %L, ''00000000-0000-4000-a000-00000000000d'')',
  current_setting('t.org') || '/' || current_setting('t.doc') || '/pirate.pdf'), '42501');
reset role;

select 'docs : tous les tests passent' as resultat;
rollback;
