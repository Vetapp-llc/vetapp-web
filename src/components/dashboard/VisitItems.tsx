"use client";
import { useTranslations } from "next-intl";
import { inputClass } from "@/components/ui/kit";
import type { PriceItem, VisitLine } from "@/lib/hooks/useClinicFeatures";
import type { StockProduct } from "@/lib/types/api";
import { unitLabel } from "./ProcedureFieldInputs";
import { useStockItems } from "./StockPicker";
import { SearchAdd, type SearchItem } from "./SearchAdd";

const MONEY_RE = /^\d{1,9}(\.\d{1,2})?$/;

export function matchesSpecies(x: PriceItem, species: string) {
  return (
    !x.catalog?.disabled &&
    (!x.catalog?.species ||
      x.catalog.species === "all" ||
      x.catalog.species === species)
  );
}
export function validLine(x: VisitLine) {
  return (
    /^\d{1,5}([.,]\d{1,3})?$/.test(x.quantity) &&
    Number(x.quantity.replace(",", ".")) > 0 &&
    /^\d{1,9}(\.\d{1,2})?$/.test(x.unitPrice)
  );
}
export function lineTotal(x: VisitLine) {
  if (x.excluded || !validLine(x)) return 0;
  return (
    Math.round(
      (Math.round(Number(x.unitPrice) * 100) *
        Math.round(Number(x.quantity.replace(",", ".")) * 1000)) /
        1000,
    ) / 100
  );
}

/** A line on the visit form. The dose per kilogram is worked with here only; it is not saved. */
export interface FormLine extends VisitLine { dose?: string }

/** The lines as the server keeps them. */
export function savedForm(lines: FormLine[]): VisitLine[] {
  return lines.map((x) => {
    const line: FormLine = { ...x };
    delete line.dose;
    return line;
  });
}

/** Where a dose by weight came from, or what is missing to work it out. */
export function DoseHint({ dose, unit, weight }: { dose: string; unit: string; weight: string }) {
  const v = useTranslations("visit");
  const values = { rate: dose, unit: unit && unitLabel(unit, v) };
  return weight
    ? <span className="block text-xs text-primary">{v("dose", { ...values, weight })}</span>
    : <span role="alert" className="block text-xs font-semibold text-amber-700">{v("doseNeedsWeight", values)}</span>;
}

/** The medicines and supplies of a visit, from the warehouse and the price list. */
export function VisitItems({ stock, addProduct, prices, lines, add, change, currency, disabled, weight }: {
  stock: StockProduct[] | undefined;
  addProduct: (p: StockProduct) => void;
  /** Medicines and supplies of the price list. */
  prices: PriceItem[];
  lines: FormLine[];
  add: (item: PriceItem) => void;
  change: (lines: FormLine[]) => void;
  currency: string;
  disabled: boolean;
  weight: string;
}) {
  const c = useTranslations("catalog");
  const s = useTranslations("stock");
  const v = useTranslations("visit");
  const f = useTranslations("features");
  const stockItems = useStockItems();
  const items: SearchItem[] = [
    ...stockItems(stock, currency, addProduct),
    ...prices.map((p) => ({
      key: `price-${p.id}`,
      label: p.name,
      detail: c(p.catalog?.category === "supply" ? "supply" : "drug"),
      disabled: !MONEY_RE.test(p.price),
      aside: <span className="block font-semibold tabular-nums text-primary-dark">{p.price} {currency}</span>,
      onPick: () => add(p),
    })),
  ];
  const patch = (i: number, next: Partial<FormLine>) => change(lines.map((x, j) => (i === j ? { ...x, ...next } : x)));
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <SearchAdd items={items} showLabel={false} label={v("searchProducts")} placeholder={v("searchProducts")} hint={stock?.length ? s("fromStockHint") : undefined} disabled={disabled} />
      {!lines.length ? (
        <p className="mt-3 rounded-xl border-2 border-dashed border-gray-200 py-8 text-center text-sm text-foreground-muted/60">{v("noProductsYet")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100 rounded-xl border border-gray-100">
          {lines.map((x, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm">
              <div className="min-w-40 flex-1">
                <span className={`font-semibold [overflow-wrap:anywhere] ${x.excluded ? "text-gray-500 line-through" : "text-primary-dark"}`}>{x.name}</span>
                <span className="block text-xs text-foreground-muted">{x.unitPrice} {currency}{x.unit && ` / ${unitLabel(x.unit, v)}`}{x.productId ? ` · ${v("fromStock")}` : ""}</span>
                {x.dose && <DoseHint dose={x.dose} unit={x.unit} weight={weight} />}
              </div>
              <span className="flex items-center gap-1.5">
                <input
                  aria-label={`${c("quantity")} ${x.name}`}
                  className={`${inputClass} !mt-0 !w-20 text-right ${validLine(x) ? "" : "border-red-400"}`}
                  inputMode="decimal"
                  value={x.quantity}
                  aria-invalid={!validLine(x)}
                  onChange={(e) => patch(i, { quantity: e.target.value, dose: undefined })}
                />
                <span className="w-14 text-xs text-foreground-muted">{x.unit && unitLabel(x.unit, v)}</span>
              </span>
              <b className="w-20 text-right tabular-nums text-primary-dark">{x.excluded ? `0 ${currency}` : validLine(x) ? `${lineTotal(x)} ${currency}` : "—"}</b>
              <button type="button" onClick={() => patch(i, { excluded: !x.excluded })} className="text-xs font-semibold text-primary hover:underline cursor-pointer">
                {c(x.excluded ? "include" : "exclude")}
              </button>
              <button type="button" aria-label={`${f("delete")} ${x.name}`} title={f("delete")} onClick={() => change(lines.filter((_, j) => i !== j))}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-lg text-foreground-muted/60 hover:bg-red-50 hover:text-red-600 cursor-pointer">×</button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
