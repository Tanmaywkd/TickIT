"""
End-to-end use-case tests for the Hostel Grievance Portal.

Each test is one use case Tanmay asked for, played through the real UI the way a
student / HR / SA clerk / worker / Infra Sec would, in demo mode (same rules as the
database; the database itself is tested separately by supabase/tests/test_workflow.py).

Run:
  cd web && npm run build && npx vite preview --port 4173      # in one terminal
  pip install playwright && playwright install chromium         # once
  python3 tests/e2e/use_cases.py [--url http://localhost:4173/] [--chrome /path/to/chrome]

Writes tests/e2e/REPORT.md and a screenshot per failure in tests/e2e/screens/.
"""
import argparse, asyncio, glob, json, os, re, subprocess, sys, time, traceback
from datetime import datetime, timedelta, timezone
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, "..", "..", "web")
ap = argparse.ArgumentParser()
ap.add_argument("--url", default="http://localhost:4173/")
ap.add_argument("--chrome", default=None, help="path to Chrome/Chromium (default: Playwright's)")
ap.add_argument("--only", default=None, help="run only cases whose id starts with this")
args = ap.parse_args()
URL = args.url
STATE_KEY = "hgp_demo_v4"
IST = timezone(timedelta(hours=5, minutes=30))
os.makedirs(os.path.join(HERE, "screens"), exist_ok=True)

# UI strings, to check Hindi mode never shows an English label
STR = json.loads(subprocess.check_output(["node", "--input-type=module", "-e",
    "import en from './src/i18n/en.js'; import hi from './src/i18n/hi.js'; console.log(JSON.stringify({en, hi}))"], cwd=WEB))

CASES = []
def case(cid, title, how):
    def deco(fn):
        CASES.append((cid, title, how, fn)); return fn
    return deco

class Check(Exception): pass
def expect(cond, msg):
    if not cond: raise Check(msg)

# ---------------- helpers ----------------
async def fresh(pg, w=1440, h=900):
    await pg.set_viewport_size({"width": w, "height": h})
    await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(350)

async def login(pg, name):
    if await pg.locator(".drawer").count():   # close an open complaint drawer first
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(250)
    if await pg.locator(".demo-switch > button").count():
        await pg.locator(".demo-switch > button").click()
        await pg.locator(".demo-menu button", has_text=name).first.click()
    else:
        await pg.locator(".pick", has_text=name).first.click()
    await pg.wait_for_timeout(450)
    await english(pg)

async def english(pg):
    # workers default to Hindi; most steps below use English labels
    for l in await pg.locator(".lang").all():
        if await l.is_visible():
            if (await l.inner_text()).strip() == "EN":
                await l.click(); await pg.wait_for_timeout(250)
            return

async def hindi(pg):
    for l in await pg.locator(".lang").all():
        if await l.is_visible():
            if (await l.inner_text()).strip() != "EN":
                await l.click(); await pg.wait_for_timeout(300)
            return

async def go(pg, path):
    await pg.goto(URL + "#" + path); await pg.wait_for_timeout(400)

async def state(pg):
    return await pg.evaluate(f"JSON.parse(localStorage.getItem('{STATE_KEY}'))")

async def set_state(pg, fn):
    s = await state(pg); fn(s)
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [STATE_KEY, json.dumps(s)])
    await pg.reload(); await pg.wait_for_timeout(400)

def C(s, cid): return next(c for c in s["complaints"] if c["id"] == cid)
def alerts(s, uid, cid=None, kind=None):
    return [n for n in s["notifications"] if n["user_id"] == uid and (cid is None or n["complaint_id"] == cid) and (kind is None or n["kind"] == kind)]

async def btn(pg, name, scope=None):
    # exact label first; fall back to "contains" for buttons that also carry an emoji or a sub-line
    root = pg.locator(scope) if scope else pg
    loc = root.get_by_role("button", name=name, exact=True)
    if await loc.count() == 0:
        loc = root.locator("button", has_text=name)
    await loc.first.click(); await pg.wait_for_timeout(350)

async def file_complaint(pg, title, cat="Electrical", common=False, location=None, sos=False, photo=False):
    await go(pg, "/new")
    if common: await btn(pg, "Common area")
    await btn(pg, cat)
    if common: await pg.get_by_placeholder("e.g. 2nd floor washroom, near stairs").fill(location or "2nd floor")
    await pg.get_by_placeholder("e.g. Tube light not working").fill(title)
    if photo:
        async with pg.expect_file_chooser() as fc:
            await pg.locator(".thumb-add").first.click()
        await (await fc.value).set_files(PHOTO); await pg.wait_for_timeout(700)
    if sos: await pg.locator(".sos-box input").check()
    await pg.locator("form button.btn-block").click(); await pg.wait_for_timeout(600)
    m = re.search(r"/c/(\d+)", pg.url)
    expect(m, f"complaint was not filed (still on {pg.url}); error: {await pg.locator('.err').all_inner_texts()}")
    return int(m.group(1))

