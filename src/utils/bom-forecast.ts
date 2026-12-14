/**
 * BOM hourly forecast from the API behind www.bom.gov.au.
 *
 * Undocumented, so it may change without notice. It replaced
 * api.weather.bom.gov.au, which has returned 403 since 2026-12-09. Best
 * description: "api doc/NewAPI.md" in github.com/bremor/bureau_of_meteorology
 */

const BOM_API = 'https://api.bom.gov.au/apikey/v1';
const FORECAST_HOURS = 72;
const HOUR_MS = 60 * 60 * 1000;

/** One forecast hour. Null means BOM gave no value. */
export interface BOMForecastHour {
  time: string; // UTC, e.g. 2026-12-14T05:00:00Z
  temp: number | null;
  relative_humidity: number | null;
  dewpoint: number | null;
  wind: { speed_kilometre: number | null };
  rain: { chance: number | null };
}

export interface BOMForecastResult {
  status: number; // HTTP status of the first failed required request, otherwise 200
  data: BOMForecastHour[] | null;
  error: string | null;
}

class BOMApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

async function getJson(path: string, params: Record<string, string>): Promise<any> {
  const response = await fetch(`${BOM_API}/${path}?${new URLSearchParams(params)}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; WBGT-MCP/1.0)',
      Accept: 'application/json'
    },
    // Edge-cache for as long as BOM's own Cache-Control allows
    cf: { cacheEverything: true }
  } as RequestInit);
  if (!response.ok) {
    const body = (await response.text()).slice(0, 300);
    throw new BOMApiError(response.status, `BOM API error: ${response.status} ${response.statusText} - ${body}`);
  }
  return response.json();
}

/**
 * Join the 1-hourly payload (temperature, humidity, wind) to the 3-hourly one,
 * which is the only source of rain chance.
 */
export function mergeBOMForecast(hourly: any, threeHourly: any, now: number = Date.now()): BOMForecastHour[] {
  const currentHour = Math.floor(now / HOUR_MS) * HOUR_MS;
  const periods = (threeHourly?.fcst ?? [])
    .flatMap((day: any) => day['3hourly'] ?? [])
    .map((p: any) => ({
      start: Date.parse(p.start_time_utc),
      end: Date.parse(p.end_time_utc),
      rainChance: p.atm?.surf_air?.precip?.precip_any_probability_percent ?? null
    }));

  return (hourly?.fcst ?? [])
    .flatMap((day: any) => day['1hourly'] ?? [])
    .filter((h: any) => Date.parse(h.time_utc) >= currentHour)
    .slice(0, FORECAST_HOURS)
    .map((h: any) => {
      const time = Date.parse(h.time_utc);
      const air = h.atm?.surf_air ?? {};
      const windMs = air.wind?.speed_10m_avg_mps ?? null;
      return {
        time: h.time_utc,
        temp: air.temp_cel ?? null,
        relative_humidity: air.hum_relative_percent ?? null,
        dewpoint: air.temp_dew_pt_cel ?? null,
        wind: { speed_kilometre: windMs === null ? null : windMs * 3.6 },
        rain: { chance: periods.find((p: any) => p.start <= time && time < p.end)?.rainChance ?? null }
      };
    });
}

/** Fetch up to 72 hours of forecast for a point. Never throws. */
export async function fetchBOMForecast(lat: number, lon: number): Promise<BOMForecastResult> {
  try {
    // Forecasts are addressed by grid cell. The quotes around the coordinate are required.
    const place = await getJson('locations/places/search', {
      coordinate: `"${lon.toFixed(3)},${lat.toFixed(3)}"`,
      filter: 'type:place,nearby_type:bom_stn',
      radius: '100000',
      'website-sort': 'true'
    });
    const grid = place.coordinate_information?.gridcells?.forecast ?? place.place?.gridcells?.forecast;
    if (grid?.x == null || grid?.y == null) {
      throw new BOMApiError(502, `BOM API error: no forecast grid cell for ${lat}, ${lon}`);
    }
    const timezone = place.coordinate_information?.timezone ?? 'Australia/Sydney';

    const [hourly, threeHourly] = await Promise.all([
      getJson(`forecasts/1hourly/${grid.x}/${grid.y}`, { timezone }),
      // Only rain chance depends on this, so carry on without it
      getJson(`forecasts/3hourly/${grid.x}/${grid.y}`, { timezone }).catch((error: Error) => {
        console.warn(`[fetchBOMForecast] rain chance unavailable: ${error.message}`);
        return null;
      })
    ]);
    const data = mergeBOMForecast(hourly, threeHourly);
    if (data.length === 0) {
      throw new BOMApiError(502, 'BOM API error: response had no forecast hours');
    }
    return { status: 200, data, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { status: error instanceof BOMApiError ? error.status : 502, data: null, error: message };
  }
}
