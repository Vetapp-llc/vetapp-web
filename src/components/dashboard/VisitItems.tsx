"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { inputClass, Notice } from "@/components/ui/kit";
import { useTemplates } from "./views/TemplatesView";
import type { PriceItem, VisitLine } from "@/lib/hooks/useClinicFeatures";
import type { StockProduct } from "@/lib/types/api";
import { unitLabel } from "./ProcedureFieldInputs";
import { StockPicker } from "./StockPicker";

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
export function VisitItems({
  stock,
  addProduct,
  prices,
  species,
  lines,
  add,
  change,
  currency,
  disabled,
}: {
  stock: StockProduct[] | undefined;
  addProduct: (p: StockProduct) => void;
  prices: PriceItem[];
  species: string;
  lines: VisitLine[];
  add: (items: PriceItem[]) => void;
  change: (lines: VisitLine[]) => void;
  currency: string;
  disabled: boolean;
}) {
  const c = useTranslations("catalog"),
    t = useTranslations("templates"),
    s = useTranslations("stock"),
    v = useTranslations("visit"),
    f = useTranslations("features");
  const templates = useTemplates();
  const [selected, select] = useState<number[]>([]),
    [error, fail] = useState(false);
  const [missing, setMissing] = useState<number[]>([]);
  function append(ids: number[]) {
    const items = ids
      .map((id) => prices.find((p) => p.id === id))
      .filter((p): p is PriceItem => !!p);
    setMissing(ids.filter(id => !items.some(p => p.id === id)));
    if (
      items.some((p) => !/^\d{1,9}(\.\d{1,2})?$/.test(p.price))
    ) {
      fail(true);
      return;
    }
    fail(false);
    if (items.length) add(items);
  }
  function exclude(excluded: boolean) {
    change(
      lines.map((x, i) => (selected.includes(i) ? { ...x, excluded } : x)),
    );
    select([]);
  }
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-3">
      <StockPicker products={stock} currency={currency} disabled={disabled} onPick={addProduct}
        label={s("usedProducts")} hint={s("fromStockHint")} />
      <div className="grid gap-2 sm:grid-cols-2">
        <select
          aria-label={t("apply") + " · " + t("procedure")}
          className={inputClass}
          value=""
          onChange={(e) => {
            const x = templates.data?.find(
              (x) => x.id === Number(e.target.value),
            );
            if (x) append(x.data.prices);
          }}
        >
          <option value="" disabled>
            + {t("procedure")} · {t("title")}
          </option>
          {templates.data
            ?.filter(
              (x) =>
                x.kind === "procedure" && [species, "all"].includes(x.species),
            )
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
        </select>
        {["other", "drug", "supply"].map((group) => (
          <select
            key={group}
            aria-label={c(group)}
            className={inputClass}
            value=""
            onChange={(e) => append([Number(e.target.value)])}
          >
            <option disabled value="">
              + {c(group)}
            </option>
            {prices
              .filter((p) => (p.catalog?.category || "other") === group)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.price} {currency}
                </option>
              ))}
          </select>
        ))}
      </div>
      {!!missing.length && <Notice>{c("unavailableItems")} {missing.map(id => "#" + id).join(", ")}</Notice>}
      {error && <Notice>{c("missing")}</Notice>}
      {!!lines.length && (
        <>
          <div className="flex gap-3 text-sm text-primary font-semibold">
            <button
              type="button"
              disabled={!selected.length}
              className="disabled:opacity-50"
              onClick={() => exclude(true)}
            >
              {c("exclude")}
            </button>
            {lines.some((x) => x.excluded) && (
              <button
                type="button"
                disabled={!selected.length}
                onClick={() => exclude(false)}
              >
                {c("include")}
              </button>
            )}
          </div>
          {lines.map((x, i) => (
            <div
              key={i}
              className="flex flex-wrap items-center gap-2 text-sm border-b border-gray-100 pb-2"
            >
              <label className="flex gap-2 items-center mr-auto">
                <input
                  type="checkbox"
                  checked={selected.includes(i)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, i]
                        : selected.filter((n) => n !== i),
                    )
                  }
                />
                <span
                  className={x.excluded ? "line-through text-gray-500" : ""}
                >
                  {x.name} · {x.unitPrice} {currency}
                </span>
              </label>
              <input
                aria-label={c("quantity") + " " + x.name}
                className={inputClass + " max-w-20"}
                inputMode="decimal"
                value={x.quantity}
                aria-invalid={!validLine(x)}
                onChange={(e) =>
                  change(
                    lines.map((l, j) =>
                      i === j ? { ...l, quantity: e.target.value } : l,
                    ),
                  )
                }
              />
              {x.unit && unitLabel(x.unit, v)}
              <b className="min-w-16 text-right">
                {validLine(x) ? lineTotal(x) + " " + currency : "—"}
              </b>
              <button
                type="button"
                onClick={() => {
                  change(lines.filter((_, j) => i !== j));
                  select([]);
                }}
                className="p-2 text-red-700"
              >
                {f("delete")}
              </button>
            </div>
          ))}
        </>
      )}
    </fieldset>
  );
}
