# TickIT
### IIM Lucknow hostel grievance portal — *Raise it once. Tick it off when it's fixed.*

**TickIT**: every complaint is a ticket, and it only closes when the student ticks it off as fixed. The capital IT is a nod to the Infrastructure & IT Secretary's portal. The mark is a teal tick. Theme: deep indigo (`#16123a`) with a teal accent (`#14b8a6`); change both in `web/src/index.css` (`--navy`, `--accent`).

If Team Synapse adopts it, set `VITE_CREDIT="Built with Team Synapse"` (or whatever they prefer) and the line appears on the login screen and sidebar. Leave it empty until they've agreed.

A mobile-first web app for hostel maintenance complaints at IIM Lucknow.
Student → Hostel Rep (HR) → SA Office → worker, with deadlines, escalation, email alerts and an English/Hindi toggle. Each hostel also gets a **notice board** (water quality, outages, scheduled work, notices) and a no-login **TV screen** for the hostel entrance.

Everything runs on free tiers: **Supabase** (database, login, photo storage, scheduled jobs), **Brevo** (email), **Vercel or Netlify** (hosting).

```
hostel-portal/
├── web/                         React + Vite frontend
│   └── src/
│       ├── api/demo.js          demo backend (browser storage, role switcher)
│       ├── api/supabase.js      live backend
│       ├── screens/             Home, New, Detail, HR queue, SA desk, Worker jobs, Board, Display (TV), Dashboard, Admin, Alerts
│       └── i18n/en.js, hi.js    all UI text (English / Hindi)
└── supabase/
    ├── schema.sql               tables, security rules, every workflow step as a database function
    ├── storage_and_cron.sql     photo bucket + 15-minute escalation job
    ├── functions/send-email/    emails each notification via Brevo
    └── tests/                   105-check workflow + board test (runs on plain Postgres)
```

## 1. Try it in 30 seconds (demo mode)

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173. With no Supabase keys set, the app runs in **demo mode**: sample data lives in your browser, and the purple bar at the top lets you switch between student, HR, Infra Sec, SA office and worker. Use **Reset demo data** in that menu to start over.

`npm run build:single` makes one self-contained `dist-single/index.html` you can send to anyone. It always runs in demo mode.

## 2. Go live (about 30 minutes, all free)

### a) Supabase project
1. Create a project at supabase.com (free plan). Region: Mumbai (`ap-south-1`).
2. **Database → Extensions** → enable `pg_cron`.
3. **SQL Editor** → paste and run `supabase/schema.sql`, then `supabase/storage_and_cron.sql`.