async def set_priority(pg, cid, pr="urgent"):
    await go(pg, f"/c/{cid}")
    await btn(pg, "Set priority")
    await pg.locator(f".prio-opt.pr-{pr}").click()
    await btn(pg, "Confirm", ".sheet")

async def assign(pg, cid, worker=None, contractor=None, date=None, frm="17:00", to="18:00"):
    await go(pg, f"/c/{cid}")
    await pg.locator(".actions button", has_text=re.compile("Assign|Reschedule")).first.click(); await pg.wait_for_timeout(300)
    if contractor:
        await btn(pg, "Contract worker", ".sheet")
        await pg.locator(".sheet").get_by_placeholder("Name *").fill(contractor)
        await pg.locator(".sheet").get_by_placeholder("Phone").fill("98765 43210")
    elif worker:
        await pg.locator(".sheet .pick-row", has_text=worker).click()
    if date: await pg.locator(".sheet input[type=date]").fill(date)
    await pg.locator(".sheet input[type=time]").first.fill(frm)
    if to: await pg.locator(".sheet input[type=time]").nth(1).fill(to)
    await pg.wait_for_timeout(300)
    await btn(pg, "Confirm", ".sheet")

def next_weekday(wd):  # 0 = Monday, in IST, strictly after today
    d = datetime.now(IST).date()
    return (d + timedelta(days=(wd - d.weekday()) % 7 or 7)).isoformat()

PHOTO = os.path.join(HERE, "screens", "_photo.jpg")
def make_photo():
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (640, 480), (190, 205, 220)); ImageDraw.Draw(im).rectangle([220, 160, 420, 320], fill=(250, 250, 250)); im.save(PHOTO)

# ================= USE CASES =================

# ---- Filing ----
@case("UC01", "Students log complaints themselves (photo optional)",
      "Riya files a room complaint with no photo → it lands as 'Waiting for HR' and her HR (Arjun) is alerted.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma")
    cid = await file_complaint(pg, "Window glass cracked", cat="Carpentry / Furniture")
    s = await state(pg); c = C(s, cid)
    expect(c["status"] == "submitted" and c["room"] == "914" and c["photos"] == [], f"unexpected: {c['status']} {c['room']}")
    expect(alerts(s, "u-arjun", cid, "new"), "HR not alerted")

@case("UC02", "Photo can be attached at filing",
      "Riya files with a photo → photo is stored on the complaint and shown on its page.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma")
    cid = await file_complaint(pg, "Mirror broken", cat="Carpentry / Furniture", photo=True)
    expect(len(C(await state(pg), cid)["photos"]) == 1, "photo not saved")
    expect(await pg.locator(".card .photos img").count() >= 1, "photo not shown")

@case("UC03", "Mess is out of scope",
      "The category list has no mess / food option.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma"); await go(pg, "/new")
    cats = [x.strip().lower() for x in await pg.locator(".cat").all_inner_texts()]
    expect(len(cats) == 9 and not any("mess" in c or "food" in c for c in cats), f"categories: {cats}")

@case("UC04", "Both personal and common-area complaints",
      "Common complaint needs a spot; hostel-mate Kabir sees it (reporter hidden); Aditi in Hostel 12 doesn't.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma")
    await go(pg, "/new"); await btn(pg, "Common area"); await btn(pg, "Plumbing")
    await pg.get_by_placeholder("e.g. Tube light not working").fill("Washroom tap dripping")
    await pg.locator("form button.btn-block").click(); await pg.wait_for_timeout(400)
    expect("/new" in pg.url, "common complaint went through without a location")
    cid = await file_complaint(pg, "Washroom tap dripping", cat="Plumbing", common=True, location="3rd floor washroom")
    await login(pg, "Kabir Rao"); await go(pg, f"/c/{cid}")
    expect(await pg.locator("dd", has_text="a resident").count() == 1, "reporter not hidden from hostel-mate")
    await go(pg, "/")
    expect(await pg.locator(".ccard", has_text="Washroom tap dripping").count() >= 1, "hostel-mate can't see common issue on Home")
    await login(pg, "Aditi Nair"); await go(pg, f"/c/{cid}")
    expect(await pg.locator(".err-card").count() == 1, "other hostel could open it")

@case("UC05", "Me too on common issues",
      "Kabir taps Me too on Riya's common complaint → he is recorded as a supporter.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma")
    cid = await file_complaint(pg, "Common room fan dead", common=True, location="Common room")
    await login(pg, "Kabir Rao"); await go(pg, f"/c/{cid}")
    await pg.locator("button", has_text="Me too").first.click(); await pg.wait_for_timeout(400)
    s = await state(pg)
    expect(any(x["complaint_id"] == cid and x["user_id"] == "u-kabir" for x in s["supporters"]), "me-too not recorded")

