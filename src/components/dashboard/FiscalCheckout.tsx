"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { apiRequest } from "@/lib/api/request";
import { getStoredSession } from "@/lib/utils/session";
import { fiscalTotal, kopecks } from "@/lib/utils/fiscal";
import { Button, ConfirmButton, Field, Notice, inputClass } from "@/components/ui/kit";

interface FiscalReceipt {
  id: string;
  state: "queued" | "checking" | "issued" | "review";
  cash: number;
  card: number;
  discount: number;
  procedure_ids: number[];
  created_at: string;
  fn: string;
  document?: string;
  signature?: string;
  refund_of?: string;
  original_document?: string;
  refund_state?: string;
  reserved?: boolean;
  reservation?: string;
  lines?: { name: string; amount: number }[];
}
type Register = { enabled: false } | {
  enabled: true;
  cashier: string;
  can_refund: boolean;
  shift: number;
  shift_pending: boolean;
  online: boolean;
  busy: boolean;
  services: Record<number, string>;
  receipts: FiscalReceipt[] | null;
};

export function useRegister(pet = "", live = false) {
  const session = getStoredSession();
  return useQuery({
    queryKey: ["register", session?.clinic?.zip, session?.user.id, pet],
    queryFn: () => apiRequest<Register>("GET", "/payments/fiscal?pet=" + encodeURIComponent(pet)),
    retry: 1,
    staleTime: 2000,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data?.enabled) return false;
      if (data.busy || data.shift_pending) return 3000;
      return live ? 10000 : false;
    },
  });
}

const amountFormat = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function rub(n: number) {
  return amountFormat.format(n / 100) + " ₽";
}

function PaymentIcon({ method }: { method: "cash" | "card" | "split" }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {method === "cash" ? <><rect x="2" y="5" width="20" height="14" rx="2" /><circle cx="12" cy="12" r="3" /><path d="M5 12h.5m13 0h.5" /></>
      : method === "card" ? <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M2 10h20M6 15h4" /></>
      : <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M12 5v14M5 12h4m6-2h4m-4 4h4" /></>}
  </svg>;
}

export function FiscalSlip({ receipt, register }: { receipt: FiscalReceipt; register?: Extract<Register, {enabled: true}> }) {
  const t = useTranslations("fiscal");
  const tv = useTranslations("visit");
  const sale = !receipt.refund_of;
  const done = receipt.state === "issued";
  const paidBack = receipt.refund_state === "issued";
  const status = !sale ? t(done ? "returned" : receipt.state === "review" ? "refundReview" : "refundPending")
    : receipt.refund_state ? t(paidBack ? "reversed" : "refundPending")
    : receipt.reserved ? t("reserved") : t(receipt.state);
  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white text-sm text-primary-dark">
      <div role="status" className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 font-semibold ${!done || receipt.reserved ? "bg-amber-50 text-amber-900" : sale && !receipt.refund_state ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
        <span>{done && !receipt.reserved && !receipt.refund_state && "✓ "}{status}</span>
        <span className="tabular-nums">{!sale && "−"}{rub(receipt.cash + receipt.card)}</span>
      </div>
      <div className="space-y-3 px-4 py-3">
        <div className="flex flex-wrap justify-between gap-1 text-xs text-foreground-muted">
          <span>{new Date(receipt.created_at).toLocaleString("ru-RU", {dateStyle: "medium", timeStyle: "short"})}</span>
          <span>{!sale && t("forDocument", { number: receipt.original_document ?? "—" })}</span>
        </div>
        {receipt.lines?.map((line, i) => (
          <p key={i} className="flex justify-between gap-2"><span>{line.name}</span><span className="whitespace-nowrap tabular-nums">{rub(Math.round(line.amount * 100))}</span></p>
        ))}
        <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-dashed border-gray-200 pt-3 text-xs">
          {receipt.cash > 0 && <span>{tv("cash")} <b>{rub(receipt.cash)}</b></span>}
          {receipt.card > 0 && <span>{tv("card")} <b>{rub(receipt.card)}</b></span>}
          {receipt.discount > 0 && <span>{tv("discount")} {receipt.discount}%</span>}
        </div>
        {done ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1 break-all font-mono text-xs text-foreground-muted">
            <span>ФН {receipt.fn}</span><span>ФД {receipt.document}</span><span>ФП {receipt.signature}</span>
          </div>
        ) : <p className="text-xs text-amber-900">{sale ? t("doNotRepeat") : t("noRepeatRefund")}</p>}
        {register && sale && done && !receipt.refund_state && (register.can_refund || receipt.reservation) &&
          <RefundControls key={receipt.reservation ?? receipt.id} receipt={receipt} ready={register.online && register.shift === 2 && !register.shift_pending && !register.busy} />}
      </div>
    </section>
  );
}

