"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AqBeaker02, AqPlus } from "@airqo/icons-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatusBadge, ToneBadge, VerdictBadge, VerdictCounts } from "@/components/collocation/CollocationBadges"
import { useCollocationSessions } from "@/hooks/use-collocation"
import { useNavigationAccess } from "@/hooks/use-navigation-access"
import { distanceLabel, sessionPeriod } from "@/lib/collocation"
import { useGroup } from "@/lib/group-context"
import { ROUTES } from "@/lib/navigation"
import { cn } from "@/lib/utils"
import type { SessionStatus } from "@/types/collocation.types"

const TABS: { id: string; label: string; statuses: SessionStatus[] }[] = [
  { id: "running", label: "Running", statuses: ["running"] },
  { id: "draft", label: "Drafts", statuses: ["draft"] },
  { id: "completed", label: "Completed", statuses: ["completed"] },
  { id: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
  { id: "all", label: "All", statuses: [] },
]
const PAGE_SIZE = 20

export default function CollocationsPage() {
  const router = useRouter()
  const { activeGroup } = useGroup()
  const access = useNavigationAccess()
  const [tab, setTab] = useState("running")
  const [search, setSearch] = useState("")
  // The page belongs to the organisation it was chosen in, so switching organisations starts at the first page.
  const [paging, setPaging] = useState({ group: activeGroup, page: 0 })
  const page = paging.group === activeGroup ? paging.page : 0
  const setPage = (next: number) => setPaging({ group: activeGroup, page: next })
  const statuses = TABS.find((t) => t.id === tab)?.statuses ?? []
  const { data, isLoading, error } = useCollocationSessions(activeGroup || "", {
    status: statuses.length ? statuses : undefined, search: search || undefined, skip: page * PAGE_SIZE, limit: PAGE_SIZE,
  })
  const sessions = data?.sessions ?? []
  const total = data?.meta.total ?? 0

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-7xl mx-auto pb-16">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Collocation</h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Run your devices side by side for a while, optionally beside a reference monitor, and see whether each one
            agrees with the others and with the reference.
          </p>
        </div>
        {access.canManageCollocations && (
          <Button asChild>
            <Link href={ROUTES.COLLOCATIONS_NEW}>
              <AqPlus className="mr-2 h-4 w-4" /> New collocation
            </Link>
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label="Session status" className="inline-flex rounded-lg border bg-muted/40 p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => { setTab(t.id); setPage(0) }}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                tab === t.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Input
          type="search"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0) }}
          placeholder="Search sessions"
          className="md:w-72"
          aria-label="Search sessions"
        />
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-destructive">{(error as Error).message}</div>
        ) : sessions.length === 0 ? (
          <EmptyState canManage={access.canManageCollocations} searching={Boolean(search)} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Session</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden xl:table-cell">Period</TableHead>
                <TableHead className="text-right">Devices</TableHead>
                <TableHead className="hidden xl:table-cell">Reference</TableHead>
                <TableHead>Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((s) => (
                <TableRow key={s.id} className="cursor-pointer" onClick={() => router.push(`${ROUTES.COLLOCATIONS}/${s.id}`)}>
                  <TableCell className="min-w-[11rem]">
                    <Link href={`${ROUTES.COLLOCATIONS}/${s.id}`} className="font-medium text-foreground hover:underline" onClick={(e) => e.stopPropagation()}>
                      {s.name}
                    </Link>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {s.same_location ? (s.location?.label || s.location?.name || "Same location") : "Devices in different places"}
                      {s.source === "inlab_batch" ? " · moved from an in-lab batch" : ""}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground xl:hidden">{sessionPeriod(s.start_at, s.end_at, s.ended_at)}</div>
                  </TableCell>
                  <TableCell><StatusBadge status={s.status} /></TableCell>
                  <TableCell className="hidden xl:table-cell text-sm text-muted-foreground whitespace-nowrap">
                    {sessionPeriod(s.start_at, s.end_at, s.ended_at)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.device_count}</TableCell>
                  <TableCell className="hidden xl:table-cell text-sm">
                    {s.reference ? (
                      <div>
                        <div className="font-medium">{s.reference.device_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {s.reference.access === "own" ? "Yours" : "Public"} · {distanceLabel(s.reference.distance_m)}
                        </div>
                      </div>
                    ) : <span className="text-muted-foreground">None</span>}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <VerdictBadge verdict={s.session_verdict} provisional={s.provisional && s.status === "running"} />
                      <VerdictCounts counts={s.verdict_counts} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{page * PAGE_SIZE + 1}–{Math.min(total, (page + 1) * PAGE_SIZE)} of {total}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button variant="outline" size="sm" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function EmptyState({ canManage, searching }: { canManage: boolean; searching: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="rounded-full bg-primary/10 p-3 text-primary"><AqBeaker02 className="h-6 w-6" /></span>
      <div className="space-y-1">
        <p className="font-medium text-foreground">{searching ? "No sessions match your search" : "No collocation sessions here yet"}</p>
        <p className="text-sm text-muted-foreground max-w-md">
          A collocation session checks devices placed together: whether their two sensors agree, whether they agree with
          each other, and, beside a reference monitor, how accurate they are.
        </p>
      </div>
      {canManage && !searching && (
        <Button asChild><Link href={ROUTES.COLLOCATIONS_NEW}>Start a collocation</Link></Button>
      )}
      {!canManage && !searching && (
        <ToneBadge tone="muted">Ask an organisation admin or device maintainer to start one</ToneBadge>
      )}
    </div>
  )
}
