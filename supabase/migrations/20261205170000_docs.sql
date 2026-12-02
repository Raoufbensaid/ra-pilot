-- Ra Docs : dossiers, documents, versions, métadonnées et étiquettes,
-- visibilité, rattachement (client, projet, salarié, ticket, signature),
-- partage sécurisé par lien, conservation, archivage, historique, import des
-- documents signés de Ra Sign.
--
-- Règles :
-- - fichiers dans le bucket privé « docs-files », chemin <org>/<document>/<fichier> ;
-- - lecture selon la visibilité : org (tous les membres), managers, private
--   (auteur et admins) ; un salarié lit toujours les documents de son dossier RH ;
-- - modification : l'auteur ou un manager ; suppression : l'auteur ou un admin,
--   jamais avant la date de conservation ;
-- - un lien de partage expire, se révoque et peut limiter les téléchargements.

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table docs.folders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  parent_id uuid references docs.folders (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);
create unique index folders_name on docs.folders (org_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

create table docs.documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  folder_id uuid references docs.folders (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  visibility text not null default 'org' check (visibility in ('org', 'managers', 'private')),
  entity_kind text check (entity_kind in ('client', 'project', 'employee', 'ticket', 'signature', 'supplier')),
  entity_id text check (entity_id is null or char_length(entity_id) <= 80),
  retention_until date,
  archived_at timestamptz,
  current_version int not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((entity_kind is null) = (entity_id is null))
);
create index documents_org on docs.documents (org_id, updated_at desc);
create index documents_entity on docs.documents (org_id, entity_kind, entity_id);
-- Un document signé de Ra Sign ne s'importe qu'une fois par organisation.
create unique index documents_signature on docs.documents (org_id, entity_id) where entity_kind = 'signature';

create table docs.versions (
  document_id uuid not null references docs.documents (id) on delete cascade,
  version int not null check (version >= 1),
  storage_path text not null unique check (char_length(storage_path) <= 300),
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime text not null check (char_length(mime) <= 100),
  size_bytes bigint not null check (size_bytes between 1 and 52428800),
  note text not null default '' check (char_length(note) <= 500),
  uploaded_by uuid references auth.users (id) on delete set null,
  at timestamptz not null default now(),
  primary key (document_id, version)
);

create table docs.shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references docs.documents (id) on delete cascade,
  token_hash bytea not null unique,
  file_url text not null check (char_length(file_url) <= 4000),
  expires_at timestamptz not null,
  max_downloads int check (max_downloads is null or max_downloads between 1 and 1000),
  downloads int not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

-- ── 2. Droits d'accès ────────────────────────────────────────────────────
create function docs.can_read(p_doc docs.documents)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select pilot.is_member(p_doc.org_id) and (
    p_doc.visibility = 'org'
    or (p_doc.visibility = 'managers' and pilot.has_role(p_doc.org_id, 'manager'))
    or (p_doc.visibility = 'private' and (p_doc.created_by = (select auth.uid()) or pilot.has_role(p_doc.org_id, 'admin')))
    or (p_doc.entity_kind = 'employee' and exists (
          select 1 from rh.employees e where e.id::text = p_doc.entity_id and e.user_id = (select auth.uid()))));
$$;

create function docs.can_edit(p_doc docs.documents)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select docs.can_read(p_doc) and (p_doc.created_by = (select auth.uid()) or pilot.has_role(p_doc.org_id, 'manager'));
$$;

create function docs.load(p_id uuid, p_edit boolean)
returns docs.documents
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_d docs.documents;
begin
  select * into v_d from docs.documents where id = p_id;
  if v_d.id is null or not docs.can_read(v_d) then raise exception 'not_found'; end if;
  if p_edit and not docs.can_edit(v_d) then raise exception 'forbidden'; end if;
  return v_d;
end;
$$;

-- Chemin « <org>/<document>/<fichier> » valide ? Renvoie le document.
create function docs.path_document(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.[a-z0-9]{1,8}$'
              then split_part(p_name, '/', 2)::uuid end;
$$;

create function docs.can_read_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select docs.can_read(d) from docs.documents d
                    where d.id = docs.path_document(p_name) and d.org_id::text = split_part(p_name, '/', 1)), false);
$$;

create function docs.can_write_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select docs.can_edit(d) from docs.documents d
                    where d.id = docs.path_document(p_name) and d.org_id::text = split_part(p_name, '/', 1)), false);
$$;

