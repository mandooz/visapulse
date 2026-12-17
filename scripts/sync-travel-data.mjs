import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');

const PASSPORTS_PATH = path.join(DATA_DIR, 'passports.json');
const DESTINATIONS_PATH = path.join(DATA_DIR, 'destinations.json');
const FX_PATH = path.join(DATA_DIR, 'fx-rates.json');
const WEATHER_PATH = path.join(DATA_DIR, 'live-weather.json');

const FX_API_URL = 'https://open.er-api.com/v6/latest/USD';
const OPEN_METEO_BASE = 'https://api.open-meteo.com/v1/forecast';
const BATCH_SIZE = 12;

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

async function fetchJsonWithRetry(url, retries = 2) {
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'VisaPulse-SyncBot/1.0 (+https://visapulse.org)' },
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 750 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

function mapWmoCode(code) {
  if (code === 0) return 'Clear Sky';
  if (code === 1 || code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain Showers';
  if (code >= 85 && code <= 86) return 'Snow Showers';
  if (code >= 95 && code <= 99) return 'Thunderstorm';
  return 'Fair';
}

function getIsoWeekNumber(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

async function syncFxRates(passports, destinations) {
  const existing = readJson(FX_PATH);
  const neededCurrencies = new Set(['USD']);
  for (const p of passports) neededCurrencies.add(p.homeCurrency);
  for (const d of destinations) neededCurrencies.add(d.currency);

  console.log(`[FX] Fetching live USD rates from ${FX_API_URL}...`);
  const payload = await fetchJsonWithRetry(FX_API_URL);

  if (payload.result !== 'success' || !payload.rates) {
    throw new Error('Open-ER API returned an unexpected payload');
  }

  const nextRates = {};
  const sortedCodes = Array.from(neededCurrencies).sort();
  let updatedCount = 0;

  for (const code of sortedCodes) {
    const liveVal = payload.rates[code];
    if (typeof liveVal === 'number' && Number.isFinite(liveVal) && liveVal > 0) {
      nextRates[code] = Number(liveVal.toFixed(liveVal >= 100 ? 2 : 4));
      updatedCount += 1;
    } else if (typeof existing.rates[code] === 'number') {
      console.warn(`[FX] Currency ${code} missing in live feed; keeping cached rate.`);
      nextRates[code] = existing.rates[code];
    } else {
      throw new Error(`Required currency ${code} missing from both live feed and cache`);
    }
  }

  const nextFx = {
    base: 'USD',
    updatedAt: new Date().toISOString(),
    source: 'open.er-api.com',
    rates: nextRates,
    baselineRates: existing.baselineRates,
  };

  writeJson(FX_PATH, nextFx);
  console.log(`[FX] Updated ${updatedCount}/${sortedCodes.length} currencies cleanly.`);
}

async function syncOpenMeteoBatch(destinations) {
  const existing = fs.existsSync(WEATHER_PATH)
    ? readJson(WEATHER_PATH)
    : { updatedAt: '', source: 'open-meteo.com', lastBatchSlugs: [], snapshots: {} };

  const syncAll = process.argv.includes('--all');
  const weekNum = getIsoWeekNumber(new Date());
  const startIndex = ((weekNum - 1) * BATCH_SIZE) % destinations.length;

  const batch = [];
  if (syncAll) {
    batch.push(...destinations);
  } else {
    for (let i = 0; i < Math.min(BATCH_SIZE, destinations.length); i += 1) {
      batch.push(destinations[(startIndex + i) % destinations.length]);
    }
  }

  console.log(
    `[Weather] Querying Open-Meteo for rotating batch (${batch.length} destinations, week #${weekNum})...`
  );

  const snapshots = { ...(existing.snapshots || {}) };
  const refreshedSlugs = [];

  // Process in polite chunks of 4 concurrent requests
  const chunkSize = 4;
  for (let i = 0; i < batch.length; i += chunkSize) {
    const chunk = batch.slice(i, i + chunkSize);
    const results = await Promise.all(
      chunk.map(async (dest) => {
        const url = `${OPEN_METEO_BASE}?latitude=${dest.lat}&longitude=${dest.lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`;
        const data = await fetchJsonWithRetry(url);
        const cur = data.current;
        if (!cur || typeof cur.temperature_2m !== 'number') {
          throw new Error(`Invalid Open-Meteo response for ${dest.slug}`);
        }
        return {
          slug: dest.slug,
          snapshot: {
            temperatureC: Number(cur.temperature_2m.toFixed(1)),
            humidityPct: Math.round(cur.relative_humidity_2m ?? 0),
            windKmh: Number((cur.wind_speed_10m ?? 0).toFixed(1)),
            weatherCode: Number(cur.weather_code ?? 0),
            condition: mapWmoCode(Number(cur.weather_code ?? 0)),
            observedAt: new Date().toISOString(),
          },
        };
      })
    );

    for (const item of results) {
      snapshots[item.slug] = item.snapshot;
      refreshedSlugs.push(item.slug);
    }
  }

  const nextWeather = {
    updatedAt: new Date().toISOString(),
    source: 'open-meteo.com',
    lastBatchSlugs: refreshedSlugs,
    snapshots,
  };

  writeJson(WEATHER_PATH, nextWeather);
  console.log(
    `[Weather] Saved live Open-Meteo snapshots for ${refreshedSlugs.length} destinations: ${refreshedSlugs.join(', ')}`
  );
}

async function main() {
  const passports = readJson(PASSPORTS_PATH);
  const destinations = readJson(DESTINATIONS_PATH);

  await syncFxRates(passports, destinations);
  await syncOpenMeteoBatch(destinations);
  console.log('[Done] Travel data sync completed successfully.');
}

main().catch((err) => {
  console.error('[Error] Sync failed:', err);
  process.exit(1);
});
