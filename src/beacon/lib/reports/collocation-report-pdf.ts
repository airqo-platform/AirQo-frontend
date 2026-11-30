import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import { brandTitle } from "@/beacon.config"
import { REASON_GROUP_LABELS, causeTitleFor, fmt, pct, sessionPeriod, verdictMeta } from "@/lib/collocation"
import type { SessionDetail, SessionSeries } from "@/types/collocation.types"

type Report = SessionDetail & { series_24h?: SessionSeries }

const MARGIN = 14

/** A collocation session as a PDF: summary, per-device results, findings and the targets used. */
export function buildCollocationReportPdf(report: Report, generatedAt: Date = new Date()): jsPDF {
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true })
  const width = pdf.internal.pageSize.getWidth()
  let y = MARGIN

  const heading = (text: string, size = 12) => {
    if (y > pdf.internal.pageSize.getHeight() - 30) { pdf.addPage(); y = MARGIN }
    pdf.setFont("helvetica", "bold").setFontSize(size).text(text, MARGIN, y)
    y += size * 0.5 + 2
  }
  const line = (text: string, size = 9) => {
    pdf.setFont("helvetica", "normal").setFontSize(size)
    const wrapped = pdf.splitTextToSize(text, width - 2 * MARGIN)
    if (y + wrapped.length * 4.2 > pdf.internal.pageSize.getHeight() - MARGIN) { pdf.addPage(); y = MARGIN }
    pdf.text(wrapped, MARGIN, y)
    y += wrapped.length * 4.2
  }
  const table = (head: string[], body: (string | number)[][]) => {
    autoTable(pdf, {
      startY: y, head: [head], body, margin: { left: MARGIN, right: MARGIN },
      styles: { fontSize: 8, cellPadding: 1.6 }, headStyles: { fillColor: [30, 64, 175] },
    })
    y = (pdf as any).lastAutoTable.finalY + 6
  }

  pdf.setFont("helvetica", "bold").setFontSize(16).text(`Collocation report: ${report.name}`, MARGIN, y)
  y += 7
  line(`${brandTitle} · ${sessionPeriod(report.start_at, report.end_at, report.ended_at)} · generated ${generatedAt.toLocaleString()}`)
  const result = report.result
  line(`Verdict: ${verdictMeta(result?.verdict).label}${result && !result.is_final ? " (provisional)" : ""} · ${report.device_count} devices · ` +
    `${report.same_location ? "devices together" : "devices in different places"} · averaging ${report.targets.averaging}`)
  if (report.location?.label || report.location?.name) line(`Location: ${report.location.label || report.location.name}`)
  y += 2

  heading("Summary")
  const counts = report.verdict_counts
  const summary: (string | number)[][] = [
    ["Devices", `${counts.pass} pass, ${counts.warn} warning, ${counts.fail} fail, ${counts.insufficient_data} not enough data`],
  ]
  if (result?.precision) {
    summary.push(["Precision between devices", `SD ${fmt(result.precision.sd)} µg/m³, CV ${pct(result.precision.cv_pct, 1)} over ${result.precision.n_points} time points`])
  }
  const primary = report.references.find((r) => r.is_primary) || report.references[0]
  if (primary) {
    const health = result?.reference_health?.health
    summary.push(["Reference monitor", `${primary.device_name} (${primary.access === "own" ? "own" : "public"}), offset ${primary.time_offset_hours} h, valid data ${pct(health?.pct ?? null, 1)}`])
  }
  if (result?.group_correction) {
    summary.push(["Group correction", `corrected = (raw - ${fmt(result.group_correction.a)}) / ${fmt(result.group_correction.b, 3)}`])
  }
  table(["", ""], summary)

  heading("Devices")
  table(
    ["Device", "Verdict", "Complete", "S1 vs S2 r", "R² vs others", "R² vs ref", "Slope", "Intercept", "RMSE", "Correction"],
    report.devices.map((d) => {
      const r = d.result
      return [
        d.device_name || d.device_id, verdictMeta(r?.verdict).label, pct(r?.completeness?.pct ?? null),
        fmt(r?.intra?.correlation), fmt(r?.peer?.r2), fmt(r?.reference?.r2), fmt(r?.reference?.slope),
        fmt(r?.reference?.intercept), fmt(r?.reference?.rmse),
        r?.correction ? `(raw - ${fmt(r.correction.a)}) / ${fmt(r.correction.b, 3)}` : "—",
      ]
    }),
  )

  const failing = report.devices.filter((d) => d.result && d.result.verdict !== "pass")
  if (failing.length) {
    heading("Why devices didn't pass")
    for (const d of failing) {
      const reasons = (d.result?.reasons || []).filter((r) => r.status === "fail" || r.status === "warn" || r.status === "na")
      line(`${d.device_name}: ${reasons.map((r) => `${REASON_GROUP_LABELS[r.group] || r.group}: ${r.message}`).join(" ")}`)
      for (const f of d.result?.findings || []) line(`   Likely cause (${f.confidence_percentage}%): ${causeTitleFor(f.title)}. ${f.recommended_action}`)
    }
  }

  if (result?.findings?.length) {
    heading("Findings for the whole session")
    for (const f of result.findings) line(`${causeTitleFor(f.title)} (${f.confidence_percentage}%): ${f.recommended_action}`)
  }
  if (result?.data_notes?.length) {
    heading("Notes")
    result.data_notes.forEach((n) => line(n))
  }

  heading("Targets")
  const t = report.targets
  line(`Completeness ≥ ${t.completeness_min_pct}%. Against the reference: R² ≥ ${t.reference.r2_min}, slope ${t.reference.slope_min}–${t.reference.slope_max}, ` +
    `|intercept| ≤ ${t.reference.intercept_abs_max} µg/m³, RMSE ≤ ${t.reference.rmse_max} µg/m³ or NRMSE ≤ ${t.reference.nrmse_max_pct}%. ` +
    `Between devices: SD ≤ ${t.precision.sd_max} µg/m³ or CV ≤ ${t.precision.cv_max_pct}%. Sensor 1 vs sensor 2: r ≥ ${t.intra_sensor.r_min}, ` +
    `relative error ≤ ${t.intra_sensor.relative_error_max}. Following the US EPA PM2.5 sensor performance targets.`)
  return pdf
}
