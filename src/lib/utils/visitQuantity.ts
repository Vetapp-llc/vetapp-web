// The clinic supplies the rate. Never invent a rate or round a clinical amount.
export function presetQuantity(rate?: string, weight?: string, fixed?: string) {
  if (!rate) return fixed ?? "";
  const milli = (s = "") => {
    if (!/^\d{1,5}([.,]\d{1,3})?$/.test(s)) return 0;
    const [whole, fraction = ""] = s.split(/[.,]/);
    return Number(whole + fraction.padEnd(3,"0"));
  };
  const product = milli(rate) * milli(weight?.trim().replace(/\s*(?:kg|კგ|кг)$/iu, ""));
  return product > 0 && product < 1e11 && product % 1000 === 0 ? String(product / 1e6) : "";
}
export function quantityPrice(price: string, quantity: string) {
  // A range or a missing price needs manual entry. Only calculate from a fixed unit price.
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(price) || !/^\d{1,5}([.,]\d{1,3})?$/.test(quantity)) return "";
  const units = Math.round(Number(quantity.replace(",", ".")) * 1000);
  if (!units) return "";
  const cents = Math.round(Number(price) * 100);
  const total = Math.round(cents * units / 1000);
  return total <= 99999999999 ? (total / 100).toFixed(2) : "";
}
