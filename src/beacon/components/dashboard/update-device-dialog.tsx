"use client"

import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { AlertTriangle, ExternalLink, RefreshCw } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/hooks/use-toast"
import { APP_LINKS, inApp } from "@/lib/app-links"
import { trackEvent } from "@/lib/analytics"
import { useGroup } from "@/lib/group-context"
import {
  firmwareErrorMessage,
  listFirmwareOptions,
  setTargetFirmware,
  type FirmwareOption,
} from "@/services/device-firmware.service"

// Device interface - supports both UIDevice and DeviceDetail types
export interface UpdateableDevice {
  /** Registry id; beacon-api also accepts the device name, but the link to Vertex needs the id */
  device_id: string
  device_name: string
  network_id?: string | null
  current_firmware?: string | null
  target_firmware?: string | null
  firmware_download_state?: string | null
}

interface UpdateDeviceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  device: UpdateableDevice | null
  onUpdateSuccess?: () => void
}

const TYPE_PRIORITY: Record<string, number> = { stable: 1, beta: 2, legacy: 3, deprecated: 4 }

const TYPE_BADGE: Record<string, string> = {
  stable: "bg-green-100 text-green-800 hover:bg-green-100",
  beta: "bg-blue-100 text-blue-800 hover:bg-blue-100",
  deprecated: "bg-red-100 text-red-800 hover:bg-red-100",
  legacy: "bg-gray-100 text-gray-800 hover:bg-gray-100",
}

/** Stable first, then beta, legacy and deprecated; newest first within each. */
export function sortFirmwareOptions<T extends FirmwareOption>(versions: T[]): T[] {
  const priority = (type?: string | null) => TYPE_PRIORITY[type?.toLowerCase() ?? ""] ?? 5
  const time = (fw: FirmwareOption) => new Date(fw.created_at || 0).getTime()
  return [...versions].sort(
    (a, b) => priority(a.firmware_type) - priority(b.firmware_type) || time(b) - time(a)
  )
}

/** Query for every firmware version; shared with the firmware devices page. */
export const FIRMWARE_OPTIONS_QUERY = {
  queryKey: ["firmwares", "options"] as const,
  queryFn: listFirmwareOptions,
  staleTime: 60_000,
  retry: 1,
}

/** Badge colours for a firmware type, for pickers that list versions. */
export function firmwareTypeBadgeClass(type?: string | null): string | undefined {
  return TYPE_BADGE[type?.toLowerCase() ?? ""]
}

const errorMessage = firmwareErrorMessage

