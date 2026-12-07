-- PhishShield organisation onboarding migration
-- Apply this once in the Supabase SQL Editor after the original starter schema.
-- This migration is additive: it does not drop or recreate existing application tables.

create table if not exists public.organisation_invitations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  email text not null check (email = lower(btrim(email))),
  invitee_name text,
  role public.member_role not null check (role in ('admin', 'trainer', 'learner')),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz,
  check (accepted_at is null or revoked_at is null)
);

create index if not exists organisation_invitations_org_created_idx
  on public.organisation_invitations (organisation_id, created_at desc);
create index if not exists organisation_invitations_email_idx
  on public.organisation_invitations (email);

create table if not exists public.training_notice_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  notice_version text not null,
  acknowledged_at timestamptz not null default now(),
  unique (user_id, notice_version)
);

alter table public.organisation_invitations enable row level security;
alter table public.training_notice_acknowledgements enable row level security;

-- Invitation rows are only accessed through the checked SECURITY DEFINER functions below.
revoke all on public.organisation_invitations from anon, authenticated;
revoke all on public.training_notice_acknowledgements from anon, authenticated;
grant select on public.training_notice_acknowledgements to authenticated;

drop policy if exists "users read own training notice acknowledgements" on public.training_notice_acknowledgements;
create policy "users read own training notice acknowledgements"
  on public.training_notice_acknowledgements
  for select to authenticated
  using (user_id = auth.uid());

-- Allow organisation managers/trainers to see basic profile names for their own members.
drop policy if exists "organisation managers read member profiles" on public.profiles;
create policy "organisation managers read member profiles"
  on public.profiles
  for select to authenticated
  using (
    exists (
      select 1
      from public.memberships viewer
      join public.memberships target
        on target.organisation_id = viewer.organisation_id
      where viewer.user_id = auth.uid()
        and viewer.role in ('owner', 'admin', 'trainer')
        and target.user_id = profiles.id
    )
  );

create or replace function public.capture_phishshield_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  notice_version text;
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''))
  on conflict (id) do update
    set full_name = coalesce(public.profiles.full_name, excluded.full_name);

  if new.raw_user_meta_data ->> 'phishshield_notice_acknowledged' = 'true' then
    notice_version := nullif(new.raw_user_meta_data ->> 'phishshield_notice_version', '');
    if notice_version is not null then
      insert into public.training_notice_acknowledgements (user_id, notice_version)
      values (new.id, notice_version)
      on conflict (user_id, notice_version) do nothing;
    end if;
  end if;

  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'on_auth_user_created_phishshield'
      and tgrelid = 'auth.users'::regclass
  ) then
    create trigger on_auth_user_created_phishshield
      after insert on auth.users
      for each row execute function public.capture_phishshield_signup();
  end if;
end;
$$;

