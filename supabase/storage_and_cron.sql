-- =====================================================================
-- Run AFTER schema.sql, in Supabase → SQL Editor.
-- =====================================================================

-- ---------- Photo storage ----------
-- Public-read bucket with random file names (photos of taps and switchboards, not people).
-- Uploads only by signed-in users, only into their own folder, max 5 MB, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "upload own photos" on storage.objects;
create policy "upload own photos" on storage.objects for insert to authenticated
with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Scheduled jobs ----------
-- Enable pg_cron first: Database → Extensions → search "pg_cron" → enable.
create extension if not exists pg_cron;

select cron.unschedule('portal-maintenance')
where exists (select 1 from cron.job where jobname = 'portal-maintenance');

-- Every 15 minutes: flag overdue, remind HRs, auto-close unverified fixes
select cron.schedule('portal-maintenance', '*/15 * * * *', $$select public.run_maintenance()$$);
