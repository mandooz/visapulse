import type {
  ClimateVibe,
  Destination,
  FxAnalysis,
  FxRatesData,
  LiveWeatherData,
  MatchedDestination,
  MatcherQuery,
  PassportProfile,
  VisaRule,
} from './types';
import { getClimateLabel } from './format';

export function computeFxAnalysis(
  homeCurrency: string,
  destCurrency: string,
  fxData: FxRatesData
): FxAnalysis {
  const homeNow = fxData.rates[homeCurrency] ?? 1;
  const destNow = fxData.rates[destCurrency] ?? 1;
  const homeBase = fxData.baselineRates[homeCurrency] ?? homeNow;
  const destBase = fxData.baselineRates[destCurrency] ?? destNow;

  const crossRateNow = destNow / homeNow;
  const crossRateBase = destBase / homeBase;

  if (homeCurrency === destCurrency) {
    return {
      homeCurrency,
      destCurrency,
      crossRateNow: 1,
      fxShiftPct: 0,
      tone: 'neutral',
      badgeLabel: 'Same Currency (0% FX drift)',
    };
  }

  const rawShift = crossRateBase > 0 ? ((crossRateNow - crossRateBase) / crossRateBase) * 100 : 0;
  const clampedShift = Math.max(-35, Math.min(45, Number(rawShift.toFixed(1))));

  if (clampedShift >= 6) {
    return {
      homeCurrency,
      destCurrency,
      crossRateNow,
      fxShiftPct: clampedShift,
      tone: 'hot',
      badgeLabel: `FX Sweet-Spot (+${Math.round(clampedShift)}%)`,
    };
  }
  if (clampedShift >= 1.5) {
    return {
      homeCurrency,
      destCurrency,
      crossRateNow,
      fxShiftPct: clampedShift,
      tone: 'good',
      badgeLabel: `Favorable FX (+${Math.round(clampedShift)}%)`,
    };
  }
  if (clampedShift <= -6) {
    return {
      homeCurrency,
      destCurrency,
      crossRateNow,
      fxShiftPct: clampedShift,
      tone: 'caution',
      badgeLabel: `Stronger Local FX (${Math.round(clampedShift)}%)`,
    };
  }
  return {
    homeCurrency,
    destCurrency,
    crossRateNow,
    fxShiftPct: clampedShift,
    tone: 'neutral',
    badgeLabel: 'Fair Value FX',
  };
}

export function convertUsdToCurrency(usd: number, currency: string, fxData: FxRatesData): number {
  const rate = fxData.rates[currency] ?? 1;
  return usd * rate;
}

function matchesClimateFilter(tempC: number, vibe: ClimateVibe): boolean {
  if (vibe === 'any') return true;
  if (vibe === 'warm') return tempC >= 22 && tempC <= 32;
  if (vibe === 'mild') return tempC >= 14 && tempC <= 23;
  return tempC < 15;
}

function scoreVisa(rule: VisaRule): number {
  if (rule.status === 'visa-free') return 32;
  if (rule.status === 'voa') return 27;
  if (rule.status === 'evisa') return 23;
  return 6;
}

function scoreBudget(
  dailyBudgetUsd: number,
  dest: Destination
): {
  score: number;
  matchedTier: 'backpacker' | 'midrange' | 'comfort' | 'stretch';
  effectiveDailyUsd: number;
} {
  const { backpacker, midrange, comfort } = dest.dailyBudgetUsd;

  if (dailyBudgetUsd >= comfort) {
    return { score: 28, matchedTier: 'comfort', effectiveDailyUsd: comfort };
  }
  if (dailyBudgetUsd >= midrange) {
    const ratio = (dailyBudgetUsd - midrange) / Math.max(1, comfort - midrange);
    return {
      score: Math.round(23 + ratio * 5),
      matchedTier: 'midrange',
      effectiveDailyUsd: midrange,
    };
  }
  if (dailyBudgetUsd >= backpacker) {
    const ratio = (dailyBudgetUsd - backpacker) / Math.max(1, midrange - backpacker);
    return {
      score: Math.round(16 + ratio * 7),
      matchedTier: 'backpacker',
      effectiveDailyUsd: backpacker,
    };
  }
  const shortfallRatio = dailyBudgetUsd / Math.max(1, backpacker);
  return {
    score: Math.max(2, Math.round(shortfallRatio * 14)),
    matchedTier: 'stretch',
    effectiveDailyUsd: backpacker,
  };
}

