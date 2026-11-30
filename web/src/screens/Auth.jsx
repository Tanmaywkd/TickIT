import { useState } from "react";
import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { ALLOWED_DOMAIN, HOSTELS, SECTIONS } from "../lib/constants.js";
import { useApp, LangToggle } from "../App.jsx";
import { BrandMark, CREDIT, Meta, go } from "../components/ui.jsx";

export function Login() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  if (api.mode === "demo") {
    const users = api.demoUsers();
    const groups = [
      ["role_student", users.filter((u) => u.role === "student" && !u.hr_hostels.length)],
      ["HR", users.filter((u) => u.hr_hostels.length)],
      ["demo_group_infrasec", users.filter((u) => u.role === "admin")],
      ["role_sa", users.filter((u) => u.role === "sa")],
      ["role_worker", users.filter((u) => u.role === "worker")],
      ["role_viewer", users.filter((u) => u.role === "viewer")],
    ].filter(([, us]) => us.length);
    return (
      <div className="login">
        <div className="login-hero">
          <div className="row between"><BrandMark size={48} /><LangToggle /></div>
          <h1 className="wordmark">{t("app_name")}</h1>
          <p className="hero-desc">{t("app_desc")}</p>
          <p>{t("tagline")}</p>{CREDIT && <p className="small">{CREDIT}</p>}
        </div>
        <div className="login-card">
          <h2>{t("demo_pick_role")}</h2>
          {groups.map(([k, us]) => (
            <div key={k} className="pick-group">
              <div className="label">{k === "HR" ? t("demo_group_hr") : t(k)}</div>
              <div className="pick-grid">
                {us.map((u) => (
                  <button key={u.id} className="pick" onClick={() => { api.demoSwitch(u.id); go(""); }}>
                    <b>{u.full_name}</b>
                    <span className="small muted">
                      {u.hr_hostels.length ? t("hr_hostels", { list: u.hr_hostels.join(", ") }) : u.role === "worker" ? t(`cat_${u.trade}`) : u.role === "admin" ? t("role_admin") : u.hostel_id ? `${t("hostel_n", { n: u.hostel_id })}, ${t("detail_room")} ${u.room}` : t(`role_${u.role}`)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const send = async (e) => {
    e.preventDefault(); setErr("");
    const em = email.trim().toLowerCase();
    if (!em.endsWith("@" + ALLOWED_DOMAIN)) return setErr(t("login_domain_only", { domain: "@" + ALLOWED_DOMAIN }));
    setBusy(true);
    try { await api.sendCode(em); setSent(true); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const verify = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try { await api.verifyCode(email.trim().toLowerCase(), code.trim()); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };

  return (
    <div className="login">
      <div className="login-hero">
        <div className="row between"><BrandMark size={48} /><LangToggle /></div>
        <h1 className="wordmark">{t("app_name")}</h1>
        <p className="hero-desc">{t("app_desc")}</p>
        <p>{t("tagline")}</p>{CREDIT && <p className="small">{CREDIT}</p>}
      </div>
      <div className="login-card">
        <h2>{t("login_title")}</h2>
        {!sent ? (
          <form onSubmit={send}>
            <label className="field"><span className="label">{t("login_email")}</span>
              <input type="email" inputMode="email" autoComplete="email" required placeholder={t("login_email_ph")} value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "…" : t("login_send_code")}</button>
          </form>
        ) : (
          <form onSubmit={verify}>
            <p className="small muted">{t("login_code_sent", { email })}</p>
            <label className="field"><span className="label">{t("login_code")}</span>
              <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required className="otp" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </label>
            <button className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>{busy ? "…" : t("login_verify")}</button>
            <button type="button" className="btn btn-link btn-block" onClick={() => { setSent(false); setCode(""); }}>{t("login_change_email")}</button>
          </form>
        )}
        {err && <div className="err">{err}</div>}
      </div>
    </div>
  );
}

export function ProfileForm({ first }) {
  const { t, lang, setLang } = useI18n();
  const { me, refreshMe, toast } = useApp();
  const [f, setF] = useState({ full_name: me.full_name || "", phone: me.phone || "", hostel_id: me.hostel_id || "", room: me.room || "", section: me.section || "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const resident = me.role === "student" || me.role === "admin" || me.hr_hostels.length > 0;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try { await api.saveProfile({ ...f, lang }); await refreshMe(); toast(t("saved")); if (first) go(""); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };

  return (
    <form className="stack page-narrow" onSubmit={save}>
      <h1>{t("profile_title")}</h1>
      {first && <p className="muted">{t("profile_intro")}</p>}
      <div className="card stack">
        <Meta className="small muted">{me.email}{me.hr_hostels.length ? t("hr_hostels", { list: me.hr_hostels.join(", ") }) : t(`role_${me.role}`)}{me.trade && t(`cat_${me.trade}`)}</Meta>
        <label className="field"><span className="label">{t("profile_name")} *</span><input required value={f.full_name} onChange={set("full_name")} /></label>
        <label className="field"><span className="label">{t("profile_phone")}</span><input type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} /></label>
        {resident && (
          <>
            <div className="grid2">
              <label className="field"><span className="label">{t("profile_hostel")} *</span>
                <select required value={f.hostel_id} onChange={set("hostel_id")}>
                  <option value="">{t("choose")}</option>
                  {HOSTELS.map((h) => <option key={h} value={h}>{t("hostel_n", { n: h })}</option>)}
                </select>
              </label>
              <label className="field"><span className="label">{t("profile_room")} *</span><input required inputMode="numeric" value={f.room} onChange={set("room")} /></label>
            </div>
            <label className="field"><span className="label">{t("profile_section")}</span>
              <select value={f.section} onChange={set("section")}>
                <option value="">{t("choose")}</option>
                {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </>
        )}
        <div className="field"><span className="label">{t("profile_lang")}</span>
          <div className="seg">
            <button type="button" className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>{t("lang_en")}</button>
            <button type="button" className={lang === "hi" ? "on" : ""} onClick={() => setLang("hi")}>{t("lang_hi")}</button>
          </div>
        </div>
        {err && <div className="err">{err}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>{t("save")}</button>
      </div>
      {!first && <button type="button" className="btn btn-link" onClick={() => api.signOut()}>{t("sign_out")}</button>}
    </form>
  );
}