function RefundControls({ receipt, ready }: { receipt: FiscalReceipt; ready: boolean }) {
  const t = useTranslations("fiscal");
  const client = useQueryClient();
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const send = async (action: "reserve" | "cancel" | "confirm") => {
    if (sending || submitted) return;
    setSending(true);
    setFailed(false);
    try {
      await apiRequest("POST", "/payments/fiscal/refund", {
        sale: receipt.id, action, reservation: receipt.reservation, returned: action === "confirm",
      });
      if (action === "confirm") setSubmitted(true);
      setConfirmed(false);
    } catch {
      setFailed(true);
    } finally {
      await client.invalidateQueries({queryKey: ["register"]});
      if (action === "confirm") await client.invalidateQueries({queryKey: ["pet-procedures"]});
      setSending(false);
    }
  };
  return (
    <div className="border-t border-gray-100 pt-3">
      {failed && <Notice>{t("refundError")}</Notice>}
      {submitted ? <Notice kind="info">{t("refundPending")}</Notice> : receipt.reservation ? (
        <div className="space-y-3">
          <p className="text-sm font-semibold">{t("returnTotal", {amount: rub(receipt.cash + receipt.card)})}</p>
          <p className="text-xs text-foreground-muted">{t("returnManual")}</p>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1 accent-primary" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            {t("returnedCheck")}
          </label>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!confirmed || sending} onClick={() => send("confirm")}>{t("returnPrint")}</Button>
            <Button variant="secondary" disabled={confirmed || sending} onClick={() => send("cancel")}>{t("returnCancel")}</Button>
          </div>
        </div>
      ) : (
        <Button small variant="secondary" disabled={!ready || sending} onClick={() => send("reserve")}>{t("prepareRefund")}</Button>
      )}
    </div>
  );
}

interface Props {
  petId: string;
  items: { id: number; price: string; tp: number }[];
  onDone: () => void;
  onToggle?: (id: number) => void;
  selected?: Set<number>;
}

