// The clinic supplies the rate; never invent one. The amount is rounded to a
// thousandth of a unit, the smallest that can be saved, and stays editable.
export function presetQuantity(rate?: string, weight?: string, fixed?: string) {
  if (!rate) return fixed ?? "";
  const milli = (s = "") => {
    if (!/^\d{1,5}([.,]\d{1,3})?$/.test(s)) return 0;
    const [whole, fraction = ""] = s.split(/[.,]/);
    return Number(whole + fraction.padEnd(3,"0"));
  };
  const product = milli(rate) * milli(weight?.trim().replace(/\s*(?:kg|კგ|кг)$/iu, ""));
  const units = Math.round(product / 1000);
  return units > 0 && units < 1e8 ? String(units / 1000) : "";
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
