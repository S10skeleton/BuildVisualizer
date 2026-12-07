-- Parts Picker, merged into Build Visualizer: one sign-in for the whole shop.
-- Techs get their own role: they can use the Parts Picker, but not see builds or spend render credit.
-- Shop hardware (butt connectors, Deutsch, wire...) lives in bv_hw_* tables, separate from the
-- aftermarket catalog in bv_parts, because it is billed and managed differently.

create extension if not exists pgcrypto with schema extensions;

-- Roles ------------------------------------------------------------------------

alter table public.bv_staff drop constraint if exists bv_staff_role_check;
alter table public.bv_staff add constraint bv_staff_role_check check (role in ('tech', 'advisor', 'admin'));
alter table public.bv_invites drop constraint if exists bv_invites_role_check;
alter table public.bv_invites add constraint bv_invites_role_check check (role in ('tech', 'advisor', 'admin'));

-- Advisors and admins: builds, quotes, renders. Techs are staff but not this.
create or replace function public.bv_can_build() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bv_staff where user_id = auth.uid() and role in ('advisor', 'admin'))
$$;

drop policy if exists "staff builds" on public.bv_builds;
create policy "builders builds" on public.bv_builds for all to authenticated
  using ((select public.bv_can_build())) with check ((select public.bv_can_build()));

-- Customer photos and renders: builders only, too.
drop policy if exists "bv staff read media" on storage.objects;
drop policy if exists "bv staff add media" on storage.objects;
create policy "bv builders read media" on storage.objects for select to authenticated using (bucket_id = 'bv-media' and (select public.bv_can_build()));
create policy "bv builders add media" on storage.objects for insert to authenticated with check (bucket_id = 'bv-media' and (select public.bv_can_build()));

-- Shop hardware catalog --------------------------------------------------------------

create table public.bv_hw_drawers (
  name text primary key,
  sort int not null default 0
);

create table public.bv_hw_parts (
  part_number text primary key,
  name text not null,
  description text not null default '',
  drawer text not null references public.bv_hw_drawers (name) on update cascade,
  unit text not null default 'each' check (unit in ('each', 'ft', 'stick', 'roll', 'set')),
  color text not null default 'gray',
  keywords text not null default '',
  image_url text,
  active boolean not null default true,  -- hide instead of delete: old lists still reference it
  sort int not null default 0,
  updated_at timestamptz not null default now()
);
create index bv_hw_parts_drawer on public.bv_hw_parts (drawer, sort);

create table public.bv_hw_kits (
  id text primary key,
  drawer text not null references public.bv_hw_drawers (name) on update cascade,
  name text not null,
  short text not null,
  keywords text not null default '',
  active boolean not null default true,
  sort int not null default 0
);

create table public.bv_hw_kit_items (
  kit_id text not null references public.bv_hw_kits (id) on delete cascade,
  part_number text not null references public.bv_hw_parts (part_number) on update cascade,
  qty int not null check (qty > 0),
  primary key (kit_id, part_number)
);

-- Names on the "who's working?" list, for a shared shop tablet signed in as one account.
create table public.bv_hw_techs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  sort int not null default 0
);

-- Where pick lists are emailed. Admins only; techs never read it directly.
create table public.bv_hw_settings (
  id int primary key default 1 check (id = 1),
  advisor_emails text[] not null default '{}',
  cc_emails text[] not null default '{}',
  from_email text,
  updated_at timestamptz not null default now()
);
insert into public.bv_hw_settings (id) values (1) on conflict do nothing;

-- Sent lists ---------------------------------------------------------------------

create table public.bv_pick_lists (
  id uuid primary key default gen_random_uuid(),
  ro_number text not null,
  tech_name text not null,
  note text,
  lines jsonb not null,             -- [{part_number, name, description, unit, qty}] snapshot at send time
  sent_to text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'saved')),
  email_id text,
  error text,
  sent_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now()
);
create index bv_pick_lists_created on public.bv_pick_lists (created_at desc);
create index bv_pick_lists_ro on public.bv_pick_lists (ro_number);