### b) Email (Brevo, 300 mails/day free)
1. Sign up at brevo.com. Under **Senders**, add and verify the Gmail/Outlook address you'll send from. No domain needed.
2. **SMTP & API** → create an SMTP key and an API key.
3. In Supabase, go to **Authentication → Emails → SMTP Settings** and enable custom SMTP:
   host `smtp-relay.brevo.com`, port `587`, user = your Brevo login, password = SMTP key, sender = the verified address.
   (Supabase's built-in mailer only sends to project members, so this step is required for students to log in.)
4. **Authentication → Emails → Templates → Magic Link**: replace the body with something like
   `Your Hostel Portal code is <b>{{ .Token }}</b>. It expires in 1 hour.`
   The app asks for the 6-digit code, so the template must include `{{ .Token }}`.
5. **Authentication → Providers → Email**: keep it enabled. Turn **Confirm email** off (the code itself proves the email).

Login only accepts `@iiml.ac.in`. A database trigger enforces this. To change the domain, update the row in `app_settings` and set `VITE_ALLOWED_DOMAIN`.

### c) Email notifications (edge function)
1. **Edge Functions → Deploy a new function → Via editor**, name it `send-email`, and paste `supabase/functions/send-email/index.ts`.
   (Or with the CLI: `supabase functions deploy send-email`.)
2. **Edge Functions → Secrets**: add `BREVO_API_KEY`, `SENDER_EMAIL`, `SENDER_NAME` (e.g. *TickIT (IIM Lucknow)*), and `APP_URL` (your Vercel URL, set it after step d).
3. **Database → Webhooks → Create**: table `notifications`, event `INSERT`, type **Supabase Edge Functions** → `send-email`.

### d) Frontend on GitHub Pages (free; already wired up)
1. Push this folder to a GitHub repo (public, for free Pages hosting).
2. Repo **Settings → Pages → Source: GitHub Actions**.
3. Every push to `main` builds `web/` and publishes it at `https://<your-username>.github.io/<repo>/` (see the Actions tab).
4. With no secrets it runs in **demo mode**. To go live, add repo secrets **VITE_SUPABASE_URL** and **VITE_SUPABASE_ANON_KEY** (Settings → Secrets and variables → Actions), then re-run the workflow. Optional repo variable **VITE_CREDIT** for the credit line.
5. Set `APP_URL` in the Supabase edge function secrets to the Pages URL, so email links point to it.

### d′) Or on Vercel / Netlify
1. Push this folder to GitHub.
2. Go to vercel.com → **Add New Project** → import the repo → **Root directory: `web`**. Vite is auto-detected.
3. Environment variables (from Supabase → Project Settings → API):
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = `anon` public key
4. Deploy. Then set `APP_URL` in the edge function secrets to this URL.

The app uses hash routes (`/#/c/1042`), so no rewrite rules are needed. Adding `?demo` to the live URL still opens demo mode, which is handy for pitching.

### e) Make yourself admin
Log in once with your institute email, then run this in the SQL Editor:
```sql
update profiles set role = 'admin' where email = 'pgp42xxx@iiml.ac.in';
```
From the **Admin** screen you can then:
- **Assign roles**: SA office staff → `SA office`. Anyone who should only watch (estate office, IT, other council members) → `Viewer`. HRs stay `Student` and get **HR for hostels** ticked (one hostel can have several HRs). The Infra Secretary is `Admin`: sees everything, gets SOS and overdue alerts, manages settings, but does not triage (HR's job) or assign workers (SA's job).
- **Permanent workers**: add them in Supabase → Authentication → Users → *Add user* with any email they can read, then set role `Worker` and their trade in Admin. Contract workers need no account: SA picks *Contract worker* and prints the job card PDF.
- **Upload the class timetable** (CSV: `section,weekday,start,end,label`, where weekday 1 = Monday). This drives the clash warning when SA schedules a visit.
- **Upload the resident directory** (optional, CSV: `email,full_name,hostel_id,room,section`). Profiles auto-fill on first login. Keep that CSV out of GitHub.
- **Edit deadlines** (default SOS 2h, Urgent 12h, Medium 48h, Low 7d).
- **TV display screens**: one secret link per hostel. Open it on a TV or tablet at the hostel entrance (browser in full-screen/kiosk mode). No login, no names or room numbers, refreshes every 5 minutes. **New link** kills the old one if it leaks.

## How it works

| Step | Who | What happens |
|---|---|---|
| File | Student | Room or common area, category, photo, free times, "OK to enter". **SOS** skips HR and alerts SA + HRs. |
| Me too | Hostel-mates | Common-area issues show to the whole hostel. Supporting one bumps it up the queue. |
| Triage | HR | Sets priority (auto-forwards to SA), sends back for info, or merges a duplicate. Cannot reject. |
| Assign | SA office | Picks a worker (best trade match preselected) or a contract worker, and schedules a visit with a class-clash check. Job card PDF. |
| Fix | Worker | Sees jobs for today and upcoming. Can put on hold (waiting for parts) or mark done **with a photo**. |
| Verify | Student | Confirms and rates 1–5, or reopens with a reason (fresh deadline). |
| Auto | System, every 15 min | Missed deadline → HR + SA alerted once. HR hasn't triaged within 12h → reminder. No reply 72h after "done" → auto-closed. |

### Keeping duplicates down
- **While filing a common-area problem**: as the student types, the app looks for open common-area issues in their hostel with the same category or overlapping words ("cooler", "3rd floor"), plus their own open complaints. It shows them with a **Me too** button and the submit button changes to "None of these — submit mine". Room complaints skip this check.
- **Same person, same title** while the first is still open: blocked.
- **HR merge**: anything that slips through, HR marks as a duplicate of the original. Its reporter and supporters become Me-toos on the original and get its updates.
- **Hostel-mates find out without opening the app hunting for it**: when HR confirms a common-area issue, everyone else in that hostel gets an in-app alert ("In your hostel: … Same problem? Tap Me too"). This is deliberately not emailed (Brevo's 300/day would run out). It also shows on the Board and the entrance TV, and anyone in the hostel can push it to the hostel WhatsApp group with **Share in hostel WhatsApp group** (a plain wa.me link, no API cost).

### Notice board

| Card | Who posts | What it shows |
|---|---|---|
| Water quality | HR (own hostel), SA, Infra Sec | Latest TDS and pH per cooler, colour-coded against BIS IS 10500 (TDS ≤ 500 ppm acceptable, ≤ 2000 max; pH 6.5–8.5), last readings, last and next cleaning (red when cleaning is overdue), photo of the lab report |
| Planned outages | same | Power / water / Wi-Fi off with start and end. Shown as **Happening now** while live, and disappears once over |
| Scheduled work | same | Pest control, tank cleaning, painting, repairs, with what residents should do ("keep rooms unlocked 10–12") |
| Notices | same | Free text, pin to top, optional expiry. SA and Infra Sec can post to all hostels at once |
| Known issues | automatic | Open common-area complaints in that hostel with status, so people tap Me too instead of re-filing |
| Hostel Reps | automatic | Who to go to |
| Last 30 days | automatic | Raised, fixed, average fix time, % on time for that hostel |

Removed posts go to **Recently removed** on that board for 30 days, showing who removed them; the author, whoever removed it, that hostel's HR, SA or Infra Sec can **Restore**. After 30 days the 15-minute job deletes them for good.

The board opens with every section folded into a one-line summary (e.g. "Drinking water: 1 above limit · 2 OK · last tested 29 Nov"); tap a section to open it, one at a time. TDS numbers only show inside the opened water section. Live outages ("Happening now") stay open at the top.

Residents see their own hostel's board, with a badge for new posts. HRs see the hostels they represent; SA, Infra Sec and viewers see all.

All rules live in the database functions in `schema.sql`, so nobody can skip a step by calling the API directly. Tables are read-protected with row-level security: students see their own complaints plus common ones in their hostel; HRs see their hostels; SA, viewers and admin see everything; workers see their jobs. The dashboard shows counts only, no names.

## Tests

**Use-case tests (35, through the real UI).** One test per thing the portal must do: students filing, HR priority/send-back/merge, multiple HRs, SOS, deadlines, several SA clerks, class-clash scheduling, contract job cards, worker hold/photo, verify/reopen/rate, escalation, auto-close, Infra Sec ≠ HR, notice board, restore bin, TV screen, hostel alerts, Hindi coverage, phone and desktop layout.
```bash
cd web && npm run build && npx vite preview --port 4173      # leave running
pip install playwright pillow && playwright install chromium  # once
python3 tests/e2e/use_cases.py                                 # writes tests/e2e/REPORT.md
```

**Database tests (105).**
```bash
# needs a local Postgres 16 on /tmp:5433 (user postgres) and: pip install psycopg2-binary
python3 supabase/tests/test_workflow.py
```
This runs 105 checks covering every transition, permission, board rule and scheduled job, using a small stand-in for Supabase's auth.

## Free-tier notes
- Supabase pauses a free project after 7 days with no traffic. One click in the dashboard wakes it. Daily use keeps it awake.
- Brevo free tier: 300 emails/day. Each event emails only the people involved, so this goes a long way. If you hit the limit, in-app alerts still work.
- Photos are compressed on the phone to roughly 150–300 KB before upload (Supabase's free storage is 1 GB). The photo bucket is public-read with random file names. These are photos of taps and switchboards, not people.

## Changing text or adding Hindi
All visible text is in `web/src/i18n/en.js` and `hi.js` (same keys). Category, status and priority names live there too.
Server error messages are translated in `web/src/i18n/errors_hi.js` (English text → Hindi; `{x}` marks the part that varies). If you add a new `raise exception` in `schema.sql`, add its Hindi there.
What students type (titles, descriptions) stays in their language; in Hindi mode each complaint has a "हिंदी में पढ़ें" button that opens Google Translate.
