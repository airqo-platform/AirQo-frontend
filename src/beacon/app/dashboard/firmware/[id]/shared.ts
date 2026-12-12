import { useEffect, useMemo, useState } from "react"
import { formatDistanceToNow } from "date-fns"
import { beaconConfig } from "@/beacon.config"
import { useNetworks } from "@/hooks/use-networks"
import { buildNetworkFilterOptions, pruneNetworkSelection, serializeNetworkFilter } from "@/lib/manufacturers"

/** `value`, once it has stopped changing for `delay` ms. */
export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** "41 minutes ago", or "Never reported". */
export function lastSeen(value?: string | null): string {
  if (!value) return "Never reported"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : formatDistanceToNow(date, { addSuffix: true })
}

/**
 * The device list's manufacturer filter, for the firmware lists: opens on the operator's own
 * hardware, offers the organisation's manufacturers, and drops a selection the organisation
 * doesn't have. `param` is the comma-separated `network` value the API takes.
 */
export function useManufacturerFilter(group: string | null | undefined, enabled = true) {
  const [selected, setSelected] = useState<string[]>(() =>
    beaconConfig.hardware.network ? [beaconConfig.hardware.network] : []
  )
  const networksQuery = useNetworks({ group, onlyWithDevices: true, enabled: enabled && Boolean(group) })
  const options = useMemo(() => buildNetworkFilterOptions(networksQuery.data), [networksQuery.data])

  useEffect(() => {
    if (!networksQuery.isSuccess || selected.length === 0) return
    const pruned = pruneNetworkSelection(selected, options)
    if (pruned !== selected) setSelected(pruned)
  }, [networksQuery.isSuccess, options, selected])

  return {
    options,
    selected,
    setSelected,
    loading: networksQuery.isLoading,
    param: serializeNetworkFilter(selected),
  }
}
