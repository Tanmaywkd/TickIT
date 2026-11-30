export const CATEGORIES = [
  { id: "electrical", icon: "bolt" },
  { id: "plumbing", icon: "tap" },
  { id: "carpentry", icon: "chair" },
  { id: "civil", icon: "brick" },
  { id: "housekeeping", icon: "broom" },
  { id: "pest", icon: "bug" },
  { id: "network", icon: "wifi" },
  { id: "appliance", icon: "snow" },
  { id: "other", icon: "note" },
];
// icon names for <Icon>; one line icon per trade
export const catIcon = (id) => CATEGORIES.find((c) => c.id === id)?.icon ?? "note";

export const PRIORITIES = ["sos", "urgent", "medium", "low"];
export const DEFAULT_SLA = { sos: 2, urgent: 12, medium: 48, low: 168 };

export const SLOTS = ["wk_morn", "wk_aft", "wk_eve", "weekend", "any"];

export const HOSTELS = Array.from({ length: 18 }, (_, i) => i + 1);
export const SECTIONS = ["A", "B", "C", "D", "E", "F", "G", "H", "I"];

export const ROLES = ["student", "sa", "worker", "viewer", "admin"];

export const OPEN_STATUSES = ["submitted", "needs_info", "with_sa", "assigned", "on_hold", "work_done"];
export const ACTIVE_SA = ["with_sa", "assigned", "on_hold"];

export const ALLOWED_DOMAIN = import.meta.env.VITE_ALLOWED_DOMAIN || "iiml.ac.in";