-- Saves a list for the signed-in staff member. Part names come from the catalog, never the phone.
-- Returns the new id and where to email it (the send function on the server uses these).
create or replace function public.bv_submit_pick_list(ro text, tech text, note text, lines jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  snap jsonb;
  missing text;
  s public.bv_hw_settings;
  new_id uuid;
begin
  if not public.bv_is_staff() then raise exception 'not on the staff list'; end if;
  ro := trim(coalesce(ro, ''));
  tech := trim(coalesce(tech, ''));
  note := nullif(left(trim(coalesce(note, '')), 500), '');
  if ro !~ '^[A-Za-z0-9-]{1,20}$' then raise exception 'bad RO number'; end if;
  if tech = '' or length(tech) > 60 then raise exception 'bad tech name'; end if;
  if jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) = 0 or jsonb_array_length(lines) > 100 then
    raise exception 'no lines';
  end if;
  if exists (select 1 from jsonb_array_elements(lines) l
             where jsonb_typeof(l->'qty') <> 'number' or (l->>'qty')::numeric <> floor((l->>'qty')::numeric)
                or (l->>'qty')::int < 1 or (l->>'qty')::int > 10000) then
    raise exception 'bad quantity';
  end if;
  select string_agg(l->>'part_number', ', ') into missing
    from jsonb_array_elements(lines) l
   where not exists (select 1 from public.bv_hw_parts p where p.part_number = l->>'part_number');
  if missing is not null then raise exception 'unknown parts: %', missing; end if;

  select jsonb_agg(jsonb_build_object('part_number', p.part_number, 'name', p.name, 'description', p.description,
                                      'unit', p.unit, 'qty', (l->>'qty')::int) order by o)
    into snap
    from jsonb_array_elements(lines) with ordinality as x(l, o)
    join public.bv_hw_parts p on p.part_number = l->>'part_number';

  select * into s from public.bv_hw_settings where id = 1;
  insert into public.bv_pick_lists (ro_number, tech_name, note, lines, sent_to, sent_by)
  values (ro, tech, note, snap, coalesce(s.advisor_emails, '{}') || coalesce(s.cc_emails, '{}'), auth.uid())
  returning id into new_id;

  return jsonb_build_object('id', new_id, 'lines', snap, 'to', to_jsonb(coalesce(s.advisor_emails, '{}')),
                            'cc', to_jsonb(coalesce(s.cc_emails, '{}')), 'from', s.from_email);
end $$;
revoke execute on function public.bv_submit_pick_list(text, text, text, jsonb) from public, anon;
grant execute on function public.bv_submit_pick_list(text, text, text, jsonb) to authenticated;

-- The send function reports how the email went. Only on the caller's own list, only while pending.
create or replace function public.bv_mark_pick_list(list_id uuid, new_status text, new_email_id text, new_error text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if new_status not in ('sent', 'failed', 'saved') then raise exception 'bad status'; end if;
  update public.bv_pick_lists
     set status = new_status, email_id = left(new_email_id, 200), error = left(new_error, 500)
   where id = list_id and sent_by = auth.uid() and status = 'pending';
end $$;
revoke execute on function public.bv_mark_pick_list(uuid, text, text, text) from public, anon;
grant execute on function public.bv_mark_pick_list(uuid, text, text, text) to authenticated;

create or replace function public.bv_touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
create trigger bv_hw_parts_touch before update on public.bv_hw_parts for each row execute function public.bv_touch_updated_at();
create trigger bv_hw_settings_touch before update on public.bv_hw_settings for each row execute function public.bv_touch_updated_at();

-- Row level security ------------------------------------------------------------

alter table public.bv_hw_drawers enable row level security;
alter table public.bv_hw_parts enable row level security;
alter table public.bv_hw_kits enable row level security;
alter table public.bv_hw_kit_items enable row level security;
alter table public.bv_hw_techs enable row level security;
alter table public.bv_hw_settings enable row level security;
alter table public.bv_pick_lists enable row level security;

create policy "staff read" on public.bv_hw_drawers for select to authenticated using ((select public.bv_is_staff()));
create policy "staff read" on public.bv_hw_parts for select to authenticated using ((select public.bv_is_staff()));
create policy "staff read" on public.bv_hw_kits for select to authenticated using ((select public.bv_is_staff()));
create policy "staff read" on public.bv_hw_kit_items for select to authenticated using ((select public.bv_is_staff()));
create policy "staff read" on public.bv_hw_techs for select to authenticated using ((select public.bv_is_staff()));

create policy "admin write" on public.bv_hw_drawers for all to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));
create policy "admin write" on public.bv_hw_parts for all to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));
create policy "admin write" on public.bv_hw_kits for all to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));
create policy "admin write" on public.bv_hw_kit_items for all to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));
create policy "admin write" on public.bv_hw_techs for all to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));

create policy "admin read" on public.bv_hw_settings for select to authenticated using ((select public.bv_is_admin()));
create policy "admin update" on public.bv_hw_settings for update to authenticated using ((select public.bv_is_admin())) with check ((select public.bv_is_admin()));

-- Advisors and admins see every list; a tech sees their own. Writes go through the functions above.
create policy "read lists" on public.bv_pick_lists for select to authenticated
  using ((select public.bv_can_build()) or sent_by = (select auth.uid()));

-- Part photos: small, not sensitive, served publicly so phones cache them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bv-hw-images', 'bv-hw-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "bv admin add hw images" on storage.objects for insert to authenticated
  with check (bucket_id = 'bv-hw-images' and (select public.bv_is_admin()));
create policy "bv admin update hw images" on storage.objects for update to authenticated
  using (bucket_id = 'bv-hw-images' and (select public.bv_is_admin()));
create policy "bv admin delete hw images" on storage.objects for delete to authenticated
  using (bucket_id = 'bv-hw-images' and (select public.bv_is_admin()));
