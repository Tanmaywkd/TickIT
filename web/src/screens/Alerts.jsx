import { useEffect, useRef } from "react";
import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { ago } from "../lib/time.js";
import { Empty, ErrorBox, Icon, Loading, useLoad } from "../components/ui.jsx";

const ICON = { sos: "alert", overdue: "clock", new: "spark", work_done: "check", sent_back: "chat", scheduled: "calendar", job: "wrench", reopened: "undo", on_hold: "pause", resolved: "party", duplicate: "link", reminder: "bell", hostel_issue: "hand" };

// alerts whose body is something a person wrote (HR's question, hold reason, why it's not fixed)
const NOTE_KINDS = new Set(["sent_back", "on_hold", "reopened", "reprioritised", "sos", "job", "hostel_issue"]);
// "New complaint: #1001 Tube light…" → "#1001 Tube light…"
const ref = (title) => { const i = title.indexOf("#"); return i >= 0 ? title.slice(i) : title.replace(/^[^:]*:\s*/, ""); };

// Server-written bodies are English. In Hindi keep only the human part: the place ("Hostel 9, room 931" → "हॉस्टल 9, रूम 931")
// and notes people typed; drop the stock "Same problem? Tap Me too." line (the title already says it).
const localBody = (n, t, ut) => {
  const first = n.body.split(" · ")[0];
  const m = first.match(/^Hostel (\d+)(?:, (.*))?$/);
  if (!m) return ut(first);
  const rest = m[2] ? (/^room \w+$/.test(m[2]) ? `${t("detail_room")} ${m[2].slice(5)}` : ut(m[2])) : "";
  return [t("hostel_n", { n: m[1] }), rest].filter(Boolean).join(", ");
};

export default function Alerts({ onRead }) {
  const { t, ut, lang } = useI18n();
  const [list, err, reload] = useLoad(() => api.myNotifications());
  const marked = useRef(false);
  useEffect(() => {
    if (!marked.current && list?.some((n) => !n.read_at)) { marked.current = true; api.markNotificationsRead().then(onRead).catch(() => {}); }
  }, [list, onRead]);

  if (err) return <ErrorBox error={err} retry={reload} />;
  if (!list) return <Loading />;
  return (
    <div className="stack page-narrow">
      <div className="page-head"><h1>{t("alerts_title")}</h1></div>
      {!list.length && <Empty text={t("alerts_none")} />}
      <div className="stack-sm">
        {list.map((n) => (
          <a key={n.id} href={n.complaint_id ? `#/c/${n.complaint_id}` : "#/"} className={`card alert ${n.read_at ? "" : "unread"} k-${n.kind}`}>
            <span className="alert-i"><Icon name={ICON[n.kind] || "bell"} size={18} /></span>
            <span>
              {lang === "en" ? <b>{n.title}</b> : <><b>{t(`ntf_${n.kind}`)}</b><span className="small">{ut(ref(n.title))}</span></>}
              {n.body && (lang === "en" || NOTE_KINDS.has(n.kind)) && <span className="small">{lang === "en" ? n.body : localBody(n, t, ut)}</span>}
              <span className="small muted">{ago(n.created_at, t)}</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
