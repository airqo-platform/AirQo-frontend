"use client";

import React from "react";
import { LifecycleState } from "@/types/diagnostics";
import { RefreshCw, Clock, CheckCircle2, AlertTriangle, Eye, Search, Wrench, Hammer, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

interface HealthScoreGaugeProps {
  score: number;
  state: LifecycleState;
  evaluatedWindowHours?: number;
  lastEvaluated?: string;
  onReevaluate?: () => void;
  isEvaluating?: boolean;
  isSimulated?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Each state worded as the care it calls for. The codes are the API's; only the words people read
 * changed, so partners see what to do next rather than a verdict on the device.
 */
export const getLifecycleConfig = (state: LifecycleState) => {
  switch (state) {
    case "HEALTHY":
      return {
        label: "HEALTHY",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-300 ring-emerald-600/20",
        strokeColor: "#10b981", // emerald-500
        gradientFrom: "#10b981",
        gradientTo: "#059669",
        textColor: "text-emerald-600",
        bgLight: "bg-emerald-50/60",
        icon: CheckCircle2,
        description: "Running well. Every part is within its normal range.",
      };
    case "DEGRADING":
      return {
        label: "EARLY SIGNS",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-300 ring-sky-600/20",
        strokeColor: "#0ea5e9", // sky-500
        gradientFrom: "#0ea5e9",
        gradientTo: "#0284c7",
        textColor: "text-sky-600",
        bgLight: "bg-sky-50/60",
        icon: Eye,
        description: "Still working, but a reading is drifting. Worth planning a check before it reaches its limit.",
      };
    case "SUSPICIOUS":
      return {
        label: "NEEDS A CHECK",
        badgeClass: "bg-amber-50 text-amber-700 border-amber-300 ring-amber-600/20",
        strokeColor: "#f59e0b", // amber-500
        gradientFrom: "#f59e0b",
        gradientTo: "#d97706",
        textColor: "text-amber-600",
        bgLight: "bg-amber-50/60",
        icon: Search,
        description: "A few readings look unusual. A check on the next visit will confirm what's going on.",
      };
    case "LIKELY_FAILURE":
      return {
        label: "NEEDS A VISIT",
        badgeClass: "bg-orange-50 text-orange-700 border-orange-300 ring-orange-600/20",
        strokeColor: "#f97316", // orange-500
        gradientFrom: "#f97316",
        gradientTo: "#ea580c",
        textColor: "text-orange-600",
        bgLight: "bg-orange-50/60",
        icon: Wrench,
        description: "The diagnosis points to one part with good confidence. A visit to it will bring the device back to full health.",
      };
    case "FAILED":
      return {
        label: "NEEDS REPAIR",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-300 ring-rose-600/20",
        strokeColor: "#e11d48", // rose-600
        gradientFrom: "#e11d48",
        gradientTo: "#be123c",
        textColor: "text-rose-600",
        bgLight: "bg-rose-50/60",
        icon: Hammer,
        description: "A part has stopped working or the device has gone quiet. A repair visit will get it reporting again.",
      };
    case "RECOVERING":
      return {
        label: "RECOVERING",
        badgeClass: "bg-teal-50 text-teal-700 border-teal-300 ring-teal-600/20",
        strokeColor: "#14b8a6", // teal-500
        gradientFrom: "#14b8a6",
        gradientTo: "#0d9488",
        textColor: "text-teal-600",
        bgLight: "bg-teal-50/60",
        icon: Sparkles,
        description: "Readings are improving after a low score. Watching them settle back to normal.",
      };
    case "NO_DATA":
      return {
        label: "NOT REPORTING",
        badgeClass: "bg-slate-50 text-slate-600 border-slate-300 ring-slate-500/20",
        strokeColor: "#94a3b8", // slate-400
        gradientFrom: "#94a3b8",
        gradientTo: "#64748b",
        textColor: "text-slate-500",
        bgLight: "bg-slate-50",
        icon: Clock,
        description: "No readings arrived in the evaluated window, so the device couldn't be checked.",
      };
    default:
      return {
        label: "NOT CHECKED YET",
        badgeClass: "bg-gray-50 text-gray-700 border-gray-300",
        strokeColor: "#6b7280",
        gradientFrom: "#6b7280",
        gradientTo: "#4b5563",
        textColor: "text-gray-600",
        bgLight: "bg-gray-50",
        icon: AlertTriangle,
        description: "Waiting for its first check.",
      };
  }
};

export const HealthScoreGauge: React.FC<HealthScoreGaugeProps> = ({
  score,
  state,
  evaluatedWindowHours = 24,
  lastEvaluated,
  onReevaluate,
  isEvaluating = false,
  isSimulated = false,
  size = "lg",
  className = "",
}) => {
  const cfg = getLifecycleConfig(state);
  const Icon = cfg.icon;

  // Gauge dimensions
  const dim = size === "lg" ? 170 : size === "md" ? 120 : 80;
  const strokeWidth = size === "lg" ? 14 : size === "md" ? 10 : 7;
  const radius = (dim - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const strokeDashoffset = circumference - (clampedScore / 100) * circumference;
  // NO_DATA carries a placeholder score of 0; showing it would read as a failed device.
  const noData = state === "NO_DATA";

  return (
    <div className={`flex flex-col md:flex-row items-center justify-between gap-6 p-6 rounded-2xl border bg-white shadow-sm transition-all duration-200 ${className}`}>
      {/* Left / Center Radial Gauge */}
      <div className="flex items-center gap-6">
        <div className="relative flex items-center justify-center" style={{ width: dim, height: dim }}>
          <svg className="transform -rotate-90" width={dim} height={dim}>
            <defs>
              <linearGradient id={`gauge-grad-${state}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={cfg.gradientFrom} />
                <stop offset="100%" stopColor={cfg.gradientTo} />
              </linearGradient>
            </defs>
            {/* Background Track */}
            <circle
              cx={dim / 2}
              cy={dim / 2}
              r={radius}
              stroke="#f1f5f9"
              strokeWidth={strokeWidth}
              fill="transparent"
            />
            {/* Value Progress Arc */}
            {!noData && (
              <circle
                cx={dim / 2}
                cy={dim / 2}
                r={radius}
                stroke={`url(#gauge-grad-${state})`}
                strokeWidth={strokeWidth}
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="transparent"
                className="transition-all duration-1000 ease-out"
              />
            )}
          </svg>
          {/* Inner Score Label */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none">
            <span className={`font-bold tracking-tight ${size === "lg" ? "text-4xl" : size === "md" ? "text-2xl" : "text-lg"} ${cfg.textColor}`}>
              {noData ? "—" : clampedScore}
            </span>
            {!noData && (
              <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                / 100
              </span>
            )}
          </div>
        </div>

        {/* State Information */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide border ring-1 ${cfg.badgeClass}`}
            >
              <Icon className="w-3.5 h-3.5" />
              {cfg.label}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
              <Clock className="w-3 h-3 text-slate-400" />
              Window: {evaluatedWindowHours}h
            </span>
            {isSimulated && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300">
                <Sparkles className="w-3 h-3 text-amber-600" />
                Simulated Telemetry
              </span>
            )}
          </div>

          <h3 className="text-xl font-bold text-gray-900 tracking-tight">
            Overall Health Score
          </h3>
          <p className="text-xs text-gray-500 max-w-md leading-relaxed">
            {cfg.description}
          </p>
          {lastEvaluated && (
            <p className="text-[11px] text-gray-400">
              Last evaluated: <span className="font-medium text-gray-600">{lastEvaluated}</span>
            </p>
          )}
        </div>
      </div>

      {/* Action / Trigger Area */}
      {onReevaluate && (
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          <Button
            onClick={onReevaluate}
            disabled={isEvaluating}
            className="w-full md:w-auto bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-sm transition-all flex items-center justify-center gap-2 px-4 py-2 text-sm rounded-lg"
          >
            <RefreshCw className={`w-4 h-4 ${isEvaluating ? "animate-spin" : ""}`} />
            {isEvaluating ? "Evaluating Engine..." : "Re-evaluate Now"}
          </Button>
        </div>
      )}
    </div>
  );
};
