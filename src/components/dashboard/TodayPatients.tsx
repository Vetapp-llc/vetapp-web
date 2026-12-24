"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { useDayProcedures, useStaff, type ProcedureRow } from "@/lib/hooks/useClinicFeatures";
import { localizeProcedureType } from "@/lib/utils/localize";
import { useBackClose } from "@/lib/hooks/useBackClose";
import { usePermissions } from "@/lib/hooks/useClinicFeatures";
import { FiscalCheckout, useRegister } from "./FiscalCheckout";
import { DiscountPayment, EMPTY_SPLIT, applyDiscount, paymentFields, round2, type PayMethod, type Split } from "./DiscountPayment";

type Filter = "all" | "unpaid" | "paid";

function shiftDay(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const KA_MONTHS = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];
const KA_WEEKDAYS = ["კვირა", "ორშაბათი", "სამშაბათი", "ოთხშაბათი", "ხუთშაბათი", "პარასკევი", "შაბათი"];

function dayLabel(date: string, locale: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  // Several browsers ship no Georgian date names and fall back to English.
  if (locale === "ka") return `${d} ${KA_MONTHS[m - 1]}, ${KA_WEEKDAYS[day.getUTCDay()]}`;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" }).format(day);
}

function priceOf(row: ProcedureRow): number {
  const n = parseFloat(row.price);
  return isNaN(n) ? 0 : Math.max(0, n);
}

