export const DEFAULT_CURRENCY = "NGN";

export const SUPPORTED_CURRENCIES = [
  { code: "NGN", symbol: "₦", label: "NGN (₦)" },
  { code: "USD", symbol: "$", label: "USD ($)" },
  { code: "GBP", symbol: "£", label: "GBP (£)" },
  { code: "EUR", symbol: "€", label: "EUR (€)" },
] as const;

/**
 * Returns the display symbol for a currency code, defaulting to Nigerian Naira (₦).
 */
export function getCurrencySymbol(currency?: string | null): string {
  const code = (currency || DEFAULT_CURRENCY).trim().toUpperCase();
  if (code === "NGN") return "₦";
  if (code === "USD") return "$";
  if (code === "EUR") return "€";
  if (code === "GBP") return "£";
  return `${code} `;
}

/**
 * Formats a compensation or rate range using the provided currency (defaults to NGN / ₦).
 */
export function formatCurrencyRange(
  min?: number | null,
  max?: number | null,
  currency?: string | null,
  options?: {
    suffix?: string;
    fallback?: string;
    disclosed?: boolean;
  }
): string {
  if (options?.disclosed === false) {
    return options?.fallback ?? "Competitive";
  }

  const sym = getCurrencySymbol(currency || DEFAULT_CURRENCY);
  const suffix = options?.suffix ?? "";
  const hasMin = typeof min === "number" && !Number.isNaN(min) && min > 0;
  const hasMax = typeof max === "number" && !Number.isNaN(max) && max > 0;

  if (hasMin && hasMax) {
    if (min === max) {
      return `${sym}${Number(min).toLocaleString()}${suffix}`;
    }
    return `${sym}${Number(min).toLocaleString()} – ${sym}${Number(max).toLocaleString()}${suffix}`;
  }
  if (hasMin) {
    return `From ${sym}${Number(min).toLocaleString()}${suffix}`;
  }
  if (hasMax) {
    return `Up to ${sym}${Number(max).toLocaleString()}${suffix}`;
  }
  return options?.fallback ?? "Competitive";
}
