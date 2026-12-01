"use client"

import React from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { NewSessionWizard } from "@/components/collocation/NewSessionWizard"
import { useGroup } from "@/lib/group-context"

export default function NewCollocationPage() {
  const { activeGroup, loading } = useGroup()
  if (loading || !activeGroup) {
    return <div className="p-6 max-w-4xl mx-auto space-y-3"><Skeleton className="h-8 w-64" /><Skeleton className="h-96 w-full" /></div>
  }
  // Keyed by organisation: switching organisations starts a clean draft rather than carrying devices across.
  return <NewSessionWizard key={activeGroup} group={activeGroup} />
}
