import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBOMForecast, mergeBOMForecast } from '../src/utils/bom-forecast';

const NOW = Date.parse('2026-12-14T05:40:00Z');
const hour = (time_utc: string, temp_cel = 30) => ({
  time_utc,
  atm: { surf_air: { temp_cel, temp_dew_pt_cel: 19.4, hum_relative_percent: 37.2, wind: { speed_10m_avg_mps: 5 } } }
});
const hourly = {
  fcst: [{ '1hourly': [hour('2026-12-14T04:00:00Z'), hour('2026-12-14T05:00:00Z', 36.4), hour('2026-12-14T06:00:00Z')] }]
};
const threeHourly = {
  fcst: [{
    '3hourly': [{
      start_time_utc: '2026-12-14T03:00:00Z',
      end_time_utc: '2026-12-14T06:00:00Z',
      atm: { surf_air: { precip: { precip_any_probability_percent: 34 } } }
    }]
  }]
};
const place = { coordinate_information: { gridcells: { forecast: { x: 656, y: 224 } }, timezone: 'Australia/Sydney' } };

describe('mergeBOMForecast', () => {
  it('drops past hours and maps fields, converting wind to km/h', () => {
    const rows = mergeBOMForecast(hourly, threeHourly, NOW);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      time: '2026-12-14T05:00:00Z', temp: 36.4, relative_humidity: 37.2, dewpoint: 19.4,
      wind: { speed_kilometre: 18 }, rain: { chance: 34 }
    });
  });

  it('treats the period end as exclusive and leaves unmatched rain chance null', () => {
    expect(mergeBOMForecast(hourly, threeHourly, NOW)[1].rain.chance).toBeNull();
    expect(mergeBOMForecast(hourly, null, NOW)[0].rain.chance).toBeNull();
  });

  it('caps at 72 hours', () => {
    const many = Array.from({ length: 100 }, (_, i) => hour(new Date(Date.parse('2026-12-14T05:00:00Z') + i * 36e5).toISOString()));
    expect(mergeBOMForecast({ fcst: [{ '1hourly': many }] }, null, NOW)).toHaveLength(72);
  });
});

describe('fetchBOMForecast', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  const stub = (threeHourlyStatus: number, placeStatus = 200) => {
    vi.useFakeTimers({ now: NOW });
    const mock = vi.fn(async (url: string) => {
      if (url.includes('/places/search')) return new Response(JSON.stringify(place), { status: placeStatus });
      if (url.includes('/1hourly/656/224')) return new Response(JSON.stringify(hourly));
      return new Response(JSON.stringify(threeHourly), { status: threeHourlyStatus });
    });
    vi.stubGlobal('fetch', mock);
    return mock;
  };

  it('looks up the grid cell with a quoted lon,lat coordinate', async () => {
    const mock = stub(200);
    const result = await fetchBOMForecast(-33.8018, 151.1254);
    expect(new URL(mock.mock.calls[0][0]).searchParams.get('coordinate')).toBe('"151.125,-33.802"');
    expect(result).toMatchObject({ status: 200, error: null });
    expect(result.data).toHaveLength(2);
  });

  it('still returns hours when the 3-hourly request fails', async () => {
    stub(500);
    const result = await fetchBOMForecast(-33.8018, 151.1254);
    expect(result.data?.[0]).toMatchObject({ temp: 36.4, rain: { chance: null } });
  });

  it('reports the HTTP status instead of throwing', async () => {
    stub(200, 403);
    const result = await fetchBOMForecast(-33.8018, 151.1254);
    expect(result).toMatchObject({ status: 403, data: null });
    expect(result.error).toContain('403');
  });
});
