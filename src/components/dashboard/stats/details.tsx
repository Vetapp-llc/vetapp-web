"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { ExpenseCategory, FinanceStats, StockCategory } from "@/lib/types/api";
import { localizeProcedureType } from "@/lib/utils/localize";
import { money, periodSteps } from "@/lib/utils/money";
import { STOCK_CATEGORIES } from "@/lib/utils/stock";
import { inputClass } from "@/components/ui/kit";
import { useQuantityText } from "../StockPicker";
import { EXPENSE_CATEGORIES } from "../views/ExpensesView";
import { DataTable, MoneyColumns, Panel, SERIES, Shares, Tile } from "./charts";

// The server sends the period's rows once; these filters work on them here.

interface Props { data: FinanceStats; currency: string }

const chip = (on: boolean) => `cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold ${on ? "bg-primary text-white" : "bg-gray-100 text-foreground-muted hover:bg-gray-200"}`;
const select = `${inputClass} !mt-0 sm:!w-60`;

/** Adds up rows that share a key; `row` is the first of them. */
function group<T, S extends Record<string, number>>(rows: T[], key: (r: T) => string, sums: (r: T) => S) {
  const out = new Map<string, S & { key: string; row: T }>();
  for (const row of rows) {
    const k = key(row);
    const old = out.get(k);
    const add = sums(row);
    const total = old ? Object.fromEntries(Object.keys(add).map((n) => [n, old[n] + add[n]])) as S : add;
    out.set(k, { ...total, key: k, row: old?.row ?? row });
  }
  return [...out.values()];
}

