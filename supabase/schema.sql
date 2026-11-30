-- =====================================================================
-- Hostel Grievance Portal — Supabase schema
-- Paste the whole file into Supabase → SQL Editor → Run.
-- Safe to re-run: it drops and recreates functions, keeps data tables.
-- =====================================================================

-- ---------- Types ----------
do $$ begin
  create type priority_t as enum ('sos','urgent','medium','low');
exception when duplicate_object then null; end $$;

do $$ begin
  create type status_t as enum ('submitted','needs_info','with_sa','assigned','on_hold','work_done','resolved','duplicate');
exception when duplicate_object then null; end $$;

-- ---------- Config tables ----------
create table if not exists public.app_settings (
  key   text primary key,
  value jsonb not null
);
insert into public.app_settings(key, value) values
  ('allowed_domain', '"iiml.ac.in"'),
  ('auto_close_hours', '72'),
  ('triage_reminder_hours', '12')
on conflict (key) do nothing;

create table if not exists public.sla_hours (
  priority priority_t primary key,
  hours    int not null check (hours > 0)
);
insert into public.sla_hours values ('sos',2),('urgent',12),('medium',48),('low',168)
on conflict (priority) do nothing;

create table if not exists public.hostels (
  id   int primary key,
  name text not null
);
insert into public.hostels(id, name)
select g, 'Hostel ' || g from generate_series(1,18) g
on conflict (id) do nothing;

create table if not exists public.categories (
  id    text primary key,
  sort  int not null default 0
);
insert into public.categories(id, sort) values
  ('electrical',1),('plumbing',2),('carpentry',3),('civil',4),('housekeeping',5),
  ('pest',6),('network',7),('appliance',8),('other',9)
on conflict (id) do nothing;

-- ---------- People ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text unique not null,
  full_name  text,
  phone      text,
  hostel_id  int references public.hostels(id),
  room       text,
  section    text,
  role       text not null default 'student' check (role in ('student','sa','worker','viewer','admin')),
  trade      text,             -- for workers: one of categories.id
  lang       text not null default 'en' check (lang in ('en','hi')),
  created_at timestamptz not null default now()
);

create table if not exists public.hr_assignments (
  user_id   uuid references public.profiles(id) on delete cascade,
  hostel_id int  references public.hostels(id),
  primary key (user_id, hostel_id)
);

-- Optional: resident directory for auto-filling profiles on first login
create table if not exists public.residents (
  email     text primary key,
  full_name text,
  hostel_id int references public.hostels(id),
  room      text,
  section   text
);

-- Section timetable ("academic calendar") used for visit clash checks
create table if not exists public.class_slots (
  id         bigint generated always as identity primary key,
  section    text not null,
  weekday    int  not null check (weekday between 1 and 7),  -- 1 = Monday
  start_time time not null,
  end_time   time not null,
  label      text
);

-- ---------- Complaints ----------
create table if not exists public.complaints (
  id               bigint generated always as identity (start with 1001) primary key,
  kind             text not null check (kind in ('personal','common')),
  category         text not null references public.categories(id),
  title            text not null check (length(title) between 3 and 120),
  description      text check (length(description) <= 2000),
  hostel_id        int  not null references public.hostels(id),
  room             text,
  location         text,                      -- for common: "2nd floor washroom"
  reporter_id      uuid not null references public.profiles(id),
  sos_requested    boolean not null default false,
  priority         priority_t,
  status           status_t not null default 'submitted',
  availability     jsonb not null default '{}'::jsonb,  -- {slots:[...], enter_ok:bool, note:text}
  photos           text[] not null default '{}',
  assigned_worker  uuid references public.profiles(id),
  contractor       jsonb,                     -- {name, phone, agency} when no login
  visit_at         timestamptz,
  visit_until      timestamptz,
  duplicate_of     bigint references public.complaints(id),
  due_at           timestamptz,
  escalated_at     timestamptz,
  reminded_at      timestamptz,
  hold_reason      text,
  completion_photo text,
  completion_note  text,
  rating           int check (rating between 1 and 5),
  feedback         text,
  reopen_count     int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  triaged_at       timestamptz,
  assigned_at      timestamptz,
  done_at          timestamptz,
  resolved_at      timestamptz
);
create index if not exists complaints_hostel_status on public.complaints(hostel_id, status);
create index if not exists complaints_reporter on public.complaints(reporter_id);
create index if not exists complaints_worker on public.complaints(assigned_worker);

create table if not exists public.complaint_supporters (
  complaint_id bigint references public.complaints(id) on delete cascade,
  user_id      uuid   references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (complaint_id, user_id)
);

