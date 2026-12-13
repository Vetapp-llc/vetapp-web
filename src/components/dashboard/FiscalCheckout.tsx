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
}
type Register = { enabled: false } | {
  enabled: true;
  cashier: string;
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

function rub(n: number) {
  return (n / 100).toFixed(2) + " ₽";
}

export function FiscalSlip({ receipt }: { receipt: FiscalReceipt }) {
  const t = useTranslations("fiscal");
  const tv = useTranslations("visit");
  return (
    <section role="status" className={`space-y-2 rounded-xl border p-4 text-sm ${receipt.state === "issued" ? "border-green-200 bg-green-50 text-green-950" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
      <div className="flex flex-wrap justify-between gap-2 font-semibold">
        <span>{t(receipt.state)}</span>
        <span className="tabular-nums">{rub(receipt.cash + receipt.card)}</span>
      </div>
      <p className="text-xs">{new Date(receipt.created_at).toLocaleString()} · {tv("cash")} {rub(receipt.cash)} · {tv("card")} {rub(receipt.card)}</p>
      {receipt.state === "issued" ? (
        <p className="break-words font-mono text-xs">ФН {receipt.fn} · ФД {receipt.document} · ФП {receipt.signature}</p>
      ) : <p>{t("doNotRepeat")}</p>}
    </section>
  );
}

interface Props {
  petId: string;
  items: { id: number; price: string; tp: number }[];
  onDone: () => void;
  onLock?: () => void;
}

export function FiscalCheckout({ petId, items, onDone, onLock }: Props) {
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

  const ordered = [...items].sort((a, b) => a.id - b.id);
  const ids = ordered.map((p) => p.id);
  const receipt = data.receipts?.find((r) => r.procedure_ids.length === ids.length && r.procedure_ids.every((id, i) => id === ids[i]));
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
    : items.some((p) => !data.services[p.tp]) ? t("servicesOnly")
    : !Number.isFinite(total) || total > 99999999999 || !/^\d{1,2}$/.test(discount) ? t("invalidTotal")
    : method === "split" && !(cash > 0 && card > 0) ? t("invalidSplit") : null;

  const submit = async () => {
    if (disabled || attempt) return;
    onLock?.();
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
    <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-primary-dark">
        <span>{t("title")}</span>
        <span className="font-normal">{data.cashier}</span>
      </div>
      {ordered.map((item) => (
        <div className="flex justify-between gap-3 text-sm" key={item.id}>
          <span>{data.services[item.tp] ?? t("servicesOnly")}</span>
          <span className="tabular-nums">{item.price} ₽</span>
        </div>
      ))}
      <div className="flex items-center justify-between gap-4 border-t border-gray-100 pt-3 text-sm">
        <label>{tv("discount")} % <input className="ml-1 w-16 rounded-lg border border-gray-200 p-2" value={discount} inputMode="numeric" maxLength={2} onChange={(e) => setDiscount(e.target.value)} /></label>
        <b className="text-lg tabular-nums">{Number.isFinite(total) ? rub(total) : "—"}</b>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1">
        {(["cash", "card", "split"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}
            className={`rounded-lg px-1 py-2 text-xs font-semibold ${method === m ? "bg-white text-primary shadow-sm" : "text-foreground-muted"}`}>
            {m === "split" ? t("split") : tv(m)}
          </button>
        ))}
      </div>
      {method === "split" && (
        <div className="grid grid-cols-2 items-end gap-3">
          <Field label={tv("cash") + " ₽"}><input className={inputClass} inputMode="decimal" value={cashInput} onChange={(e) => setCashInput(e.target.value)} /></Field>
          <p className="pb-2 text-sm">{tv("card")} <b>{card > 0 ? rub(card) : "—"}</b></p>
        </div>
      )}
      {disabled ? <Notice>{disabled}</Notice> : <p className="text-xs text-foreground-muted">{t("manual")}</p>}
      <Button disabled={!!disabled} onClick={submit}>{t("confirm")}</Button>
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
      {data.receipts?.map((receipt) => <FiscalSlip key={receipt.id} receipt={receipt} />)}
    </section>
  );
}