-- Un fichier se retire seulement s'il n'est plus rattaché à aucune version (admin de l'organisation).
create function docs.can_delete_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select docs.path_document(p_name) is not null
     and pilot.has_role(split_part(p_name, '/', 1)::uuid, 'admin')
     and not exists (select 1 from docs.versions v where v.storage_path = p_name);
$$;

create policy "folders: membres" on docs.folders for select to authenticated using (pilot.is_member(org_id));
create policy "documents: selon la visibilité" on docs.documents for select to authenticated using (docs.can_read(documents));
create policy "versions: selon le document" on docs.versions for select to authenticated using (
  exists (select 1 from docs.documents d where d.id = document_id and docs.can_read(d)));
revoke insert, update, delete, truncate on docs.folders, docs.documents, docs.versions from anon, authenticated;
revoke all on docs.shares from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('docs-files', 'docs-files', false, 52428800);

create policy "docs-files: lire selon le document" on storage.objects
  for select to authenticated using (bucket_id = 'docs-files' and docs.can_read_path(name));
create policy "docs-files: déposer si on peut modifier le document" on storage.objects
  for insert to authenticated with check (bucket_id = 'docs-files' and docs.can_write_path(name));
create policy "docs-files: retirer un fichier détaché (admin)" on storage.objects
  for delete to authenticated using (bucket_id = 'docs-files' and docs.can_delete_path(name));

-- ── 3. Dossiers ──────────────────────────────────────────────────────────
create function docs.save_folder(p_org uuid, p_id uuid, p_parent uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  perform pilot.require_role(p_org, 'member');
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 120 then raise exception 'invalid_name'; end if;
  if p_parent is not null and not exists (select 1 from docs.folders where id = p_parent and org_id = p_org) then
    raise exception 'not_found';
  end if;
  begin
    if v_id is null then
      insert into docs.folders (org_id, parent_id, name) values (p_org, p_parent, btrim(p_name)) returning id into v_id;
    else
      perform pilot.require_role(p_org, 'manager');
      if p_parent = v_id then raise exception 'invalid_parent'; end if;
      update docs.folders set name = btrim(p_name), parent_id = p_parent where id = v_id and org_id = p_org;
      if not found then raise exception 'not_found'; end if;
    end if;
  exception when unique_violation then raise exception 'duplicate_name';
  end;
  return v_id;
end;
$$;

create function docs.delete_folder(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from docs.folders where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  if exists (select 1 from docs.documents where folder_id = p_id)
     or exists (select 1 from docs.folders where parent_id = p_id) then
    raise exception 'folder_not_empty';
  end if;
  delete from docs.folders where id = p_id;
end;
$$;

create function docs.folders_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'parent_id', f.parent_id, 'name', f.name,
                     'count', (select count(*) from docs.documents d where d.folder_id = f.id and docs.can_read(d)))
                     order by f.name) from docs.folders f where f.org_id = p_org), '[]'::jsonb);
end;
$$;

