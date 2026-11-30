import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/index.jsx";
import { catIcon } from "../lib/constants.js";
import { ago, dueText, fmtDateTime } from "../lib/time.js";
import { api } from "../api/index.js";

export const go = (path) => { location.hash = path; };

const PATHS = {
  home: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  plus: "M12 5v14M5 12h14",
  list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  desk: "M3 7h18v4H3zM5 11v9M19 11v9M9 15h6",
  wrench: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  bell: "M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21a2 2 0 0 0 4 0",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  shield: "M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z",
  back: "M15 18l-6-6 6-6",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  x: "M6 6l12 12M18 6 6 18",
  check: "M5 12l5 5L20 7",
  pdf: "M6 3h9l4 4v14H6zM14 3v5h5",
  restore: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
  share: "M18 8a3 3 0 1 0-3-3M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
  pin: "M4 5h16v11H4zM8 20h8M12 16v4M8 9h8M8 12h5",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  tv: "M3 5h18v12H3zM8 21h8",
  // categories
  bolt: "M13 3 5 14h6l-1 7 8-11h-6z",
  tap: "M3 10h8V7h4v3h2a3 3 0 0 1 3 3v2h-4v-1a1 1 0 0 0-1-1H3zM7 7h8M17.5 19.5c0-1 .8-2 1.5-3 .7 1 1.5 2 1.5 3a1.5 1.5 0 0 1-3 0",
  chair: "M7 3v9h10V3M5 12h14v3H5zM7 15v6M17 15v6",
  brick: "M3 5h18v14H3zM3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19",
  broom: "M15 3l-3.5 8M8 11h7l2 4H6zM6 15l-1 6M10 15l-.5 6M14 15l.5 6M17 15l1 6",
  bug: "M8 10a4 4 0 0 1 8 0v4a4 4 0 0 1-8 0zM12 10v8M8 12.5H4M20 12.5h-4M8 16.5l-3 2M16 16.5l3 2M9.5 7 7.5 4M14.5 7l2-3",
  wifi: "M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01",
  snow: "M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 2 3-2M9 20l3-2 3 2",
  note: "M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6",
  // board, alerts, forms
  calendar: "M4 6h16v15H4zM4 10h16M9 3v4M15 3v4",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  hand: "M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5A6.5 6.5 0 0 1 5 18.6L3.5 15a1.5 1.5 0 0 1 2.6-1.4L8 16",
  drop: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z",
  plug: "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4",
  pushpin: "M9 3h6l-1 6 3 3H7l3-3zM12 12v9",
  alert: "M12 4 2.5 20h19zM12 10v4M12 17h.01",
  chat: "M4 5h16v11H9l-5 4z",
  pause: "M9 5v14M15 5v14",
  undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6",
  bed: "M3 18V6M3 13h18v5M21 13v-1a3 3 0 0 0-3-3h-7v4M7 11.5a1.5 1.5 0 1 0 0-.01",
  people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 11a3 3 0 1 0 0-6M17 14a5 5 0 0 1 4 6",
  tank: "M5 7h14v13H5zM5 7c0-1.5 3-3 7-3s7 1.5 7 3M9 12h6",
  paint: "M4 4h13v5H4zM17 6.5h3V12h-8v3M11 15h2v6h-2z",
  chevron: "M9 6l6 6-6 6",
  party: "M4 20 9 7l8 8zM14 4v2M18 6l-1.5 1.5M20 10h-2M12 9l2-2",
  thumbup: "M7 11v9H4v-9zM7 11l4-7a2 2 0 0 1 3 2l-1 4h6a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7",
  thumbdown: "M7 13V4H4v9zM7 13l4 7a2 2 0 0 0 3-2l-1-4h6a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 17.8 4H7",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
  flask: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3",
};
export function Icon({ name, size = 22, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={PATHS[name]} />
    </svg>
  );
}

