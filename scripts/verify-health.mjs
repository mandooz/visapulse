import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');

const VALID_VISA_STATUSES = new Set(['visa-free', 'voa', 'evisa', 'visa-required']);

function readJson(name) {
  const fullPath = path.join(DATA_DIR, name);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing required data file: ${fullPath}`);
  }
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

const errors = [];

function assert(cond, msg) {
  if (!cond) errors.push(msg);
}

try {
  const passports = readJson('passports.json');
  const destinations = readJson('destinations.json');
  const fx = readJson('fx-rates.json');
  const weather = readJson('live-weather.json');

  // 1. Validate Passports
  assert(Array.isArray(passports), 'passports.json must be an array');
  assert(passports.length === 20, `Expected exactly 20 passports, found ${passports.length}`);

  const passportCodes = new Set();
  const passportSlugs = new Set();

  for (const p of passports) {
    assert(typeof p.code === 'string' && p.code.length === 2, `Invalid passport code: ${p.code}`);
    assert(!passportCodes.has(p.code), `Duplicate passport code: ${p.code}`);
    passportCodes.add(p.code);

    assert(typeof p.slug === 'string' && p.slug.length > 0, `Invalid passport slug for ${p.code}`);
    assert(!passportSlugs.has(p.slug), `Duplicate passport slug: ${p.slug}`);
    passportSlugs.add(p.slug);

    assert(
      typeof p.homeCurrency === 'string' && p.homeCurrency.length === 3,
      `Invalid homeCurrency for ${p.code}: ${p.homeCurrency}`
    );
  }

  // 2. Validate Destinations
  assert(Array.isArray(destinations), 'destinations.json must be an array');
  assert(
    destinations.length === 40,
    `Expected exactly 40 destinations, found ${destinations.length}`
  );

  const destSlugs = new Set();
  const requiredCurrencies = new Set(['USD']);
  for (const p of passports) requiredCurrencies.add(p.homeCurrency);

  for (const d of destinations) {
    assert(typeof d.slug === 'string' && d.slug.length > 0, `Missing destination slug`);
    assert(!destSlugs.has(d.slug), `Duplicate destination slug: ${d.slug}`);
    destSlugs.add(d.slug);

    assert(
      typeof d.lat === 'number' && d.lat >= -90 && d.lat <= 90,
      `Invalid lat for ${d.slug}: ${d.lat}`
    );
    assert(
      typeof d.lon === 'number' && d.lon >= -180 && d.lon <= 180,
      `Invalid lon for ${d.slug}: ${d.lon}`
    );

    assert(
      Array.isArray(d.monthlyTempC) && d.monthlyTempC.length === 12,
      `${d.slug}: monthlyTempC must have 12 elements`
    );
    if (Array.isArray(d.monthlyTempC)) {
      for (const [m, t] of d.monthlyTempC.entries()) {
        assert(
          typeof t === 'number' && t >= -30 && t <= 55,
          `${d.slug}: invalid temp ${t} at month ${m}`
        );
      }
    }

    assert(
      Array.isArray(d.monthlyRainDays) && d.monthlyRainDays.length === 12,
      `${d.slug}: monthlyRainDays must have 12 elements`
    );
    if (Array.isArray(d.monthlyRainDays)) {
      for (const [m, r] of d.monthlyRainDays.entries()) {
        assert(
          typeof r === 'number' && r >= 0 && r <= 31,
          `${d.slug}: invalid rainDays ${r} at month ${m}`
        );
      }
    }

    const b = d.dailyBudgetUsd;
    assert(
      b &&
        typeof b.backpacker === 'number' &&
        typeof b.midrange === 'number' &&
        typeof b.comfort === 'number' &&
        b.backpacker > 0 &&
        b.backpacker < b.midrange &&
        b.midrange < b.comfort,
      `${d.slug}: invalid dailyBudgetUsd progression`
    );

    assert(
      typeof d.safetyScore === 'number' && d.safetyScore >= 1 && d.safetyScore <= 100,
      `${d.slug}: invalid safetyScore ${d.safetyScore}`
    );
    assert(typeof d.wifiMbps === 'number' && d.wifiMbps > 0, `${d.slug}: invalid wifiMbps`);
    assert(
      Array.isArray(d.highlights) && d.highlights.length === 3,
      `${d.slug}: highlights must contain exactly 3 items`
    );

    assert(
      typeof d.currency === 'string' && d.currency.length === 3,
      `${d.slug}: invalid currency ${d.currency}`
    );
    requiredCurrencies.add(d.currency);

    assert(
      d.visaByPassport && typeof d.visaByPassport === 'object',
      `${d.slug}: missing visaByPassport`
    );
    for (const code of passportCodes) {
      const rule = d.visaByPassport?.[code];
      assert(Boolean(rule), `${d.slug}: missing visa rule for passport ${code}`);
      if (rule) {
        assert(
          VALID_VISA_STATUSES.has(rule.status),
          `${d.slug}: invalid visa status "${rule.status}" for ${code}`
        );
        assert(
          typeof rule.stayDays === 'number' && rule.stayDays > 0,
          `${d.slug}: invalid stayDays for ${code}`
        );
      }
    }
  }

  // 3. Validate FX Rates
  assert(fx.base === 'USD', `fx-rates.json base must be USD, got ${fx.base}`);
  assert(!Number.isNaN(Date.parse(fx.updatedAt)), `fx-rates.json invalid updatedAt: ${fx.updatedAt}`);

  for (const cur of requiredCurrencies) {
    const rate = fx.rates?.[cur];
    const baseRate = fx.baselineRates?.[cur];
    assert(
      typeof rate === 'number' && Number.isFinite(rate) && rate > 0,
      `fx-rates.json missing valid live rate for ${cur}`
    );
    assert(
      typeof baseRate === 'number' && Number.isFinite(baseRate) && baseRate > 0,
      `fx-rates.json missing valid baselineRate for ${cur}`
    );
  }

  // 4. Validate Live Weather Snapshots
  assert(
    weather && typeof weather.snapshots === 'object',
    'live-weather.json must contain a snapshots object'
  );
  const snapshotSlugs = Object.keys(weather.snapshots || {});
  assert(
    snapshotSlugs.length > 0,
    'live-weather.json has 0 snapshots (run node scripts/sync-travel-data.mjs first)'
  );
  for (const slug of snapshotSlugs) {
    assert(destSlugs.has(slug), `live-weather.json contains unknown destination slug: ${slug}`);
    const snap = weather.snapshots[slug];
    assert(
      typeof snap.temperatureC === 'number' && Number.isFinite(snap.temperatureC),
      `Invalid temperatureC snapshot for ${slug}`
    );
    assert(
      typeof snap.condition === 'string' && snap.condition.length > 0,
      `Invalid condition snapshot for ${slug}`
    );
  }

  if (errors.length > 0) {
    console.error(`[Health FAIL] Found ${errors.length} issue(s):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(
    `[Health PASS] 20 passports, 40 destinations (800 visa pairs, 480 monthly climate points), ${requiredCurrencies.size} FX currencies, and ${snapshotSlugs.length} live weather snapshots verified.`
  );
} catch (err) {
  console.error('[Health ERROR]', err);
  process.exit(1);
}
