import { useEffect, useState } from "react";
import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { useApp } from "../App.jsx";
import { PRIORITIES } from "../lib/constants.js";
import { fmtDateTime, dueText, ago, todayIST, istToISO, isoToISTDate, isoToISTTime } from "../lib/time.js";
import { CatIcon, ErrorBox, Icon, Loading, Meta, Panel, PhotoPicker, PriorityChip, Sheet, StatusChip, Track, useLoad } from "../components/ui.jsx";


export default function Detail({ id, inDrawer, onChanged }) {
  const { t, ut, lang } = useI18n();
  const { me, toast } = useApp();
  const [c, err, reload] = useLoad(() => api.getComplaint(id), [id]);
  const [sheet, setSheet] = useState(null);

  if (err) return <ErrorBox error={err} retry={reload} />;
  if (!c) return <Loading />;

  const isHr = me.hr_hostels.includes(c.hostel_id);
  const isStaff = me.role === "sa"; // Infra Sec (admin) oversees but doesn't triage or assign
  const isWorker = c.assigned_worker === me.id;
  const closed = ["resolved", "duplicate"].includes(c.status);
  const run = async (fn, okMsg) => {
    await fn(); setSheet(null); reload(); onChanged?.(); if (okMsg) toast(okMsg);
  };

  const actions = [];
  if (c.is_mine && c.status === "needs_info") actions.push(["resubmit", t("act_edit_resubmit"), "btn-primary"]);
  if (c.status === "work_done" && (c.is_mine || (c.kind === "common" && isHr))) actions.push(["verify", t("act_verify_q"), "btn-primary"]);
  if (isHr && c.status === "submitted") {
    actions.push(["priority", t("act_set_priority"), "btn-primary"], ["sendback", t("act_send_back"), "btn-outline"], ["dup", t("act_mark_dup"), "btn-outline"]);
  } else if (isHr && !closed && c.status !== "needs_info") actions.push(["priority", t("act_set_priority"), "btn-outline"]);
  if (isStaff && ["with_sa", "assigned", "on_hold"].includes(c.status)) actions.push(["assign", c.status === "with_sa" ? t("act_assign") : t("act_reassign"), c.status === "with_sa" ? "btn-primary" : "btn-outline"]);
  if ((isStaff || isWorker) && c.status === "assigned") actions.push(["done", t("act_done"), isWorker ? "btn-primary" : "btn-outline"], ["hold", t("act_hold"), "btn-outline"]);
  if ((isStaff || isWorker) && c.status === "on_hold") actions.push(["resume", t("act_resume"), "btn-outline"], ["done", t("act_done"), "btn-outline"]);
  if (isStaff && ["assigned", "on_hold"].includes(c.status)) actions.push(["pdf", t("act_pdf"), "btn-outline"]);
  const canMeToo = c.kind === "common" && !c.is_mine && !closed && c.hostel_id === me.hostel_id;

  const shareUrl = `${location.href.split("#")[0]}#/c/${c.id}`;
  const shareText = t("share_text", { hostel: c.hostel_id, title: ut(c.title), where: c.location ? ` (${ut(c.location)})` : "" });
  const canShare = c.kind === "common" && !closed && (c.hostel_id === me.hostel_id || isHr);

  return (
    <div className={`detail-grid ${inDrawer ? "" : "wide"}`}>
      <div className="stack">
        {!inDrawer && <button className="btn btn-link back" onClick={() => history.length > 1 ? history.back() : (location.hash = "/")}><Icon name="back" size={18} /> {t("back")}</button>}
        <div className={`card detail-head p-${c.priority || "none"}`}>
          <Meta>
            <span className="ticket-no">#{c.id}</span>
            <span className="meta-i"><span className="big-emoji"><CatIcon id={c.category} size={16} /></span>{t(`cat_${c.category}`)}</span>
            {ago(c.created_at, t)}
          </Meta>
          <h1 className="detail-title">{ut(c.title)}</h1>
          <div className="row gap8 wrap"><PriorityChip p={c.priority} /><StatusChip status={c.status} overdue={c.overdue} />
            {c.reopen_count > 0 && <span className="chip chip-ghost">{t("detail_reopened", { n: c.reopen_count })}</span>}
          </div>
          {c.status !== "duplicate" && (
            <Track status={c.status} />
          )}
          {c.status === "duplicate" && <a className="btn btn-outline btn-sm" href={`#/c/${c.duplicate_of}`}><Icon name="link" size={16} />{t("detail_dup_of", { id: c.duplicate_of })}</a>}
          {c.status === "on_hold" && c.hold_reason && <p className="hold-line"><Icon name="pause" size={16} /><span><b>{t("detail_hold")}:</b> {ut(c.hold_reason)}</span></p>}
        </div>


        <div className="card">
          <dl className="kv">
            <dt>{t("detail_hostel")}</dt><dd>{t("hostel_n", { n: c.hostel_id })}</dd>
            {c.room && <><dt>{t("detail_room")}</dt><dd>{c.room}</dd></>}
            {c.location && <><dt>{t("detail_location")}</dt><dd>{ut(c.location)}</dd></>}
            <dt>{t("detail_reporter")}</dt>
            <dd>{c.reporter ? <>{c.reporter.name || c.reporter.email}{c.reporter.phone && (isStaff || isWorker || isHr) && <a className="call" href={`tel:${c.reporter.phone}`}><Icon name="phone" size={14} /> {c.reporter.phone}</a>}</> : t("detail_resident")}</dd>
            {c.supporters > 0 && <><dt><span className="meta-i"><Icon name="hand" size={14} />{t("me_too")}</span></dt><dd>{t("detail_supporters", { n: c.supporters })}</dd></>}
            {c.due_at && !closed && <><dt>{t("detail_due")}</dt><dd className={c.overdue ? "danger" : ""}><Meta>{fmtDateTime(c.due_at, lang)}{dueText(c.due_at, t)}</Meta></dd></>}
            {c.visit_at && <><dt>{t("detail_visit")}</dt><dd>{fmtDateTime(c.visit_at, lang)}{c.visit_until && ` – ${new Date(c.visit_until).toLocaleTimeString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })}`}</dd></>}
            {(c.worker || c.contractor) && <><dt>{t("detail_worker")}</dt><dd>{c.worker ? <Meta>{c.worker.name}{t(`cat_${c.worker.trade}`)}</Meta> : `${c.contractor.name}${c.contractor.agency ? `, ${c.contractor.agency}` : ""}`}
              {(c.worker?.phone || c.contractor?.phone) && <a className="call" href={`tel:${c.worker?.phone || c.contractor?.phone}`}><Icon name="phone" size={14} /> {c.worker?.phone || c.contractor?.phone}</a>}</dd></>}
            {(c.availability?.slots?.length > 0 || c.availability?.enter_ok || c.availability?.note) && <><dt>{t("detail_availability")}</dt>
              <dd>{(c.availability.slots || []).map((s) => t(`slot_${s}`)).join(", ")}{c.availability.enter_ok && <div className="ok meta-i"><Icon name="check" size={14} />{t("detail_enter_ok")}</div>}{c.availability.note && <div className="muted">{ut(c.availability.note)}</div>}</dd></>}
            {c.rating && <><dt>{t("detail_rating")}</dt><dd>{"★".repeat(c.rating)}{"☆".repeat(5 - c.rating)}{c.feedback && <div className="muted">“{c.feedback}”</div>}</dd></>}
          </dl>
          {c.description && <p className="desc">{ut(c.description)}</p>}
        {lang === "hi" && (
          <a className="btn btn-sm btn-outline translate" target="_blank" rel="noreferrer"
            href={`https://translate.google.com/?sl=auto&tl=hi&op=translate&text=${encodeURIComponent([c.title, c.location, c.description].filter(Boolean).join("\n"))}`}>
            <Icon name="globe" size={16} />{t("translate_link")}
          </a>
        )}
          {c.photos?.length > 0 && <div className="photos">{c.photos.map((p, i) => <a key={i} href={p} target="_blank" rel="noreferrer" className="thumb"><img src={p} alt="" /></a>)}</div>}
        </div>

        {(c.completion_note || c.completion_photo) && (
          <div className="card">
            <h3>{t("detail_completion")}</h3>
            {c.completion_note && <p>{ut(c.completion_note)}</p>}
            {c.completion_photo && <a href={c.completion_photo} target="_blank" rel="noreferrer" className="thumb wide"><img src={c.completion_photo} alt="" /></a>}
          </div>
        )}

      </div>

      <div className="stack side-col">
        {(actions.length > 0 || canMeToo || canShare) && (
          <Panel title={t("detail_actions")} tone="accent">
            {actions.length > 0 && (
              <div className="actions">
                {actions.map(([k, label, cls]) => (
                  <button key={k} className={`btn ${cls}`} onClick={() => k === "pdf" ? import("../lib/pdf.js").then((m) => m.jobCardPdf(c)) : k === "resume" ? run(() => api.resumeJob(c.id), t("act_resume")).catch((x) => toast(x.message)) : setSheet(k)}>
                    {k === "pdf" && <Icon name="pdf" size={18} />} {label}
                  </button>
                ))}
              </div>
            )}
            {canMeToo && (
              <button className={`btn btn-block ${c.i_support ? "btn-soft" : "btn-outline"}`} onClick={() => run(() => api.meToo(c.id, !c.i_support)).catch((x) => toast(x.message))}>
                <Icon name={c.i_support ? "check" : "hand"} size={18} />{c.i_support ? t("me_too_on") : t("me_too")}
              </button>
            )}
            {canShare && (
              <a className="btn btn-wa btn-block" href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`} target="_blank" rel="noreferrer">
                <Icon name="share" size={18} /> {t("share_whatsapp")}
              </a>
            )}
          </Panel>
        )}
        <Panel title={t("detail_timeline")} count={c.events.length}>
          <ol className="timeline">
            {c.events.map((e, i) => (
              <li key={i} className={`ev ev-${e.type}`}>
                <div><b>{t(`ev_${e.type}`, { priority: e.meta?.priority ? t(`pr_${e.meta.priority}`) : "", of: e.meta?.of, from: e.meta?.from })}</b>
                  {(e.meta?.worker || e.meta?.contractor) && <span className="muted">, {e.meta.worker || e.meta.contractor}</span>}
                  {e.meta?.rating && <span className="muted" aria-label={`${e.meta.rating}/5`}> {"★".repeat(e.meta.rating)}</span>}
                </div>
                {e.note && <div className="ev-note">{ut(e.note)}</div>}
                <Meta className="small muted">{fmtDateTime(e.created_at, lang)}{e.actor}</Meta>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      {sheet === "priority" && <PrioritySheet c={c} onClose={() => setSheet(null)} run={run} />}
      {sheet === "sendback" && <TextSheet title={t("act_send_back")} ph={t("act_send_back_ph")} required onClose={() => setSheet(null)} onSubmit={(n) => run(() => api.hrSendBack(c.id, n), t("st_needs_info"))} />}
      {sheet === "dup" && <DupSheet c={c} onClose={() => setSheet(null)} run={run} />}
      {sheet === "resubmit" && <ResubmitSheet c={c} onClose={() => setSheet(null)} run={run} />}
      {sheet === "verify" && <VerifySheet c={c} onClose={() => setSheet(null)} run={run} />}
      {sheet === "assign" && <AssignSheet c={c} onClose={() => setSheet(null)} run={run} />}
      {sheet === "hold" && <TextSheet title={t("act_hold")} ph={t("act_hold_ph")} required onClose={() => setSheet(null)} onSubmit={(n) => run(() => api.setOnHold(c.id, n), t("st_on_hold"))} />}
      {sheet === "done" && <DoneSheet c={c} photoRequired={isWorker && !isStaff} onClose={() => setSheet(null)} run={run} />}
    </div>
  );
}

function useSubmit(fn) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async (...a) => { setBusy(true); setErr(""); try { await fn(...a); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  return [go, busy, err];
}

function PrioritySheet({ c, onClose, run }) {
  const { t, ut } = useI18n();
  const [p, setP] = useState(c.priority || "");
  const [note, setNote] = useState("");
  const [submit, busy, err] = useSubmit(() => run(() => api.hrSetPriority(c.id, p, note), t("st_with_sa")));
  return (
    <Sheet title={t("act_set_priority")} onClose={onClose}>
      <div className="stack-sm">
        {PRIORITIES.map((x) => (
          <button key={x} className={`prio-opt pr-${x} ${p === x ? "on" : ""}`} onClick={() => setP(x)}>
            <b>{t(`pr_${x}`)}</b><span className="small">{t(`pr_${x}_help`)}</span>
          </button>
        ))}
        <input placeholder={t("note_optional")} value={note} onChange={(e) => setNote(e.target.value)} />
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" disabled={!p || busy} onClick={submit}>{t("confirm")}</button>
      </div>
    </Sheet>
  );
}

function TextSheet({ title, ph, required, onClose, onSubmit }) {
  const { t, ut } = useI18n();
  const [v, setV] = useState("");
  const [submit, busy, err] = useSubmit(() => onSubmit(v));
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack-sm">
        <textarea autoFocus rows={3} placeholder={ph} value={v} onChange={(e) => setV(e.target.value)} />
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" disabled={busy || (required && !v.trim())} onClick={submit}>{t("confirm")}</button>
      </div>
    </Sheet>
  );
}

function DupSheet({ c, onClose, run }) {
  const { t, ut } = useI18n();
  const [list] = useLoad(() => api.listComplaints("hr"));
  const [pick, setPick] = useState(null);
  const options = (list || []).filter((x) => x.id !== c.id && x.hostel_id === c.hostel_id && !["resolved", "duplicate"].includes(x.status))
    .sort((a, b) => (b.category === c.category) - (a.category === c.category));
  const [submit, busy, err] = useSubmit(() => run(() => api.hrMarkDuplicate(c.id, pick), t("st_duplicate")));
  return (
    <Sheet title={t("act_mark_dup_pick")} onClose={onClose}>
      <div className="stack-sm">
        {!list && <Loading />}
        {options.map((x) => (
          <button key={x.id} className={`pick-row ${pick === x.id ? "on" : ""}`} onClick={() => setPick(x.id)}>
            <span><CatIcon id={x.category} size={20} /></span><span><b>#{x.id} {ut(x.title)}</b><Meta className="small muted">{ut(x.location) || `${t("detail_room")} ${x.room}`}{t(`st_${x.status}`)}</Meta></span>
          </button>
        ))}
        {list && !options.length && <div className="muted">{t("q_empty")}</div>}
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" disabled={!pick || busy} onClick={submit}>{t("confirm")}</button>
      </div>
    </Sheet>
  );
}

function ResubmitSheet({ c, onClose, run }) {
  const { t, ut } = useI18n();
  const [d, setD] = useState(c.description || "");
  const [photos, setPhotos] = useState(c.photos || []);
  const last = [...c.events].reverse().find((e) => e.type === "sent_back");
  const [submit, busy, err] = useSubmit(() => run(() => api.resubmit(c.id, { description: d, photos }), t("st_submitted")));
  return (
    <Sheet title={t("act_edit_resubmit")} onClose={onClose}>
      <div className="stack-sm">
        {last?.note && <div className="note-card">{ut(last.note)}</div>}
        <textarea rows={4} value={d} onChange={(e) => setD(e.target.value)} placeholder={t("new_details_ph")} />
        <PhotoPicker label={t("new_photo")} value={photos} onChange={setPhotos} />
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" disabled={busy} onClick={submit}>{t("act_resubmit")}</button>
      </div>
    </Sheet>
  );
}

function VerifySheet({ c, onClose, run }) {
  const { t, ut } = useI18n();
  const [ok, setOk] = useState(null);
  const [stars, setStars] = useState(0);
  const [txt, setTxt] = useState("");
  const [submit, busy, err] = useSubmit(() => run(() => api.verifyFix(c.id, ok, ok ? stars || null : null, txt), ok ? t("st_resolved") : t("ev_reopened")));
  return (
    <Sheet title={t("act_verify_q")} onClose={onClose}>
      <div className="stack-sm">
        {c.completion_photo && <img className="verify-photo" src={c.completion_photo} alt="" />}
        {c.completion_note && <div className="note-card">{ut(c.completion_note)}</div>}
        <div className="grid2">
          <button className={`opt ${ok === true ? "on ok-on" : ""}`} onClick={() => setOk(true)}><span className="opt-emoji"><Icon name="thumbup" /></span><b>{t("act_verify_yes")}</b></button>
          <button className={`opt ${ok === false ? "on bad-on" : ""}`} onClick={() => setOk(false)}><span className="opt-emoji"><Icon name="thumbdown" /></span><b>{t("act_verify_no")}</b></button>
        </div>
        {ok === true && (
          <>
            <span className="label">{t("act_rate")}</span>
            <div className="stars">{[1, 2, 3, 4, 5].map((s) => <button key={s} className={s <= stars ? "on" : ""} onClick={() => setStars(s)} aria-label={`${s}`}>★</button>)}</div>
          </>
        )}
        {ok !== null && <textarea rows={2} placeholder={ok ? t("act_feedback_ph") : t("act_verify_no_ph")} value={txt} onChange={(e) => setTxt(e.target.value)} />}
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" disabled={ok === null || busy || (ok === false && !txt.trim())} onClick={submit}>{t("confirm")}</button>
      </div>
    </Sheet>
  );
}

function DoneSheet({ c, photoRequired, onClose, run }) {
  const { t, ut } = useI18n();
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState([]);
  const [submit, busy, err] = useSubmit(() => run(() => api.markWorkDone(c.id, note, photos[0] || null), t("st_work_done")));
  return (
    <Sheet title={t("act_done")} onClose={onClose}>
      <div className="stack-sm">
        <PhotoPicker label={t("act_done_photo")} value={photos} onChange={setPhotos} max={1} required={photoRequired} />
        <textarea rows={2} placeholder={t("act_done_note_ph")} value={note} onChange={(e) => setNote(e.target.value)} />
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" disabled={busy || (photoRequired && !photos.length)} onClick={submit}>{photoRequired && !photos.length ? t("act_done_photo_req") : t("confirm")}</button>
      </div>
    </Sheet>
  );
}

function AssignSheet({ c, onClose, run }) {
  const { t, ut } = useI18n();
  const [workers] = useLoad(() => api.listWorkers());
  const [mode, setMode] = useState(c.contractor ? "contract" : "staff");
  const [wid, setWid] = useState(c.assigned_worker || "");
  const [ct, setCt] = useState(c.contractor || { name: "", phone: "", agency: "" });
  const [date, setDate] = useState(c.visit_at ? isoToISTDate(c.visit_at) : todayIST(c.priority === "sos" ? 0 : 1));
  const [from, setFrom] = useState(c.visit_at ? isoToISTTime(c.visit_at) : c.priority === "sos" ? isoToISTTime(new Date(Date.now() + 1800000).toISOString()) : "17:00");
  const [to, setTo] = useState(c.visit_until ? isoToISTTime(c.visit_until) : "");
  const [note, setNote] = useState("");
  const [classes, setClasses] = useState(null);
  const section = c.reporter?.section;

  useEffect(() => {
    if (!section || c.kind === "common") { setClasses(null); return; }
    api.classesOn(section, date).then(setClasses).catch(() => setClasses([]));
  }, [section, date, c.kind]);

  const sorted = (workers || []).slice().sort((a, b) => (b.trade === c.category) - (a.trade === c.category) || a.open_jobs - b.open_jobs);
  // preselect the least-busy worker of the right trade
  useEffect(() => {
    if (!wid && sorted[0]?.trade === c.category) setWid(sorted[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workers]);
  const end = to || from;
  const clash = (classes || []).find((k) => k.start.slice(0, 5) < (end > from ? end : from) && k.end.slice(0, 5) > from);

  const [submit, busy, err] = useSubmit(() => run(() => api.saAssign(c.id, {
    worker_id: mode === "staff" ? wid : null,
    contractor: mode === "contract" ? ct : null,
    visit_at: istToISO(date, from),
    visit_until: to ? istToISO(date, to) : null,
    note,
  }), t("st_assigned")));

  return (
    <Sheet title={c.status === "with_sa" ? t("act_assign") : t("act_reassign")} onClose={onClose}>
      <div className="stack-sm">
        <div className="seg">
          <button className={mode === "staff" ? "on" : ""} onClick={() => setMode("staff")}>{t("as_registered")}</button>
          <button className={mode === "contract" ? "on" : ""} onClick={() => setMode("contract")}>{t("as_contract")}</button>
        </div>
        {mode === "staff" ? (
          <div className="stack-sm">
            {!workers && <Loading />}
            {sorted.map((w) => (
              <button key={w.id} className={`pick-row ${wid === w.id ? "on" : ""}`} onClick={() => setWid(w.id)}>
                <span><CatIcon id={w.trade} size={20} /></span>
                <span><b>{w.name}</b><Meta className="small muted">{t(`cat_${w.trade}`)}{t("as_open_jobs", { n: w.open_jobs })}</Meta></span>
                {wid === w.id && <Icon name="check" size={20} />}
              </button>
            ))}
          </div>
        ) : (
          <div className="stack-sm">
            <input placeholder={t("as_c_name") + " *"} value={ct.name} onChange={(e) => setCt({ ...ct, name: e.target.value })} />
            <input placeholder={t("as_c_phone")} type="tel" value={ct.phone} onChange={(e) => setCt({ ...ct, phone: e.target.value })} />
            <input placeholder={t("as_c_agency")} value={ct.agency} onChange={(e) => setCt({ ...ct, agency: e.target.value })} />
          </div>
        )}
        <div className="grid3">
          <label className="field"><span className="label">{t("as_date")}</span><input type="date" value={date} min={todayIST()} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="field"><span className="label">{t("as_from")}</span><input type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="field"><span className="label">{t("as_to")}</span><input type="time" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        {c.kind === "personal" && (
          <div className={`note-card ${clash ? "warn-card" : ""}`}>
            {c.availability?.slots?.length > 0 && <div className="meta-i"><Icon name="clock" size={14} />{(c.availability.slots).map((s) => t(`slot_${s}`)).join(", ")}</div>}
            {c.availability?.enter_ok && <div className="ok meta-i"><Icon name="check" size={14} />{t("as_enter_ok")}</div>}
            {!section ? <div className="muted small">{t("as_no_section")}</div> : classes && (
              <>
                <div className="small"><b>{t("as_classes", { section })}</b>: {classes.length ? classes.map((k) => `${k.start.slice(0, 5)}–${k.end.slice(0, 5)}`).join(", ") : t("as_no_classes")}</div>
                {clash && <div className="danger"><b className="meta-i"><Icon name="alert" size={14} />{t("as_clash", { label: clash.label || "", start: clash.start.slice(0, 5), end: clash.end.slice(0, 5) })}</b></div>}
              </>
            )}
          </div>
        )}
        <input placeholder={t("note_optional")} value={note} onChange={(e) => setNote(e.target.value)} />
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" disabled={busy || (mode === "staff" ? !wid : !ct.name?.trim()) || !date || !from} onClick={submit}>{t("confirm")}</button>
      </div>
    </Sheet>
  );
}
