import type { DiagnosisResult } from "@/types/diagnostics"

// Collocation sessions: an organisation collocates some of its devices for a period, optionally
// beside reference monitors, and the Beacon API judges each device. Shapes follow
// /collocation/sessions in the Beacon API.

export type SessionStatus = "draft" | "running" | "completed" | "cancelled"
export type Verdict = "pass" | "warn" | "fail" | "insufficient_data"
export type ReasonStatus = "pass" | "warn" | "fail" | "na" | "info"
export type Averaging = "1h" | "24h"
export type SensorLayout = "dual" | "single"
export type ReferenceAccess = "own" | "public"

export interface VerdictCounts {
  pass: number
  warn: number
  fail: number
  insufficient_data: number
}

export interface SessionLocation {
  site_id: string | null
  name?: string | null
  latitude: number | null
  longitude: number | null
  label: string | null
}

export interface SessionReferenceSummary {
  device_id: string
  device_name: string | null
  access: ReferenceAccess
  distance_m: number | null
}

export interface SessionListItem {
  id: string
  name: string
  status: SessionStatus
  start_at: string | null
  end_at: string | null
  ended_at: string | null
  same_location: boolean
  location: SessionLocation | null
  device_count: number
  reference: SessionReferenceSummary | null
  session_verdict: Verdict | null
  verdict_counts: VerdictCounts
  provisional: boolean
  elapsed_hours: number
  last_computed_at: string | null
  source: "session" | "inlab_batch" | string
  created_by_name: string | null
  created_at: string | null
}

export interface Reason {
  code: string
  group: "completeness" | "intra_sensor" | "inter_device" | "reference" | "diagnosis" | "precision" | "devices" | "placement" | string
  /** The check's name, e.g. "Data completeness". Missing on results worked out before reasons had titles. */
  label?: string
  /** What the result means, e.g. "Too little data" when it fails. */
  title?: string
  /** The number against its target, e.g. "66% of hours, needs 75%". */
  short?: string
  metric: string | null
  value: number | number[] | null
  limit: number | number[] | null
  status: ReasonStatus
  message: string
}

/** Failing (or warning, or unchecked) checks grouped across devices into one cause. */
export interface WhyCause {
  key: string
  title: string
  meaning: string
  action: string
  count: number
  devices: { device_id: string; device_name: string; title?: string; short: string; message: string; codes: string[] }[]
}

/** Why the session got its verdict. */
export interface SessionWhy {
  verdict: Verdict | null
  headline: string
  causes: WhyCause[]
  warnings: WhyCause[]
  not_checked: WhyCause[]
  session_reasons: Reason[]
}

/** Where the devices are registered, when they're meant to be together. */
export interface Placement {
  apart: boolean
  max_km: number
  located: number
  devices: number
  sites: { site_id: string | null; site_name: string; latitude: number; longitude: number; devices: string[] }[]
}

export interface Completeness {
  elapsed_hours: number
  valid_hours: number
  excluded_hours: number
  pct: number | null
  valid_days?: number
}

export interface IntraSensor {
  paired_count: number
  correlation: number | null
  mean_abs_error: number | null
  p95_abs_error: number | null
  bias: number | null
  relative_error: number | null
  within_tolerance_rate: number | null
}

export interface PeerMetrics {
  n: number
  slope: number | null
  intercept: number | null
  r2: number | null
  mae: number | null
  bias: number | null
  relative_bias: number | null
  within_tolerance_rate: number | null
}

export interface ReferenceMetrics {
  averaging: Averaging
  n: number
  slope?: number | null
  intercept?: number | null
  r?: number | null
  r2?: number | null
  rmse?: number | null
  nrmse_pct?: number | null
  mae?: number | null
  bias?: number | null
  relative_bias?: number | null
  mean_reference?: number | null
}

export interface Correction {
  a: number
  b: number
  r2?: number | null
  n?: number | null
  devices?: number
  formula: string
}

