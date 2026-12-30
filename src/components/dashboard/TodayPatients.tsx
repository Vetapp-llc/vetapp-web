"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { useAppointments, useDayProcedures, useStaff, useVisitQueue, type ProcedureRow } from "@/lib/hooks/useClinicFeatures";
import { localizeProcedureType } from "@/lib/utils/localize";
import { useBackClose } from "@/lib/hooks/useBackClose";
import { usePermissions } from "@/lib/hooks/useClinicFeatures";
import { FiscalCheckout, useRegister } from "./FiscalCheckout";
import { QueueList, UpcomingList } from "./Reception";
import { DiscountPayment, EMPTY_SPLIT, applyDiscount, paymentFields, round2, type PayMethod, type Split } from "./DiscountPayment";

type View = "all" | "unpaid" | "paid" | "waiting" | "visit" | "upcoming";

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

const isPaid = (row: ProcedureRow) => row.phone === "1";

/** One visit: the procedures recorded for a patient together. */
interface Visit { key: string; first: ProcedureRow; rows: ProcedureRow[]; paid: boolean }

function groupVisits(rows: ProcedureRow[]): Visit[] {
  const visits = new Map<string, Visit>();
  for (const r of rows) {
    const key = `${r.uuid}|${r.visitKey ?? ""}`;
    const v = visits.get(key);
    if (v) {
      v.rows.push(r);
      v.paid &&= isPaid(r);
    } else visits.set(key, { key, first: r, rows: [r], paid: isPaid(r) });
  }
  return [...visits.values()];
}

