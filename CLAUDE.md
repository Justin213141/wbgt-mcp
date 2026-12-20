# WBGT MCP Server

Cloudflare Worker that calculates Wet-Bulb Globe Temperature (Kong et al. method) and serves it as MCP tools (`/sse`, `/mcp`, both SSE transport) and as a REST API under `/api`. Routes and tool definitions are in `src/index.ts`.

## Commands

```bash
bun run dev                              # wrangler dev
bun run deploy                           # wrangler deploy; confirm with the user first
bunx vitest run --reporter=default       # tests
bun run type-check                       # tsc --noEmit
bunx biome lint                          # lint (src/ only)
bunx biome format --write <files>        # format the files you touched
```

- `bun run test` fails here with `EACCES ... /home/justin` because the tdd-guard reporter in `vitest.config.ts` has that path hard-coded; `--reporter=default` bypasses it. `bun test` is Bun's own runner, not Vitest.
- Git worktrees live under `.claude/worktrees/`, and Vitest in the main checkout collects their tests too. Add `--exclude '**/.claude/**'` there.
- Tests, type-check, lint and format all had failures before December 2026 work began (at commit 6e8cc5f: 28 failing tests, 34 type errors). Compare against a baseline from before your change instead of expecting a clean run.
- `bun run format` rewrites most of `src/`, so format only your own files.
- Passing tests do not show that the upstream APIs still respond as expected. For changes to fetching or routing, also call the affected endpoint under `bun run dev`.

## Code that the Worker does not run

`src/services/weather/` (two-tier solar radiation service), `src/utils/weatherzone-fetcher.ts` and `src/api/http/` (middleware and query schemas) are not imported by `src/index.ts`; only tests use them or nothing does. A fix made there does not change behaviour. The live paths are in `src/index.ts`, `src/utils/historical-fetcher.ts` and `src/utils/bom-forecast.ts`.

The OpenAPI documents served at `/api/docs/openapi.*` are inline strings in `src/index.ts`, separate from `openapi.yaml`.

## Data sources as wired

- Current and recent observations: BOM station JSON (nearest within 50 km) plus Open-Meteo forecast API with `past_days=3`.
- Forecast: BOM hourly API (`bom-forecast.ts`; undocumented, may change without notice) plus Open-Meteo. Request `forecast_days=4`, because 72 hours from now runs into a fourth day and hours without solar data count as zero sun.
- Historic: NOAA ISD weather (falls back to the Open-Meteo archive) plus Open-Meteo `satellite_radiation_seamless` (falls back to archive radiation).
- `/api/VC_observations` needs `VISUAL_CROSSING_API_KEY` (`.dev.vars` locally, `wrangler secret put` when deployed). `/api/meteostat_observations` uses Meteostat.

## Pitfalls

- BOM `local_date_time` is Sydney local time. Reading it as UTC and converting again shifted current conditions overnight and set daytime solar radiation to 0.
- Do not detect ISO dates in scraped text with `dateText.includes('T')`; it matches timezone abbreviations such as "AEDT". Match the full `YYYY-MM-DDTHH:MM` pattern.
- In the solar radiation service, request both models in one satellite API call (`models=satellite_radiation_seamless,best_match`) rather than sequential calls.
- Do not use the Open-Meteo archive API for dates within the last 5 days; it returns 400/429.
- The numerical safeguards in `src/calculations/` (1.0 m/s floor on 10 m wind, 5.0 W/(m²·K) floor on heat transfer, 0.5 floor on cos(zenith), natural wet bulb bounded by dew point) prevent divergence at low wind and low sun. Keep them when changing the formulas.
- `src/index.ts` declares its own copies of some physical constants, such as `GLOBE_DIAMETER`; change them together with `src/constants/physical.constants.ts`.
