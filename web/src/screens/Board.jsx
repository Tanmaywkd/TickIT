import { useEffect, useRef, useState } from "react";
import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { useApp } from "../App.jsx";
import { HOSTELS } from "../lib/constants.js";
import { fmtDate, fmtDateTime, fmtTime, todayIST, istToISO, ago, isoToISTDate } from "../lib/time.js";
import { tdsLevel, phOff, cleaningOverdue } from "../lib/water.js";
import { CatIcon, Empty, ErrorBox, Icon, Loading, Meta, Panel, PhotoPicker, PriorityChip, Sheet, StatusChip, useLoad } from "../components/ui.jsx";

const KIND_ICON = { outage: "bolt", work: "wrench", notice: "pushpin", water: "drop" };
const UTIL_ICON = { power: "plug", water: "drop", network: "wifi", other: "alert" };
const WORK_ICON = { pest: "bug", tank: "tank", painting: "paint", repair: "wrench", other: "wrench" };

export function canPostTo(me, h) {
  return ["sa", "admin"].includes(me.role) || (h != null && me.hr_hostels.includes(Number(h)));
}

export default function Board({ onSeen }) {
  const { t, ut, lang } = useI18n();
  const { me, toast } = useApp();
  const wide = ["sa", "viewer", "admin"].includes(me.role);
  const choices = wide ? HOSTELS : [...new Set([me.hostel_id, ...me.hr_hostels].filter(Boolean))].sort((a, b) => a - b);
  const [h, setH] = useState(me.hostel_id || choices[0] || 1);
  // SA / Infra Sec have no hostel of their own: open on the busiest one
  useEffect(() => {
    if (me.hostel_id || !wide) return;
    api.stats().then((st) => { const top = [...st.by_hostel].sort((a, b) => b.open - a.open)[0]; if (top) setH(top.hostel_id); }).catch(() => {});
  }, [me.hostel_id, wide]);
  const [b, err, reload] = useLoad(() => api.boardView(h), [h]);
  const [posting, setPosting] = useState(false);
  const seen = useRef(false);
  useEffect(() => { if (!seen.current) { seen.current = true; api.boardMarkSeen().then(onSeen).catch(() => {}); } }, [onSeen]);

  const [removed, , reloadRemoved] = useLoad(() => api.boardRemoved(h), [h]);
  const del = async (p) => { try { await api.boardDelete(p.id); reload(); reloadRemoved(); toast(t("board_removed_toast")); } catch (x) { toast(x.message); } };
  const restore = async (r) => { try { await api.boardRestore(r.id); reload(); reloadRemoved(); toast(t("board_restored")); } catch (x) { toast(x.message); } };
  const mayDelete = (p) => p.mine || ["sa", "admin"].includes(me.role);

  const posts = b?.posts || [];
  const now = posts.filter((p) => p.live && p.kind !== "notice");
  const outages = posts.filter((p) => p.kind === "outage" && !p.live);
  const work = posts.filter((p) => p.kind === "work" && !p.live);
  const notices = posts.filter((p) => p.kind === "notice");

  // Everything except live disruptions is folded into one-line groups; tap to open one at a time
  const [open, setOpen] = useState(null);
  const toggle = (id) => setOpen((o) => (o === id ? null : id));
  const when = (p) => (p.starts_at ? fmtDateTime(p.starts_at, lang) : ago(p.created_at, t));

  const water = b?.water || [];
  const lv = { good: 0, high: 0, bad: 0 };
  for (const w of water) lv[tdsLevel(w.tds)]++;
  const cleanDue = water.filter((w) => cleaningOverdue(w.next_cleaning)).length;
  const lastTest = water.map((w) => w.tested_on).sort().pop();
  const waterTone = lv.bad ? "sos" : lv.high || cleanDue ? "urgent" : "ok";

  return (
    <div className="stack">
      <div className="page-head">
        <div><h1>{t("board_title", { hostel: h })}</h1></div>
        {canPostTo(me, h) && <button className="btn btn-primary" onClick={() => setPosting(true)}><Icon name="plus" size={18} /> {t("board_new")}</button>}
      </div>
      {choices.length > 1 && (
        <div className="tabs">{choices.map((x) => <button key={x} className={`tab ${x === h ? "on" : ""}`} onClick={() => { setH(x); setOpen(null); }}>H{x}</button>)}</div>
      )}
      {err && <ErrorBox error={err} retry={reload} />}
      {!b && !err && <Loading />}
      {b && (
        <>
          {now.length > 0 && (
            <Panel title={t("board_now")} count={now.length} tone="urgent">
              {now.map((p) => <PostCard key={p.id} p={p} onDelete={mayDelete(p) && (() => del(p))} live />)}
            </Panel>
          )}

          <div className="groups">
            <Group id="water" open={open} onToggle={toggle} icon="drop" title={t("board_water")} tone={waterTone} count={water.length}
              summary={water.length ? (
                <>
                  {lv.bad > 0 && <span className="chip lvchip lv-bad">{t("board_sum_bad", { n: lv.bad })}</span>}
                  {lv.high > 0 && <span className="chip lvchip lv-high">{t("board_sum_high", { n: lv.high })}</span>}
                  {lv.good > 0 && <span className="chip lvchip lv-good">{t("board_sum_ok", { n: lv.good })}</span>}
                  {cleanDue > 0 && <span className="chip st-overdue">{t("board_sum_clean_due", { n: cleanDue })}</span>}
                  <span>{t("board_sum_coolers", { n: water.length })}</span>{lastTest && <span>{t("board_sum_last_test", { date: fmtDate(lastTest, lang) })}</span>}
                </>
              ) : t("board_water_none")}>
              {water.length ? <div className="water-grid">{water.map((w) => <WaterCard key={w.id} w={w} />)}</div> : <Empty text={t("board_water_none")} />}
              <p className="small muted">{t("board_tds_help")}</p>
            </Group>

            <Group id="issues" open={open} onToggle={toggle} icon="hand" title={t("board_issues")} count={b.issues.length}
              tone={b.issues.some((c) => c.overdue) ? "sos" : b.issues.length ? "accent" : "muted"}
              summary={b.issues.length ? <>{b.issues.some((c) => c.overdue) && <span className="chip st-overdue">{t("overdue")}</span>}<span>{t("board_sum_issues", { n: b.issues.length, title: ut(b.issues[0].title) })}</span></> : t("board_issues_none")}>
              <p className="small muted">{t("board_issues_hint")}</p>
              {b.issues.map((c) => (
                <a key={c.id} href={`#/c/${c.id}`} className="card issue-row">
                  <span className="ccard-icon"><CatIcon id={c.category} size={18} /></span>
                  <span className="stack-xs">
                    <b>{ut(c.title)}</b>
                    <Meta className="small muted">{ut(c.location)}{c.supporters > 0 && <span className="meta-i"><Icon name="hand" size={14} />{c.supporters + 1}</span>}</Meta>
                    <span className="ccard-meta"><PriorityChip p={c.priority} /><StatusChip status={c.status} overdue={c.overdue} />
                      {c.status === "assigned" && c.visit_at && <span className="small muted meta-i"><Icon name="calendar" size={14} />{fmtDateTime(c.visit_at, lang)}</span>}</span>
                  </span>
                </a>
              ))}
            </Group>

            <Group id="outages" open={open} onToggle={toggle} icon="bolt" title={t("board_outages")} count={outages.length} tone={outages.length ? "violet" : "muted"}
              summary={outages.length ? t("board_sum_next", { title: ut(outages[0].title), when: when(outages[0]) }) : t("board_empty")}>
              {outages.map((p) => <PostCard key={p.id} p={p} onDelete={mayDelete(p) && (() => del(p))} />)}
            </Group>

            <Group id="work" open={open} onToggle={toggle} icon="wrench" title={t("board_work")} count={work.length} tone={work.length ? "blue" : "muted"}
              summary={work.length ? t("board_sum_next", { title: ut(work[0].title), when: when(work[0]) }) : t("board_empty")}>
              {work.map((p) => <PostCard key={p.id} p={p} onDelete={mayDelete(p) && (() => del(p))} />)}
            </Group>

            <Group id="notices" open={open} onToggle={toggle} icon="pushpin" title={t("board_notices")} count={notices.length} tone={notices.length ? "accent" : "muted"}
              summary={notices.length ? t("board_sum_latest", { title: ut(notices[0].title) }) : t("board_empty")}>
              {notices.map((p) => <PostCard key={p.id} p={p} onDelete={mayDelete(p) && (() => del(p))} />)}
            </Group>

            <Group id="info" open={open} onToggle={toggle} icon="home" title={t("board_hostel_info")} tone="muted"
              summary={<><span>{t("board_sum_info", { raised: b.month.raised, fixed: b.month.resolved })}</span>{b.hrs.length > 0 && <span>HR: {b.hrs.map((x) => x.name).join(", ")}</span>}</>}>
              <div className="grid2 board-foot">
                <div className="card">
                  <h3>{t("board_month")}</h3>
                  <div className="mini-stats">
                    <div><b>{b.month.raised}</b><span>{t("board_raised")}</span></div>
                    <div><b>{b.month.resolved}</b><span>{t("board_resolved")}</span></div>
                    <div><b>{b.month.avg_hours != null ? t("stats_hours", { n: b.month.avg_hours }) : "—"}</b><span>{t("board_avg")}</span></div>
                    <div><b>{b.month.on_time_pct != null ? `${b.month.on_time_pct}%` : "—"}</b><span>{t("board_on_time")}</span></div>
                  </div>
                </div>
                <div className="card">
                  <h3>{t("board_hrs")}</h3>
                  {b.hrs.length ? b.hrs.map((x, i) => <div key={i}>{x.name}{x.room && <span className="muted small">, {t("detail_room")} {x.room}</span>}</div>) : <span className="muted">{t("none_yet")}</span>}
                </div>
              </div>
            </Group>

            {removed?.length > 0 && (
              <Group id="removed" open={open} onToggle={toggle} icon="trash" title={t("board_removed")} count={removed.length} tone="muted" summary={t("board_sum_removed")}>
                <p className="small muted">{t("board_removed_help")}</p>
                <div className="card flush-card">
                  {removed.map((r) => (
                    <div key={r.id} className="bin-row">
                      <span className="post-i"><Icon name={KIND_ICON[r.kind]} size={18} /></span>
                      <span className="grow">
                        <b>{ut(r.title)}</b>
                        <Meta className="small muted">{t("board_removed_by", { name: r.removed_by || t("someone"), when: ago(r.deleted_at, t) })}{t("board_purge", { date: fmtDate(r.purge_at, lang) })}</Meta>
                      </span>
                      <button className="btn btn-sm btn-outline" onClick={() => restore(r)}><Icon name="restore" size={16} /> {t("board_restore")}</button>
                    </div>
                  ))}
                </div>
              </Group>
            )}
          </div>
        </>
      )}
      {posting && <PostSheet me={me} hostel={h} onClose={() => setPosting(false)} onDone={() => { setPosting(false); reload(); toast(t("saved")); }} />}
    </div>
  );
}

