-- Expand the staged non-beer catalogue additively. Existing beer stamps,
-- pizza stamps, trails, privacy policies, and media references are untouched.
alter table public.experience_checkins
  drop constraint experience_checkins_experience_category_check,
  add constraint experience_checkins_experience_category_check check (
    experience_category in ('pizza','wine','cocktail','whiskey','burger','hot_dog','coffee','taco','ice_cream','bakery')
  );
alter table public.trails
  drop constraint trails_experience_category_check,
  add constraint trails_experience_category_check check (
    experience_category is null or experience_category in ('beer','pizza','wine','cocktail','whiskey','burger','hot_dog','coffee','taco','ice_cream','bakery','mixed')
  );
alter table public.trail_items
  drop constraint trail_items_experience_category_check,
  drop constraint trail_item_experience_payload,
  add constraint trail_items_experience_category_check check (
    experience_category is null or experience_category in ('pizza','wine','cocktail','whiskey','burger','hot_dog','coffee','taco','ice_cream','bakery')
  ),
  add constraint trail_item_experience_payload check (
    (experience_checkin_id is null and experience_category is null and experience_detail is null)
    or (experience_checkin_id is not null and item_type = 'place' and checkin_id is null
      and experience_category is not null and nullif(trim(coalesce(title,'')), '') is not null)
  );
-- Preserve the existing owner-only link policy and require matching categories.
alter policy trail_items_experience_owner_insert on public.trail_items
with check (
  experience_checkin_id is null or exists (
    select 1 from public.experience_checkins c
    where c.id = trail_items.experience_checkin_id and c.profile_id = auth.uid()
      and c.experience_category = trail_items.experience_category
  )
);
alter policy trail_items_experience_owner_update on public.trail_items
with check (
  experience_checkin_id is null or exists (
    select 1 from public.experience_checkins c
    where c.id = trail_items.experience_checkin_id and c.profile_id = auth.uid()
      and c.experience_category = trail_items.experience_category
  )
);
create index experience_checkins_profile_category_idx
  on public.experience_checkins(profile_id, experience_category, checked_at desc);

-- v2 clients negotiate the supported catalogue explicitly.
create function public.hoppin_experience_categories()
returns text[] language sql stable security invoker set search_path = ''
as $$ select array['beer','pizza','wine','cocktail','whiskey','burger','hot_dog','coffee','taco','ice_cream','bakery']::text[]; $$;
revoke all on function public.hoppin_experience_categories() from public, anon;
grant execute on function public.hoppin_experience_categories() to authenticated;

-- Pre-v2 clients only understand pizza and would otherwise misinterpret any
-- additional category as a beer. Keep their original beer and place-stop
-- contract. No pizza data is removed: update to a v2 client to see all stamps.
create or replace function public.hoppin_experience_capabilities()
returns boolean language sql stable security invoker set search_path = ''
as $$ select false; $$;
