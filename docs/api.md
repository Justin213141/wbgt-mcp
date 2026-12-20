# WBGT API

Routes and MCP tools are defined in `src/index.ts`. All REST endpoints are `GET`, return JSON and allow any origin. Default location is Sydney.

## MCP tools

Connect with the SSE transport at `/sse` or `/mcp`.

| Tool | Parameters |
|------|------------|
| `get_current_wbgt` | none (Sydney) |
| `get_wbgt_forecast` | none (Sydney, 72 hours) |
| `get_observations` | `latitude`, `longitude`, `start_time`, `end_time` (all optional) |
| `get_historic_observations` | `start_date`, `end_date` (`YYYY-MM-DD`, required); `start_time`, `end_time`, `latitude`, `longitude`, `timezone` (optional) |

## REST endpoints

### GET /api/current

Current conditions in Sydney from the latest BOM reading. Takes no parameters.

```json
{
  "success": true,
  "data": {
    "timestamp": "2026-12-14T16:30:00",
    "temperature": 30.2,
    "humidity": 55,
    "dew_point": 20.1,
    "wind_speed_ms": 2.1,
    "solar_radiation": 420,
    "cloud_cover": 20,
    "uv_index": 4.2,
    "wbgt": 27.2,
    "esi": 26.1,
    "apparent_temp": 31.5,
    "source": "BOM: <station> + satellite"
  },
  "timestamp": "2026-12-14T05:31:00.000Z",
  "note": "Current WBGT conditions in Sydney"
}
```

`data` is `null` when BOM has no readings. `solar_radiation_warning` appears when Open-Meteo is unavailable; solar radiation is then 0 and daytime WBGT is understated.

### GET /api/forecast

72-hour forecast for Sydney. Takes no parameters. `data` is an array of hourly records with `localTimestamp`, `temperature`, `humidity`, `dew_point`, `wind_speed_ms`, `solar_radiation`, `cloud_cover`, `uv_index`, `wbgt`, `esi`, `apparent_temp`, `rain_chance` and `source`. The response also has `count` and a `debug` object with upstream statuses and errors.

### GET /api/observations

BOM and Open-Meteo observations for the past 72 hours.

| Parameter | Notes |
|-----------|-------|
| `latitude`, `longitude` | Optional. The nearest BOM station within 50 km is used, otherwise Open-Meteo only |
| `start_time`, `end_time` | Optional. With both, returns one record of maximum values in the window |
| `timezone` | Optional, default `Australia/Sydney` |

A `start_time` more than 365 days old returns 400 `USE_HISTORIC_ENDPOINT`. Record timestamps are `DD/MM/YYYY, HH:MM:SS`.

### GET /api/historic_observations

NOAA ISD weather (Open-Meteo archive as fallback) with satellite solar radiation (archive as fallback).

| Parameter | Notes |
|-----------|-------|
| `start_date`, `end_date` | Required, `YYYY-MM-DD`. `end_date` must be before today |
| `start_time`, `end_time` | Optional, `YYYY-MM-DDTHH:MM:SS`. With both, returns maximum values in the window, or a neighbouring record if the window has none |
| `latitude`, `longitude` | Optional |
| `timezone` | Optional IANA name, default `auto` (local time of the coordinates) |

```
/api/historic_observations?start_date=2025-11-15&end_date=2025-11-15&latitude=-33.8018&longitude=151.1254
```

### GET /api/VC_observations and /api/meteostat_observations

Observations from Visual Crossing or Meteostat combined with Open-Meteo satellite radiation. Both take optional `latitude`, `longitude`, `start_time` and `end_time`; the date range defaults to the last 3 days. Visual Crossing needs `VISUAL_CROSSING_API_KEY` on the Worker.

### Other routes

- `GET /api` (also `/`): endpoint list
- `GET /api/health` (also `/health`): `{ "status": "ok", "service": ..., "timestamp": ... }`
- `GET /api/docs/openapi.yaml`, `/api/docs/openapi.json`: partial OpenAPI documents, written inline in `src/index.ts`
- `/api/v1/{current,forecast,observations,historic_observations,health}`: deprecated aliases

## Errors

```json
{
  "success": false,
  "error": { "code": "ENDPOINT_NOT_FOUND", "message": "...", "details": {} },
  "timestamp": "2026-12-14T05:31:00.000Z",
  "path": "/api/unknown"
}
```

| Code | Status |
|------|--------|
| `MISSING_REQUIRED_PARAMETERS`, `USE_HISTORIC_ENDPOINT` | 400 |
| `ENDPOINT_NOT_FOUND` | 404 |
| `VISUAL_CROSSING_API_KEY_MISSING`, `VC_OBSERVATIONS_FETCH_FAILED`, `METEOSTAT_OBSERVATIONS_FETCH_FAILED`, `FETCH_FAILED`, `INTERNAL_SERVER_ERROR` | 500 |

See [CHANGELOG.md](../CHANGELOG.md) for version history.