export interface LagScan {
  r_by_lag: Record<string, number | null>
  best_lag: number
  best_r: number
  r_at_zero: number | null
}

export interface DeviceDiagnosisSummary {
  days_diagnosed: number
  days_excluded: number
  worst_state: string | null
  worst_score: number | null
  latest_top_diagnosis: DiagnosisResult | null
}

export interface DeviceResult {
  verdict: Verdict
  reasons: Reason[]
  completeness: Completeness | null
  intra: IntraSensor | null
  peer: PeerMetrics | null
  reference: ReferenceMetrics | null
  correction: Correction | null
  reference_lag: LagScan | null
  suspect_sensor: { sensor: 1 | 2; against: string; mae_suspect: number; mae_other: number } | null
  diagnosis: DeviceDiagnosisSummary
  findings: DiagnosisResult[]
}

/** Where a device is registered: its deployed site, or its active site link. A site can lack coordinates. */
export interface DeviceSite {
  site_id: string | null
  name: string | null
  city: string | null
  region?: string | null
  latitude: number | null
  longitude: number | null
}

export interface SessionDevice {
  device_id: string
  device_name: string | null
  category: string | null
  network_id: string | null
  sensor_layout: SensorLayout
  firmware_version: string | null
  joined_at: string | null
  left_at: string | null
  is_active: boolean
  /** Missing on API versions before sites were sent. */
  site?: DeviceSite | null
  result: DeviceResult | null
}

export interface SessionReference {
  device_id: string
  device_name: string | null
  network: string | null
  access: ReferenceAccess
  is_primary: boolean
  distance_m: number | null
  time_offset_hours: number
  eligible: boolean
}

export interface Precision {
  sd: number | null
  cv_pct: number | null
  n_points: number
  n_devices: number
  devices_required: number
  mean_level: number | null
  averaging?: Averaging
}

export interface Pairwise {
  device_ids: string[]
  r: (number | null)[][]
  n: number[][]
  truncated: boolean
}

export interface ReferenceHealth {
  device_id: string | null
  health: { elapsed_hours?: number; valid_hours?: number; pct?: number | null; status_fault_hours?: number; status_fault_rate?: number | null }
  reliable: boolean | null
  best_lag_hours: number | null
  configured_offset_hours: number | null
}

export interface SessionResult {
  verdict: Verdict | null
  is_final: boolean
  computed_at: string | null
  engine_version: string
  window: { start: string | null; end: string | null; horizon: string | null }
  precision: Precision | null
  precision_status: ReasonStatus | null
  session_reasons: Reason[]
  why?: SessionWhy | null
  placement?: Placement | null
  reference_health: ReferenceHealth | null
  group_correction: Correction | null
  median_valid_days: number | null
  pairwise: Pairwise | null
  findings: DiagnosisResult[]
  data_notes: string[]
}

export interface Targets {
  pollutant: "pm2_5"
  averaging: Averaging
  completeness_min_pct: number
  reference: { r2_min: number; slope_min: number; slope_max: number; intercept_abs_max: number; rmse_max: number; nrmse_max_pct: number }
  precision: { sd_max: number; cv_max_pct: number }
  intra_sensor: { r_min: number; relative_error_max: number; within_tolerance_min: number; tolerance_abs: number; tolerance_rel: number; min_pairs: number }
  inter_device: { r2_min: number; relative_bias_max: number }
  min_data: { valid_days: number; valid_hours: number; recommended_days: number; min_devices_for_precision: number }
  warn_margin: number
}

export interface Options {
  exclude_engine_failing_days: boolean
  sensor_split_abs: number
  sensor_split_rel: number
  stuck_hours: number
  value_min: number
  value_max: number
  reference_value_min: number
  reference_value_max: number
}

export interface SessionDetail extends SessionListItem {
  notes: string | null
  timezone: string
  targets: Targets
  options: Options
  permissions: { can_manage: boolean }
  refresh: { state: "idle" | "running" | "failed" | string; available_at: string | null; error: string | null }
  references: SessionReference[]
  devices: SessionDevice[]
  result: SessionResult | null
}

