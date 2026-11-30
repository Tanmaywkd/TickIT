// Demo backend: same rules as supabase/schema.sql, stored in localStorage.
// Lets you pitch the portal with zero setup and switch between roles.
import { compressImage, blobToDataURL } from "../lib/image.js";
import { DEFAULT_SLA } from "../lib/constants.js";

const KEY = "hgp_demo_v4";
const H = 3600000;
const now = () => new Date().toISOString();
const ago = (h) => new Date(Date.now() - h * H).toISOString();
const ahead = (h) => new Date(Date.now() + h * H).toISOString();
const clone = (x) => JSON.parse(JSON.stringify(x));
const fail = (m) => { throw new Error(m); };

// IST helpers for seed visit slots
const istAt = (daysAhead, hhmm) => {
  const d = new Date(Date.now() + daysAhead * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return new Date(`${d}T${hhmm}:00+05:30`).toISOString();
};

function seed() {
  const U = (id, email, full_name, extra = {}) => ({ id, email, full_name, phone: null, hostel_id: null, room: null, section: null, role: "student", trade: null, lang: "en", ...extra });
  const users = [
    U("u-riya", "pgp42101@iiml.ac.in", "Riya Sharma", { hostel_id: 9, room: "914", section: "H", phone: "98100 00001" }),
    U("u-kabir", "pgp42102@iiml.ac.in", "Kabir Rao", { hostel_id: 9, room: "931", section: "E", phone: "98100 00002" }),
    U("u-aditi", "pgp42103@iiml.ac.in", "Aditi Nair", { hostel_id: 12, room: "1244", section: "B", phone: "98100 00003" }),
    U("u-arjun", "pgp42104@iiml.ac.in", "Arjun Mehta", { hostel_id: 9, room: "903", section: "C", phone: "98100 00004" }),
    U("u-sneha", "pgp41105@iiml.ac.in", "Sneha Iyer", { hostel_id: 12, room: "1210", section: "A", phone: "98100 00005" }),
    U("u-verma", "sa.office@iiml.ac.in", "R. K. Verma (SA Office)", { role: "sa", phone: "0522 000 0001" }),
    U("u-pooja", "sa.desk2@iiml.ac.in", "Pooja Singh (SA Office)", { role: "sa" }),
    U("u-ramesh", "ramesh.elec@iiml.ac.in", "Ramesh Kumar", { role: "worker", trade: "electrical", phone: "99000 11111", lang: "hi" }),
    U("u-suresh", "suresh.plumb@iiml.ac.in", "Suresh Yadav", { role: "worker", trade: "plumbing", phone: "99000 22222", lang: "hi" }),
    U("u-salim", "salim.carp@iiml.ac.in", "Mohd. Salim", { role: "worker", trade: "carpentry", phone: "99000 33333", lang: "hi" }),
    U("u-anil", "anil.it@iiml.ac.in", "Anil (IT)", { role: "worker", trade: "network", phone: "99000 44444" }),
    U("u-admin", "infrasec@iiml.ac.in", "Infra Secretary", { role: "admin", hostel_id: 9, room: "922", section: "H" }),
  ];
  const hr = [{ user_id: "u-arjun", hostel_id: 9 }, { user_id: "u-sneha", hostel_id: 12 }];
  const class_slots = [];
  for (const section of ["A", "B", "C", "D", "E", "F", "G", "H", "I"])
    for (let wd = 1; wd <= 5; wd++)
      for (const [i, [s, e]] of [["08:45", "10:15"], ["10:30", "12:00"], ["14:00", "15:30"]].entries())
        if ((wd + section.charCodeAt(0) + i) % 5 !== 0) class_slots.push({ section, weekday: wd, start_time: s, end_time: e, label: "Class (sample)" });

  const st = { v: 4, seq: 1000, board: [], bseq: 0, tokens: {}, users, hr, complaints: [], supporters: [], events: [], notifications: [], class_slots, sla: { ...DEFAULT_SLA }, residents: [], current: null };

  // ---- seed complaints across every stage ----
  const add = (c, evs) => {
    const id = ++st.seq;
    st.complaints.push({
      id, kind: "personal", description: null, room: null, location: null, sos_requested: false, priority: null, status: "submitted",
      availability: {}, photos: [], assigned_worker: null, contractor: null, visit_at: null, visit_until: null, duplicate_of: null,
      due_at: null, escalated_at: null, reminded_at: null, hold_reason: null, completion_photo: null, completion_note: null,
      rating: null, feedback: null, reopen_count: 0, updated_at: c.created_at, triaged_at: null, assigned_at: null, done_at: null, resolved_at: null,
      ...c,
    });
    for (const [type, actor, at, note, meta] of evs) st.events.push({ complaint_id: id, actor_id: actor, type, note: note ?? null, meta: meta ?? {}, created_at: at });
    return id;
  };
  add({ category: "electrical", title: "Tube light over desk not working", description: "Flickers for a few seconds and goes off.", hostel_id: 9, room: "914", reporter_id: "u-riya", created_at: ago(1.5), availability: { slots: ["wk_eve"], enter_ok: true } },
      [["submitted", "u-riya", ago(1.5)]]);
  const cooler = add({ kind: "common", category: "appliance", title: "Water cooler on 2nd floor not cooling", location: "2nd floor, near stairs", hostel_id: 9, reporter_id: "u-kabir", created_at: ago(20),
      priority: "urgent", status: "with_sa", triaged_at: ago(18), due_at: ago(6), escalated_at: ago(6) },
      [["submitted", "u-kabir", ago(20)], ["prioritised", "u-arjun", ago(18), null, { priority: "urgent" }], ["overdue", null, ago(6)]]);
  st.supporters.push({ complaint_id: cooler, user_id: "u-riya" }, { complaint_id: cooler, user_id: "u-arjun" }, { complaint_id: cooler, user_id: "u-admin" });
  add({ category: "plumbing", title: "Bathroom tap leaking continuously", hostel_id: 12, room: "1244", reporter_id: "u-aditi", created_at: ago(26),
      priority: "medium", status: "assigned", triaged_at: ago(25), due_at: ahead(23), assigned_worker: "u-suresh", assigned_at: ago(3),
      visit_at: istAt(1, "17:00"), visit_until: istAt(1, "19:00"), availability: { slots: ["wk_eve", "weekend"], enter_ok: false } },
      [["submitted", "u-aditi", ago(26)], ["prioritised", "u-sneha", ago(25), null, { priority: "medium" }], ["assigned", "u-verma", ago(3), null, { worker: "Suresh Yadav" }]]);
  add({ category: "network", title: "LAN port dead, Wi-Fi drops at night", hostel_id: 9, room: "931", reporter_id: "u-kabir", created_at: ago(40),
      priority: "medium", status: "on_hold", triaged_at: ago(39), due_at: ahead(8), assigned_worker: "u-anil", assigned_at: ago(30),
      visit_at: istAt(0, "16:00"), hold_reason: "New LAN switch ordered, arriving Monday" },
      [["submitted", "u-kabir", ago(40)], ["prioritised", "u-arjun", ago(39), null, { priority: "medium" }], ["assigned", "u-verma", ago(30), null, { worker: "Anil (IT)" }], ["on_hold", "u-anil", ago(6), "New LAN switch ordered, arriving Monday"]]);
  add({ category: "carpentry", title: "Cupboard door hinge broken", hostel_id: 9, room: "914", reporter_id: "u-riya", created_at: ago(50),
      priority: "low", status: "work_done", triaged_at: ago(49), due_at: ahead(118), assigned_worker: "u-salim", assigned_at: ago(30), visit_at: ago(4), done_at: ago(2),
      completion_note: "Replaced both hinges" },
      [["submitted", "u-riya", ago(50)], ["prioritised", "u-arjun", ago(49), null, { priority: "low" }], ["assigned", "u-pooja", ago(30), null, { worker: "Mohd. Salim" }], ["work_done", "u-salim", ago(2), "Replaced both hinges"]]);
  add({ category: "electrical", title: "Sparking from switchboard near bed", hostel_id: 12, room: "1244", reporter_id: "u-aditi", created_at: ago(0.4), sos_requested: true,
      priority: "sos", status: "with_sa", triaged_at: ago(0.4), due_at: ahead(1.6) },
      [["submitted_sos", "u-aditi", ago(0.4)]]);
  add({ category: "pest", title: "Ants near window", hostel_id: 9, room: "931", reporter_id: "u-kabir", created_at: ago(5), status: "needs_info" },
      [["submitted", "u-kabir", ago(5)], ["sent_back", "u-arjun", ago(4), "Is it inside the room or on the outside ledge? Add a photo if you can."]]);
  for (const [cat, title, hostel, rep, prio, made, fixed, rating, wk] of [
    ["plumbing", "Geyser not heating", 9, "u-riya", "urgent", 120, 112, 5, "u-suresh"],
    ["electrical", "Fan regulator broken", 9, "u-kabir", "medium", 200, 170, 4, "u-ramesh"],
    ["housekeeping", "Corridor not cleaned for 3 days", 12, "u-aditi", "medium", 150, 140, 3, null],
    ["civil", "Seepage on wall after rain", 12, "u-sneha", "low", 400, 250, 4, "u-salim"],
    ["appliance", "AC remote not working", 9, "u-admin", "low", 300, 290, 5, "u-ramesh"],
  ]) {
    add({ category: cat, title, hostel_id: hostel, room: st.users.find((u) => u.id === rep).room, reporter_id: rep, created_at: ago(made), priority: prio, status: "resolved",
          triaged_at: ago(made - 1), due_at: new Date(Date.now() - (made - 1) * H + DEFAULT_SLA[prio] * H).toISOString(),
          assigned_worker: wk, assigned_at: ago(made - 3), done_at: ago(fixed + 1), resolved_at: ago(fixed), rating },
        [["submitted", rep, ago(made)], ["prioritised", hostel === 9 ? "u-arjun" : "u-sneha", ago(made - 1), null, { priority: prio }],
         ["assigned", "u-verma", ago(made - 3), null, { worker: wk && st.users.find((u) => u.id === wk).full_name }],
         ["work_done", wk, ago(fixed + 1)], ["verified", rep, ago(fixed), null, { rating }]]);
  }
  // open jobs so every worker's screen has something today / upcoming
  const job = (c, worker, hr, assignedH, visit, until) => add({ ...c, status: "assigned", triaged_at: ago(c.made - 0.5), due_at: ahead(DEFAULT_SLA[c.priority] - (c.made - 0.5)),
      assigned_worker: worker, assigned_at: ago(assignedH), visit_at: visit, visit_until: until, created_at: ago(c.made) },
    [["submitted", c.reporter_id, ago(c.made)], ["prioritised", hr, ago(c.made - 0.5), null, { priority: c.priority }],
     ["assigned", "u-verma", ago(assignedH), null, { worker: st.users.find((u) => u.id === worker).full_name }]]);
  const lights = job({ kind: "common", category: "electrical", title: "Corridor tube lights flickering", location: "1st floor corridor", hostel_id: 9, reporter_id: "u-kabir",
      priority: "medium", made: 9 }, "u-ramesh", "u-arjun", 2, istAt(0, "15:00"), istAt(0, "16:00"));
  st.supporters.push({ complaint_id: lights, user_id: "u-riya" });
  job({ category: "electrical", title: "Power socket near bed not working", hostel_id: 9, room: "931", reporter_id: "u-kabir", priority: "urgent", made: 5,
      availability: { slots: ["wk_eve"], enter_ok: true } }, "u-ramesh", "u-arjun", 1, istAt(1, "17:30"), istAt(1, "18:30"));
  job({ kind: "common", category: "plumbing", title: "Flush leaking in 2nd floor washroom", location: "2nd floor washroom (left)", hostel_id: 9, reporter_id: "u-arjun",
      priority: "medium", made: 7 }, "u-suresh", "u-arjun", 3, istAt(0, "11:00"), istAt(0, "12:00"));
  job({ category: "carpentry", title: "Study table drawer stuck", hostel_id: 12, room: "1210", reporter_id: "u-sneha", priority: "low", made: 20,
      availability: { slots: ["weekend"], enter_ok: false, note: "Free after 4 pm" } }, "u-salim", "u-sneha", 6, istAt(2, "16:00"), istAt(2, "17:00"));
  const N = (user_id, complaint_id, kind, title, body, h) => st.notifications.push({ id: st.notifications.length + 1, user_id, complaint_id, kind, title, body: body ?? null, read_at: null, created_at: ago(h) });
  N("u-arjun", 1001, "new", "New complaint: #1001 Tube light over desk not working", "Hostel 9 needs a priority", 1.5);
  N("u-verma", 1006, "sos", "SOS: #1006 Sparking from switchboard near bed", "Hostel 12, room 1244", 0.4);
  N("u-verma", 1002, "overdue", "OVERDUE: #1002 Water cooler on 2nd floor not cooling", "URGENT deadline passed", 6);
  N("u-riya", 1005, "work_done", "Please check: #1005 Cupboard door hinge broken", "Worker marked this fixed. Confirm or reopen.", 2);
  N("u-kabir", 1007, "sent_back", "More info needed: #1007 Ants near window", "Is it inside the room or on the outside ledge? Add a photo if you can.", 4);
  N("u-admin", 1006, "sos", "SOS: #1006 Sparking from switchboard near bed", "Hostel 12, room 1244", 0.4);
  N("u-admin", 1002, "overdue", "OVERDUE: #1002 Water cooler on 2nd floor not cooling", "URGENT deadline passed", 6);
  N("u-riya", 1002, "hostel_issue", "In your hostel: Water cooler on 2nd floor not cooling", "2nd floor, near stairs · Same problem? Tap Me too.", 17);
  N("u-ramesh", 1013, "job", "New job: #1013 Corridor tube lights flickering", "Hostel 9, 1st floor corridor", 2);
  N("u-ramesh", 1014, "job", "New job: #1014 Power socket near bed not working", "Hostel 9, room 931", 1);
  N("u-suresh", 1015, "job", "New job: #1015 Flush leaking in 2nd floor washroom", "Hostel 9, 2nd floor washroom (left)", 3);
  N("u-salim", 1016, "job", "New job: #1016 Study table drawer stuck", "Hostel 12, room 1210", 6);
  N("u-anil", 1004, "job", "New job: #1004 LAN port dead, Wi-Fi drops at night", "Hostel 9, room 931", 30);
  N("u-suresh", 1003, "job", "New job: #1003 Bathroom tap leaking continuously", "Hostel 12, room 1244", 3);
  // ---- seed notice board ----
  const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const B = (b) => st.board.push({ id: ++st.bseq, hostel_id: null, body: null, data: {}, starts_at: null, ends_at: null, pinned: false, photos: [], created_at: ago(b.h ?? 1), ...b });
  B({ hostel_id: 9, kind: "water", title: "Water test: 2nd floor cooler", created_by: "u-arjun", h: 200, data: { location: "2nd floor cooler (near stairs)", tds: 610, ph: 7.9, tested_on: day(-9), tested_by: "Estate office" } });
  B({ hostel_id: 9, kind: "water", title: "Water test: 2nd floor cooler", created_by: "u-arjun", h: 30, data: { location: "2nd floor cooler (near stairs)", tds: 138, ph: 7.3, tested_on: day(-1), tested_by: "Estate office", last_cleaned: day(-2), next_cleaning: day(12) }, body: "RO membrane replaced after last week's high reading." });
  B({ hostel_id: 9, kind: "water", title: "Water test: Ground floor RO", created_by: "u-arjun", h: 30, data: { location: "Ground floor RO", tds: 74, ph: 7.1, tested_on: day(-1), last_cleaned: day(-6), next_cleaning: day(8) } });
  B({ hostel_id: 9, kind: "water", title: "Water test: 3rd floor cooler", created_by: "u-arjun", h: 29, data: { location: "3rd floor cooler", tds: 545, ph: 8.1, tested_on: day(-1), last_cleaned: day(-20), next_cleaning: day(-5) }, body: "Filter change requested (#1002 is a separate cooling fault)." });
  B({ hostel_id: 12, kind: "water", title: "Water test: Common area cooler", created_by: "u-sneha", h: 50, data: { location: "Common area cooler", tds: 210, ph: 7.4, tested_on: day(-2), last_cleaned: day(-3), next_cleaning: day(11) } });
  B({ kind: "outage", title: "Power shutdown for transformer maintenance", created_by: "u-verma", h: 5, data: { utility: "power" },
      starts_at: istAt(1, "10:00"), ends_at: istAt(1, "13:00"), body: "Backup covers corridor lights and the Wi-Fi core only. Charge laptops before 10." });
  B({ hostel_id: 9, kind: "outage", title: "No water on 3rd floor", created_by: "u-verma", h: 1, data: { utility: "water" },
      starts_at: ago(0.5), ends_at: ahead(2), body: "Pipe repair near the 3rd floor washroom. Use 2nd floor washrooms." });
  B({ hostel_id: 12, kind: "work", title: "Pest control in all rooms", created_by: "u-sneha", h: 20, data: { work: "pest", action: "Keep rooms unlocked 10 AM–1 PM, cover food and toothbrushes" },
      starts_at: istAt(2, "10:00"), ends_at: istAt(2, "13:00") });
  B({ hostel_id: 9, kind: "work", title: "Overhead water tank cleaning", created_by: "u-arjun", h: 10, data: { work: "tank", action: "Store a bucket of water the night before" },
      starts_at: istAt(3, "09:00"), ends_at: istAt(3, "12:00") });
  B({ kind: "notice", title: "Winter geyser timings", created_by: "u-verma", h: 48, pinned: true, body: "Hot water: 6–10 AM and 6–10 PM in all hostels until 28 Feb." });
  B({ hostel_id: 9, kind: "notice", title: "Washing machine 2 out of order", created_by: "u-arjun", h: 6, body: "Logged as a complaint. Use machine 1 or Hostel 7 laundry meanwhile.", ends_at: ahead(72) });
  B({ kind: "notice", title: "Hostel day fee collection at SA counter", created_by: "u-pooja", h: 30, body: "Posted to the wrong board by mistake.",
      deleted_at: ago(2), deleted_by: "u-pooja" });
  for (const u of st.users) u.board_seen_at = ago(12);
  return st;
}

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 4) return s; } catch { /* fallthrough */ }
  const s = seed(); save(s); return s;
}
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* quota / blocked: keep in memory */ } }

