export function formatCurrency(value, currency = "USD") {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  const code = /^[A-Z]{3}$/.test(currency || "") ? currency : "USD";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: code,
    currencyDisplay: "code",
    maximumFractionDigits: 2,
  }).format(amount);
}
