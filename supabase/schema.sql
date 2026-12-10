-- Safaria : tables, règles de sécurité et stockage des photos.
-- À coller une seule fois dans Supabase > SQL Editor, puis « Run ». Peut être relancé sans risque.

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  owner_email text not null default lower(auth.jwt() ->> 'email'),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  email text not null check (email = lower(email)),
  primary key (trip_id, email)
);

alter table public.trips enable row level security;
alter table public.trip_members enable row level security;

grant select, insert, update, delete on public.trips, public.trip_members to authenticated;

-- Fonctions d'accès (elles évitent que les règles des deux tables se renvoient l'une à l'autre)
create or replace function public.owns_trip(t uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from trips where id = t and owner = auth.uid());
$$;

create or replace function public.can_access_trip(t uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from trips where id = t and owner = auth.uid())
      or exists (select 1 from trip_members where trip_id = t and email = lower(auth.jwt() ->> 'email'));
$$;

-- Un invité peut modifier le voyage, mais pas se l'approprier
create or replace function public.keep_trip_owner() returns trigger
language plpgsql as $$
begin
  new.owner := old.owner;
  new.owner_email := old.owner_email;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists keep_trip_owner on public.trips;
create trigger keep_trip_owner before update on public.trips for each row execute function public.keep_trip_owner();

-- Voyages : le propriétaire et les invités lisent et modifient ; seul le propriétaire supprime
drop policy if exists trips_select on public.trips;
drop policy if exists trips_insert on public.trips;
drop policy if exists trips_update on public.trips;
drop policy if exists trips_delete on public.trips;
create policy trips_select on public.trips for select to authenticated using (owner = auth.uid() or public.can_access_trip(id));
create policy trips_insert on public.trips for insert to authenticated with check (owner = auth.uid());
create policy trips_update on public.trips for update to authenticated using (public.can_access_trip(id)) with check (public.can_access_trip(id));
create policy trips_delete on public.trips for delete to authenticated using (owner = auth.uid());

-- Invités : gérés par le propriétaire ; chacun voit les invitations à son adresse
drop policy if exists members_select on public.trip_members;
drop policy if exists members_insert on public.trip_members;
drop policy if exists members_delete on public.trip_members;
create policy members_select on public.trip_members for select to authenticated using (public.owns_trip(trip_id) or email = lower(auth.jwt() ->> 'email'));
create policy members_insert on public.trip_members for insert to authenticated with check (public.owns_trip(trip_id));
create policy members_delete on public.trip_members for delete to authenticated using (public.owns_trip(trip_id));

-- Mises à jour en direct entre les deux voyageurs
do $$ begin
  alter publication supabase_realtime add table public.trips;
exception when duplicate_object then null; end $$;

-- Photos : dossier privé, un sous-dossier par voyage
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;
drop policy if exists photos_access on storage.objects;
create policy photos_access on storage.objects for all to authenticated
  using (bucket_id = 'photos' and public.can_access_trip(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'photos' and public.can_access_trip(((storage.foldername(name))[1])::uuid));
