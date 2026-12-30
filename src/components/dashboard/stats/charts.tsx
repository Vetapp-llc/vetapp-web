"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { axisTicks, money, monthName } from "@/lib/utils/money";
import { pageCard } from "../pages/PageChrome";

/** Checked for colour-blind readers and contrast on white, in this order. */
export const SERIES = ["#0472D8", "#C96A12", "#1A9A6B", "#9B59B6"];

export function Panel({ title, note, action, children, className = "" }: { title: string; note?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`${pageCard} min-w-0 p-5 ${className}`}>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-primary-dark">{title}</h2>
          {note && <p className="mt-0.5 text-xs text-foreground-muted">{note}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Tile({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className={`${pageCard} min-w-0 px-5 py-4`}>
      <p className="text-xs font-medium text-foreground-muted">{label}</p>
      <p className="mt-1 text-xl font-bold text-primary-dark [overflow-wrap:anywhere]">{value}</p>
      {note && <p className="mt-1 text-xs text-foreground-muted">{note}</p>}
    </div>
  );
}

export interface Series { label: string; color: string; values: number[] }

/** "2026-12-05" → "5 დეკ", "2026-12" → "დეკ 2026". */
export function usePeriodName() {
  const locale = useLocale();
  return (p: string) => (p.length === 7 ? `${monthName(p, locale, "short")} ${p.slice(0, 4)}` : `${Number(p.slice(8))} ${monthName(p.slice(0, 7), locale, "short")}`);
}

/**
 * Money by day or month as columns side by side. Pointing at (or tabbing to)
 * a period shows its numbers; the same numbers are in the table.
 */
export function MoneyColumns({ periods, series, extra, currency }: {
  periods: string[]; series: Series[];
  /** A further line of the tooltip and table, such as the profit. */
  extra?: { label: string; values: number[] };
  currency: string;
}) {
  const t = useTranslations("stats");
  const name = usePeriodName();
  const [table, setTable] = useState(false);
  const [at, setAt] = useState<number>();
  const ticks = axisTicks(Math.max(0, ...series.flatMap((s) => s.values)) / 100);
  const top = ticks[ticks.length - 1] * 100;
  const every = Math.ceil(periods.length / 8);
  const rows = periods.map((p, i) => ({ p, values: series.map((s) => s.values[i]), extra: extra?.values[i] ?? 0 })).filter((r) => r.extra || r.values.some(Boolean));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-foreground-muted">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {series.length > 1 && series.map((s) => (
            <li key={s.label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</li>
          ))}
        </ul>
        {rows.length > 0 && <button type="button" aria-pressed={table} onClick={() => setTable(!table)} className="cursor-pointer font-semibold text-primary hover:underline">{t(table ? "showChart" : "showTable")}</button>}
      </div>
      {!rows.length ? <p className="py-10 text-center text-sm text-foreground-muted">{t("nothing")}</p> : table ? (
        <DataTable head={[t("period"), ...series.map((s) => s.label), ...(extra ? [extra.label] : [])]}
          rows={rows.map((r) => [name(r.p), ...r.values.map((v) => money(v, currency)), ...(extra ? [money(r.extra, currency)] : [])])} />
      ) : (
        <div className="flex gap-2 text-[0.6875rem] text-foreground-muted">
          <div className="relative h-56 w-12 shrink-0" aria-hidden="true">
            {ticks.map((v) => <span key={v} className="absolute right-0 translate-y-1/2 tabular-nums" style={{ bottom: `${top ? (v * 10000) / top : 0}%` }}>{v >= 10000 ? `${v / 1000}K` : v}</span>)}
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto pb-1 pt-2 -mt-2">
            <div className="relative h-56" style={{ minWidth: periods.length * 11 }} onMouseLeave={() => setAt(undefined)}>
              {ticks.map((v) => <span key={v} aria-hidden="true" className="absolute inset-x-0 border-t border-gray-100" style={{ bottom: `${top ? (v * 10000) / top : 0}%` }} />)}
              <div className="absolute inset-0 flex">
                {periods.map((p, i) => (
                  <div key={p} tabIndex={0} role="img"
                    aria-label={[name(p), ...series.map((s) => `${s.label}: ${money(s.values[i], currency)}`), extra && `${extra.label}: ${money(extra.values[i], currency)}`].filter(Boolean).join(", ")}
                    onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(undefined)}
                    className={`flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 px-px outline-none ${at === i ? "bg-primary/[0.06]" : ""}`}>
                    {series.map((s) => (
                      <span key={s.label} className="max-w-6 flex-1 rounded-t" style={{ background: s.color, height: `${top ? (Math.max(0, s.values[i]) / top) * 100 : 0}%`, minHeight: s.values[i] > 0 ? 2 : 0 }} />
                    ))}
                  </div>
                ))}
              </div>
              {at !== undefined && (
                <div className="pointer-events-none absolute top-0 z-10 w-max rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg"
                  style={at < periods.length / 2 ? { left: `calc(${((at + 1) / periods.length) * 100}% + 6px)` } : { right: `calc(${((periods.length - at) / periods.length) * 100}% + 6px)` }}>
                  <p className="mb-1 text-foreground-muted">{name(periods[at])}</p>
                  {series.map((s) => (
                    <p key={s.label} className="flex items-center gap-2"><span className="h-0.5 w-3 rounded" style={{ background: s.color }} /><b className="text-primary-dark">{money(s.values[at], currency)}</b> {s.label}</p>
                  ))}
                  {extra && <p className="mt-1 flex items-center gap-2 border-t border-gray-100 pt-1"><span className="w-3" /><b className="text-primary-dark">{money(extra.values[at], currency)}</b> {extra.label}</p>}
                </div>
              )}
            </div>
            <div className="mt-1 flex" style={{ minWidth: periods.length * 11 }} aria-hidden="true">
              {periods.map((p, i) => (
                <span key={p} className="relative h-4 min-w-0 flex-1">
                  {i % every === 0 && <span className={`absolute whitespace-nowrap ${i === 0 && periods.length > 12 ? "left-0" : "left-1/2 -translate-x-1/2"}`}>{periods.length > 12 || p.length > 7 ? name(p) : name(p).split(" ")[0]}</span>}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Amounts, largest first; with a currency, each with its share of them all. One colour: the names carry the identity. */
export function Shares({ rows, currency, color = SERIES[0], empty }: { rows: { key: string; label: string; value: number }[]; currency?: string; color?: string; empty: string }) {
  const shown = rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const total = shown.reduce((s, r) => s + r.value, 0);
  if (!shown.length) return <p className="py-6 text-center text-sm text-foreground-muted">{empty}</p>;
  return (
    <ul className="space-y-3 text-sm">
      {shown.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 text-primary-dark [overflow-wrap:anywhere]">{r.label}</span>
            <span className="shrink-0 whitespace-nowrap"><b className="text-primary-dark">{currency ? money(r.value, currency) : r.value.toLocaleString("en").replace(/,/g, "\u00a0")}</b>{currency && <span className="inline-block w-10 text-right text-xs text-foreground-muted">{Math.round((r.value / total) * 100)}%</span>}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full" style={{ background: `${color}1f` }}>
            <div className="h-full rounded-full" style={{ background: color, width: `${(r.value / shown[0].value) * 100}%`, minWidth: 3 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Every column after the first is a number. */
export function DataTable({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-foreground-muted">{empty}</p>;
  return (
    <div className="max-h-[28rem] overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-white"><tr className="text-xs text-foreground-muted">
          {head.map((h, i) => <th key={h} className={`py-2 font-semibold ${i ? "pl-4 text-right" : "text-left"}`}>{h}</th>)}
        </tr></thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-t border-gray-100">
              {row.map((cell, i) => <td key={i} className={`py-2 ${i ? "whitespace-nowrap pl-4 text-right tabular-nums text-primary-dark" : "min-w-32 font-medium text-primary-dark [overflow-wrap:anywhere]"}`}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
