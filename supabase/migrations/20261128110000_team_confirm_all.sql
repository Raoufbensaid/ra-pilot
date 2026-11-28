-- Confirmation globale de réception (Team, section 8.7).
--
-- Un invité créancier (sans compte) reçoit un seul e-mail et un seul lien par
-- bilan, avec le total attendu et le détail par personne. Sur la page du lien,
-- il confirme tout d'un coup (« Je confirme avoir reçu la totalité de mon
-- argent ») ou personne par personne, même en partie. Tant qu'il reste quelque
-- chose à recevoir, un nouveau lien part pour le reste.
--
-- Les anciens liens par remboursement (confirm_repayment) déjà envoyés restent
-- valables ; on n'en crée plus.

-- ── 1. Nouveau type de lien et d'e-mail ──────────────────────────────────
alter table budget.action_tokens drop constraint action_tokens_kind_check;
alter table budget.action_tokens add constraint action_tokens_kind_check check (kind in (
  'approve_expense', 'accept_invitation', 'approve_settlement', 'confirm_repayment',
  'confirm_receipts'));

alter table budget.email_outbox drop constraint email_outbox_kind_check;
alter table budget.email_outbox add constraint email_outbox_kind_check check (kind in (
  'team_invitation', 'approve_expense', 'approval_requested', 'approve_settlement',
  'settlement_requested', 'repayment_due', 'confirm_repayment', 'repayment_declared',
  'confirm_receipts'));