-- ── 4. Documents et versions ─────────────────────────────────────────────
create function docs.save_document(p_org uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_folder uuid;
  v_d docs.documents;
  v_tags text[];
begin
  perform pilot.require_role(p_org, 'member');
  begin
    v_folder := nullif(p ->> 'folder_id', '')::uuid;
    v_tags := coalesce((select array_agg(distinct lower(btrim(x))) from jsonb_array_elements_text(coalesce(p -> 'tags', '[]')) x
                         where char_length(btrim(x)) between 1 and 40), '{}');
  exception when others then raise exception 'invalid_document';
  end;
  if v_folder is not null and not exists (select 1 from docs.folders where id = v_folder and org_id = p_org) then
    raise exception 'not_found';
  end if;
  -- Seuls les managers rattachent à un salarié (données RH) ; privé par défaut.
  if p ->> 'entity_kind' = 'employee' and not pilot.has_role(p_org, 'admin') then raise exception 'forbidden'; end if;
  begin
    if v_id is null then
      insert into docs.documents (org_id, folder_id, title, description, tags, visibility, entity_kind, entity_id, retention_until, created_by)
      values (p_org, v_folder, btrim(p ->> 'title'), coalesce(p ->> 'description', ''), v_tags,
              coalesce(nullif(p ->> 'visibility', ''), case when p ->> 'entity_kind' = 'employee' then 'private' else 'org' end),
              nullif(p ->> 'entity_kind', ''), nullif(p ->> 'entity_id', ''), nullif(p ->> 'retention_until', '')::date,
              (select auth.uid()))
      returning id into v_id;
    else
      v_d := docs.load(v_id, true);
      if v_d.org_id <> p_org then raise exception 'not_found'; end if;
      update docs.documents set folder_id = v_folder, title = btrim(p ->> 'title'), description = coalesce(p ->> 'description', ''),
             tags = v_tags, visibility = coalesce(nullif(p ->> 'visibility', ''), visibility),
             entity_kind = nullif(p ->> 'entity_kind', ''), entity_id = nullif(p ->> 'entity_id', ''),
             retention_until = case when retention_until is not null and nullif(p ->> 'retention_until', '')::date < retention_until
                                         and not pilot.has_role(p_org, 'admin') then retention_until
                                    else nullif(p ->> 'retention_until', '')::date end,
             updated_at = now()
       where id = v_id;
    end if;
  exception
    when unique_violation then raise exception 'already_imported';
    when others then
      if sqlerrm in ('not_found', 'forbidden') then raise; end if;
      raise exception 'invalid_document';
  end;
  perform pilot.audit(p_org, 'docs', case when p_id is null then 'document.create' else 'document.update' end,
                      'document', v_id::text, jsonb_build_object('title', btrim(p ->> 'title')));
  return v_id;
end;
$$;

-- Nouvelle version : le fichier doit déjà être dans le stockage (taille et type relus).
create function docs.add_version(p_doc uuid, p_path text, p_file_name text, p_note text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d docs.documents := docs.load(p_doc, true);
  v_meta jsonb;
  v_version int;
begin
  if docs.path_document(p_path) is distinct from p_doc or split_part(p_path, '/', 1) <> v_d.org_id::text then
    raise exception 'invalid_file';
  end if;
  select o.metadata into v_meta from storage.objects o where o.bucket_id = 'docs-files' and o.name = p_path;
  if v_meta is null then raise exception 'invalid_file'; end if;
  if v_d.archived_at is not null then raise exception 'archived'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('docs/version/' || p_doc, 0));
  select coalesce(max(version), 0) + 1 into v_version from docs.versions where document_id = p_doc;
  begin
    insert into docs.versions (document_id, version, storage_path, file_name, mime, size_bytes, note, uploaded_by)
    values (p_doc, v_version, p_path, left(btrim(coalesce(p_file_name, 'fichier')), 255),
            left(coalesce(v_meta ->> 'mimetype', 'application/octet-stream'), 100), (v_meta ->> 'size')::bigint,
            left(coalesce(p_note, ''), 500), (select auth.uid()));
  exception when others then raise exception 'invalid_file';
  end;
  update docs.documents set current_version = v_version, updated_at = now() where id = p_doc;
  perform pilot.audit(v_d.org_id, 'docs', 'version.add', 'document', p_doc::text, jsonb_build_object('version', v_version));
  return v_version;
end;
$$;

create function docs.document_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_d docs.documents := docs.load(p_id, false);
begin
  return to_jsonb(v_d) || jsonb_build_object(
    'can_edit', docs.can_edit(v_d),
    'can_delete', (v_d.created_by = (select auth.uid()) or pilot.has_role(v_d.org_id, 'admin'))
                  and (v_d.retention_until is null or v_d.retention_until < current_date),
    'author', coalesce(pilot.user_label(v_d.created_by), ''),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('version', v.version, 'storage_path', v.storage_path,
                   'file_name', v.file_name, 'mime', v.mime, 'size_bytes', v.size_bytes, 'note', v.note, 'at', v.at,
                   'by', coalesce(pilot.user_label(v.uploaded_by), ''))
                   order by v.version desc) from docs.versions v where v.document_id = p_id), '[]'::jsonb),
    'shares', case when docs.can_edit(v_d) then coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'expires_at', s.expires_at,
                   'downloads', s.downloads, 'max_downloads', s.max_downloads, 'revoked', s.revoked_at is not null,
                   'created_at', s.created_at) order by s.created_at desc) from docs.shares s where s.document_id = p_id), '[]'::jsonb)
                   else '[]'::jsonb end,
    'history', coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'action', a.action, 'by', coalesce(pilot.user_label(a.user_id), ''))
                   order by a.id desc) from pilot.audit_log a
                  where a.org_id = v_d.org_id and a.app = 'docs' and a.entity = 'document' and a.entity_id = p_id::text), '[]'::jsonb));
end;
$$;

