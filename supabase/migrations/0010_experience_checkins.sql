-- Stage non-beer experiences alongside the legacy beer catalogue/checkins.
-- Older installed clients continue reading their original tables unchanged.
-- New clients probe the versioned capability RPC before using these additions.
create table public.experience_checkins (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  experience_category text not null check (experience_category in ('pizza')),
  experience_name text not null check (char_length(trim(experience_name)) between 1 and 120),
  experience_detail text check (experience_detail is null or char_length(trim(experience_detail)) between 1 and 120),
  scope text not null check (scope in ('venue', 'city')),
  venue_id uuid references public.venues(id),
  city_id uuid references public.cities(id),
  checked_at timestamptz not null default now(),
  privacy text not null default 'followers' check (privacy in ('private', 'followers', 'public')),
  rating int check (rating is null or rating between 1 and 5),
  note text,
  photo_urls text[] not null default '{}'::text[],
  created_at timestamptz not null default now(),
  constraint experience_scope_ref check (
    (scope = 'venue' and venue_id is not null and city_id is null)
    or (scope = 'city' and city_id is not null and venue_id is null)
  )
);
create index experience_checkins_profile_idx on public.experience_checkins(profile_id, checked_at desc);
create index experience_checkins_privacy_idx on public.experience_checkins(privacy, checked_at desc);
create index experience_checkins_venue_idx on public.experience_checkins(venue_id);
create index experience_checkins_city_idx on public.experience_checkins(city_id);

alter table public.experience_checkins enable row level security;
revoke all on public.experience_checkins from public, anon, authenticated;
grant select on public.experience_checkins to anon, authenticated;
grant insert, update, delete on public.experience_checkins to authenticated;
create policy experience_checkins_select_visible on public.experience_checkins
for select using (
  profile_id = auth.uid() or privacy = 'public' or (
    privacy = 'followers' and exists (
      select 1 from public.follows f
      where f.follower_id = auth.uid() and f.following_id = experience_checkins.profile_id
    )
  )
);
create policy experience_checkins_insert_owner on public.experience_checkins
for insert with check (auth.uid() = profile_id);
create policy experience_checkins_update_owner on public.experience_checkins
for update using (auth.uid() = profile_id) with check (auth.uid() = profile_id);
create policy experience_checkins_delete_owner on public.experience_checkins
for delete using (auth.uid() = profile_id);

-- The original trail-item contract is unchanged for older clients: a pizza
-- stamp is rendered there as a named place stop, never as a fake beer.
-- New clients recover the real category and check-in association.
alter table public.trails add column experience_category text
  check (experience_category is null or experience_category in ('beer', 'pizza', 'mixed'));
alter table public.trail_items
  add column experience_checkin_id uuid references public.experience_checkins(id) on delete cascade,
  add column experience_category text check (experience_category is null or experience_category = 'pizza'),
  add column experience_detail text check (experience_detail is null or char_length(trim(experience_detail)) between 1 and 120),
  add constraint trail_item_experience_payload check (
    (experience_checkin_id is null and experience_category is null and experience_detail is null)
    or (experience_checkin_id is not null and item_type = 'place' and checkin_id is null
      and experience_category is not null and experience_category = 'pizza' and nullif(trim(coalesce(title, '')), '') is not null)
  );
create index trail_items_experience_checkin_idx on public.trail_items(experience_checkin_id);

-- Tighten only the new association: existing beer and place policies still apply.
create policy trail_items_experience_owner_insert on public.trail_items
as restrictive for insert with check (
  experience_checkin_id is null or exists (
    select 1 from public.experience_checkins c
    where c.id = trail_items.experience_checkin_id and c.profile_id = auth.uid()
  )
);
create policy trail_items_experience_owner_update on public.trail_items
as restrictive for update using (
  experience_checkin_id is null or exists (
    select 1 from public.experience_checkins c
    where c.id = trail_items.experience_checkin_id and c.profile_id = auth.uid()
  )
) with check (
  experience_checkin_id is null or exists (
    select 1 from public.experience_checkins c
    where c.id = trail_items.experience_checkin_id and c.profile_id = auth.uid()
  )
);

-- Same media visibility semantics as beer, including owner folder scoping.
create policy hoppin_experience_checkins_select_visible on storage.objects
for select using (
  bucket_id = 'hoppin-checkins' and exists (
    select 1 from public.experience_checkins c
    where c.profile_id::text = (storage.foldername(storage.objects.name))[1]
      and storage.objects.name = any(c.photo_urls)
      and (
        c.profile_id = auth.uid() or c.privacy = 'public' or (
          c.privacy = 'followers' and exists (
            select 1 from public.follows f
            where f.follower_id = auth.uid() and f.following_id = c.profile_id
          )
        )
      )
  )
);

create function public.hoppin_experience_capabilities()
returns boolean language sql stable security invoker set search_path = ''
as $$ select true; $$;
revoke all on function public.hoppin_experience_capabilities() from public, anon;
grant execute on function public.hoppin_experience_capabilities() to authenticated;