export function FiscalCheckout({ petId, items, onDone, onToggle, selected }: Props) {
  const t = useTranslations("fiscal");
  const tv = useTranslations("visit");
  const register = useRegister(petId, true);
  const client = useQueryClient();
  const [method, setMethod] = useState<"cash" | "card" | "split">("cash");
  const [cashInput, setCashInput] = useState("");
  const [discount, setDiscount] = useState("0");
  const [attempt, setAttempt] = useState<"sending" | "unknown" | "accepted" | null>(null);
  const [key] = useState(() => crypto.randomUUID());
  const data = register.data;
  if (!data?.enabled) return <Notice>{t("unavailable")}</Notice>;

  const all = [...items].sort((a, b) => a.id - b.id);
  const ordered = all.filter((p) => !selected || selected.has(p.id));
  const ids = ordered.map((p) => p.id);
  const receipt = data.receipts?.find((r) => !r.refund_of && r.procedure_ids.length === ids.length && r.procedure_ids.every((id, i) => id === ids[i]));
  if (receipt) return (
    <div className="space-y-3">
      <FiscalSlip receipt={receipt} />
      <Button onClick={onDone}>{tv("close")}</Button>
    </div>
  );

  const total = fiscalTotal(ordered.map((i) => i.price), Number(discount));
  const cash = method === "cash" ? total : method === "card" ? 0 : kopecks(cashInput);
  const card = total - cash;
  const disabled = register.isError || !data.online ? t("offline")
    : !data.cashier ? t("noCashier")
    : data.shift_pending ? t("changing")
    : data.busy || data.receipts?.some((r) => r.procedure_ids.some((id) => ids.includes(id))) ? t("busy")
    : data.shift !== 2 ? t("closed")
    : ordered.some((p) => !data.services[p.tp]) ? t("servicesOnly")
    : !Number.isFinite(total) || total > 99999999999 || !/^\d{1,2}$/.test(discount) ? t("invalidTotal")
    : method === "split" && !(cash > 0 && card > 0) ? t("invalidSplit") : null;

  const submit = async () => {
    if (disabled || attempt) return;
    setAttempt("sending");
    try {
      await apiRequest("POST", "/payments/fiscal", {
        pet: petId, procedure_ids: ids, cash, card, discount: Number(discount), received: true,
      }, { "Idempotency-Key": key });
      setAttempt("accepted");
    } catch {
      setAttempt("unknown");
    }
    await client.invalidateQueries({ queryKey: ["register"] });
  };

  if (attempt) return (
    <div className="space-y-3" role="status">
      <Notice>{attempt === "sending" ? tv("processing") : attempt === "accepted" ? t("queued") : t("unknown")} {t("doNotRepeat")}</Notice>
      <Button variant="secondary" disabled={register.isFetching} onClick={() => register.refetch()}>{t("verify")}</Button>
    </div>
  );

  return (
    <section className="space-y-4 bg-white text-primary-dark">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-primary-dark">
        <span>{t("title")}</span>
        <span className="flex items-center gap-2 text-xs font-medium text-foreground-muted">
          <span className={`h-2 w-2 rounded-full ${data.online && data.shift === 2 ? "bg-emerald-500" : "bg-amber-500"}`} />
          {data.cashier}
        </span>
      </div>
      <div className="divide-y divide-gray-100">
        {all.map((item) => (
          <label key={item.id} className="flex items-center gap-2 py-2 text-sm">
            {onToggle && <input type="checkbox" className="h-4 w-4 accent-primary" checked={selected?.has(item.id)} onChange={() => onToggle(item.id)} />}
            <span className="flex-1">{data.services[item.tp] ?? t("servicesOnly")}</span>
            <span className="whitespace-nowrap tabular-nums">{rub(kopecks(item.price))}</span>
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-gray-100 pt-3 text-sm">
        <label>{tv("discount")} % <input className="ml-1 w-16 rounded-lg border border-gray-200 p-2" value={discount} inputMode="numeric" maxLength={2} onChange={(e) => setDiscount(e.target.value)} /></label>
        <b className="text-xl tabular-nums">{Number.isFinite(total) ? rub(total) : "—"}</b>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {(["cash", "card", "split"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}
            className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2.5 text-xs font-semibold transition-colors ${method === m ? "border-primary bg-primary/5 text-primary ring-1 ring-primary" : "border-gray-200 text-foreground-muted hover:bg-gray-50"}`}>
            <PaymentIcon method={m} />
            {m === "split" ? t("split") : tv(m)}
          </button>
        ))}
      </div>
      {method === "split" && (
        <div className="grid grid-cols-2 items-end gap-3">
          <Field label={tv("cash") + " ₽"}><input className={inputClass} inputMode="decimal" value={cashInput} onChange={(e) => setCashInput(e.target.value)} /></Field>
          <Field label={tv("card") + " ₽"}><output className={inputClass + " block bg-slate-50 font-semibold tabular-nums"}>{card > 0 ? rub(card) : "—"}</output></Field>
        </div>
      )}
      {disabled ? <Notice>{disabled}</Notice> : <p className="text-xs text-foreground-muted">{t("manual")}</p>}
      <button className="w-full rounded-xl bg-primary px-3 py-3 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50" disabled={!!disabled} onClick={submit}>{t("confirm")}</button>
    </section>
  );
}

export function FiscalLedger() {
  const t = useTranslations("fiscal");
  const register = useRegister("", true);
  const client = useQueryClient();
  const [changing, setChanging] = useState(false);
  const [failed, setFailed] = useState(false);
  const data = register.data;
  if (!data?.enabled) return null;
  const online = !register.isError && data.online;
  const action = data.shift === 1 ? "OpenShift" : "CloseShift";
  const change = async () => {
    setChanging(true);
    setFailed(false);
    try {
      await apiRequest("POST", "/payments/fiscal/shift", { action });
    } catch {
      setFailed(true);
    } finally {
      await client.invalidateQueries({ queryKey: ["register"] });
      setChanging(false);
    }
  };
  return (
    <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-primary-dark">{t("recent")}</h2>
        {online && data.cashier && [1, 2, 3].includes(data.shift) && (
          <ConfirmButton key={action} disabled={data.busy || changing || data.shift_pending}
            onConfirm={change} confirmLabel={t("confirmShift")}>
            {action === "OpenShift" ? t("changeOpen") : t("changeClose")}
          </ConfirmButton>
        )}
      </div>
      <Notice kind={!online || data.shift === 3 || failed ? "error" : "info"}>
        {!online ? t("offline") : failed ? t("unavailable") : !data.cashier ? t("noCashier") :
          data.shift_pending || changing ? t("changing") : data.shift === 2 ? t("active") :
          data.shift === 3 ? t("expired") : data.shift === 1 ? t("inactive") : t("unavailable")}
      </Notice>
      {data.receipts?.map((receipt) => <FiscalSlip key={receipt.id} receipt={receipt} register={data} />)}
    </section>
  );
}
