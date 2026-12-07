-- Build Visualizer tables. Lives in the shop's Supabase project next to the parts picker,
-- with its own tables. Advisors sign in with Supabase Auth; only staff can read or write.

create table if not exists public.bv_staff (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null,
  role text not null default 'advisor' check (role in ('advisor', 'admin')),
  created_at timestamptz not null default now()
);

create or replace function public.bv_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bv_staff where user_id = auth.uid())
$$;

create or replace function public.bv_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bv_staff where user_id = auth.uid() and role = 'admin')
$$;

create table if not exists public.bv_parts (
  id text primary key,
  sku text not null default '',
  brand text not null,
  name text not null,
  category text not null,
  fitment text[] not null default '{}',
  price numeric(10,2) not null default 0,
  labor_hrs numeric(6,2) not null default 0,
  default_qty int not null default 1,
  specs jsonb not null default '{}',
  render_hint text not null default '',
  image_path text,               -- object in the bv-media bucket
  source_url text,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.bv_builds (
  id uuid primary key default gen_random_uuid(),
  customer jsonb not null default '{}',
  vehicle jsonb not null default '{}',
  items jsonb not null default '[]',      -- [{partId, qty}]
  custom jsonb not null default '[]',     -- [{id, desc, price, laborHrs, qty}]
  notes text not null default '',
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bv_photos (
  build_id uuid references public.bv_builds on delete cascade,
  angle text not null check (angle in ('front34', 'side', 'rear34')),
  image_path text not null,
  width int, height int,
  primary key (build_id, angle)
);

create table if not exists public.bv_renders (
  id uuid primary key default gen_random_uuid(),
  build_id uuid not null references public.bv_builds on delete cascade,
  angle text not null,
  pass text not null,
  prompt text not null,
  model text not null,
  base_key text not null,
  parts_key text not null,
  variants jsonb not null default '[]',   -- [{image_path, demo}]
  picked int not null default 0,
  status text not null default 'running',
  error text,
  approved_key text,
  created_at timestamptz not null default now()
);
create index if not exists bv_renders_build on public.bv_renders (build_id, angle, pass, created_at desc);

create table if not exists public.bv_settings (
  id int primary key default 1 check (id = 1),
  value jsonb not null default '{}'
);
insert into public.bv_settings (id) values (1) on conflict do nothing;

alter table public.bv_staff enable row level security;
alter table public.bv_parts enable row level security;
alter table public.bv_builds enable row level security;
alter table public.bv_photos enable row level security;
alter table public.bv_renders enable row level security;
alter table public.bv_settings enable row level security;

create policy "staff read self" on public.bv_staff for select using (user_id = auth.uid() or public.bv_is_admin());
create policy "admin manage staff" on public.bv_staff for all using (public.bv_is_admin()) with check (public.bv_is_admin());

create policy "staff read parts" on public.bv_parts for select using (public.bv_is_staff());
create policy "admin write parts" on public.bv_parts for all using (public.bv_is_admin()) with check (public.bv_is_admin());

create policy "staff builds" on public.bv_builds for all using (public.bv_is_staff()) with check (public.bv_is_staff());
create policy "staff photos" on public.bv_photos for all using (public.bv_is_staff()) with check (public.bv_is_staff());
create policy "staff renders" on public.bv_renders for all using (public.bv_is_staff()) with check (public.bv_is_staff());

create policy "staff read settings" on public.bv_settings for select using (public.bv_is_staff());
create policy "admin write settings" on public.bv_settings for update using (public.bv_is_admin()) with check (public.bv_is_admin());

-- Private bucket for customer photos, renders and product photos.
insert into storage.buckets (id, name, public) values ('bv-media', 'bv-media', false) on conflict do nothing;
create policy "staff read media" on storage.objects for select using (bucket_id = 'bv-media' and public.bv_is_staff());
create policy "staff write media" on storage.objects for insert with check (bucket_id = 'bv-media' and public.bv_is_staff());
create policy "staff update media" on storage.objects for update using (bucket_id = 'bv-media' and public.bv_is_staff());
create policy "admin delete media" on storage.objects for delete using (bucket_id = 'bv-media' and public.bv_is_admin());
