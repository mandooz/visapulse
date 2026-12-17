import passportsJson from '../data/passports.json';
import destinationsJson from '../data/destinations.json';
import fxRatesJson from '../data/fx-rates.json';
import liveWeatherJson from '../data/live-weather.json';
import type {
  Destination,
  FxRatesData,
  LiveWeatherData,
  PassportProfile,
} from './types';

export const PASSPORTS = passportsJson as PassportProfile[];
export const DESTINATIONS = destinationsJson as Destination[];
export const FX_RATES = fxRatesJson as FxRatesData;
export const LIVE_WEATHER = liveWeatherJson as LiveWeatherData;

export function getPassportBySlug(slug: string): PassportProfile | undefined {
  return PASSPORTS.find((p) => p.slug === slug);
}

export function getPassportByCode(code: string): PassportProfile | undefined {
  return PASSPORTS.find((p) => p.code === code);
}

export function getDestinationBySlug(slug: string): Destination | undefined {
  return DESTINATIONS.find((d) => d.slug === slug);
}

export function getDefaultNextMonthIndex(): number {
  const now = new Date();
  return (now.getUTCMonth() + 1) % 12;
}
