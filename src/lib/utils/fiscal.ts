export function kopecks(value: string): number {
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : NaN;
}

export function fiscalTotal(prices: string[], discount: number): number {
  if (!Number.isInteger(discount) || discount < 0 || discount > 99 || !prices.length || prices.length > 100) return NaN;
  let subtotal = 0;
  let total = 0;
  for (const price of prices) {
    subtotal += kopecks(price);
    const next = subtotal - Math.round(subtotal * discount / 100);
    if (next <= total) return NaN;
    total = next;
  }
  return total;
}
