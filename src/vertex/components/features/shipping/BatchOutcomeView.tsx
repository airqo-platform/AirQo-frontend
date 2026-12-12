"use client";

import React from "react";
import { AqCopy01, AqDownload01 } from "@airqo/icons-react";
import ReusableButton from "@/components/shared/button/ReusableButton";
import { useClipboard } from "@/core/hooks/useClipboard";
import { downloadOutcomeCsv, type BatchOutcome } from "./batch-outcome";

interface BatchOutcomeViewProps {
  outcome: BatchOutcome;
  /** Shown only when no batch was created, to edit the devices and retry. */
  onBack?: () => void;
  onDone: () => void;
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

export const BatchOutcomeView: React.FC<BatchOutcomeViewProps> = ({
  outcome,
  onBack,
  onDone,
}) => {
  const { handleCopy } = useClipboard({
    successMessage: "Failed device names copied",
    scoped: true,
  });
  const { batchName, prepared, failed } = outcome;
  const total = prepared.length + failed.length;

  return (
    <div className="space-y-5 py-2">
      <div
        role="status"
        className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-900/20"
      >
        <p className="font-medium text-gray-900 dark:text-white">
          {prepared.length} of {plural(total, "device")} prepared, {failed.length} failed
        </p>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
          {batchName
            ? `Batch "${batchName}" holds only the prepared devices. The failed ones are listed here and nowhere else, so download the list before you close this.`
            : "No batch was created, because no device could be prepared. Nothing was saved."}
        </p>
      </div>

      <section aria-labelledby="failed-devices-heading" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="failed-devices-heading"
            className="text-sm font-semibold text-gray-900 dark:text-white"
          >
            Failed ({failed.length})
          </h3>
          <div className="flex gap-2">
            <ReusableButton
              variant="outlined"
              Icon={AqCopy01}
              padding="py-1 px-3"
              onClick={() => handleCopy(failed.map((f) => f.device_name).join("\n"))}
            >
              Copy names
            </ReusableButton>
            <ReusableButton
              variant="outlined"
              Icon={AqDownload01}
              padding="py-1 px-3"
              onClick={() => downloadOutcomeCsv(outcome)}
            >
              Download CSV
            </ReusableButton>
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-gray-50 dark:bg-gray-900">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium text-gray-700 dark:text-gray-200">
                  Device
                </th>
                <th scope="col" className="px-3 py-2 text-left font-medium text-gray-700 dark:text-gray-200">
                  Reason
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {failed.map((f) => (
                <tr key={f.device_name}>
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-900 dark:text-white">
                    {f.device_name}
                  </td>
                  <td className="px-3 py-2 text-gray-600 dark:text-gray-300">{f.error}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {prepared.length > 0 && (
        <details className="group rounded-lg border border-gray-200 dark:border-gray-700">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-gray-900 dark:text-white">
            Prepared ({prepared.length})
          </summary>
          <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto px-3 pb-3">
            {prepared.map((name) => (
              <span
                key={name}
                className="inline-flex items-center rounded-full border border-primary/20 bg-primary/10 px-2 text-sm font-medium text-primary"
              >
                {name}
              </span>
            ))}
          </div>
        </details>
      )}

      <div className="flex justify-end gap-2 pt-2">
        {onBack && (
          <ReusableButton variant="outlined" onClick={onBack}>
            Back to devices
          </ReusableButton>
        )}
        <ReusableButton onClick={onDone}>Done</ReusableButton>
      </div>
    </div>
  );
};