create table if not exists public.complaint_events (
  id           bigint generated always as identity primary key,
  complaint_id bigint not null references public.complaints(id) on delete cascade,
  actor_id     uuid references public.profiles(id),
  type         text not null,
  note         text,
  meta         jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists events_complaint on public.complaint_events(complaint_id);

create table if not exists public.notifications (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  complaint_id bigint references public.complaints(id) on delete cascade,
  kind         text not null,          -- event key, used for translations/email template
  title        text not null,
  body         text,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications(user_id, created_at desc);
alter table public.notifications add column if not exists email boolean not null default true;  -- false = in-app only

-- ---------- Row level security ----------
-- All writes go through the security-definer functions below.
-- Direct table access is read-only and narrow.
alter table public.app_settings         enable row level security;
alter table public.sla_hours            enable row level security;
alter table public.hostels              enable row level security;
alter table public.categories           enable row level security;
alter table public.profiles             enable row level security;
alter table public.hr_assignments       enable row level security;
alter table public.residents            enable row level security;
alter table public.class_slots          enable row level security;
alter table public.complaints           enable row level security;
alter table public.complaint_supporters enable row level security;
alter table public.complaint_events     enable row level security;
alter table public.notifications        enable row level security;

drop policy if exists "read hostels" on public.hostels;
create policy "read hostels" on public.hostels for select to authenticated using (true);
drop policy if exists "read categories" on public.categories;
create policy "read categories" on public.categories for select to authenticated using (true);
drop policy if exists "read sla" on public.sla_hours;
create policy "read sla" on public.sla_hours for select to authenticated using (true);
drop policy if exists "read class slots" on public.class_slots;
create policy "read class slots" on public.class_slots for select to authenticated using (true);
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "own hr rows" on public.hr_assignments;
create policy "own hr rows" on public.hr_assignments for select to authenticated using (user_id = auth.uid());
drop policy if exists "own notifications" on public.notifications;
create policy "own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());

-- =====================================================================
-- Helper functions
-- =====================================================================
create or replace function public._role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create or replace function public._is_staff() returns boolean     -- can act as SA office
language sql stable security definer set search_path = public as $$
  select coalesce(_role() = 'sa', false)
$$;

create or replace function public._sees_all() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(_role() in ('sa','viewer','admin'), false)
$$;

create or replace function public._is_hr_of(h int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from hr_assignments where user_id = auth.uid() and hostel_id = h)
$$;

create or replace function public._can_view(c public.complaints) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(c.reporter_id = auth.uid(), false)
      or _sees_all()
      or _is_hr_of(c.hostel_id)
      or coalesce(c.assigned_worker = auth.uid(), false)
      or coalesce(c.kind = 'common' and c.hostel_id = (select hostel_id from profiles where id = auth.uid()), false)
$$;

create or replace function public._sla(p priority_t) returns interval
language sql stable security definer set search_path = public as $$
  select make_interval(hours => coalesce((select hours from sla_hours where priority = p), 48))
$$;

create or replace function public._setting(k text) returns jsonb
language sql stable security definer set search_path = public as $$
  select value from app_settings where key = k
$$;

create or replace function public._event(cid bigint, t text, n text default null, m jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into complaint_events(complaint_id, actor_id, type, note, meta) values (cid, auth.uid(), t, n, m)
$$;

-- Notify a set of users (skips nulls and the person doing the action). quiet = in-app only, no email.
create or replace function public._notify(uids uuid[], cid bigint, k text, t text, b text default null, quiet boolean default false)
returns void language sql security definer set search_path = public as $$
  insert into notifications(user_id, complaint_id, kind, title, body, email)
  select distinct u, cid, k, t, b, not quiet
  from unnest(uids) u
  where u is not null and u is distinct from auth.uid()
$$;

create or replace function public._hr_ids(h int) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(user_id), '{}') from hr_assignments where hostel_id = h
$$;

create or replace function public._sa_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from profiles where role = 'sa'
$$;

-- Infra Secretary (admin) oversees: gets SOS and overdue alerts, but does not triage or assign
create or replace function public._admin_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from profiles where role = 'admin'
$$;

create or replace function public._get(cid bigint) returns public.complaints
language plpgsql stable security definer set search_path = public as $$
declare c complaints;
begin
  select * into c from complaints where id = cid;
  if not found then raise exception 'Complaint % not found', cid using errcode = 'P0002'; end if;
  return c;
end $$;

create or replace function public._label(c public.complaints) returns text
language sql immutable as $$ select '#' || c.id || ' ' || c.title $$;

-- =====================================================================
-- Auth: only institute emails, auto-create profile
-- =====================================================================
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  dom text := coalesce(_setting('allowed_domain') #>> '{}', 'iiml.ac.in');
  r residents;
begin
  if lower(new.email) not like '%@' || lower(dom) then
    raise exception 'Only @% email IDs can sign in', dom;
  end if;
  select * into r from residents where lower(email) = lower(new.email);
  insert into profiles(id, email, full_name, hostel_id, room, section)
  values (new.id, lower(new.email), r.full_name, r.hostel_id, r.room, r.section)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- =====================================================================
-- Profile
-- =====================================================================
create or replace function public.get_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'email', p.email, 'full_name', p.full_name, 'phone', p.phone,
    'hostel_id', p.hostel_id, 'room', p.room, 'section', p.section,
    'role', p.role, 'trade', p.trade, 'lang', p.lang,
    'hr_hostels', coalesce((select jsonb_agg(hostel_id order by hostel_id) from hr_assignments where user_id = p.id), '[]'::jsonb)
  ) from profiles p where p.id = auth.uid()
$$;

create or replace function public.save_profile(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update profiles set
    full_name = nullif(trim(p->>'full_name'), ''),
    phone     = nullif(trim(p->>'phone'), ''),
    hostel_id = nullif(p->>'hostel_id','')::int,
    room      = nullif(trim(p->>'room'), ''),
    section   = nullif(upper(trim(p->>'section')), ''),
    lang      = coalesce(nullif(p->>'lang',''), lang)
  where id = auth.uid();
  return get_me();
end $$;

-- =====================================================================
-- Reading complaints
-- =====================================================================
create or replace function public._to_json(c public.complaints, detail boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  privileged boolean := coalesce(c.reporter_id = auth.uid(), false) or _sees_all() or _is_hr_of(c.hostel_id) or coalesce(c.assigned_worker = auth.uid(), false);
  rep profiles; wrk profiles;
  j jsonb;
begin
  select * into rep from profiles where id = c.reporter_id;
  select * into wrk from profiles where id = c.assigned_worker;
  j := jsonb_build_object(
    'id', c.id, 'kind', c.kind, 'category', c.category, 'title', c.title, 'description', c.description,
    'hostel_id', c.hostel_id, 'room', c.room, 'location', c.location,
    'sos_requested', c.sos_requested, 'priority', c.priority, 'status', c.status,
    'availability', c.availability, 'photos', to_jsonb(c.photos),
    'assigned_worker', c.assigned_worker,
    'worker', case when wrk.id is null then null else jsonb_build_object('id', wrk.id, 'name', wrk.full_name, 'trade', wrk.trade, 'phone', case when privileged then wrk.phone end) end,
    'contractor', case when privileged then c.contractor end,
    'visit_at', c.visit_at, 'visit_until', c.visit_until,
    'duplicate_of', c.duplicate_of, 'due_at', c.due_at,
    'overdue', c.due_at is not null and c.due_at < now() and c.status in ('with_sa','assigned','on_hold'),
    'hold_reason', c.hold_reason, 'completion_photo', c.completion_photo, 'completion_note', c.completion_note,
    'rating', c.rating, 'feedback', case when privileged then c.feedback end, 'reopen_count', c.reopen_count,
    'created_at', c.created_at, 'updated_at', c.updated_at, 'triaged_at', c.triaged_at,
    'assigned_at', c.assigned_at, 'done_at', c.done_at, 'resolved_at', c.resolved_at,
    'is_mine', c.reporter_id = auth.uid(),
    'reporter', case when privileged
                     then jsonb_build_object('id', rep.id, 'name', rep.full_name, 'email', rep.email, 'phone', rep.phone, 'room', rep.room, 'section', rep.section)
                     else null end,
    'supporters', (select count(*) from complaint_supporters s where s.complaint_id = c.id),
    'i_support', exists(select 1 from complaint_supporters s where s.complaint_id = c.id and s.user_id = auth.uid())
  );
  if detail then
    j := j || jsonb_build_object('events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', e.type, 'note', e.note, 'meta', e.meta, 'created_at', e.created_at,
        'actor', case when e.actor_id is null then null
                      when privileged or e.actor_id <> c.reporter_id then (select full_name from profiles where id = e.actor_id)
                      else null end,
        'actor_role', (select role from profiles where id = e.actor_id)
      ) order by e.created_at, e.id)
      from complaint_events e where e.complaint_id = c.id), '[]'::jsonb));
  end if;
  return j;
