-- Build templates (saved packages advisors start a build from), plus fitment data for the
-- starter catalog parts so the new fitment warnings work on parts already in the database.
-- Safe to run more than once.

create table if not exists public.bv_templates (
  id text primary key,
  data jsonb not null,               -- { id, name, description, platforms[], items[{partId, qty}], custom[] }
  updated_at timestamptz not null default now()
);
alter table public.bv_templates enable row level security;

drop policy if exists "builders read templates" on public.bv_templates;
drop policy if exists "builders write templates" on public.bv_templates;
create policy "builders read templates" on public.bv_templates for select to authenticated
  using ((select public.bv_can_build()));
create policy "builders write templates" on public.bv_templates for all to authenticated
  using ((select public.bv_can_build())) with check ((select public.bv_can_build()));

-- Starter templates (skipped if they already exist, so edits are kept).
insert into public.bv_templates (id, data) values
  ('tpl-37-stage2', '{"id":"tpl-37-stage2","name":"37-inch Stage 2","description":"3.5\" lift, 37s on Method wheels, stubby bumper and winch. Add shocks and gears.","platforms":["jl4"],"items":[{"partId":"tfx-1613000","qty":1},{"partId":"method-mr70179050512n","qty":5},{"partId":"bfg-41725","qty":5},{"partId":"arb-3450450","qty":1},{"partId":"warn-103253","qty":1}],"custom":[{"id":"tpl-align","desc":"Alignment and test drive","price":0,"laborHrs":1.5,"qty":1}]}'::jsonb || jsonb_build_object('createdAt', (extract(epoch from now()) * 1000)::bigint, 'updatedAt', (extract(epoch from now()) * 1000)::bigint)),
  ('tpl-overland-jl', '{"id":"tpl-overland-jl","name":"Overland JL","description":"Roof rack, sliders, rear bumper and a light bar on the stance from Stage 2.","platforms":["jl4"],"items":[{"partId":"tfx-1613000","qty":1},{"partId":"method-mr70179050512n","qty":5},{"partId":"bfg-41725","qty":5},{"partId":"rse-bd-ss-301-jl4","qty":1},{"partId":"rse-rb-f-101-jl","qty":1},{"partId":"fr-krjw036t","qty":1},{"partId":"bd-704003","qty":1}],"custom":[]}'::jsonb || jsonb_build_object('createdAt', (extract(epoch from now()) * 1000)::bigint, 'updatedAt', (extract(epoch from now()) * 1000)::bigint))
on conflict (id) do nothing;

-- Starter catalog parts: fitment details the warnings use. Only adds keys; prices,
-- photos and anything the shop edited stay as they are.
update public.bv_parts
   set data = jsonb_set(data, '{needs}', '["shocks"]') || jsonb_build_object('needsNote',
       'This TeraFlex kit ships without shocks. Add shocks for 3.5" of lift, or note that the customer is reusing theirs (not recommended).'),
       updated_at = now()
 where id = 'tfx-1613000' and not (data ? 'needs');

update public.bv_parts
   set data = jsonb_set(data, '{specs}', coalesce(data->'specs', '{}'::jsonb) || '{"winchMount": true}'),
       updated_at = now()
 where id = 'arb-3450450' and coalesce(data->'specs'->>'winchMount', '') = '';

update public.bv_parts
   set data = data || '{"fitment": ["jl4", "jl2"]}', updated_at = now()
 where id = 'arb-3450450' and data->'fitment' = '["jl4"]'::jsonb;

update public.bv_parts
   set data = data || '{"years": {"from": 2024}}', updated_at = now()
 where id = 'rse-bd-ss-301-jl4' and not (data ? 'years');
