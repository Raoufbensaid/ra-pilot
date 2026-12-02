-- Test de Ra Sign (transaction annulée : rien n'est enregistré).
-- Lancer : pnpm exec supabase db query --remote --yes -f supabase/tests/sign/sign.sql
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.local', 'authenticated', 'authenticated', now());

-- Deux PDF déposés par A (comme le ferait l'app) et un par B.
insert into storage.objects (bucket_id, name, owner_id, metadata)
select 'sign-documents', n, split_part(n, '/', 1),
       '{"size":120000,"mimetype":"application/pdf","eTag":"\"e1t2a3g4\""}'::jsonb
  from unnest(array['00000000-0000-4000-a000-00000000000a/doc1.pdf',
                    '00000000-0000-4000-a000-00000000000a/doc2.pdf',
                    '00000000-0000-4000-a000-00000000000a/doc3.pdf',
                    '00000000-0000-4000-a000-00000000000b/docb.pdf']) n;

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

create function pg_temp.req(p_path text, p_expires date) returns jsonb language sql as $$
  select jsonb_build_object(
    'title', 'Contrat de prestation', 'message', 'Merci de signer', 'sender_name', 'Raouf Studio',
    'signer_name', 'Paul Martin', 'signer_email', 'paul@test.local',
    'file_path', p_path, 'file_name', 'contrat.pdf', 'file_size', 120000,
    'file_sha256', repeat('ab', 32),
    'file_url', 'https://ekhcgjbleslgkwxkplxu.supabase.co/storage/v1/object/sign/sign-documents/' || p_path || '?token=abc.DEF-123_x',
    'expires_on', p_expires)
$$;
grant execute on function pg_temp.req(text, date) to authenticated;

-- ── 1. Création : lien de signature, contrôles ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.r1', sign.create_request(pg_temp.req(
  '00000000-0000-4000-a000-00000000000a/doc1.pdf', current_date + 14))::text, true);
do $$ declare r jsonb := current_setting('t.r1')::jsonb; begin
  if char_length(r ->> 'token') < 40 or (r ->> 'id') is null then
    raise exception '1 : id et lien attendus, obtenu %', r; end if;
  if (select status from sign.requests where id = (r ->> 'id')::uuid) <> 'sent' then
    raise exception '1 : demande en attente'; end if;
end $$;
-- Chemin avec des caractères d'adresse web : refusé.
reset role;
insert into storage.objects (bucket_id, name, owner_id, metadata)
values ('sign-documents', '00000000-0000-4000-a000-00000000000a/x.pdf?token=a&b', '00000000-0000-4000-a000-00000000000a',
        '{"size":120000,"mimetype":"application/pdf"}');
set local role authenticated;
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/x.pdf?token=a&b', current_date + 14)), 'file_not_found');
-- Taille différente de celle du stockage, fichier déjà lié à une demande : refusés.
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/doc2.pdf', current_date + 14)
    || '{"file_size":999}'), 'invalid_request');
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/doc1.pdf', current_date + 14)), 'invalid_request');
do $$ begin
  if (select storage_etag from sign.requests where id = ((current_setting('t.r1')::jsonb) ->> 'id')::uuid)
     <> 'e1t2a3g4' then raise exception '1 : eTag du stockage enregistré'; end if;
end $$;
-- Le PDF lié à une demande ne se remplace pas, même en SQL ; une mise à jour
-- sans effet sur le contenu reste permise.
reset role;
select pg_temp.expect_error($q$update storage.objects set metadata = '{"size":1}'
  where name = '00000000-0000-4000-a000-00000000000a/doc1.pdf'$q$, 'file_in_use');
update storage.objects set last_accessed_at = now()
 where name = '00000000-0000-4000-a000-00000000000a/doc1.pdf';
select pg_temp.login('a');
set local role authenticated;
-- Le PDF lié à une demande ne se supprime pas.
do $$ begin
  delete from storage.objects where name = '00000000-0000-4000-a000-00000000000a/doc1.pdf';
exception when others then null;
end $$;
do $$ begin
  if not exists (select 1 from storage.objects where name = '00000000-0000-4000-a000-00000000000a/doc1.pdf') then
    raise exception '1 : le PDF lié reste'; end if;
