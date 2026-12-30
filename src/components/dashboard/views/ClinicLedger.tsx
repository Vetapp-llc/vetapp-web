"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRegister } from "../FiscalCheckout";
import { useBranch } from "@/lib/hooks/useBranch";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { Link } from "@/i18n/navigation";
import { petHref } from "@/lib/utils/routes";
import { inputClass, Notice } from "@/components/ui/kit";
import { QueueList, useWaitingForMe } from "../Reception";

type Row = {
  id: number;
  day: string;
  description: string;
  amount: number;
  branch: string;
  pet: string;
  name: string;
};
export function ClinicLedger({ view }: { view: "expenses" | "reminders" }) {
  const t = useTranslations("menu"),
    branch = useBranch(),
    expense = view === "expenses",
    today = todayGeorgia();
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const [from, start] = useState(expense ? today.slice(0, 8) + "01" : today);
  const [to, end] = useState(
    expense
      ? today
      : new Date(Date.parse(today) + 30 * 86400000).toISOString().slice(0, 10),
  );
  const [busy, lock] = useState(false),
    [error, fail] = useState("");
  const valid = !!from && !!to && from <= to;
  const cache = useQueryClient();
  const q = useQuery<Row[]>({
    queryKey: [view, branch, from, to],
    queryFn: () =>
      apiRequest("GET", "/" + view + "?from=" + from + "&to=" + to),
    enabled: valid,
    retry: false,
  });
  async function submit(id?: number, form?: HTMLFormElement) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      const data = form ? Object.fromEntries(new FormData(form)) : undefined;
      await apiRequest(
        id ? "DELETE" : "POST",
        "/expenses" + (id ? "/" + id : ""),
        data,
      );
      if (form) {
        form.reset();
        if (data && (String(data.day) < from || String(data.day) > to)) {
          start(String(data.day));
          end(String(data.day));
        }
      }
      await cache.invalidateQueries({ queryKey: ["expenses"] });
    } catch (e) {
      fail(e instanceof Error ? e.message : t("denied"));
    } finally {
      lock(false);
    }
  }
  const money = (n: number) => (n / 100).toFixed(2) + " " + currency;
  const waiting = useWaitingForMe();
  const reception = useTranslations("reception");
  return (
    <>
    {!expense && waiting.length > 0 && (
      <section className="mb-4 rounded-2xl border border-amber-200 bg-white p-5">
        <h2 className="text-base font-bold text-amber-900">{reception("waiting")} · {waiting.length}</h2>
        <QueueList rows={waiting} empty="" />
      </section>
    )}
    <section className="rounded-2xl bg-white p-5 space-y-4 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-primary-dark">
          {t(view)} {expense && branch && "· " + branch}
        </h1>
        <div className="flex flex-wrap gap-2">
          {[
            [from, start],
            [to, end],
          ].map(([day, set], i) => (
            <label key={i}>
              {t(i ? "to" : "from")}
              <input
                className={inputClass}
                type="date"
                required
                min={i ? from : undefined}
                max={i ? undefined : to}
                value={String(day)}
                onChange={(e) => (set as (v: string) => void)(e.target.value)}
              />
            </label>
          ))}
        </div>
      </header>
      {q.isError && <Notice>{q.error.message}</Notice>}
      {error && <Notice>{error}</Notice>}
      {q.isFetching && <p aria-busy>…</p>}
      {expense && q.isSuccess && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-xl bg-blue-50/60 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(undefined, e.currentTarget);
          }}
        >
          <input
            type="date"
            name="day"
            required
            aria-label={t("expenses")}
            className={inputClass + " max-w-44"}
            defaultValue={today}
          />
          <input
            name="description"
            required
            maxLength={250}
            className={inputClass + " flex-1 min-w-40"}
            placeholder={t("description")}
            aria-label={t("description")}
          />
          <input
            type="number"
            required
            name="amount"
            step="0.01"
            min="0.01"
            className={inputClass + " max-w-36"}
            placeholder={t("amount") + " " + currency}
            aria-label={t("amount")}
          />
          <button
            className="rounded-lg bg-primary text-white font-bold px-4 py-2"
            disabled={busy}
          >
            + {t("add")}
          </button>
        </form>
      )}
      {q.data?.length === 0 && (
        <p className="py-6 text-center text-slate-500">{t("emptyPeriod")}</p>
      )}
      <ul className="divide-y divide-slate-100">
        {q.data?.map((row) => (
          <li className="flex items-center flex-wrap gap-3 py-3" key={row.id}>
            <time className="tabular-nums text-slate-500">{row.day}</time>
            {expense ? (
              row.branch && <span>{row.branch}</span>
            ) : (
              <Link className="font-bold text-primary [overflow-wrap:anywhere] sm:w-40" href={petHref(row.pet)}>
                {row.name} ↗
              </Link>
            )}
            <span className="flex-1 break-words min-w-32">
              {row.description}
            </span>
            {expense && (
              <>
                <strong>{money(row.amount)}</strong>
                <button
                  aria-label={t("confirmExpense")}
                  disabled={busy}
                  onClick={() => {
                    if (confirm(t("confirmExpense"))) void submit(row.id);
                  }}
                  className="px-3 text-red-600 text-xl"
                >
                  ×
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {expense && !!q.data?.length && (
        <p className="text-right font-bold">
          {t("total")} · {money(q.data.reduce((sum, r) => sum + r.amount, 0))}
        </p>
      )}
    </section>
    </>
  );
}