export function ServiceStats({ data, currency }: Props) {
  const t = useTranslations("stats");
  const locale = useLocale();
  const [vet, setVet] = useState("");
  const [types, setTypes] = useState<string[]>([]);
  const m = (n: number) => money(n, currency);
  const typeName = (s: FinanceStats["services"][number]) => localizeProcedureType(s.name, locale) || s.name || s.tp;
  const vetName = (s: FinanceStats["services"][number]) => s.vetName || t("unknownVet");
  const sums = (s: FinanceStats["services"][number]) => ({ count: s.count, total: s.total, unpaid: s.unpaid ?? 0 });
  const byVet = (s: FinanceStats["services"][number]) => s.vetName ? s.vet ?? "" : "";
  const vets = group(data.services, byVet, sums).sort((a, b) => b.total - a.total);
  const allTypes = group(data.services, (s) => s.tp, sums).sort((a, b) => b.count - a.count);
  // A choice the new period has none of no longer filters.
  const vetOn = vets.some((v) => v.key === vet && vet) ? vet : "";
  const typesOn = types.filter((tp) => allTypes.some((x) => x.key === tp));
  const rows = data.services.filter((s) => (!vetOn || byVet(s) === vetOn) && (!typesOn.length || typesOn.includes(s.tp)));
  const sum = group(rows, () => "", sums)[0] ?? { count: 0, total: 0, unpaid: 0 };
  const steps = periodSteps(data.from, data.to, !!data.byMonth);
  const perStep = new Map(group(rows, (s) => s.period, sums).map((x) => [x.key, x.total]));
  const table = (key: (s: typeof rows[number]) => string, name: (s: typeof rows[number]) => string) =>
    group(rows, key, sums).sort((a, b) => b.total - a.total || b.count - a.count).map((x) => [name(x.row), x.count, m(x.total), x.unpaid ? <span key="u" className="text-red-700">{m(x.unpaid)}</span> : "—"]);
  const head = [t("count"), t("sum"), t("unpaid")];

  return (
    <>
      <div className="space-y-3">
        <select aria-label={t("vet")} className={select} value={vetOn} onChange={(e) => setVet(e.target.value)}>
          <option value="">{t("allVets")}</option>
          {vets.filter((v) => v.key).map((v) => <option key={v.key} value={v.key}>{vetName(v.row)}</option>)}
        </select>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={!typesOn.length} onClick={() => setTypes([])} className={chip(!typesOn.length)}>{t("all")}</button>
          {allTypes.map((x) => (
            <button key={x.key} type="button" aria-pressed={typesOn.includes(x.key)} className={chip(typesOn.includes(x.key))}
              onClick={() => setTypes(typesOn.includes(x.key) ? typesOn.filter((k) => k !== x.key) : [...typesOn, x.key])}>
              {typeName(x.row)} <span className="opacity-70">{x.count}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label={t("count")} value={String(sum.count)} />
        <Tile label={t("billed")} value={m(sum.total)} note={sum.count > 0 && `${t("averageOne")}: ${m(Math.round(sum.total / sum.count))}`} />
        <Tile label={t("unpaid")} value={m(sum.unpaid)} />
      </div>
      <Panel title={t(data.byMonth ? "billedByMonth" : "billedByDay")} note={t("billedHint")}>
        <MoneyColumns periods={steps} currency={currency} series={[{ label: t("sum"), color: SERIES[0], values: steps.map((p) => perStep.get(p) ?? 0) }]} />
      </Panel>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={t("byType")}><DataTable empty={t("nothing")} head={[t("procedure"), ...head]} rows={table((s) => s.tp, typeName)} /></Panel>
        <Panel title={t("byVet")}><DataTable empty={t("nothing")} head={[t("vet"), ...head]} rows={table(byVet, vetName)} /></Panel>
      </div>
    </>
  );
}

export function ProductStats({ data, currency }: Props) {
  const t = useTranslations("stats");
  const ts = useTranslations("stock");
  const { amount } = useQuantityText();
  const [category, setCategory] = useState<StockCategory | "">("");
  const [kind, setKind] = useState<"" | "sale" | "procedure" | "writeOff">("");
  const m = (n: number) => money(n, currency);
  const inCategory = data.products.filter((p) => !category || p.category === category);
  const rows = inCategory.filter((p) => !kind || p.kind === kind);
  const of = (k: string, field: "income" | "cost") => inCategory.filter((p) => p.kind === k).reduce((s, p) => s + (p[field] ?? 0), 0);
  const sold = of("sale", "income");
  const products = group(rows, (p) => String(p.id), (p) => ({ quantity: p.quantity, income: p.income ?? 0, cost: p.cost ?? 0 }))
    .sort((a, b) => b.income - a.income || b.cost - a.cost);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label={t("stockCost")} value={m(data.stock.cost)} note={data.stock.unpriced ? t("unpricedStock") : t("stockNow")} />
        <Tile label={t("stockSale")} value={m(data.stock.sale)} note={t("stockNow")} />
        <Tile label={t("purchased")} value={m(data.stock.purchased)} note={t("inPeriod")} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={ts("allCategories")} className={select} value={category} onChange={(e) => setCategory(e.target.value as StockCategory | "")}>
          <option value="">{ts("allCategories")}</option>
          {STOCK_CATEGORIES.map((c) => <option key={c} value={c}>{ts(c)}</option>)}
        </select>
        {(["", "sale", "procedure", "writeOff"] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{t(k ? `kind_${k}` : "all")}</button>)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={t("shopIncome")} value={m(sold)} />
        <Tile label={t("shopProfit")} value={m(sold - of("sale", "cost"))} note={t("shopProfitHint")} />
        <Tile label={t("usedCost")} value={m(of("procedure", "cost"))} />
        <Tile label={t("lostCost")} value={m(of("writeOff", "cost"))} />
      </div>
      <Panel title={t("productTable")}>
        <DataTable empty={t("nothing")} head={[ts("product"), ts("amount"), t("shopIncome"), t("costShort")]}
          rows={products.map((p) => [p.row.name, amount(Math.round(p.quantity * 1000) / 1000, p.row.unit ?? ""), p.income ? m(p.income) : "—", p.cost ? m(p.cost) : "—"])} />
      </Panel>
    </>
  );
}

export function ExpenseStats({ data, currency }: Props) {
  const t = useTranslations("stats");
  const te = useTranslations("expenses");
  const [category, setCategory] = useState<ExpenseCategory | "">("");
  const m = (n: number) => money(n, currency);
  const rows = data.expenses.filter((e) => !category || e.category === category);
  const sums = (e: FinanceStats["expenses"][number]) => ({ amount: e.amount, tax: e.tax ?? 0 });
  const sum = group(rows, () => "", sums)[0] ?? { amount: 0, tax: 0 };
  const steps = periodSteps(data.from, data.to, !!data.byMonth);
  const perStep = new Map(group(rows, (e) => e.period, sums).map((x) => [x.key, x.amount]));
  const names = group(rows, (e) => `${e.category}\n${e.name}`, sums).sort((a, b) => b.amount - a.amount);
  const label = (c: string) => te(c as ExpenseCategory);

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={!category} onClick={() => setCategory("")} className={chip(!category)}>{t("all")}</button>
        {EXPENSE_CATEGORIES.map((c) => <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={chip(category === c)}>{te(c)}</button>)}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label={te("total")} value={m(sum.amount)} />
        <Tile label={te("inHand")} value={m(sum.amount - sum.tax)} />
        <Tile label={te("toBudget")} value={m(sum.tax)} />
      </div>
      <Panel title={t(data.byMonth ? "expensesByMonth" : "expensesByDay")}>
        <MoneyColumns periods={steps} currency={currency} series={[{ label: te("total"), color: SERIES[1], values: steps.map((p) => perStep.get(p) ?? 0) }]} />
      </Panel>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={t("byCategory")}>
          <Shares currency={currency} color={SERIES[1]} empty={t("nothing")} rows={group(rows, (e) => e.category, sums).map((x) => ({ key: x.key, label: label(x.key), value: x.amount }))} />
        </Panel>
        <Panel title={t("byName")}>
          <DataTable empty={t("nothing")} head={[te("name"), te("total"), te("toBudget")]} rows={names.map((x) => [<span key="n">{x.row.name}<span className="block text-xs font-normal text-foreground-muted">{label(x.row.category)}</span></span>, m(x.amount), x.tax ? m(x.tax) : "—"])} />
        </Panel>
      </div>
    </>
  );
}