// One folded section of the board: icon, title, count and a one-line summary; opens in place
function Group({ id, open, onToggle, icon, title, count, tone, summary, children }) {
  const { t, ut } = useI18n();
  const isOpen = open === id;
  return (
    <section className={`group tone-${tone || "muted"} ${isOpen ? "open" : ""}`}>
      <button className="group-head" onClick={() => onToggle(id)} aria-expanded={isOpen}>
        <span className="group-i"><Icon name={icon} size={20} /></span>
        <span className="group-text">
          <span className="group-title">{title}{count != null && <span className="count">{count}</span>}</span>
          <span className="group-sum">{summary}</span>
        </span>
        <span className="group-cta"><span className="cta-label">{isOpen ? t("grp_close") : t("grp_open")}</span><span className="chev"><Icon name="chevron" size={18} /></span></span>
      </button>
      {isOpen && <div className="group-body">{children}</div>}
    </section>
  );
}

export function PostCard({ p, onDelete, live, big }) {
  const { t, ut, lang } = useI18n();
  const icon = p.kind === "outage" ? UTIL_ICON[p.data?.utility] || "alert" : p.kind === "work" ? WORK_ICON[p.data?.work] || "wrench" : KIND_ICON[p.kind];
  const sameDay = p.starts_at && p.ends_at && isoToISTDate(p.starts_at) === isoToISTDate(p.ends_at);
  return (
    <div className={`card post k-${p.kind} ${live ? "is-live" : ""} ${p.pinned ? "is-pinned" : ""} ${big ? "big" : ""}`}>
      <span className="post-i"><Icon name={icon} size={18} /></span>
      <div className="stack-xs grow">
        <div className="row between gap8">
          <Meta className="small muted">
            {p.kind === "outage" ? t(`util_${p.data?.utility || "other"}`) : p.kind === "work" ? t(`work_${p.data?.work || "other"}`) : t(`kind_${p.kind}`)}
            {p.hostel_id == null && t("board_all_hostels")}{p.pinned && t("board_pinned")}
          </Meta>
          {onDelete && <button className="icon-btn sm" onClick={onDelete} aria-label={t("board_delete")}><Icon name="trash" size={16} /></button>}
        </div>
        <b className="post-title">{ut(p.title)}</b>
        {p.starts_at && (
          <div className={`when ${live ? "live" : ""}`}>
            <Icon name="calendar" size={14} />{fmtDateTime(p.starts_at, lang)}{p.ends_at && ` – ${sameDay ? fmtTime(p.ends_at, lang) : fmtDateTime(p.ends_at, lang)}`}
          </div>
        )}
        {p.data?.action && <div className="action-note">{ut(p.data.action)}</div>}
        {p.body && <div className="post-body">{ut(p.body)}</div>}
        {p.photos?.length > 0 && <div className="photos">{p.photos.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer" className="thumb"><img src={u} alt="" /></a>)}</div>}
        {!big && <Meta className="small muted">{p.author && t("board_by", { name: p.author })}{ago(p.created_at, t)}</Meta>}
      </div>
    </div>
  );
}

export function WaterCard({ w, big }) {
  const { t, ut, lang } = useI18n();
  const lvl = tdsLevel(w.tds);
  const max = Math.max(600, ...w.history.map((x) => x.tds));
  return (
    <div className={`card water lv-${lvl} ${big ? "big" : ""}`}>
      <div className="water-top">
        <span className="water-loc">{ut(w.location)}</span>
        <span className={`chip lvchip lv-${lvl}`}>{t(`board_tds_${lvl}`)}</span>
      </div>
      <div className="water-main">
        <div><span className="tds">{Math.round(w.tds)}</span><span className="unit">ppm {t("board_tds")}</span></div>
        {w.ph != null && <div className={`ph ${phOff(w.ph) ? "danger" : ""}`}><b>{w.ph}</b> {t("board_ph")}{phOff(w.ph) && <div className="small">{t("board_ph_off")}</div>}</div>}
      </div>
      {w.history.length > 1 && (
        <div className="spark" title={t("board_history")} aria-label={t("board_history")}>
          {[...w.history].reverse().map((x, i) => <span key={i} className={`lv-${tdsLevel(x.tds)}`} style={{ height: `${Math.max(8, (x.tds / max) * 100)}%` }} title={`${x.tested_on}: ${x.tds}`} />)}
        </div>
      )}
      <div className="water-meta small">
        <span>{t("board_tested", { date: fmtDate(w.tested_on, lang) })}{w.tested_by && `, ${ut(w.tested_by)}`}</span>
        {w.last_cleaned && <span>{t("board_cleaned", { date: fmtDate(w.last_cleaned, lang) })}</span>}
        {w.next_cleaning && <span className={cleaningOverdue(w.next_cleaning) ? "danger" : ""}>{t("board_next_clean", { date: fmtDate(w.next_cleaning, lang) })}</span>}
      </div>
      {!big && w.body && <div className="small post-body">{ut(w.body)}</div>}
      {!big && w.photos?.length > 0 && <div className="photos">{w.photos.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer" className="thumb"><img src={u} alt="" /></a>)}</div>}
    </div>
  );
}

function PostSheet({ me, hostel, onClose, onDone }) {
  const { t, ut } = useI18n();
  const wide = ["sa", "admin"].includes(me.role);
  const hostelOpts = wide ? [null, ...HOSTELS] : me.hr_hostels;
  const [h, setH] = useState(canPostTo(me, hostel) ? hostel : hostelOpts.find((x) => x != null) ?? null);
  const [kind, setKind] = useState("water");
  const [f, setF] = useState({ title: "", body: "", location: "", tds: "", ph: "", tested_on: todayIST(), tested_by: "", last_cleaned: "", next_cleaning: "",
    utility: "power", work: "pest", action: "", date: todayIST(1), from: "10:00", to: "13:00", until: "", pinned: false, photos: [] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const kinds = ["water", "outage", "work", "notice"].filter((k) => k !== "water" || h != null);

  const submit = async () => {
    setErr(""); setBusy(true);
    try {
      const p = { hostel_id: h, kind, title: f.title, body: f.body, pinned: f.pinned, photos: f.photos, data: {} };
      if (kind === "water") p.data = { location: f.location, tds: f.tds, ph: f.ph, tested_on: f.tested_on, tested_by: f.tested_by, last_cleaned: f.last_cleaned, next_cleaning: f.next_cleaning };
      if (kind === "outage" || kind === "work") {
        p.starts_at = istToISO(f.date, f.from); p.ends_at = istToISO(f.date, f.to);
        p.data = kind === "outage" ? { utility: f.utility } : { work: f.work, action: f.action };
        if (!p.title) p.title = kind === "outage" ? t(`util_${f.utility}`) : t(`work_${f.work}`);
      }
      if (kind === "notice" && f.until) p.ends_at = istToISO(f.until, "23:59");
      await api.boardPost(p);
      onDone();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };

  return (
    <Sheet title={t("board_new")} onClose={onClose}>
      <div className="stack-sm">
        <label className="field"><span className="label">{t("f_hostel")}</span>
          <select value={h ?? ""} onChange={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); setH(v); if (v == null && kind === "water") setKind("outage"); }}>
            {hostelOpts.map((x) => <option key={x ?? "all"} value={x ?? ""}>{x == null ? t("board_all_hostels") : t("hostel_n", { n: x })}</option>)}
          </select>
        </label>
        <div className="chip-pick">{kinds.map((k) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{KIND_ICON[k]} {t(`kind_${k}`)}</button>)}</div>

        {kind === "water" && (
          <>
            <label className="field"><span className="label">{t("f_location")} *</span><input placeholder={t("f_location_ph")} value={f.location} onChange={set("location")} /></label>
            <div className="grid2">
              <label className="field"><span className="label">{t("f_tds")} *</span><input inputMode="decimal" value={f.tds} onChange={set("tds")} /></label>
              <label className="field"><span className="label">{t("f_ph")}</span><input inputMode="decimal" value={f.ph} onChange={set("ph")} /></label>
            </div>
            {f.tds !== "" && !isNaN(f.tds) && <div className={`chip lvchip lv-${tdsLevel(f.tds)} self-start`}>{t(`board_tds_${tdsLevel(f.tds)}`)}</div>}
            <div className="grid2">
              <label className="field"><span className="label">{t("f_tested_on")}</span><input type="date" value={f.tested_on} onChange={set("tested_on")} /></label>
              <label className="field"><span className="label">{t("f_tested_by")}</span><input value={f.tested_by} onChange={set("tested_by")} /></label>
              <label className="field"><span className="label">{t("f_last_cleaned")}</span><input type="date" value={f.last_cleaned} onChange={set("last_cleaned")} /></label>
              <label className="field"><span className="label">{t("f_next_cleaning")}</span><input type="date" value={f.next_cleaning} onChange={set("next_cleaning")} /></label>
            </div>
            <PhotoPicker label={t("f_report_photo")} value={f.photos} onChange={(v) => setF({ ...f, photos: v })} max={2} />
            <textarea rows={2} placeholder={t("f_body")} value={f.body} onChange={set("body")} />
          </>
        )}

        {(kind === "outage" || kind === "work") && (
          <>
            {kind === "outage" ? (
              <div className="field"><span className="label">{t("f_utility")}</span>
                <div className="chip-pick">{["power", "water", "network", "other"].map((u) => <button key={u} className={f.utility === u ? "on" : ""} onClick={() => setF({ ...f, utility: u })}>{UTIL_ICON[u]} {t(`util_${u}`)}</button>)}</div>
              </div>
            ) : (
              <div className="field"><span className="label">{t("f_work")}</span>
                <div className="chip-pick">{["pest", "tank", "painting", "repair", "other"].map((u) => <button key={u} className={f.work === u ? "on" : ""} onClick={() => setF({ ...f, work: u })}>{WORK_ICON[u]} {t(`work_${u}`)}</button>)}</div>
              </div>
            )}
            <label className="field"><span className="label">{t("f_title")}</span><input value={f.title} onChange={set("title")} placeholder={kind === "outage" ? t(`util_${f.utility}`) : t(`work_${f.work}`)} /></label>
            <div className="grid3">
              <label className="field"><span className="label">{t("as_date")}</span><input type="date" value={f.date} min={todayIST()} onChange={set("date")} /></label>
              <label className="field"><span className="label">{t("f_starts")}</span><input type="time" value={f.from} onChange={set("from")} /></label>
              <label className="field"><span className="label">{t("f_ends")}</span><input type="time" value={f.to} onChange={set("to")} /></label>
            </div>
            {kind === "work" && <label className="field"><span className="label">{t("f_action")}</span><input placeholder={t("f_action_ph")} value={f.action} onChange={set("action")} /></label>}
            <textarea rows={2} placeholder={t("f_body")} value={f.body} onChange={set("body")} />
          </>
        )}

        {kind === "notice" && (
          <>
            <label className="field"><span className="label">{t("f_title")} *</span><input value={f.title} onChange={set("title")} /></label>
            <textarea rows={3} placeholder={t("f_body")} value={f.body} onChange={set("body")} />
            <label className="field"><span className="label">{t("f_expires")}</span><input type="date" value={f.until} min={todayIST()} onChange={set("until")} /></label>
            <PhotoPicker label={t("new_photo")} value={f.photos} onChange={(v) => setF({ ...f, photos: v })} max={2} />
          </>
        )}
        {kind !== "water" && <label className="check"><input type="checkbox" checked={f.pinned} onChange={set("pinned")} /> {t("f_pin")}</label>}
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" disabled={busy} onClick={submit}>{t("confirm")}</button>
      </div>
    </Sheet>
  );
}
