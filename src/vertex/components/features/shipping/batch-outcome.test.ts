import { AxiosError, AxiosHeaders } from "axios";
import { describe, it, expect } from "vitest";
import type { CreateShippingBatchResponse } from "@/app/types/devices";
import {
  buildOutcomeCsv,
  outcomeCsvFileName,
  outcomeFromError,
  outcomeFromResponse,
} from "./batch-outcome";

const prepared = (device_name: string) => ({
  device_name,
  claim_token: "TOKEN",
  qr_code_data: {},
  qr_code_image: "",
});

function response(): CreateShippingBatchResponse {
  return {
    success: true,
    message: "Shipping batch 'Kenya 01' created successfully. 2 devices prepared, 2 failed.",
    batch_creation_results: {
      batch: {
        _id: "b1",
        batch_name: "Kenya 01",
        device_count: 2,
        device_names: ["airqo_1", "airqo_2"],
        createdAt: "2026-12-11T00:00:00.000Z",
        updatedAt: "2026-12-11T00:00:00.000Z",
      },
      successful_preparations: [prepared("airqo_1"), prepared("airqo_2")],
      failed_preparations: [
        { device_name: "airqo_x", error: "Device not found" },
        { device_name: "airqo_3", error: "" },
      ],
      summary: { total_requested: 4, successful_count: 2, failed_count: 2 },
    },
  };
}

function badRequest(data: unknown) {
  const headers = new AxiosHeaders();
  return new AxiosError("Request failed with status code 400", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 400,
    statusText: "Bad Request",
    headers,
    config: { headers },
    data,
  });
}

describe("batch outcome", () => {
  it("reads prepared and failed devices from a created batch", () => {
    expect(outcomeFromResponse(response())).toEqual({
      batchName: "Kenya 01",
      prepared: ["airqo_1", "airqo_2"],
      failed: [
        { device_name: "airqo_x", error: "Device not found" },
        { device_name: "airqo_3", error: "No reason given by the server" },
      ],
    });
  });

  it("reads the failures from the 400 sent when no device could be prepared", () => {
    const error = badRequest({
      success: false,
      message: "No devices could be prepared for shipping.",
      errors: {
        failed_preparations: [
          { device_name: "airqo_9", error: "Device is currently deployed and cannot be prepared for shipping" },
        ],
      },
    });
    expect(outcomeFromError(error)).toEqual({
      batchName: null,
      prepared: [],
      failed: [
        { device_name: "airqo_9", error: "Device is currently deployed and cannot be prepared for shipping" },
      ],
    });
  });

  it("ignores errors that carry no per-device failures", () => {
    expect(outcomeFromError(badRequest({ message: "Batch name already exists" }))).toBeNull();
    expect(outcomeFromError(new Error("offline"))).toBeNull();
  });

  it("writes failed rows first, quoting reasons that contain commas", () => {
    const csv = buildOutcomeCsv({
      batchName: "Kenya 01",
      prepared: ["airqo_1"],
      failed: [{ device_name: "airqo_x", error: "Recall it, then retry" }],
    });
    expect(csv).toBe(
      'Device,Result,Reason\nairqo_x,Failed,"Recall it, then retry"\nairqo_1,Prepared,\n'
    );
  });

  it("keeps formula-like values as plain text", () => {
    const csv = buildOutcomeCsv({
      batchName: "Kenya 01",
      prepared: ["+cmd", "-1"],
      failed: [{ device_name: "=1+1", error: "@SUM(A1), then =A2" }],
    });
    expect(csv).toBe(
      "Device,Result,Reason\n" +
        "'=1+1,Failed,\"'@SUM(A1), then =A2\"\n" +
        "'+cmd,Prepared,\n" +
        "'-1,Prepared,\n"
    );
  });

  it("names the file after the batch", () => {
    expect(outcomeCsvFileName({ batchName: "Kenya Batch #01", prepared: [], failed: [] })).toBe(
      "shipping-batch-kenya-batch-01.csv"
    );
    expect(outcomeCsvFileName({ batchName: null, prepared: [], failed: [] })).toBe(
      "shipping-batch-not-created.csv"
    );
  });
});
