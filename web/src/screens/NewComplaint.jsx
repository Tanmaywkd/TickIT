import { useEffect, useState } from "react";
import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { useApp } from "../App.jsx";
import { CATEGORIES, SLOTS } from "../lib/constants.js";
import { ComplaintCard, Icon, Panel, PhotoPicker, go } from "../components/ui.jsx";

export default function NewComplaint() {
  const { t } = useI18n();
  const { me, toast } = useApp();
  const [f, setF] = useState({ kind: "personal", category: "", title: "", description: "", location: "", photos: [], slots: [], enter_ok: false, note: "", sos: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sim, setSim] = useState({ common: [], mine: [] });
  const [simTick, setSimTick] = useState(0);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  // Look for the same problem while they type, so they tap "Me too" instead of filing a duplicate
  useEffect(() => {
    // only common-area problems get the "already reported" check; a room issue is the student's own
    if (f.kind !== "common" || (!f.category && f.title.trim().length < 3)) { setSim({ common: [], mine: [] }); return; }
    const x = setTimeout(() => {
      api.similarComplaints({ kind: f.kind, category: f.category, title: f.title, location: f.location }).then(setSim).catch(() => {});
    }, 350);
    return () => clearTimeout(x);
  }, [f.kind, f.category, f.title, f.location, simTick]);

  if (!me.hostel_id) return <div className="card">{t("new_need_profile")} <a href="#/profile">{t("nav_profile")}</a></div>;

  const meToo = async (c) => {
    try { await api.meToo(c.id, !c.i_support); setSimTick((n) => n + 1); if (!c.i_support) toast(t("me_too_on")); } catch (x) { toast(x.message); }
  };
  const hasSimilar = sim.common.length > 0 || sim.mine.length > 0;
  const backedOne = sim.common.some((c) => c.i_support);

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (!f.category) return setErr(t("new_category"));
    setBusy(true);
    try {
      const id = await api.submitComplaint({
        kind: f.kind, category: f.category, title: f.title, description: f.description, location: f.location,
        photos: f.photos, sos: f.sos, availability: { slots: f.slots, enter_ok: f.enter_ok, note: f.note || undefined },
      });
      toast(t("new_done", { id }));
      go(`/c/${id}`);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };

  const similarPanel = hasSimilar && (
    <Panel title={t("sim_title")} count={sim.common.length + sim.mine.length} tone="accent" className="sim-panel">
      {sim.common.length > 0 && <p className="small">{t("sim_hint")}</p>}
      {sim.common.map((c) => <ComplaintCard key={c.id} c={c} onMeToo={meToo} />)}
      {sim.mine.length > 0 && <>
        <span className="label">{t("sim_mine")}</span>
        {sim.mine.map((c) => <ComplaintCard key={c.id} c={c} />)}
      </>}
      {backedOne && <a className="btn btn-primary" href="#/">{t("sim_done")}</a>}
    </Panel>
  );

  return (
    <form className="stack" onSubmit={submit}>
      <div className="page-head"><h1>{t("new_title")}</h1></div>
      <div className="form-grid">
        <div className="stack">
          <Panel title={t("new_where")}>
            <div className="grid2">
              {["personal", "common"].map((k) => (
                <button type="button" key={k} className={`opt ${f.kind === k ? "on" : ""}`} onClick={() => set("kind", k)}>
                  <span className="opt-emoji"><Icon name={k === "personal" ? "bed" : "people"} size={24} /></span>
                  <b>{t(`kind_${k}`)}</b>
                  <span className="small muted">{k === "personal" ? t("kind_personal_sub", { room: me.room }) : t("kind_common_sub")}</span>
                </button>
              ))}
            </div>
          </Panel>

          <Panel title={t("new_category")}>
            <div className="cat-grid">
              {CATEGORIES.map((c) => (
                <button type="button" key={c.id} className={`cat ${f.category === c.id ? "on" : ""}`} onClick={() => set("category", c.id)}>
                  <span className="cat-emoji"><Icon name={c.icon} size={24} /></span><span>{t(`cat_${c.id}`)}</span>
                </button>
              ))}
            </div>
          </Panel>

          <Panel title={t("new_short")}>
            {f.kind === "common" && (
              <label className="field"><span className="label">{t("new_location")} *</span>
                <input required placeholder={t("new_location_ph")} value={f.location} onChange={(e) => set("location", e.target.value)} />
              </label>
            )}
            <label className="field"><span className="label">{t("new_short")} *</span>
              <input required minLength={3} maxLength={120} placeholder={t("new_short_ph")} value={f.title} onChange={(e) => set("title", e.target.value)} />
            </label>
            <label className="field"><span className="label">{t("new_details")}</span>
              <textarea rows={3} maxLength={2000} placeholder={t("new_details_ph")} value={f.description} onChange={(e) => set("description", e.target.value)} />
            </label>
            <PhotoPicker label={t("new_photo")} value={f.photos} onChange={(v) => set("photos", v)} />
          </Panel>

          {/* on phones the duplicate check sits right under what they typed */}
          <div className="only-narrow">{similarPanel}</div>
        </div>

        <div className="stack sticky">
          <div className="only-wide">{similarPanel}</div>
          {f.kind === "personal" && (
            <Panel title={t("new_when")}>
              <div className="chip-pick">
                {SLOTS.map((s) => (
                  <button type="button" key={s} className={f.slots.includes(s) ? "on" : ""}
                    onClick={() => set("slots", f.slots.includes(s) ? f.slots.filter((x) => x !== s) : [...f.slots, s])}>{t(`slot_${s}`)}</button>
                ))}
              </div>
              <label className="check"><input type="checkbox" checked={f.enter_ok} onChange={(e) => set("enter_ok", e.target.checked)} /> {t("new_enter_ok")}</label>
              <input placeholder={t("new_avail_note_ph")} value={f.note} onChange={(e) => set("note", e.target.value)} />
            </Panel>
          )}
          <label className={`sos-box ${f.sos ? "on" : ""}`}>
            <input type="checkbox" checked={f.sos} onChange={(e) => set("sos", e.target.checked)} />
            <span><b className="meta-i"><Icon name="alert" size={16} />{t("new_sos")}</b><span className="small">{t("new_sos_help")}</span></span>
          </label>
          {err && <div className="err">{err}</div>}
          <button className={`btn btn-block ${f.sos ? "btn-danger" : "btn-primary"}`} disabled={busy}>
            {busy ? "…" : hasSimilar ? t("sim_none") : t("new_submit")}
          </button>
        </div>
      </div>
    </form>
  );
}
