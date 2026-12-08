create type public.app_role as enum ('admin', 'member');
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read own roles" on public.user_roles for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_team_member(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('admin','member'))
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.is_team_member(uuid) from public, anon;
grant execute on function public.is_team_member(uuid) to authenticated, service_role;

insert into public.user_roles (user_id, role) values
  ('a530c133-6d08-4010-b34c-b09d5ceff083', 'admin'),
  ('2a9164b4-9eac-429d-b5be-a67f4494069e', 'admin')
on conflict do nothing;

drop policy "auth all props" on public.otc_properties;
create policy "Team reads lots" on public.otc_properties for select to authenticated using ((select public.is_team_member((select auth.uid()))));
create policy "Team creates lots" on public.otc_properties for insert to authenticated with check ((select public.is_team_member((select auth.uid()))));
create policy "Team updates lots" on public.otc_properties for update to authenticated using ((select public.is_team_member((select auth.uid())))) with check ((select public.is_team_member((select auth.uid()))));
create policy "Admins delete lots" on public.otc_properties for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

drop policy "auth all counties" on public.counties_states;
create policy "Team reads counties" on public.counties_states for select to authenticated using ((select public.is_team_member((select auth.uid()))));
create policy "Admins insert counties" on public.counties_states for insert to authenticated with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins update counties" on public.counties_states for update to authenticated using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete counties" on public.counties_states for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));