import {
  badgeColorClasses,
  formatDisplayDate,
  getDateValidHint,
  getDeviceStatus,
  getSimpleStatus,
  getStatusExplanation,
} from "./status";

describe("status utilities", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-28T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("formatDisplayDate", () => {
    it("returns an invalid date error for unparseable values", () => {
      expect(formatDisplayDate("not-a-date")).toEqual({
        message: "Invalid date",
        isError: true,
        errorType: "invalid",
      });
    });

    it("allows dates within the five-minute future grace window", () => {
      expect(formatDisplayDate("2026-06-28T12:05:00.000Z")).toMatchObject({
        isError: false,
        errorType: null,
      });
    });

    it("marks dates beyond the five-minute future grace window as errors", () => {
      expect(formatDisplayDate("2026-06-28T12:06:00.000Z")).toMatchObject({
        isError: true,
        errorType: "future",
      });
    });

    it("formats valid current or past dates", () => {
      expect(formatDisplayDate("2026-06-28T11:30:00.000Z")).toMatchObject({
        isError: false,
        errorType: null,
      });
    });
  });

  describe("getSimpleStatus", () => {
    it("prioritizes invalid date errors over online state", () => {
      expect(
        getSimpleStatus(true, {
          message: "JUN 28 2026, 12:06 PM",
          isError: true,
          errorType: "future",
        })
      ).toMatchObject({
        label: "Invalid Date",
        color: "purple",
        description: "Reporting an invalid future date.",
      });
    });

    it("returns live for online entities and offline otherwise", () => {
      expect(getSimpleStatus(true)).toMatchObject({
        label: "Live",
        color: "green",
      });
      expect(getSimpleStatus(false)).toMatchObject({
        label: "Offline",
        color: "gray",
      });
    });
  });

  describe("getDeviceStatus", () => {
    it("prioritizes invalid date errors over device state", () => {
      expect(
        getDeviceStatus(true, true, {
          message: "Invalid date",
          isError: true,
          errorType: "invalid",
        })
      ).toMatchObject({
        label: "Invalid Date",
        color: "purple",
        description: "Device reporting an invalid date.",
      });
    });

    it("returns live when raw and calibrated data are online", () => {
      expect(getDeviceStatus(true, true)).toMatchObject({
        label: "Live",
        color: "green",
      });
    });

    it("returns awaiting calibration when raw data is online but calibrated data is offline", () => {
      expect(getDeviceStatus(false, true)).toMatchObject({
        label: "Awaiting calibration",
        color: "blue",
      });
    });

    it("returns recently offline when raw data is offline but calibrated data is online", () => {
      expect(getDeviceStatus(true, false)).toMatchObject({
        label: "Recently offline",
        color: "yellow",
      });
    });

    it("returns offline for offline or unknown raw status", () => {
      expect(getDeviceStatus(false, false)).toMatchObject({
        label: "Offline",
        color: "gray",
      });
      expect(getDeviceStatus(false, undefined)).toMatchObject({
        label: "Offline",
        color: "gray",
      });
    });
  });

  describe("getStatusExplanation", () => {
    it("explains each status label", () => {
      expect(getStatusExplanation("Live")).toContain("Sending readings now");
      expect(getStatusExplanation("Awaiting calibration")).toContain("calibrated data isn't ready");
      expect(getStatusExplanation("Recently offline")).toContain("Stopped sending readings");
      expect(getStatusExplanation("Offline")).toContain("Not sending readings");
      expect(getStatusExplanation("Invalid Date")).toContain("not valid");
    });

    it("keeps API field names out of the explanations", () => {
      const labels = ["Live", "Awaiting calibration", "Recently offline", "Offline"] as const;
      labels.forEach((label) => {
        expect(getStatusExplanation(label)).not.toMatch(/rawOnlineStatus|isOnline/);
      });
    });

    it("returns future and invalid date explanations when date checks fail", () => {
      expect(
        getStatusExplanation("Live", {
          message: "JUN 28 2026, 12:06 PM",
          isError: true,
          errorType: "future",
        })
      ).toContain("invalid future date");

      expect(
        getStatusExplanation("Live", {
          message: "Invalid date",
          isError: true,
          errorType: "invalid",
        })
      ).toContain("invalid date: Invalid date");
    });
  });

  describe("getDateValidHint", () => {
    it("returns a Clock Error hint for future_timestamp", () => {
      expect(getDateValidHint("future_timestamp")).toEqual({
        label: "Clock Error",
        description: expect.stringContaining("future"),
      });
    });

    it("returns a Timestamp Error hint for invalid_format", () => {
      expect(getDateValidHint("invalid_format")).toEqual({
        label: "Timestamp Error",
        description: expect.any(String),
      });
    });

    it("returns null for valid", () => {
      expect(getDateValidHint("valid")).toBeNull();
    });

    it("returns null for unknown", () => {
      expect(getDateValidHint("unknown")).toBeNull();
    });

    it("returns null when dateValidStatus is undefined", () => {
      expect(getDateValidHint(undefined)).toBeNull();
    });
  });

  it("exposes badge classes for every status color used by utilities", () => {
    expect(badgeColorClasses).toMatchObject({
      green: expect.any(String),
      blue: expect.any(String),
      yellow: expect.any(String),
      gray: expect.any(String),
      red: expect.any(String),
      purple: expect.any(String),
    });
  });
});
