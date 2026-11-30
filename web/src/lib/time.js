// All times shown in IST regardless of device timezone.
const TZ = "Asia/Kolkata";

export function fmtDateTime(iso, lang = "en") {
  if (!iso) return "";
  return new Date(iso).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", {
    timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}
export function fmtTime(iso, lang = "en") {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
}
export function fmtDate(iso, lang = "en") {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
}

export function ago(iso, t) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return t("just_now");
  if (m < 60) return t("min_ago", { n: m });
  if (m < 60 * 24) return t("hr_ago", { n: Math.round(m / 60) });
  return t("day_ago", { n: Math.round(m / 1440) });
}

// "in 5 h" / "3 h late"
export function dueText(iso, t) {
  const h = (new Date(iso).getTime() - Date.now()) / 3600000;
  const abs = Math.abs(h);
  const span = abs < 48 ? t("stats_hours", { n: Math.max(1, Math.round(abs)) }) : `${Math.round(abs / 24)} d`;
  if (h < 0) return t("late_by", { n: span });
  return abs < 48 ? t("in_hours", { n: Math.max(1, Math.round(abs)) }) : t("in_days", { n: Math.round(abs / 24) });
}

// yyyy-mm-dd for today in IST
export function todayIST(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: TZ });
}
export const istToISO = (date, time) => new Date(`${date}T${time}:00+05:30`).toISOString();
export const isoToISTDate = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
export const isoToISTTime = (iso) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
export const isoWeekday = (date) => { const d = new Date(`${date}T12:00:00+05:30`).getUTCDay(); return d === 0 ? 7 : d; };
