"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
    AqMonitor,
    AqCollocation,
    AqWifiOff,
    AqData,
} from "@airqo/icons-react";
import { StatCard } from "@/components/features/dashboard/stat-card";
import { getStatusExplanation } from "@/core/utils/status";
import { useMemo } from "react";
import { useSiteStatistics } from "@/core/hooks/useSites";

interface SiteStatsCardsProps {
    network?: string;
}

export const SiteStatsCards = ({ network }: SiteStatsCardsProps) => {
    const { summary, isLoading } = useSiteStatistics(network);

    const metrics = useMemo(() => {
        return {
            total: summary?.total_sites ?? 0,
            operational: summary?.operational ?? 0,
            transmitting: summary?.transmitting ?? 0,
            notTransmitting: summary?.not_transmitting ?? 0,
            dataAvailable: summary?.data_available ?? 0,
        };
    }, [summary]);

    const router = useRouter();
    const searchParams = useSearchParams();
    const currentStatus = searchParams.get("status");

    const handleFilter = (status?: string) => {
        const params = new URLSearchParams(searchParams.toString());
        if (status) {
            params.set("status", status);
        } else {
            params.delete("status");
        }
        router.push(`?${params.toString()}`);
    };

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 w-full">
                <StatCard
                    title="Total Sites"
                    value={metrics.total}
                    icon={<AqCollocation className="w-5 h-5" />}
                    description={`All sites${network ? ` in ${network}` : ''}.`}
                    isLoading={isLoading}
                    onClick={() => handleFilter()}
                    variant="primary"
                    size="sm"
                    isActive={!currentStatus}
                />

                <StatCard
                    title="Live"
                    value={metrics.operational}
                    total={metrics.total}
                    icon={<AqMonitor className="w-5 h-5" />}
                    description={getStatusExplanation("Live")}
                    isLoading={isLoading}
                    onClick={() => handleFilter('operational')}
                    variant="success"
                    size="sm"
                    isActive={currentStatus === 'operational'}
                />

                <StatCard
                    title="Awaiting calibration"
                    value={metrics.transmitting}
                    total={metrics.total}
                    icon={<AqMonitor className="w-5 h-5" />}
                    description={getStatusExplanation("Awaiting calibration")}
                    isLoading={isLoading}
                    onClick={() => handleFilter('transmitting')}
                    variant="info"
                    size="sm"
                    isActive={currentStatus === 'transmitting'}
                />

                <StatCard
                    title="Offline"
                    value={metrics.notTransmitting}
                    total={metrics.total}
                    icon={<AqWifiOff className="w-5 h-5" />}
                    description={getStatusExplanation("Offline")}
                    isLoading={isLoading}
                    onClick={() => handleFilter('not-transmitting')}
                    variant="default" // Using default (gray) for inactive/issue
                    size="sm"
                    isActive={currentStatus === 'not-transmitting'}
                />

                <StatCard
                    title="Recently offline"
                    value={metrics.dataAvailable}
                    total={metrics.total}
                    icon={<AqData className="w-5 h-5" />}
                    description={getStatusExplanation("Recently offline")}
                    isLoading={isLoading}
                    onClick={() => handleFilter('data-available')}
                    variant="warning"
                    size="sm"
                    isActive={currentStatus === 'data-available'}
                />
            </div>
        </div>
    );
};