@case("UC06", "'Already reported' only for common-area complaints",
      "My room + matching words → no list. Common area + cooler → existing cooler issue offered with Me too.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma"); await go(pg, "/new")
    await btn(pg, "Electrical"); await pg.get_by_placeholder("e.g. Tube light not working").fill("Tube light cooler corridor")
    await pg.wait_for_timeout(800)
    expect(await pg.locator(".sim-panel").count() == 0, "list shown for a room complaint")
    await btn(pg, "Common area"); await btn(pg, "AC / Geyser / Cooler")
    await pg.get_by_placeholder("e.g. Tube light not working").fill("Cooler water warm"); await pg.wait_for_timeout(800)
    expect(await pg.locator(".sim-panel .ccard", has_text="Water cooler on 2nd floor").count() >= 1, "existing cooler issue not offered")
    expect("None of these" in await pg.locator("form button.btn-block").inner_text(), "submit button not changed")

@case("UC07", "Stop the same person filing the same thing twice",
      "Kabir re-files 'Ants near window' while it's still open → blocked with a clear message.")
async def _(pg):
    await fresh(pg); await login(pg, "Kabir Rao"); await go(pg, "/new")
    await btn(pg, "Pest control"); await pg.get_by_placeholder("e.g. Tube light not working").fill("Ants near window")
    await pg.locator("form button.btn-block").click(); await pg.wait_for_timeout(500)
    expect("already have an open complaint" in " ".join(await pg.locator(".err").all_inner_texts()), "duplicate not blocked")

# ---- HR ----
@case("UC08", "HR (not the student) sets priority; that auto-forwards to SA",
      "Riya has no priority button. Arjun sets Urgent → status 'With SA office', shows in SA's To-assign, Riya is told.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma"); await go(pg, "/c/1001")
    expect(await pg.get_by_role("button", name="Set priority").count() == 0, "student sees Set priority")
    await login(pg, "Arjun Mehta"); await set_priority(pg, 1001, "urgent")
    s = await state(pg)
    expect(C(s, 1001)["status"] == "with_sa" and C(s, 1001)["priority"] == "urgent", "not forwarded")
    expect(alerts(s, "u-riya", 1001, "prioritised") and alerts(s, "u-verma", 1001, "to_assign"), "student/SA not told")
    await login(pg, "R. K. Verma"); await go(pg, "/sa")
    expect(await pg.locator(".kanban .panel", has_text="To assign").locator(".ccard", has_text="Tube light").count() == 1, "not in SA To assign")

@case("UC09", "HR can't reject — only send back for info",
      "No reject option anywhere. Arjun sends back → Riya sees 'HR needs more info', adds detail, resubmits.")
async def _(pg):
    await fresh(pg); await login(pg, "Arjun Mehta"); await go(pg, "/c/1001")
    labels = " ".join(await pg.locator(".actions button").all_inner_texts()).lower()
    expect("reject" not in labels and "send back" in labels, f"HR actions: {labels}")
    await btn(pg, "Send back for info"); await pg.locator(".sheet textarea").fill("Which light, desk or ceiling?")
    await btn(pg, "Confirm", ".sheet")
    await login(pg, "Riya Sharma"); await go(pg, "/c/1001")
    expect(await pg.locator(".detail-head", has_text="HR needs more info").count() == 1, "status not shown to student")
    await btn(pg, "Add details & resubmit"); await pg.locator(".sheet textarea").fill("Desk tube light")
    await btn(pg, "Resubmit", ".sheet")
    expect(C(await state(pg), 1001)["status"] == "submitted", "resubmit failed")

@case("UC10", "HR can mark duplicates",
      "Riya files a second cooler complaint; Arjun merges it into #1002 → it shows 'Merged', Riya now backs #1002.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma")
    cid = await file_complaint(pg, "2nd floor cooler warm water", cat="AC / Geyser / Cooler", common=True, location="2nd floor")
    await login(pg, "Arjun Mehta"); await go(pg, f"/c/{cid}")
    await btn(pg, "Mark duplicate"); await pg.locator(".sheet .pick-row", has_text="#1002").click()
    await btn(pg, "Confirm", ".sheet")
    s = await state(pg)
    expect(C(s, cid)["status"] == "duplicate" and C(s, cid)["duplicate_of"] == 1002, "not merged")
    expect(any(x["complaint_id"] == 1002 and x["user_id"] == "u-riya" for x in s["supporters"]), "reporter not moved onto original")

@case("UC11", "Some hostels have several HRs",
      "Infra Sec adds Kabir as a second HR for Hostel 9 → Kabir gets the HR queue and can set priority too.")
async def _(pg):
    await fresh(pg); await login(pg, "Infra Secretary"); await go(pg, "/admin")
    await pg.locator(".pick-row", has_text="Kabir Rao").click(); await pg.wait_for_timeout(300)
    await pg.locator(".sheet .chip-pick").nth(1).get_by_role("button", name="9", exact=True).click()
    await btn(pg, "Save", ".sheet")
    await login(pg, "Kabir Rao")
    expect(await pg.locator(".side-link", has_text="HR queue").count() == 1, "no HR queue for second HR")
    await set_priority(pg, 1001, "medium")
    expect(C(await state(pg), 1001)["status"] == "with_sa", "second HR couldn't triage")

