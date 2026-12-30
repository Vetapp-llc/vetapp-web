"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useBranch } from "@/lib/hooks/useBranch";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { Link } from "@/i18n/navigation";
import { petHref } from "@/lib/utils/routes";
import { Field, Notice, inputClass } from "@/components/ui/kit";
import { QueueList, useWaitingForMe } from "../Reception";

type Row = { id: number; day: string; description: string; pet: string; name: string };

/** Patients waiting now, and the visits due in the next month. */
export function RemindersView() {
  const t = useTranslations("menu");
  const reception = useTranslations("reception");
  const branch = useBranch();
  const [from, setFrom] = useState(todayGeorgia);
  const [to, setTo] = useState(() => new Date(Date.parse(todayGeorgia()) + 30 * 86400000).toISOString().slice(0, 10));
  const q = useQuery<Row[]>({
    queryKey: ["reminders", branch, from, to],
    queryFn: () => apiRequest("GET", `/reminders?from=${from}&to=${to}`),
    enabled: !!from && !!to && from <= to,
    retry: false,
  });
  const waiting = useWaitingForMe();
  return (
    <>
      {waiting.length > 0 && (
        <section className="mb-4 rounded-2xl border border-amber-200 bg-white p-5">
          <h2 className="text-base font-bold text-amber-900">{reception("waiting")} · {waiting.length}</h2>
          <QueueList rows={waiting} empty="" />
        </section>
      )}
      <section className="space-y-4 rounded-2xl bg-white p-5 text-sm">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-bold text-primary-dark">{t("reminders")}</h1>
          <div className="flex flex-wrap gap-2">
            <Field label={t("from")}><input className={inputClass} type="date" max={to} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label={t("to")}><input className={inputClass} type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        </header>
        {q.isError && <Notice>{q.error.message}</Notice>}
        {q.isFetching && <p aria-busy>…</p>}
        {q.data?.length === 0 && <p className="py-6 text-center text-slate-500">{t("emptyPeriod")}</p>}
        <ul className="divide-y divide-slate-100">
          {q.data?.map((row) => (
            <li className="flex flex-wrap items-center gap-3 py-3" key={row.id}>
              <time className="tabular-nums text-slate-500">{row.day}</time>
              <Link className="font-bold text-primary [overflow-wrap:anywhere] sm:w-40" href={petHref(row.pet)}>{row.name} ↗</Link>
              <span className="min-w-32 flex-1 break-words">{row.description}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