/* ═══ Day list: who is at the clinic and who it saw on one day, under the home search ═══ */
export function TodayPatients({
  onViewPet, onViewOwner,
}: {
  onViewPet: (petId: string) => void;
  onViewOwner: (personalId: string) => void;
}) {
  const canCollect = usePermissions().payments;
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const t = useTranslations("today");
  const tr = useTranslations("reception");
  const locale = useLocale();
  const today = todayGeorgia();
  const [date, setDate] = useState(today);
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [paying, setPaying] = useState<string | null>(null);

  const { data, isLoading, isError, isPlaceholderData } = useDayProcedures(date);
  const { data: queue } = useVisitQueue(date);
  const { data: booked } = useAppointments(date, date);
  const { data: staff } = useStaff();

  const vetNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of staff ?? []) m.set(String(s.id), s.first_name || s.email);
    return m;
  }, [staff]);

  const rows = useMemo(() => data?.data ?? [], [data]);
  const visits = useMemo(() => groupVisits(rows), [rows]);
  const patientCount = useMemo(() => new Set(rows.map((r) => r.uuid)).size, [rows]);
  const paidCount = visits.filter((v) => v.paid).length;

  const words = query.trim().toLowerCase();
  const matches = (...texts: (string | undefined)[]) => !words || texts.some((x) => x?.toLowerCase().includes(words));
  const vetsOf = (v: Visit) => [...new Set(v.rows.map((r) => vetNames.get(r.vetname)).filter(Boolean))].join(", ");
  const proceduresOf = (v: Visit) => v.rows.map((r) => localizeProcedureType(r.tpname, locale)).join(", ");
  const visible = visits.filter((v) => (view !== "paid" || v.paid) && (view !== "unpaid" || !v.paid)
    && matches(v.first.pname, v.first.ownern, v.first.owner, vetsOf(v), proceduresOf(v), ...v.rows.map((r) => r.tpname)));

  const patients = (state: "waiting" | "visit") => (queue ?? []).filter((q) => q.state === state
    && matches(q.name, q.ownerName, q.ownerId, q.note, vetNames.get(q.vet)));
  const waiting = patients("waiting"), inVisit = patients("visit");
  // Whoever has arrived is on the other lists already.
  const arrived = new Set(queue?.map((q) => q.appointment));
  const upcoming = (booked?.data ?? []).filter((a) => !arrived.has(a.id) && matches(a.pname, a.ownern, a.owner, a.tpname, vetNames.get(a.vetname)));

  const payingItems = visits.find((v) => v.key === paying)?.rows.filter((r) => !isPaid(r)) ?? [];

  const boxes: { id: View; label: string; count: number; tone: string }[] = [
    { id: "waiting", label: tr("waiting"), count: waiting.length, tone: "text-amber-700" },
    { id: "visit", label: tr("visit"), count: inVisit.length, tone: "text-emerald-700" },
    { id: "upcoming", label: tr("upcoming"), count: upcoming.length, tone: "text-primary" },
  ];
  const tabs: { id: View; label: string; count: number }[] = [
    { id: "all", label: t("all"), count: visits.length },
    { id: "paid", label: t("paid"), count: paidCount },
    { id: "unpaid", label: t("unpaid"), count: visits.length - paidCount },
  ];
  const isList = tabs.some((x) => x.id === view);

  const petButton = (v: Visit) => (
    <button type="button" onClick={() => onViewPet(v.first.uuid)} className="font-bold text-primary-dark hover:text-primary hover:underline cursor-pointer text-left">
      {v.first.pname || "—"}
    </button>
  );
  const ownerButton = ({ first: row }: Visit) => row.owner ? (
    <button type="button" onClick={() => onViewOwner(row.owner)} className="text-left hover:text-primary cursor-pointer">
      <span className="block text-primary-dark">{row.ownern || row.owner}</span>
      <span className="block text-[11px] text-foreground-muted/50">{row.owner}</span>
    </button>
  ) : <span className="text-foreground-muted/40">—</span>;
  const total = (v: Visit) => `${round2(v.rows.reduce((sum, r) => sum + priceOf(r), 0))} ${currency}`;
  const status = (v: Visit) => v.paid ? (
    <span className="inline-block whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">{t("statusPaid")}</span>
  ) : !canCollect ? (
    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700">{t("unpaid")}</span>
  ) : (
    <button
      type="button"
      onClick={() => setPaying(v.key)}
      className="inline-block whitespace-nowrap rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700 ring-1 ring-violet-200 transition-colors hover:bg-violet-100 cursor-pointer"
    >
      {t("statusUnpaid")} →
    </button>
  );
  const arrow = "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-foreground-muted hover:bg-gray-50 cursor-pointer";

  return (
    <section className="mt-10 rounded-2xl bg-white p-4 shadow-[0_4px_24px_rgba(0,0,0,0.05)] sm:p-5">
      {/* Count + day picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-extrabold text-primary-dark tabular-nums">{isLoading ? "…" : patientCount}</span>
          <span className="text-sm font-semibold text-primary-dark">{t("patients", { count: patientCount })}</span>
        </div>
        {/* The date has a fixed width, so the arrows stay under the mouse from day to day. */}
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setDate(today)} className={`mr-1 rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/15 cursor-pointer ${date === today ? "invisible" : ""}`}>
            {t("today")}
          </button>
          <button type="button" onClick={() => setDate(shiftDay(date, -1))} aria-label={t("prevDay")} className={arrow}>‹</button>
          <span className="w-44 text-center text-sm font-bold text-primary-dark sm:w-60">
            <span className="block sm:whitespace-nowrap">{dayLabel(date, locale)}</span>
            <span className={`block text-[11px] font-medium text-foreground-muted/50 ${date === today ? "" : "invisible"}`}>{t("today")}</span>
          </span>
          <button type="button" onClick={() => setDate(shiftDay(date, 1))} aria-label={t("nextDay")} className={arrow}>›</button>
        </div>
      </div>

      {/* Search within the day, who is here now, and the day's bills */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-40">
          <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted/40" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search")}
            title={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-primary-dark outline-none placeholder:text-foreground-muted/60 focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        {boxes.map((box) => (
          <button key={box.id} type="button" aria-pressed={view === box.id} onClick={() => setView(view === box.id ? "all" : box.id)}
            className={`flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition-colors cursor-pointer max-sm:flex-auto ${view === box.id ? "border-primary bg-primary/5 text-primary" : "border-gray-200 bg-white text-primary-dark hover:border-primary/40"}`}>
            {box.label}
            <span className={`text-base font-extrabold tabular-nums ${box.count ? box.tone : "text-foreground-muted/50"}`}>{box.count}</span>
          </button>
        ))}
        <div role="group" aria-label={t("status")} className="flex shrink-0 gap-1 rounded-xl bg-gray-100 p-1 lg:ml-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={view === tab.id}
              onClick={() => setView(tab.id)}
              className={`h-8 whitespace-nowrap rounded-lg px-3 text-xs transition-all cursor-pointer ${view === tab.id ? "bg-white font-bold text-primary shadow-sm" : "text-foreground-muted hover:text-primary-dark"}`}
            >
              {tab.label} <span className="tabular-nums opacity-60">{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {view === "waiting" && <div className="mt-3"><QueueList rows={waiting} readOnly={date !== today} empty={tr("emptyWaiting")} /></div>}
      {view === "visit" && <div className="mt-3"><QueueList rows={inVisit} readOnly={date !== today} empty={tr("emptyVisit")} /></div>}
      {view === "upcoming" && <div className="mt-3"><UpcomingList rows={upcoming} /></div>}
      {isList && <div className={`mt-3 transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`}>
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
                  <th className="py-2 pr-6 text-right">{t("price")}</th>
                  <th className="w-px py-2">{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((v) => (
                  <tr key={v.key} className="border-t border-gray-50 align-middle">
                    <td className="py-2.5 pr-3">{petButton(v)}</td>
                    <td className="py-2.5 pr-3">{ownerButton(v)}</td>
                    <td className="py-2.5 pr-3 text-primary-dark">{proceduresOf(v)}</td>
                    <td className="py-2.5 pr-3 text-primary-dark">{vetsOf(v) || <span className="text-foreground-muted/40">—</span>}</td>
                    <td className="whitespace-nowrap py-2.5 pr-6 text-right font-semibold tabular-nums text-primary-dark">{total(v)}</td>
                    <td className="py-2.5">{status(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Phone: cards */}
            <ul className="space-y-2 lg:hidden">
              {visible.map((v) => (
                <li key={v.key} className="rounded-xl border border-gray-100 p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    {petButton(v)}
                    <span className="font-semibold tabular-nums text-primary-dark">{total(v)}</span>
                  </div>
                  <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <dt className="text-foreground-muted/50">{t("owner")}</dt><dd>{ownerButton(v)}</dd>
                    <dt className="text-foreground-muted/50">{t("procedure")}</dt><dd className="text-primary-dark">{proceduresOf(v)}</dd>
                    <dt className="text-foreground-muted/50">{t("vet")}</dt><dd className="text-primary-dark">{vetsOf(v) || "—"}</dd>
                  </dl>
                  <div className="mt-2">{status(v)}</div>
                </li>
              ))}
            </ul>

            {data && data.total > rows.length && (
              <p className="mt-2 text-center text-xs text-foreground-muted/50">{t("truncated", { shown: rows.length, total: data.total })}</p>
            )}
          </>
        )}
      </div>}

      {canCollect && payingItems.length > 0 && (
        <DayPaymentModal
          petId={payingItems[0].uuid}
          petName={payingItems[0].pname}
          ownerName={payingItems[0].ownern}
          items={payingItems}
          onClose={() => setPaying(null)}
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
    for (const key of ["visit-queue", "owner-unpaid", "clinic-owner"]) qc.invalidateQueries({ queryKey: [key] });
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
