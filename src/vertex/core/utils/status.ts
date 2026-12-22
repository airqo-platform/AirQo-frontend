import {
  AlertTriangle,
  CheckCircle,
  Database,
  Upload,
  XCircle,
} from "lucide-react";
import { add, format, isAfter, isValid, parseISO } from "date-fns";
import React from "react";

/*
  Shared Types
*/
export type StatusLabelStrings =
  | "Live"
  | "Awaiting calibration"
  | "Recently offline"
  | "Offline"
  | "Invalid Date";

export type StatusColor = "green" | "blue" | "yellow" | "gray" | "red" | "purple";

export interface PrimaryStatus {
  label: StatusLabelStrings;
  color: StatusColor;
  icon: React.ElementType;
  description: string;
}

export interface FormattedDate {
  message: string;
  isError: boolean;
  errorType: "future" | "invalid" | null;
}

/*
  Shared Constants
*/

/**
 * Light-background color classes for table badges
 */
export const badgeColorClasses: Record<StatusColor, string> = {
  green: "bg-green-100 text-green-800",
  blue: "bg-blue-100 text-blue-800",
  yellow: "bg-yellow-100 text-yellow-800",
  gray: "bg-gray-100 text-gray-800",
  red: "bg-red-100 text-red-800",
  purple: "bg-purple-600 text-white",
};

/*
  Shared Functions
*/

/**
 * Formats a date string, handling future date errors.
 */
export const formatDisplayDate = (dateString: string): FormattedDate => {
  const date = parseISO(dateString);

  // Invalid date check
  if (!isValid(date)) {
    return { message: "Invalid date", isError: true, errorType: "invalid" };
  }

  const now = new Date();
  const nowPlus5 = add(now, { minutes: 5 });

  const formattedDate = format(date, "MMM d yyyy, h:mm a").toUpperCase();

  // Future date check
  if (isAfter(date, nowPlus5)) {
    return {
      message: formattedDate,
      isError: true,
      errorType: "future",
    };
  }

  return {
    message: formattedDate,
    isError: false,
    errorType: null,
  };
};

/**
 * Determines a simple status based on online state and date validity.
 * Used for Sites or simple Device views that don't need the 4-state logic.
 */
export const getSimpleStatus = (
  isOnline: boolean,
  futureDateCheck?: FormattedDate | null
): PrimaryStatus => {
  // 1. Handle future date error first.
  if (futureDateCheck?.isError) {
    return {
      label: "Invalid Date",
      color: "purple",
      icon: AlertTriangle,
      description:
        futureDateCheck.errorType === "future"
          ? "Reporting an invalid future date."
          : "Reporting an invalid date.",
    };
  }

  // 2. Live if online
  if (isOnline) {
    return {
      label: "Live",
      color: "green",
      icon: CheckCircle,
      description: "Online and reporting data",
    };
  }

  // 3. Default / Offline
  return {
    label: "Offline",
    color: "gray",
    icon: XCircle,
    description: "No recent data",
  };
};

/**
 * Determines the full status for a Device or Site.
 *
 * The four statuses never overlap: each device is in exactly one of them. The
 * API still calls them operational, transmitting, data_available and
 * not_transmitting, in that order.
 */
export const getDeviceStatus = (
  isOnline: boolean,
  rawOnlineStatus: boolean | undefined,
  futureDateCheck?: FormattedDate | null
): PrimaryStatus => {
  // 1. Handle future date error first.
  if (futureDateCheck?.isError) {
    return {
      label: "Invalid Date",
      color: "purple",
      icon: AlertTriangle,
      description:
        futureDateCheck.errorType === "future"
          ? "Device reporting an invalid future date."
          : "Device reporting an invalid date.",
    };
  }

  // 2. Live: sending raw data, and calibrated data is recent
  if (rawOnlineStatus === true && isOnline) {
    return {
      label: "Live",
      color: "green",
      icon: CheckCircle,
      description: "Sending readings • Data ready to use",
    };
  }

  // 3. Awaiting calibration: sending raw data, but no recent calibrated data
  if (rawOnlineStatus === true && !isOnline) {
    return {
      label: "Awaiting calibration",
      color: "blue",
      icon: Upload,
      description: "Sending readings • Calibrated data not ready yet",
    };
  }

  // 4. Recently offline: raw data stopped, but calibrated data is still recent
  if (rawOnlineStatus === false && isOnline) {
    return {
      label: "Recently offline",
      color: "yellow",
      icon: Database,
      description: "Stopped sending readings • Recent data still usable",
    };
  }

  // 5. Default: Offline
  return {
    label: "Offline",
    color: "gray",
    icon: XCircle,
    description: "Not sending readings • No recent data",
  };
};

/**
 * Returns a plain-language explanation of the status for tooltips. Used for
 * devices and sites, and read by people who don't know the API's field names.
 */
export const getStatusExplanation = (
  statusLabel: StatusLabelStrings,
  futureDateCheck?: FormattedDate | null
): string => {
  if (futureDateCheck?.isError) {
    return futureDateCheck.errorType === "future"
      ? `This is a device-level issue. The device reported an invalid future date: ${futureDateCheck.message}. This is likely due to a clock or configuration error.`
      : `This is a device-level issue. The device reported an invalid date: ${futureDateCheck.message}.`;
  }

  switch (statusLabel) {
    case "Live":
      return "Sending readings now, and recent data is ready to use.";
    case "Awaiting calibration":
      return "Sending readings now, but recent calibrated data isn't ready yet.";
    case "Recently offline":
      return "Stopped sending readings in the last few hours. The latest data can still be used.";
    case "Offline":
      return "Not sending readings, and there is no recent data.";
    case "Invalid Date":
      return "Invalid Date: The device is reporting a date timestamp that is not valid.";
    default:
      return "Unknown status";
  }
};

export interface DateValidHint {
  label: string;
  description: string;
}

export const getDateValidHint = (
  dateValidStatus?: "valid" | "future_timestamp" | "invalid_format" | "unknown"
): DateValidHint | null => {
  if (dateValidStatus === "future_timestamp") {
    return {
      label: "Clock Error",
      description:
        "Device may be connected, but its reported time is in the future " +
        "(likely a bad onboard clock/RTC). This is a device hardware issue, " +
        "not necessarily a connectivity problem.",
    };
  }
  if (dateValidStatus === "invalid_format") {
    return {
      label: "Timestamp Error",
      description: "Device sent a timestamp that couldn't be parsed.",
    };
  }
  return null;
};
