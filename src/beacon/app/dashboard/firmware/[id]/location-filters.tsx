"use client"

/**
 * The maintenance map's Grid and Cohort filters, for the firmware device lists: one of each,
 * searched on the server like the map's dropdowns, with the map's grid-level choice.
 */
import { forwardRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { CheckCircle2, ChevronDown, Layers, Search, Users, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { GRID_ADMIN_LEVEL_OPTIONS } from "@/components/maintenance/map/map-top-filters"
import { cn } from "@/lib/utils"
import { airQloudService } from "@/services/airqloud.service"
import { getSyncedGrids } from "@/services/device-api.service"
import type { GridAdminLevel } from "@/types/api.types"
import { useDebounced } from "./shared"

/** A chosen grid or cohort: its id for the API, its name for the button. */
export interface LocationChoice {
  id: string
  label: string
}

interface ChoiceFilterProps {
  group: string | null | undefined
  value: LocationChoice | null
  onChange: (value: LocationChoice | null) => void
  enabled?: boolean
}

type TriggerButtonProps = {
  icon: typeof Layers
  allLabel: string
  choice: LocationChoice | null
  onClear: () => void
} & React.ComponentPropsWithoutRef<typeof Button>

// Forwards its ref: the popover anchors to its trigger.
const TriggerButton = forwardRef<HTMLButtonElement, TriggerButtonProps>(function TriggerButton(
  { icon: Icon, allLabel, choice: value, onClear, ...props },
  ref
) {
  return (
    <Button
      ref={ref}
      variant="outline"
      size="sm"
      className={cn("h-9 gap-2 bg-white font-normal", value && "border-blue-500 bg-blue-50 text-blue-700 hover:bg-blue-50")}
      {...props}
    >
      <Icon className={cn("h-4 w-4", value ? "text-blue-600" : "text-muted-foreground")} />
      <span className="max-w-[10rem] truncate text-sm">{value ? value.label : allLabel}</span>
      {value ? (
        // The button style turns off clicks on its icons, so the ✕ sits in a span that takes them
        <span
          role="button"
          aria-label={`Clear ${allLabel.replace("All ", "").replace(/s$/, "")} filter`}
          className="-mr-1 rounded p-0.5 text-blue-600 hover:bg-blue-100 hover:text-blue-800"
          onClick={(e) => {
            // Clear without the click reaching the trigger and opening the menu
            e.preventDefault()
            e.stopPropagation()
            onClear()
          }}
        >
          <X className="h-3.5 w-3.5" />
        </span>
      ) : (
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
      )}
    </Button>
  )
})

function OptionRow({ selected, onSelect, title, detail }: { selected: boolean; onSelect: () => void; title: string; detail?: string }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors",
        selected ? "bg-blue-50 font-semibold text-blue-700" : "hover:bg-gray-50"
      )}
    >
      <span className="min-w-0 truncate">
        <span className="block truncate">{title}</span>
        {detail && <span className="block text-xs font-normal text-muted-foreground">{detail}</span>}
      </span>
      {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />}
    </button>
  )
}

export function GridFilter({ group, value, onChange, enabled = true }: Readonly<ChoiceFilterProps>) {
  const [open, setOpen] = useState(false)
  const [searchInput, setSearchInput] = useState("")
  const search = useDebounced(searchInput)
  const [level, setLevel] = useState<"all" | GridAdminLevel>("all")

  const grids = useQuery({
    queryKey: ["firmware-filter-grids", group, search, level],
    queryFn: () =>
      getSyncedGrids({
        skip: 0,
        limit: 20,
        search: search || undefined,
        admin_level: level === "all" ? undefined : level,
        group: group ?? undefined,
      }),
    enabled: enabled && open && Boolean(group),
    staleTime: 60_000,
  })

  const choose = (choice: LocationChoice | null) => {
    onChange(choice)
    setOpen(false)
    setSearchInput("")
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <TriggerButton icon={Layers} allLabel="All grids" choice={value} onClear={() => onChange(null)} aria-label="Filter by grid" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 overflow-hidden p-0">
        <div className="space-y-2 border-b p-2">
          <div className="flex items-center gap-2 rounded-md bg-gray-50 px-2 py-1.5">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search grids..."
              className="w-full bg-transparent text-sm outline-none"
              aria-label="Search grids"
              autoFocus
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Level:
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as "all" | GridAdminLevel)}
              className="rounded border bg-white px-1.5 py-0.5 text-xs text-foreground"
            >
              <option value="all">All</option>
              {GRID_ADMIN_LEVEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="max-h-60 overflow-y-auto">
          <OptionRow selected={!value} onSelect={() => choose(null)} title="All grids" />
          {grids.isLoading ? (
            <p className="p-3 text-center text-xs text-muted-foreground">Loading...</p>
          ) : grids.isError ? (
            <p className="p-3 text-center text-xs text-red-700">Couldn&apos;t load grids.</p>
          ) : (grids.data ?? []).length === 0 ? (
            <p className="p-3 text-center text-xs text-muted-foreground">No grids found.</p>
          ) : (
            (grids.data ?? []).map((grid) => (
              <OptionRow
                key={grid.grid_id}
                selected={value?.id === grid.grid_id}
                onSelect={() => choose({ id: grid.grid_id, label: grid.long_name || grid.name })}
                title={grid.long_name || grid.name}
                detail={grid.admin_level ?? undefined}
              />
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function CohortFilter({ group, value, onChange, enabled = true }: Readonly<ChoiceFilterProps>) {
  const [open, setOpen] = useState(false)
  const [searchInput, setSearchInput] = useState("")
  const search = useDebounced(searchInput)

  const cohorts = useQuery({
    queryKey: ["firmware-filter-cohorts", group, search],
    queryFn: async () => {
      const response = await airQloudService.getAirQloudsBasic({ search: search || undefined, limit: 100, group: group ?? undefined })
      return response.airqlouds ?? []
    },
    enabled: enabled && open && Boolean(group),
    staleTime: 60_000,
  })

  const choose = (choice: LocationChoice | null) => {
    onChange(choice)
    setOpen(false)
    setSearchInput("")
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <TriggerButton icon={Users} allLabel="All cohorts" choice={value} onClear={() => onChange(null)} aria-label="Filter by cohort" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 overflow-hidden p-0">
        <div className="border-b p-2">
          <div className="flex items-center gap-2 rounded-md bg-gray-50 px-2 py-1.5">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search cohorts..."
              className="w-full bg-transparent text-sm outline-none"
              aria-label="Search cohorts"
              autoFocus
            />
          </div>
        </div>
        <div className="max-h-60 overflow-y-auto">
          <OptionRow selected={!value} onSelect={() => choose(null)} title="All cohorts" />
          {cohorts.isLoading ? (
            <p className="p-3 text-center text-xs text-muted-foreground">Loading...</p>
          ) : cohorts.isError ? (
            <p className="p-3 text-center text-xs text-red-700">Couldn&apos;t load cohorts.</p>
          ) : (cohorts.data ?? []).length === 0 ? (
            <p className="p-3 text-center text-xs text-muted-foreground">No cohorts found.</p>
          ) : (
            (cohorts.data ?? []).map((cohort) => (
              <OptionRow
                key={cohort.id}
                selected={value?.id === cohort.id}
                onSelect={() => choose({ id: cohort.id, label: cohort.name })}
                title={cohort.name}
                detail={typeof cohort.device_count === "number" ? `${cohort.device_count} devices` : undefined}
              />
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
