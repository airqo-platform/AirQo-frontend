# Vertex Device Status Guide

This document defines the current logic used to determine a device's status in Vertex.

## Core Concept

Our logic is based on two independent boolean fields from the API:

### 1. rawOnlineStatus (Raw Data)

- **What it means:** Is the device sending raw, unprocessed data to the cloud?
- **Values:** Sending (true) / Not sending (false)

### 2. isOnline (Calibrated Data)

- **What it means:** Is processed, calibrated data available for use?
- **Values:** Data Ready (true) / Processing or No Data (false)

These fields are independent. For example, a device can be transmitting raw data (`rawOnlineStatus: true`) while the calibrated data is still processing (`isOnline: false`).

## Status Definitions

The combination of these two fields determines the device's primary status. Each device has exactly one status, so the four counts add up to the total:

| Status | Color | rawOnlineStatus (Raw Data) | isOnline (Calibrated Data) | Name in the API and `?status=` filters | Meaning |
|--------|-------|----------------------------|----------------------------|----------------------------------------|---------|
| **Live** | Green | true (Sending) | true (Data Ready) | `operational` | Sending readings, and recent data is ready to use. |
| **Awaiting calibration** | Blue | true (Sending) | false (Processing) | `transmitting` | Sending readings, but recent calibrated data isn't ready yet. |
| **Recently offline** | Yellow | false (Not sending) | true (Data Ready) | `data_available` | Stopped sending readings in the last few hours. The latest data can still be used. |
| **Offline** | Gray | false (Not sending) | false (No Data) | `not_transmitting` | Not sending readings, and there is no recent data. |

The Sites page is the exception on filter names: its URLs use hyphens (`data-available`, `not-transmitting`).

Until December 2026 these statuses were labelled Operational, Transmitting, Data Available and Not Transmitting. "Transmitting" and "Data Available" read as if they included the Operational devices, which they never did.

## Special Case: Invalid Date

| Status | Color | Logic |
|--------|-------|-------|
| **Invalid Date** | Purple | This status appears if the device reports a `lastActive` timestamp that is more than 5 minutes in the future. This indicates a device-level clock or configuration error and overrides the logic above. |