@case("UC12", "SOS skips HR and goes straight to SA",
      "Riya files SOS → 'With SA office', priority SOS, 2-hour deadline; SA, HR and Infra Sec alerted.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma")
    cid = await file_complaint(pg, "Sparks from geyser switch", sos=True)
    s = await state(pg); c = C(s, cid)
    expect(c["status"] == "with_sa" and c["priority"] == "sos", f"{c['status']}/{c['priority']}")
    hours = (datetime.fromisoformat(c["due_at"].replace("Z", "+00:00")) - datetime.fromisoformat(c["created_at"].replace("Z", "+00:00"))).total_seconds() / 3600
    expect(1.9 < hours < 2.1, f"deadline {hours:.1f}h")
    for u in ["u-verma", "u-pooja", "u-arjun", "u-admin"]:
        expect(alerts(s, u, cid, "sos"), f"{u} not alerted")

@case("UC13", "Priority levels with deadlines (SOS 2h, Urgent 12h, Medium 48h, Low 7d)",
      "Arjun sets Low on one complaint and Urgent on another → deadlines are 168h and 12h.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma")
    a = await file_complaint(pg, "Paint peeling near door", cat="Civil / Seepage")
    await login(pg, "Arjun Mehta"); await set_priority(pg, a, "low"); await set_priority(pg, 1001, "urgent")
    s = await state(pg)
    def h(c): return (datetime.fromisoformat(c["due_at"].replace("Z", "+00:00")) - datetime.fromisoformat(c["triaged_at"].replace("Z", "+00:00"))).total_seconds() / 3600
    expect(abs(h(C(s, a)) - 168) < 0.1 and abs(h(C(s, 1001)) - 12) < 0.1, f"low {h(C(s, a)):.1f}h, urgent {h(C(s, 1001)):.1f}h")

# ---- SA office ----
@case("UC14", "Several SA clerks can assign",
      "Pooja assigns the SOS (#1006) to Ramesh; Verma assigns another complaint → both work.")
async def _(pg):
    await fresh(pg); await login(pg, "Pooja Singh"); await assign(pg, 1006, worker="Ramesh Kumar", date=datetime.now(IST).date().isoformat(), frm="23:30", to="")
    await login(pg, "Arjun Mehta"); await set_priority(pg, 1001, "medium")
    await login(pg, "R. K. Verma"); await assign(pg, 1001, worker="Ramesh Kumar", date=next_weekday(2))
    s = await state(pg)
    expect(C(s, 1006)["status"] == "assigned" and C(s, 1001)["status"] == "assigned", "assignment failed")

@case("UC15", "Visit scheduled around class timings; student told the slot",
      "Assigning Riya's job on a Monday 10:45 warns of her Section H class; at 17:30 no warning; Riya gets a 'Visit scheduled' alert.")
async def _(pg):
    await fresh(pg); await login(pg, "Arjun Mehta"); await set_priority(pg, 1001, "medium")
    await login(pg, "R. K. Verma"); await go(pg, "/c/1001"); await btn(pg, "Assign & schedule")
    await pg.locator(".sheet input[type=date]").fill(next_weekday(0)); await pg.locator(".sheet input[type=time]").first.fill("10:45")
    await pg.wait_for_timeout(500)
    expect(await pg.locator(".sheet .danger", has_text="Clashes with class").count() == 1, "no clash warning at 10:45")
    await pg.locator(".sheet input[type=time]").first.fill("17:30"); await pg.locator(".sheet input[type=time]").nth(1).fill("18:30"); await pg.wait_for_timeout(400)
    expect(await pg.locator(".sheet .danger", has_text="Clashes with class").count() == 0, "false clash at 17:30")
    await btn(pg, "Confirm", ".sheet")
    sch = alerts(await state(pg), "u-riya", 1001, "scheduled")
    expect(sch and "PM" in (sch[-1]["body"] or "").upper(), f"student alert: {sch}")

@case("UC16", "Contract workers get a PDF job card",
      "Verma assigns #1006 to a contract electrician with no login → job card PDF downloads.")
async def _(pg):
    await fresh(pg); await login(pg, "R. K. Verma")
    await assign(pg, 1006, contractor="Raju Electricals", date=datetime.now(IST).date().isoformat(), frm="23:30", to="")
    expect(C(await state(pg), 1006)["contractor"]["name"] == "Raju Electricals", "contractor not saved")
    async with pg.expect_download() as dl:
        await pg.locator(".actions button", has_text="Job card PDF").click()
    d = await dl.value
    expect(d.suggested_filename == "job-card-1006.pdf", d.suggested_filename)

@case("UC17", "Permanent worker: sees job, can hold, must add a photo to finish",
      "Ramesh opens #1013, puts it on hold with a reason, resumes, 'Mark work done' stays disabled until a photo is added.")