end $$;

-- scope: mine | hostel | hr | sa | worker | all
create or replace function public.list_complaints(scope text default 'mine') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare my_hostel int; res jsonb;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select hostel_id into my_hostel from profiles where id = auth.uid();
  select coalesce(jsonb_agg(_to_json(c) order by
           case c.priority when 'sos' then 0 when 'urgent' then 1 when 'medium' then 2 when 'low' then 3 else 4 end,
           (select count(*) from complaint_supporters s where s.complaint_id = c.id) desc,
           c.created_at desc), '[]'::jsonb)
    into res
  from complaints c
  where case scope
    when 'mine'   then c.reporter_id = auth.uid()
                       or exists(select 1 from complaint_supporters s where s.complaint_id = c.id and s.user_id = auth.uid())
    when 'hostel' then c.kind = 'common' and c.hostel_id = my_hostel and c.status not in ('duplicate')
    when 'hr'     then exists(select 1 from hr_assignments h where h.user_id = auth.uid() and h.hostel_id = c.hostel_id)
    when 'sa'     then _sees_all() and c.status not in ('submitted','needs_info','duplicate')
    when 'worker' then coalesce(c.assigned_worker = auth.uid(), false)
    when 'all'    then _sees_all()
    else false end
  and _can_view(c);
  return res;
end $$;

create or replace function public.get_complaint(cid bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c complaints := _get(cid);
begin
  if not _can_view(c) then raise exception 'Not allowed'; end if;
  return _to_json(c, true);
end $$;

-- =====================================================================
-- Student actions
-- =====================================================================
create or replace function public.submit_complaint(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare me profiles; c complaints; sos boolean := coalesce((p->>'sos')::boolean, false);
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Not signed in'; end if;
  if me.hostel_id is null then raise exception 'Complete your profile (hostel and room) first'; end if;
  if (p->>'kind') not in ('personal','common') then raise exception 'Invalid kind'; end if;
  if (p->>'kind') = 'common' and nullif(trim(p->>'location'),'') is null then
    raise exception 'Say where the common-area problem is';
  end if;
  if exists(select 1 from complaints where reporter_id = me.id and category = p->>'category'
            and lower(trim(title)) = lower(trim(p->>'title')) and status not in ('resolved','duplicate')) then
    raise exception 'You already have an open complaint with this title';
  end if;

  insert into complaints(kind, category, title, description, hostel_id, room, location, reporter_id,
                         sos_requested, priority, status, availability, photos, due_at, triaged_at)
  values (p->>'kind', p->>'category', trim(p->>'title'), nullif(trim(p->>'description'),''),
          me.hostel_id,
          case when p->>'kind' = 'personal' then me.room end,
          nullif(trim(p->>'location'),''),
          me.id, sos,
          case when sos then 'sos'::priority_t end,
          case when sos then 'with_sa'::status_t else 'submitted'::status_t end,
          coalesce(p->'availability', '{}'::jsonb),
          coalesce(array(select jsonb_array_elements_text(p->'photos')), '{}'),
          case when sos then now() + _sla('sos') end,
          case when sos then now() end)
  returning * into c;

  perform _event(c.id, case when sos then 'submitted_sos' else 'submitted' end);
  if sos then
    perform _notify(_sa_ids() || _hr_ids(c.hostel_id) || _admin_ids(), c.id, 'sos', 'SOS: ' || _label(c), 'Hostel ' || c.hostel_id || coalesce(', room ' || c.room, '') || coalesce(', ' || c.location, ''));
  else
    perform _notify(_hr_ids(c.hostel_id), c.id, 'new', 'New complaint: ' || _label(c), 'Hostel ' || c.hostel_id || ' needs a priority');
  end if;
  return c.id;
end $$;

-- Meaningful words of a text (for duplicate matching): lower-case, 3+ letters, minus filler words
create or replace function public._words(t text) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct w), '{}') from regexp_split_to_table(lower(coalesce(t,'')), '[^a-z0-9\u0900-\u097f]+') w
  where length(w) >= 3 and w not in ('the','and','not','for','are','was','has','have','with','from','near','room','floor','since',
    'this','that','its','all','very','our','one','two','not','working','work','issue','problem','please','broken','after','before')
$$;

