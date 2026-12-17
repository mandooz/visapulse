export type VisaStatus = 'visa-free' | 'voa' | 'evisa' | 'visa-required';

export type ClimateVibe = 'any' | 'warm' | 'mild' | 'cool';

export type VisaFilterMode = 'visa-free' | 'easy' | 'all';

export type SortMode = 'match' | 'budget' | 'fx' | 'warmth';

export interface PassportProfile {
  code: string;
  slug: string;
  name: string;
  demonym: string;
  region: string;
  homeCurrency: string;
  currencySymbol: string;
  visaTier: string;
  summary: string;
}

export interface VisaRule {
  status: VisaStatus;
  stayDays: number;
  note?: string;
}

export interface DailyBudget {
  backpacker: number;
  midrange: number;
  comfort: number;
}

export interface Destination {
  slug: string;
  city: string;
  country: string;
  countryCode: string;
  region: string;
  lat: number;
  lon: number;
  currency: string;
  dailyBudgetUsd: DailyBudget;
  monthlyTempC: number[];
  monthlyRainDays: number[];
  safetyScore: number;
  wifiMbps: number;
  flightHubNote: string;
  highlights: string[];
  visaByPassport: Record<string, VisaRule>;
}

export interface FxRatesData {
  base: string;
  updatedAt: string;
  source: string;
  rates: Record<string, number>;
  baselineRates: Record<string, number>;
}

export interface LiveWeatherSnapshot {
  temperatureC: number;
  humidityPct: number;
  windKmh: number;
  weatherCode: number;
  condition: string;
  observedAt: string;
}

export interface LiveWeatherData {
  updatedAt: string;
  source: string;
  lastBatchSlugs: string[];
  snapshots: Record<string, LiveWeatherSnapshot>;
}

export interface MatcherQuery {
  passportCode: string;
  monthIndex: number; // 0..11
  dailyBudgetUsd: number; // 25..300
  tripDays: number; // 3..30
  climateVibe: ClimateVibe;
  visaFilter: VisaFilterMode;
  sortBy?: SortMode;
}

export interface FxAnalysis {
  homeCurrency: string;
  destCurrency: string;
  crossRateNow: number;
  fxShiftPct: number;
  tone: 'hot' | 'good' | 'neutral' | 'caution';
  badgeLabel: string;
}

export interface MatchedDestination {
  destination: Destination;
  visa: VisaRule;
  matchScore: number;
  breakdown: {
    visa: number;
    budget: number;
    weather: number;
    fx: number;
  };
  monthTempC: number;
  monthRainDays: number;
  climateLabel: string;
  matchedTier: 'backpacker' | 'midrange' | 'comfort' | 'stretch';
  effectiveDailyUsd: number;
  totalTripUsd: number;
  totalTripHome: number;
  homeCurrency: string;
  homeSymbol: string;
  budgetDeltaPerDay: number;
  fx: FxAnalysis;
  liveSnapshot: LiveWeatherSnapshot | null;
}