async def _(pg):
    await fresh(pg); await login(pg, "Ramesh Kumar"); await go(pg, "/jobs")
    expect(await pg.locator(".ccard", has_text="Corridor tube lights").count() >= 1, "job not in worker list")
    await go(pg, "/c/1013"); await btn(pg, "Put on hold")
    await pg.locator(".sheet textarea").fill("Need new choke"); await btn(pg, "Confirm", ".sheet")
    expect(C(await state(pg), 1013)["status"] == "on_hold", "hold failed")
    await btn(pg, "Resume"); await btn(pg, "Mark work done")
    expect(await pg.locator(".sheet .btn-primary").is_disabled(), "could finish without photo")
    async with pg.expect_file_chooser() as fc:
        await pg.locator(".sheet .thumb-add").click()
    await (await fc.value).set_files(PHOTO); await pg.wait_for_timeout(700)
    await pg.locator(".sheet .btn-primary").click(); await pg.wait_for_timeout(400)
    c = C(await state(pg), 1013)
    expect(c["status"] == "work_done" and c["completion_photo"], "not marked done with photo")

@case("UC18", "Student verifies the fix (or reopens it) and rates",
      "Riya says 'Not fixed' on #1005 → back to SA with a fresh deadline; after redo, 'Yes, fixed' + 4 stars → Resolved.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma"); await go(pg, "/c/1005")
    await btn(pg, "Is it fixed?"); await btn(pg, "Not fixed", ".sheet")
    await pg.locator(".sheet textarea").fill("Door still sags"); await btn(pg, "Confirm", ".sheet")
    c = C(await state(pg), 1005)
    expect(c["status"] == "with_sa" and c["reopen_count"] == 1, f"reopen: {c['status']}")
    await login(pg, "R. K. Verma"); await assign(pg, 1005, worker="Mohd. Salim", date=next_weekday(2))
    await login(pg, "Mohd. Salim"); await go(pg, "/c/1005"); await btn(pg, "Mark work done")
    async with pg.expect_file_chooser() as fc:
        await pg.locator(".sheet .thumb-add").click()
    await (await fc.value).set_files(PHOTO); await pg.wait_for_timeout(700)
    await pg.locator(".sheet .btn-primary").click(); await pg.wait_for_timeout(400)
    await login(pg, "Riya Sharma"); await go(pg, "/c/1005")
    await btn(pg, "Is it fixed?"); await btn(pg, "Yes, fixed", ".sheet")
    await pg.locator(".sheet .stars button").nth(3).click(); await btn(pg, "Confirm", ".sheet")
    c = C(await state(pg), 1005)
    expect(c["status"] == "resolved" and c["rating"] == 4, f"{c['status']} rating {c['rating']}")

@case("UC19", "Common-area fixes can be confirmed by the HR",
      "Worker finishes common job #1013; Arjun (HR, not the reporter) confirms it.")
async def _(pg):
    await fresh(pg); await login(pg, "R. K. Verma"); await go(pg, "/c/1013"); await btn(pg, "Mark work done")
    await pg.locator(".sheet .btn-primary").click(); await pg.wait_for_timeout(400)
    await login(pg, "Arjun Mehta"); await go(pg, "/c/1013")
    await btn(pg, "Is it fixed?"); await btn(pg, "Yes, fixed", ".sheet"); await btn(pg, "Confirm", ".sheet")
    expect(C(await state(pg), 1013)["status"] == "resolved", "HR couldn't confirm")

@case("UC20", "Missed deadlines escalate to HR and SA office",
      "Deadline on an assigned job passes → the 15-minute job alerts HR, both SA clerks and Infra Sec, once; card shows Overdue.")
async def _(pg):
    await fresh(pg); await login(pg, "R. K. Verma")
    past = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    await set_state(pg, lambda s: C(s, 1015).update(due_at=past, escalated_at=None))
    await pg.evaluate("window.hgpDemo.runMaintenance()"); await pg.evaluate("window.hgpDemo.runMaintenance()")
    s = await state(pg)
    for u in ["u-arjun", "u-verma", "u-pooja", "u-admin"]:
        expect(len(alerts(s, u, 1015, "overdue")) == 1, f"{u}: {len(alerts(s, u, 1015, 'overdue'))} overdue alerts")
    await pg.reload(); await go(pg, "/sa")
    expect(await pg.locator(".kanban .panel", has_text="Overdue").locator(".ccard", has_text="Flush leaking").count() == 1, "not in Overdue column")

@case("UC21", "Unconfirmed fixes close themselves after 72 hours",
      "#1005 marked done 80h ago with no reply → the job closes it as Resolved.")
async def _(pg):
    await fresh(pg); await login(pg, "R. K. Verma")
    old = (datetime.now(timezone.utc) - timedelta(hours=80)).isoformat()
    await set_state(pg, lambda s: C(s, 1005).update(done_at=old))
    await pg.evaluate("window.hgpDemo.runMaintenance()")
    expect(C(await state(pg), 1005)["status"] == "resolved", "not auto-closed")