-- What's already open that looks like what I'm about to file. p: {kind, category, title, location}
create or replace function public.similar_complaints(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles; w text[] := _words(coalesce(p->>'title','') || ' ' || coalesce(p->>'location',''));
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null or me.hostel_id is null then return '{"common":[],"mine":[]}'::jsonb; end if;
  return jsonb_build_object(
    'common', coalesce((select jsonb_agg(x.j order by x.score desc, x.supporters desc) from (
        select _to_json(c) j,
               (case when c.category = p->>'category' then 2 else 0 end)
               + cardinality(array(select unnest(w) intersect select unnest(_words(c.title || ' ' || coalesce(c.location,''))))) score,
               (select count(*) from complaint_supporters s where s.complaint_id = c.id) supporters
        from complaints c
        where c.hostel_id = me.hostel_id and c.kind = 'common' and c.status not in ('resolved','duplicate')
          and c.reporter_id <> me.id
        ) x where x.score >= 2 limit 5), '[]'::jsonb),
    'mine', coalesce((select jsonb_agg(_to_json(c) order by c.created_at desc)
        from complaints c where c.reporter_id = me.id and c.status not in ('resolved','duplicate')
          and (c.category = p->>'category'
               or cardinality(array(select unnest(w) intersect select unnest(_words(c.title)))) >= 2)), '[]'::jsonb)
  );
end $$;

-- Resubmit after HR sent it back
create or replace function public.resubmit_complaint(cid bigint, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid);
begin
  if c.reporter_id is distinct from auth.uid() then raise exception 'Only the reporter can edit'; end if;
  if c.status <> 'needs_info' then raise exception 'Can only edit when sent back'; end if;
  update complaints set
    title = coalesce(nullif(trim(p->>'title'),''), title),
    description = coalesce(nullif(trim(p->>'description'),''), description),
    location = coalesce(nullif(trim(p->>'location'),''), location),
    photos = case when p ? 'photos' then array(select jsonb_array_elements_text(p->'photos')) else photos end,
    availability = coalesce(p->'availability', availability),
    status = 'submitted', updated_at = now()
  where id = cid;
  perform _event(cid, 'resubmitted', nullif(trim(p->>'note'),''));
  perform _notify(_hr_ids(c.hostel_id), cid, 'resubmitted', 'Updated: ' || _label(c), 'Student added the details you asked for');
end $$;

create or replace function public.me_too(cid bigint, on_ boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid); n int;
begin
  if c.kind <> 'common' then raise exception 'Me too is only for common-area complaints'; end if;
  if c.hostel_id is distinct from (select hostel_id from profiles where id = auth.uid()) then
    raise exception 'Only residents of Hostel % can join this', c.hostel_id;
  end if;
  if c.reporter_id = auth.uid() then raise exception 'You reported this'; end if;
  if c.status in ('resolved','duplicate') then raise exception 'Already closed'; end if;
  if on_ then
    insert into complaint_supporters(complaint_id, user_id) values (cid, auth.uid()) on conflict do nothing;
  else
    delete from complaint_supporters where complaint_id = cid and user_id = auth.uid();
  end if;
  select count(*) into n from complaint_supporters where complaint_id = cid;
  return n;
end $$;

create or replace function public.verify_fix(cid bigint, ok boolean, stars int default null, comment text default null) returns void
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid);
begin
  if not (coalesce(c.reporter_id = auth.uid(), false) or (c.kind = 'common' and _is_hr_of(c.hostel_id))) then
    raise exception 'Only the reporter (or HR for common areas) can verify';
  end if;
  if c.status <> 'work_done' then raise exception 'Nothing to verify yet'; end if;
  if ok then
    update complaints set status = 'resolved', resolved_at = now(), updated_at = now(),
      rating = stars, feedback = nullif(trim(comment),'')
    where id = cid;
    perform _event(cid, 'verified', nullif(trim(comment),''), jsonb_build_object('rating', stars));
    perform _notify(array[c.assigned_worker] || _hr_ids(c.hostel_id), cid, 'resolved', 'Resolved: ' || _label(c),
                    case when stars is not null then 'Rated ' || stars || '/5' end);
  else
    if nullif(trim(comment),'') is null then raise exception 'Tell us what is still wrong'; end if;
    update complaints set status = 'with_sa', reopen_count = reopen_count + 1,
      due_at = now() + _sla(coalesce(priority,'medium')), escalated_at = null, updated_at = now(),
      completion_photo = null, completion_note = null, done_at = null
    where id = cid;
    perform _event(cid, 'reopened', comment);
    perform _notify(_sa_ids() || _hr_ids(c.hostel_id) || array[c.assigned_worker], cid, 'reopened', 'Reopened: ' || _label(c), comment);
  end if;
end $$;

-- =====================================================================
-- HR actions (cannot reject: only prioritise, send back, mark duplicate)
-- =====================================================================
create or replace function public.hr_set_priority(cid bigint, pr priority_t, note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid); first_time boolean;
begin
  if not _is_hr_of(c.hostel_id) then raise exception 'You are not HR for Hostel %', c.hostel_id; end if;
  if c.status in ('resolved','duplicate','needs_info') then raise exception 'Cannot change priority now'; end if;
  first_time := c.status = 'submitted';
  update complaints set
    priority = pr,
    status = case when first_time then 'with_sa'::status_t else status end,
    triaged_at = coalesce(triaged_at, now()),
    due_at = coalesce(triaged_at, now()) + _sla(pr),
    escalated_at = null,
    updated_at = now()
  where id = cid;
  perform _event(cid, case when first_time then 'prioritised' else 'reprioritised' end, nullif(trim(note),''), jsonb_build_object('priority', pr));
  if first_time then
    perform _notify(array[c.reporter_id], cid, 'prioritised', 'Sent to SA office: ' || _label(c), 'Priority: ' || upper(pr::text));
    perform _notify(_sa_ids(), cid, 'to_assign', upper(pr::text) || ' to assign: ' || _label(c), 'Hostel ' || c.hostel_id);
    if c.kind = 'common' then
      -- everyone else in the hostel hears about it in the app (no email), so they tap Me too instead of re-filing
      perform _notify(array(select id from profiles where hostel_id = c.hostel_id and id <> c.reporter_id
                              and id not in (select user_id from complaint_supporters where complaint_id = cid)),
                      cid, 'hostel_issue', 'In your hostel: ' || c.title,
                      coalesce(c.location, '') || ' · Same problem? Tap Me too.', true);
    end if;
  else
    perform _notify(array[c.reporter_id, c.assigned_worker] || _sa_ids(), cid, 'reprioritised', 'Priority changed to ' || upper(pr::text) || ': ' || _label(c), note);
  end if;
end $$;

create or replace function public.hr_send_back(cid bigint, note text) returns void
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid);
begin
  if not _is_hr_of(c.hostel_id) then raise exception 'You are not HR for Hostel %', c.hostel_id; end if;
  if c.status <> 'submitted' then raise exception 'Only new complaints can be sent back'; end if;
  if nullif(trim(note),'') is null then raise exception 'Say what information is missing'; end if;
  update complaints set status = 'needs_info', updated_at = now() where id = cid;
  perform _event(cid, 'sent_back', note);
  perform _notify(array[c.reporter_id], cid, 'sent_back', 'More info needed: ' || _label(c), note);
end $$;

