"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { todayGeorgia } from "@/lib/api/request";
import type { FinanceStats } from "@/lib/types/api";
import { useFinance } from "@/lib/hooks/useClinicFeatures";
import { useBranch } from "@/lib/hooks/useBranch";
import { money, monthEnd, periodSteps, shiftMonth } from "@/lib/utils/money";
import { Notice, PageTitle, inputClass } from "@/components/ui/kit";
import { FiscalLedger, useRegister } from "../FiscalCheckout";
import { Skeleton, Tabs, pageCard } from "../pages/PageChrome";
import { EXPENSE_CATEGORIES } from "../views/ExpensesView";
import { MoneyColumns, Panel, SERIES, Shares, Tile } from "./charts";
import { ExpenseStats, ProductStats, ServiceStats } from "./details";
import { PatientStats } from "./PatientStats";

type Tab = "overview" | "services" | "products" | "expenses" | "patients";

/** Ready-made periods. They end with this month, so its monthly expenses all count. */
function presets(today: string): [string, string, string][] {
  const month = today.slice(0, 7);
  const last = shiftMonth(month, -1);
  const months = (n: number): [string, string] => [`${shiftMonth(month, 1 - n)}-01`, monthEnd(month)];
  return [
    ["today", today, today],
    ["thisMonth", ...months(1)],
    ["lastMonth", `${last}-01`, monthEnd(last)],
    ["months3", ...months(3)],
    ["months6", ...months(6)],
    ["thisYear", `${today.slice(0, 4)}-01-01`, monthEnd(month)],
  ];
}

export function StatsTab() {
  const t = useTranslations("stats");
  const branch = useBranch();
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const ready = presets(todayGeorgia());
  const [[from, to], setRange] = useState([ready[1][1], ready[1][2]]);
  const [tab, setTab] = useState<Tab>("overview");
  const { data, error, isPlaceholderData } = useFinance(from, to);
  // The server reports on up to five years at once.
  const bad = !from || !to || from > to || Date.parse(to) - Date.parse(from) > 5 * 366 * 86400000;

  return (
    <div>
      <PageTitle>{t("title")}{branch && ` · ${branch}`}</PageTitle>
      <div className={`${pageCard} mb-4 flex flex-wrap items-center gap-3 p-3`}>
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
          {ready.map(([id, a, b]) => {
            const on = a === from && b === to;
            return <button key={id} type="button" aria-pressed={on} onClick={() => setRange([a, b])} className={`cursor-pointer rounded-md px-3 py-1.5 ${on ? "bg-white text-primary shadow-sm" : "text-foreground-muted hover:text-primary-dark"}`}>{t(id)}</button>;
          })}
        </div>
        <div className="flex items-center gap-2 text-sm text-foreground-muted">
          <input type="date" aria-label={t("from")} className={`${inputClass} !mt-0 !w-36`} value={from} onChange={(e) => setRange([e.target.value, to])} />
          –
          <input type="date" aria-label={t("to")} className={`${inputClass} !mt-0 !w-36`} value={to} onChange={(e) => setRange([from, e.target.value])} />
        </div>
      </div>
      <Tabs label={t("title")} value={tab} onChange={setTab} tabs={(["overview", "services", "products", "expenses", "patients"] as const).map((id) => [id, t(id)])} />
      {bad ? <Notice>{t("badPeriod")}</Notice> : error ? <Notice>{error.message}</Notice> : !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
      ) : (
        <div className={`space-y-4 transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`}>
          {tab === "overview" && <Overview data={data} currency={currency} />}
          {tab === "services" && <ServiceStats data={data} currency={currency} />}
          {tab === "products" && <ProductStats data={data} currency={currency} />}
          {tab === "expenses" && <ExpenseStats data={data} currency={currency} />}
          {tab === "patients" && <PatientStats data={data} />}
        </div>
      )}
      {tab === "overview" && currency === "₽" && <div className="mt-4"><FiscalLedger /></div>}
    </div>
  );
}

const total = <T,>(rows: T[], of: (row: T) => number) => rows.reduce((s, r) => s + of(r), 0);