// TickIT mark: a tick — every complaint ends with the student ticking it off
export function BrandMark({ size = 30 }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" style={{ fill: "var(--color-ink-2)" }} />
      <rect x="6" y="6" width="20" height="20" rx="5" fill="none" style={{ stroke: "var(--color-accent)" }} strokeWidth="2" opacity=".45" />
      <path d="M10.2 16.4l4 4 8-9" fill="none" style={{ stroke: "var(--color-accent)" }} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Optional credit line, e.g. "Built with Team Synapse" — set VITE_CREDIT once they've agreed
export const CREDIT = import.meta.env.VITE_CREDIT || "";

export function StatusChip({ status, overdue }) {
  const { t } = useI18n();
  return (
    <span className="chips">
      <span className={`chip st-${status}`}>{t(`st_${status}`)}</span>
      {overdue && <span className="chip st-overdue">{t("overdue")}</span>}
    </span>
  );
}

// facts on one line, spaced apart; empty ones drop out
export function Meta({ children, className = "" }) {
  const items = (Array.isArray(children) ? children : [children]).flat().filter((x) => x !== null && x !== undefined && x !== false && x !== "");
  return <span className={`meta ${className}`}>{items.map((x, i) => <span key={i}>{x}</span>)}</span>;
}
export function CatIcon({ id, size = 16 }) { return <Icon name={catIcon(id)} size={size} />; }

// The signature: five boxes ticked off as a complaint moves (filed → SA → visit → fixed? → resolved)
export const STEPS = ["submitted", "with_sa", "assigned", "work_done", "resolved"];
const stepOf = (status) => status === "needs_info" ? 0 : status === "on_hold" ? 2 : status === "resolved" ? 5 : STEPS.indexOf(status);
const TICK = <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.6l4.5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
export function Ticks({ status }) {
  const { t } = useI18n();
  if (status === "duplicate") return null;
  const at = stepOf(status), held = status === "on_hold" || status === "needs_info";
  return (
    <span className="ticks" role="img" aria-label={t(`st_${status}`)}>
      {STEPS.map((s, i) => <i key={s} className={i < at ? "done" : i === at ? (held ? "held" : "cur") : ""}>{i < at && TICK}{i === at && held && <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.3 3v6M7.7 3v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>}</i>)}
    </span>
  );
}
export function Track({ status }) {
  const { t } = useI18n();
  const at = stepOf(status), held = status === "on_hold" || status === "needs_info";
  return (
    <ol className="track" aria-label="progress">
      {STEPS.map((s, i) => (
        <li key={s} className={i < at ? "done" : i === at ? (held ? "held" : "cur") : ""} aria-current={i === at ? "step" : undefined}>
          <span className="box">{i < at && <svg width="16" height="16" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.6l4.5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span>
          {i === at && held ? t(`st_${status}`) : t(`st_${s}`)}
        </li>
      ))}
    </ol>
  );
}

export function PriorityChip({ p }) {
  const { t } = useI18n();
  if (!p) return null;
  return <span className={`chip pr-${p}`}>{t(`pr_${p}`)}</span>;
}

// base: route prefix so the detail opens in a drawer beside that queue (e.g. "/sa" → #/sa/1043)
export function ComplaintCard({ c, onMeToo, showHostel, base, selected }) {
  const { t, ut, lang } = useI18n();
  return (
    <a className={`card ccard p-${c.priority || "none"} ${c.priority === "sos" ? "is-sos" : ""} ${c.overdue ? "is-overdue" : ""} ${selected ? "selected" : ""}`} href={base ? `#${base}/${c.id}` : `#/c/${c.id}`}>
      <div className="ccard-body">
        <div className="ccard-top">
          <Meta>
            <span className="ticket-no">#{c.id}</span>
            <span className="meta-i"><CatIcon id={c.category} size={16} />{t(`cat_${c.category}`)}</span>
            {showHostel && `H${c.hostel_id}`}
            {c.kind === "common" ? ut(c.location) : c.room ? `${t("detail_room")} ${c.room}` : ""}
          </Meta>
          <span>{ago(c.created_at, t)}</span>
        </div>
        <div className="ccard-title">{ut(c.title)}</div>
        <div className="ccard-foot">
          <div className="ccard-meta">
            <PriorityChip p={c.priority} />
            <StatusChip status={c.status} overdue={c.overdue} />
            {c.supporters > 0 && <span className="chip chip-ghost" title={t("me_too")}><Icon name="hand" size={12} />+{c.supporters}</span>}
            {c.due_at && !["resolved", "duplicate", "work_done"].includes(c.status) && <span className={c.overdue ? "danger" : "muted"}>{dueText(c.due_at, t)}</span>}
          </div>
          <Ticks status={c.status} />
        </div>
        {c.status === "assigned" && c.visit_at && <span className="small muted meta-i"><Icon name="calendar" size={14} />{fmtDateTime(c.visit_at, lang)}</span>}
        {onMeToo && !c.is_mine && !["resolved", "duplicate"].includes(c.status) && (
          <button className={`btn btn-sm ${c.i_support ? "btn-soft" : "btn-outline"}`}
            onClick={(e) => { e.preventDefault(); onMeToo(c); }}>
            <Icon name={c.i_support ? "check" : "hand"} size={16} />{c.i_support ? t("me_too_on") : t("me_too")}
          </button>
        )}
      </div>
    </a>
  );
}

export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    document.body.classList.add("noscroll");
    return () => { document.removeEventListener("keydown", k); document.body.classList.remove("noscroll"); };
  }, [onClose]);
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="close"><Icon name="x" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PhotoPicker({ value, onChange, max = 3, label, required }) {
  const { t } = useI18n();
  const ref = useRef();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pick = async (e) => {
    const files = [...e.target.files].slice(0, max - value.length);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true); setErr("");
    try {
      const urls = [];
      for (const f of files) urls.push(await api.uploadPhoto(f));
      onChange([...value, ...urls]);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="field">
      <span className="label">{label}{required && " *"}</span>
      <div className="photos">
        {value.map((u, i) => (
          <div className="thumb" key={u.slice(-40) + i}>
            <img src={u} alt="" />
            <button type="button" className="thumb-x" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="remove"><Icon name="x" size={14} /></button>
          </div>
        ))}
        {value.length < max && (
          <button type="button" className="thumb thumb-add" onClick={() => ref.current.click()} disabled={busy}>
            {busy ? <span className="spinner" /> : <><Icon name="camera" /><span className="small">{t("new_photo_add")}</span></>}
          </button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple={max > 1} hidden onChange={pick} />
      {err && <div className="err">{err}</div>}
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return <div className="center muted pad"><span className="spinner" /> {t("loading")}</div>;
}

export function ErrorBox({ error, retry }) {
  const { t } = useI18n();
  return (
    <div className="card err-card">
      <strong>{t("error")}</strong>
      <div className="small">{String(error?.message || error)}</div>
      {retry && <button className="btn btn-sm btn-outline" onClick={retry}>{t("retry")}</button>}
    </div>
  );
}

export function Empty({ text }) {
  return <div className="empty">{text}</div>;
}

// Data loader hook: const [data, err, reload] = useLoad(() => api.x(), [deps])
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, err: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ data: s.data, err: null }));
    fn().then((data) => live && setState({ data, err: null }), (err) => live && setState({ data: null, err }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  // any screen can ask open lists to reload (e.g. after an action in the side drawer)
  useEffect(() => { const f = () => setTick((x) => x + 1); addEventListener("hgp:refresh", f); return () => removeEventListener("hgp:refresh", f); }, []);
  return [state.data, state.err, () => setTick((x) => x + 1)];
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tb) => (
        <button key={tb.id} role="tab" aria-selected={value === tb.id} className={`tab ${value === tb.id ? "on" : ""}`} onClick={() => onChange(tb.id)}>
          {tb.label}{tb.count != null && <span className="tab-n">{tb.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function useWide(min = 960) {
  const q = `(min-width: ${min}px)`;
  const [wide, setWide] = useState(() => typeof matchMedia !== "undefined" && matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q); const f = () => setWide(m.matches);
    m.addEventListener("change", f); return () => m.removeEventListener("change", f);
  }, [q]);
  return wide;
}

// A framed window with a coloured header bar
export function Panel({ title, count, tone, actions, children, className = "", flush }) {
  return (
    <section className={`panel ${tone ? `tone-${tone}` : ""} ${className}`}>
      {(title || actions) && (
        <header className="panel-head">
          <h2>{title}</h2>
          {count != null && <span className="count">{count}</span>}
          <span className="spacer" />
          {actions}
        </header>
      )}
      <div className={`panel-body ${flush ? "flush" : ""}`}>{children}</div>
    </section>
  );
}

// Queue columns on desktop (workflow left → right), tabs on phones
export function Kanban({ columns, emptyText, render }) {
  const wide = useWide(960);
  const [tab, setTab] = useState(columns[0]?.id);
  if (wide) {
    return (
      <div className="kanban">
        {columns.map((col) => (
          <Panel key={col.id} title={col.label} count={col.items.length} tone={col.tone}>
            {col.items.length ? col.items.map(render) : <Empty text={emptyText} />}
          </Panel>
        ))}
      </div>
    );
  }
  const cur = columns.find((c) => c.id === tab) || columns[0];
  return (
    <div className="stack-sm">
      <Tabs value={cur.id} onChange={setTab} tabs={columns.map((c) => ({ id: c.id, label: c.label, count: c.items.length }))} />
      {cur.items.length ? cur.items.map(render) : <Empty text={emptyText} />}
    </div>
  );
}

// Complaint detail beside the queue it was opened from
export function Drawer({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    document.body.classList.add("noscroll");
    return () => { document.removeEventListener("keydown", k); document.body.classList.remove("noscroll"); };
  }, [onClose]);
  return (
    <div className="drawer-wrap" onClick={onClose}>
      <div className="drawer" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head"><b>{title}</b><button className="icon-btn" onClick={onClose} aria-label="close"><Icon name="x" /></button></div>
        <div className="drawer-body">{children}</div>
      </div>
    </div>
  );
}

export function Toast({ msg, onDone }) {
  useEffect(() => { if (msg) { const x = setTimeout(onDone, 2600); return () => clearTimeout(x); } }, [msg, onDone]);
  if (!msg) return null;
  return <div className="toast" role="status">{msg}</div>;
}
