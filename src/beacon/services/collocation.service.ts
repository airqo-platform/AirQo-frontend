import { config } from "@/lib/config"
import { fetchWithAuth } from "@/lib/api-client"
import authService from "@/services/api-service"
import type {
  Averaging,
  CandidateDevice,
  ListMeta,
  Options,
  ReferenceMonitorList,
  ReferenceMonitorParams,
  SessionCreateInput,
  SessionDetail,
  SessionDiagnosis,
  SessionListItem,
  SessionSeries,
  SessionStatus,
  SessionUpdateInput,
  Targets,
} from "@/types/collocation.types"

// Collocation sessions live under /collocation in the Beacon API. Every call names the
// organisation (?group=), and the API confirms the caller belongs to it.
const baseUrl = () => `${config.apiUrl}${config.beaconApiPrefix}/collocation`

const headers = (): HeadersInit => {
  const h: Record<string, string> = { "Content-Type": "application/json" }
  const token = authService.getToken()
  if (token) h["Authorization"] = token
  return h
}

export interface BusyDevice {
  device_id: string
  session_id?: string
  session_name?: string
  other_organisation?: boolean
}

/** A failed collocation request, with the lists the API sends back for 409/422. */
export class CollocationApiError extends Error {
  status: number
  busy: BusyDevice[]
  notOwned: string[]
  notAvailable: string[]
  retryAfter: number | null

  constructor(message: string, status: number, detail: Record<string, unknown> = {}, retryAfter: number | null = null) {
    super(message)
    this.name = "CollocationApiError"
    this.status = status
    this.busy = Array.isArray(detail.busy) ? (detail.busy as BusyDevice[]) : []
    this.notOwned = Array.isArray(detail.not_in_organisation) ? (detail.not_in_organisation as string[]) : []
    this.notAvailable = Array.isArray(detail.not_available) ? (detail.not_available as string[]) : []
    this.retryAfter = retryAfter
  }
}

const query = (params: Record<string, string | number | boolean | null | undefined | string[]>) => {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue
    q.set(key, Array.isArray(value) ? value.join(",") : String(value))
  }
  const s = q.toString()
  return s ? `?${s}` : ""
}

/** Seconds to wait: the Retry-After header as seconds or as an HTTP date, else the body's `retry_after`. */
function retryAfterSeconds(header: string | null, fromBody: unknown, now = Date.now()): number | null {
  const value = header?.trim()
  if (value) {
    if (/^\d+$/.test(value)) return Number(value)
    const at = Date.parse(value)
    if (!Number.isNaN(at)) return Math.max(0, Math.ceil((at - now) / 1000))
  }
  return typeof fromBody === "number" && Number.isFinite(fromBody) ? fromBody : null
}

export async function parseError(res: Response, fallback: string): Promise<CollocationApiError> {
  let body: any = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  const retryAfter = retryAfterSeconds(res.headers.get("Retry-After"), body?.retry_after)
  const detail = body?.detail
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    return new CollocationApiError(String(detail.message || fallback), res.status, detail, retryAfter)
  }
  if (typeof detail === "string") return new CollocationApiError(detail, res.status, {}, retryAfter)
  if (Array.isArray(detail)) {
    const msg = detail.map((d: any) => d?.msg).filter(Boolean).join("; ")
    return new CollocationApiError(msg || fallback, res.status, {}, retryAfter)
  }
  if (typeof body?.message === "string") return new CollocationApiError(body.message, res.status, {}, retryAfter)
  return new CollocationApiError(`${fallback} (${res.status})`, res.status, {}, retryAfter)
}

