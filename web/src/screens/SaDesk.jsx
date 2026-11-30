import { useState } from "react";
import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { useApp } from "../App.jsx";
import { CATEGORIES, HOSTELS } from "../lib/constants.js";
import { ComplaintCard, ErrorBox, Kanban, Loading, Meta, useLoad } from "../components/ui.jsx";

export default function SaDesk({ selected }) {
  const { t } = useI18n();
  const { me } = useApp();
  const [list, err, reload] = useLoad(() => api.listComplaints("sa"));
  const [hostel, setHostel] = useState("");
  const [cat, setCat] = useState("");

  if (err) return <ErrorBox error={err} retry={reload} />;
  const all = (list || []).filter((c) => (!hostel || c.hostel_id === Number(hostel)) && (!cat || c.category === cat));
  const sel = Number(selected);
  // columns follow the job: arrives → scheduled → stuck → fixed, overdue pulled out on its own
  const columns = [
    { id: "to_assign", label: t("q_to_assign"), tone: "blue", items: all.filter((c) => c.status === "with_sa" && !c.overdue) },
    { id: "overdue", label: t("q_overdue"), tone: "sos", items: all.filter((c) => c.overdue) },
    { id: "scheduled", label: t("q_scheduled"), tone: "violet", items: all.filter((c) => c.status === "assigned" && !c.overdue).sort((a, b) => (a.visit_at || "").localeCompare(b.visit_at || "")) },
    { id: "on_hold", label: t("q_on_hold"), tone: "accent", items: all.filter((c) => c.status === "on_hold" && !c.overdue) },
    { id: "verify", label: t("q_verify"), tone: "ok", items: all.filter((c) => c.status === "work_done") },
  ];
  const resolved = all.filter((c) => c.status === "resolved").length;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>{t("nav_sa")}</h1>
          <Meta className="sub">{me.role === "sa" ? me.full_name : t("role_" + me.role)}{`${t("q_closed")}: ${resolved}`}</Meta>
        </div>
        <div className="filters">
          <select value={hostel} onChange={(e) => setHostel(e.target.value)} aria-label={t("profile_hostel")}>
            <option value="">{t("q_all_hostels")}</option>
            {HOSTELS.map((h) => <option key={h} value={h}>{t("hostel_n", { n: h })}</option>)}
          </select>
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t("new_category")}>
            <option value="">{t("q_all_categories")}</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.icon} {t(`cat_${c.id}`)}</option>)}
          </select>
        </div>
      </div>
      {!list ? <Loading /> : (
        <Kanban columns={columns} emptyText={t("q_empty")}
          render={(c) => <ComplaintCard key={c.id} c={c} showHostel base="/sa" selected={c.id === sel} />} />
      )}
    </div>
  );
}
