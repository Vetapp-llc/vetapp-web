import type { StockCategory, StockPlace, StockProduct } from "@/lib/types/api";
import type { ProcedureForm } from "@/lib/hooks/useProcedureData";
import { ApiError } from "@/lib/api/request";
import { drugColumns } from "./drugColumns";
import { presetQuantity } from "./visitQuantity";

/** Warehouse arithmetic and lookups. Quantities have at most three decimals. */

export const STOCK_CATEGORIES: StockCategory[] = ["vaccine", "ecto", "deworm", "other"];

export const STOCK_PLACES: StockPlace[] = ["both", "procedures", "shop"];

/** The kinds the server accepts for each category (stock.go, productKinds). */
export const PRODUCT_KINDS: Record<StockCategory, string[]> = {
  vaccine: ["კომპლექსური ვაქცინა", "ცოფის საწინააღმდეგო ვაქცინა", "ვოლიერული ხველის საწინააღმდეგო ვაქცინა", "ანტიმიკოზური ვაქცინა"],
  ecto: ["საყელო", "აბი", "წვეთები", "სპრეი", "სხვა"],
  deworm: ["აბი", "ინექცია", "პასტა", "სუსპენზია", "სხვა"],
  other: [],
};

const KIND_KEYS = {
  "კომპლექსური ვაქცინა": "kindComplex", "ცოფის საწინააღმდეგო ვაქცინა": "kindRabies", "ვოლიერული ხველის საწინააღმდეგო ვაქცინა": "kindKennelCough",
  "ანტიმიკოზური ვაქცინა": "kindAntifungal", "საყელო": "kindCollar", "აბი": "kindTablet", "წვეთები": "kindDrops", "სპრეი": "kindSpray",
  "ინექცია": "kindInjection", "პასტა": "kindPaste", "სუსპენზია": "kindSuspension", "სხვა": "kindOther",
} as const;

/** A product kind in the reader's language; the stored value stays Georgian. */
export function kindLabel(kind: string | undefined, t: (key: (typeof KIND_KEYS)[keyof typeof KIND_KEYS]) => string): string {
  const key = KIND_KEYS[kind as keyof typeof KIND_KEYS];
  return key ? t(key) : kind ?? "";
}

/** The warehouse category a procedure type takes its product from. */
export const CATEGORY_BY_TP: Record<number, StockCategory> = { 1: "vaccine", 11: "ecto", 12: "deworm" };

const milli = (n: number) => Math.round(n * 1000);

/** "0,5" → 0.5; null when it is not a positive amount with up to three decimals. */
export function parseQuantity(text: string): number | null {
  if (!/^\d{1,6}([.,]\d{1,3})?$/.test(text.trim())) return null;
  const n = Number(text.trim().replace(",", "."));
  return n > 0 ? n : null;
}

/** 49 doses in vials of 10 → 4 whole vials and 9 doses. */
export function packBreakdown(quantity: number, packSize: number): { packs: number; rest: number } {
  const size = milli(packSize);
  if (size <= 0) return { packs: 0, rest: quantity };
  const packs = Math.floor(milli(quantity) / size);
  return { packs, rest: (milli(quantity) - packs * size) / 1000 };
}

/** Units in a number of whole packs. */
export function packUnits(packs: number, packSize: number): number {
  return (packs * milli(packSize)) / 1000;
}

/** The purchase price of one unit, as the server will store it (four decimals). */
export function unitCost(packPrice: string, packSize: number): string {
  const price = Number(packPrice.replace(",", "."));
  if (!packPrice.trim() || !Number.isFinite(price) || !(packSize > 0)) return "";
  return String(Math.round((price / packSize) * 10000) / 10000);
}

/** Digits an EAN-13 number needs last. */
function checkDigit(first12: string): string {
  const sum = [...first12].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return String((10 - (sum % 10)) % 10);
}

/** A number for a product that has no barcode: EAN-13 from the range kept for a shop's own use (20…). */
export function generateBarcode(): string {
  const digits = Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => n % 10).join("");
  return "20" + digits + checkDigit("20" + digits);
}

const EAN_LEFT = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const EAN_PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** The 95 bars ("1") and gaps ("0") of an EAN-13 number, or null when it is not one. */
export function ean13(code: string): string | null {
  if (!/^\d{13}$/.test(code) || checkDigit(code.slice(0, 12)) !== code[12]) return null;
  const invert = (s: string) => [...s].map((c) => (c === "0" ? "1" : "0")).join("");
  const reverse = (s: string) => [...s].reverse().join("");
  const left = [...code.slice(1, 7)].map((d, i) => (EAN_PARITY[Number(code[0])][i] === "L" ? EAN_LEFT[Number(d)] : reverse(invert(EAN_LEFT[Number(d)]))));
  const right = [...code.slice(7)].map((d) => invert(EAN_LEFT[Number(d)]));
  return "101" + left.join("") + "01010" + right.join("") + "101";
}