create or replace function public.hr_mark_duplicate(cid bigint, of_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid); o complaints := _get(of_id);
begin
  if not _is_hr_of(c.hostel_id) then raise exception 'You are not HR for Hostel %', c.hostel_id; end if;
  if cid = of_id then raise exception 'Pick a different complaint'; end if;
  if o.hostel_id <> c.hostel_id then raise exception 'Original must be in the same hostel'; end if;
  if c.status in ('resolved','duplicate') then raise exception 'Already closed'; end if;
  if o.status in ('resolved','duplicate') then raise exception 'Original is already closed'; end if;
  update complaints set status = 'duplicate', duplicate_of = of_id, updated_at = now() where id = cid;
  -- reporter and supporters of the duplicate now back the original
  insert into complaint_supporters(complaint_id, user_id)
  select of_id, u from (
    select c.reporter_id u union select user_id from complaint_supporters where complaint_id = cid
  ) x where u <> o.reporter_id
  on conflict do nothing;
  perform _event(cid, 'duplicate', null, jsonb_build_object('of', of_id));
  perform _event(of_id, 'merged', null, jsonb_build_object('from', cid));
  perform _notify(array[c.reporter_id], cid, 'duplicate', 'Merged into #' || of_id || ': ' || c.title,
                  'You will get updates from #' || of_id);
end $$;

-- =====================================================================
-- SA office actions
-- =====================================================================
create or replace function public.list_workers() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when _is_staff() then coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.full_name, 'trade', p.trade, 'phone', p.phone,
      'open_jobs', (select count(*) from complaints c where c.assigned_worker = p.id and c.status in ('assigned','on_hold'))
    ) order by p.trade, p.full_name), '[]'::jsonb) else '[]'::jsonb end
  from profiles p where p.role = 'worker'
$$;

-- p: {worker_id?, contractor?:{name,phone,agency}, visit_at, visit_until, note}
create or replace function public.sa_assign(cid bigint, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid); wid uuid := nullif(p->>'worker_id','')::uuid; was_assigned boolean;
begin
  if not _is_staff() then raise exception 'SA office only'; end if;
  if c.status not in ('with_sa','assigned','on_hold') then raise exception 'Not ready for assignment'; end if;
  if wid is null and nullif(trim(p#>>'{contractor,name}'),'') is null then
    raise exception 'Pick a worker or enter the contract worker''s name';
  end if;
  if wid is not null and not exists(select 1 from profiles where id = wid and role = 'worker') then
    raise exception 'Unknown worker';
  end if;
  if nullif(p->>'visit_at','') is null then raise exception 'Set a visit time'; end if;
  was_assigned := c.status <> 'with_sa';
  update complaints set
    assigned_worker = wid,
    contractor = case when wid is null then p->'contractor' end,
    visit_at = (p->>'visit_at')::timestamptz,
    visit_until = nullif(p->>'visit_until','')::timestamptz,
    priority = coalesce(priority, 'medium'),
    due_at = coalesce(due_at, now() + _sla(coalesce(priority, 'medium'))),
    status = 'assigned', hold_reason = null, assigned_at = now(), updated_at = now()
  where id = cid;
  perform _event(cid, case when was_assigned then 'rescheduled' else 'assigned' end, nullif(trim(p->>'note'),''),
    jsonb_build_object('worker', (select full_name from profiles where id = wid),
                       'contractor', p#>>'{contractor,name}',
                       'visit_at', p->>'visit_at', 'visit_until', p->>'visit_until'));
  perform _notify(array[c.reporter_id] || array(select user_id from complaint_supporters where complaint_id = cid), cid, 'scheduled',
                  'Visit scheduled: ' || _label(c),
                  to_char((p->>'visit_at')::timestamptz at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM')
                  || coalesce(' – ' || to_char((nullif(p->>'visit_until',''))::timestamptz at time zone 'Asia/Kolkata', 'HH12:MI AM'), ''));
  if wid is not null then
    perform _notify(array[wid], cid, 'job', 'New job: ' || _label(c), 'Hostel ' || c.hostel_id || coalesce(', room ' || c.room, '') || coalesce(', ' || c.location, ''));
  end if;
  if c.assigned_worker is not null and c.assigned_worker is distinct from wid then
    perform _notify(array[c.assigned_worker], cid, 'unassigned', 'Job moved to someone else: ' || _label(c));
  end if;
end $$;

create or replace function public.set_on_hold(cid bigint, reason text) returns void
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid);
begin
  if not (_is_staff() or coalesce(c.assigned_worker = auth.uid(), false)) then raise exception 'Not allowed'; end if;
  if c.status <> 'assigned' then raise exception 'Only assigned jobs can go on hold'; end if;
  if nullif(trim(reason),'') is null then raise exception 'Give a reason (e.g. waiting for part)'; end if;
  update complaints set status = 'on_hold', hold_reason = reason, updated_at = now() where id = cid;
  perform _event(cid, 'on_hold', reason);
  perform _notify(array[c.reporter_id] || _hr_ids(c.hostel_id) || _sa_ids(), cid, 'on_hold', 'On hold: ' || _label(c), reason);
end $$;

create or replace function public.resume_job(cid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid);
begin
  if not (_is_staff() or coalesce(c.assigned_worker = auth.uid(), false)) then raise exception 'Not allowed'; end if;
  if c.status <> 'on_hold' then raise exception 'Not on hold'; end if;
  update complaints set status = 'assigned', hold_reason = null, updated_at = now() where id = cid;
  perform _event(cid, 'resumed');
  perform _notify(array[c.reporter_id], cid, 'resumed', 'Work resumed: ' || _label(c));
end $$;

-- Worker (photo required) or SA on behalf of a contract worker (photo optional)
create or replace function public.mark_work_done(cid bigint, note text default null, photo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare c complaints := _get(cid);
begin
  if not (_is_staff() or coalesce(c.assigned_worker = auth.uid(), false)) then raise exception 'Not allowed'; end if;
  if c.status not in ('assigned','on_hold') then raise exception 'Job is not open'; end if;
  if not _is_staff() and nullif(photo,'') is null then raise exception 'Add a photo of the finished work'; end if;
  update complaints set status = 'work_done', done_at = now(), updated_at = now(),
    completion_note = nullif(trim(note),''), completion_photo = nullif(photo,''), hold_reason = null
  where id = cid;
  perform _event(cid, 'work_done', nullif(trim(note),''), jsonb_build_object('photo', photo));
  perform _notify(array[c.reporter_id] || case when c.kind = 'common' then _hr_ids(c.hostel_id) else '{}'::uuid[] end,
                  cid, 'work_done', 'Please check: ' || _label(c), 'Worker marked this fixed. Confirm or reopen.');
end $$;

-- =====================================================================
-- Timetable / scheduling help
-- =====================================================================
create or replace function public.classes_on(sec text, d date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('start', start_time, 'end', end_time, 'label', label) order by start_time), '[]'::jsonb)
  from class_slots where upper(section) = upper(sec) and weekday = extract(isodow from d)::int
$$;

-- =====================================================================
-- Notifications
-- =====================================================================
create or replace function public.my_notifications(lim int default 50) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]'::jsonb)
  from (select * from notifications where user_id = auth.uid() order by created_at desc limit lim) n
$$;

create or replace function public.mark_notifications_read() returns void
language sql security definer set search_path = public as $$
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;

-- =====================================================================
-- Dashboard (no names)
-- =====================================================================
create or replace function public.dashboard_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  with c as (select * from complaints where status <> 'duplicate'),
  closed as (select * from c where status = 'resolved' and resolved_at > now() - interval '30 days')
  select jsonb_build_object(
    'open', (select count(*) from c where status not in ('resolved')),
    'overdue', (select count(*) from c where status in ('with_sa','assigned','on_hold') and due_at < now()),
    'resolved_30d', (select count(*) from closed),
    'avg_hours_30d', (select round(avg(extract(epoch from resolved_at - created_at)/3600)::numeric, 1) from closed),
    'within_sla_pct', (select round(100.0 * count(*) filter (where resolved_at <= due_at) / nullif(count(*),0)) from closed where due_at is not null),
    'avg_rating', (select round(avg(rating)::numeric, 1) from closed where rating is not null),
    'by_hostel', (select coalesce(jsonb_agg(x order by x->>'hostel_id'), '[]'::jsonb) from (
        select jsonb_build_object('hostel_id', h.id,
          'open', count(c.id) filter (where c.status <> 'resolved'),
          'overdue', count(c.id) filter (where c.status in ('with_sa','assigned','on_hold') and c.due_at < now()),
          'resolved', count(c.id) filter (where c.status = 'resolved' and c.resolved_at > now() - interval '30 days')) x
        from hostels h left join c on c.hostel_id = h.id group by h.id having count(c.id) > 0) s),
    'by_category', (select coalesce(jsonb_object_agg(category, n), '{}'::jsonb) from (
        select category, count(*) n from c where status <> 'resolved' group by category) s),
    'by_priority', (select coalesce(jsonb_object_agg(coalesce(priority::text,'untriaged'), n), '{}'::jsonb) from (
        select priority, count(*) n from c where status <> 'resolved' group by priority) s)
  )
$$;

-- =====================================================================
-- Admin
-- =====================================================================
create or replace function public.admin_people(q text default '') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(_role(), '') <> 'admin' then raise exception 'Admin only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'email', p.email, 'full_name', p.full_name, 'role', p.role, 'trade', p.trade,
      'hostel_id', p.hostel_id, 'room', p.room, 'phone', p.phone,
      'hr_hostels', coalesce((select jsonb_agg(hostel_id order by hostel_id) from hr_assignments where user_id = p.id), '[]'::jsonb)
    ) order by p.role <> 'admin', p.role, p.full_name), '[]'::jsonb)
    from (select * from profiles p
          where q = '' or p.email ilike '%' || q || '%' or p.full_name ilike '%' || q || '%'
             or p.role <> 'student' or exists(select 1 from hr_assignments h where h.user_id = p.id)
          order by p.role, p.full_name limit 200) p);