end $$;
-- Fichier d'un autre compte, fichier absent, adresse de lecture étrangère, date passée.
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000b/docb.pdf', current_date + 14)), 'file_not_found');
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/absent.pdf', current_date + 14)), 'file_not_found');
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/doc2.pdf', current_date + 14)
    || '{"file_url":"https://evil.test/x.pdf"}'), 'invalid_request');
-- Même chemin sur un autre projet Supabase, autre fichier, ou texte après le jeton : refusés.
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/doc2.pdf', current_date + 14)
    || jsonb_build_object('file_url', 'https://autreprojet.supabase.co/storage/v1/object/sign/sign-documents/'
       || '00000000-0000-4000-a000-00000000000a/doc2.pdf?token=t')), 'invalid_request');
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/doc2.pdf', current_date + 14)
    || jsonb_build_object('file_url', 'https://ekhcgjbleslgkwxkplxu.supabase.co/storage/v1/object/sign/sign-documents/'
       || '00000000-0000-4000-a000-00000000000a/doc1.pdf?token=t')), 'invalid_request');
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/doc2.pdf', current_date + 14)
    || jsonb_build_object('file_url', 'https://ekhcgjbleslgkwxkplxu.supabase.co/storage/v1/object/sign/sign-documents/'
       || '00000000-0000-4000-a000-00000000000a/doc2.pdf?token=t&redirect=https://evil.test')), 'invalid_request');
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/doc2.pdf', current_date - 1)), 'invalid_request');
select pg_temp.expect_error(format('select sign.create_request(%L)',
  pg_temp.req('00000000-0000-4000-a000-00000000000a/doc2.pdf', current_date + 5)
    || '{"signer_name":" "}'), 'invalid_request');
reset role;

-- ── 2. Page de signature, sans compte ──
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.headers',
  '{"x-forwarded-for":"6.6.6.6, 203.0.113.7","cf-connecting-ip":"203.0.113.7","user-agent":"Navigateur test"}', true);
set local role anon;
do $$ declare v jsonb := sign.token_view_request((current_setting('t.r1')::jsonb) ->> 'token'); begin
  if v ->> 'state' <> 'sent' or v ->> 'title' <> 'Contrat de prestation'
     or v ->> 'sender_name' <> 'Raouf Studio' or v ->> 'file_url' not like 'https://%'
     or v ->> 'file_sha256' <> repeat('ab', 32) then
    raise exception '2 : demande lisible par le lien, obtenu %', v; end if;
  if sign.token_view_request('faux') ->> 'state' <> 'invalid' then raise exception '2 : faux lien'; end if;
end $$;
select pg_temp.expect_error(format('select sign.token_sign_request(%L, %L, %L, false)',
  (current_setting('t.r1')::jsonb) ->> 'token', 'Paul Martin', 'M1 1 L5 5'), 'consent_required');
select pg_temp.expect_error(format('select sign.token_sign_request(%L, %L, %L, true)',
  (current_setting('t.r1')::jsonb) ->> 'token', ' ', 'M1 1 L5 5'), 'name_required');
select pg_temp.expect_error(format('select sign.token_sign_request(%L, %L, %L, true)',
  (current_setting('t.r1')::jsonb) ->> 'token', 'Paul Martin', 'M1 1"/><script>'), 'signature_required');
select pg_temp.expect_error('select sign.token_sign_request(''faux'', ''Paul'', ''M1 1 L2 2'', true)', 'invalid_token');
select pg_temp.expect_error('select * from sign.requests', '42501');

-- ── 3. Signature, puis réponse unique ──
do $$ declare v jsonb := sign.token_sign_request((current_setting('t.r1')::jsonb) ->> 'token',
                                                 ' Paul Martin ', 'M10 20 L30 40', true); begin
  if v ->> 'state' <> 'signed' or v ->> 'signed_name' <> 'Paul Martin'
     or v ->> 'signature_path' <> 'M10 20 L30 40' or v ->> 'signed_at' is null then
    raise exception '3 : demande signée, obtenu %', v; end if;
end $$;
select pg_temp.expect_error(format('select sign.token_decline_request(%L, %L)',
  (current_setting('t.r1')::jsonb) ->> 'token', 'trop tard'), 'already_answered');
reset role;
do $$ declare r sign.requests; begin
  select * into r from sign.requests where id = ((current_setting('t.r1')::jsonb) ->> 'id')::uuid;
  if r.signer_ip <> '203.0.113.7' or r.signer_agent <> 'Navigateur test' then
    raise exception '3 : traces de la signature, obtenu % / %', r.signer_ip, r.signer_agent; end if;
