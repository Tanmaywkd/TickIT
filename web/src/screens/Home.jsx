import { api } from "../api/index.js";
import { useI18n } from "../i18n/index.jsx";
import { useApp } from "../App.jsx";
import { ComplaintCard, Empty, ErrorBox, Icon, Loading, Meta, Panel, useLoad } from "../components/ui.jsx";
import { PostCard } from "./Board.jsx";

export default function Home() {
  const { t, ut } = useI18n();
  const { me, toast } = useApp();
  const [mine, e1, r1] = useLoad(() => api.listComplaints("mine"));
  const [common, e2, r2] = useLoad(() => api.listComplaints("hostel"));
  const [board] = useLoad(() => (me.hostel_id ? api.boardView(me.hostel_id) : Promise.resolve(null)));

  const meToo = async (c) => {
    try { await api.meToo(c.id, !c.i_support); r1(); r2(); } catch (x) { toast(x.message); }
  };
  const open = (mine || []).filter((c) => !["resolved", "duplicate"].includes(c.status));
  const action = open.filter((c) => c.is_mine && ["needs_info", "work_done"].includes(c.status));
  const rest = open.filter((c) => c.is_mine && !action.includes(c));
  const closed = (mine || []).filter((c) => c.is_mine && ["resolved", "duplicate"].includes(c.status));
  // complaints I backed with "me too" live in the common list, not in mine
  const commonOthers = (common || []).filter((c) => !c.is_mine && c.status !== "resolved");
  const live = (board?.posts || []).filter((p) => p.live && p.kind !== "notice");
  const badWater = (board?.water || []).filter((w) => Number(w.tds) > 500);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>{t("home_hi", { name: me.full_name?.split(" ")[0] })}</h1>
          <Meta className="sub">{t("hostel_n", { n: me.hostel_id })}{`${t("detail_room")} ${me.room}`}</Meta>
        </div>
      </div>

      <div className="home-grid">
        <div className="stack">
          <a href="#/new" className="cta">
            <span className="cta-plus"><Icon name="plus" size={26} /></span>
            <span><b>{t("home_new_btn")}</b><span className="small">{t("tagline")}</span></span>
          </a>
          {e1 && <ErrorBox error={e1} retry={r1} />}
          {!mine && !e1 && <Loading />}
          {action.length > 0 && (
            <Panel title={t("home_needs_action")} count={action.length} tone="urgent">
              {action.map((c) => <ComplaintCard key={c.id} c={c} />)}
            </Panel>
          )}
          {mine && (
            <Panel title={t("home_my")} count={rest.length}>
              {rest.length ? rest.map((c) => <ComplaintCard key={c.id} c={c} />) : <Empty text={t("home_none")} />}
              {closed.length > 0 && (
                <details className="closed">
                  <summary>{t("q_closed")} ({closed.length})</summary>
                  <div className="stack-sm">{closed.map((c) => <ComplaintCard key={c.id} c={c} />)}</div>
                </details>
              )}
            </Panel>
          )}
        </div>

        <div className="stack">
          {(live.length > 0 || badWater.length > 0) && (
            <Panel title={t("home_board_now")} tone="urgent" actions={<a className="btn btn-sm btn-outline" href="#/board">{t("home_board_link")}</a>}>
              {live.map((p) => <PostCard key={p.id} p={p} live />)}
              {badWater.length > 0 && (
                <a href="#/board" className="card post"><span className="post-i"><Icon name="drop" size={18} /></span>
                  <span className="stack-xs"><b>{t("home_water_alert", { n: badWater.length })}</b>
                    <span className="small danger">{badWater.map((w) => ut(w.location)).join(", ")}</span></span></a>
              )}
            </Panel>
          )}
          <Panel title={t("home_hostel_common", { hostel: me.hostel_id })} count={commonOthers.length} tone="accent">
            <p className="small muted">{t("home_common_hint")}</p>
            {e2 && <ErrorBox error={e2} retry={r2} />}
            {common && (commonOthers.length ? commonOthers.map((c) => <ComplaintCard key={c.id} c={c} onMeToo={meToo} />) : <Empty text={t("home_none")} />)}
          </Panel>
        </div>
      </div>
    </div>
  );
}
