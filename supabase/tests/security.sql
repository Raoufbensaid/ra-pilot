-- Garde-fou : qui peut appeler quelles fonctions SECURITY DEFINER, espace par
-- espace (public, pilot, budget, crm, devis, sign).
-- - Sans compte (anon) : seulement les pages des liens e-mail de Ra Budget.
-- - Connecté (authenticated) : les actions des comptes et les aides des règles
--   d'accès ; jamais les fonctions internes (déclencheurs, envoi, calculs).
-- Toute nouvelle fonction ouverte fait échouer ce test : il faut l'ajouter ici
-- en connaissance de cause.
-- Lancer : pnpm exec supabase db query --remote --yes -f supabase/tests/security.sql
begin;

create function pg_temp.opened(p_role text, p_schema text) returns text language sql as $$
  select coalesce(string_agg(distinct p.proname, ',' order by p.proname), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = p_schema and p.prosecdef
     and has_function_privilege(p_role, p.oid, 'execute');
$$;

create function pg_temp.expect(p_label text, p_got text, p_expected text[]) returns void
language plpgsql as $$
declare
  v_expected text := coalesce((select string_agg(x, ',' order by x) from unnest(p_expected) x), '');
begin
  if p_got is distinct from v_expected then
    raise exception '% : % (attendu : %)', p_label, p_got, v_expected;
  end if;
end $$;

-- Espaces des nouvelles apps : chaque app ajoute sa ligne ci-dessous quand
-- elle ouvre des fonctions ; les autres doivent rester fermés.
create function pg_temp.new_schemas_without_functions() returns text[] language sql as $$
  select array(select x from unnest(array['timeclock', 'expense', 'stock', 'project', 'support',
                 'planning', 'rh', 'achats', 'docs', 'flow']) x
               where x <> all (string_to_array(current_setting('t.covered', true), ',')));
$$;
select set_config('t.covered', 'timeclock,planning,rh,expense,stock,achats,docs,project,support,flow', false);
select pg_temp.expect('anon peut appeler dans flow', pg_temp.opened('anon', 'flow'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans flow', pg_temp.opened('authenticated', 'flow'),
  array[
    'approvals_list', 'decide', 'delete_workflow', 'run_get', 'run_now', 'runs_list', 'save_workflow', 'set_active',
    'stats', 'tick', 'workflows_list']);
select pg_temp.expect('anon peut appeler dans support', pg_temp.opened('anon', 'support'),
  array['public_form', 'public_rate', 'public_reply', 'public_ticket', 'submit_public']);
select pg_temp.expect('authenticated peut appeler dans support', pg_temp.opened('authenticated', 'support'),
  array[
    'articles_list', 'create_ticket', 'crm_match', 'delete_article', 'delete_macro', 'delete_rule', 'get_settings',
    'macros_list', 'new_link', 'public_form', 'public_rate', 'public_reply', 'public_ticket', 'reply', 'rotate_key',
    'rules_list', 'save_article', 'save_macro', 'save_rule', 'save_settings', 'stats', 'submit_public', 'tickets_list',
    'ticket_get', 'to_crm', 'update_ticket']);
select pg_temp.expect('anon peut appeler dans project', pg_temp.opened('anon', 'project'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans project', pg_temp.opened('authenticated', 'project'),
  array[
    'add_comment', 'add_cost', 'add_dependency', 'comments_of', 'delete_task', 'delete_time', 'from_deal',
    'log_time', 'move_task', 'my_tasks', 'my_won_deals', 'project_get', 'projects_list', 'remove_dependency',
    'save_project', 'save_task', 'stats', 'utilization']);
select pg_temp.expect('anon peut appeler dans docs', pg_temp.opened('anon', 'docs'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans docs', pg_temp.opened('authenticated', 'docs'),
  array[
    'add_version', 'can_delete_path', 'can_read', 'can_read_path', 'can_write_path', 'count_for',
    'create_share', 'delete_document', 'delete_folder', 'document_get', 'folders_list', 'my_signed_requests',
    'revoke_share', 'save_document', 'save_folder', 'search', 'set_archived', 'stats']);
select pg_temp.expect('anon peut appeler dans achats', pg_temp.opened('anon', 'achats'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans achats', pg_temp.opened('authenticated', 'achats'),
  array[
    'archive_supplier', 'cancel_request', 'choose_offer', 'create_order', 'decide_request', 'invoices_list',
    'my_accepted_quotes', 'order_get', 'orders_list', 'receive', 'reorder_suggestions', 'request_from_quote',
    'request_get', 'requests_list', 'save_budget', 'save_invoice', 'save_offer', 'save_request', 'save_settings',
    'save_supplier', 'set_invoice_status', 'set_order_status', 'stats', 'submit_request', 'suppliers_list']);
select pg_temp.expect('anon peut appeler dans stock', pg_temp.opened('anon', 'stock'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans stock', pg_temp.opened('authenticated', 'stock'),
  array[
    'archive_product', 'catalog', 'close_inventory', 'consume_quote', 'count_line', 'dashboard', 'find_code',
    'inventories_list', 'inventory_get', 'move', 'movements_list', 'my_accepted_quotes', 'save_product',
    'save_warehouse', 'start_inventory', 'warehouses_list']);
select pg_temp.expect('anon peut appeler dans expense', pg_temp.opened('anon', 'expense'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans expense', pg_temp.opened('authenticated', 'expense'),
  array[
    'accounting', 'decide_report', 'delete_item', 'delete_report', 'get_settings', 'mark_paid',
    'my_reimbursements', 'receipt_in_use', 'report_get', 'reports_list', 'save_item', 'save_report', 'save_settings',
    'stats', 'submit_report']);
select pg_temp.expect('anon peut appeler dans rh', pg_temp.opened('anon', 'rh'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans rh', pg_temp.opened('authenticated', 'rh'),
  array[
    'add_task', 'balances', 'cancel_leave', 'contracts_of', 'dashboard', 'decide_leave', 'employee_get',
    'employees_list', 'history', 'leave_list', 'my_employee', 'request_leave', 'reviews_of', 'save_balance',
    'save_contract', 'save_employee', 'save_review', 'save_skills', 'save_training', 'set_departure',
    'skills_of', 'tasks_of', 'toggle_task', 'trainings_of']);
select pg_temp.expect('anon peut appeler dans planning', pg_temp.opened('anon', 'planning'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans planning', pg_temp.opened('authenticated', 'planning'),
  array[
    'cancel_swap', 'copy_week', 'decide_swap', 'delete_shift', 'delete_unavailability', 'publish',
    'request_swap', 'respond_swap', 'save_shift', 'save_unavailability', 'shifts_between', 'swaps_list',
    'unavailabilities_between', 'vs_actual']);
select pg_temp.expect('anon peut appeler dans timeclock', pg_temp.opened('anon', 'timeclock'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans timeclock', pg_temp.opened('authenticated', 'timeclock'),
  array[
    'absences_between', 'add_punch', 'days', 'decide_week', 'delete_absence', 'delete_punch',
    'get_settings', 'my_state', 'pending_timesheets', 'period_totals', 'punch', 'punches_between',
    'save_absence', 'save_schedule', 'save_settings', 'schedule_of', 'submit_week', 'week']);

select pg_temp.expect('anon peut appeler dans budget', pg_temp.opened('anon', 'budget'),
  array['token_act', 'token_resend', 'token_view']);
select pg_temp.expect('authenticated peut appeler dans budget', pg_temp.opened('authenticated', 'budget'),
  array[
    'add_guest', 'approve_expense', 'approve_settlement', 'archive_team', 'cancel_expense',
    'cancel_invitation', 'confirm_repayment', 'create_expense', 'create_receipt', 'create_team',
    'declare_repayment', 'delete_team', 'discard_receipt', 'dispute_expense', 'dispute_settlement',
    'invite_member', 'is_team_active', 'is_team_invitee', 'is_team_member', 'is_team_owner',
    'leave_team', 'mark_notifications_read', 'my_confirmed_email', 'my_team_shares',
    'pilot_dashboard', 'pilot_summary', 'remove_member', 'request_settlement', 'respond_invitation', 'send_message',
    'token_act', 'token_resend', 'token_view', 'update_expense', 'update_guest', 'update_team']);
select pg_temp.expect('anon peut appeler dans devis', pg_temp.opened('anon', 'devis'),
  array['token_respond_quote', 'token_view_quote']);
select pg_temp.expect('authenticated peut appeler dans devis', pg_temp.opened('authenticated', 'devis'),
  array[
    'archive_client', 'delete_quote', 'duplicate_quote', 'pilot_dashboard', 'renew_link',
    'save_client', 'save_company', 'save_quote', 'send_quote', 'set_quote_status',
    'token_respond_quote', 'token_view_quote']);
select pg_temp.expect('anon peut appeler dans crm', pg_temp.opened('anon', 'crm'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans crm', pg_temp.opened('authenticated', 'crm'),
  array[
    'add_activity', 'archive_contact', 'delete_activity', 'delete_deal', 'delete_task',
    'pilot_dashboard', 'save_contact', 'save_deal', 'save_task', 'set_task_done']);
select pg_temp.expect('anon peut appeler dans sign', pg_temp.opened('anon', 'sign'),
  array['token_decline_request', 'token_sign_request', 'token_view_request']);
select pg_temp.expect('authenticated peut appeler dans sign', pg_temp.opened('authenticated', 'sign'),
  array[
    'cancel_request', 'create_request', 'delete_request', 'pilot_dashboard', 'renew_link',
    'token_decline_request', 'token_sign_request', 'token_view_request']);
select pg_temp.expect('anon peut appeler dans pilot', pg_temp.opened('anon', 'pilot'), array[]::text[]);
select pg_temp.expect('authenticated peut appeler dans pilot', pg_temp.opened('authenticated', 'pilot'),
  array[
    'accept_org_invitation', 'activate_app', 'analytics', 'create_org', 'delete_team', 'ensure_personal_org',
    'has_role', 'invite_to_org', 'is_member', 'my_apps', 'my_notifications', 'my_orgs',
    'org_audit', 'org_invitations_list', 'org_members', 'org_teams', 'read_notifications',
    'remove_member', 'rename_org', 'revoke_invitation', 'save_team', 'set_display_name', 'set_member']);
do $$
declare
  s text;
begin
  foreach s in array array['public'] || pg_temp.new_schemas_without_functions() loop
    perform pg_temp.expect('anon peut appeler dans ' || s, pg_temp.opened('anon', s), array[]::text[]);
    perform pg_temp.expect('authenticated peut appeler dans ' || s,
                           pg_temp.opened('authenticated', s), array[]::text[]);
  end loop;
end $$;

-- public ne contient plus de tables : chaque app a son espace.
do $$
declare
  v text;
begin
  select string_agg(c.relname, ',') into v
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r';
  if v is not null then
    raise exception 'tables restées dans public : %', v;
  end if;
end $$;

-- Toutes les tables des espaces des apps ont la RLS activée.
do $$
declare
  v text;
begin
  select string_agg(n.nspname || '.' || c.relname, ',') into v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'pilot', 'budget', 'crm', 'devis', 'sign', 'timeclock', 'expense',
                       'stock', 'project', 'support', 'planning', 'rh', 'achats', 'docs', 'flow')
     and c.relkind = 'r' and not c.relrowsecurity;
  if v is not null then
    raise exception 'tables sans RLS : %', v;
  end if;
end $$;

-- Une nouvelle table reçoit la RLS d'office, dans chaque espace.
create table crm.essai_rls (id int);
do $$ begin
  if not (select relrowsecurity from pg_class where oid = 'crm.essai_rls'::regclass) then
    raise exception 'la RLS ne s''active pas d''office dans crm';
  end if;
end $$;

-- Une nouvelle fonction n'est pas ouverte d'office.
create function sign.essai_droits() returns int language sql security definer set search_path = '' as 'select 1';
do $$ begin
  if has_function_privilege('authenticated', 'sign.essai_droits()', 'execute')
     or has_function_privilege('anon', 'sign.essai_droits()', 'execute') then
    raise exception 'une nouvelle fonction est ouverte d''office';
  end if;
end $$;

-- Le bucket des tickets reste privé.
do $$ begin
  if (select public from storage.buckets where id = 'receipts') then
    raise exception 'le bucket receipts doit rester privé';
  end if;
end $$;

select 'security : tous les tests passent' as resultat;
rollback;
