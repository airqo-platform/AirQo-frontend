"use client"

/**
 * One firmware version and the devices that run it or have been told to install it, with
 * bulk changes to what those devices install next. Opened from a firmware card on the
 * Firmware page. Admins and device maintainers can change firmware; everyone else sees the list.
 */
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ChevronLeft,
  Package,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Pagination } from "@/components/ui/pagination"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ManufacturerBadge } from "@/components/devices/manufacturer-badge"
import { ManufacturerFilter } from "@/components/devices/manufacturer-filter"
import {
  FIRMWARE_OPTIONS_QUERY,
  firmwareTypeBadgeClass,
  sortFirmwareOptions,
} from "@/components/dashboard/update-device-dialog"
import { useToast } from "@/hooks/use-toast"
import { trackEvent } from "@/lib/analytics"
import { useGroup } from "@/lib/group-context"
import { refreshSelection } from "@/lib/selection"
import {
  MAX_BULK_FIRMWARE_DEVICES,
  firmwareErrorMessage,
  getFirmwareDevices,
  setTargetFirmwareBulk,
  type FirmwareDevice,
  type FirmwareDeviceFilter,
} from "@/services/device-firmware.service"
import AddDevicesDialog from "./add-devices-dialog"
import { CohortFilter, GridFilter, type LocationChoice } from "./location-filters"
import { lastSeen, useDebounced, useManufacturerFilter } from "./shared"

const PAGE_SIZE = 50

const FILTERS: Array<{ value: FirmwareDeviceFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "installed", label: "Installed" },
  { value: "pending", label: "Waiting to install" },
]

/** A bulk change waiting for confirmation, with the devices it will touch. */
type PendingAction = { kind: "set"; version: string; deviceIds: string[] } | { kind: "cancel"; deviceIds: string[] }

function StateBadge({ device, version }: { device: FirmwareDevice; version: string }) {
  if (device.firmware_state === "installed") {
    return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Installed</Badge>
  }
  if (device.firmware_state === "moving") {
    return (
      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100" title={`Runs ${version}; told to install ${device.target_firmware}`}>
        Moving to {device.target_firmware}
      </Badge>
    )
  }
  return (
    <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100" title={`Told to install ${version}`}>
      Waiting to install
    </Badge>
  )
}