@case("UC22", "Complaints are not anonymous to the people handling them",
      "SA and the assigned worker see the student's name and phone on #1003.")
async def _(pg):
    await fresh(pg)
    for who in ["R. K. Verma", "Suresh Yadav"]:
        await login(pg, who); await go(pg, "/c/1003")
        expect(await pg.locator("dd", has_text="Aditi Nair").count() == 1 and await pg.locator("a.call", has_text="98100 00003").count() == 1, f"{who} can't see reporter")

# ---- Roles ----
@case("UC23", "Infra Sec is not the HR",
      "Infra Sec has no HR queue, no priority/assign buttons on any complaint, still sees everything and gets SOS + overdue alerts.")
async def _(pg):
    await fresh(pg); await login(pg, "Infra Secretary")
    nav = " ".join(await pg.locator(".side-link").all_inner_texts())
    expect("HR queue" not in nav and "SA desk" in nav and "Admin" in nav, f"nav: {nav}")
    for cid in [1001, 1006, 1003]:
        await go(pg, f"/c/{cid}")
        acts = " ".join(await pg.locator(".actions button").all_inner_texts())
        expect(not re.search("priority|Assign|Send back|duplicate", acts), f"#{cid} actions: {acts}")
    s = await state(pg)
    expect(alerts(s, "u-admin", kind="sos") and alerts(s, "u-admin", kind="overdue"), "no SOS/overdue alerts")

@case("UC24", "There is no warden",
      "No warden in the login list, the role list or anywhere in the demo people.")
async def _(pg):
    await fresh(pg)
    expect("warden" not in (await pg.locator(".login").inner_text()).lower(), "warden on login screen")
    await login(pg, "Infra Secretary"); await go(pg, "/admin")
    expect("warden" not in (await pg.locator(".content").inner_text()).lower(), "warden in admin")

# ---- Notice board ----
@case("UC25", "Water quality (TDS) shown only to that hostel; HR posts for own hostel only",
      "Aditi (H12) sees only H12 coolers and can't switch to H9; Riya can't post; Arjun can post only to Hostel 9.")
async def _(pg):
    await fresh(pg); await login(pg, "Aditi Nair"); await go(pg, "/board")
    expect(await pg.locator(".tabs .tab").count() == 0, "resident can switch hostels")
    await pg.locator(".group", has_text="Drinking water").locator(".group-head").click()
    locs = await pg.locator(".water-loc").all_inner_texts()
    expect(locs == ["Common area cooler"], f"H12 resident sees: {locs}")
    await login(pg, "Riya Sharma"); await go(pg, "/board")
    expect(await pg.get_by_role("button", name="New post").count() == 0, "student can post")
    await login(pg, "Arjun Mehta"); await go(pg, "/board"); await btn(pg, "New post")
    opts = await pg.locator(".sheet select option").all_inner_texts()
    expect(opts == ["Hostel 9"], f"HR can post to: {opts}")
    await pg.get_by_placeholder("e.g. 2nd floor cooler near stairs").fill("1st floor cooler")
    await pg.locator(".sheet input[inputmode=decimal]").first.fill("2350"); await btn(pg, "Confirm", ".sheet")
    await pg.locator(".group", has_text="Drinking water").locator(".group-head").click()
    expect(await pg.locator(".water.lv-bad", has_text="1st floor cooler").count() == 1, "unsafe reading not flagged red")

@case("UC26", "Board is folded so it isn't cluttered; TDS hidden until opened",
      "On load no TDS numbers are visible, sections are one-line rows, opening one closes the other; live outage stays open.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma"); await go(pg, "/board")
    expect(await pg.locator(".tds").count() == 0, "TDS visible on load")
    expect(await pg.locator(".group").count() >= 6 and await pg.locator(".group.open").count() == 0, "groups not folded")
    expect(await pg.locator(".panel", has_text="Happening now").count() == 1, "live outage hidden")
    await pg.locator(".group", has_text="Drinking water").locator(".group-head").click()
    expect(await pg.locator(".tds").count() == 3, "water didn't open")
    await pg.locator(".group", has_text="Notices").locator(".group-head").click()
    expect(await pg.locator(".tds").count() == 0 and await pg.locator(".group.open").count() == 1, "more than one open")

@case("UC27", "Deleted board posts can be recovered (Pooja's question)",
      "Pooja removes a notice → it goes to 'Recently removed' with her name → she restores it.")
async def _(pg):
    await fresh(pg); await login(pg, "Pooja Singh"); await go(pg, "/board")
    await pg.locator(".group", has_text="Notices").locator(".group-head").click()
    await pg.locator(".group.open button[aria-label='Remove']").first.click(); await pg.wait_for_timeout(400)
    await pg.locator(".group", has_text="Recently removed").locator(".group-head").click()
    row = pg.locator(".bin-row").first
    expect("Pooja Singh" in await row.inner_text(), "remover not shown")
    title = await row.locator("b").inner_text()
    await row.get_by_role("button", name="Restore", exact=True).click(); await pg.wait_for_timeout(400)
    s = await state(pg)
    expect(any(b["title"] == title and not b.get("deleted_at") for b in s["board"]), "not restored")

