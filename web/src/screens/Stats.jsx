import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { CATEGORIES } from "../lib/constants.js";
import { ErrorBox, Icon, Loading, Panel, useLoad } from "../components/ui.jsx";

export default function Stats() {
  const { t } = useI18n();
  const [s, err, reload] = useLoad(() => api.stats());
  if (err) return <ErrorBox error={err} retry={reload} />;
  if (!s) return <Loading />;

  const tiles = [
    [t("stats_open"), s.open],
    [t("stats_overdue"), s.overdue, s.overdue > 0 ? "danger" : ""],
    [t("stats_resolved"), s.resolved_30d],
    [t("stats_avg"), s.avg_hours_30d != null ? t("stats_hours", { n: s.avg_hours_30d }) : "—"],
    [t("stats_sla"), s.within_sla_pct != null ? `${s.within_sla_pct}%` : "—"],
    [t("stats_rating"), s.avg_rating != null ? `${s.avg_rating} ★` : "—"],
  ];
  const maxH = Math.max(1, ...s.by_hostel.map((h) => h.open + h.resolved));
  const cats = CATEGORIES.map((c) => ({ ...c, n: s.by_category?.[c.id] || 0 })).filter((c) => c.n).sort((a, b) => b.n - a.n);
  const maxC = Math.max(1, ...cats.map((c) => c.n));

  return (
    <div className="stack">
      <div className="page-head"><h1>{t("stats_title")}</h1></div>
      <div className="tiles">
        {tiles.map(([k, v, cls]) => <div key={k} className="tile"><div className={`tile-v ${cls || ""}`}>{v}</div><div className="tile-k">{k}</div></div>)}
      </div>

      <div className="stats-grid">
      <Panel title={t("stats_by_hostel")}>
        <div className="legend small"><span className="lg lg-open" />{t("stats_open")} <span className="lg lg-over" />{t("stats_overdue")} <span className="lg lg-res" />{t("stats_resolved")}</div>
        <div className="bars">
          {s.by_hostel.map((h) => (
            <div key={h.hostel_id} className="bar-row">
              <span className="bar-k">H{h.hostel_id}</span>
              <div className="bar-track">
                <span className="bar seg-over" style={{ width: `${(h.overdue / maxH) * 100}%` }} />
                <span className="bar seg-open" style={{ width: `${((h.open - h.overdue) / maxH) * 100}%` }} />
                <span className="bar seg-res" style={{ width: `${(h.resolved / maxH) * 100}%` }} />
              </div>
              <span className="bar-v small">{h.open} / {h.resolved}</span>
            </div>
          ))}
        </div>
      </Panel>

      {cats.length > 0 && (
        <Panel title={t("stats_by_category")} tone="accent">
          <div className="bars">
            {cats.map((c) => (
              <div key={c.id} className="bar-row">
                <span className="bar-k wide meta-i"><Icon name={c.icon} size={14} />{t(`cat_${c.id}`)}</span>
                <div className="bar-track"><span className="bar seg-open" style={{ width: `${(c.n / maxC) * 100}%` }} /></div>
                <span className="bar-v small">{c.n}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}
      </div>
    </div>
  );
}
