-- trips: app roles may update only the columns the app changes (trip-pro, step 7).
-- PRO for one trip is tied to trips.id, so destination and dates must stay as they were bought; the owner's own token
-- must not move a paid trip elsewhere through the Data API. Writers of trips as authenticated:
--   - name, cover_image_uri: src/data/supabase-trip-repository.ts (storeCover), a direct table update.
--   - daily_budget_minor, budget_updated_at: public.set_trip_budget, security definer, so it needs no column grant.
--   - create_trip only inserts (on conflict do nothing); insert grants are unchanged.
-- RLS policies stay as they are; service_role keeps all privileges.
revoke update on public.trips from authenticated;
grant update (name, cover_image_uri) on public.trips to authenticated;
