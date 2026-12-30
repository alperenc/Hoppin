-- Run only against the disposable local Supabase stack (npm run test:db).
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Existing migrations use hosted defaults; fixture-local ACLs isolate RLS.
grant select on public.follows, public.profiles, public.cities, public.venues, public.checkins to authenticated, anon;
grant select, insert, update, delete on public.trails, public.trail_items to authenticated;
grant select on public.trails, public.trail_items to anon;

insert into public.profiles (id, username, display_name) values
 ('00000000-0000-0000-0000-00000000ee01','expowner','Experience owner'),
 ('00000000-0000-0000-0000-00000000ee02','expviewer','Experience viewer');
insert into public.cities(id, city, country, latitude, longitude)
values('00000000-0000-0000-0000-00000000ee03','Experience Test City','Test Country',41,12);
insert into public.beers(id,name,style,created_by)
values('00000000-0000-0000-0000-00000000ee04','Experience fixture beer','lager','00000000-0000-0000-0000-00000000ee01');
insert into public.checkins(id,profile_id,beer_id,scope,city_id,privacy)
values('00000000-0000-0000-0000-00000000ee05','00000000-0000-0000-0000-00000000ee01','00000000-0000-0000-0000-00000000ee04','city','00000000-0000-0000-0000-00000000ee03','public');

insert into public.trails(id,profile_id,title,privacy) values
 ('00000000-0000-0000-0000-00000000ee11','00000000-0000-0000-0000-00000000ee01','Experience owner route','public'),
 ('00000000-0000-0000-0000-00000000ee12','00000000-0000-0000-0000-00000000ee02','Experience viewer route','private');

set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000ee01"}';

select ok(not public.hoppin_experience_capabilities(), 'pre-v2 clients safely retain legacy reads');
select is(cardinality(public.hoppin_experience_categories()),11,'v2 advertises all 11 categories');
select lives_ok($$ insert into public.experience_checkins (id,profile_id,experience_category,experience_name,scope,city_id,privacy) values
 ('00000000-0000-0000-0000-00000000ee21','00000000-0000-0000-0000-00000000ee01','pizza','Margherita','city','00000000-0000-0000-0000-00000000ee03','public'),
 ('00000000-0000-0000-0000-00000000ee22','00000000-0000-0000-0000-00000000ee01','pizza','Marinara','city','00000000-0000-0000-0000-00000000ee03','private') $$,
 'owner saves experience stamps without beer rows');
select lives_ok($$ insert into public.experience_checkins (profile_id,experience_category,experience_name,scope,city_id,privacy)
 select '00000000-0000-0000-0000-00000000ee01',category,'Fixture '||category,'city','00000000-0000-0000-0000-00000000ee03','private'
 from unnest(array['wine','cocktail','whiskey','burger','hot_dog','coffee','taco','ice_cream','bakery']) as category $$,
 'owner saves all nine new categories without beer rows');
select throws_ok($$ insert into public.experience_checkins(profile_id,experience_category,experience_name,scope,city_id) values ('00000000-0000-0000-0000-00000000ee01','unknown','Bad category','city','00000000-0000-0000-0000-00000000ee03') $$,'23514',null,'unknown categories are rejected');
select is((select count(*) from public.checkins where profile_id = '00000000-0000-0000-0000-00000000ee01'),1::bigint,'legacy beer collection is untouched');
select is((select count(*) from public.experience_checkins where profile_id = '00000000-0000-0000-0000-00000000ee01'),11::bigint,'owner can see both pizza and all private additional stamps');
select throws_ok($$ insert into public.experience_checkins(profile_id,experience_category,experience_name,scope,city_id) values ('00000000-0000-0000-0000-00000000ee02','pizza','Wrong owner','city','00000000-0000-0000-0000-00000000ee03') $$,'42501',null,'cannot create a stamp as another user');
select throws_ok($$ insert into public.experience_checkins(profile_id,experience_category,experience_name,scope,city_id) values ('00000000-0000-0000-0000-00000000ee01','beer','Not a pizza','city','00000000-0000-0000-0000-00000000ee03') $$,'23514',null,'pizza table cannot become a fake beer catalogue');
select throws_ok($$ insert into public.experience_checkins(profile_id,experience_category,experience_name,scope,city_id) values ('00000000-0000-0000-0000-00000000ee01','pizza',' ','city','00000000-0000-0000-0000-00000000ee03') $$,'23514',null,'blank experience rejected');
select lives_ok($$ insert into public.trail_items(id,trail_id,item_type,title,experience_checkin_id,experience_category) values ('00000000-0000-0000-0000-00000000ee31','00000000-0000-0000-0000-00000000ee11','place','Margherita','00000000-0000-0000-0000-00000000ee21','pizza') $$,'owner associates their stamp with a trail');
select throws_ok($$ insert into public.trail_items(trail_id,item_type,title,experience_checkin_id,experience_category) values ('00000000-0000-0000-0000-00000000ee11','place','Incorrect category','00000000-0000-0000-0000-00000000ee21','wine') $$,'42501',null,'trail snapshot cannot mislabel a stamp');
select lives_ok($$ update public.trails set experience_category='coffee' where id='00000000-0000-0000-0000-00000000ee11' $$,'expanded categories pass the trail schema');
select is((select item_type from public.trail_items where id='00000000-0000-0000-0000-00000000ee31'),'place','legacy client sees a compatible place stop');
select throws_ok($$ insert into public.trail_items(trail_id,item_type,title,experience_checkin_id) values ('00000000-0000-0000-0000-00000000ee11','place','Missing category','00000000-0000-0000-0000-00000000ee21') $$,'42501',null,'experience snapshot requires explicit category');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000ee02"}';
select is((select count(*) from public.experience_checkins where profile_id='00000000-0000-0000-0000-00000000ee01'),1::bigint,'other user sees only public experiences');
select throws_ok($$ insert into public.trail_items(trail_id,item_type,title,experience_checkin_id,experience_category) values ('00000000-0000-0000-0000-00000000ee12','place','Other stamp','00000000-0000-0000-0000-00000000ee21','pizza') $$,'42501',null,'other user cannot link a public stamp not owned by them');

reset role;
set local role anon;
set local request.jwt.claims='{"role":"anon"}';
select is((select count(*) from public.experience_checkins where profile_id='00000000-0000-0000-0000-00000000ee01'),1::bigint,'anonymous read only sees public experience');
select throws_ok($$ select public.hoppin_experience_capabilities() $$,'42501',null,'anonymous cannot probe authenticated write capability');

reset role;
select * from finish();
rollback;
