import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api/index.js";
import { useI18n } from "./i18n/index.jsx";
import { BrandMark, CREDIT, Drawer, Icon, Loading, Toast, go } from "./components/ui.jsx";
import { Login, ProfileForm } from "./screens/Auth.jsx";
import Home from "./screens/Home.jsx";
import NewComplaint from "./screens/NewComplaint.jsx";
import Detail from "./screens/Detail.jsx";
import HrQueue from "./screens/HrQueue.jsx";
import SaDesk from "./screens/SaDesk.jsx";
import WorkerJobs from "./screens/WorkerJobs.jsx";
import Stats from "./screens/Stats.jsx";
import Admin from "./screens/Admin.jsx";
import Alerts from "./screens/Alerts.jsx";
import Board from "./screens/Board.jsx";
import Display from "./screens/Display.jsx";

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

function useHash() {
  const [h, setH] = useState(location.hash.slice(1) || "/");
  useEffect(() => {
    const f = () => { setH(location.hash.slice(1) || "/"); window.scrollTo(0, 0); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return h;
}

export function navFor(me) {
  const isHr = me.hr_hostels?.length > 0;
  const files = me.role === "student" || me.role === "admin" || isHr;
  const items = [];
  if (files) items.push({ path: "/", icon: "home", key: "nav_home" });
  if (files) items.push({ path: "/new", icon: "plus", key: "nav_new" });
  if (isHr) items.push({ path: "/hr", icon: "list", key: "nav_hr" });
  if (["sa", "viewer", "admin"].includes(me.role)) items.push({ path: "/sa", icon: "desk", key: "nav_sa" });
  if (me.role === "worker") items.push({ path: "/jobs", icon: "wrench", key: "nav_jobs" });
  if (me.role !== "worker") items.push({ path: "/board", icon: "pin", key: "nav_board" });
  items.push({ path: "/stats", icon: "chart", key: "nav_stats" });
  if (me.role === "admin") items.push({ path: "/admin", icon: "shield", key: "nav_admin" });
  items.push({ path: "/alerts", icon: "bell", key: "nav_alerts" });
  items.push({ path: "/profile", icon: "user", key: "nav_profile" });
  return items;
}
const homeFor = (me) => (me.role === "sa" || me.role === "viewer" ? "/sa" : me.role === "worker" ? "/jobs" : "/");

export default function App() {
  const { t, lang, setLang } = useI18n();
  const [authUser, setAuthUser] = useState(undefined);
  const [me, setMe] = useState(null);
  const [err, setErr] = useState(null);
  const [toast, setToast] = useState("");
  const [unread, setUnread] = useState(0);
  const [boardNew, setBoardNew] = useState(0);
  const hash = useHash();

  useEffect(() => {
    api.session().then(setAuthUser);
    return api.onAuthChange((u) => { setAuthUser(u); setMe(null); });
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const m = await api.getMe();
      setMe(m);
      if (m?.lang && m.lang !== lang) setLang(m.lang);
    } catch (e) { setErr(e); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (authUser) refreshMe(); }, [authUser, refreshMe]);

  const refreshUnread = useCallback(() => {
    if (!authUser) return;
    api.myNotifications().then((ns) => setUnread(ns.filter((n) => !n.read_at).length)).catch(() => {});
    api.boardUnseen().then(setBoardNew).catch(() => {});
  }, [authUser]);
  useEffect(() => { refreshUnread(); const x = setInterval(refreshUnread, 60000); return () => clearInterval(x); }, [refreshUnread, hash]);

  // TV screen at a hostel entrance: no login, token in the link
  if (hash.startsWith("/display/")) { const [, , h, tok] = hash.split("/"); return <Display hostel={h} token={tok} />; }
  if (authUser === undefined) return <Loading />;
  if (!authUser) return <><DemoBar /><Login /></>;
  if (err) return <div className="pad">{String(err.message)} <button className="btn btn-outline" onClick={() => api.signOut()}>{t("sign_out")}</button></div>;
  if (!me) return <Loading />;

  const needsProfile = !me.full_name || ((me.role === "student" || me.hr_hostels.length) && !me.hostel_id);
  const nav = navFor(me);
  // phone bar holds 6 at most; Profile moves to the top bar when it's crowded
  let bottomNav = nav.filter((n) => n.path !== "/alerts");
  if (bottomNav.length > 6) bottomNav = bottomNav.filter((n) => n.path !== "/profile");
  const [, seg, arg] = hash.split("/");
  const path = "/" + (seg || "");
  let screen;
  if (needsProfile || path === "/profile") screen = <ProfileForm first={needsProfile} />;
  else if (path === "/c" && arg) screen = <Detail id={arg} key={arg} />;
  else if (path === "/new") screen = <NewComplaint />;
  else if (path === "/hr") screen = <HrQueue selected={arg} />;
  else if (path === "/sa") screen = <SaDesk selected={arg} />;
  else if (path === "/jobs") screen = <WorkerJobs selected={arg} />;
  else if (path === "/stats") screen = <Stats />;
  else if (path === "/admin") screen = <Admin />;
  else if (path === "/alerts") screen = <Alerts onRead={() => setUnread(0)} />;
  else if (path === "/board") screen = <Board onSeen={() => setBoardNew(0)} />;
  else if (path === "/" && homeFor(me) !== "/") { go(homeFor(me)); screen = <Loading />; }
  else screen = <Home />;

  return (
    <AppCtx.Provider value={{ me, refreshMe, toast: setToast, refreshUnread }}>
      <DemoBar me={me} />
      <div className="shell">
        <aside className="side">
          <div className="brand"><BrandMark size={36} /><div><b className="wordmark">{t("app_short")}</b><div className="small muted">{me.full_name}</div></div></div>
          {!needsProfile && nav.map((n) => (
            <a key={n.path} href={`#${n.path}`} className={`side-link ${path === n.path ? "on" : ""}`}>
              <Icon name={n.icon} /> {t(n.key)} {n.path === "/alerts" && unread > 0 && <span className="badge">{unread}</span>}
              {n.path === "/board" && boardNew > 0 && <span className="badge">{boardNew}</span>}
            </a>
          ))}
          <div className="side-foot">
            <LangToggle />
            <div className="small side-credit">{t("app_desc")}{CREDIT && <><br />{CREDIT}</>}</div>
          </div>
        </aside>
        <main className="main">
          <header className="topbar">
            <a href={`#${homeFor(me)}`} className="brand-sm"><BrandMark size={28} /> <span className="wordmark">{t("app_short")}</span></a>
            <div className="row gap8">
              <LangToggle />
              <a href="#/alerts" className="icon-btn bell" aria-label={t("nav_alerts")}><Icon name="bell" />{unread > 0 && <span className="badge">{unread}</span>}</a>
              {bottomNav.length < nav.length - 1 && <a href="#/profile" className="icon-btn" aria-label={t("nav_profile")}><Icon name="user" /></a>}
            </div>
          </header>
          <div className="content">{screen}</div>
          {/* a complaint opened from a queue slides in beside it, so the queue stays in view */}
          {["/sa", "/hr", "/jobs"].includes(path) && arg && !needsProfile && (
            <Drawer title={`#${arg}`} onClose={() => go(path)}>
              <Detail id={arg} key={arg} inDrawer onChanged={() => window.dispatchEvent(new Event("hgp:refresh"))} />
            </Drawer>
          )}
        </main>
        {!needsProfile && (
          <nav className="bottom" style={{ "--n": bottomNav.length }}>
            {bottomNav.map((n) => (
              <a key={n.path} href={`#${n.path}`} className={path === n.path ? "on" : ""}>
                <span className="nav-i"><Icon name={n.icon} />{n.path === "/board" && boardNew > 0 && <span className="dot" />}</span><span>{t(n.key)}</span>
              </a>
            ))}
          </nav>
        )}
      </div>
      <Toast msg={toast} onDone={() => setToast("")} />
    </AppCtx.Provider>
  );
}

export function LangToggle() {
  const { lang, setLang } = useI18n();
  const ctx = useContext(AppCtx);
  const flip = () => {
    const l = lang === "en" ? "hi" : "en";
    setLang(l);
    if (ctx?.me) api.saveProfile({ ...ctx.me, lang: l }).catch(() => {});
  };
  return <button className="lang" onClick={flip} aria-label="language">{lang === "en" ? "हिं" : "EN"}</button>;
}

function DemoBar({ me }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (api.mode !== "demo") return null;
  const users = api.demoUsers();
  const roleLabel = (u) => (u.hr_hostels.length ? t("hr_hostels", { list: u.hr_hostels.join(", ") }) : u.role === "worker" ? t(`cat_${u.trade}`) : t(`role_${u.role}`));
  return (
    <div className="demobar">
      <span><Icon name="flask" size={16} /><span className="demo-long">{t("demo_banner")}</span><span className="demo-short">{t("demo_short")}</span></span>
      {me && (
        <div className="demo-switch">
          <button className="btn btn-sm btn-light" onClick={() => setOpen(!open)}>{t("demo_view_as")}: {me.full_name?.split(" (")[0]} <Icon name="chevron" size={14} style={{ transform: "rotate(90deg)" }} /></button>
          {open && (
            <div className="demo-menu" onMouseLeave={() => setOpen(false)}>
              {users.map((u) => (
                <button key={u.id} className={u.id === me.id ? "on" : ""} onClick={() => { setOpen(false); api.demoSwitch(u.id); location.hash = "/"; }}>
                  <b>{u.full_name}</b><span>{roleLabel(u)}{u.hostel_id && u.role !== "sa" ? `, H${u.hostel_id}` : ""}</span>
                </button>
              ))}
              <button className="danger" onClick={() => { setOpen(false); api.demoReset(); location.hash = "/"; }}>{t("demo_reset")}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
