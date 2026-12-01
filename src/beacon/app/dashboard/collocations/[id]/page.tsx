"use client"

import React from "react"
import { useParams } from "next/navigation"
import { Skeleton } from "@/components/ui/skeleton"
import { SessionDetailView } from "@/components/collocation/SessionDetailView"
import { useGroup } from "@/lib/group-context"

export default function CollocationSessionPage() {
  const params = useParams<{ id: string }>()
  const { activeGroup, loading } = useGroup()
  if (loading || !activeGroup || !params?.id) {
    return <div className="p-6 max-w-7xl mx-auto space-y-3"><Skeleton className="h-10 w-80" /><Skeleton className="h-96 w-full" /></div>
  }
  return <SessionDetailView group={activeGroup} id={params.id} />
}
