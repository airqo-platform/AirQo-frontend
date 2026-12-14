---
sidebar_position: 3
sidebar_label: Monitor Details
---

# Monitor Details

Fetches the full profile for one monitor — this is what fills the detail panel when a user clicks a pin on an Africa Network Map.

---

## Get a single monitor

```http
GET /api/v2/devices/network-coverage/monitors/{monitorId}?token={SECRET_TOKEN}
```

**Path parameters**

| Parameter | Description |
|-----------|-------------|
| `monitorId` | The `id` of a monitor from the summary or country-monitors response, or the `monitorId` returned by a [community registry submission](./community-registry.md#reading-the-monitor-back) |

**Query parameters**

| Parameter | Type | Description |
|-----------|------|-------------|
| `token` | string | Required |
| `unsetAsNull` | boolean | Optional. Defaults to `false`. When `true`, an unrecorded `publicData` or `lastActive` comes back as `null` instead of a stand-in value. Other fields, including `manufacturer`, are unaffected and may still be `""`. See [Unrecorded values](./monitor-details.md#unrecorded-values). |

**Example**

```bash
curl "https://api.airqo.net/api/v2/devices/network-coverage/monitors/66f4a2b3c4d5e6f7a8b9c0d2?token={SECRET_TOKEN}"
```

**Example response**

```json
{
  "success": true,
  "message": "Successfully retrieved monitor",
  "monitor": {
    "id": "66f4a2b3c4d5e6f7a8b9c0d2",
    "name": "US Embassy Kampala",
    "city": "Kampala",
    "country": "Uganda",
    "countryId": "uganda",
    "iso2": "UG",
    "latitude": 0.3123,
    "longitude": 32.5811,
    "type": "Reference",
    "status": "active",
    "lastActive": "2025-09-28T07:30:00.000Z",
    "network": "us-embassy",
    "operator": "US Department of State",
    "equipment": "BAM 1022",
    "manufacturer": "Met One Instruments",
    "pollutants": ["PM2.5"],
    "resolution": "Hourly",
    "transmission": "Fiber",
    "site": "US Embassy compound",
    "landUse": "Institutional",
    "deployed": "2019-03-01",
    "calibrationLastDate": "",
    "calibrationMethod": "",
    "uptime30d": "",
    "publicData": "Yes",
    "organisation": "US Department of State",
    "coLocation": "Not available",
    "coLocationNote": "",
    "viewDataUrl": "https://airnow.gov"
  }
}
```

This particular monitor is a reference instrument run by the US Department of State. A monitor from any other network, AirQo's included, has exactly the same shape, so your client code doesn't need to special-case who runs a monitor.

**Monitor fields**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Monitor identifier |
| `name` | string | Monitor / site name |
| `city`, `country`, `countryId`, `iso2` | string | Location context — `countryId` matches the `id` used in [Monitors & Countries](./monitors-and-countries.md) |
| `latitude`, `longitude` | number | Coordinates used to place the pin |
| `type` | `Reference` \| `LCS` \| `Inactive` | Hardware category |
| `status` | `active` \| `inactive` | Current operational status |
| `lastActive` | string (ISO date) \| `null` | Last time the monitor reported data. If the monitor has never reported, the default response returns a stand-in: for AirQo-network monitors, the time the site's record was last updated (which can look recent even when the monitor isn't reporting); for community-registry monitors, `""`. With `unsetAsNull=true` it is `null` instead. |
| `network` | string | The operating network — matches a value in `meta.availableNetworks` from the summary endpoint |
| `operator`, `organisation` | string | Who runs the monitor |
| `equipment`, `manufacturer` | string | Hardware details. When no manufacturer is recorded, `manufacturer` is filled from the `network` where the network identifies one — see [Manufacturer from network](#manufacturer-from-network). Otherwise `""`. |
| `pollutants` | string[] | Pollutants measured, e.g. `["PM2.5", "PM10"]` |
| `resolution` | string | Sampling/reporting frequency, e.g. `"Hourly"` |
| `transmission` | string | How data reaches the server, e.g. `"GSM"` |
| `site`, `landUse` | string | Physical site description |
| `deployed` | string | Deployment date |
| `calibrationLastDate`, `calibrationMethod` | string | Calibration history |
| `uptime30d` | string | Rolling 30-day uptime, e.g. `"96%"` |
| `publicData` | `Yes` \| `No` \| `null` | Whether this monitor's readings are publicly viewable. If this was never recorded, the default response returns `"No"`; with `unsetAsNull=true` it is `null`. Exception: a [community-registry](./community-registry.md) entry submitted without `publicData` is saved as `"No"`, so it reads back as `"No"` even with `unsetAsNull=true`. For those entries, `"No"` doesn't necessarily mean the submitter chose it. |
| `coLocation`, `coLocationNote` | string | Co-location details, if any |
| `viewDataUrl` | string | Link to view this monitor's live data, when `publicData` is `Yes` |

### Unrecorded values

By default, an unrecorded `publicData` or `lastActive` comes back as a stand-in, so existing integrations keep working unchanged. Send `unsetAsNull=true` to get `null` for these two fields instead:

| Field | Default (`unsetAsNull` omitted or `false`) | With `unsetAsNull=true` |
|-------|--------------------------------------------|-------------------------|
| `publicData` | `"No"` | `null`, except community-registry entries submitted without it, which read back as `"No"` |
| `lastActive` | Site record's last-updated time (AirQo network) or `""` (community registry) | `null` |

`unsetAsNull` changes only these two fields. Other fields with no recorded value keep their usual stand-in, for example `manufacturer` stays `""` when its network doesn't identify one.

`unsetAsNull` is also accepted by the [summary, country-monitors](./monitors-and-countries.md) and [CSV export](./csv-export.md) endpoints. We recommend it for map and dashboard clients that should show "Not listed" or "Unknown" rather than a default that could mislead.

### Manufacturer from network

When a monitor has no recorded manufacturer, `manufacturer` is filled from its `network`, with or without `unsetAsNull`. A recorded manufacturer always takes priority. If the network doesn't identify a manufacturer, the value stays `""`.

| `network` | `manufacturer` |
|-----------|----------------|
| `airgradient` | AirGradient |
| `iqair` | IQAir |
| `clarity` | Clarity |
| `metone` | Met One |
| `airbeam` | AirBeam |
| `airly` | Airly |
| `plumelabs` | Plume Labs |
| `airqo` | AirQo — low-cost (`LCS`) monitors only. AirQo sites also host reference monitors from other manufacturers, so those stay `""` unless a manufacturer is recorded. |

:::note Coordinate approximation
Like the rest of the API, coordinates for AirQo-owned sites are subject to the [~0.5 km privacy approximation](../../data-access/researchers-guide/location-approximation.md). Monitors contributed by other operators via the [community registry](./community-registry.md) are not adjusted.
:::

---

## Next steps

- [Back to country monitor lists →](./monitors-and-countries.md)
- [Pull aggregate impact statistics →](./impact-statistics.md)
