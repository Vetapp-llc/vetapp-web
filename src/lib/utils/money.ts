/** Money in minor units (tetri, kopecks) and the periods it is counted in. */

/** 123450 → "1 234.50"; whole amounts without the zeros. */
export function money(cents: number, currency = ""): string {
  const [whole, part] = (Math.abs(cents) / 100).toFixed(2).split(".");
  const text = whole.replace(/\B(?=(\d{3})+$)/g, " ") + (part === "00" ? "" : "." + part);
  return (cents < 0 ? "−" : "") + text + (currency && " " + currency);
}

/** "12,5" → 1250 cents; null when it is not an amount above zero. */
export function parseMoney(text: string): number | null {
  const s = text.trim().replace(",", ".");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return cents > 0 ? cents : null;
}

/** "20", "" or "4,5" → a percentage from 0 to 100; null when it is not one. */
export function parsePercent(text: string): number | null {
  const s = text.trim().replace(",", ".");
  if (!s) return 0;
  return /^\d{1,3}(\.\d{1,2})?$/.test(s) && Number(s) <= 100 ? Number(s) : null;
}

/** The income tax inside an amount: this much goes to the budget, the rest is handed over. */
export function taxPart(cents: number, percent: number): number {
  return Math.round((cents * Math.round(percent * 100)) / 10000);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** Browsers often lack the Georgian names. */
export const KA_MONTHS = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];

/** "2026-12" → "დეკემბერი 2026", in the reader's language. */
export function monthName(month: string, locale: string, style: "long" | "short" = "long"): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  const georgian = KA_MONTHS[Number(month.slice(5)) - 1];
  if (locale === "ka") return style === "short" ? georgian.slice(0, 3) : `${georgian} ${month.slice(0, 4)}`;
  const name = new Intl.DateTimeFormat(locale, { month: style, timeZone: "UTC" }).format(date).replace(".", "");
  return style === "short" ? name : `${name[0].toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`;
}

/** Every day (or month) of a period, so quiet ones show as zero. */
export function periodSteps(from: string, to: string, byMonth: boolean): string[] {
  const out: string[] = [];
  if (byMonth) for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = shiftMonth(m, 1)) out.push(m);
  else for (let d = Date.parse(from); d <= Date.parse(to); d += 86400000) out.push(new Date(d).toISOString().slice(0, 10));
  return out;
}

/** A round number at or above max, and its even steps: 0 / 500 / 1000. */
export function axisTicks(max: number, steps = 4): number[] {
  if (max <= 0) return [0];
  const raw = max / steps;
  const base = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((x) => x * base).find((x) => x >= raw)!;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
