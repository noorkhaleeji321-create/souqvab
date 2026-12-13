/**
 * Unified Currency Helpers for AIWebCrafter
 * Handles MAD (Moroccan Dirham / DH), USD ($), EUR (€), GBP (£), and other currencies consistently
 * from Seller Registration all the way to Escrow Checkout & Delivery.
 */

export type SupportedCurrency = 'USD' | 'MAD' | 'EUR' | 'GBP' | string;

export interface CurrencyConfig {
  code: string;
  symbol: string;
  label: string;
  name: string;
}

export const SUPPORTED_CURRENCIES: Record<string, CurrencyConfig> = {
  MAD: {
    code: 'MAD',
    symbol: 'DH',
    label: 'MAD (DH)',
    name: 'Moroccan Dirham'
  },
  USD: {
    code: 'USD',
    symbol: '$',
    label: 'USD ($)',
    name: 'US Dollar'
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    label: 'EUR (€)',
    name: 'Euro'
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    label: 'GBP (£)',
    name: 'British Pound'
  }
};

/**
 * Returns the short symbol for a given currency code
 */
export function getCurrencySymbol(curr?: string): string {
  const code = (curr || 'MAD').toUpperCase();
  if (SUPPORTED_CURRENCIES[code]) {
    return SUPPORTED_CURRENCIES[code].symbol;
  }
  return code;
}

/**
 * Returns the descriptive label for a given currency code (for selects/badges)
 */
export function getCurrencyLabel(curr?: string): string {
  const code = (curr || 'MAD').toUpperCase();
  if (SUPPORTED_CURRENCIES[code]) {
    return SUPPORTED_CURRENCIES[code].label;
  }
  return `${code} (${code})`;
}

/**
 * Formats a numerical amount with the proper currency representation.
 * For MAD: "45,000 DH"
 * For USD: "$45,000"
 * For EUR: "€45,000"
 * For GBP: "£45,000"
 */
export function formatCurrency(amount: number | null | undefined, curr?: string): string {
  const val = amount || 0;
  const code = (curr || 'MAD').toUpperCase();

  if (code === 'MAD') {
    return `${val.toLocaleString()} DH`;
  }

  if (code === 'USD') {
    return `$${val.toLocaleString()}`;
  }

  if (code === 'EUR') {
    return `€${val.toLocaleString()}`;
  }

  if (code === 'GBP') {
    return `£${val.toLocaleString()}`;
  }

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0
    }).format(val);
  } catch {
    return `${val.toLocaleString()} ${code}`;
  }
}
