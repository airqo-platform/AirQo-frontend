"use client"

import React from "react"
import { cn } from "@/lib/utils"
import { REASON_TONE, STATUS_META, TONE_CLASSES, VERDICT_META, verdictMeta, type Tone } from "@/lib/collocation"
import type { ReasonStatus, SessionStatus, Verdict, VerdictCounts as Counts } from "@/types/collocation.types"

export function ToneBadge({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONE_CLASSES[tone], className)}>
      {children}
    </span>
  )
}

export function VerdictBadge({ verdict, provisional, className }: { verdict: Verdict | null | undefined; provisional?: boolean; className?: string }) {
  const meta = verdictMeta(verdict)
  return (
    <ToneBadge tone={meta.tone} className={className}>
      {meta.label}
      {provisional && verdict ? <span className="font-normal opacity-75">· provisional</span> : null}
    </ToneBadge>
  )
}

export function StatusBadge({ status }: { status: SessionStatus }) {
  const meta = STATUS_META[status]
  return <ToneBadge tone={meta.tone}>{meta.label}</ToneBadge>
}

export function ReasonDot({ status }: { status: ReasonStatus }) {
  const tone = REASON_TONE[status]
  const color = { good: "bg-emerald-500", warn: "bg-amber-500", bad: "bg-red-500", muted: "bg-muted-foreground/40", info: "bg-sky-500" }[tone]
  return <span aria-hidden className={cn("mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full", color)} />
}

/** "3 pass · 1 fail" with coloured counts, skipping zeros. */
export function VerdictCounts({ counts }: { counts: Counts }) {
  const parts = (Object.keys(VERDICT_META) as Verdict[]).filter((v) => counts[v] > 0)
  if (!parts.length) return <span className="text-xs text-muted-foreground">No results yet</span>
  return (
    <span className="flex flex-wrap gap-1">
      {parts.map((v) => (
        <ToneBadge key={v} tone={VERDICT_META[v].tone}>
          {counts[v]} {VERDICT_META[v].label.toLowerCase()}
        </ToneBadge>
      ))}
    </span>
  )
}
