"use client"

import React from "react"
import { AqAlertCircle, AqAlertTriangle, AqCheckCircle, AqXCircle } from "@airqo/icons-react"
import { causeTitle, humanizeAction } from "@/lib/device-diagnosis"
import type { GaugeSpec } from "@/lib/collocation"
import { cn } from "@/lib/utils"
import type { ReasonStatus, Verdict } from "@/types/collocation.types"
import type { DiagnosisResult } from "@/types/diagnostics"

// Small pieces shared by the session's Overview and Devices tabs.

export const STATUS_TEXT: Record<ReasonStatus, string> = {
  fail: "text-red-700 dark:text-red-400",
  warn: "text-amber-800 dark:text-amber-400",
  pass: "text-green-700 dark:text-green-400",
  na: "text-muted-foreground",
  info: "text-sky-700 dark:text-sky-400",
}

export const STATUS_CELL: Partial<Record<ReasonStatus, string>> = {
  fail: "bg-red-50 dark:bg-red-950/30",
  warn: "bg-amber-50 dark:bg-amber-950/30",
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  pass: "text-green-700 dark:text-green-400",
  warn: "text-amber-800 dark:text-amber-400",
  fail: "text-red-700 dark:text-red-400",
  insufficient_data: "text-muted-foreground",
}

export const VERDICT_FILL: Record<Verdict, string> = {
  pass: "bg-green-500",
  warn: "bg-orange-500",
  fail: "bg-red-500",
  insufficient_data: "bg-slate-300 dark:bg-slate-600",
}

export const STATUS_WORD: Record<ReasonStatus, string> = {
  fail: "Fails", warn: "Close to the limit", pass: "Passes", na: "Couldn't be checked", info: "For information",
}

export function StatusIcon({ status, className }: { status: ReasonStatus | null; className?: string }) {
  if (!status) return null
  const Icon = status === "fail" ? AqXCircle : status === "pass" ? AqCheckCircle : status === "warn" ? AqAlertTriangle : AqAlertCircle
  return (
    <span role="img" aria-label={STATUS_WORD[status]} className={cn("inline-flex shrink-0", STATUS_TEXT[status])}>
      <Icon className={cn("h-4 w-4", className)} />
    </span>
  )
}

/** A value against its target: a fill with a target tick, or a band with a dot. */
export function CheckGauge({ spec, status, className }: { spec: GaugeSpec | null; status: ReasonStatus | null; className?: string }) {
  if (!spec) return null
  const fill = status === "fail" ? "bg-red-500" : status === "warn" ? "bg-orange-500" : "bg-green-500"
  const track = status === "fail" ? "bg-red-200 dark:bg-red-900/60" : status === "warn" ? "bg-amber-200 dark:bg-amber-900/60" : "bg-muted"
  return (
    <div aria-hidden className={cn("relative h-1.5 rounded-full", track, className)}>
      {spec.band && (
        <div className="absolute inset-y-0 bg-green-100 dark:bg-green-900/50" style={{ left: `${spec.band[0]}%`, width: `${spec.band[1] - spec.band[0]}%` }} />
      )}
      {spec.fill !== undefined && (
        <div className={cn("absolute inset-y-0 left-0 rounded-full", fill)} style={{ width: `${Math.max(spec.fill, 1)}%` }} />
      )}
      {spec.tick !== undefined && (
        <div className="absolute -top-[3px] h-3 w-0.5 -translate-x-1/2 rounded-sm bg-foreground" style={{ left: `${spec.tick}%` }} />
      )}
      {spec.dot !== undefined && (
        <div className={cn("absolute -top-[2px] h-2.5 w-2.5 -translate-x-1/2 rounded-full ring-2 ring-card", fill)} style={{ left: `${spec.dot}%` }} />
      )}
    </div>
  )
}

/** A pill naming a failed (red) or nearly failed (amber) check, with its number. */
export function CheckChip({ status, children }: { status: ReasonStatus; children: React.ReactNode }) {
  const tone = status === "fail"
    ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
    : status === "warn"
      ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
      : "border-border bg-muted text-muted-foreground"
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium", tone)}>
      <StatusIcon status={status} className="h-3 w-3" />
      {children}
    </span>
  )
}

export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-xs font-semibold uppercase tracking-wider text-muted-foreground", className)}>{children}</p>
}

/** Evidence can run to several sentences; the first carries the number. */
const firstSentence = (text: string) => text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text

/** The likeliest cause in a few lines: its confidence, the two strongest pieces of evidence and what to do. */
export function CauseSummary({ findings }: { findings: DiagnosisResult[] }) {
  const sorted = [...findings].sort((a, b) => b.confidence_percentage - a.confidence_percentage)
  const top = sorted[0]
  if (!top) return null
  const evidence = [...(top.supporting_evidence || [])].sort((a, b) => b.contribution - a.contribution).slice(0, 2)
  return (
    <div className="space-y-2.5 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <SectionLabel>Likely cause</SectionLabel>
        <span className="text-xs text-muted-foreground tabular-nums">{Math.round(top.confidence_percentage)}% confidence</span>
      </div>
      <div className="space-y-1.5">
        <p className="font-semibold leading-snug">{causeTitle(top)}</p>
        <div aria-hidden className="h-1 w-40 rounded-full bg-muted">
          <div className="h-1 rounded-full bg-primary" style={{ width: `${top.confidence_percentage}%` }} />
        </div>
      </div>
      {evidence.length > 0 && (
        <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
          {evidence.map((e, i) => <li key={i}>{firstSentence(e.evidence)}</li>)}
        </ul>
      )}
      <p className="text-sm"><span className="text-muted-foreground">What to do: </span>{humanizeAction(top.recommended_action)}</p>
      {sorted.length > 1 && (
        <p className="border-t pt-2 text-xs text-muted-foreground">
          Also likely: {sorted.slice(1).map((f) => causeTitle(f).toLowerCase()).join("; ")}.
        </p>
      )}
    </div>
  )
}
