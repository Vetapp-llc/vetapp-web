"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { StockCategory, StockProduct } from "@/lib/types/api";
import { STOCK_CATEGORIES, kindLabel, packBreakdown, searchProducts } from "@/lib/utils/stock";
import { inputClass, labelClass } from "@/components/ui/kit";
import { unitLabel } from "./ProcedureFieldInputs";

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

/**
 * Finds a warehouse product by name, manufacturer, category or barcode.
 * A barcode scanner types the number and presses Enter: an exact barcode
 * is picked at once.
 */
export function StockPicker({
  products, category = "", selected, onPick, onClear, currency, label, hint, disabled, status,
}: {
  products: StockProduct[] | undefined;
  /** The category shown first; the vet can look in the others. */
  category?: StockCategory | "";
  /** A product since removed from the list is known only by what the record kept. */
  selected?: Pick<StockProduct, "name" | "manufacturer"> & Partial<StockProduct>;
  onPick: (p: StockProduct) => void;
  onClear?: () => void;
  currency: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  /** Shown on the picked product, e.g. how much will be written off. */
  status?: React.ReactNode;
}) {
  const t = useTranslations("stock");
  const { amount, inPacks } = useQuantityText();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<StockCategory | "">(category);
  const [open, setOpen] = useState(false);
  // Nothing is chosen until something is typed or an arrow is pressed: a stray Enter must not pick.
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const found = useMemo(() => searchProducts(products ?? [], query, group).slice(0, 50), [products, query, group]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  const pick = (p: StockProduct) => {
    if (p.quantity <= 0) return;
    onPick(p);
    setQuery("");
    setActive(-1);
    setOpen(false);
  };
  const move = (step: number) => {
    const next = Math.max(0, Math.min(found.length - 1, active + step));
    setOpen(true);
    setActive(next);
    if (found[next]) document.getElementById(`${listId}-${found[next].id}`)?.scrollIntoView({ block: "nearest" });
  };
  const enter = () => {
    const code = query.trim();
    const scanned = code && products?.find((p) => p.barcode === code);
    if (scanned) return pick(scanned);
    if (open && found[active]) pick(found[active]);
  };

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

  if (!products?.length) return null;
  return (
    <div>
      <span className={labelClass}>{label}</span>
      <div ref={root} className="relative">
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        <input
          type="search" role="combobox" aria-label={label} aria-expanded={open} aria-controls={listId}
          aria-activedescendant={open && found[active] ? `${listId}-${found[active].id}` : undefined} autoComplete="off"
          className={`${inputClass} !mt-0 min-w-0 flex-1`} placeholder={t("search")} value={query} disabled={disabled}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setQuery(e.target.value); setActive(e.target.value.trim() ? 0 : -1); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); enter(); }
            else if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); }
            else if (e.key === "Tab") setOpen(false);
            else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              move(e.key === "ArrowDown" ? 1 : -1);
            }
          }}
        />
        <select aria-label={t("procedureType")} className={`${inputClass} !mt-0 sm:!w-60`} value={group} disabled={disabled}
          onChange={(e) => { setGroup(e.target.value as StockCategory | ""); setActive(query.trim() ? 0 : -1); setOpen(true); }}>
          <option value="">{t("allCategories")}</option>
          {STOCK_CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}
        </select>
      </div>
      {open && (
        <ul id={listId} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 shadow-lg">
          {!found.length && <li className="px-4 py-3 text-sm text-foreground-muted">{t("nothingFound")}</li>}
          {found.map((p, i) => (
            <li key={p.id} id={`${listId}-${p.id}`} role="option" aria-selected={i === active} aria-disabled={p.quantity <= 0}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)} onMouseEnter={() => setActive(i)}
              className={`flex items-center justify-between gap-3 px-4 py-2 text-sm ${p.quantity > 0 ? "cursor-pointer" : "cursor-not-allowed opacity-50"} ${i === active ? "bg-primary/[0.06]" : ""}`}>
              <span className="min-w-0">
                <span className="block font-semibold text-primary-dark [overflow-wrap:anywhere]">{p.name}</span>
                <span className="block text-xs text-foreground-muted">
                  {[p.manufacturer, p.procedureName || kindLabel(p.subtype, t), p.expiry && t("until", { date: p.expiry })].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className={`block font-semibold tabular-nums ${p.quantity > 0 ? "text-primary-dark" : "text-red-600"}`}>
                  {p.quantity > 0 ? amount(p.quantity, p.unit) : t("outOfStock")}
                </span>
                <span className="block text-xs text-foreground-muted">{p.unitPrice} {currency}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      </div>
      {hint && <p className="mt-1 text-xs text-foreground-muted">{hint}</p>}
    </div>
  );
}
