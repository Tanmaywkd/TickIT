// Supabase Edge Function: emails every new row in public.notifications via Brevo (free: 300 mails/day).
// Trigger: Database → Webhooks → on INSERT into public.notifications → this function.
// Secrets (Edge Functions → Secrets): BREVO_API_KEY, SENDER_EMAIL, SENDER_NAME, APP_URL
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
import { createClient } from "npm:@supabase/supabase-js@2";

const HI: Record<string, string> = {
  new: "नई शिकायत", sos: "SOS आपातकाल", prioritised: "SA ऑफिस को भेजी गई", to_assign: "असाइन करना है",
  reprioritised: "प्राथमिकता बदली", sent_back: "और जानकारी चाहिए", resubmitted: "जानकारी जोड़ी गई",
  duplicate: "डुप्लिकेट मानी गई", scheduled: "विज़िट तय हुई", job: "नया काम", unassigned: "काम हटाया गया",
  on_hold: "रुका हुआ", resumed: "काम फिर शुरू", work_done: "कृपया जाँचें", resolved: "हल हो गई",
  reopened: "फिर से खोली गई", overdue: "समय सीमा पार", reminder: "प्राथमिकता बाकी", hostel_issue: "आपके हॉस्टल में",
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

Deno.serve(async (req) => {
  const secret = Deno.env.get("WEBHOOK_SECRET");
  if (secret && req.headers.get("x-webhook-secret") !== secret) return new Response("forbidden", { status: 403 });

  const payload = await req.json().catch(() => null);
  const n = payload?.record;
  if (!n?.user_id) return new Response("ignored", { status: 200 });
  if (n.email === false) return new Response("in-app only", { status: 200 }); // e.g. hostel-wide "same problem?" alerts

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: p } = await db.from("profiles").select("email, full_name, lang").eq("id", n.user_id).single();
  if (!p?.email) return new Response("no email", { status: 200 });

  const app = Deno.env.get("APP_URL") ?? "";
  const link = n.complaint_id ? `${app}/#/c/${n.complaint_id}` : app;
  const hi = p.lang === "hi" && HI[n.kind];
  const subject = hi ? `${HI[n.kind]} · ${n.title}` : n.title;
  const html = `
    <div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;padding:16px">
      <p style="color:#666;font-size:13px;margin:0 0 8px"><b style="color:#16123a">TickIT</b> · IIM Lucknow hostel grievances</p>
      <h2 style="font-size:18px;margin:0 0 8px">${esc(n.title)}</h2>
      ${n.body ? `<p style="font-size:15px;margin:0 0 16px">${esc(n.body)}</p>` : ""}
      ${hi ? `<p style="font-size:15px;margin:0 0 16px">${HI[n.kind]}</p>` : ""}
      <a href="${link}" style="display:inline-block;background:#16123a;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">
        ${p.lang === "hi" ? "शिकायत देखें" : "Open complaint"}</a>
      <p style="color:#999;font-size:12px;margin-top:24px">You get this because you reported, handle, or support this complaint.</p>
    </div>`;

  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": Deno.env.get("BREVO_API_KEY")!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: Deno.env.get("SENDER_EMAIL"), name: Deno.env.get("SENDER_NAME") ?? "TickIT (IIM Lucknow)" },
      to: [{ email: p.email, name: p.full_name ?? undefined }],
      subject,
      htmlContent: html,
    }),
  });
  if (!r.ok) {
    console.error("Brevo error", r.status, await r.text());
    return new Response("email failed", { status: 502 });
  }
  return new Response("sent", { status: 200 });
});
