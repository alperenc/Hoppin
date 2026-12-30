-- Supabase default privileges for new public objects differ across hosted
-- projects and CLI versions. Do not rely on them for server-only access.
-- Preserve the existing RLS policies and venue trigger; explicitly close
-- every direct client grant on the rate limiter and venue UPDATE.
revoke all privileges on table public.rate_limit_counters from public, anon, authenticated;
revoke all privileges on function public.rate_limit_hit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, text, integer, integer) to service_role;

-- The server verified Places endpoint remains the only venue UPDATE path.
revoke update on table public.venues from public, anon, authenticated;
grant update on table public.venues to service_role;