end $$;

create or replace function public.admin_set_person(uid uuid, new_role text, new_trade text default null, hr int[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(_role(), '') <> 'admin' then raise exception 'Admin only'; end if;
  if uid = auth.uid() and new_role <> 'admin' then raise exception 'You cannot remove your own admin role'; end if;
  update profiles set role = new_role, trade = case when new_role = 'worker' then new_trade end where id = uid;
  delete from hr_assignments where user_id = uid;
  insert into hr_assignments(user_id, hostel_id) select uid, unnest(coalesce(hr, '{}'));
end $$;

-- Add a worker who has no institute email (permanent staff): admin creates them in
-- Supabase Auth → Users, then sets role here. Contract workers need no account.

create or replace function public.admin_set_sla(pr priority_t, h int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(_role(), '') <> 'admin' then raise exception 'Admin only'; end if;
  update sla_hours set hours = h where priority = pr;
end $$;

-- rows: [{section, weekday, start, end, label}]
create or replace function public.admin_import_timetable(rows_ jsonb, replace_all boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if coalesce(_role(), '') <> 'admin' then raise exception 'Admin only'; end if;
  if replace_all then delete from class_slots; end if;
  insert into class_slots(section, weekday, start_time, end_time, label)
  select upper(r->>'section'), (r->>'weekday')::int, (r->>'start')::time, (r->>'end')::time, r->>'label'
  from jsonb_array_elements(rows_) r;
  get diagnostics n = row_count;
  return n;
end $$;

-- rows: [{email, full_name, hostel_id, room, section}]
create or replace function public.admin_import_residents(rows_ jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if coalesce(_role(), '') <> 'admin' then raise exception 'Admin only'; end if;
  insert into residents(email, full_name, hostel_id, room, section)
  select lower(r->>'email'), r->>'full_name', nullif(r->>'hostel_id','')::int, r->>'room', upper(r->>'section')
  from jsonb_array_elements(rows_) r
  on conflict (email) do update set full_name = excluded.full_name, hostel_id = excluded.hostel_id,
                                    room = excluded.room, section = excluded.section;
  get diagnostics n = row_count;
  return n;
end $$;

-- =====================================================================
-- Scheduled maintenance: escalate overdue, remind HR, auto-close
-- Runs every 15 minutes via pg_cron (see bottom).
-- =====================================================================
create or replace function public.run_maintenance() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r complaints; esc int := 0; rem int := 0; closed int := 0;
begin
  for r in select * from complaints where status in ('with_sa','assigned','on_hold') and due_at < now() and escalated_at is null loop
    update complaints set escalated_at = now() where id = r.id;
    insert into complaint_events(complaint_id, type, meta) values (r.id, 'overdue', jsonb_build_object('due_at', r.due_at));
    perform _notify(_hr_ids(r.hostel_id) || _sa_ids() || _admin_ids(), r.id, 'overdue', 'OVERDUE: ' || _label(r),
                    upper(coalesce(r.priority::text,'')) || ' deadline passed');
    esc := esc + 1;
  end loop;

  for r in select * from complaints where status = 'submitted' and reminded_at is null
             and created_at < now() - make_interval(hours => coalesce((_setting('triage_reminder_hours') #>> '{}')::int, 12)) loop
    update complaints set reminded_at = now() where id = r.id;
    perform _notify(_hr_ids(r.hostel_id), r.id, 'reminder', 'Waiting for priority: ' || _label(r));
    rem := rem + 1;
  end loop;

  for r in select * from complaints where status = 'work_done'
             and done_at < now() - make_interval(hours => coalesce((_setting('auto_close_hours') #>> '{}')::int, 72)) loop
    update complaints set status = 'resolved', resolved_at = now(), updated_at = now() where id = r.id;
    insert into complaint_events(complaint_id, type) values (r.id, 'auto_closed');
    closed := closed + 1;
  end loop;

  delete from board_posts where deleted_at < now() - interval '30 days';
  return jsonb_build_object('escalated', esc, 'reminded', rem, 'auto_closed', closed);
end $$;


-- =====================================================================
-- Hostel notice board (+ TV display screen)
-- Water quality (TDS/pH, cooler cleaning), planned outages, scheduled work, notices.
-- HR posts for their hostel; SA office and Infra Sec post for any or all hostels.
-- =====================================================================
create table if not exists public.display_tokens (
  hostel_id int primary key references public.hostels(id),
  token     text not null
);
alter table public.display_tokens enable row level security;   -- no policies: never readable directly
alter table public.profiles add column if not exists board_seen_at timestamptz not null default now();

create table if not exists public.board_posts (
  id         bigint generated always as identity primary key,
  hostel_id  int references public.hostels(id),          -- null = every hostel
  kind       text not null check (kind in ('water','outage','work','notice')),
  title      text not null check (length(title) between 3 and 140),
  body       text check (length(body) <= 2000),
  data       jsonb not null default '{}'::jsonb,
  -- water:  {location, tds, ph, tested_on (date), tested_by, last_cleaned (date), next_cleaning (date)}
  -- outage: {utility: power|water|network|other}
  -- work:   {work: pest|tank|painting|repair|other, action: what residents should do}
  starts_at  timestamptz,
  ends_at    timestamptz,                                 -- outage/work/notice disappear after this
  pinned     boolean not null default false,
  photos     text[] not null default '{}',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists board_hostel on public.board_posts(hostel_id, created_at desc);
alter table public.board_posts add column if not exists deleted_at timestamptz;   -- removed posts stay 30 days, restorable
alter table public.board_posts add column if not exists deleted_by uuid references public.profiles(id);
alter table public.board_posts enable row level security;   -- read/write only through functions below

create or replace function public._can_post(h int) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(_role() in ('sa','admin'), false) or (h is not null and _is_hr_of(h))
$$;

create or replace function public._can_read_board(h int) returns boolean
language sql stable security definer set search_path = public as $$
  select _sees_all() or _is_hr_of(h)
      or coalesce((select hostel_id from profiles where id = auth.uid()) = h, false)
$$;

create or replace function public.board_post(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare h int := nullif(p->>'hostel_id','')::int; k text := p->>'kind'; t text := nullif(trim(p->>'title'),'');
        d jsonb := coalesce(p->'data','{}'::jsonb); sa timestamptz := nullif(p->>'starts_at','')::timestamptz;
        ea timestamptz := nullif(p->>'ends_at','')::timestamptz; nid bigint;
begin
  if not _can_post(h) then
    raise exception '%', case when h is null then 'Only SA office or Infra Sec can post to all hostels'
                              else 'You can only post for hostels you represent' end;
  end if;
  if k not in ('water','outage','work','notice') then raise exception 'Unknown post type'; end if;
  if k = 'water' then
    if nullif(trim(d->>'location'),'') is null then raise exception 'Which cooler / tap was tested?'; end if;
    if (d->>'tds') is null or (d->>'tds') !~ '^\d+(\.\d+)?$' then raise exception 'Enter the TDS reading in ppm'; end if;
    if h is null then raise exception 'Water tests belong to one hostel'; end if;
    t := coalesce(t, 'Water test: ' || trim(d->>'location'));
  end if;
  if k = 'outage' and (sa is null or ea is null) then raise exception 'Give start and end time'; end if;
  if ea is not null and sa is not null and ea <= sa then raise exception 'End must be after start'; end if;
  if t is null then raise exception 'Add a title'; end if;
  insert into board_posts(hostel_id, kind, title, body, data, starts_at, ends_at, pinned, photos, created_by)
  values (h, k, t, nullif(trim(p->>'body'),''), d, sa, ea, coalesce((p->>'pinned')::boolean, false),
          coalesce(array(select jsonb_array_elements_text(p->'photos')), '{}'), auth.uid())
  returning id into nid;
  return nid;
end $$;

-- Remove = move to the bin. Restorable for 30 days by the author, whoever removed it, or anyone who can post there.
create or replace function public.board_delete(pid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare b board_posts;
begin
  select * into b from board_posts where id = pid and deleted_at is null;
  if b.id is null then raise exception 'Post not found'; end if;
  if not (coalesce(b.created_by = auth.uid(), false) or coalesce(_role() in ('sa','admin'), false)) then
    raise exception 'Only the author, SA office or Infra Sec can remove this';
  end if;
  update board_posts set deleted_at = now(), deleted_by = auth.uid() where id = pid;
end $$;

create or replace function public.board_restore(pid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare b board_posts;
begin
  select * into b from board_posts where id = pid and deleted_at is not null;
  if b.id is null then raise exception 'Nothing to restore'; end if;
  if b.deleted_at < now() - interval '30 days' then raise exception 'Removed more than 30 days ago'; end if;
  if not (coalesce(b.created_by = auth.uid(), false) or coalesce(b.deleted_by = auth.uid(), false) or _can_post(b.hostel_id)) then
    raise exception 'Not allowed';
  end if;
  update board_posts set deleted_at = null, deleted_by = null where id = pid;
end $$;

-- Recently removed posts for a hostel's board (only for people who can post there)
create or replace function public.board_removed(h int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (_can_post(h) or exists(select 1 from board_posts where created_by = auth.uid() and deleted_at is not null)) then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', b.id, 'hostel_id', b.hostel_id, 'kind', b.kind, 'title', b.title, 'data', b.data, 'created_at', b.created_at,
      'deleted_at', b.deleted_at, 'author', (select full_name from profiles where id = b.created_by),
      'removed_by', (select full_name from profiles where id = b.deleted_by),
      'purge_at', b.deleted_at + interval '30 days') order by b.deleted_at desc)
    from board_posts b
    where b.deleted_at > now() - interval '30 days' and (b.hostel_id = h or b.hostel_id is null)
      and (_can_post(b.hostel_id) or b.created_by = auth.uid())), '[]'::jsonb);
end $$;

-- Everything a hostel's board shows. public_ = true strips names (used by the TV screen).
create or replace function public._board_json(h int, public_ boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'hostel_id', h,
    'generated_at', now(),
    'water', coalesce((select jsonb_agg(w order by w->>'location') from (
        select distinct on (lower(trim(b.data->>'location')))
          jsonb_build_object('id', b.id, 'location', trim(b.data->>'location'), 'tds', (b.data->>'tds')::numeric,
            'ph', nullif(b.data->>'ph','')::numeric, 'tested_on', coalesce(nullif(b.data->>'tested_on',''), b.created_at::date::text),
            'tested_by', b.data->>'tested_by', 'last_cleaned', nullif(b.data->>'last_cleaned',''),
            'next_cleaning', nullif(b.data->>'next_cleaning',''), 'photos', to_jsonb(b.photos), 'body', b.body,
            'history', (select jsonb_agg(jsonb_build_object('tds', (x.data->>'tds')::numeric,
                          'tested_on', coalesce(nullif(x.data->>'tested_on',''), x.created_at::date::text)) order by x.created_at desc)
                        from (select * from board_posts x where x.kind = 'water' and x.hostel_id = h and x.deleted_at is null
                              and lower(trim(x.data->>'location')) = lower(trim(b.data->>'location'))
                              order by x.created_at desc limit 6) x)) w
        from board_posts b where b.kind = 'water' and b.hostel_id = h and b.deleted_at is null
        order by lower(trim(b.data->>'location')), coalesce(nullif(b.data->>'tested_on',''), b.created_at::date::text) desc, b.created_at desc) s), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(jsonb_build_object(
          'id', b.id, 'hostel_id', b.hostel_id, 'kind', b.kind, 'title', b.title, 'body', b.body, 'data', b.data,
          'starts_at', b.starts_at, 'ends_at', b.ends_at, 'pinned', b.pinned, 'photos', to_jsonb(b.photos), 'created_at', b.created_at,
          'author', case when public_ then null else (select full_name from profiles where id = b.created_by) end,
          'author_role', (select case when exists(select 1 from hr_assignments where user_id = b.created_by) and role = 'student' then 'hr' else role end
                          from profiles where id = b.created_by),
          'mine', b.created_by = auth.uid(),
          'live', b.starts_at is not null and b.starts_at <= now() and (b.ends_at is null or b.ends_at > now()))
        order by b.pinned desc, (b.starts_at is not null and b.starts_at <= now() and (b.ends_at is null or b.ends_at > now())) desc,
                 coalesce(b.starts_at, b.created_at) asc)
      from board_posts b
      where b.kind <> 'water' and b.deleted_at is null and (b.hostel_id = h or b.hostel_id is null)
        and (b.ends_at is null or b.ends_at > now())
        and (b.kind <> 'notice' or b.ends_at is not null or b.created_at > now() - interval '30 days' or b.pinned)), '[]'::jsonb),
    'issues', coalesce((select jsonb_agg(jsonb_build_object(
          'id', c.id, 'title', c.title, 'location', c.location, 'category', c.category, 'status', c.status, 'priority', c.priority,
          'visit_at', c.visit_at, 'due_at', c.due_at,
          'overdue', c.due_at < now() and c.status in ('with_sa','assigned','on_hold'),
          'supporters', (select count(*) from complaint_supporters s where s.complaint_id = c.id))
        order by case c.priority when 'sos' then 0 when 'urgent' then 1 when 'medium' then 2 when 'low' then 3 else 4 end, c.created_at)
      from complaints c where c.hostel_id = h and c.kind = 'common' and c.status not in ('resolved','duplicate')), '[]'::jsonb),
    'hrs', coalesce((select jsonb_agg(jsonb_build_object('name', p.full_name, 'room', case when public_ then null else p.room end) order by p.full_name)
      from hr_assignments a join profiles p on p.id = a.user_id where a.hostel_id = h), '[]'::jsonb),
    'month', (select jsonb_build_object(
        'raised', count(*) filter (where created_at > now() - interval '30 days'),
        'resolved', count(*) filter (where status = 'resolved' and resolved_at > now() - interval '30 days'),
        'avg_hours', round((avg(extract(epoch from resolved_at - created_at)/3600) filter (where status = 'resolved' and resolved_at > now() - interval '30 days'))::numeric, 1),
        'on_time_pct', round(100.0 * count(*) filter (where status = 'resolved' and resolved_at > now() - interval '30 days' and resolved_at <= due_at)
                       / nullif(count(*) filter (where status = 'resolved' and resolved_at > now() - interval '30 days' and due_at is not null), 0)))
      from complaints where hostel_id = h and status <> 'duplicate')
  )
$$;

create or replace function public.board_view(h int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _can_read_board(h) then raise exception 'You can only see your own hostel''s board'; end if;
  return _board_json(h, false);
end $$;

-- New posts for my hostel(s) since I last opened the board
create or replace function public.board_unseen() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from board_posts b, profiles me
  where me.id = auth.uid() and b.deleted_at is null and b.created_at > me.board_seen_at and b.created_by is distinct from me.id
    and (b.hostel_id is null or b.hostel_id = me.hostel_id
         or b.hostel_id in (select hostel_id from hr_assignments where user_id = me.id))
    and (b.ends_at is null or b.ends_at > now())
$$;

create or replace function public.board_mark_seen() returns void
language sql security definer set search_path = public as $$
  update profiles set board_seen_at = now() where id = auth.uid()
$$;

-- TV screen at the hostel entrance: no login, but needs the hostel's secret token
create or replace function public.public_board(h int, token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if token is null or length(token) < 16
     or not exists(select 1 from display_tokens where hostel_id = h and display_tokens.token = public_board.token) then
    raise exception 'Invalid display link';
  end if;
  return _board_json(h, true);
end $$;

create or replace function public.admin_display_token(h int, rotate boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare tok text;
begin
  if coalesce(_role(), '') <> 'admin' then raise exception 'Admin only'; end if;
  select token into tok from display_tokens where hostel_id = h;
  if tok is null or rotate then
    tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    insert into display_tokens(hostel_id, token) values (h, tok)
    on conflict (hostel_id) do update set token = excluded.token;
  end if;
  return tok;
end $$;

-- ---------- Permissions ----------
revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.run_maintenance() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
-- the TV screen is the only thing a logged-out browser can call
grant execute on function public.public_board(int, text) to anon;
