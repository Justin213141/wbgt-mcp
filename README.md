# WBGT MCP Server

A Cloudflare Worker that calculates Wet-Bulb Globe Temperature (WBGT), a heat stress index, using the Kong et al. method. It serves MCP tools and a REST API.

## Quick start

```bash
bun install
bun run dev      # local server (wrangler dev)
bun run deploy   # deploy to Cloudflare Workers; needs a Cloudflare account
```

`/api/VC_observations` needs a Visual Crossing API key. Put `VISUAL_CROSSING_API_KEY=...` in `.dev.vars` for local development, or set it on the deployed Worker with `bunx wrangler secret put VISUAL_CROSSING_API_KEY`. The other endpoints need no key.

## MCP

The server is remote and uses the SSE transport at `/sse` (also `/mcp`). For a local `bun run dev` server:

```json
{
  "mcpServers": {
    "wbgt": {
      "type": "sse",
      "url": "http://localhost:8787/sse"
    }
  }
}
```

| Tool | Returns |
|------|---------|
| `get_current_wbgt` | Current conditions in Sydney |
| `get_wbgt_forecast` | 72-hour forecast for Sydney |
| `get_observations` | Past 72 hours; optional `latitude`, `longitude`, and `start_time`/`end_time` for the maximum over an activity window |
| `get_historic_observations` | Past date range (`start_date`, `end_date`, not including today); optional location, `timezone` and time window |

The REST endpoints are described in [docs/api.md](docs/api.md).

## Data sources

- Bureau of Meteorology (BOM): station observations and hourly forecast
- Open-Meteo: solar radiation, supporting weather fields, air quality, archive
- NOAA ISD: historic station observations
- Visual Crossing and Meteostat: separate observation endpoints

## Numerical safeguards

The calculation applies a 1.0 m/s floor to 10 m wind speed, a 5.0 W/(m²·K) floor to heat transfer terms, a 0.5 floor to the cosine of the solar zenith angle, and bounds natural wet bulb temperature between dew point and air temperature. WBGT is `0.7 × Tnw + 0.2 × Tg + 0.1 × Ta`. See [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) for the method.

## Development

```bash
bunx vitest run --reporter=default   # tests
bun run type-check
bunx biome lint
bunx biome format --write <files>
```

Known baseline failures and other pitfalls are listed in [CLAUDE.md](CLAUDE.md).

## References

- Kong, Q., & Huber, M. (2022). Explicit calculations of Wet Bulb Globe Temperature compared with approximations and why it matters for labor productivity. Earth's Future.
- A copy of the Kong et al. paper on the zero-iteration implementation is in `docs/`.
- ISO 7243: Hot environments, estimation of heat stress
