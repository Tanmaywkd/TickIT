import { useState } from "react";
import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { useApp } from "../App.jsx";
import { CATEGORIES, HOSTELS, PRIORITIES, ROLES } from "../lib/constants.js";
import { ErrorBox, Icon, Loading, Sheet, Tabs, useLoad } from "../components/ui.jsx";

// Tiny CSV parser (handles quoted fields)
function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  const keys = (head || []).map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

export default function Admin() {
  const { t } = useI18n();
  const [tab, setTab] = useState("people");
  return (
    <div className="stack">
      <div className="page-head"><h1>{t("admin_title")}</h1></div>
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: "people", label: t("admin_people") },
        { id: "sla", label: t("admin_sla") },
        { id: "data", label: t("admin_timetable") },
        { id: "display", label: t("display_title") },
      ]} />
      {tab === "people" && <People />}
      {tab === "sla" && <Sla />}
      {tab === "data" && <DataImport />}
      {tab === "display" && <Displays />}
    </div>
  );
}

function People() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [list, err, reload] = useLoad(() => api.adminPeople(q), [q]);
  const [edit, setEdit] = useState(null);
  if (err) return <ErrorBox error={err} retry={reload} />;
  return (
    <div className="stack-sm">
      <input type="search" placeholder={t("admin_search_ph")} value={q} onChange={(e) => setQ(e.target.value)} />
      {!list ? <Loading /> : list.map((p) => (
        <button key={p.id} className="pick-row" onClick={() => setEdit(p)}>
          <span className={`role-dot r-${p.role}`} />
          <span><b>{p.full_name || p.email}</b>
            <span className="small muted">{p.email} · {t(`role_${p.role}`)}{p.trade ? ` · ${t(`cat_${p.trade}`)}` : ""}{p.hr_hostels.length ? ` · HR H${p.hr_hostels.join(",")}` : ""}</span>
          </span>
        </button>
      ))}
      {edit && <EditPerson p={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

function EditPerson({ p, onClose, onSaved }) {
  const { t } = useI18n();
  const { me, refreshMe } = useApp();
  const [role, setRole] = useState(p.role);
  const [trade, setTrade] = useState(p.trade || "electrical");
  const [hr, setHr] = useState(p.hr_hostels || []);
  const [err, setErr] = useState("");
  const save = async () => {
    setErr("");
    try { await api.adminSetPerson(p.id, role, role === "worker" ? trade : null, hr); if (p.id === me.id) refreshMe(); onSaved(); }
    catch (x) { setErr(x.message); }
  };
  return (
    <Sheet title={p.full_name || p.email} onClose={onClose}>
      <div className="stack-sm">
        <span className="label">{t("admin_role")}</span>
        <div className="chip-pick">{ROLES.map((r) => <button key={r} className={role === r ? "on" : ""} onClick={() => setRole(r)}>{t(`role_${r}`)}</button>)}</div>
        {role === "worker" && (
          <label className="field"><span className="label">{t("admin_trade")}</span>
            <select value={trade} onChange={(e) => setTrade(e.target.value)}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(`cat_${c.id}`)}</option>)}</select>
          </label>
        )}
        <span className="label">{t("admin_hr_for")}</span>
        <div className="chip-pick">
          {HOSTELS.map((h) => <button key={h} className={hr.includes(h) ? "on" : ""} onClick={() => setHr(hr.includes(h) ? hr.filter((x) => x !== h) : [...hr, h])}>{h}</button>)}
        </div>
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" onClick={save}>{t("save")}</button>
      </div>
    </Sheet>
  );
}

function Sla() {
  const { t } = useI18n();
  const { toast } = useApp();
  const [sla, err, reload] = useLoad(() => api.getSla());
  const [draft, setDraft] = useState({});
  if (err) return <ErrorBox error={err} retry={reload} />;
  if (!sla) return <Loading />;
  const save = async () => {
    try { for (const [k, v] of Object.entries(draft)) await api.adminSetSla(k, Number(v)); toast(t("saved")); setDraft({}); reload(); }
    catch (x) { toast(x.message); }
  };
  return (
    <div className="card stack-sm">
      {PRIORITIES.map((p) => (
        <label key={p} className="row between">
          <span className={`chip pr-${p}`}>{t(`pr_${p}`)}</span>
          <input className="num" type="number" min={1} value={draft[p] ?? sla[p]} onChange={(e) => setDraft({ ...draft, [p]: e.target.value })} />
        </label>
      ))}
      <button className="btn btn-primary" disabled={!Object.keys(draft).length} onClick={save}>{t("save")}</button>
    </div>
  );
}

function DataImport() {
  const { t } = useI18n();
  const { toast } = useApp();
  const load = (fn, map) => async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { const rows = parseCsv(await f.text()).map(map); const n = await fn(rows); toast(t("admin_imported", { n })); }
    catch (x) { toast(x.message); }
  };
  return (
    <div className="stack">
      <div className="card stack-sm">
        <h3>{t("admin_timetable")}</h3>
        <p className="small muted">{t("admin_timetable_help")}</p>
        <pre className="code">section,weekday,start,end,label{"\n"}H,1,08:45,10:15,Marketing Mgmt{"\n"}H,1,10:30,12:00,Corporate Finance</pre>
        <label className="btn btn-outline">{t("admin_upload")}<input type="file" accept=".csv,text/csv" hidden
          onChange={load(api.adminImportTimetable, (r) => ({ section: r.section, weekday: Number(r.weekday), start: r.start, end: r.end, label: r.label }))} /></label>
      </div>
      <div className="card stack-sm">
        <h3>{t("admin_residents")}</h3>
        <p className="small muted">{t("admin_residents_help")}</p>
        <pre className="code">email,full_name,hostel_id,room,section{"\n"}pgp42xxx@iiml.ac.in,Full Name,9,922,H</pre>
        <label className="btn btn-outline">{t("admin_upload")}<input type="file" accept=".csv,text/csv" hidden
          onChange={load(api.adminImportResidents, (r) => ({ email: r.email, full_name: r.full_name, hostel_id: r.hostel_id, room: r.room, section: r.section }))} /></label>
      </div>
    </div>
  );
}

function Displays() {
  const { t } = useI18n();
  const { toast } = useApp();
  const [links, setLinks] = useState({});
  const base = location.href.split("#")[0];
  const get = async (h, rotate = false) => {
    try { const tok = await api.adminDisplayToken(h, rotate); setLinks((l) => ({ ...l, [h]: `${base}#/display/${h}/${tok}` })); }
    catch (x) { toast(x.message); }
  };
  const copy = async (url) => { try { await navigator.clipboard.writeText(url); toast(t("display_copied")); } catch { toast(url); } };
  return (
    <div className="stack-sm">
      <p className="small muted">{t("display_help")}</p>
      {HOSTELS.map((h) => (
        <div key={h} className="card display-row">
          <b>{t("hostel_n", { n: h })}</b>
          {links[h] ? (
            <div className="row gap8 wrap">
              <a className="btn btn-sm btn-primary" href={links[h]} {...(api.mode === "demo" ? {} : { target: "_blank", rel: "noreferrer" })}>{t("display_open")}</a>
              <button className="btn btn-sm btn-outline" onClick={() => copy(links[h])}>{t("display_copy")}</button>
              <button className="btn btn-sm btn-outline" onClick={() => get(h, true)}>{t("display_rotate")}</button>
              <code className="small link-text">{links[h]}</code>
            </div>
          ) : <button className="btn btn-sm btn-outline" onClick={() => get(h)}><Icon name="tv" size={16} /> {t("display_open")}</button>}
        </div>
      ))}
    </div>
  );
}