end $$;

-- ── 4. Refus, annulation, nouveau lien, expiration ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.r2', sign.create_request(pg_temp.req(
  '00000000-0000-4000-a000-00000000000a/doc2.pdf', current_date + 2))::text, true);
-- Nouveau lien : l'ancien ne marche plus.
select set_config('t.tok2', sign.renew_link(((current_setting('t.r2')::jsonb) ->> 'id')::uuid,
  'https://ekhcgjbleslgkwxkplxu.supabase.co/storage/v1/object/sign/sign-documents/00000000-0000-4000-a000-00000000000a/doc2.pdf?token=u2',
  current_date + 2), true);
do $$ begin
  if sign.token_view_request((current_setting('t.r2')::jsonb) ->> 'token') ->> 'state' <> 'invalid' then
    raise exception '4 : l''ancien lien ne marche plus'; end if;
  if sign.token_view_request(current_setting('t.tok2')) ->> 'state' <> 'sent' then
    raise exception '4 : le nouveau lien marche'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$ declare v jsonb := sign.token_decline_request(current_setting('t.tok2'), 'Pas d''accord sur le prix'); begin
  if v ->> 'state' <> 'declined' or v ->> 'decline_reason' <> 'Pas d''accord sur le prix' then
    raise exception '4 : refus attendu, obtenu %', v; end if;
end $$;
reset role;
-- Expiration : la date limite passée bloque la signature.
update sign.requests set status = 'sent', declined_at = null, expires_on = current_date - 1
 where id = ((current_setting('t.r2')::jsonb) ->> 'id')::uuid;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$ begin
  if sign.token_view_request(current_setting('t.tok2')) ->> 'state' <> 'expired'
     or sign.token_view_request(current_setting('t.tok2')) ->> 'file_url' is not null then
    raise exception '4 : expirée et sans document'; end if;
end $$;
select pg_temp.expect_error(format('select sign.token_sign_request(%L, %L, %L, true)',
  current_setting('t.tok2'), 'Paul', 'M1 1 L2 2'), 'expired');
reset role;
-- Annulation : le lien ne marche plus.
select pg_temp.login('a');
set local role authenticated;
select sign.cancel_request(((current_setting('t.r2')::jsonb) ->> 'id')::uuid);
do $$ begin
  if sign.token_view_request(current_setting('t.tok2')) ->> 'state' <> 'invalid' then
    raise exception '4 : lien annulé'; end if;
end $$;

-- ── 5. Passerelle Ra Pilot ──
select set_config('t.r3', sign.create_request(pg_temp.req(
  '00000000-0000-4000-a000-00000000000a/doc3.pdf', current_date + 1))::text, true);
do $$ declare d jsonb := sign.pilot_dashboard(); begin
  if (d ->> 'action_count')::int <> 1 or d -> 'actions' -> 0 ->> 'kind' <> 'signature_to_follow_up'
     or d -> 'actions' -> 0 ->> 'signer_name' <> 'Paul Martin' then
    raise exception '5 : une demande à relancer, obtenu %', d; end if;
  if (d ->> 'waiting_count')::int <> 1 or (d ->> 'signed_month_count')::int <> 1 then
    raise exception '5 : 1 en attente, 1 signée ce mois, obtenu %', d; end if;
end $$;

-- ── 6. Suppression : rend le chemin du fichier ; B ne touche à rien de A ──
reset role;
select pg_temp.login('b');
set local role authenticated;
do $$ begin
  if exists (select 1 from sign.requests) then raise exception '6 : B ne lit rien de A'; end if;
end $$;
select pg_temp.expect_error(format('select sign.delete_request(%L)',
  (current_setting('t.r3')::jsonb) ->> 'id'), 'not_found');
select pg_temp.expect_error(format('select sign.cancel_request(%L)',
  (current_setting('t.r3')::jsonb) ->> 'id'), 'not_found');
reset role;
select pg_temp.login('a');
set local role authenticated;
do $$ begin
  if sign.delete_request(((current_setting('t.r3')::jsonb) ->> 'id')::uuid)
     <> '00000000-0000-4000-a000-00000000000a/doc3.pdf' then
    raise exception '6 : chemin du fichier rendu'; end if;
end $$;
reset role;

select 'sign.sql : tout est bon' as resultat;
rollback;
