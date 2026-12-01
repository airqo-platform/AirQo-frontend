"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AqArrowLeft, AqCalendar, AqRefreshCw01, AqUsers01 } from "@airqo/icons-react"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { StatusBadge, VerdictBadge } from "@/components/collocation/CollocationBadges"
import { AgreementTab, DiagnosisTab, ReportTab } from "@/components/collocation/SessionAnalysisTabs"
import { DevicesTab } from "@/components/collocation/SessionDevicesTab"
import { OverviewTab, type SessionTab } from "@/components/collocation/SessionOverviewTab"
import { toast } from "@/hooks/use-toast"
import { useCollocationActions, useCollocationSession } from "@/hooks/use-collocation"
import { distanceLabel, fromLocalInputValue, sessionPeriod, sessionWhy, toLocalInputValue } from "@/lib/collocation"
import { ROUTES } from "@/lib/navigation"
import { cn } from "@/lib/utils"
import { CollocationApiError } from "@/services/collocation.service"
import type { SessionDetail } from "@/types/collocation.types"

export function SessionDetailView({ group, id }: { group: string; id: string }) {
  const { data: session, isLoading, error } = useCollocationSession(group, id)
  const [tab, setTab] = useState<SessionTab>("overview")

  if (isLoading) {
    return <div className="p-6 max-w-7xl mx-auto space-y-4"><Skeleton className="h-10 w-80" /><Skeleton className="h-28 w-full" /><Skeleton className="h-96 w-full" /></div>
  }
  if (error || !session) {
    return (
      <div className="p-6 max-w-3xl mx-auto text-center space-y-3">
        <p className="font-medium">{error instanceof CollocationApiError && error.status === 404 ? "This session doesn't exist or belongs to another organisation." : (error as Error)?.message || "Couldn't load the session."}</p>
        <Button asChild variant="outline"><Link href={ROUTES.COLLOCATIONS}>Back to collocation</Link></Button>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-7xl mx-auto pb-16">
      <SessionHeader group={group} session={session} tab={tab} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as SessionTab)}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="devices">Devices ({session.devices.length})</TabsTrigger>
          <TabsTrigger value="agreement">Agreement</TabsTrigger>
          <TabsTrigger value="diagnosis">Diagnosis</TabsTrigger>
          <TabsTrigger value="report">Report</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-4"><OverviewTab session={session} onOpenTab={setTab} /></TabsContent>
        <TabsContent value="devices" className="mt-4"><DevicesTab group={group} session={session} /></TabsContent>
        <TabsContent value="agreement" className="mt-4">{tab === "agreement" && <AgreementTab group={group} session={session} />}</TabsContent>
        <TabsContent value="diagnosis" className="mt-4">{tab === "diagnosis" && <DiagnosisTab group={group} session={session} />}</TabsContent>
        <TabsContent value="report" className="mt-4">{tab === "report" && <ReportTab group={group} session={session} />}</TabsContent>
      </Tabs>
    </div>
  )
}

// ── Header and actions ───────────────────────────────────────────────────────

