-- Lets someone who signed up before being invited pick up their invite.
create or replace function public.bv_claim_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare inv public.bv_invites; em text;
begin
  if auth.uid() is null then return 'signed_out'; end if;
  if exists (select 1 from public.bv_staff where user_id = auth.uid()) then return 'staff'; end if;
  select lower(email) into em from auth.users where id = auth.uid();
  select * into inv from public.bv_invites where email = em;
  if not found then return 'not_invited'; end if;
  insert into public.bv_staff (user_id, email, role) values (auth.uid(), em, inv.role);
  delete from public.bv_invites where email = em;
  return 'staff';
end $$;
revoke execute on function public.bv_claim_invite() from public, anon;
grant execute on function public.bv_claim_invite() to authenticated;
