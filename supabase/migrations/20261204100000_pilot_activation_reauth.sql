-- Activer une nouvelle app demande une authentification récente (code reçu par
-- e-mail ou mot de passe, il y a moins de 10 minutes). La base le vérifie
-- elle-même : ni le portail ni l'ouverture directe d'une app ne peuvent la
-- contourner. Le portail lui-même et une app déjà activée restent permis.

-- Vrai si la dernière authentification du jeton date de moins de p_seconds.
-- « amr » liste les authentifications (méthode et heure) ; un simple
-- rafraîchissement du jeton ne les change pas.
create function pilot.recently_authenticated(p_seconds int)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select max((e ->> 'timestamp')::bigint)
       from jsonb_array_elements(
         case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr'
              else '[]'::jsonb end) e
      where (e ->> 'timestamp') ~ '^[0-9]+$')
      >= floor(extract(epoch from now())) - p_seconds,
    false);
$$;

revoke execute on function pilot.recently_authenticated(int) from public, anon, authenticated;

create or replace function pilot.activate_app(p_app text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'forbidden';
  end if;
  if not exists (select 1 from pilot.apps where id = p_app) then
    raise exception 'unknown_app';
  end if;
  if exists (select 1 from pilot.user_apps where user_id = v_user and app_id = p_app) then
    return;
  end if;
  if p_app <> 'pilot' and not pilot.recently_authenticated(600) then
    raise exception 'reauth_required';
  end if;
  insert into pilot.user_apps (user_id, app_id) values (v_user, p_app)
  on conflict do nothing;
end;
$$;