function SessionHeader({ group, session, tab }: { group: string; session: SessionDetail; tab: SessionTab }) {
  const router = useRouter()
  const actions = useCollocationActions(group)
  const [confirm, setConfirm] = useState<null | "complete" | "cancel" | "delete">(null)
  const [editing, setEditing] = useState(false)
  const canManage = session.permissions.can_manage
  const primary = session.references.find((r) => r.is_primary) || session.references[0]
  const refreshing = session.refresh.state === "running"
  const why = sessionWhy(session)
  const result = session.result
  const n = session.devices.length

  const run = async (label: string, fn: () => Promise<unknown>, after?: () => void) => {
    try {
      await fn()
      toast({ title: label })
      after?.()
    } catch (error) {
      const e = error as CollocationApiError
      if (e.status === 429 && e.retryAfter) {
        toast({ title: "Refreshed recently", description: `Try again in ${Math.ceil(e.retryAfter / 60)} min.` })
        return
      }
      toast({ title: "That didn't work", description: e.message, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-3">
      <Link href={ROUTES.COLLOCATIONS} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <AqArrowLeft className="h-4 w-4" /> Collocation
      </Link>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{session.name}</h1>
            <StatusBadge status={session.status} />
            <VerdictBadge verdict={session.session_verdict} provisional={session.provisional && session.status === "running"} />
          </div>
          {tab !== "overview" && why ? (
            <p className="max-w-3xl text-sm text-muted-foreground">{why.headline}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <AqCalendar aria-hidden className="h-4 w-4" />
                {sessionPeriod(session.start_at, session.end_at, session.ended_at)}{session.elapsed_hours ? ` · ${session.elapsed_hours} hours` : ""}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <AqUsers01 aria-hidden className="h-4 w-4" />
                {n} device{n === 1 ? "" : "s"}, {session.same_location ? (session.location?.label || session.location?.name ? `together at ${session.location.label || session.location.name}` : "marked as together") : "in different places"}
              </span>
              <span>{primary ? `Reference: ${primary.device_name} (${primary.access === "own" ? "yours" : "public"}, ${distanceLabel(primary.distance_m)})` : "No reference monitor"}</span>
              <span>
                {result?.computed_at ? `${result.is_final ? "Final" : "Provisional"} results, worked out ${new Date(result.computed_at).toLocaleString()}` : "No results yet"}
                {refreshing && " · updating…"}
              </span>
            </div>
          )}
          {session.refresh.state === "failed" && <p className="text-xs text-red-700 dark:text-red-400">The last update failed: {session.refresh.error}</p>}
          {session.notes && <p className="max-w-3xl text-sm text-foreground/80">{session.notes}</p>}
        </div>
        <div className="flex flex-wrap gap-2 lg:shrink-0">
          {(session.status === "running" || session.status === "completed") && (
            <Button variant="outline" size="sm" disabled={actions.refresh.isPending || refreshing} onClick={() => run("Refreshing results", () => actions.refresh.mutateAsync(session.id))}>
              <AqRefreshCw01 className={cn("mr-1.5 h-4 w-4", (actions.refresh.isPending || refreshing) && "animate-spin")} /> Refresh
            </Button>
          )}
          {canManage && (
            <>
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edit</Button>
              {session.status === "draft" && (
                <Button size="sm" disabled={actions.start.isPending} onClick={() => run("Collocation started", () => actions.start.mutateAsync({ id: session.id }))}>Start</Button>
              )}
              {session.status === "running" && <Button size="sm" onClick={() => setConfirm("complete")}>Complete</Button>}
              {(session.status === "draft" || session.status === "running") && (
                <Button variant="outline" size="sm" onClick={() => setConfirm("cancel")}>Cancel session</Button>
              )}
              <Button variant="ghost" size="sm" className="text-red-700 hover:text-red-800 dark:text-red-400" onClick={() => setConfirm("delete")}>Delete</Button>
            </>
          )}
        </div>
      </div>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "complete" ? "Complete this collocation?" : confirm === "cancel" ? "Cancel this collocation?" : "Delete this collocation?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "complete" && "The final results are worked out with the targets in force now, which are then fixed. The devices are freed for other sessions."}
              {confirm === "cancel" && "The session stops without a final verdict and the devices are freed. Its results so far stay visible."}
              {confirm === "delete" && "The session disappears from the list and its devices are freed. Its data is removed after 30 days."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className={confirm === "delete" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
              onClick={() => {
                const action = confirm
                setConfirm(null)
                if (action === "complete") run("Collocation completed", () => actions.complete.mutateAsync(session.id))
                if (action === "cancel") run("Collocation cancelled", () => actions.cancel.mutateAsync(session.id))
                if (action === "delete") run("Collocation deleted", () => actions.remove.mutateAsync(session.id), () => router.push(ROUTES.COLLOCATIONS))
              }}
            >
              {confirm === "complete" ? "Complete" : confirm === "cancel" ? "Cancel session" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {editing && <EditDialog group={group} session={session} onClose={() => setEditing(false)} />}
    </div>
  )
}

function EditDialog({ group, session, onClose }: { group: string; session: SessionDetail; onClose: () => void }) {
  const { update } = useCollocationActions(group)
  const finished = session.status === "completed" || session.status === "cancelled"
  const [name, setName] = useState(session.name)
  const [notes, setNotes] = useState(session.notes || "")
  // The end on the viewer's clock; it's sent only when changed, so saving a rename keeps the exact instant.
  const initialEnd = toLocalInputValue(session.end_at)
  const [endAt, setEndAt] = useState(initialEnd)
  const save = async () => {
    const end = endAt === initialEnd ? {} : endAt ? { end_at: fromLocalInputValue(endAt) } : session.end_at ? { clear_end_at: true } : {}
    try {
      await update.mutateAsync({ id: session.id, input: finished ? { name, notes } : { name, notes, ...end } })
      toast({ title: "Saved" })
      onClose()
    } catch (error) {
      toast({ title: "Couldn't save", description: (error as Error).message, variant: "destructive" })
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit session</DialogTitle>
          <DialogDescription>{finished ? "A finished session can only be renamed or have its notes changed." : "Changes are applied at the next update of the results."}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="edit-name">Name</Label><Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="edit-notes">Notes</Label><Textarea id="edit-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          {!finished && (
            <div className="space-y-1.5">
              <Label htmlFor="edit-end">End (empty: open)</Label>
              <Input id="edit-end" type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={!name.trim() || update.isPending} onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