-- Recherche : texte (titre, description, étiquettes, nom de fichier), dossier,
-- rattachement, étiquette, type de fichier, archivés ou non.
create function docs.search(p_org uuid, p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := lower(btrim(coalesce(p ->> 'q', '')));
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(x order by (x ->> 'updated_at') desc) from (
    select jsonb_build_object('id', d.id, 'title', d.title, 'folder_id', d.folder_id, 'tags', d.tags,
             'visibility', d.visibility, 'entity_kind', d.entity_kind, 'entity_id', d.entity_id,
             'current_version', d.current_version, 'updated_at', d.updated_at, 'archived', d.archived_at is not null,
             'retention_until', d.retention_until,
             'file_name', (select v.file_name from docs.versions v where v.document_id = d.id and v.version = d.current_version),
             'mime', (select v.mime from docs.versions v where v.document_id = d.id and v.version = d.current_version),
             'size_bytes', (select v.size_bytes from docs.versions v where v.document_id = d.id and v.version = d.current_version)) x
      from docs.documents d
     where d.org_id = p_org and docs.can_read(d)
       and (coalesce((p ->> 'archived')::boolean, false) = (d.archived_at is not null))
       and (nullif(p ->> 'folder_id', '') is null or d.folder_id::text = p ->> 'folder_id')
       and (nullif(p ->> 'entity_kind', '') is null or d.entity_kind = p ->> 'entity_kind')
       and (nullif(p ->> 'entity_id', '') is null or d.entity_id = p ->> 'entity_id')
       and (nullif(p ->> 'tag', '') is null or lower(p ->> 'tag') = any (d.tags))
       and (nullif(p ->> 'mime', '') is null or exists (select 1 from docs.versions v where v.document_id = d.id
              and v.version = d.current_version and v.mime like (p ->> 'mime') || '%'))
       and (v_q = '' or lower(d.title) like '%' || v_q || '%' or lower(d.description) like '%' || v_q || '%'
            or v_q = any (d.tags) or exists (select 1 from docs.versions v where v.document_id = d.id
              and lower(v.file_name) like '%' || v_q || '%'))
     limit 300) s), '[]'::jsonb);
end;
$$;