export interface SeriesDevice {
  device_id: string
  device_name: string
  values?: (number | null)[]
  s1?: (number | null)[]
  s2?: (number | null)[]
  flags?: number[]
}

export interface SessionSeries {
  averaging: Averaging
  timezone: string
  times: string[]
  reference: { device_id: string; values: (number | null)[] } | null
  peer_median: (number | null)[]
  devices: SeriesDevice[]
  truncated: boolean
}

export interface DiagnosisDay {
  date: string
  score: number | null
  state: string | null
  top_cause_code: string | null
  max_severity: string | null
  headline: string | null
  issue_codes: string[]
  class: "sensor_fault" | "data_loss" | "ok"
  excluded: boolean
}

export interface SessionDiagnosisDevice {
  device_id: string
  device_name: string
  verdict: Verdict | null
  diagnosis: { days?: DiagnosisDay[]; days_diagnosed?: number; days_excluded?: number; sensor_fault_days?: number; data_loss_days?: number; worst_state?: string | null; top_causes?: { cause_code: string; days: number }[] }
  findings: DiagnosisResult[]
}

export interface SessionDiagnosis {
  devices: SessionDiagnosisDevice[]
  findings: DiagnosisResult[]
  exclude_engine_failing_days: boolean
}

export interface ReferenceMonitor {
  device_id: string
  device_name: string
  network: string | null
  access: ReferenceAccess
  site: { id: string | null; name: string | null; latitude: number; longitude: number } | null
  distance_m: number | null
  default_time_offset_hours: number
  last_reading_at: string | null
  completeness_7d: number
  status_ok_rate_7d: number | null
}

export interface ReferenceMonitorList {
  origin: { latitude: number; longitude: number; source: "point" | "site" | "devices"; site_id?: string } | null
  radius_km: number
  scope?: "near" | "all"
  with_data?: boolean
  monitors: ReferenceMonitor[]
}

export interface ReferenceMonitorParams {
  latitude?: number
  longitude?: number
  site_id?: string
  device_ids?: string[]
  radius_km?: number
  limit?: number
  search?: string
  /** near: within radius_km of the origin; all: every one, nearest first. */
  scope?: "near" | "all"
  /** Only monitors with a plausible reading in the last 7 days. */
  with_data?: boolean
}

export interface CandidateDevice {
  device_id: string
  device_name: string
  category: string | null
  network_id: string | null
  sensor_layout: SensorLayout
  site: { id: string | null; name: string | null; latitude: number; longitude: number } | null
  busy: { session_id: string; session_name: string } | { other_organisation: true } | null
}

export interface ListMeta {
  total: number
  skip: number
  limit: number
}

export interface SessionCreateInput {
  name: string
  notes?: string | null
  start_now: boolean
  start_at?: string | null
  end_at?: string | null
  device_ids: string[]
  all_devices: boolean
  device_filter?: { network?: string | null; category?: string | null; cohort_id?: string | null } | null
  skip_busy?: boolean
  same_location: boolean
  location?: { site_id?: string | null; latitude?: number | null; longitude?: number | null; label?: string | null } | null
  reference_device_ids: string[]
  primary_reference_id?: string | null
  reference_time_offsets?: Record<string, number>
  targets?: Partial<Record<keyof Targets, unknown>>
  options?: Partial<Options>
  timezone?: string | null
}

export interface SessionUpdateInput {
  name?: string
  notes?: string | null
  start_at?: string | null
  end_at?: string | null
  clear_end_at?: boolean
  same_location?: boolean
  location?: SessionCreateInput["location"]
  add_device_ids?: string[]
  remove_device_ids?: string[]
  remove_reason?: string | null
  skip_busy?: boolean
  reference_device_ids?: string[]
  primary_reference_id?: string | null
  reference_time_offsets?: Record<string, number>
  targets?: Record<string, unknown>
  options?: Record<string, unknown>
  timezone?: string | null
}