/** Amount as the backend accepts it: a number with at most two decimals. */
function money(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

const isPaid = (row: ProcedureRow) => row.phone === "1";

/* ═══ Day list: who the clinic saw on one day, under the home search ═══ */
export function TodayPatients({
  onViewPet, onViewOwner,
}: {
  onViewPet: (petId: string) => void;
  onViewOwner: (personalId: string) => void;
}) {
  const canCollect = usePermissions().payments;
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const t = useTranslations("today");
  const locale = useLocale();
  const today = todayGeorgia();
  const [date, setDate] = useState(today);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [payingPet, setPayingPet] = useState<string | null>(null);

  const { data, isLoading, isError, isPlaceholderData } = useDayProcedures(date);
  const { data: staff } = useStaff();

  const vetNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of staff ?? []) m.set(String(s.id), s.first_name || s.email);
    return m;
  }, [staff]);
  const vetOf = (row: ProcedureRow) => vetNames.get(row.vetname) ?? "";

  const rows = useMemo(() => data?.data ?? [], [data]);
  const patientCount = useMemo(() => new Set(rows.map((r) => r.uuid)).size, [rows]);
  const unpaidCount = rows.filter((r) => !isPaid(r)).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "paid" && !isPaid(r)) return false;
      if (filter === "unpaid" && isPaid(r)) return false;
      if (!q) return true;
      return [r.pname, r.ownern, r.owner, vetNames.get(r.vetname) ?? "", r.tpname, localizeProcedureType(r.tpname, locale)]
        .some((v) => v?.toLowerCase().includes(q));
    });
  }, [rows, filter, query, vetNames, locale]);

  const payingItems = payingPet ? rows.filter((r) => r.uuid === payingPet && !isPaid(r)) : [];

  const tabs: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: t("all"), count: rows.length },
    { id: "unpaid", label: t("unpaid"), count: unpaidCount },
    { id: "paid", label: t("paid"), count: rows.length - unpaidCount },
  ];

  const petButton = (row: ProcedureRow) => (
    <button type="button" onClick={() => onViewPet(row.uuid)} className="font-bold text-primary-dark hover:text-primary hover:underline cursor-pointer text-left">
      {row.pname || "—"}
    </button>
  );
  const ownerButton = (row: ProcedureRow) => row.owner ? (
    <button type="button" onClick={() => onViewOwner(row.owner)} className="text-left hover:text-primary cursor-pointer">
      <span className="block text-primary-dark">{row.ownern || row.owner}</span>
      <span className="block text-[11px] text-foreground-muted/50">{row.owner}</span>
    </button>
  ) : <span className="text-foreground-muted/40">—</span>;
  const status = (row: ProcedureRow) => isPaid(row) ? (
    <span className="inline-block whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">{t("statusPaid")}</span>
  ) : !canCollect ? (
    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700">{t("statusUnpaid")}</span>
  ) : (
    <button
      type="button"
      onClick={() => setPayingPet(row.uuid)}
      className="inline-block whitespace-nowrap rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700 ring-1 ring-violet-200 transition-colors hover:bg-violet-100 cursor-pointer"
    >
      {t("statusUnpaid")} →
    </button>
  );

  return (
    <section className="mx-auto mt-10 max-w-4xl rounded-2xl bg-white p-4 shadow-[0_4px_24px_rgba(0,0,0,0.05)] sm:p-5">
      {/* Count + day picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-extrabold text-primary-dark tabular-nums">{isLoading ? "…" : patientCount}</span>
          <span className="text-sm font-semibold text-primary-dark">{t("patients", { count: patientCount })}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {date !== today && (
            <button type="button" onClick={() => setDate(today)} className="mr-1 rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/15 cursor-pointer">
              {t("today")}
            </button>
          )}
          <button type="button" onClick={() => setDate(shiftDay(date, -1))} aria-label={t("prevDay")} className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-foreground-muted hover:bg-gray-50 cursor-pointer">‹</button>
          <span className="min-w-[10.5rem] text-center text-sm font-bold text-primary-dark">
            {dayLabel(date, locale)}
            {date === today && <span className="block text-[11px] font-medium text-foreground-muted/50">{t("today")}</span>}
          </span>
          <button type="button" onClick={() => setDate(shiftDay(date, 1))} aria-label={t("nextDay")} className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-foreground-muted hover:bg-gray-50 cursor-pointer">›</button>
        </div>
      </div>

      {/* Search within the day + status tabs */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted/40" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-primary-dark outline-none placeholder:text-foreground-muted/40 focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <div role="tablist" className="flex shrink-0 gap-1 rounded-xl bg-gray-100 p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1 text-xs transition-all cursor-pointer ${filter === tab.id ? "bg-white font-bold text-primary shadow-sm" : "text-foreground-muted hover:text-primary-dark"}`}
            >
              {tab.label} <span className="tabular-nums opacity-60">{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div className={`mt-3 transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`}>
        {isLoading ? (
          <div className="space-y-2 py-2">{[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-gray-50" />)}</div>
        ) : isError ? (
          <p className="py-6 text-center text-sm text-red-700">{t("error")}</p>
        ) : visible.length === 0 ? (
          <p className="py-8 text-center text-sm text-foreground-muted/50">{rows.length === 0 ? t("empty") : t("noMatch")}</p>
        ) : (
          <>
            {/* Desktop: table */}
            <table className="hidden w-full text-sm lg:table">
              <thead>
                <tr className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-foreground-muted/50">
                  <th className="py-2 pr-3">{t("pet")}</th>
                  <th className="py-2 pr-3">{t("owner")}</th>
                  <th className="py-2 pr-3">{t("procedure")}</th>
                  <th className="py-2 pr-3">{t("vet")}</th>
                  <th className="py-2 pr-3 text-right">{t("price")}</th>
                  <th className="py-2">{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id} className="border-t border-gray-50 align-middle">
                    <td className="py-2.5 pr-3">{petButton(row)}</td>
                    <td className="py-2.5 pr-3">{ownerButton(row)}</td>
                    <td className="py-2.5 pr-3 text-primary-dark">{localizeProcedureType(row.tpname, locale)}</td>
                    <td className="py-2.5 pr-3 text-primary-dark">{vetOf(row) || <span className="text-foreground-muted/40">—</span>}</td>
                    <td className="whitespace-nowrap py-2.5 pr-3 text-right font-semibold tabular-nums text-primary-dark">{priceOf(row)} {currency}</td>
                    <td className="py-2.5">{status(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Phone: cards */}
            <ul className="space-y-2 lg:hidden">
              {visible.map((row) => (
                <li key={row.id} className="rounded-xl border border-gray-100 p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    {petButton(row)}
                    <span className="font-semibold tabular-nums text-primary-dark">{priceOf(row)} {currency}</span>
                  </div>
                  <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <dt className="text-foreground-muted/50">{t("owner")}</dt><dd>{ownerButton(row)}</dd>
                    <dt className="text-foreground-muted/50">{t("procedure")}</dt><dd className="text-primary-dark">{localizeProcedureType(row.tpname, locale)}</dd>
                    <dt className="text-foreground-muted/50">{t("vet")}</dt><dd className="text-primary-dark">{vetOf(row) || "—"}</dd>
                  </dl>
                  <div className="mt-2">{status(row)}</div>
                </li>
              ))}
            </ul>

            {data && data.total > rows.length && (
              <p className="mt-2 text-center text-xs text-foreground-muted/50">{t("truncated", { shown: rows.length, total: data.total })}</p>
            )}
          </>
        )}
      </div>

      {canCollect && payingPet && payingItems.length > 0 && (
        <DayPaymentModal
          petId={payingPet}
          petName={payingItems[0].pname}
          ownerName={payingItems[0].ownern}
          items={payingItems}
          onClose={() => setPayingPet(null)}
        />
      )}
    </section>
  );
}

/* ═══ Payment for a pet's unpaid items, same look as the visit builder's payment step ═══ */
function DayPaymentModal({
  petId, petName, ownerName, items, onClose,
}: {
  petId: string;
  petName: string;
  ownerName: string;
  items: ProcedureRow[];
  onClose: () => void;
}) {
  const t = useTranslations("visit");
  const tt = useTranslations("today");
  const tf = useTranslations("fiscal");
  const locale = useLocale();
  const qc = useQueryClient();
  const register = useRegister(petId);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [method, setMethod] = useState<PayMethod>("cash");
  const [split, setSplit] = useState<Split>(EMPTY_SPLIT);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // One payment attempt, one key: a retry after a lost response is replayed,
  // not charged twice.
  const [attemptKey] = useState(() => crypto.randomUUID());

  useBackClose(true, onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const subtotal = round2(items.reduce((s, i) => s + priceOf(i), 0));
  const { total } = applyDiscount(subtotal, discountPercent);

  const finished = () => {
    qc.invalidateQueries({ queryKey: ["day-procedures"] });
    qc.invalidateQueries({ queryKey: ["pet-procedures", petId] });
    qc.invalidateQueries({ queryKey: ["clinic-pet", petId] });
    onClose();
  };

  const pay = async () => {
    const fields = paymentFields(method, total, split);
    if (!fields) return;
    setBusy(true);
    setErr(null);
    try {
      await apiRequest(
        "POST",
        "/payments/record",
        { uuid: petId, date: todayGeorgia(), ...fields.body, procedure_ids: items.map((i) => i.id) },
        { "Idempotency-Key": `pay-day-${attemptKey}-${fields.key}` },
      );
      finished();
    } catch (e) {
      setErr(e instanceof Error ? e.message : tt("payFailed"));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={petName}>
      <div className="absolute inset-0 bg-primary-dark/30 backdrop-blur-sm animate-fade-in" onClick={busy ? undefined : onClose} />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_64px_rgba(0,0,0,0.12)] animate-modal-in">
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 bg-gradient-to-r from-primary/5 to-transparent px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-lg">🐾</div>
            <div>
              <h2 className="text-lg font-bold text-primary-dark">{petName}</h2>
              <p className="text-xs text-foreground-muted/60">{ownerName}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("close")} className="flex h-8 w-8 items-center justify-center rounded-xl bg-gray-100 text-foreground-muted hover:bg-gray-200 transition-colors cursor-pointer">
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          <h3 className="text-sm font-bold uppercase tracking-wider text-primary-dark">{t("payment")}</h3>
          {err && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">{err}</p>}

          {register.isError ? (
            <p role="alert" className="text-sm text-red-700">{tf("unavailable")}</p>
          ) : !register.data ? (
            <div className="h-24 animate-pulse rounded-xl bg-gray-50" />
          ) : register.data.enabled ? (
            <FiscalCheckout petId={petId} items={items.map((i) => ({ id: i.id, tp: i.tp, price: i.price }))} onDone={finished} />
          ) : (
            <>
              <div className="space-y-2">
                {items.map((i) => (
                  <div key={i.id} className="flex items-center justify-between py-1.5">
                    <span className="text-sm text-primary-dark">
                      {localizeProcedureType(i.tpname, locale)}
                      {i.vac ? <span className="ml-1 text-foreground-muted/50">— {i.vac}</span> : null}
                    </span>
                    <span className="text-sm font-semibold text-primary-dark">{priceOf(i)} {register.data?.enabled ? "₽" : "₾"}</span>
                  </div>
                ))}
              </div>
              <DiscountPayment
                subtotal={subtotal}
                discountPercent={discountPercent}
                onDiscount={setDiscountPercent}
                method={method}
                onMethod={setMethod}
                split={split}
                onSplit={setSplit}
                onPay={pay}
                busy={busy}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