export default function UpdateDeviceDialog({
  open,
  onOpenChange,
  device,
  onUpdateSuccess,
}: UpdateDeviceDialogProps) {
  const { toast } = useToast()
  const { activeGroup, isActiveGroupAdmin } = useGroup()
  const [selectedVersion, setSelectedVersion] = useState("")
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open) setSelectedVersion("")
  }, [open])

  // Same request as the Firmware page; uploads there refresh this list (["firmwares"] prefix).
  const firmwareQuery = useQuery({ ...FIRMWARE_OPTIONS_QUERY, enabled: open })

  const versions = useMemo(() => sortFirmwareOptions(firmwareQuery.data ?? []), [firmwareQuery.data])

  const currentFirmware = device?.current_firmware || null
  const targetFirmware = device?.target_firmware || null
  const deviceManagementName = APP_LINKS.deviceManagementName
  // Vertex changes a device's network from its Devices list (Bulk Edit Devices), not from the device's own page.
  const changeNetworkUrl = device ? APP_LINKS.deviceManagementOrgDevices : ""
  // The API refuses changes from anyone else; hide the controls rather than let them fail.
  const canChange = Boolean(activeGroup) && isActiveGroupAdmin

  const saveTarget = async (version: string | null) => {
    if (!device || !activeGroup) return
    setIsSaving(true)
    try {
      await setTargetFirmware(activeGroup, device.device_id, version)
      trackEvent("device_target_firmware_set", { cleared: version === null })
      toast({
        title: version ? "Target firmware set" : "Target firmware cleared",
        description: version
          ? `${device.device_name} will install ${version} the next time it checks in.`
          : `${device.device_name} has no firmware update waiting.`,
      })
      onOpenChange(false)
      onUpdateSuccess?.()
    } catch (error) {
      toast({
        title: "Couldn't update the device",
        description: errorMessage(error, "Something went wrong while saving. Try again."),
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const loadingVersions = firmwareQuery.isLoading
  const placeholder = loadingVersions
    ? "Loading firmware versions..."
    : versions.length
      ? "Select a firmware version"
      : "No firmware has been uploaded yet"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Update firmware</DialogTitle>
          <DialogDescription>
            {device && (
              <>
                Choose the firmware <span className="font-semibold">{device.device_name}</span> should install next.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="grid grid-cols-2 gap-4 rounded-lg border bg-gray-50 p-3">
            <div>
              <p className="text-xs text-muted-foreground">Installed</p>
              <p className="font-mono text-sm font-medium">{currentFirmware || "Unknown"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Waiting to install</p>
              <div className="flex items-center gap-2">
                <p className="font-mono text-sm font-medium">{targetFirmware || "Nothing"}</p>
                {targetFirmware && canChange && (
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() => saveTarget(null)}
                    disabled={isSaving}
                  >
                    Cancel update
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="target-firmware">New target firmware</Label>
            {firmwareQuery.isError ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="flex-1">
                  Couldn&apos;t load firmware versions.{" "}
                  {errorMessage(firmwareQuery.error, "Try again in a moment.")}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 bg-white"
                  onClick={() => firmwareQuery.refetch()}
                  disabled={firmwareQuery.isFetching}
                >
                  {firmwareQuery.isFetching ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : "Retry"}
                </Button>
              </div>
            ) : (
              <Select
                value={selectedVersion}
                onValueChange={setSelectedVersion}
                disabled={!canChange || loadingVersions || versions.length === 0 || isSaving}
              >
                <SelectTrigger id="target-firmware">
                  <SelectValue placeholder={placeholder} />
                </SelectTrigger>
                <SelectContent>
                  {versions.map((firmware) => {
                    const type = firmware.firmware_type?.toLowerCase() ?? ""
                    return (
                      <SelectItem key={firmware.id} value={firmware.firmware_version}>
                        <div className="flex w-full items-center gap-2">
                          <span>{firmware.firmware_version}</span>
                          {firmwareTypeBadgeClass(type) && (
                            <Badge className={`ml-1 capitalize ${firmwareTypeBadgeClass(type)}`}>{type}</Badge>
                          )}
                          {firmware.firmware_version === currentFirmware && (
                            <span className="text-xs text-muted-foreground">installed</span>
                          )}
                        </div>
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            )}
            <p className="text-xs text-muted-foreground">
              {canChange
                ? "The device downloads and installs it the next time it checks in."
                : "Only this organisation's admins and device maintainers can change a device's firmware."}
            </p>
          </div>

          <div className="border-t pt-4">
            <p className="text-xs text-muted-foreground">Network</p>
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-sm font-medium">{device?.network_id || "Not set"}</p>
              {changeNetworkUrl && (
                <a
                  href={changeNetworkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline"
                  onClick={() => trackEvent("device_network_change_opened", { destination: APP_LINKS.deviceManagementKey })}
                >
                  {inApp("Open Devices", deviceManagementName)}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Beacon copies the network from {deviceManagementName || "the device registry"} each time it syncs
              devices, so change it there: in Devices, select this device, then Bulk Edit Devices and Network.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            Close
          </Button>
          {canChange && (
            <Button
              onClick={() => saveTarget(selectedVersion)}
              disabled={isSaving || !selectedVersion || selectedVersion === targetFirmware}
            >
              {isSaving ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Set target firmware"
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