-- ── 2. Envoi du lien unique ──────────────────────────────────────────────
-- Remplace les liens ouverts de ce créancier par un seul lien pour ce qui
-- reste à recevoir sur le bilan. Pendant une confirmation par lien
-- (ra.receipts_batch), l'envoi attend la fin pour partir une seule fois.
create function budget.queue_receipts_link(p_settlement uuid, p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m budget.team_members;
  v_team budget.teams;
  v_remaining bigint;
  v_token text;
begin
  if coalesce(current_setting('ra.receipts_batch', true), '') = 'on' then
    return;
  end if;
  select * into v_m from budget.team_members m where m.id = p_member;
  if v_m.id is null or v_m.role <> 'guest' or v_m.email is null or v_m.status <> 'active' then
    return;
  end if;
  perform budget.revoke_action_tokens('confirm_receipts', p_settlement, p_member);
  perform budget.revoke_action_tokens('confirm_repayment', null, p_member);

  select * into v_team from budget.teams t where t.id = v_m.team_id;
  select coalesce(sum(r.amount_cents - r.confirmed_cents), 0) into v_remaining
    from budget.repayments r
   where r.settlement_id = p_settlement and r.to_member = p_member;
  if v_team.status <> 'settling' or v_remaining <= 0
     or (select s.status from budget.team_settlements s where s.id = p_settlement)
        is distinct from 'approved' then
    return;
  end if;
  if not budget.email_allowed(v_m.email, 'confirm_receipts', v_team.id) then
    return;
  end if;

  v_token := budget.issue_action_token('confirm_receipts', v_team.id, p_member, null,
                                       p_settlement, null, v_m.email);
  perform budget.queue_email(v_m.email, 'confirm_receipts', v_team.id, jsonb_build_object(
    'token', v_token,
    'team_name', v_team.name,
    'name', v_m.display_name,
    'total_remaining_cents', v_remaining,
    'lines', (select jsonb_agg(jsonb_build_object(
                'from_name', budget.member_name(r.from_member),
                'amount_cents', r.amount_cents,
                'declared_cents', r.declared_cents,
                'remaining_cents', r.amount_cents - r.confirmed_cents) order by r.position)
                from budget.repayments r
               where r.settlement_id = p_settlement and r.to_member = p_member
                 and r.confirmed_cents < r.amount_cents)));
end;
$$;

-- Tous les créanciers invités d'un bilan validé : un e-mail chacun.
create function budget.queue_settlement_receipts(p_settlement uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid;
begin
  for v_member in
    select r.to_member from budget.repayments r
     where r.settlement_id = p_settlement
     group by r.to_member
     order by min(r.position)
  loop
    perform budget.queue_receipts_link(p_settlement, v_member);
  end loop;
end;
$$;

-- Les appels existants (déclaration, confirmation, renvoi d'un ancien lien)
-- passent désormais par le lien unique.
create or replace function budget.queue_repayment_link(p_repayment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r budget.repayments;
begin
  select * into v_r from budget.repayments r where r.id = p_repayment;
  if v_r.id is not null then
    perform budget.queue_receipts_link(v_r.settlement_id, v_r.to_member);
  end if;
end;
$$;

-- À la validation du bilan : un seul e-mail par créancier, après la boucle
-- des remboursements (au lieu d'un lien par remboursement).
do $$
declare
  v_def text := pg_get_functiondef('budget.audit_logs_settlement()'::regprocedure);
  v_new text := regexp_replace(v_def,
    'perform budget\.queue_repayment_link\(v_r\.id\);\s*end loop;',
    E'end loop;\n    perform budget.queue_settlement_receipts(new.target_id);');
begin
  if v_new = v_def then
    raise exception 'audit_logs_settlement : boucle de validation introuvable';
  end if;
  execute v_new;
end $$;

-- ── 3. État, lecture et action du lien ───────────────────────────────────
create or replace function budget.action_token_state(p_token budget.action_tokens)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_expense budget.expenses;
  v_member budget.team_members;
  v_inv budget.team_invitations;
  v_set budget.team_settlements;
  v_r budget.repayments;
begin
  if p_token.used_at is not null then
    return 'used';
  end if;
  if p_token.revoked_at is not null then
    return 'revoked';
  end if;
  select * into v_member from budget.team_members m where m.id = p_token.member_id;

  if p_token.kind = 'approve_expense' then
    select * into v_expense from budget.expenses e where e.id = p_token.target_id;
    if v_expense.id is null or v_member.id is null or v_expense.status = 'cancelled'
       or v_member.status <> 'active' or v_member.email is distinct from p_token.email
       or (select t.status from budget.teams t where t.id = p_token.team_id) <> 'active'
       or not budget.is_expense_approver(v_expense.id, v_member.id) then
      return 'closed';
    end if;
    if p_token.expires_at <= now() then
      return 'expired';
    end if;
    if v_expense.version <> p_token.target_version then
      return 'stale';
    end if;
    return 'open';

  elsif p_token.kind = 'accept_invitation' then
    select * into v_inv from budget.team_invitations i where i.id = p_token.invitation_id;
    if v_inv.id is null or v_inv.accepted_at is not null or v_inv.declined_at is not null
       or v_inv.cancelled_at is not null then
      return 'closed';
    end if;

  elsif p_token.kind = 'approve_settlement' then
    select * into v_set from budget.team_settlements s where s.id = p_token.target_id;
    if v_set.id is null or v_member.id is null or v_set.status <> 'pending'
       or v_member.status <> 'active' or v_member.email is distinct from p_token.email
       or not exists (select 1 from budget.settlement_balances b
                      where b.settlement_id = v_set.id and b.member_id = v_member.id and b.must_approve)
       or exists (select 1 from budget.settlement_approvals a
                  where a.settlement_id = v_set.id and a.member_id = v_member.id) then
      return 'closed';
    end if;

  elsif p_token.kind = 'confirm_repayment' then
    select * into v_r from budget.repayments r where r.id = p_token.target_id;
    if v_r.id is null or v_member.id is null or v_r.to_member <> v_member.id
       or v_member.status <> 'active' or v_member.email is distinct from p_token.email
       or v_r.confirmed_cents >= v_r.amount_cents
       or (select t.status from budget.teams t where t.id = v_r.team_id) <> 'settling' then
      return 'closed';
    end if;

  elsif p_token.kind = 'confirm_receipts' then
    if v_member.id is null or v_member.status <> 'active'
       or v_member.email is distinct from p_token.email
       or (select t.status from budget.teams t where t.id = p_token.team_id) <> 'settling'
       or (select s.status from budget.team_settlements s where s.id = p_token.target_id)
          is distinct from 'approved'
       or not exists (select 1 from budget.repayments r
                      where r.settlement_id = p_token.target_id and r.to_member = v_member.id
                        and r.confirmed_cents < r.amount_cents) then
      return 'closed';
    end if;

  else
    return 'closed';
  end if;

  if p_token.expires_at <= now() then
    return 'expired';
  end if;
  return 'open';
end;
$$;

create or replace function budget.token_view(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tok budget.action_tokens;
  v_state text;
  v_expense budget.expenses;
  v_set budget.team_settlements;
  v_r budget.repayments;
  v_base jsonb;
begin
  select * into v_tok from budget.action_tokens t where t.token_hash = budget.hash_token(p_token);
  if not found then
    return jsonb_build_object('state', 'invalid');
  end if;
  v_state := budget.action_token_state(v_tok);
  if v_state in ('revoked', 'closed') then
    return jsonb_build_object('state', v_state, 'kind', v_tok.kind);
  end if;
  v_base := jsonb_build_object('state', v_state, 'kind', v_tok.kind,
    'team_name', (select t.name from budget.teams t where t.id = v_tok.team_id));

  if v_tok.kind = 'accept_invitation' then
    return v_base || jsonb_build_object(
      'email', budget.mask_email(v_tok.email),
      'inviter', (select m.display_name from budget.team_invitations i
                  join budget.team_members m on m.team_id = i.team_id and m.user_id = i.invited_by
                  where i.id = v_tok.invitation_id));
  end if;

  v_base := v_base || jsonb_build_object('member_name', budget.member_name(v_tok.member_id));
  if v_state <> 'open' then
    return v_base;
  end if;

  if v_tok.kind = 'approve_settlement' then
    select * into v_set from budget.team_settlements s where s.id = v_tok.target_id;
    return v_base || jsonb_build_object('settlement', jsonb_build_object(
      'total_cents', v_set.total_cents,
      'expense_count', jsonb_array_length(v_set.expenses),
      'my_balance_cents', (select b.balance_cents from budget.settlement_balances b
                           where b.settlement_id = v_set.id and b.member_id = v_tok.member_id),
      'balances', coalesce((select jsonb_agg(jsonb_build_object(
                    'name', m.display_name, 'paid_cents', b.paid_cents, 'share_cents', b.share_cents,
                    'balance_cents', b.balance_cents, 'is_me', b.member_id = v_tok.member_id)
                    order by b.position)
                  from budget.settlement_balances b join budget.team_members m on m.id = b.member_id
                  where b.settlement_id = v_set.id), '[]'::jsonb),
      'transfers', coalesce((select jsonb_agg(jsonb_build_object(
                    'from', budget.member_name(r.from_member), 'to', budget.member_name(r.to_member),
                    'amount_cents', r.amount_cents,
                    'involves_me', v_tok.member_id in (r.from_member, r.to_member))
                    order by r.position)
                  from budget.repayments r where r.settlement_id = v_set.id), '[]'::jsonb)));
  end if;

  if v_tok.kind = 'confirm_receipts' then
    return v_base || jsonb_build_object('receipts', (
      select jsonb_build_object(
        'total_remaining_cents', coalesce(sum(r.amount_cents - r.confirmed_cents), 0),
        'lines', coalesce(jsonb_agg(jsonb_build_object(
                   'repayment_id', r.id,
                   'from_name', budget.member_name(r.from_member),
                   'amount_cents', r.amount_cents,
                   'declared_cents', r.declared_cents,
                   'confirmed_cents', r.confirmed_cents,
                   'remaining_cents', r.amount_cents - r.confirmed_cents) order by r.position),
                 '[]'::jsonb))
        from budget.repayments r
       where r.settlement_id = v_tok.target_id and r.to_member = v_tok.member_id));
  end if;

  if v_tok.kind = 'confirm_repayment' then
    select * into v_r from budget.repayments r where r.id = v_tok.target_id;
    return v_base || jsonb_build_object('repayment', jsonb_build_object(
      'from_name', budget.member_name(v_r.from_member),
      'amount_cents', v_r.amount_cents,
      'declared_cents', v_r.declared_cents,
      'confirmed_cents', v_r.confirmed_cents,
      'remaining_cents', v_r.amount_cents - v_r.confirmed_cents));
  end if;

  select * into v_expense from budget.expenses e where e.id = v_tok.target_id;
  return v_base || jsonb_build_object('expense', jsonb_build_object(
    'title', v_expense.title,
    'spent_on', v_expense.spent_on,
    'total_cents', v_expense.total_cents,
    'category_id', v_expense.category_id,
    'split_mode', v_expense.split_mode,
    'status', v_expense.status,
    'payer', budget.member_name(v_expense.paid_by),
    'i_paid', v_expense.paid_by = v_tok.member_id,
    'entered_by', budget.member_name(v_expense.entered_by),
    'my_share_cents', coalesce((select b.share_cents from budget.expense_beneficiaries b
                                where b.expense_id = v_expense.id and b.member_id = v_tok.member_id), 0),
    'beneficiaries', coalesce((select jsonb_agg(jsonb_build_object(
                                  'name', m.display_name, 'share_cents', b.share_cents,
                                  'is_me', b.member_id = v_tok.member_id) order by b.position)
                               from budget.expense_beneficiaries b
                               join budget.team_members m on m.id = b.member_id
                               where b.expense_id = v_expense.id), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                          'label', i.label, 'quantity', i.quantity, 'total_cents', i.total_cents)
                          order by i.position)
                       from budget.receipt_items i where i.expense_id = v_expense.id), '[]'::jsonb)));
end;
$$;

-- token_act gagne p_amounts (montants par remboursement) : nouvelle signature.
drop function budget.token_act(text, text, text, text, bigint);
create function budget.token_act(
  p_token text,
  p_action text,
  p_kind text default null,
  p_reason text default null,
  p_amount bigint default null,
  p_amounts jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tok budget.action_tokens;
  v_state text;
  v_r budget.repayments;
  v_line record;
  v_amount numeric;
  v_count integer := 0;
begin
  if p_action is null or p_action not in ('approve', 'dispute', 'confirm', 'confirm_all') then
    raise exception 'invalid_action';
  end if;
  select * into v_tok from budget.action_tokens t
   where t.token_hash = budget.hash_token(p_token) for update;
  if not found or v_tok.kind = 'accept_invitation' then
    raise exception 'link_invalid';
  end if;
  v_state := budget.action_token_state(v_tok);
  if v_state <> 'open' then
    raise exception 'link_%', v_state;
  end if;
  if v_tok.kind = 'confirm_receipts' then
    if p_action not in ('confirm', 'confirm_all') then
      raise exception 'invalid_action';
    end if;
  elsif (v_tok.kind = 'confirm_repayment') <> (p_action = 'confirm') then
    raise exception 'invalid_action';
  end if;

  perform set_config('ra.link_member', v_tok.member_id::text, true);
  if v_tok.kind = 'approve_expense' then
    if p_action = 'approve' then
      perform budget.record_approval(v_tok.target_id, v_tok.target_version, v_tok.member_id,
                                     'approved', 'email');
    else
      perform budget.record_dispute(v_tok.target_id, v_tok.target_version, v_tok.member_id,
                                    p_kind, p_reason, 'email');
    end if;
  elsif v_tok.kind = 'approve_settlement' then
    perform budget.record_settlement_decision(v_tok.target_id, v_tok.member_id,
      case when p_action = 'approve' then 'approved' else 'refused' end, p_reason, 'email');
  elsif v_tok.kind = 'confirm_repayment' then
    perform budget.record_repayment_confirmation(v_tok.target_id, p_amount, 'email');
  else
    -- Lien unique : on enregistre tout, puis un seul nouveau lien part pour le reste.
    perform set_config('ra.receipts_batch', 'on', true);
    if p_action = 'confirm_all' then
      for v_r in
        select * from budget.repayments r
         where r.settlement_id = v_tok.target_id and r.to_member = v_tok.member_id
           and r.confirmed_cents < r.amount_cents
         order by r.position
      loop
        perform budget.record_repayment_confirmation(v_r.id, v_r.amount_cents - v_r.confirmed_cents, 'email');
        v_count := v_count + 1;
      end loop;
    else
      if p_amounts is null or jsonb_typeof(p_amounts) <> 'object' then
        raise exception 'invalid_amount';
      end if;
      for v_line in select key, value from jsonb_each(p_amounts) loop
        if not budget.is_uuid(v_line.key) or jsonb_typeof(v_line.value) <> 'number' then
          raise exception 'invalid_amount';
        end if;
        if not exists (select 1 from budget.repayments r
                       where r.id = v_line.key::uuid and r.settlement_id = v_tok.target_id
                         and r.to_member = v_tok.member_id) then
          raise exception 'invalid_amount';
        end if;
        v_amount := (v_line.value #>> '{}')::numeric;
        if v_amount <> trunc(v_amount) or v_amount < 0 or v_amount > 1000000000 then
          raise exception 'invalid_amount';
        end if;
        -- Une ligne laissée à zéro ne change rien.
        if v_amount > 0 then
          perform budget.record_repayment_confirmation(v_line.key::uuid, v_amount::bigint, 'email');
          v_count := v_count + 1;
        end if;
      end loop;
    end if;
    if v_count = 0 then
      raise exception 'invalid_amount';
    end if;
    perform set_config('ra.receipts_batch', '', true);
    perform budget.queue_receipts_link(v_tok.target_id, v_tok.member_id);
  end if;
  perform set_config('ra.link_member', '', true);

  update budget.action_tokens set used_at = now() where id = v_tok.id;
  return jsonb_build_object('state', 'done');
end;
$$;

-- Renvoi d'un lien expiré : le lien unique est renvoyé pour ce qui reste.
do $$
declare
  v_def text := pg_get_functiondef('budget.token_resend(text)'::regprocedure);
  v_new text := regexp_replace(v_def,
    'elsif v_tok\.kind = ''confirm_repayment'' then',
    E'elsif v_tok.kind = ''confirm_receipts'' then\n    perform budget.queue_receipts_link(v_tok.target_id, v_tok.member_id);\n  elsif v_tok.kind = ''confirm_repayment'' then');
begin
  if v_new = v_def then
    raise exception 'token_resend : branche confirm_repayment introuvable';
  end if;
  execute v_new;
end $$;

-- ── 4. Droits ────────────────────────────────────────────────────────────
-- Les aides internes restent fermées (fermées d'office depuis Ra Pilot) ;
-- seul le lien s'ouvre, avec ou sans compte.
revoke execute on function
  budget.queue_receipts_link(uuid, uuid),
  budget.queue_settlement_receipts(uuid),
  budget.token_act(text, text, text, text, bigint, jsonb)
from public, anon, authenticated;
grant execute on function budget.token_act(text, text, text, text, bigint, jsonb)
  to anon, authenticated;
