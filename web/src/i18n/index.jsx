import { createContext, useContext, useMemo, useState } from "react";
import en from "./en.js";
import hi from "./hi.js";

const DICTS = { en, hi };
const Ctx = createContext(null);

const read = () => { try { return localStorage.getItem("hgp_lang") || "en"; } catch { return "en"; } };

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(read);
  const value = useMemo(() => {
    const d = DICTS[lang] || en;
    const t = (key, vars) => {
      let s = d[key] ?? en[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v ?? "");
      return s;
    };
    const setLang = (l) => { setLangState(l); try { localStorage.setItem("hgp_lang", l); } catch { /* storage blocked */ } };
    return { t, lang, setLang };
  }, [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
