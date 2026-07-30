// Simple static exchange rate table (rates relative to USD as base).
// In a real system these would come from a live FX provider.
export const RATES = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  INR: 83.2,
  JPY: 156.8,
  AUD: 1.52,
  CAD: 1.37,
};

export const SUPPORTED_CURRENCIES = Object.keys(RATES);

export function isSupported(currency) {
  return Object.prototype.hasOwnProperty.call(RATES, currency);
}

// Convert an amount from one currency to another.
export function convert(amount, from, to) {
  if (!isSupported(from) || !isSupported(to)) {
    throw new Error(`Unsupported currency: ${!isSupported(from) ? from : to}`);
  }
  if (from === to) return round(amount);
  const inUsd = amount / RATES[from];
  return round(inUsd * RATES[to]);
}

export function round(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
