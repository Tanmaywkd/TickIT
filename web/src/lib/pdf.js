// Job card PDF for contract workers (no login). English only: jsPDF's built-in fonts have no Devanagari.
import { jsPDF } from "jspdf";
import en from "../i18n/en.js";

const ist = (iso, opts) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...opts }) : "-");

export function jobCardPdf(c) {
  const doc = new jsPDF({ unit: "mm", format: "a5" });
  const W = 148, M = 12;
  let y = 14;

  doc.setFillColor(22, 18, 58); doc.rect(0, 0, W, 24, "F"); doc.setFillColor(20, 184, 166); doc.rect(0, 24, W, 1.2, "F");
  doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(15);
  doc.text(`JOB CARD  #${c.id}`, M, 11);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text("TickIT · IIM Lucknow hostel grievances · Student Affairs Office", M, 18);
  const pr = (c.priority || "").toUpperCase();
  if (pr) {
    doc.setFillColor(pr === "SOS" ? 200 : pr === "URGENT" ? 214 : 90, pr === "SOS" ? 40 : pr === "URGENT" ? 120 : 110, pr === "SOS" ? 40 : 40);
    doc.roundedRect(W - M - 26, 7, 26, 9, 2, 2, "F"); doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text(pr, W - M - 13, 13, { align: "center" });
  }
  doc.setTextColor(20); y = 34;

  const row = (k, v) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(110); doc.text(k.toUpperCase(), M, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(20);
    const lines = doc.splitTextToSize(String(v ?? "-"), W - M * 2 - 34);
    doc.text(lines, M + 34, y); y += Math.max(7, lines.length * 5 + 2);
  };

  doc.setFont("helvetica", "bold"); doc.setFontSize(13);
  const t = doc.splitTextToSize(c.title, W - M * 2); doc.text(t, M, y); y += t.length * 6 + 3;

  row("Category", en[`cat_${c.category}`] || c.category);
  row("Location", `Hostel ${c.hostel_id}${c.room ? `, Room ${c.room}` : ""}${c.location ? ` — ${c.location}` : ""}`);
  row("Visit", c.visit_at ? `${ist(c.visit_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${c.visit_until ? ` – ${ist(c.visit_until, { hour: "numeric", minute: "2-digit" })}` : ""}` : "To be fixed");
  row("Fix by", ist(c.due_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }));
  row("Worker", c.worker?.name || [c.contractor?.name, c.contractor?.agency].filter(Boolean).join(", ") || "-");
  if (c.reporter) row("Student", `${c.reporter.name || ""}${c.reporter.phone ? `  ·  ${c.reporter.phone}` : ""}`);
  if (c.availability?.enter_ok) row("Access", "Student says OK to enter room when away");
  if (c.availability?.note) row("Timing note", c.availability.note);
  if (c.description) row("Details", c.description);

  y += 4; doc.setDrawColor(200); doc.line(M, y, W - M, y); y += 8;
  doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text("On completion", M, y); y += 8;
  doc.setFont("helvetica", "normal"); doc.setFontSize(10);
  for (const l of ["Work done:", "Material used:", "Time finished:"]) { doc.text(l, M, y); doc.line(M + 30, y + 1, W - M, y + 1); y += 9; }
  y += 6;
  doc.line(M, y, M + 52, y); doc.line(W - M - 52, y, W - M, y); y += 5;
  doc.setFontSize(8); doc.setTextColor(110);
  doc.text("Worker signature", M, y); doc.text("Student / HR signature", W - M - 52, y);
  doc.text(`Generated ${ist(new Date().toISOString(), { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}`, M, 203);

  doc.save(`job-card-${c.id}.pdf`);
}
