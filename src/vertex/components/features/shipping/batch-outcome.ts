import axios from "axios";
import type {
  BulkPreparationFailure,
  CreateShippingBatchResponse,
} from "@/app/types/devices";

/**
 * What happened to each device in one "Prepare New Batch" request. The API
 * reports this once, in the response, and never stores the failures, so the
 * dialog has to show (and offer to download) it before it closes.
 */
export interface BatchOutcome {
  /** null when the backend created no batch because every device failed. */
  batchName: string | null;
  prepared: string[];
  failed: BulkPreparationFailure[];
}

const NO_REASON = "No reason given by the server";

const toFailure = (entry: unknown): BulkPreparationFailure | null => {
  if (!entry || typeof entry !== "object") return null;
  const { device_name, error } = entry as Record<string, unknown>;
  if (typeof device_name !== "string" || !device_name) return null;
  return {
    device_name,
    error: typeof error === "string" && error.trim() ? error.trim() : NO_REASON,
  };
};

const toFailures = (list: unknown): BulkPreparationFailure[] =>
  Array.isArray(list)
    ? list.map(toFailure).filter((f): f is BulkPreparationFailure => f !== null)
    : [];

export const outcomeFromResponse = (
  data: CreateShippingBatchResponse
): BatchOutcome => {
  const results = data.batch_creation_results;
  const prepared = (results?.successful_preparations ?? [])
    .map((p) => p.device_name)
    .filter(Boolean);
  return {
    batchName: results?.batch?.batch_name ?? null,
    prepared: prepared.length > 0 ? prepared : results?.batch?.device_names ?? [],
    failed: toFailures(results?.failed_preparations),
  };
};

/**
 * When no device can be prepared the API answers 400 with the per-device
 * reasons in `errors.failed_preparations` and creates no batch. Returns null
 * for any other error (duplicate name, network, 500).
 */
export const outcomeFromError = (error: unknown): BatchOutcome | null => {
  if (!axios.isAxiosError(error)) return null;
  const data = error.response?.data as
    | { errors?: { failed_preparations?: unknown } }
    | undefined;
  const failed = toFailures(data?.errors?.failed_preparations);
  if (failed.length === 0) return null;
  return { batchName: null, prepared: [], failed };
};

// Excel, Sheets and LibreOffice can run a cell that starts with one of these
// as a formula, so such values get a leading apostrophe and stay plain text.
const FORMULA_START = /^[=+\-@\t\r]/;

const escapeCsvValue = (raw: string): string => {
  const value = FORMULA_START.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
};

export const buildOutcomeCsv = (outcome: BatchOutcome): string => {
  const rows = [
    ["Device", "Result", "Reason"],
    ...outcome.failed.map((f) => [f.device_name, "Failed", f.error]),
    ...outcome.prepared.map((name) => [name, "Prepared", ""]),
  ];
  return rows.map((row) => row.map(escapeCsvValue).join(",")).join("\n") + "\n";
};

export const outcomeCsvFileName = (outcome: BatchOutcome): string => {
  const slug = (outcome.batchName ?? "not-created")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `shipping-batch-${slug || "results"}.csv`;
};

export function downloadOutcomeCsv(outcome: BatchOutcome): void {
  const blob = new Blob([buildOutcomeCsv(outcome)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = outcomeCsvFileName(outcome);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