export default function FirmwareDevicesPage() {
  const params = useParams()
  const firmwareId = String(params?.id ?? "")
  const { activeGroup, isActiveGroupAdmin, loading: groupLoading } = useGroup()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const isAirqoGroup = activeGroup?.toLowerCase() === "airqo"
  const canChange = Boolean(activeGroup) && isActiveGroupAdmin

  const [filter, setFilter] = useState<FirmwareDeviceFilter>("all")
  const [searchInput, setSearchInput] = useState("")
  const search = useDebounced(searchInput)
  const [page, setPage] = useState(1)
  const manufacturers = useManufacturerFilter(activeGroup, isAirqoGroup)
  const [grid, setGrid] = useState<LocationChoice | null>(null)
  const [cohort, setCohort] = useState<LocationChoice | null>(null)
  const narrowed = manufacturers.selected.length > 0 || Boolean(grid) || Boolean(cohort)
  // Selection survives paging, filtering and searching; keyed by device id.
  const [selected, setSelected] = useState<Map<string, FirmwareDevice>>(new Map())
  const [targetVersion, setTargetVersion] = useState("")
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
  // What the confirmation shows; kept while it closes so its text doesn't change mid-animation.
  const [shownAction, setShownAction] = useState<PendingAction | null>(null)
  const askToConfirm = (action: PendingAction) => {
    setShownAction(action)
    setPendingAction(action)
  }
  const [isSaving, setIsSaving] = useState(false)
  const [addOpen, setAddOpen] = useState(false)

  useEffect(() => setPage(1), [filter, search, manufacturers.param, grid?.id, cohort?.id])

  const devicesQuery = useQuery({
    queryKey: ["firmware-devices", firmwareId, activeGroup, filter, search, manufacturers.param ?? "", grid?.id ?? "", cohort?.id ?? "", page],
    queryFn: () =>
      getFirmwareDevices(activeGroup as string, firmwareId, {
        state: filter,
        search,
        network: manufacturers.param,
        gridId: grid?.id,
        cohortId: cohort?.id,
        skip: (page - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      }),
    enabled: Boolean(firmwareId && activeGroup && isAirqoGroup),
    placeholderData: keepPreviousData,
    retry: 1,
  })

  const optionsQuery = useQuery({ ...FIRMWARE_OPTIONS_QUERY, enabled: canChange && isAirqoGroup })

  const data = devicesQuery.data
  const firmware = data?.firmware
  const version = firmware?.firmware_version ?? ""
  const devices = useMemo(() => data?.devices ?? [], [data?.devices])
  const counts = data?.meta.counts
  const total = data?.meta.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  // A bulk action, or another admin, can leave fewer devices than the current page needs:
  // step back to the last page that has any.
  useEffect(() => {
    if (data && page > totalPages) setPage(totalPages)
  }, [data, page, totalPages])

  // Selected devices take the details a refreshed page shows, so the actions below judge them
  // by their current target firmware; selections on other pages are kept as they were.
  useEffect(() => {
    setSelected((prev) => refreshSelection(prev, devices, (d) => d.device_id))
  }, [devices])

  // Other versions to move the selected devices to; this one is offered too, for devices waiting on another.
  const versionOptions = useMemo(() => sortFirmwareOptions(optionsQuery.data ?? []), [optionsQuery.data])

  const pageIds = devices.map((d) => d.device_id)
  const selectedOnPage = pageIds.filter((id) => selected.has(id)).length
  const headerChecked: boolean | "indeterminate" =
    pageIds.length > 0 && selectedOnPage === pageIds.length ? true : selectedOnPage > 0 ? "indeterminate" : false
  const selectedDevices = Array.from(selected.values())
  const selectedWithPending = selectedDevices.filter((d) => d.target_firmware && d.target_firmware !== d.current_firmware)
  const overLimit = selected.size > MAX_BULK_FIRMWARE_DEVICES

  const toggle = (device: FirmwareDevice, checked: boolean) => {
    setSelected((prev) => {
      const next = new Map(prev)
      if (checked) next.set(device.device_id, device)
      else next.delete(device.device_id)
      return next
    })
  }

  const togglePage = (checked: boolean) => {
    setSelected((prev) => {
      const next = new Map(prev)
      for (const device of devices) {
        if (checked) next.set(device.device_id, device)
        else next.delete(device.device_id)
      }
      return next
    })
  }

  const runAction = async (action: PendingAction) => {
    const ids = action.deviceIds
    if (!activeGroup || ids.length === 0) return
    setIsSaving(true)
    try {
      const result = await setTargetFirmwareBulk(activeGroup, ids, action.kind === "set" ? action.version : null)
      trackEvent("devices_target_firmware_bulk_set", {
        cleared: action.kind === "cancel",
        count: result.updated,
      })
      toast({
        title: action.kind === "set" ? "Target firmware set" : "Pending updates cancelled",
        description:
          action.kind === "set"
            ? `${result.updated} ${result.updated === 1 ? "device" : "devices"} will install ${action.version} the next time ${result.updated === 1 ? "it checks" : "they check"} in.`
            : `${result.updated} ${result.updated === 1 ? "device has" : "devices have"} no firmware update waiting.`,
      })
      setSelected(new Map())
      setTargetVersion("")
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["firmware-devices"] }),
        queryClient.invalidateQueries({ queryKey: ["devices"] }),
      ])
    } catch (error) {
      toast({
        title: "Couldn't change the devices",
        description: firmwareErrorMessage(error, "Nothing was changed. Try again."),
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
      setPendingAction(null)
    }
  }

  if (groupLoading) {
    return (
      <div className="p-6">
        <Skeleton className="mb-6 h-10 w-72" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (!isAirqoGroup) {
    return (
      <div className="p-6">
        <Card>
          <CardHeader>
            <CardTitle>Restricted section</CardTitle>
            <CardDescription>
              Firmware is only available when the selected group is <span className="font-semibold">airqo</span>.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const notFound = (devicesQuery.error as { response?: { status?: number } } | null)?.response?.status === 404
  const typeClass = firmwareTypeBadgeClass(firmware?.firmware_type)

  return (
    <div className="container mx-auto space-y-6 p-6">
      <div>
        <Link
          href="/dashboard/firmware"
          className="mb-3 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="mr-1 h-4 w-4" /> Firmware Management
        </Link>
        {firmware ? (
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-3">
                <Package className="h-6 w-6" />
                <h1 className="font-mono text-3xl font-bold tracking-tight">{firmware.firmware_version}</h1>
                {firmware.firmware_type && (
                  <Badge className={`capitalize ${typeClass ?? ""}`}>{firmware.firmware_type}</Badge>
                )}
              </div>
              <p className="text-muted-foreground">
                {firmware.description || "Devices that run this firmware or are waiting to install it."}
              </p>
            </div>
            {canChange && (
              <Button onClick={() => setAddOpen(true)} className="gap-2">
                <Plus className="h-4 w-4" /> Add devices
              </Button>
            )}
          </div>
        ) : devicesQuery.isLoading ? (
          <Skeleton className="h-10 w-64" />
        ) : (
          <h1 className="text-3xl font-bold tracking-tight">Firmware devices</h1>
        )}
      </div>

      {devicesQuery.isError && !data ? (
        <div role="alert" className="flex items-start gap-3 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">
            {notFound
              ? "This firmware version doesn't exist any more."
              : `Couldn't load the devices. ${firmwareErrorMessage(devicesQuery.error, "Try again in a moment.")}`}
          </p>
          {!notFound && (
            <Button variant="outline" size="sm" className="h-7 bg-white" onClick={() => devicesQuery.refetch()}>
              Retry
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <Tabs value={filter} onValueChange={(value) => setFilter(value as FirmwareDeviceFilter)}>
                <TabsList>
                  {FILTERS.map(({ value, label }) => (
                    <TabsTrigger key={value} value={value} className="gap-2">
                      {label}
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">
                        {counts ? counts[value] : "–"}
                      </span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <div className="relative w-full md:w-72">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search devices"
                  className="pl-8"
                  aria-label="Search devices"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ManufacturerFilter
                options={manufacturers.options}
                selected={manufacturers.selected}
                onChange={manufacturers.setSelected}
                loading={manufacturers.loading}
                showCounts={false}
              />
              <GridFilter group={activeGroup} value={grid} onChange={setGrid} />
              <CohortFilter group={activeGroup} value={cohort} onChange={setCohort} />
              {narrowed && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 text-xs"
                  onClick={() => {
                    manufacturers.setSelected([])
                    setGrid(null)
                    setCohort(null)
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          </div>

          {canChange ? (
            selected.size > 0 && (
              <div className="sticky top-2 z-10 flex flex-col gap-3 rounded-lg border bg-white p-3 shadow-sm md:flex-row md:items-center">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{selected.size} selected</span>
                  <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setSelected(new Map())}>
                    <X className="mr-1 h-3.5 w-3.5" /> Clear
                  </Button>
                </div>
                <div className="flex flex-1 flex-col gap-2 md:flex-row md:items-center md:justify-end">
                  {overLimit && (
                    <p className="text-xs text-red-700">Choose at most {MAX_BULK_FIRMWARE_DEVICES} devices at a time.</p>
                  )}
                  <Select value={targetVersion} onValueChange={setTargetVersion} disabled={isSaving || optionsQuery.isLoading}>
                    <SelectTrigger className="md:w-60" aria-label="Firmware to install">
                      <SelectValue placeholder={optionsQuery.isError ? "Couldn't load versions" : "Firmware to install"} />
                    </SelectTrigger>
                    <SelectContent>
                      {versionOptions.map((option) => {
                        const badge = firmwareTypeBadgeClass(option.firmware_type)
                        return (
                          <SelectItem key={option.id} value={option.firmware_version}>
                            <div className="flex items-center gap-2">
                              <span>{option.firmware_version}</span>
                              {badge && <Badge className={`capitalize ${badge}`}>{option.firmware_type}</Badge>}
                              {option.firmware_version === version && (
                                <span className="text-xs text-muted-foreground">this version</span>
                              )}
                            </div>
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                  <Button
                    disabled={!targetVersion || isSaving || overLimit}
                    onClick={() => askToConfirm({ kind: "set", version: targetVersion, deviceIds: Array.from(selected.keys()) })}
                  >
                    Set target firmware
                  </Button>
                  <Button
                    variant="outline"
                    disabled={selectedWithPending.length === 0 || isSaving || overLimit}
                    onClick={() => askToConfirm({ kind: "cancel", deviceIds: selectedWithPending.map((d) => d.device_id) })}
                    title={selectedWithPending.length === 0 ? "None of the selected devices has an update waiting" : undefined}
                  >
                    Cancel pending update
                  </Button>
                </div>
              </div>
            )
          ) : (
            <p className="text-sm text-muted-foreground">
              Only this organisation&apos;s admins and device maintainers can change a device&apos;s firmware.
            </p>
          )}

          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  {canChange && (
                    <TableHead className="w-10">
                      <Checkbox
                        checked={headerChecked}
                        onCheckedChange={(checked) => togglePage(checked === true)}
                        disabled={devices.length === 0}
                        aria-label="Select every device on this page"
                      />
                    </TableHead>
                  )}
                  <TableHead>Device</TableHead>
                  <TableHead>Manufacturer</TableHead>
                  <TableHead>Firmware</TableHead>
                  <TableHead>Update</TableHead>
                  <TableHead>Last reported</TableHead>
                  <TableHead>Deployment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {devicesQuery.isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={canChange ? 7 : 6}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : devices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={canChange ? 7 : 6} className="py-10 text-center text-sm text-muted-foreground">
                      {search
                        ? `No devices match “${search}”.`
                        : narrowed && counts?.all === 0
                          ? "No devices matching these filters run this firmware or are waiting for it."
                        : filter === "pending"
                          ? "No devices are waiting to install this firmware."
                          : filter === "installed"
                            ? "No devices run this firmware."
                            : "No devices run this firmware or are waiting to install it."}
                    </TableCell>
                  </TableRow>
                ) : (
                  devices.map((device) => {
                    const checked = selected.has(device.device_id)
                    return (
                      <TableRow key={device.device_id} data-state={checked ? "selected" : undefined}>
                        {canChange && (
                          <TableCell>
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(value) => toggle(device, value === true)}
                              aria-label={`Select ${device.device_name || device.device_id}`}
                            />
                          </TableCell>
                        )}
                        <TableCell>
                          <Link
                            href={`/dashboard/devices/${encodeURIComponent(device.device_id)}?returnTo=${encodeURIComponent(`/dashboard/firmware/${firmwareId}`)}`}
                            className="font-medium text-blue-600 hover:underline"
                          >
                            {device.device_name || device.device_id}
                          </Link>
                          {device.category && (
                            <p className="text-xs capitalize text-muted-foreground">{device.category}</p>
                          )}
                        </TableCell>
                        <TableCell>
                          <ManufacturerBadge network={device.network_id} />
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {device.current_firmware || <span className="font-sans text-muted-foreground">Unknown</span>}
                          {device.target_firmware && device.target_firmware !== device.current_firmware && (
                            <span className="text-muted-foreground"> → {device.target_firmware}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <StateBadge device={device} version={version} />
                          {device.firmware_download_state && device.firmware_state !== "installed" && (
                            <p className="mt-1 text-xs capitalize text-muted-foreground">{device.firmware_download_state}</p>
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
          </div>

          {total > PAGE_SIZE && (
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              onPageChange={setPage}
              showInfo
              totalItems={total}
              itemsPerPage={PAGE_SIZE}
            />
          )}
          {devicesQuery.isFetching && !devicesQuery.isLoading && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <RefreshCw className="h-3 w-3 animate-spin" /> Updating…
            </p>
          )}
        </>
      )}

      {canChange && activeGroup && firmware && (
        <AddDevicesDialog
          open={addOpen}
          onOpenChange={setAddOpen}
          group={activeGroup}
          firmwareId={firmwareId}
          version={firmware.firmware_version}
          onAdded={() => {
            setFilter("pending")
            queryClient.invalidateQueries({ queryKey: ["firmware-devices"] })
            queryClient.invalidateQueries({ queryKey: ["devices"] })
          }}
        />
      )}

      <AlertDialog open={pendingAction !== null} onOpenChange={(open) => !open && !isSaving && setPendingAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {shownAction?.kind === "set"
                ? `Install ${shownAction.version} on ${shownAction.deviceIds.length} ${shownAction.deviceIds.length === 1 ? "device" : "devices"}?`
                : `Cancel ${shownAction?.deviceIds.length ?? 0} pending ${shownAction?.deviceIds.length === 1 ? "update" : "updates"}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {shownAction?.kind === "set"
                ? "Each device downloads and installs it the next time it checks in. A device that already runs it keeps running it."
                : "These devices keep the firmware they run now. Selected devices with no update waiting are left as they are."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSaving}>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={isSaving}
              onClick={(event) => {
                event.preventDefault()
                if (pendingAction) runAction(pendingAction)
              }}
            >
              {isSaving ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Saving…
                </>
              ) : shownAction?.kind === "set" ? (
                "Set target firmware"
              ) : (
                "Cancel updates"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
