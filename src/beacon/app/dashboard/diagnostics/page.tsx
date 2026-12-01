"use client";

import React, { Suspense } from "react";
import { SystemFleetGate, FleetPageSkeleton } from "@/components/diagnostics/SystemFleetGate";
import { FleetHealthView } from "@/components/diagnostics/FleetHealthView";
import { ROUTES } from "@/lib/navigation";

export default function FleetDiagnosticsPage() {
  return (
    <Suspense fallback={<FleetPageSkeleton />}>
      <SystemFleetGate>
        {(group) => (
          <FleetHealthView
            group={group}
            canManage
            basePath={ROUTES.DIAGNOSTICS}
            title="Fleet Health"
            description="How the fleet is doing, and the maintenance that will keep every device reporting well, grouped by the part to look at."
          />
        )}
      </SystemFleetGate>
    </Suspense>
  );
}