export function createDemoApi() {
  let st = load();
  let listeners = [];
  const commit = () => save(st);
  const wait = (v) => new Promise((r) => setTimeout(() => r(clone(v)), 120));

  // ---- helpers mirroring SQL ----
  const me = () => st.users.find((u) => u.id === st.current) || fail("Not signed in");
  const user = (id) => st.users.find((u) => u.id === id);
  const role = () => me().role;
  const isStaff = () => role() === "sa";
  const seesAll = () => ["sa", "viewer", "admin"].includes(role());
  const isHrOf = (h) => st.hr.some((x) => x.user_id === st.current && x.hostel_id === h);
  const get = (id) => st.complaints.find((c) => c.id === Number(id)) || fail(`Complaint ${id} not found`);
  const canView = (c) => c.reporter_id === st.current || seesAll() || isHrOf(c.hostel_id) || c.assigned_worker === st.current ||
    (c.kind === "common" && c.hostel_id === me().hostel_id);
  const sla = (p) => (st.sla[p] ?? 48) * H;
  const label = (c) => `#${c.id} ${c.title}`;
  const event = (cid, type, note = null, meta = {}) => st.events.push({ complaint_id: cid, actor_id: st.current, type, note, meta, created_at: now() });
  const hrIds = (h) => st.hr.filter((x) => x.hostel_id === h).map((x) => x.user_id);
  const saIds = () => st.users.filter((u) => u.role === "sa").map((u) => u.id);
  const adminIds = () => st.users.filter((u) => u.role === "admin").map((u) => u.id);
  const notify = (ids, cid, kind, title, body = null, quiet = false) => {
    for (const uid of new Set(ids.filter((x) => x && x !== st.current)))
      st.notifications.push({ id: st.notifications.length + 1, user_id: uid, complaint_id: cid, kind, title, body, read_at: null, created_at: now(), email: !quiet });
  };
  const STOP = new Set(["the","and","not","for","are","was","has","have","with","from","near","room","floor","since","this","that","its","all","very","our","one","two","working","work","issue","problem","please","broken","after","before"]);
  const words = (t) => new Set((t || "").toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter((w) => w.length >= 3 && !STOP.has(w)));
  const overlap = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n; };
  const supportersOf = (cid) => st.supporters.filter((s) => s.complaint_id === cid);
  const touch = (c, patch) => Object.assign(c, patch, { updated_at: now() });
  const istLabel = (iso) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

  const toJson = (c, detail = false) => {
    const privileged = c.reporter_id === st.current || seesAll() || isHrOf(c.hostel_id) || c.assigned_worker === st.current;
    const rep = user(c.reporter_id); const wrk = user(c.assigned_worker);
    const j = {
      ...c,
      overdue: !!c.due_at && new Date(c.due_at) < new Date() && ["with_sa", "assigned", "on_hold"].includes(c.status),
      worker: wrk ? { id: wrk.id, name: wrk.full_name, trade: wrk.trade, phone: privileged ? wrk.phone : null } : null,
      contractor: privileged ? c.contractor : null,
      feedback: privileged ? c.feedback : null,
      is_mine: c.reporter_id === st.current,
      reporter: privileged ? { id: rep.id, name: rep.full_name, email: rep.email, phone: rep.phone, room: rep.room, section: rep.section } : null,
      supporters: supportersOf(c.id).length,
      i_support: supportersOf(c.id).some((s) => s.user_id === st.current),
    };
    delete j.reporter_id; delete j.escalated_at; delete j.reminded_at;
    if (detail) j.events = st.events.filter((e) => e.complaint_id === c.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((e) => ({ type: e.type, note: e.note, meta: e.meta, created_at: e.created_at,
        actor: e.actor_id && (privileged || e.actor_id !== c.reporter_id) ? user(e.actor_id)?.full_name : null,
        actor_role: user(e.actor_id)?.role ?? null }));
    return j;
  };
  const prRank = (p) => ({ sos: 0, urgent: 1, medium: 2, low: 3 })[p] ?? 4;
  const sorter = (a, b) => prRank(a.priority) - prRank(b.priority) || supportersOf(b.id).length - supportersOf(a.id).length || b.created_at.localeCompare(a.created_at);

  const canPost = (h) => ["sa", "admin"].includes(st.users.find((u) => u.id === st.current)?.role) || (h != null && st.hr.some((x) => x.user_id === st.current && x.hostel_id === h));
  const boardJson = (h, isPublic) => {
    const live = (b) => b.starts_at && new Date(b.starts_at) <= new Date() && (!b.ends_at || new Date(b.ends_at) > new Date());
    const waters = st.board.filter((b) => b.kind === "water" && b.hostel_id === h && !b.deleted_at)
      .sort((a, b) => (b.data.tested_on || b.created_at).localeCompare(a.data.tested_on || a.created_at) || b.created_at.localeCompare(a.created_at));
    const seen = new Map();
    for (const b of waters) {
      const k = b.data.location.trim().toLowerCase();
      if (!seen.has(k)) seen.set(k, { id: b.id, location: b.data.location.trim(), tds: Number(b.data.tds), ph: b.data.ph != null && b.data.ph !== "" ? Number(b.data.ph) : null,
        tested_on: b.data.tested_on || b.created_at.slice(0, 10), tested_by: b.data.tested_by || null, last_cleaned: b.data.last_cleaned || null,
        next_cleaning: b.data.next_cleaning || null, photos: b.photos, body: b.body,
        history: waters.filter((x) => x.data.location.trim().toLowerCase() === k).slice(0, 6).map((x) => ({ tds: Number(x.data.tds), tested_on: x.data.tested_on || x.created_at.slice(0, 10) })) });
    }
    const roleOf = (uid) => { const u = user(uid); if (!u) return null; return u.role === "student" && st.hr.some((x) => x.user_id === uid) ? "hr" : u.role; };
    const posts = st.board.filter((b) => b.kind !== "water" && !b.deleted_at && (b.hostel_id === h || b.hostel_id == null) && (!b.ends_at || new Date(b.ends_at) > new Date())
        && (b.kind !== "notice" || b.ends_at || b.pinned || new Date(b.created_at) > Date.now() - 30 * 86400000))
      .sort((a, b) => b.pinned - a.pinned || live(b) - live(a) || (a.starts_at || a.created_at).localeCompare(b.starts_at || b.created_at))
      .map((b) => ({ ...b, author: isPublic ? null : user(b.created_by)?.full_name ?? null, author_role: roleOf(b.created_by), mine: b.created_by === st.current, live: !!live(b) }));
    const isOver = (c) => c.due_at && new Date(c.due_at) < new Date() && ["with_sa", "assigned", "on_hold"].includes(c.status);
    const issues = st.complaints.filter((c) => c.hostel_id === h && c.kind === "common" && !["resolved", "duplicate"].includes(c.status)).sort(sorter)
      .map((c) => ({ id: c.id, title: c.title, location: c.location, category: c.category, status: c.status, priority: c.priority, visit_at: c.visit_at, due_at: c.due_at, overdue: !!isOver(c), supporters: supportersOf(c.id).length }));
    const hrs = st.hr.filter((x) => x.hostel_id === h).map((x) => user(x.user_id)).map((u) => ({ name: u.full_name, room: isPublic ? null : u.room }));
    const month = Date.now() - 30 * 86400000;
    const cs = st.complaints.filter((c) => c.hostel_id === h && c.status !== "duplicate");
    const res = cs.filter((c) => c.status === "resolved" && new Date(c.resolved_at) > month);
    const withDue = res.filter((c) => c.due_at);
    return { hostel_id: h, generated_at: now(), water: [...seen.values()].sort((a, b) => a.location.localeCompare(b.location)), posts, issues, hrs,
      month: { raised: cs.filter((c) => new Date(c.created_at) > month).length, resolved: res.length,
        avg_hours: res.length ? Math.round((res.reduce((a, c) => a + (new Date(c.resolved_at) - new Date(c.created_at)) / H, 0) / res.length) * 10) / 10 : null,
        on_time_pct: withDue.length ? Math.round((100 * withDue.filter((c) => c.resolved_at <= c.due_at).length) / withDue.length) : null } };
  };

  const api = {
    mode: "demo",
    // ---- demo session ----
    demoUsers: () => st.users.map((u) => ({ ...u, hr_hostels: st.hr.filter((x) => x.user_id === u.id).map((x) => x.hostel_id) })),
    demoSwitch(uid) { st.current = uid; commit(); listeners.forEach((l) => l(uid ? { id: uid } : null)); },
    demoReset() { st = seed(); commit(); listeners.forEach((l) => l(null)); },
    async session() { return st.current ? { id: st.current } : null; },
    onAuthChange(cb) { listeners.push(cb); return () => { listeners = listeners.filter((l) => l !== cb); }; },
    async sendCode() { fail("Demo mode: pick a person below instead"); },
    async verifyCode() {},
    async signOut() { api.demoSwitch(null); },

    async getMe() {
      const u = me();
      return wait({ ...u, hr_hostels: st.hr.filter((x) => x.user_id === u.id).map((x) => x.hostel_id).sort((a, b) => a - b) });
    },
    async saveProfile(p) {
      const u = me();
      Object.assign(u, { full_name: p.full_name?.trim() || null, phone: p.phone?.trim() || null, hostel_id: p.hostel_id ? Number(p.hostel_id) : null,
        room: p.room?.trim() || null, section: p.section?.trim().toUpperCase() || null, lang: p.lang || u.lang });
      commit(); return api.getMe();
    },

    async listComplaints(scope = "mine") {
      const u = me();
      const pick = {
        mine: (c) => c.reporter_id === u.id || supportersOf(c.id).some((s) => s.user_id === u.id),
        hostel: (c) => c.kind === "common" && c.hostel_id === u.hostel_id && c.status !== "duplicate",
        hr: (c) => st.hr.some((x) => x.user_id === u.id && x.hostel_id === c.hostel_id),
        sa: (c) => seesAll() && !["submitted", "needs_info", "duplicate"].includes(c.status),
        worker: (c) => c.assigned_worker === u.id,
        all: () => seesAll(),
      }[scope] || (() => false);
      return wait(st.complaints.filter((c) => pick(c) && canView(c)).sort(sorter).map((c) => toJson(c)));
    },
    async getComplaint(id) {
      const c = get(id);
      if (!canView(c)) fail("Not allowed");
      return wait(toJson(c, true));
    },

    async submitComplaint(p) {
      const u = me();
      if (!u.hostel_id) fail("Complete your profile (hostel and room) first");
      if (!["personal", "common"].includes(p.kind)) fail("Invalid kind");
      if (p.kind === "common" && !p.location?.trim()) fail("Say where the common-area problem is");
      if (!p.title || p.title.trim().length < 3) fail("Title is too short");
      if (st.complaints.some((c) => c.reporter_id === u.id && c.category === p.category && c.title.trim().toLowerCase() === p.title.trim().toLowerCase() && !["resolved", "duplicate"].includes(c.status)))
        fail("You already have an open complaint with this title");
      const sos = !!p.sos;
      const id = ++st.seq;
      const c = {
        id, kind: p.kind, category: p.category, title: p.title.trim(), description: p.description?.trim() || null,
        hostel_id: u.hostel_id, room: p.kind === "personal" ? u.room : null, location: p.location?.trim() || null,
        reporter_id: u.id, sos_requested: sos, priority: sos ? "sos" : null, status: sos ? "with_sa" : "submitted",
        availability: p.availability || {}, photos: p.photos || [], assigned_worker: null, contractor: null, visit_at: null, visit_until: null,
        duplicate_of: null, due_at: sos ? new Date(Date.now() + sla("sos")).toISOString() : null, escalated_at: null, reminded_at: null,
        hold_reason: null, completion_photo: null, completion_note: null, rating: null, feedback: null, reopen_count: 0,
        created_at: now(), updated_at: now(), triaged_at: sos ? now() : null, assigned_at: null, done_at: null, resolved_at: null,
      };
      st.complaints.push(c);
      event(id, sos ? "submitted_sos" : "submitted");
      if (sos) notify([...saIds(), ...hrIds(c.hostel_id), ...adminIds()], id, "sos", `SOS: ${label(c)}`, `Hostel ${c.hostel_id}${c.room ? `, room ${c.room}` : ""}${c.location ? `, ${c.location}` : ""}`);
      else notify(hrIds(c.hostel_id), id, "new", `New complaint: ${label(c)}`, `Hostel ${c.hostel_id} needs a priority`);
      commit(); return wait(id);
    },
    async similarComplaints(p) {
      const u = me();
      if (!u.hostel_id) return wait({ common: [], mine: [] });
      const w = words(`${p.title || ""} ${p.location || ""}`);
      const common = st.complaints.filter((c) => c.hostel_id === u.hostel_id && c.kind === "common" && !["resolved", "duplicate"].includes(c.status) && c.reporter_id !== u.id)
        .map((c) => ({ c, score: (c.category === p.category ? 2 : 0) + overlap(w, words(`${c.title} ${c.location || ""}`)) }))
        .filter((x) => x.score >= 2).sort((a, b) => b.score - a.score || supportersOf(b.c.id).length - supportersOf(a.c.id).length).slice(0, 5).map((x) => toJson(x.c));
      const mine = st.complaints.filter((c) => c.reporter_id === u.id && !["resolved", "duplicate"].includes(c.status) && (c.category === p.category || overlap(w, words(c.title)) >= 2))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)).map((c) => toJson(c));
      return wait({ common, mine });
    },
    async resubmit(id, p) {
      const c = get(id);
      if (c.reporter_id !== st.current) fail("Only the reporter can edit");
      if (c.status !== "needs_info") fail("Can only edit when sent back");
      touch(c, { title: p.title?.trim() || c.title, description: p.description?.trim() || c.description, location: p.location?.trim() || c.location,
        photos: p.photos ?? c.photos, availability: p.availability ?? c.availability, status: "submitted" });
      event(c.id, "resubmitted", p.note?.trim() || null);
      notify(hrIds(c.hostel_id), c.id, "resubmitted", `Updated: ${label(c)}`, "Student added the details you asked for");
      commit(); return wait(null);
    },
    async meToo(id, on) {
      const c = get(id);
      if (c.kind !== "common") fail("Me too is only for common-area complaints");
      if (c.hostel_id !== me().hostel_id) fail(`Only residents of Hostel ${c.hostel_id} can join this`);
      if (c.reporter_id === st.current) fail("You reported this");
      if (["resolved", "duplicate"].includes(c.status)) fail("Already closed");
      st.supporters = st.supporters.filter((s) => !(s.complaint_id === c.id && s.user_id === st.current));
      if (on) st.supporters.push({ complaint_id: c.id, user_id: st.current });
      commit(); return wait(supportersOf(c.id).length);
    },
    async verifyFix(id, ok, stars, comment) {
      const c = get(id);
      if (!(c.reporter_id === st.current || (c.kind === "common" && isHrOf(c.hostel_id)))) fail("Only the reporter (or HR for common areas) can verify");
      if (c.status !== "work_done") fail("Nothing to verify yet");
      if (ok) {
        touch(c, { status: "resolved", resolved_at: now(), rating: stars ?? null, feedback: comment?.trim() || null });
        event(c.id, "verified", comment?.trim() || null, { rating: stars });
        notify([c.assigned_worker, ...hrIds(c.hostel_id)], c.id, "resolved", `Resolved: ${label(c)}`, stars ? `Rated ${stars}/5` : null);
      } else {
        if (!comment?.trim()) fail("Tell us what is still wrong");
        touch(c, { status: "with_sa", reopen_count: c.reopen_count + 1, due_at: new Date(Date.now() + sla(c.priority || "medium")).toISOString(),
          escalated_at: null, completion_photo: null, completion_note: null, done_at: null });
        event(c.id, "reopened", comment);
        notify([...saIds(), ...hrIds(c.hostel_id), c.assigned_worker], c.id, "reopened", `Reopened: ${label(c)}`, comment);
      }
      commit(); return wait(null);
    },

    async hrSetPriority(id, pr, note) {
      const c = get(id);
      if (!isHrOf(c.hostel_id)) fail(`You are not HR for Hostel ${c.hostel_id}`);
      if (["resolved", "duplicate", "needs_info"].includes(c.status)) fail("Cannot change priority now");
      const first = c.status === "submitted";
      const base = c.triaged_at || now();
      touch(c, { priority: pr, status: first ? "with_sa" : c.status, triaged_at: base, due_at: new Date(new Date(base).getTime() + sla(pr)).toISOString(), escalated_at: null });
      event(c.id, first ? "prioritised" : "reprioritised", note?.trim() || null, { priority: pr });
      if (first) {
        notify([c.reporter_id], c.id, "prioritised", `Sent to SA office: ${label(c)}`, `Priority: ${pr.toUpperCase()}`);
        notify(saIds(), c.id, "to_assign", `${pr.toUpperCase()} to assign: ${label(c)}`, `Hostel ${c.hostel_id}`);
        if (c.kind === "common") {
          const backers = new Set(supportersOf(c.id).map((x) => x.user_id));
          notify(st.users.filter((u) => u.hostel_id === c.hostel_id && u.id !== c.reporter_id && !backers.has(u.id)).map((u) => u.id),
            c.id, "hostel_issue", `In your hostel: ${c.title}`, `${c.location || ""} · Same problem? Tap Me too.`, true);
        }
      } else notify([c.reporter_id, c.assigned_worker, ...saIds()], c.id, "reprioritised", `Priority changed to ${pr.toUpperCase()}: ${label(c)}`, note);
      commit(); return wait(null);
    },
    async hrSendBack(id, note) {
      const c = get(id);
      if (!isHrOf(c.hostel_id)) fail(`You are not HR for Hostel ${c.hostel_id}`);
      if (c.status !== "submitted") fail("Only new complaints can be sent back");
      if (!note?.trim()) fail("Say what information is missing");
      touch(c, { status: "needs_info" });
      event(c.id, "sent_back", note);
      notify([c.reporter_id], c.id, "sent_back", `More info needed: ${label(c)}`, note);
      commit(); return wait(null);
    },
    async hrMarkDuplicate(id, ofId) {
      const c = get(id); const o = get(ofId);
      if (!isHrOf(c.hostel_id)) fail(`You are not HR for Hostel ${c.hostel_id}`);
      if (c.id === o.id) fail("Pick a different complaint");
      if (o.hostel_id !== c.hostel_id) fail("Original must be in the same hostel");
      if (["resolved", "duplicate"].includes(c.status)) fail("Already closed");
      if (["resolved", "duplicate"].includes(o.status)) fail("Original is already closed");
      touch(c, { status: "duplicate", duplicate_of: o.id });
      for (const u of new Set([c.reporter_id, ...supportersOf(c.id).map((s) => s.user_id)]))
        if (u !== o.reporter_id && !supportersOf(o.id).some((s) => s.user_id === u)) st.supporters.push({ complaint_id: o.id, user_id: u });
      event(c.id, "duplicate", null, { of: o.id });
      event(o.id, "merged", null, { from: c.id });
      notify([c.reporter_id], c.id, "duplicate", `Merged into #${o.id}: ${c.title}`, `You will get updates from #${o.id}`);
      commit(); return wait(null);
    },

    async listWorkers() {
      if (!isStaff()) return wait([]);
      return wait(st.users.filter((u) => u.role === "worker").map((u) => ({ id: u.id, name: u.full_name, trade: u.trade, phone: u.phone,
        open_jobs: st.complaints.filter((c) => c.assigned_worker === u.id && ["assigned", "on_hold"].includes(c.status)).length })));
    },
    async saAssign(id, p) {
      const c = get(id);
      if (!isStaff()) fail("SA office only");
      if (!["with_sa", "assigned", "on_hold"].includes(c.status)) fail("Not ready for assignment");
      const wid = p.worker_id || null;
      if (!wid && !p.contractor?.name?.trim()) fail("Pick a worker or enter the contract worker's name");
      if (wid && user(wid)?.role !== "worker") fail("Unknown worker");
      if (!p.visit_at) fail("Set a visit time");
      const wasAssigned = c.status !== "with_sa"; const prev = c.assigned_worker;
      touch(c, { assigned_worker: wid, contractor: wid ? null : p.contractor, visit_at: p.visit_at, visit_until: p.visit_until || null,
        priority: c.priority || "medium", due_at: c.due_at || new Date(Date.now() + sla(c.priority || "medium")).toISOString(),
        status: "assigned", hold_reason: null, assigned_at: now() });
      event(c.id, wasAssigned ? "rescheduled" : "assigned", p.note?.trim() || null, { worker: user(wid)?.full_name ?? null, contractor: p.contractor?.name ?? null, visit_at: p.visit_at, visit_until: p.visit_until });
      notify([c.reporter_id, ...supportersOf(c.id).map((s) => s.user_id)], c.id, "scheduled", `Visit scheduled: ${label(c)}`,
        istLabel(p.visit_at) + (p.visit_until ? ` – ${new Date(p.visit_until).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })}` : ""));
      if (wid) notify([wid], c.id, "job", `New job: ${label(c)}`, `Hostel ${c.hostel_id}${c.room ? `, room ${c.room}` : ""}${c.location ? `, ${c.location}` : ""}`);
      if (prev && prev !== wid) notify([prev], c.id, "unassigned", `Job moved to someone else: ${label(c)}`);
      commit(); return wait(null);
    },
    async setOnHold(id, reason) {
      const c = get(id);
      if (!(isStaff() || c.assigned_worker === st.current)) fail("Not allowed");
      if (c.status !== "assigned") fail("Only assigned jobs can go on hold");
      if (!reason?.trim()) fail("Give a reason (e.g. waiting for part)");
      touch(c, { status: "on_hold", hold_reason: reason });
      event(c.id, "on_hold", reason);
      notify([c.reporter_id, ...hrIds(c.hostel_id), ...saIds()], c.id, "on_hold", `On hold: ${label(c)}`, reason);
      commit(); return wait(null);
    },
    async resumeJob(id) {
      const c = get(id);
      if (!(isStaff() || c.assigned_worker === st.current)) fail("Not allowed");
      if (c.status !== "on_hold") fail("Not on hold");
      touch(c, { status: "assigned", hold_reason: null });
      event(c.id, "resumed");
      notify([c.reporter_id], c.id, "resumed", `Work resumed: ${label(c)}`);
      commit(); return wait(null);
    },
    async markWorkDone(id, note, photo) {
      const c = get(id);
      if (!(isStaff() || c.assigned_worker === st.current)) fail("Not allowed");
      if (!["assigned", "on_hold"].includes(c.status)) fail("Job is not open");
      if (!isStaff() && !photo) fail("Add a photo of the finished work");
      touch(c, { status: "work_done", done_at: now(), completion_note: note?.trim() || null, completion_photo: photo || null, hold_reason: null });
      event(c.id, "work_done", note?.trim() || null, { photo });
      notify([c.reporter_id, ...(c.kind === "common" ? hrIds(c.hostel_id) : [])], c.id, "work_done", `Please check: ${label(c)}`, "Worker marked this fixed. Confirm or reopen.");
      commit(); return wait(null);
    },
    async classesOn(sec, d) {
      const wd = (() => { const x = new Date(`${d}T12:00:00+05:30`).getUTCDay(); return x === 0 ? 7 : x; })();
      return wait(st.class_slots.filter((s) => s.section?.toUpperCase() === sec?.toUpperCase() && s.weekday === wd)
        .sort((a, b) => a.start_time.localeCompare(b.start_time)).map((s) => ({ start: s.start_time, end: s.end_time, label: s.label })));
    },

    async myNotifications() {
      return wait(st.notifications.filter((n) => n.user_id === st.current).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50));
    },
    async markNotificationsRead() {
      for (const n of st.notifications) if (n.user_id === st.current && !n.read_at) n.read_at = now();
      commit(); return wait(null);
    },
    async stats() {
      me();
      const cs = st.complaints.filter((c) => c.status !== "duplicate");
      const month = Date.now() - 30 * 86400000;
      const closed = cs.filter((c) => c.status === "resolved" && new Date(c.resolved_at) > month);
      const isOver = (c) => ["with_sa", "assigned", "on_hold"].includes(c.status) && c.due_at && new Date(c.due_at) < new Date();
      const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
      const withDue = closed.filter((c) => c.due_at);
      const by_hostel = [...new Set(cs.map((c) => c.hostel_id))].sort((a, b) => a - b).map((h) => ({ hostel_id: h,
        open: cs.filter((c) => c.hostel_id === h && c.status !== "resolved").length,
        overdue: cs.filter((c) => c.hostel_id === h && isOver(c)).length,
        resolved: closed.filter((c) => c.hostel_id === h).length }));
      const count = (xs, k) => xs.reduce((m, c) => ((m[k(c)] = (m[k(c)] || 0) + 1), m), {});
      const open = cs.filter((c) => c.status !== "resolved");
      return wait({
        open: open.length, overdue: cs.filter(isOver).length, resolved_30d: closed.length,
        avg_hours_30d: avg(closed.map((c) => (new Date(c.resolved_at) - new Date(c.created_at)) / H)),
        within_sla_pct: withDue.length ? Math.round((100 * withDue.filter((c) => c.resolved_at <= c.due_at).length) / withDue.length) : null,
        avg_rating: avg(closed.filter((c) => c.rating).map((c) => c.rating)),
        by_hostel, by_category: count(open, (c) => c.category), by_priority: count(open, (c) => c.priority || "untriaged"),
      });
    },

    async adminPeople(q = "") {
      if (role() !== "admin") fail("Admin only");
      const s = q.toLowerCase();
      return wait(st.users.filter((u) => !s || u.email.includes(s) || (u.full_name || "").toLowerCase().includes(s) || u.role !== "student" || st.hr.some((x) => x.user_id === u.id))
        .map((u) => ({ ...u, hr_hostels: st.hr.filter((x) => x.user_id === u.id).map((x) => x.hostel_id) })));
    },
    async adminSetPerson(uid, newRole, trade, hr) {
      if (role() !== "admin") fail("Admin only");
      if (uid === st.current && newRole !== "admin") fail("You cannot remove your own admin role");
      Object.assign(user(uid), { role: newRole, trade: newRole === "worker" ? trade : null });
      st.hr = st.hr.filter((x) => x.user_id !== uid).concat((hr || []).map((h) => ({ user_id: uid, hostel_id: Number(h) })));
      commit(); return wait(null);
    },
    async getSla() { return wait(st.sla); },
    async adminSetSla(pr, h) { if (role() !== "admin") fail("Admin only"); st.sla[pr] = Number(h); commit(); return wait(null); },
    async adminImportTimetable(rows) {
      if (role() !== "admin") fail("Admin only");
      st.class_slots = rows.map((r) => ({ section: String(r.section).toUpperCase(), weekday: Number(r.weekday), start_time: r.start, end_time: r.end, label: r.label }));
      commit(); return wait(rows.length);
    },
    async adminImportResidents(rows) {
      if (role() !== "admin") fail("Admin only");
      for (const r of rows) {
        st.residents = st.residents.filter((x) => x.email !== r.email.toLowerCase()).concat([{ ...r, email: r.email.toLowerCase() }]);
      }
      commit(); return wait(rows.length);
    },
    async uploadPhoto(file) { return blobToDataURL(await compressImage(file, 900, 0.6)); },

    // ---- notice board ----
    async boardView(h) {
      h = Number(h); const u = me();
      if (!(seesAll() || isHrOf(h) || u.hostel_id === h)) fail("You can only see your own hostel's board");
      return wait(boardJson(h, false));
    },
    async boardPost(p) {
      const h = p.hostel_id ? Number(p.hostel_id) : null;
      const canPost = ["sa", "admin"].includes(role()) || (h && isHrOf(h));
      if (!canPost) fail(h ? "You can only post for hostels you represent" : "Only SA office or Infra Sec can post to all hostels");
      const d = p.data || {}; let title = p.title?.trim();
      if (p.kind === "water") {
        if (!d.location?.trim()) fail("Which cooler / tap was tested?");
        if (!/^\d+(\.\d+)?$/.test(String(d.tds ?? ""))) fail("Enter the TDS reading in ppm");
        if (!h) fail("Water tests belong to one hostel");
        title = title || `Water test: ${d.location.trim()}`;
      }
      if (p.kind === "outage" && (!p.starts_at || !p.ends_at)) fail("Give start and end time");
      if (p.starts_at && p.ends_at && p.ends_at <= p.starts_at) fail("End must be after start");
      if (!title) fail("Add a title");
      st.board.push({ id: ++st.bseq, hostel_id: h, kind: p.kind, title, body: p.body?.trim() || null, data: d, starts_at: p.starts_at || null,
        ends_at: p.ends_at || null, pinned: !!p.pinned, photos: p.photos || [], created_by: st.current, created_at: now() });
      commit(); return wait(st.bseq);
    },
    async boardDelete(id) {
      const b = st.board.find((x) => x.id === id && !x.deleted_at) || fail("Post not found");
      if (!(b.created_by === st.current || ["sa", "admin"].includes(role()))) fail("Only the author, SA office or Infra Sec can remove this");
      Object.assign(b, { deleted_at: now(), deleted_by: st.current }); commit(); return wait(null);
    },
    async boardRestore(id) {
      const b = st.board.find((x) => x.id === id && x.deleted_at) || fail("Nothing to restore");
      if (new Date(b.deleted_at) < Date.now() - 30 * 86400000) fail("Removed more than 30 days ago");
      if (!(b.created_by === st.current || b.deleted_by === st.current || canPost(b.hostel_id))) fail("Not allowed");
      Object.assign(b, { deleted_at: null, deleted_by: null }); commit(); return wait(null);
    },
    async boardRemoved(h) {
      h = Number(h);
      return wait(st.board.filter((b) => b.deleted_at && new Date(b.deleted_at) > Date.now() - 30 * 86400000 && (b.hostel_id === h || b.hostel_id == null)
          && (canPost(b.hostel_id) || b.created_by === st.current))
        .sort((a, b) => b.deleted_at.localeCompare(a.deleted_at))
        .map((b) => ({ id: b.id, hostel_id: b.hostel_id, kind: b.kind, title: b.title, data: b.data, created_at: b.created_at, deleted_at: b.deleted_at,
          author: user(b.created_by)?.full_name ?? null, removed_by: user(b.deleted_by)?.full_name ?? null,
          purge_at: new Date(new Date(b.deleted_at).getTime() + 30 * 86400000).toISOString() })));
    },
    async boardUnseen() {
      const u = me(); const hrH = st.hr.filter((x) => x.user_id === u.id).map((x) => x.hostel_id);
      return wait(st.board.filter((b) => !b.deleted_at && b.created_at > (u.board_seen_at || "") && b.created_by !== u.id &&
        (b.hostel_id == null || b.hostel_id === u.hostel_id || hrH.includes(b.hostel_id)) && (!b.ends_at || new Date(b.ends_at) > new Date())).length);
    },
    async boardMarkSeen() { me().board_seen_at = now(); commit(); return wait(null); },
    async publicBoard(h, token) {
      if (!token || st.tokens[h] !== token) fail("Invalid display link");
      const cur = st.current; st.current = null;
      try { return clone(boardJson(Number(h), true)); } finally { st.current = cur; }
    },
    async adminDisplayToken(h, rotate) {
      if (role() !== "admin") fail("Admin only");
      if (!st.tokens[h] || rotate) st.tokens[h] = (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "");
      commit(); return wait(st.tokens[h]);
    },

    // Demo-only: run the 15-minute job now (overdue + auto-close)
    runMaintenance() {
      for (const c of st.complaints) {
        if (["with_sa", "assigned", "on_hold"].includes(c.status) && c.due_at && new Date(c.due_at) < new Date() && !c.escalated_at) {
          c.escalated_at = now(); st.events.push({ complaint_id: c.id, actor_id: null, type: "overdue", note: null, meta: {}, created_at: now() });
          const cur = st.current; st.current = null; notify([...hrIds(c.hostel_id), ...saIds(), ...adminIds()], c.id, "overdue", `OVERDUE: ${label(c)}`, `${(c.priority || "").toUpperCase()} deadline passed`); st.current = cur;
        }
        if (c.status === "work_done" && new Date(c.done_at) < Date.now() - 72 * H) {
          Object.assign(c, { status: "resolved", resolved_at: now() });
          st.events.push({ complaint_id: c.id, actor_id: null, type: "auto_closed", note: null, meta: {}, created_at: now() });
        }
      }
      commit();
    },
  };
  return api;
}
