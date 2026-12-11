"use client"

/**
 * Pick devices of the organisation that neither run this firmware nor wait for it, and tell
 * them to install it. Uses the same bulk route as the page's action bar.
 */
import { useEffect, useMemo, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { AlertTriangle, RefreshCw, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ManufacturerBadge } from "@/components/devices/manufacturer-badge"
import { ManufacturerFilter } from "@/components/devices/manufacturer-filter"
import { Input } from "@/components/ui/input"
import { Pagination } from "@/components/ui/pagination"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useToast } from "@/hooks/use-toast"
import { trackEvent } from "@/lib/analytics"
import { refreshSelection } from "@/lib/selection"
import {
  MAX_BULK_FIRMWARE_DEVICES,
  firmwareErrorMessage,
  getFirmwareDevices,
  setTargetFirmwareBulk,
  type FirmwareDevice,
} from "@/services/device-firmware.service"
import { CohortFilter, GridFilter, type LocationChoice } from "./location-filters"
import { lastSeen, useDebounced, useManufacturerFilter } from "./shared"

const PAGE_SIZE = 25

interface AddDevicesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  group: string
  firmwareId: string
  version: string
  /** Called after devices were given the firmware, with how many. */
  onAdded: (count: number) => void
}

export default function AddDevicesDialog({ open, onOpenChange, group, firmwareId, version, onAdded }: AddDevicesDialogProps) {
  const { toast } = useToast()
  const [searchInput, setSearchInput] = useState("")
  const search = useDebounced(searchInput)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Map<string, FirmwareDevice>>(new Map())
  const [isSaving, setIsSaving] = useState(false)
  const manufacturers = useManufacturerFilter(group, open)
  const [grid, setGrid] = useState<LocationChoice | null>(null)
  const [cohort, setCohort] = useState<LocationChoice | null>(null)
  const narrowed = manufacturers.selected.length > 0 || Boolean(grid) || Boolean(cohort)

  useEffect(() => setPage(1), [search, manufacturers.param, grid?.id, cohort?.id])
  useEffect(() => {
    if (!open) {
      setSearchInput("")
      setSelected(new Map())
      setPage(1)
      setGrid(null)
      setCohort(null)
    }
  }, [open])

  const query = useQuery({
    queryKey: ["firmware-devices", firmwareId, group, "available", search, manufacturers.param ?? "", grid?.id ?? "", cohort?.id ?? "", page],
    queryFn: () =>
      getFirmwareDevices(group, firmwareId, {
        state: "available",
        search,
        network: manufacturers.param,
        gridId: grid?.id,
        cohortId: cohort?.id,
        skip: (page - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      }),
    enabled: open && Boolean(group && firmwareId),
    placeholderData: keepPreviousData,
    retry: 1,
  })

  const devices = useMemo(() => query.data?.devices ?? [], [query.data?.devices])
  const total = query.data?.meta.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const pageIds = devices.map((d) => d.device_id)
  const selectedOnPage = pageIds.filter((id) => selected.has(id)).length
  const headerChecked: boolean | "indeterminate" =
    pageIds.length > 0 && selectedOnPage === pageIds.length ? true : selectedOnPage > 0 ? "indeterminate" : false
  // Selected devices take the details a refreshed page shows, so the warning below sees a target
  // another admin set since they were picked; selections on other pages are kept as they were.
  useEffect(() => {
    setSelected((prev) => refreshSelection(prev, devices, (d) => d.device_id))
  }, [devices])
  const replacing = Array.from(selected.values()).filter((d) => d.target_firmware && d.target_firmware !== d.current_firmware)
  const overLimit = selected.size > MAX_BULK_FIRMWARE_DEVICES

  const toggle = (device: FirmwareDevice, checked: boolean) =>
    setSelected((prev) => {
      const next = new Map(prev)
      if (checked) next.set(device.device_id, device)
      else next.delete(device.device_id)
      return next
    })

  const togglePage = (checked: boolean) =>
    setSelected((prev) => {
      const next = new Map(prev)
      for (const device of devices) {
        if (checked) next.set(device.device_id, device)
        else next.delete(device.device_id)
      }
      return next
    })

  const add = async () => {
    if (selected.size === 0 || overLimit) return
    setIsSaving(true)
    try {
      const result = await setTargetFirmwareBulk(group, Array.from(selected.keys()), version)
      trackEvent("devices_added_to_firmware", { count: result.updated })
      toast({
        title: "Devices added",
        description: `${result.updated} ${result.updated === 1 ? "device" : "devices"} will install ${version} the next time ${result.updated === 1 ? "it checks" : "they check"} in.`,
      })
      onOpenChange(false)
      onAdded(result.updated)
    } catch (error) {
      toast({
        title: "Couldn't add the devices",
        description: firmwareErrorMessage(error, "Nothing was changed. Try again."),
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const noun = selected.size === 1 ? "device" : "devices"

  return (
    <Dialog open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Add devices to {version}</DialogTitle>
          <DialogDescription>
            Choose devices to install {version} the next time they check in. Devices that already run it or are
            waiting for it aren&apos;t listed.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <ManufacturerFilter
            options={manufacturers.options}
            selected={manufacturers.selected}
            onChange={manufacturers.setSelected}
            loading={manufacturers.loading}
            showCounts={false}
          />
          <GridFilter group={group} value={grid} onChange={setGrid} enabled={open} />
          <CohortFilter group={group} value={cohort} onChange={setCohort} enabled={open} />
        </div>
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name, id, site, category or status"
              className="pl-8"
              aria-label="Search devices to add"
              autoFocus
            />
          </div>
          <p className="shrink-0 text-sm text-muted-foreground">
            {query.data ? `${total} ${total === 1 ? "device" : "devices"}` : ""}
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-md border">
          {query.isError && !query.data ? (
            <div role="alert" className="flex items-start gap-3 p-4 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="flex-1">
                Couldn&apos;t load devices. {firmwareErrorMessage(query.error, "Try again in a moment.")}
              </p>
              <Button variant="outline" size="sm" className="h-7" onClick={() => query.refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-white">
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={headerChecked}
                      onCheckedChange={(checked) => togglePage(checked === true)}
                      disabled={devices.length === 0}
                      aria-label="Select every device on this page"
                    />
                  </TableHead>
                  <TableHead>Device</TableHead>
                  <TableHead>Manufacturer</TableHead>
                  <TableHead>Firmware now</TableHead>
                  <TableHead>Last reported</TableHead>
                  <TableHead>Deployment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={6}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : devices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                      {search
                        ? `No devices match “${search}”.`
                        : narrowed
                          ? "No other devices match these filters."
                          : "Every device already runs this firmware or is waiting for it."}
                    </TableCell>
                  </TableRow>
                ) : (
                  devices.map((device) => {
                    const checked = selected.has(device.device_id)
                    const waitingForOther = device.target_firmware && device.target_firmware !== device.current_firmware
                    return (
                      <TableRow
                        key={device.device_id}
                        data-state={checked ? "selected" : undefined}
                        className="cursor-pointer"
                        onClick={() => toggle(device, !checked)}
                      >
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(value) => toggle(device, value === true)}
                            aria-label={`Select ${device.device_name || device.device_id}`}
                          />
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">{device.device_name || device.device_id}</p>
                          {device.category && <p className="text-xs capitalize text-muted-foreground">{device.category}</p>}
                        </TableCell>
                        <TableCell>
                          <ManufacturerBadge network={device.network_id} />
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {device.current_firmware || <span className="font-sans text-muted-foreground">Unknown</span>}
                          {waitingForOther && (
                            <span className="text-amber-700" title={`Waiting to install ${device.target_firmware}`}>
                              {" "}→ {device.target_firmware}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full ${device.is_online ? "bg-green-500" : "bg-gray-300"}`}
                              aria-hidden
                            />
                            {lastSeen(device.last_seen_at)}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm capitalize text-muted-foreground">{device.status || "—"}</TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          )}
        </div>

        {total > PAGE_SIZE && (
          <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
        )}

        {replacing.length > 0 && (
          <p className="flex items-start gap-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {replacing.length === 1
              ? `1 selected device is waiting to install ${replacing[0].target_firmware}; it will install ${version} instead.`
              : `${replacing.length} selected devices are waiting to install another version; they will install ${version} instead.`}
          </p>
        )}
        {overLimit && (
          <p className="text-xs text-red-700">Choose at most {MAX_BULK_FIRMWARE_DEVICES} devices at a time.</p>
        )}

        <DialogFooter className="items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium">{selected.size} selected</span>
            {selected.size > 0 && (
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setSelected(new Map())} disabled={isSaving}>
                <X className="mr-1 h-3.5 w-3.5" /> Clear
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button onClick={add} disabled={selected.size === 0 || overLimit || isSaving}>
              {isSaving ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Saving…
                </>
              ) : selected.size === 0 ? (
                `Install ${version}`
              ) : (
                `Install ${version} on ${selected.size} ${noun}`
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
