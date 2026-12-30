"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import type { ExpenseCategory, ExpenseRow } from "@/lib/types/api";
import { useExpenses, useStaff } from "@/lib/hooks/useClinicFeatures";
import { useBranch } from "@/lib/hooks/useBranch";
import { money, monthEnd, monthName, parseMoney, parsePercent, shiftMonth, taxPart } from "@/lib/utils/money";
import { Button, ConfirmButton, Field, Notice, PageTitle, inputClass } from "@/components/ui/kit";
import { pageCard } from "../pages/PageChrome";
import { useRegister } from "../FiscalCheckout";

export const EXPENSE_CATEGORIES: ExpenseCategory[] = ["fixed", "salary", "capital", "unexpected"];

/** One month of the clinic's expenses, by category. */
export function ExpensesView() {
  const t = useTranslations("expenses");
  const locale = useLocale();
  const branch = useBranch();
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const [month, setMonth] = useState(() => todayGeorgia().slice(0, 7));
  const { data, error, isPlaceholderData } = useExpenses(`${month}-01`, monthEnd(month));
  // One form at a time: a new expense of a category, or the one being changed.
  const [open, setOpen] = useState<{ category: ExpenseCategory; row?: ExpenseRow }>();
  const go = (next: string) => {
    setMonth(next);
    setOpen(undefined);
  };
  const sum = (rows: ExpenseRow[], of: (r: ExpenseRow) => number) => rows.reduce((s, r) => s + of(r), 0);
  const total = sum(data ?? [], (r) => r.amount);
  const tax = sum(data ?? [], (r) => r.tax);
  const arrow = "flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-gray-200 bg-white text-lg text-primary-dark hover:bg-gray-50";

  return (
    <div>
      <PageTitle actions={(
        <div className="flex items-center gap-2">
          <button type="button" aria-label={t("previousMonth")} onClick={() => go(shiftMonth(month, -1))} className={arrow}>‹</button>
          <b className="w-40 text-center text-sm text-primary-dark" aria-live="polite">{monthName(month, locale)}</b>
          <button type="button" aria-label={t("nextMonth")} onClick={() => go(shiftMonth(month, 1))} className={arrow}>›</button>
        </div>
      )}>{t("title")}{branch && ` · ${branch}`}</PageTitle>
      {error && <Notice>{error.message}</Notice>}
      <dl className={`mb-4 grid gap-3 sm:grid-cols-3 ${isPlaceholderData ? "opacity-60" : ""}`}>
        {([["total", total], ["inHand", total - tax], ["toBudget", tax]] as const).map(([key, value]) => (
          <div key={key} className={`${pageCard} px-5 py-4`}>
            <dt className="text-xs font-medium text-foreground-muted">{t(key)}</dt>
            <dd className="mt-1 text-2xl font-bold text-primary-dark">{money(value, currency)}</dd>
          </div>
        ))}
      </dl>
      <div className={`grid items-start gap-4 lg:grid-cols-2 ${isPlaceholderData ? "opacity-60" : ""}`}>
        {EXPENSE_CATEGORIES.map((category) => {
          const rows = (data ?? []).filter((r) => r.category === category);
          const form = open?.category === category ? open : undefined;
          return (
            <section key={category} aria-label={t(category)} className={`${pageCard} p-5`}>
              <header className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-primary-dark">{t(category)}</h2>
                  <p className="text-xs text-foreground-muted">{t(`${category}Hint`)}</p>
                </div>
                <b className="shrink-0 whitespace-nowrap text-lg text-primary-dark">{money(sum(rows, (r) => r.amount), currency)}</b>
              </header>
              <ul className="mt-3 divide-y divide-gray-100 text-sm">
                {rows.map((row) => form?.row?.id === row.id ? (
                  <li key={row.id} className="py-3"><ExpenseForm category={category} row={row} month={month} currency={currency} onClose={() => setOpen(undefined)} onSaved={go} /></li>
                ) : (
                  <ExpenseItem key={row.id} row={row} month={month} currency={currency} onEdit={() => setOpen({ category, row })} />
                ))}
              </ul>
              {form && !form.row
                ? <ExpenseForm key={month} category={category} month={month} currency={currency} onClose={() => setOpen(undefined)} onSaved={go} />
                : <div className="mt-3"><Button small variant="secondary" disabled={!data} onClick={() => setOpen({ category })}>+ {t("add")}</Button></div>}
            </section>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-foreground-muted">{t("stockHint")}</p>
    </div>
  );
}

function ExpenseItem({ row, month, currency, onEdit }: { row: ExpenseRow; month: string; currency: string; onEdit: () => void }) {
  const t = useTranslations("expenses");
  const locale = useLocale();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stops = row.monthly && row.since.slice(0, 7) < month;
  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await apiRequest("DELETE", `/expenses/${row.id}?month=${month}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("failed"));
    }
    await qc.invalidateQueries({ queryKey: ["expenses"] });
    setBusy(false);
  };
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 py-3">
      <div className="min-w-40 flex-1">
        <p className="font-semibold text-primary-dark [overflow-wrap:anywhere]">{row.description}</p>
        <p className="text-xs text-foreground-muted">{[row.day, row.monthly && t("monthly"), row.branch].filter(Boolean).join(" · ")}</p>
        {row.tax > 0 && (
          <p className="mt-0.5 text-xs text-foreground-muted">
            {t("inHand")}: <b className="text-primary-dark">{money(row.amount - row.tax, currency)}</b> · {t("toBudget")} ({row.taxPercent}%): <b className="text-primary-dark">{money(row.tax, currency)}</b>
          </p>
        )}
      </div>
      <b className="whitespace-nowrap text-primary-dark">{money(row.amount, currency)}</b>
      <div className="flex gap-1">
        <Button small variant="ghost" disabled={busy} onClick={onEdit}>{t("edit")}</Button>
        <ConfirmButton disabled={busy} confirmLabel={stops ? t("confirmStop", { month: monthName(month, locale) }) : t("confirmDelete")} onConfirm={remove}>{t(stops ? "stop" : "delete")}</ConfirmButton>
      </div>
      {error && <div className="w-full"><Notice>{error}</Notice></div>}
    </li>
  );
}

function ExpenseForm({ category: first, row, month, currency, onClose, onSaved }: {
  category: ExpenseCategory; row?: ExpenseRow; month: string; currency: string; onClose: () => void; onSaved: (month: string) => void;
}) {
  const t = useTranslations("expenses");
  const locale = useLocale();
  const qc = useQueryClient();
  const { data: staff } = useStaff(true);
  const today = todayGeorgia();
  const [category, setCategory] = useState(first);
  const [f, setF] = useState({
    description: row?.description ?? "", amount: row ? String(row.amount / 100) : "", percent: row?.taxPercent ? String(row.taxPercent) : "",
    day: row?.day ?? (today.startsWith(month) ? today : `${month}-01`),
    monthly: row?.monthly ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const monthly = category === "fixed" || (category === "salary" && f.monthly);
  const amount = parseMoney(f.amount);
  const percent = parsePercent(f.percent);
  const tax = amount && percent !== null ? taxPart(amount, percent) : 0;
  // A monthly expense changes from this month on, so its day stays in it.
  const within = row?.monthly ? { min: `${month}-01`, max: monthEnd(month) } : {};
  const ready = !!f.description.trim() && !!amount && percent !== null && /^\d{4}-\d{2}-\d{2}$/.test(f.day) && (!row?.monthly || f.day.startsWith(month));

  const save = async () => {
    if (busy || !ready) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(row ? "PUT" : "POST", row ? `/expenses/${row.id}?month=${month}` : "/expenses", {
        day: f.day, category, description: f.description.trim(), amount: (amount! / 100).toFixed(2), taxPercent: percent, monthly,
      });
      await qc.invalidateQueries({ queryKey: ["expenses"] });
      onSaved(f.day.slice(0, 7));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("failed"));
      setBusy(false);
    }
  };

  return (
    <form className="mt-3 space-y-3 rounded-xl bg-blue-50/60 p-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {row && (
        <Field label={t("category")}>
          <select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}
          </select>
        </Field>
      )}
      <Field label={`${t(category === "salary" ? "person" : "name")} *`}>
        <input autoFocus className={inputClass} maxLength={250} list={category === "salary" ? "expense-staff" : undefined} placeholder={t(`${category}Example`)} value={f.description} onChange={(e) => set({ description: e.target.value })} />
        {category === "salary" && (
          <datalist id="expense-staff">{[...new Set(staff?.map((s) => s.first_name.trim()))].filter(Boolean).map((n) => <option key={n} value={n} />)}</datalist>
        )}
      </Field>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Field label={`${t("amount")} (${currency}) *`}>
          <input className={`${inputClass} ${f.amount && !amount ? "border-red-400" : ""}`} inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        <Field label={t("taxPercent")}>
          <input className={`${inputClass} ${percent === null ? "border-red-400" : ""}`} inputMode="decimal" placeholder="0" value={f.percent} onChange={(e) => set({ percent: e.target.value })} />
        </Field>
      </div>
      {!!amount && tax > 0 && (
        <dl role="status" className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-white px-3 py-2"><dt className="text-xs text-foreground-muted">{t("inHand")}</dt><dd className="font-bold text-primary-dark">{money(amount - tax, currency)}</dd></div>
          <div className="rounded-lg bg-white px-3 py-2"><dt className="text-xs text-foreground-muted">{t("toBudget")}</dt><dd className="font-bold text-primary-dark">{money(tax, currency)}</dd></div>
        </dl>
      )}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <Field label={t(monthly ? "firstDay" : "day")}>
          <input type="date" className={`${inputClass} block !w-44`} {...within} value={f.day} onChange={(e) => set({ day: e.target.value })} />
        </Field>
        {category === "salary" && (
          <label className="flex items-center gap-2 py-2 text-sm text-primary-dark">
            <input type="checkbox" className="h-4 w-4 accent-primary" checked={f.monthly} onChange={(e) => set({ monthly: e.target.checked })} />{t("everyMonth")}
          </label>
        )}
      </div>
      {row?.monthly && row.since.slice(0, 7) < month && <p className="text-xs text-foreground-muted">{t("changeFrom", { month: monthName(month, locale) })}</p>}
      {error && <Notice>{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button small variant="secondary" onClick={onClose}>{t("cancel")}</Button>
        <Button small type="submit" disabled={busy || !ready}>{t(busy ? "saving" : "save")}</Button>
      </div>
    </form>
  );
}
