import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { useApp } from "../App.jsx";
import { ComplaintCard, ErrorBox, Kanban, Loading, useLoad } from "../components/ui.jsx";

export default function HrQueue({ selected }) {
  const { t } = useI18n();
  const { me } = useApp();
  const [list, err, reload] = useLoad(() => api.listComplaints("hr"));
  const hostels = me.hr_hostels;

  if (err) return <ErrorBox error={err} retry={reload} />;
  const all = list || [];
  const sel = Number(selected);
  const columns = [
    // oldest first so nothing waits too long for a priority
    { id: "new", label: t("q_new"), tone: "blue", items: all.filter((c) => c.status === "submitted").sort((a, b) => a.created_at.localeCompare(b.created_at)) },
    { id: "overdue", label: t("q_overdue"), tone: "sos", items: all.filter((c) => c.overdue) },
    { id: "active", label: t("q_active"), tone: "violet", items: all.filter((c) => ["with_sa", "assigned", "on_hold", "work_done"].includes(c.status) && !c.overdue) },
    { id: "sent_back", label: t("q_sent_back"), tone: "accent", items: all.filter((c) => c.status === "needs_info") },
    { id: "closed", label: t("q_closed"), tone: "muted", items: all.filter((c) => ["resolved", "duplicate"].includes(c.status)).slice(0, 30) },
  ];

  return (
    <div className="stack">
      <div className="page-head">
        <div><h1>{t("nav_hr")}</h1><div className="sub">{t("hostel_n", { n: hostels.join(", ") })}</div></div>
      </div>
      {!list ? <Loading /> : (
        <Kanban columns={columns} emptyText={t("q_empty")}
          render={(c) => <ComplaintCard key={c.id} c={c} showHostel={hostels.length > 1} base="/hr" selected={c.id === sel} />} />
      )}
    </div>
  );
}