async function request<T>(method: string, path: string, group: string, body?: unknown, params: Record<string, any> = {}, fallback = "Request failed"): Promise<T> {
  const res = await fetchWithAuth(`${baseUrl()}${path}${query({ ...params, group })}`, {
    method,
    headers: headers(),
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw await parseError(res, fallback)
  return (await res.json()) as T
}

export const collocationService = {
  listSessions: (group: string, params: { status?: SessionStatus[]; search?: string; skip?: number; limit?: number; legacy_batch_id?: string } = {}) =>
    request<{ sessions: SessionListItem[]; meta: ListMeta }>("GET", "/sessions", group, undefined, params, "Couldn't load collocation sessions"),

  getSession: (group: string, id: string) =>
    request<{ session: SessionDetail }>("GET", `/sessions/${encodeURIComponent(id)}`, group, undefined, {}, "Couldn't load the session").then((r) => r.session),

  createSession: (group: string, input: SessionCreateInput) =>
    request<{ session: SessionDetail }>("POST", "/sessions", group, input, {}, "Couldn't create the session").then((r) => r.session),

  updateSession: (group: string, id: string, input: SessionUpdateInput) =>
    request<{ session: SessionDetail }>("PATCH", `/sessions/${encodeURIComponent(id)}`, group, input, {}, "Couldn't save the session").then((r) => r.session),

  startSession: (group: string, id: string, skipBusy = false) =>
    request<{ session: SessionDetail }>("POST", `/sessions/${encodeURIComponent(id)}/start`, group, { skip_busy: skipBusy }, {}, "Couldn't start the session").then((r) => r.session),

  completeSession: (group: string, id: string) =>
    request<{ session: SessionDetail }>("POST", `/sessions/${encodeURIComponent(id)}/complete`, group, undefined, {}, "Couldn't complete the session").then((r) => r.session),

  cancelSession: (group: string, id: string) =>
    request<{ session: SessionDetail }>("POST", `/sessions/${encodeURIComponent(id)}/cancel`, group, undefined, {}, "Couldn't cancel the session").then((r) => r.session),

  deleteSession: (group: string, id: string) =>
    request<{ message: string }>("DELETE", `/sessions/${encodeURIComponent(id)}`, group, undefined, {}, "Couldn't delete the session"),

  refreshSession: (group: string, id: string) =>
    request<{ message: string; readings_refreshing: number }>("POST", `/sessions/${encodeURIComponent(id)}/refresh`, group, undefined, {}, "Couldn't refresh the session"),

  getSeries: (group: string, id: string, params: { averaging?: Averaging; device_ids?: string[]; fields?: string[]; max_devices?: number; start?: string; end?: string } = {}) =>
    request<{ series: SessionSeries }>("GET", `/sessions/${encodeURIComponent(id)}/series`, group, undefined, params, "Couldn't load the chart data").then((r) => r.series),

  getDiagnosis: (group: string, id: string) =>
    request<SessionDiagnosis>("GET", `/sessions/${encodeURIComponent(id)}/diagnosis`, group, undefined, {}, "Couldn't load the diagnosis"),

  getReport: (group: string, id: string) =>
    request<{ report: SessionDetail & { series_24h: SessionSeries } }>("GET", `/sessions/${encodeURIComponent(id)}/report`, group, undefined, {}, "Couldn't load the report").then((r) => r.report),

  exportUrl: (group: string, id: string) => `${baseUrl()}/sessions/${encodeURIComponent(id)}/export.csv${query({ group })}`,

  async downloadExport(group: string, id: string): Promise<Blob> {
    const res = await fetchWithAuth(this.exportUrl(group, id), { headers: headers() })
    if (!res.ok) throw await parseError(res, "Couldn't export the data")
    return res.blob()
  },

  getCandidates: (group: string, params: { search?: string; network?: string; category?: string; cohort_id?: string; session_id?: string; skip?: number; limit?: number } = {}) =>
    request<{ devices: CandidateDevice[]; meta: ListMeta }>("GET", "/sessions/candidates", group, undefined, params, "Couldn't load devices"),

  getReferenceMonitors: (group: string, params: ReferenceMonitorParams = {}) =>
    request<ReferenceMonitorList & { message: string }>("GET", "/reference-monitors", group, undefined, params, "Couldn't load reference monitors"),

  getTargetDefaults: (group: string) =>
    request<{ targets: Targets; options: Options }>("GET", "/targets/defaults", group, undefined, {}, "Couldn't load the default targets"),
}

export default collocationService
