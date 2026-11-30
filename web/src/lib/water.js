// BIS IS 10500:2012 drinking water: TDS acceptable ≤ 500 mg/L (ppm), permissible ≤ 2000 when no alternate source; pH 6.5–8.5
export function tdsLevel(tds) {
  const v = Number(tds);
  if (v <= 500) return "good";
  if (v <= 2000) return "high";
  return "bad";
}
export const phOff = (ph) => ph != null && ph !== "" && (Number(ph) < 6.5 || Number(ph) > 8.5);
export const cleaningOverdue = (next) => !!next && next < new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
