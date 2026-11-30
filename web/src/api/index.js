import { createDemoApi } from "./demo.js";
import { createLiveApi } from "./supabase.js";
import errorsHi from "../i18n/errors_hi.js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const forceDemo = typeof location !== "undefined" && new URLSearchParams(location.search).has("demo");

// No Supabase keys → demo mode (browser storage + role switcher)
const raw = url && key && !forceDemo ? createLiveApi(url, key) : createDemoApi();

// Server messages are English; show them in Hindi when the user has Hindi on.
// Keys in errors_hi.js use {x} for the part that varies ("You are not HR for Hostel {x}").
const esc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
const patterns = Object.entries(errorsHi).map(([en, hi]) => [new RegExp("^" + esc(en).replace("\\{x\\}", "(.+?)").replace("{x}", "(.+?)") + "\\.?$"), hi]);
const lang = () => { try { return localStorage.getItem("hgp_lang") || "en"; } catch { return "en"; } };
export function translateError(msg = "") {
  if (lang() !== "hi") return msg;
  for (const [re, hi] of patterns) { const m = msg.match(re); if (m) return hi.replace("{x}", m[1] ?? ""); }
  return msg;
}
const fail = (e) => { throw new Error(translateError(e?.message || String(e))); };

export const api = new Proxy(raw, {
  get(target, prop) {
    const v = target[prop];
    if (typeof v !== "function") return v;
    return (...args) => {
      try {
        const r = v.apply(target, args);
        return r && typeof r.then === "function" ? r.catch(fail) : r;
      } catch (e) { return fail(e); }
    };
  },
});

// Test hook (demo mode only): lets the end-to-end suite run the 15-minute job on demand
if (raw.mode === "demo" && typeof window !== "undefined") window.hgpDemo = { runMaintenance: () => raw.runMaintenance() };
