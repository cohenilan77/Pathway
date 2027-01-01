// European Central Bank reference rates of 31 December 2026, units for one US
// dollar. Good enough to hold a price against a budget, never shown as a price.
export const RATES = { USD: 1, EUR: 0.94473, GBP: 0.78696, CHF: 0.87, CAD: 1.4434, AUD: 1.5427, SGD: 1.3032, HKD: 7.8432, CNY: 6.6665, INR: 93.53, ILS: 3.378, SEK: 10.607, DKK: 7.0625, NOK: 10.0076, JPY: 162.6, KRW: 1328.35 };
export const inUsd = (amount, currency) => (RATES[currency] && amount > 0 ? amount / RATES[currency] : null);