/** Products whose name, maker, type, procedure or barcode holds every typed word. */
export function searchProducts(products: StockProduct[], query: string, category: StockCategory | "" = "", place?: "shop" | "procedures"): StockProduct[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return products.filter((p) => {
    if (category && p.category !== category) return false;
    if (place && p.place !== "both" && p.place !== place) return false;
    const text = [p.name, p.manufacturer, p.subtype, p.procedureName, p.barcode].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/**
 * The one product with this name (and unit, when given), or undefined when it
 * is not certain. A procedure takes its own category, or an unsorted product.
 */
export function productByName(products: StockProduct[] | undefined, name: string, unit = "", category?: StockCategory): StockProduct | undefined {
  const norm = (s: string) => s.trim().toLowerCase();
  if (!norm(name)) return undefined;
  const found = products?.filter((p) => p.quantity > 0 && !!p.unit && norm(p.name) === norm(name) && (!unit || norm(p.unit) === norm(unit)) && (!category || p.category === category || p.category === "other")) ?? [];
  return found.length === 1 ? found[0] : undefined;
}

/**
 * What picking a product fills in on a vaccination, dehelminization or
 * ectoparasite form: the legacy columns that name it, its serial, expiry
 * and unit, and the amount — by weight when the product is dosed per
 * kilogram, else one unit unless an amount was typed.
 */
export function productValues(form: ProcedureForm | undefined, p: StockProduct, current: Record<string, string>, weight = ""): Record<string, string> {
  const dose = p.perKg ? presetQuantity(String(p.perKg), weight) : "";
  const next = { ...current, ser: p.serial || "", expiry: p.expiry || "", unit: p.unit, quantity: dose || current.quantity?.trim() || (p.perKg ? "" : "1") };
  const drugs = drugColumns(form);
  if (drugs) return { ...next, ...drugs.write(p.name, p.unit, undefined, p.subtype) };
  if (form?.fields.some((f) => f.column === "vacn")) {
    const types = form.fields.find((f) => f.column === "vac")?.options ?? [];
    return { ...next, vac: types.includes(p.subtype) ? p.subtype : "", vacn: p.name };
  }
  return { ...next, vac: p.name };
}

/**
 * The amount a price-list preset gives, worked out once: by its own dose per
 * kilogram, else its fixed amount, else the way the warehouse doses the
 * product. Empty when the dose needs a weight nobody entered.
 */
export function presetDose(preset: { perKg?: string; quantity?: string } | undefined, p: StockProduct | undefined, weight: string): { dose?: string; quantity: string } {
  const dose = preset?.perKg || (!preset?.quantity && p?.perKg ? String(p.perKg) : undefined);
  return { dose, quantity: dose ? presetQuantity(dose, weight) : preset?.quantity || (p ? "1" : "") };
}

/** The product a form's values name. */
export function productName(form: ProcedureForm | undefined, values: Record<string, string>): string {
  const drugs = drugColumns(form);
  if (drugs) return drugs.read(values);
  return (form?.fields.some((f) => f.column === "vacn") ? values.vacn : values.vac) ?? "";
}

/** The values without their product and what came with it. */
export function withoutProduct(form: ProcedureForm | undefined, values: Record<string, string>): Record<string, string> {
  const columns = drugColumns(form)?.columns ?? [form?.fields.some((f) => f.column === "vacn") ? "vacn" : "vac"];
  return { ...values, ...Object.fromEntries([...columns, "ser", "expiry", "quantity", "unit"].map((c) => [c, ""])) };
}

/**
 * Why this much of a product cannot be used, or null. `held` is what the
 * record being edited already took. Units that expired since the record's
 * day still count for it, so for a past day only the server knows.
 */
export function quantityProblem(p: StockProduct | undefined, quantity: string, held = 0, pastDay = false): "stock_invalid" | "stock_short" | null {
  const n = parseQuantity(quantity);
  if (n === null) return "stock_invalid";
  return p && !pastDay && milli(n) > milli(p.quantity) + milli(held) ? "stock_short" : null;
}

const STOCK_ERRORS = ["stock_short", "stock_unit", "stock_missing", "stock_changed", "stock_choose", "stock_invalid", "stock_expired", "stock_category", "stock_place", "stock_left", "stock_saved", "unit_used", "barcode_taken", "product_exists"] as const;

/** A refusal from the warehouse in the reader's language; other errors as they came. */
export function stockErrorText(e: unknown, t: (key: (typeof STOCK_ERRORS)[number]) => string, fallback: string): string {
  const code = e instanceof ApiError ? STOCK_ERRORS.find((c) => c === e.code) : undefined;
  if (code) {
    const name = (e as ApiError).message.split(": ").slice(1).join(": ");
    return t(code) + (name ? `: ${name}` : "");
  }
  return e instanceof Error ? e.message : fallback;
}