function Overview({ data, currency }: { data: FinanceStats; currency: string }) {
  const t = useTranslations("stats");
  const te = useTranslations("expenses");
  const { totals, previous } = data;
  const m = (n: number) => money(n, currency);
  const before = (n: number) => t("before", { value: m(n) });
  const steps = periodSteps(data.from, data.to, !!data.byMonth);
  const by = <T extends { period: string; amount: number }>(rows: T[]) => {
    const sums = new Map<string, number>();
    for (const r of rows) sums.set(r.period, (sums.get(r.period) ?? 0) + r.amount);
    return steps.map((p) => sums.get(p) ?? 0);
  };
  const income = by(data.income);
  const spent = by([...data.expenses, ...data.costs]);
  const tax = total(data.expenses, (r) => r.tax ?? 0);
  const services = total(data.income.filter((r) => r.source === "services"), (r) => r.amount);
  const unpaid = total(data.services, (r) => r.unpaid ?? 0);
  const part = (key: string, label: string, of: (r: FinanceStats["income"][number]) => boolean) => ({ key, label, value: total(data.income.filter(of), (r) => r.amount) });

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <section aria-label={t("profit")} className={`${pageCard} p-5 lg:row-span-2`}>
          <p className="text-sm font-semibold text-foreground-muted">{t("profit")}</p>
          <p className="mt-1 text-4xl font-bold text-primary-dark xl:text-5xl">{m(totals.profit)}</p>
          <p className="mt-1 text-xs text-foreground-muted">{before(previous.profit)}</p>
          <dl className="mt-4 space-y-2 border-t border-gray-100 pt-4 text-sm">
            {([["income", totals.income], ["spent", -totals.expenses], ["cost", -totals.cost]] as const).map(([key, value]) => (
              <div key={key} className="flex justify-between gap-3"><dt className="text-foreground-muted">{t(key)}</dt><dd className="whitespace-nowrap font-semibold tabular-nums text-primary-dark">{m(value)}</dd></div>
            ))}
          </dl>
          {data.products.some((p) => p.unpriced) && <p className="mt-3 text-xs text-amber-800">{t("unpriced")}</p>}
        </section>
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2 lg:row-span-2">
          <Tile label={t("income")} value={m(totals.income)} note={before(previous.income)} />
          <Tile label={t("spent")} value={m(totals.expenses)} note={<>{before(previous.expenses)}{tax > 0 && <><br />{te("toBudget")}: <b>{m(tax)}</b></>}</>} />
          <Tile label={t("visits")} value={String(totals.visits)} note={<>{t("before", { value: previous.visits })}<br />{t("average")}: <b>{m(totals.visits ? Math.round(services / totals.visits) : 0)}</b></>} />
          <Tile label={t("unpaid")} value={m(unpaid)} note={t("unpaidHint")} />
        </div>
      </div>
      <Panel title={t(data.byMonth ? "moneyByMonth" : "moneyByDay")}>
        <MoneyColumns periods={steps} currency={currency}
          series={[{ label: t("income"), color: SERIES[0], values: income }, { label: t("allSpent"), color: SERIES[1], values: spent }]}
          extra={{ label: t("profit"), values: income.map((v, i) => v - spent[i]) }} />
      </Panel>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Panel title={t("incomeFrom")}>
          <Shares currency={currency} empty={t("nothing")} rows={[part("services", t("services"), (r) => r.source === "services"), part("shop", t("shop"), (r) => r.source === "shop")]} />
        </Panel>
        <Panel title={t("paidBy")}>
          <Shares currency={currency} empty={t("nothing")} rows={[part("card", t("card"), (r) => r.method === "card"), part("cash", t("cash"), (r) => r.method === "cash"), part("other", t("otherMethod"), (r) => !r.method)]} />
        </Panel>
        <Panel title={t("spentOn")}>
          <Shares currency={currency} color={SERIES[1]} empty={t("nothing")} rows={[
            ...EXPENSE_CATEGORIES.map((c) => ({ key: c, label: te(c), value: total(data.expenses.filter((r) => r.category === c), (r) => r.amount) })),
            { key: "cost", label: t("cost"), value: totals.cost },
          ]} />
        </Panel>
      </div>
      <p className="text-xs text-foreground-muted">{t("how")}</p>
    </>
  );
}
