"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { todayGeorgia } from "@/lib/api/request";
import type { StockProduct, StockReport } from "@/lib/types/api";
import { useStockReport } from "@/lib/hooks/useClinicFeatures";
import { Button, Card, Empty, Field, Notice, inputClass } from "@/components/ui/kit";
import { useQuantityText } from "../StockPicker";

const REPORTS = ["reportStock", "reportUsed", "reportTop", "reportExpired", "reportWriteOffs", "reportPeriod", "reportVet"] as const;
type Report = (typeof REPORTS)[number];
type Usage = StockReport["usage"][number];

const REASONS = ["procedure", "damage", "expired", "lost", "other"] as const;

function shiftDays(day: string, n: number) {
  return new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
}

/** Adds up rows that share a key; quantities in thousandths, so nothing drifts. */
export function sumUsage(rows: Usage[], key: (r: Usage) => string): Usage[] {
  const out = new Map<string, Usage>();
  for (const r of rows) {
    const k = key(r);
    const old = out.get(k);
    out.set(k, old ? { ...old, quantity: Math.round((old.quantity + r.quantity) * 1000) / 1000, times: old.times + r.times } : r);
  }
  return [...out.values()];
}

export function StockReports({ products, currency }: { products: StockProduct[]; currency: string }) {
  const t = useTranslations("stock");
  const { amount, inPacks } = useQuantityText();
  const today = todayGeorgia();
  const [report, setReport] = useState<Report>("reportStock");
  const [from, setFrom] = useState(today.slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  const [vet, setVet] = useState("");
  const [reason, setReason] = useState("");
  // The server reports on up to five years at once.
  const badPeriod = !from || !to || from > to || Date.parse(to) - Date.parse(from) > 5 * 366 * 86400000;
  const { data, error, isFetching } = useStockReport(badPeriod ? "" : from, to, report === "reportWriteOffs" ? reason : "");
  const usage = (data?.usage ?? []).filter((r) => !vet || String(r.vetId) === vet);
  const vets = [...new Map((data?.usage ?? []).map((r) => [String(r.vetId), r.vetName || t("unknownVet")]))];
  const periods: [string, string, string][] = [
    [t("today"), today, today], [t("days7"), shiftDays(today, -6), today], [t("thisMonth"), today.slice(0, 8) + "01", today], [t("thisYear"), today.slice(0, 5) + "01-01", today],
  ];
  const dated = report !== "reportStock";
  const byVet = dated && report !== "reportWriteOffs" && report !== "reportExpired";
  const name = (r: { name: string; manufacturer?: string }) => <>{r.name}<span className="block text-xs font-normal text-foreground-muted">{r.manufacturer}</span></>;
  const used = (r: Usage) => amount(r.quantity, r.unit ?? "");

  const table = (() => {
    switch (report) {
      case "reportStock":
        return <Table head={[t("product"), t("inStock"), t("expiry"), t("sale")]} right={[3]}
          rows={products.map((p) => [name(p), <>{amount(p.quantity, p.unit)}<span className="block text-xs text-foreground-muted">{inPacks(p.quantity, p)}</span></>, p.expiry || "—", `${p.unitPrice} ${currency}`])} />;
      case "reportExpired":
        return <Table empty={t("noneExpiredInPeriod")} head={[t("product"), t("expiredOn"), t("inStock"), t("expiredWrittenOff")]} right={[2, 3]}
          rows={(data?.expired ?? []).map((r) => [name(r), r.expiry, amount(r.remaining, r.unit ?? ""), amount(r.writtenOff, r.unit ?? "")])} />;
      case "reportUsed":
        return <Table head={[t("product"), t("amount"), t("times")]} right={[1, 2]}
          rows={sumUsage(usage, (r) => String(r.productId)).sort((a, b) => a.name.localeCompare(b.name)).map((r) => [name(r), used(r), r.times])} />;
      case "reportTop":
        return <Table head={["№", t("product"), t("times"), t("amount")]} right={[2, 3]}
          rows={sumUsage(usage, (r) => String(r.productId)).sort((a, b) => b.times - a.times || a.name.localeCompare(b.name)).map((r, i) => [i + 1, name(r), r.times, used(r)])} />;
      case "reportPeriod":
        return <Table head={[t("period"), t("product"), t("amount"), t("times")]} right={[2, 3]}
          rows={sumUsage(usage, (r) => `${r.period}|${r.productId}`).map((r) => [r.period, name(r), used(r), r.times])} />;
      case "reportVet":
        return <Table head={[t("vet"), t("product"), t("amount"), t("times")]} right={[2, 3]}
          rows={sumUsage(usage, (r) => `${r.vetId}|${r.productId}`).sort((a, b) => (a.vetName ?? "").localeCompare(b.vetName ?? "") || b.times - a.times)
            .map((r) => [r.vetName || t("unknownVet"), name(r), used(r), r.times])} />;
      case "reportWriteOffs":
        return <>
          {data?.truncated && <Notice kind="info">{t("truncated")}</Notice>}
          <Table head={[t("date"), t("product"), t("amount"), t("reason"), t("by")]} right={[2]}
            rows={(data?.writeOffs ?? []).map((r) => {
              const kind = REASONS.find((k) => k === r.reason);
              return [r.date, name(r), amount(r.quantity, r.unit ?? ""), <>{kind && t(`reason_${kind}`)}<span className="block text-xs text-foreground-muted">{r.note}</span></>, r.by];
            })} />
        </>;
    }
  })();

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("tabReports")}>
          {REPORTS.map((r) => (
            <button key={r} type="button" aria-pressed={report === r} onClick={() => setReport(r)}
              className={`rounded-lg border px-3 py-1.5 text-sm font-semibold cursor-pointer ${report === r ? "border-primary bg-primary text-white" : "border-gray-200 text-primary-dark hover:border-primary/40"}`}>{t(r)}</button>
          ))}
        </div>
        {dated && (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Field label={t("from")}><input type="date" className={inputClass} value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label={t("to")}><input type="date" className={inputClass} value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
            {periods.map(([label, a, b]) => <Button key={label} variant="secondary" onClick={() => { setFrom(a); setTo(b); }}>{label}</Button>)}
            {byVet && (
              <Field label={t("vet")}>
                <select className={inputClass} value={vet} onChange={(e) => setVet(e.target.value)}>
                  <option value="">{t("allVets")}</option>
                  {vet && !vets.some(([id]) => id === vet) && <option value={vet}>…</option>}
                  {vets.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </Field>
            )}
            {report === "reportWriteOffs" && (
              <Field label={t("reason")}>
                <select className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)}>
                  <option value="">{t("allReasons")}</option>
                  {REASONS.map((r) => <option key={r} value={r}>{t(`reason_${r}`)}</option>)}
                </select>
              </Field>
            )}
          </div>
        )}
      </Card>
      {dated && badPeriod ? <Notice>{t("badPeriod")}</Notice> : dated && error ? <Notice>{error.message}</Notice>
        : dated && !data ? <p className="text-sm">{t("loading")}</p>
        : <Card className={dated && isFetching ? "opacity-60" : ""}>{table}</Card>}
    </div>
  );
}

function Table({ head, rows, right = [], empty }: { head: string[]; rows: React.ReactNode[][]; right?: number[]; empty?: string }) {
  const t = useTranslations("stock");
  if (!rows.length) return <Empty>{empty ?? t("noUse")}</Empty>;
  const align = (i: number) => (right.includes(i) ? "text-right tabular-nums" : "");
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-foreground-muted">{head.map((h, i) => <th key={i} className={`py-2 pr-4 font-semibold ${align(i)}`}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((cells, i) => <tr key={i} className="border-t border-gray-100 align-top">{cells.map((c, j) => <td key={j} className={`py-2 pr-4 text-primary-dark ${align(j)}`}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