function scoreWeather(tempC: number, rainDays: number, vibe: ClimateVibe): number {
  let tempScore = 14;
  if (vibe === 'warm') {
    const dist = Math.abs(tempC - 27);
    tempScore = Math.max(5, Math.round(17 - dist * 1.1));
  } else if (vibe === 'mild') {
    const dist = Math.abs(tempC - 19);
    tempScore = Math.max(5, Math.round(17 - dist * 1.2));
  } else if (vibe === 'cool') {
    const dist = Math.abs(tempC - 9);
    tempScore = Math.max(5, Math.round(17 - dist * 0.9));
  } else {
    if (tempC >= 18 && tempC <= 29) tempScore = 17;
    else if (tempC >= 12 && tempC <= 33) tempScore = 14;
    else if (tempC >= 6 && tempC <= 36) tempScore = 11;
    else tempScore = 8;
  }

  let dryScore = 0;
  if (rainDays <= 4) dryScore = 8;
  else if (rainDays <= 8) dryScore = 6;
  else if (rainDays <= 12) dryScore = 4;
  else if (rainDays <= 16) dryScore = 2;

  return Math.min(25, tempScore + dryScore);
}

function scoreFxAndValue(fx: FxAnalysis, midrangeUsd: number): number {
  const fxComponent = Math.max(0, Math.min(8, 4 + fx.fxShiftPct * 0.2));
  // Lower midrange daily cost earns stronger purchasing-power points (median ~$105)
  const costRatio = Math.max(0, Math.min(1, (185 - midrangeUsd) / 125));
  const valueComponent = costRatio * 7;
  return Math.round(Math.min(15, fxComponent + valueComponent));
}

export function matchDestinations(
  query: MatcherQuery,
  destinations: Destination[],
  passports: PassportProfile[],
  fxData: FxRatesData,
  liveWeather: LiveWeatherData
): MatchedDestination[] {
  const passport = passports.find((p) => p.code === query.passportCode) ?? passports[0];
  const monthIdx = ((query.monthIndex % 12) + 12) % 12;
  const tripDays = Math.max(3, Math.min(30, Math.round(query.tripDays)));
  const dailyBudgetUsd = Math.max(25, Math.min(300, Math.round(query.dailyBudgetUsd)));

  const results: MatchedDestination[] = [];

  for (const dest of destinations) {
    const visa = dest.visaByPassport[passport.code] ?? { status: 'visa-required', stayDays: 30 };

    if (query.visaFilter === 'visa-free' && visa.status !== 'visa-free') continue;
    if (query.visaFilter === 'easy' && visa.status === 'visa-required') continue;

    const monthTempC = dest.monthlyTempC[monthIdx] ?? 22;
    const monthRainDays = dest.monthlyRainDays[monthIdx] ?? 7;

    if (!matchesClimateFilter(monthTempC, query.climateVibe)) continue;

    const visaPts = scoreVisa(visa);
    const budgetEval = scoreBudget(dailyBudgetUsd, dest);
    const weatherPts = scoreWeather(monthTempC, monthRainDays, query.climateVibe);
    const fx = computeFxAnalysis(passport.homeCurrency, dest.currency, fxData);
    const fxPts = scoreFxAndValue(fx, dest.dailyBudgetUsd.midrange);

    const matchScore = Math.max(10, Math.min(100, visaPts + budgetEval.score + weatherPts + fxPts));
    const totalTripUsd = budgetEval.effectiveDailyUsd * tripDays;
    const totalTripHome = convertUsdToCurrency(totalTripUsd, passport.homeCurrency, fxData);

    results.push({
      destination: dest,
      visa,
      matchScore,
      breakdown: {
        visa: visaPts,
        budget: budgetEval.score,
        weather: weatherPts,
        fx: fxPts,
      },
      monthTempC,
      monthRainDays,
      climateLabel: getClimateLabel(monthTempC, monthRainDays),
      matchedTier: budgetEval.matchedTier,
      effectiveDailyUsd: budgetEval.effectiveDailyUsd,
      totalTripUsd,
      totalTripHome,
      homeCurrency: passport.homeCurrency,
      homeSymbol: passport.currencySymbol,
      budgetDeltaPerDay: dailyBudgetUsd - budgetEval.effectiveDailyUsd,
      fx,
      liveSnapshot: liveWeather.snapshots[dest.slug] ?? null,
    });
  }

  const sortBy = query.sortBy ?? 'match';
  results.sort((a, b) => {
    if (sortBy === 'budget') {
      return a.destination.dailyBudgetUsd.midrange - b.destination.dailyBudgetUsd.midrange;
    }
    if (sortBy === 'fx') {
      return b.fx.fxShiftPct - a.fx.fxShiftPct || b.matchScore - a.matchScore;
    }
    if (sortBy === 'warmth') {
      return b.monthTempC - a.monthTempC || a.monthRainDays - b.monthRainDays;
    }
    return (
      b.matchScore - a.matchScore ||
      a.destination.dailyBudgetUsd.midrange - b.destination.dailyBudgetUsd.midrange
    );
  });

  return results;
}

export function getBestMonthsForDestination(dest: Destination): number[] {
  const scored = dest.monthlyTempC.map((temp, idx) => {
    const rain = dest.monthlyRainDays[idx] ?? 8;
    const tempIdeal = 100 - Math.abs(temp - 24) * 3.5;
    const rainPenalty = rain * 2.8;
    return { idx, score: tempIdeal - rainPenalty };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored
    .slice(0, 4)
    .map((s) => s.idx)
    .sort((a, b) => a - b);
}