create function docs.set_archived(p_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d docs.documents := docs.load(p_id, true);
begin
  update docs.documents set archived_at = case when p_archived then now() end, updated_at = now() where id = p_id;
  update docs.shares set revoked_at = now() where document_id = p_id and revoked_at is null and p_archived;
  perform pilot.audit(v_d.org_id, 'docs', case when p_archived then 'document.archive' else 'document.unarchive' end,
                      'document', p_id::text);
end;
$$;

-- Suppression définitive : renvoie les chemins à retirer du stockage.
create function docs.delete_document(p_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d docs.documents := docs.load(p_id, false);
  v_paths text[];
begin
  if not (v_d.created_by = (select auth.uid()) or pilot.has_role(v_d.org_id, 'admin')) then raise exception 'forbidden'; end if;
  if v_d.retention_until is not null and v_d.retention_until >= current_date then raise exception 'retention'; end if;
  select coalesce(array_agg(storage_path), '{}') into v_paths from docs.versions where document_id = p_id;
  delete from docs.documents where id = p_id;
  perform pilot.audit(v_d.org_id, 'docs', 'document.delete', 'document', p_id::text, jsonb_build_object('title', v_d.title));
  return v_paths;
end;
$$;

-- ── 5. Partage par lien ──────────────────────────────────────────────────
-- Lien de lecture signé de la version courante, fourni par l'application.
create function docs.valid_file_url(p_url text, p_path text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  with expected as (
    select 'https://ekhcgjbleslgkwxkplxu.supabase.co/storage/v1/object/sign/docs-files/' || coalesce(p_path, '') || '?token=' as prefix
  )
  select docs.path_document(p_path) is not null and starts_with(coalesce(p_url, ''), prefix)
         and substr(p_url, char_length(prefix) + 1) ~ '^[A-Za-z0-9._-]+$'
    from expected;
$$;

create function docs.create_share(p_doc uuid, p_url text, p_expires timestamptz, p_max int)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d docs.documents := docs.load(p_doc, true);
  v_path text;
  v_token text := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
begin
  if v_d.visibility = 'private' and not pilot.has_role(v_d.org_id, 'admin') then raise exception 'forbidden'; end if;
  if v_d.archived_at is not null then raise exception 'archived'; end if;
  select storage_path into v_path from docs.versions where document_id = p_doc and version = v_d.current_version;
  if v_path is null or not docs.valid_file_url(p_url, v_path) then raise exception 'invalid_url'; end if;
  if p_expires is null or p_expires <= now() or p_expires > now() + interval '30 days' then raise exception 'invalid_expiry'; end if;
  insert into docs.shares (document_id, token_hash, file_url, expires_at, max_downloads, created_by)
  values (p_doc, extensions.digest(v_token, 'sha256'), p_url, p_expires, p_max, (select auth.uid()));
  perform pilot.audit(v_d.org_id, 'docs', 'share.create', 'document', p_doc::text,
                      jsonb_build_object('expires_at', p_expires, 'max_downloads', p_max));
  return v_token;
end;
$$;

create function docs.revoke_share(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc uuid;
  v_d docs.documents;
begin
  select document_id into v_doc from docs.shares where id = p_id;
  if v_doc is null then raise exception 'not_found'; end if;
  v_d := docs.load(v_doc, true);
  update docs.shares set revoked_at = now() where id = p_id and revoked_at is null;
  perform pilot.audit(v_d.org_id, 'docs', 'share.revoke', 'document', v_doc::text);
end;
$$;

-- Ouverture publique d'un lien : compte le téléchargement, renvoie l'adresse du fichier.
create function docs.token_open(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s docs.shares;
  v_d docs.documents;
  v_v docs.versions;
begin
  select * into v_s from docs.shares where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') for update;
  if v_s.id is null or v_s.revoked_at is not null or v_s.expires_at <= now()
     or (v_s.max_downloads is not null and v_s.downloads >= v_s.max_downloads) then
    raise exception 'invalid_link';
  end if;
  select * into v_d from docs.documents where id = v_s.document_id;
  if v_d.archived_at is not null then raise exception 'invalid_link'; end if;
  select * into v_v from docs.versions where document_id = v_d.id and version = v_d.current_version;
  update docs.shares set downloads = downloads + 1 where id = v_s.id;
  return jsonb_build_object('title', v_d.title, 'file_name', v_v.file_name, 'mime', v_v.mime, 'size_bytes', v_v.size_bytes,
                            'url', v_s.file_url, 'expires_at', v_s.expires_at);
end;
$$;

-- ── 6. Ra Sign → Ra Docs ─────────────────────────────────────────────────
create function docs.my_signed_requests(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'file_name', r.file_name,
      'file_path', r.file_path, 'signer_name', r.signer_name, 'signed_at', r.signed_at,
      'imported', exists (select 1 from docs.documents d where d.org_id = p_org and d.entity_kind = 'signature'
                            and d.entity_id = r.id::text)) order by r.signed_at desc)
    from sign.requests r where r.user_id = (select auth.uid()) and r.status = 'signed'), '[]'::jsonb);
end;
$$;

-- Compte de documents par rattachement, pour les autres apps (pièces jointes).
create function docs.count_for(p_org uuid, p_kind text, p_entity text)
returns int
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return (select count(*) from docs.documents d where d.org_id = p_org and d.entity_kind = p_kind
             and d.entity_id = p_entity and d.archived_at is null and docs.can_read(d));
end;
$$;

create function docs.stats(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return jsonb_build_object(
    'documents', (select count(*) from docs.documents where org_id = p_org and archived_at is null),
    'archived', (select count(*) from docs.documents where org_id = p_org and archived_at is not null),
    'size_bytes', (select coalesce(sum(v.size_bytes), 0) from docs.versions v join docs.documents d on d.id = v.document_id
                    where d.org_id = p_org),
    'active_shares', (select count(*) from docs.shares s join docs.documents d on d.id = s.document_id
                       where d.org_id = p_org and s.revoked_at is null and s.expires_at > now()),
    'retention_ending', (select count(*) from docs.documents where org_id = p_org
                          and retention_until between current_date and current_date + 30));
end;
$$;

-- ── 7. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema docs from public, anon, authenticated;
grant execute on function docs.can_read(docs.documents), docs.can_read_path(text), docs.can_write_path(text),
  docs.can_delete_path(text), docs.path_document(text) to authenticated;
grant execute on function docs.token_open(text) to anon, authenticated;
grant execute on function
  docs.save_folder(uuid, uuid, uuid, text), docs.delete_folder(uuid), docs.folders_list(uuid),
  docs.save_document(uuid, uuid, jsonb), docs.add_version(uuid, text, text, text), docs.document_get(uuid),
  docs.search(uuid, jsonb), docs.set_archived(uuid, boolean), docs.delete_document(uuid),
  docs.create_share(uuid, text, timestamptz, int), docs.revoke_share(uuid), docs.my_signed_requests(uuid),
  docs.count_for(uuid, text, text), docs.stats(uuid)
to authenticated;
