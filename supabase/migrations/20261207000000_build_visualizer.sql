-- Build Visualizer schema. Staff sign in with Supabase Auth; access is invite-only:
-- a signed-up account sees nothing until its email is on bv_invites (or it is the very first account).

create table public.bv_staff (
  user_id uuid primary key references auth.users on delete cascade,
  email text not null,
  name text not null default '',
  role text not null default 'advisor' check (role in ('advisor', 'admin')),
  created_at timestamptz not null default now()
);

create table public.bv_invites (
  email text primary key check (email = lower(email)),
  role text not null default 'advisor' check (role in ('advisor', 'admin')),
  invited_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now()
);

create or replace function public.bv_is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bv_staff where user_id = auth.uid())
$$;

create or replace function public.bv_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bv_staff where user_id = auth.uid() and role = 'admin')
$$;

-- New account: first one ever becomes admin; later ones get access only if invited.
create or replace function public.bv_on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare inv public.bv_invites;
begin
  if not exists (select 1 from public.bv_staff) then
    insert into public.bv_staff (user_id, email, name, role)
    values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'name', ''), 'admin');
    return new;
  end if;
  select * into inv from public.bv_invites where email = lower(new.email);
  if found then
    insert into public.bv_staff (user_id, email, name, role)
    values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'name', ''), inv.role);
    delete from public.bv_invites where email = inv.email;
  end if;
  return new;
end $$;

create trigger bv_on_signup after insert on auth.users
  for each row execute function public.bv_on_signup();

create table public.bv_parts (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.bv_builds (
  id text primary key,
  data jsonb not null,
  customer_name text generated always as (data->'customer'->>'name') stored,
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bv_builds_updated on public.bv_builds (updated_at desc);

create table public.bv_settings (
  id int primary key default 1 check (id = 1),
  value jsonb not null default '{}'
);
insert into public.bv_settings (id) values (1);

alter table public.bv_staff enable row level security;
alter table public.bv_invites enable row level security;
alter table public.bv_parts enable row level security;
alter table public.bv_builds enable row level security;
alter table public.bv_settings enable row level security;

create policy "staff see staff" on public.bv_staff for select to authenticated using ((select public.bv_is_staff()));
create policy "admin manage staff" on public.bv_staff for all to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));

create policy "admin manage invites" on public.bv_invites for all to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));

create policy "staff read parts" on public.bv_parts for select to authenticated using ((select public.bv_is_staff()));
create policy "admin write parts" on public.bv_parts for all to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));

create policy "staff builds" on public.bv_builds for all to authenticated using ((select public.bv_is_staff())) with check ((select public.bv_is_staff()));

create policy "staff read settings" on public.bv_settings for select to authenticated using ((select public.bv_is_staff()));
create policy "admin write settings" on public.bv_settings for update to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));

-- Private bucket for customer photos, renders and product photos. Paths are content hashes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bv-media', 'bv-media', false, 15728640, array['image/jpeg', 'image/png', 'image/webp']);

create policy "bv staff read media" on storage.objects for select to authenticated using (bucket_id = 'bv-media' and (select public.bv_is_staff()));
create policy "bv staff add media" on storage.objects for insert to authenticated with check (bucket_id = 'bv-media' and (select public.bv_is_staff()));
create policy "bv admin delete media" on storage.objects for delete to authenticated using (bucket_id = 'bv-media' and (select public.bv_is_admin()));
