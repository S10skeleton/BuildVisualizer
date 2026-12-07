-- Customer share links, RO numbers on builds, and what the dashboard reads.
--
-- A share link is a frozen copy (snapshot) of a build's quote and approved renders, reachable
-- without a login through an unguessable token. Customers never touch tables directly: the only
-- way in is bv_share_get / bv_share_respond below, which look up one link by its token.
-- Staff create and revoke links through functions too, so an approval on record is always the
-- customer's own.

create extension if not exists pgcrypto with schema extensions;

-- Builds: RO number and job status, pulled out of the JSON so they can be searched. --------

alter table public.bv_builds
  add column if not exists ro_number text generated always as (upper(nullif(btrim(data->>'ro'), ''))) stored;
alter table public.bv_builds
  add column if not exists status text generated always as (coalesce(nullif(data->>'status', ''), 'quoting')) stored;
create index if not exists bv_builds_ro on public.bv_builds (ro_number) where ro_number is not null;
create index if not exists bv_pick_lists_ro_upper on public.bv_pick_lists (upper(ro_number));

-- Share links ----------------------------------------------------------------------------

create table if not exists public.bv_shares (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  build_id text not null references public.bv_builds (id) on delete cascade,
  snapshot jsonb not null,
  fingerprint text not null default '',     -- the build's quote at share time, to spot later edits
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  first_viewed_at timestamptz,
  last_viewed_at timestamptz,
  view_count int not null default 0,
  responded_at timestamptz,
  responder_name text,
  responder_note text
);
create index if not exists bv_shares_build on public.bv_shares (build_id, created_at desc);
create index if not exists bv_shares_open on public.bv_shares (created_at desc) where status = 'pending' and revoked_at is null;

alter table public.bv_shares enable row level security;
-- Advisors and admins can read links. Nobody writes the table directly; the functions below do.
drop policy if exists "builders read shares" on public.bv_shares;
create policy "builders read shares" on public.bv_shares for select to authenticated
  using ((select public.bv_can_build()));

-- Staff: make a link. Any older link for the same build that the customer hasn't answered is
-- turned off, so only one live quote per build is out there.
create or replace function public.bv_share_create(p_build_id text, p_snapshot jsonb, p_fingerprint text, p_days int)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t text;
  r public.bv_shares;
begin
  if not public.bv_can_build() then raise exception 'advisors and admins only'; end if;
  if not exists (select 1 from public.bv_builds where id = p_build_id) then raise exception 'no such build'; end if;
  if jsonb_typeof(p_snapshot) <> 'object' then raise exception 'bad snapshot'; end if;
  if pg_column_size(p_snapshot) > 1000000 then raise exception 'snapshot too large'; end if;
  if p_days is null or p_days < 1 or p_days > 90 then raise exception 'link must last 1 to 90 days'; end if;

  update public.bv_shares set revoked_at = now()
   where build_id = p_build_id and status = 'pending' and revoked_at is null;

  -- 24 random bytes, URL-safe: 32 characters, not guessable.
  t := rtrim(translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_'), '=');
  insert into public.bv_shares (token, build_id, snapshot, fingerprint, expires_at)
  values (t, p_build_id, p_snapshot, left(coalesce(p_fingerprint, ''), 100), now() + make_interval(days => p_days))
  returning * into r;
  return jsonb_build_object('id', r.id, 'token', r.token, 'expires_at', r.expires_at, 'created_at', r.created_at);
end $$;
revoke execute on function public.bv_share_create(text, jsonb, text, int) from public, anon;
grant execute on function public.bv_share_create(text, jsonb, text, int) to authenticated;

create or replace function public.bv_share_revoke(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.bv_can_build() then raise exception 'advisors and admins only'; end if;
  update public.bv_shares set revoked_at = now() where id = p_id and revoked_at is null;
end $$;
revoke execute on function public.bv_share_revoke(uuid) from public, anon;
grant execute on function public.bv_share_revoke(uuid) to authenticated;

-- What the customer page gets. A dead link (unknown, revoked or expired) returns only its state.
create or replace function public.bv_share_view(r public.bv_shares)
returns jsonb
language sql stable set search_path = '' as $$
  select case
    when r.id is null then jsonb_build_object('state', 'missing')
    when r.revoked_at is not null then jsonb_build_object('state', 'revoked')
    when r.expires_at < now() then jsonb_build_object('state', 'expired')
    else jsonb_build_object('state', 'open', 'status', r.status, 'snapshot', r.snapshot,
                            'created_at', r.created_at, 'expires_at', r.expires_at,
                            'responded_at', r.responded_at, 'responder_name', r.responder_name)
  end
$$;
revoke execute on function public.bv_share_view(public.bv_shares) from public, anon, authenticated;

create or replace function public.bv_share_get(p_token text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.bv_shares;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{20,64}$' then return jsonb_build_object('state', 'missing'); end if;
  select * into r from public.bv_shares where token = p_token;
  if not found then return jsonb_build_object('state', 'missing'); end if;
  -- Count customer views, not staff checking their own link.
  if r.revoked_at is null and r.expires_at >= now() and not public.bv_is_staff() then
    update public.bv_shares
       set view_count = view_count + 1, last_viewed_at = now(), first_viewed_at = coalesce(first_viewed_at, now())
     where id = r.id
    returning * into r;
  end if;
  return public.bv_share_view(r);
end $$;
revoke execute on function public.bv_share_get(text) from public;
grant execute on function public.bv_share_get(text) to anon, authenticated;

-- Customer approves or declines. Only once, only on a live link.
create or replace function public.bv_share_respond(p_token text, p_decision text, p_name text, p_note text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.bv_shares;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{20,64}$' then raise exception 'link not found'; end if;
  if p_decision not in ('approved', 'declined') then raise exception 'bad decision'; end if;
  p_name := btrim(coalesce(p_name, ''));
  p_note := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
  if length(p_name) < 2 or length(p_name) > 80 then raise exception 'please type your full name'; end if;

  update public.bv_shares
     set status = p_decision, responded_at = now(), responder_name = p_name, responder_note = p_note
   where token = p_token and status = 'pending' and revoked_at is null and expires_at >= now()
  returning * into r;
  if not found then
    select * into r from public.bv_shares where token = p_token;
    if not found then raise exception 'link not found'; end if;
    if r.status <> 'pending' then raise exception 'this quote was already answered'; end if;
    raise exception 'this link is no longer active; please contact the shop';
  end if;
  -- An approval moves a build that is still being quoted to Approved, so the dashboard and the
  -- builds list show it without anyone opening the build first.
  if p_decision = 'approved' then
    update public.bv_builds
       set data = data || jsonb_build_object('status', 'approved', 'updatedAt', (extract(epoch from now()) * 1000)::bigint,
                                       'rev', gen_random_uuid()::text),  -- open editors pick up the change
           updated_at = now()
     where id = r.build_id and coalesce(nullif(data->>'status', ''), 'quoting') = 'quoting';
  end if;
  return public.bv_share_view(r);
end $$;
revoke execute on function public.bv_share_respond(text, text, text, text) from public;
grant execute on function public.bv_share_respond(text, text, text, text) to anon, authenticated;
