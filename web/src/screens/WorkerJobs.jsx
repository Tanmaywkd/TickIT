import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { useApp } from "../App.jsx";
import { todayIST, isoToISTDate } from "../lib/time.js";
import { ComplaintCard, ErrorBox, Kanban, Loading, Meta, useLoad } from "../components/ui.jsx";

export default function WorkerJobs({ selected }) {
  const { t } = useI18n();
  const { me } = useApp();
  const [list, err, reload] = useLoad(() => api.listComplaints("worker"));
  if (err) return <ErrorBox error={err} retry={reload} />;
  if (!list) return <Loading />;

  const open = list.filter((c) => ["assigned", "on_hold"].includes(c.status));
  const today = todayIST();
  const due = open.filter((c) => !c.visit_at || isoToISTDate(c.visit_at) <= today);
  const later = open.filter((c) => !due.includes(c)).sort((a, b) => a.visit_at.localeCompare(b.visit_at));
  const done = list.filter((c) => !open.includes(c)).slice(0, 20);
  const sel = Number(selected);

  return (
    <div className="stack">
      <div className="page-head"><div><h1>{t("nav_jobs")}</h1><Meta className="sub">{me.full_name}{me.trade && t(`cat_${me.trade}`)}</Meta></div></div>
      <Kanban emptyText={t("q_empty")}
        columns={[
          { id: "today", label: t("q_today"), tone: "urgent", items: due },
          { id: "upcoming", label: t("q_upcoming"), tone: "violet", items: later },
          { id: "done", label: t("q_closed"), tone: "ok", items: done },
        ]}
        render={(c) => <ComplaintCard key={c.id} c={c} showHostel base="/jobs" selected={c.id === sel} />} />
    </div>
  );
}
