"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { collocationService } from "@/services/collocation.service"
import type { Averaging, SessionCreateInput, SessionStatus, SessionUpdateInput } from "@/types/collocation.types"

const root = (group: string) => ["collocation", group] as const

export const collocationKeys = {
  all: root,
  list: (group: string, params: object) => [...root(group), "list", params] as const,
  session: (group: string, id: string) => [...root(group), "session", id] as const,
  series: (group: string, id: string, params: object) => [...root(group), "series", id, params] as const,
  diagnosis: (group: string, id: string) => [...root(group), "diagnosis", id] as const,
  candidates: (group: string, params: object) => [...root(group), "candidates", params] as const,
  references: (group: string, params: object) => [...root(group), "references", params] as const,
  defaults: (group: string) => [...root(group), "defaults"] as const,
}

export function useCollocationSessions(group: string, params: { status?: SessionStatus[]; search?: string; skip?: number; limit?: number }) {
  return useQuery({
    queryKey: collocationKeys.list(group, params),
    queryFn: () => collocationService.listSessions(group, params),
    enabled: Boolean(group),
    placeholderData: keepPreviousData,
  })
}

/** A session; while its results are being worked out it is re-read every 15 seconds. */
export function useCollocationSession(group: string, id: string | undefined) {
  return useQuery({
    queryKey: collocationKeys.session(group, id || ""),
    queryFn: () => collocationService.getSession(group, id as string),
    enabled: Boolean(group && id),
    refetchInterval: (q) => (q.state.data?.refresh?.state === "running" ? 15_000 : false),
  })
}

export function useCollocationSeries(group: string, id: string | undefined, params: { averaging: Averaging; device_ids?: string[]; fields?: string[]; max_devices?: number }, enabled = true) {
  return useQuery({
    queryKey: collocationKeys.series(group, id || "", params),
    queryFn: () => collocationService.getSeries(group, id as string, params),
    enabled: Boolean(group && id) && enabled,
    placeholderData: keepPreviousData,
  })
}

export function useCollocationDiagnosis(group: string, id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: collocationKeys.diagnosis(group, id || ""),
    queryFn: () => collocationService.getDiagnosis(group, id as string),
    enabled: Boolean(group && id) && enabled,
  })
}

export function useCollocationCandidates(group: string, params: { search?: string; network?: string; session_id?: string; skip?: number; limit?: number }, enabled = true) {
  return useQuery({
    queryKey: collocationKeys.candidates(group, params),
    queryFn: () => collocationService.getCandidates(group, params),
    enabled: Boolean(group) && enabled,
    placeholderData: keepPreviousData,
  })
}

export function useReferenceMonitors(group: string, params: { site_id?: string; latitude?: number; longitude?: number; device_ids?: string[]; radius_km?: number; search?: string }, enabled = true) {
  return useQuery({
    queryKey: collocationKeys.references(group, params),
    queryFn: () => collocationService.getReferenceMonitors(group, params),
    enabled: Boolean(group) && enabled,
  })
}

export function useTargetDefaults(group: string) {
  return useQuery({
    queryKey: collocationKeys.defaults(group),
    queryFn: () => collocationService.getTargetDefaults(group),
    enabled: Boolean(group),
    staleTime: 60 * 60 * 1000,
  })
}

/** Mutations on sessions; each refreshes the session and the lists afterwards. */
export function useCollocationActions(group: string) {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: collocationKeys.all(group) })
  return {
    create: useMutation({
      mutationFn: (input: SessionCreateInput) => collocationService.createSession(group, input),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: SessionUpdateInput }) => collocationService.updateSession(group, id, input),
      onSuccess: invalidate,
    }),
    start: useMutation({
      mutationFn: ({ id, skipBusy }: { id: string; skipBusy?: boolean }) => collocationService.startSession(group, id, skipBusy),
      onSuccess: invalidate,
    }),
    complete: useMutation({ mutationFn: (id: string) => collocationService.completeSession(group, id), onSuccess: invalidate }),
    cancel: useMutation({ mutationFn: (id: string) => collocationService.cancelSession(group, id), onSuccess: invalidate }),
    remove: useMutation({ mutationFn: (id: string) => collocationService.deleteSession(group, id), onSuccess: invalidate }),
    refresh: useMutation({ mutationFn: (id: string) => collocationService.refreshSession(group, id), onSuccess: invalidate }),
  }
}
