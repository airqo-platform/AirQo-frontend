/**
 * The firmware a device should install next ("target firmware"), for one device or many.
 * Kept apart from firmware.service.ts (the firmware library, which the exported template
 * leaves out) because the device list's Update dialog uses it.
 *
 * Writes name the organisation (`group`): the Beacon API checks the caller manages it and
 * that every device belongs to it.
 */
import axios from "@/lib/api-client"
import { config, enforceHttpsForRemote } from "@/lib/config"
import authService from "./api-service"

/** A firmware version a device can be told to install. */
export interface FirmwareOption {
  id: string
  firmware_version: string
  firmware_type?: string | null
  created_at?: string | null
}

/** A device's firmware, as the target-firmware routes return it. */
export interface DeviceFirmwareState {
  device_id: string
  device_name?: string | null
  current_firmware?: string | null
  previous_firmware?: string | null
  /** Version the device installs on its next check-in */
  target_firmware?: string | null
  firmware_download_state?: string | null
}

export interface BulkFirmwareResult {
  updated: number
  message: string
  data: DeviceFirmwareState[]
}

/** The most devices one bulk request may change; the API refuses more. */
export const MAX_BULK_FIRMWARE_DEVICES = 500

/**
 * Where a device stands with one firmware version:
 * installed - runs it, nothing else waiting; pending - told to install it, doesn't run it yet;
 * moving - runs it but has been told to install another version; other - neither.
 */
export type FirmwareDeviceState = "installed" | "pending" | "moving" | "other"

/** Which devices of a firmware to list: those that run it, wait for it, or either. */
export type FirmwareDeviceFilter = "all" | "installed" | "pending"

/** As FirmwareDeviceFilter, plus the organisation's other devices, to give the firmware to. */
export type FirmwareDeviceListState = FirmwareDeviceFilter | "available"

export interface FirmwareDevice extends DeviceFirmwareState {
  network_id?: string | null
  category?: string | null
  site_id?: string | null
  /** Deployment status from the device registry */
  status?: string | null
  firmware_state: FirmwareDeviceState
  last_seen_at?: string | null
  /** Reported since the start of yesterday (UTC) */
  is_online: boolean
}

export interface FirmwareDevicesPage {
  firmware: FirmwareOption & { description?: string | null }
  meta: {
    total: number
    skip: number
    limit: number
    counts: Record<FirmwareDeviceFilter, number>
  }
  devices: FirmwareDevice[]
}

export interface FirmwareDevicesParams {
  state?: FirmwareDeviceListState
  search?: string
  /** Comma-separated sensor manufacturers, as the device list sends them */
  network?: string
  /** Only devices whose site is in this grid, as the maintenance map filters */
  gridId?: string
  /** Only devices in this cohort */
  cohortId?: string
  skip?: number
  limit?: number
}

/** The organisation's devices that run this firmware or have been told to install it. */
export async function getFirmwareDevices(
  group: string,
  firmwareId: string,
  params: FirmwareDevicesParams = {}
): Promise<FirmwareDevicesPage> {
  const { data } = await axios.get(`${apiBase()}/firmware/${encodeURIComponent(firmwareId)}/devices`, {
    params: {
      group,
      state: params.state ?? "all",
      ...(params.search?.trim() ? { search: params.search.trim() } : {}),
      ...(params.network ? { network: params.network } : {}),
      ...(params.gridId ? { grid_id: params.gridId } : {}),
      ...(params.cohortId ? { cohort_id: params.cohortId } : {}),
      skip: params.skip ?? 0,
      limit: params.limit ?? 50,
    },
    headers: authHeaders(),
  })
  return data
}

const apiBase = () => `${enforceHttpsForRemote(config.beaconApiUrl)}${config.beaconApiPrefix}`

const authHeaders = (): Record<string, string> => {
  const token = authService.getToken()
  return token ? { Authorization: token } : {}
}

/** Every uploaded firmware version. */
export async function listFirmwareOptions(): Promise<FirmwareOption[]> {
  const { data } = await axios.get(`${apiBase()}/firmware/`, {
    params: { limit: 1000 },
    headers: authHeaders(),
  })
  return Array.isArray(data) ? data : []
}

/** Set the firmware one device installs next; `null` cancels its pending update. */
export async function setTargetFirmware(
  group: string,
  deviceId: string,
  firmwareVersion: string | null
): Promise<DeviceFirmwareState> {
  const { data } = await axios.patch(
    `${apiBase()}/devices/${encodeURIComponent(deviceId)}/firmware`,
    { target_firmware: firmwareVersion },
    { params: { group }, headers: authHeaders() }
  )
  return data?.data
}

/** The same for several devices at once: all change, or none do. */
export async function setTargetFirmwareBulk(
  group: string,
  deviceIds: string[],
  firmwareVersion: string | null
): Promise<BulkFirmwareResult> {
  const { data } = await axios.patch(
    `${apiBase()}/devices/firmware`,
    { device_ids: deviceIds, target_firmware: firmwareVersion },
    { params: { group }, headers: authHeaders() }
  )
  return { updated: data?.updated ?? 0, message: data?.message ?? "", data: data?.data ?? [] }
}

/** The API's own message where there is one, else a plain one for a failed connection. */
export function firmwareErrorMessage(error: unknown, fallback: string): string {
  const response = (error as { response?: { data?: { detail?: unknown } } })?.response
  const detail = response?.data?.detail
  if (typeof detail === "string" && detail) return detail
  if (Array.isArray(detail) && typeof detail[0]?.msg === "string") return detail[0].msg
  if (detail && typeof detail === "object") {
    const { message, not_in_organisation: notOwned, not_found: notFound } = detail as {
      message?: string
      not_in_organisation?: string[]
      not_found?: string[]
    }
    const ids = notOwned?.length ? notOwned : notFound
    if (message) return ids?.length ? `${message} (${ids.slice(0, 5).join(", ")}${ids.length > 5 ? ", ..." : ""})` : message
  }
  if (!response) return "Couldn't reach the Beacon API. Check your connection and try again."
  return fallback
}