@case("UC28", "Entrance TV screen works without login, shows no personal details",
      "Infra Sec makes Hostel 9's link → opens logged-out with water/outages/QR, no room numbers; a wrong link is refused.")
async def _(pg):
    await fresh(pg); await login(pg, "Infra Secretary"); await go(pg, "/admin")
    await pg.get_by_role("tab", name="TV display screens").click()
    await pg.locator(".display-row").nth(8).get_by_role("button").click(); await pg.wait_for_timeout(400)
    link = await pg.locator(".display-row").nth(8).locator("code").inner_text()
    await pg.evaluate("localStorage.setItem('hgp_demo_v4', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('hgp_demo_v4')), {current: null})))")
    await pg.set_viewport_size({"width": 1920, "height": 1080}); await pg.goto(link); await pg.reload(); await pg.wait_for_timeout(800)
    body = await pg.locator(".tv").inner_text()
    expect("Hostel 9 notice board" in body and await pg.locator(".tv-qr img").count() == 1, "TV didn't load")
    expect("Room" not in body and "914" not in body, "room numbers on TV")
    await pg.goto(link[:-6] + "abcdef"); await pg.reload(); await pg.wait_for_timeout(500)
    expect(await pg.locator(".tv-err").count() == 1, "wrong link not refused")

# ---- Letting people know ----
@case("UC29", "Hostel-mates find out about common issues without hunting",
      "Arjun confirms Riya's common issue → Kabir gets an in-app (not email) 'same problem?' alert; WhatsApp share button is there.")
async def _(pg):
    await fresh(pg); await login(pg, "Riya Sharma")
    cid = await file_complaint(pg, "Corridor light flickering 3rd floor", common=True, location="3rd floor corridor")
    await login(pg, "Arjun Mehta"); await set_priority(pg, cid, "medium")
    s = await state(pg); a = alerts(s, "u-kabir", cid, "hostel_issue")
    expect(a and a[0]["email"] is False, f"Kabir alert: {a}")
    expect(not alerts(s, "u-aditi", cid), "other hostel alerted")
    await login(pg, "Kabir Rao"); await go(pg, f"/c/{cid}")
    href = await pg.locator("a.btn-wa").get_attribute("href")
    expect(href.startswith("https://wa.me/?text=") and "Corridor" in href, "no WhatsApp share")

@case("UC30", "Every worker has cases to show",
      "Ramesh, Suresh, Salim and Anil each have at least one open job and a 'New job' alert.")
async def _(pg):
    await fresh(pg); await login(pg, "Ramesh Kumar")
    s = await state(pg)
    for w in ["u-ramesh", "u-suresh", "u-salim", "u-anil"]:
        open_ = [c for c in s["complaints"] if c["assigned_worker"] == w and c["status"] in ("assigned", "on_hold")]
        expect(open_ and alerts(s, w, kind="job"), f"{w}: {len(open_)} open jobs")

# ---- Language & layout ----
EN_UI = sorted({v for k, v in STR["en"].items() if isinstance(v, str) and len(v) >= 4 and "{" not in v and STR["hi"].get(k) != v
                and re.search("[A-Za-z]{3}", v) and k not in ("app_name", "login_email_ph", "lang_en")}, key=len, reverse=True)
async def english_leftovers(pg):
    txt = await pg.locator(".shell").inner_text()
    return [v for v in EN_UI if re.search(r"(?<![A-Za-z])" + re.escape(v) + r"(?![A-Za-z])", txt)]

@case("UC31", "Hindi mode has no English UI text left",
      "Switch to हिंदी and visit Home, New, a complaint, Board (all sections), Alerts, SA desk and Worker jobs: no English label, dates in Hindi.")
async def _(pg):
    await fresh(pg, 390, 844); await login(pg, "Riya Sharma"); await hindi(pg)
    bad = {}
    for path in ["/", "/new", "/c/1002", "/board", "/alerts", "/stats", "/profile"]:
        await go(pg, path)
        if path == "/board":
            for g in await pg.locator(".group-head").all(): await g.click(); await pg.wait_for_timeout(150)
        left = await english_leftovers(pg)
        if left: bad[path] = left
    for who, paths in [("R. K. Verma", ["/sa", "/sa/1003"]), ("Ramesh Kumar", ["/jobs", "/c/1014", "/alerts"])]:
        await login(pg, who); await hindi(pg)
        for path in paths:
            await go(pg, path); left = await english_leftovers(pg)
            if left: bad[f"{who} {path}"] = left
    expect(not bad, f"English left in Hindi mode: {bad}")
    await go(pg, "/c/1014")
    expect(await pg.locator("a.translate").count() == 1, "no 'read in Hindi' button on complaint")
    await go(pg, "/jobs")
    expect(re.search("दिस|नव", await pg.locator(".ccard").first.inner_text()), "dates not in Hindi")