create or replace function public.create_organisation(org_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_org_id uuid;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'You must be signed in to create an organisation.';
  end if;
  if length(btrim(coalesce(org_name, ''))) < 2 or length(btrim(org_name)) > 120 then
    raise exception 'Organisation name must be between 2 and 120 characters.';
  end if;

  insert into public.organisations (name)
  values (btrim(org_name))
  returning id into new_org_id;

  insert into public.memberships (organisation_id, user_id, role)
  values (new_org_id, current_user_id, 'owner')
  on conflict (organisation_id, user_id) do nothing;

  return new_org_id;
end;
$$;

create or replace function public.create_org_invitation(
  target_org uuid,
  invite_email text,
  invite_role public.member_role,
  invite_name text,
  token_digest text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  current_role public.member_role;
  new_invitation_id uuid;
  normalized_email text := lower(btrim(coalesce(invite_email, '')));
begin
  if current_user_id is null then
    raise exception 'You must be signed in to invite people.';
  end if;
  if normalized_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}$' then
    raise exception 'Enter a valid email address.';
  end if;
  if invite_role not in ('admin', 'trainer', 'learner') then
    raise exception 'That role cannot be assigned through an invitation.';
  end if;
  if token_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid invitation token.';
  end if;

  select role into current_role
  from public.memberships
  where organisation_id = target_org and user_id = current_user_id;

  if current_role is null then
    raise exception 'You are not a member of this organisation.';
  end if;
  if current_role = 'trainer' and invite_role <> 'learner' then
    raise exception 'Trainers can invite learners only.';
  end if;
  if current_role not in ('owner', 'admin', 'trainer') then
    raise exception 'You do not have permission to invite people.';
  end if;

  if exists (
    select 1
    from auth.users u
    join public.memberships m on m.user_id = u.id
    where lower(u.email) = normalized_email
      and m.organisation_id = target_org
  ) then
    raise exception 'This email already belongs to the organisation.';
  end if;

  if (
    select count(*)
    from public.organisation_invitations
    where created_by = current_user_id
      and created_at > now() - interval '24 hours'
  ) >= 50 then
    raise exception 'Daily invitation limit reached. Try again tomorrow.';
  end if;

  insert into public.organisation_invitations
    (organisation_id, email, invitee_name, role, token_hash, created_by)
  values
    (target_org, normalized_email, nullif(btrim(invite_name), ''), invite_role, token_digest, current_user_id)
  returning id into new_invitation_id;

  return new_invitation_id;
end;
$$;

create or replace function public.accept_org_invitation(invitation_token_digest text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  current_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  invitation public.organisation_invitations%rowtype;
begin
  if current_user_id is null then
    raise exception 'Sign in before accepting an invitation.';
  end if;
  if invitation_token_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid invitation link.';
  end if;

  select * into invitation
  from public.organisation_invitations
  where token_hash = invitation_token_digest
  for update;

  if not found or invitation.revoked_at is not null then
    raise exception 'This invitation is invalid or has been revoked.';
  end if;
  if invitation.accepted_at is not null then
    raise exception 'This invitation has already been used.';
  end if;
  if invitation.expires_at <= now() then
    raise exception 'This invitation has expired. Ask your organisation for a new one.';
  end if;
  if current_email = '' or current_email <> invitation.email then
    raise exception 'Sign in with the email address this invitation was sent to.';
  end if;

  insert into public.memberships (organisation_id, user_id, role)
  values (invitation.organisation_id, current_user_id, invitation.role)
  on conflict (organisation_id, user_id) do nothing;

  update public.organisation_invitations
  set accepted_at = now()
  where id = invitation.id;

  return invitation.organisation_id;
end;
$$;

create or replace function public.list_org_invitations(target_org uuid)
returns table (
  id uuid,
  email text,
  invitee_name text,
  role public.member_role,
  created_at timestamptz,
  expires_at timestamptz,
  accepted_at timestamptz,
  revoked_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  current_role public.member_role;
begin
  if current_user_id is null then
    raise exception 'You must be signed in.';
  end if;

  select role into current_role
  from public.memberships
  where organisation_id = target_org and user_id = current_user_id;

  if current_role is null or current_role not in ('owner', 'admin', 'trainer') then
    raise exception 'You do not have permission to view invitations.';
  end if;

  return query
    select i.id, i.email, i.invitee_name, i.role, i.created_at,
           i.expires_at, i.accepted_at, i.revoked_at
    from public.organisation_invitations i
    where i.organisation_id = target_org
    order by i.created_at desc
    limit 200;
end;
$$;

create or replace function public.revoke_org_invitation(invitation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  invitation_org uuid;
  current_role public.member_role;
begin
  if current_user_id is null then
    raise exception 'You must be signed in.';
  end if;

  select organisation_id into invitation_org
  from public.organisation_invitations
  where id = invitation_id and accepted_at is null and revoked_at is null
  for update;

  if invitation_org is null then
    return false;
  end if;

  select role into current_role
  from public.memberships
  where organisation_id = invitation_org and user_id = current_user_id;

  if current_role is null or current_role not in ('owner', 'admin') then
    raise exception 'Only organisation owners and admins can revoke invitations.';
  end if;

  update public.organisation_invitations
  set revoked_at = now()
  where id = invitation_id;

  return true;
end;
$$;

revoke all on function public.create_organisation(text) from public, anon;
revoke all on function public.create_org_invitation(uuid, text, public.member_role, text, text) from public, anon;
revoke all on function public.accept_org_invitation(text) from public, anon;
revoke all on function public.list_org_invitations(uuid) from public, anon;
revoke all on function public.revoke_org_invitation(uuid) from public, anon;

grant execute on function public.create_organisation(text) to authenticated;
grant execute on function public.create_org_invitation(uuid, text, public.member_role, text, text) to authenticated;
grant execute on function public.accept_org_invitation(text) to authenticated;
grant execute on function public.list_org_invitations(uuid) to authenticated;
grant execute on function public.revoke_org_invitation(uuid) to authenticated;
