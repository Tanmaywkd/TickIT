// Full-screen board for a TV / tablet at the hostel entrance. No login: the link carries a per-hostel token.
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { fmtTime } from "../lib/time.js";
import { PostCard, WaterCard } from "./Board.jsx";
import { BrandMark, CatIcon, Icon, Meta, PriorityChip, StatusChip } from "../components/ui.jsx";

export default function Display({ hostel, token }) {
  const { t, ut, lang, setLang } = useI18n();
  const [b, setB] = useState(null);
  const [err, setErr] = useState("");
  const [clock, setClock] = useState(new Date());
  const [qr, setQr] = useState("");

  useEffect(() => {
    const load = () => api.publicBoard(hostel, token).then((x) => { setB(x); setErr(""); }).catch((e) => setErr(e.message));
    load();
    const a = setInterval(load, 5 * 60000);
    const c = setInterval(() => setClock(new Date()), 30000);
    return () => { clearInterval(a); clearInterval(c); };
  }, [hostel, token]);
  useEffect(() => {
    QRCode.toDataURL(location.href.split("#")[0], { margin: 1, width: 220, color: { dark: "#1f3a5f", light: "#ffffff" } }).then(setQr).catch(() => {});
  }, []);

  if (err) return <div className="tv tv-err"><Icon name="tv" size={56} /><p>{t("display_invalid")}</p></div>;
  if (!b) return <div className="tv tv-err"><span className="spinner" /></div>;

  const live = b.posts.filter((p) => p.live && p.kind !== "notice");
  const allNotices = b.posts.filter((p) => p.kind === "notice");
  // middle column holds ~3 cards on a 1080p TV: keep at least one notice if there is one
  const upcoming = b.posts.filter((p) => !p.live && p.kind !== "notice").slice(0, allNotices.length ? 2 : 3);
  const notices = allNotices.slice(0, Math.max(1, 3 - upcoming.length));

  return (
    <div className="tv">
      <header className="tv-head">
        <div className="row gap8"><BrandMark size={56} /><div><h1>{t("board_title", { hostel: b.hostel_id })}</h1><Meta className="tv-sub">{t("app_name")}{t("tagline")}</Meta></div></div>
        <div className="tv-clock">
          <b>{fmtTime(clock.toISOString(), lang)}</b>
          <span>{clock.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" })}</span>
        </div>
        <button className="lang tv-lang" onClick={() => setLang(lang === "en" ? "hi" : "en")}>{lang === "en" ? "हिं" : "EN"}</button>
      </header>

      {live.length > 0 && <div className="tv-live">{live.slice(0, 2).map((p) => <PostCard key={p.id} p={p} live big />)}</div>}

      <div className="tv-grid">
        <section>
          <h2><Icon name="drop" size={20} />{t("board_water")}</h2>
          <div className="tv-water">{b.water.length ? b.water.map((w) => <WaterCard key={w.id} w={w} big />) : <p className="muted">{t("board_water_none")}</p>}</div>
          <p className="tv-note">{t("board_tds_help")}</p>
        </section>
        <section>
          <h2><Icon name="calendar" size={20} />{t("board_outages")}, {t("board_work")}</h2>
          <div className="stack-sm">{upcoming.length ? upcoming.map((p) => <PostCard key={p.id} p={p} big />) : <p className="muted">{t("board_empty")}</p>}</div>
          {notices.length > 0 && <><h2><Icon name="pushpin" size={20} />{t("board_notices")}</h2><div className="stack-sm">{notices.map((p) => <PostCard key={p.id} p={p} big />)}</div></>}
        </section>
        <section>
          <h2>{t("board_issues")}</h2>
          <div className="stack-sm">
            {b.issues.length ? b.issues.slice(0, 4).map((c) => (
              <div key={c.id} className="card tv-issue">
                <span className="ccard-icon"><CatIcon id={c.category} size={20} /></span>
                <div className="stack-xs"><b>{ut(c.title)}</b><Meta className="muted">{ut(c.location)}{c.supporters > 0 && <span className="meta-i"><Icon name="hand" size={16} />{c.supporters + 1}</span>}</Meta>
                  <span className="ccard-meta"><PriorityChip p={c.priority} /><StatusChip status={c.status} overdue={c.overdue} /></span></div>
              </div>
            )) : <p className="muted">{t("board_issues_none")}</p>}
          </div>
          <div className="tv-month">
            <h2>{t("board_month")}</h2>
            <div className="mini-stats">
              <div><b>{b.month.raised}</b><span>{t("board_raised")}</span></div>
              <div><b>{b.month.resolved}</b><span>{t("board_resolved")}</span></div>
              <div><b>{b.month.avg_hours != null ? t("stats_hours", { n: b.month.avg_hours }) : "—"}</b><span>{t("board_avg")}</span></div>
              <div><b>{b.month.on_time_pct != null ? `${b.month.on_time_pct}%` : "—"}</b><span>{t("board_on_time")}</span></div>
            </div>
          </div>
        </section>
      </div>

      <footer className="tv-foot">
        <div>{b.hrs.length > 0 && <><b>{t("board_hrs")}:</b> {b.hrs.map((x) => x.name).join(", ")}</>}</div>
        <div className="tv-qr">{qr && <img src={qr} alt="" />}<span>{t("display_scan")}</span></div>
        <div className="muted small">{t("display_updated", { time: fmtTime(b.generated_at, lang) })}</div>
      </footer>
    </div>
  );
}