@case("UC32", "Server errors appear in Hindi too",
      "In Hindi mode, re-filing an open complaint shows the error in Hindi.")
async def _(pg):
    await fresh(pg); await login(pg, "Kabir Rao"); await hindi(pg); await go(pg, "/new")
    await pg.locator(".cat").nth(5).click(); await pg.locator("input[maxlength='120']").fill("Ants near window")
    await pg.locator("form button.btn-block").click(); await pg.wait_for_timeout(500)
    err = " ".join(await pg.locator(".err").all_inner_texts())
    expect(re.search("[ऀ-ॿ]", err) and "already" not in err, f"error: {err}")

@case("UC33", "Mobile first: nothing spills sideways on a phone",
      "At 390px wide, every main screen for student, SA and worker fits the width and has the bottom nav.")
async def _(pg):
    await fresh(pg, 390, 844); bad = []
    for who, paths in [("Riya Sharma", ["/", "/new", "/c/1002", "/board", "/stats", "/alerts"]), ("R. K. Verma", ["/sa", "/sa/1006"]), ("Ramesh Kumar", ["/jobs", "/jobs/1013"])]:
        await login(pg, who)
        for path in paths:
            await go(pg, path)
            w = await pg.evaluate("Math.max(document.documentElement.scrollWidth, ...[...document.querySelectorAll('.drawer')].map(d => d.scrollWidth))")
            if w > 392: bad.append(f"{who} {path}: {w}px")
            if await pg.locator("nav.bottom").count() == 0: bad.append(f"{who} {path}: no bottom nav")
    expect(not bad, "; ".join(bad))

@case("UC34", "Desktop uses the full width; complaint opens beside the queue",
      "At 1440px the SA desk shows all 5 columns on screen; clicking a card opens the side drawer with the queue still behind it.")
async def _(pg):
    await fresh(pg, 1440, 900); await login(pg, "R. K. Verma"); await go(pg, "/sa")
    boxes = [await p.bounding_box() for p in await pg.locator(".kanban .panel").all()]
    expect(len(boxes) == 5 and all(b["x"] + b["width"] <= 1441 for b in boxes), f"columns: {[(round(b['x']), round(b['width'])) for b in boxes]}")
    await pg.locator(".kanban .ccard").first.click(); await pg.wait_for_timeout(500)
    expect(await pg.locator(".drawer").count() == 1 and await pg.locator(".kanban").count() == 1 and "/sa/" in pg.url, "drawer not beside queue")

@case("UC35", "Assigning from the drawer updates the queue at once",
      "Verma assigns the SOS from the drawer → it leaves 'To assign' and appears in 'Scheduled' without a reload.")
async def _(pg):
    await fresh(pg, 1440, 900); await login(pg, "R. K. Verma"); await go(pg, "/sa/1006")
    await btn(pg, "Assign & schedule"); await btn(pg, "Confirm", ".sheet"); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)
    sched = pg.locator(".kanban .panel", has_text="Scheduled")
    expect(await sched.locator(".ccard", has_text="Sparking").count() == 1, "queue didn't update")

# ================= runner =================
async def main():
    for old in glob.glob(os.path.join(HERE, "screens", "UC*.png")): os.remove(old)   # last run's failure shots
    make_photo()
    results = []
    async with async_playwright() as p:
        b = await p.chromium.launch(**({"executable_path": args.chrome} if args.chrome else {}), args=["--no-sandbox"])
        for cid, title, how, fn in CASES:
            if args.only and not cid.startswith(args.only): continue
            ctx = await b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            t0 = time.time()
            try:
                await fn(pg)
                expect(not errs, f"browser errors: {errs}")
                results.append((cid, title, how, "PASS", "", time.time() - t0)); print(f"PASS {cid} {title}")
            except Exception as e:
                shot = os.path.join(HERE, "screens", f"{cid}.png")
                try: await pg.screenshot(path=shot, full_page=True)
                except Exception: pass
                msg = str(e) if isinstance(e, Check) else f"{type(e).__name__}: {str(e).splitlines()[0]}"
                results.append((cid, title, how, "FAIL", msg, time.time() - t0)); print(f"FAIL {cid} {title}\n     {msg}")
            await ctx.close()
        await b.close()
    passed = sum(r[3] == "PASS" for r in results)
    with open(os.path.join(HERE, "REPORT.md"), "w") as f:
        f.write(f"# Use-case test report\n\nRun {datetime.now(IST).strftime('%d %b %Y, %H:%M')} IST against {URL} (demo mode). **{passed}/{len(results)} passed.**\n\n")
        f.write("| # | Use case | What the test does | Result |\n|---|---|---|---|\n")
        for cid, title, how, res, msg, dt in results:
            f.write(f"| {cid} | {title} | {how} | {'✅ Pass' if res == 'PASS' else '❌ ' + msg.replace('|', '/')} |\n")
    print(f"\n{passed}/{len(results)} passed")
    sys.exit(0 if passed == len(results) else 1)

asyncio.run(main())
