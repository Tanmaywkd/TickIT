import { createClient } from "@supabase/supabase-js";
import { compressImage } from "../lib/image.js";

export function createLiveApi(url, key) {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });

  const rpc = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  };

  return {
    mode: "live",
    async session() {
      const { data } = await sb.auth.getSession();
      return data.session?.user ?? null;
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => cb(s?.user ?? null));
      return () => data.subscription.unsubscribe();
    },
    async sendCode(email) {
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      if (error) throw new Error(error.message.includes("Database error") ? "This email is not allowed." : error.message);
    },
    async verifyCode(email, token) {
      const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
      if (error) throw new Error(error.message);
    },
    signOut: () => sb.auth.signOut(),

    getMe: () => rpc("get_me"),
    saveProfile: (p) => rpc("save_profile", { p }),

    listComplaints: (scope) => rpc("list_complaints", { scope }),
    getComplaint: (cid) => rpc("get_complaint", { cid }),
    submitComplaint: (p) => rpc("submit_complaint", { p }),
    resubmit: (cid, p) => rpc("resubmit_complaint", { cid, p }),
    meToo: (cid, on) => rpc("me_too", { cid, on_: on }),
    verifyFix: (cid, ok, stars, comment) => rpc("verify_fix", { cid, ok, stars, comment }),

    hrSetPriority: (cid, pr, note) => rpc("hr_set_priority", { cid, pr, note }),
    hrSendBack: (cid, note) => rpc("hr_send_back", { cid, note }),
    hrMarkDuplicate: (cid, of_id) => rpc("hr_mark_duplicate", { cid, of_id }),

    listWorkers: () => rpc("list_workers"),
    saAssign: (cid, p) => rpc("sa_assign", { cid, p }),
    setOnHold: (cid, reason) => rpc("set_on_hold", { cid, reason }),
    resumeJob: (cid) => rpc("resume_job", { cid }),
    markWorkDone: (cid, note, photo) => rpc("mark_work_done", { cid, note, photo }),
    classesOn: (sec, d) => rpc("classes_on", { sec, d }),

    myNotifications: () => rpc("my_notifications", { lim: 50 }),
    markNotificationsRead: () => rpc("mark_notifications_read"),
    stats: () => rpc("dashboard_stats"),

    adminPeople: (q) => rpc("admin_people", { q }),
    adminSetPerson: (uid, new_role, new_trade, hr) => rpc("admin_set_person", { uid, new_role, new_trade, hr }),
    async getSla() {
      const { data, error } = await sb.from("sla_hours").select("priority,hours");
      if (error) throw new Error(error.message);
      return Object.fromEntries(data.map((r) => [r.priority, r.hours]));
    },
    adminSetSla: (pr, h) => rpc("admin_set_sla", { pr, h }),
    adminImportTimetable: (rows) => rpc("admin_import_timetable", { rows_: rows, replace_all: true }),
    adminImportResidents: (rows) => rpc("admin_import_residents", { rows_: rows }),

    boardView: (h) => rpc("board_view", { h: Number(h) }),
    boardPost: (p) => rpc("board_post", { p }),
    boardDelete: (pid) => rpc("board_delete", { pid }),
    boardRestore: (pid) => rpc("board_restore", { pid }),
    boardRemoved: (h) => rpc("board_removed", { h: Number(h) }),
    similarComplaints: (p) => rpc("similar_complaints", { p }),
    boardUnseen: () => rpc("board_unseen"),
    boardMarkSeen: () => rpc("board_mark_seen"),
    publicBoard: (h, token) => rpc("public_board", { h: Number(h), token }),
    adminDisplayToken: (h, rotate = false) => rpc("admin_display_token", { h: Number(h), rotate }),

    async uploadPhoto(file) {
      const { data: u } = await sb.auth.getUser();
      const blob = await compressImage(file);
      const path = `${u.user.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from("photos").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw new Error(error.message);
      return sb.storage.from("photos").getPublicUrl(path).data.publicUrl;
    },
  };
}
