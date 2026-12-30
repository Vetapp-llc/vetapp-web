"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { StockCategory, StockProduct } from "@/lib/types/api";
import { kindLabel, packBreakdown } from "@/lib/utils/stock";
import { labelClass } from "@/components/ui/kit";
import { unitLabel } from "./ProcedureFieldInputs";
import { SearchAdd, type SearchItem } from "./SearchAdd";

/** "49 დოზა", and in packs when the product comes in them: "4 ფლაკონი + 9 დოზა". */
export function useQuantityText() {
  const v = useTranslations("visit");
  const amount = (n: number, unit: string) => `${n} ${unit ? unitLabel(unit, v) : v("unitPiece")}`;
  const inPacks = (n: number, p: Pick<StockProduct, "packSize" | "packUnit" | "unit">) => {
    if (!p.packUnit || p.packSize === 1) return "";
    const { packs, rest } = packBreakdown(n, p.packSize);
    if (!packs) return "";
    return [amount(packs, p.packUnit), rest ? amount(rest, p.unit) : ""].filter(Boolean).join(" + ");
  };
  return { amount, inPacks };
}

/** Warehouse products as search results: found by name, manufacturer, kind or barcode. */
export function useStockItems() {
  const t = useTranslations("stock");
  const { amount } = useQuantityText();
  return (products: StockProduct[] | undefined, currency: string, onPick: (p: StockProduct) => void): SearchItem[] =>
    (products ?? []).map((p) => ({
      key: `stock-${p.id}`,
      label: p.name,
      detail: [p.manufacturer, p.procedureName || kindLabel(p.subtype, t), p.expiry && t("until", { date: p.expiry })].filter(Boolean).join(" · "),
      text: [p.name, p.manufacturer, p.subtype, p.procedureName].join(" "),
      code: p.barcode,
      disabled: p.quantity <= 0,
      aside: (
        <>
          <span className={`block font-semibold tabular-nums ${p.quantity > 0 ? "text-primary-dark" : "text-red-600"}`}>
            {p.quantity > 0 ? amount(p.quantity, p.unit) : t("outOfStock")}
          </span>
          <span className="block text-xs text-foreground-muted">{p.unitPrice} {currency}</span>
        </>
      ),
      onPick: () => onPick(p),
    }));
}

/**
 * Finds a warehouse product by name, manufacturer or barcode. A procedure
 * offers only the products of its own category.
 */
export function StockPicker({
  products, category, selected, onPick, onClear, currency, label, hint, disabled, status,
}: {
  products: StockProduct[] | undefined;
  /** The procedure's own category; every product without one. */
  category?: StockCategory;
  /** A product since removed from the list is known only by what the record kept. */
  selected?: Pick<StockProduct, "name" | "manufacturer"> & Partial<StockProduct>;
  onPick: (p: StockProduct) => void;
  onClear?: () => void;
  currency: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  /** Shown on the picked product, e.g. how much will be written off. */
  status?: ReactNode;
}) {
  const t = useTranslations("stock");
  const { amount, inPacks } = useQuantityText();
  const stockItems = useStockItems();
  const current = products?.find((p) => p.id === selected?.id);
  if (selected) {
    return (
      <div className="rounded-xl border border-primary/25 bg-primary/[0.04] px-3 py-2.5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className={labelClass}>{label}</p>
            <p className="mt-0.5 text-sm font-bold text-primary-dark [overflow-wrap:anywhere]">
              {selected.name} <span className="font-normal text-foreground-muted">· {selected.manufacturer}</span>
            </p>
            <p className="mt-0.5 text-xs text-foreground-muted">
              {current
                ? [t("availableNow", { quantity: amount(current.quantity, current.unit) }), inPacks(current.quantity, current), current.expiry && t("until", { date: current.expiry }), `${current.unitPrice} ${currency}`].filter(Boolean).join(" · ")
                : selected.expiry && t("until", { date: selected.expiry })}
            </p>
            {status && <div className="mt-1 text-xs font-semibold text-primary">{status}</div>}
          </div>
          {onClear && !disabled && (
            <button type="button" onClick={onClear} aria-label={t("unlink")} title={t("unlink")}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-foreground-muted hover:bg-white hover:text-red-600 cursor-pointer">×</button>
          )}
        </div>
      </div>
    );
  }

  const offered = category ? products?.filter((p) => p.category === category) : products;
  if (!offered?.length) return null;
  return <SearchAdd items={stockItems(offered, currency, onPick)} label={label} placeholder={t("search")} hint={hint} disabled={disabled} />;
}
