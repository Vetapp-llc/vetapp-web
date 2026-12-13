"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

export const DISCOUNT_PRESETS = [0, 10, 15, 20, 50, 100];

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Discount and total for a subtotal, rounded the way receipts print them. */
export function applyDiscount(subtotal: number, discountPercent: number) {
  const discountAmount = round2((subtotal * discountPercent) / 100);
  return { discountAmount, total: round2(Math.max(0, subtotal - discountAmount)) };
}

export type PayMethod = "cash" | "card" | "mixed";

/** A mixed payment's two amounts as typed. */
export type Split = { cash: string; card: string };
export const EMPTY_SPLIT: Split = { cash: "", card: "" };

function amount(s: string): number {
  const v = s.trim().replace(",", ".");
  return v === "" ? NaN : round2(Number(v));
}

/**
 * The cash and card parts of a mixed payment, or null until they are
 * numbers that add up to the total. Either part may be 0.
 */
export function mixedParts(total: number, split: Split): { cash: number; card: number } | null {
  const cash = amount(split.cash);
  const card = amount(split.card);
  if (!Number.isFinite(cash) || !Number.isFinite(card) || cash < 0 || card < 0) return null;
  return round2(cash + card) === round2(total) ? { cash, card } : null;
}

function moneyText(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

/**
 * The /payments/record fields for a method, and a matching idempotency
 * key suffix: a changed method, total or split is a different payment.
 * null when a mixed split is not valid yet.
 */
export function paymentFields(method: PayMethod, total: number, split: Split) {
  const amount = moneyText(total);
  const single = (m: "cash" | "card") => ({ method: m as PayMethod, body: { method: m, amount }, key: `${m}-${amount}`, parts: null });
  if (method !== "mixed") return single(method);
  const parts = mixedParts(total, split);
  if (!parts) return null;
  // All of it on one side is just a cash or a card payment.
  if (parts.card === 0) return single("cash");
  if (parts.cash === 0) return single("card");
  const cash_amount = moneyText(parts.cash);
  const card_amount = moneyText(parts.card);
  return {
    method: "mixed" as PayMethod,
    body: { method, amount, cash_amount, card_amount },
    key: `mixed-${amount}-${cash_amount}`,
    parts,
  };
}

/**
 * Subtotal → discount → total → cash/card → pay button. The visit builder
 * and the day list's payment window both use it, so taking a payment looks
 * the same everywhere. State lives in the caller.
 */
export function DiscountPayment({
  subtotal, discountPercent, onDiscount, method, onMethod, split, onSplit, onPay, busy, disabled,
}: {
  subtotal: number;
  discountPercent: number;
  onDiscount: (pct: number) => void;
  method: PayMethod;
  onMethod: (m: PayMethod) => void;
  /** Mixed payments: typing one amount fills the other with the rest. */
  split: Split;
  onSplit: (s: Split) => void;
  onPay: () => void;
  busy: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations("visit");
  const { discountAmount, total } = applyDiscount(subtotal, discountPercent);
  const label = "text-[0.625rem] font-semibold uppercase tracking-wider text-foreground-muted/50";
  const parts = method === "mixed" ? mixedParts(total, split) : null;
  const splitInvalid = method === "mixed" && !parts;
  const typed = split.cash.trim() !== "" || split.card.trim() !== "";
  const sum = round2((amount(split.cash) || 0) + (amount(split.card) || 0));

  // One side typed, the other gets the rest of the total.
  const edit = (side: "cash" | "card", raw: string) => {
    const v = raw.replace(/[^0-9.,]/g, "");
    const other = side === "cash" ? "card" : "cash";
    const n = amount(v);
    const rest = Number.isFinite(n) && n >= 0 && n <= total ? moneyText(round2(total - n)) : split[other];
    onSplit({ ...split, [side]: v, [other]: v === "" ? "" : rest } as Split);
  };

  // A new discount changes the total: keep the cash amount, refit the card.
  const latest = useRef({ split, onSplit });
  useEffect(() => {
    latest.current = { split, onSplit };
  });
  useEffect(() => {
    const { split: s, onSplit: set } = latest.current;
    const cash = amount(s.cash);
    if (Number.isFinite(cash) && cash >= 0 && cash <= total) set({ cash: s.cash, card: moneyText(round2(total - cash)) });
  }, [total]);

  return (
    <>
      <div className="border-t border-gray-100 pt-3 flex justify-between">
        <span className="text-sm text-foreground-muted/60">{t("subtotal")}</span>
        <span className="text-sm font-semibold">{subtotal} ₾</span>
      </div>

      <div>
        <label className={label}>{t("discount")}</label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {DISCOUNT_PRESETS.map((pct) => (
            <button key={pct} type="button" onClick={() => onDiscount(pct)} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${discountPercent === pct ? "bg-primary text-white" : "bg-gray-100 text-foreground-muted hover:bg-gray-200"}`}>
              {pct === 0 ? t("noDiscount") : `${pct}%`}
            </button>
          ))}
          <div className="flex items-center gap-1">
            <input
              type="number" min="0" max="100"
              value={!DISCOUNT_PRESETS.includes(discountPercent) ? discountPercent : ""}
              onChange={(e) => onDiscount(Math.max(0, Math.min(100, parseInt(e.target.value) || 0)))}
              placeholder={t("customPercent")}
              className="w-16 rounded-lg border border-gray-200 px-2 py-1.5 text-xs text-center focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span className="text-xs text-foreground-muted/50">%</span>
          </div>
        </div>
      </div>

      {discountPercent > 0 && (
        <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3">
          <div className="flex justify-between text-sm">
            <span className="text-green-700 line-through">{subtotal} ₾</span>
            <span className="text-green-700">-{discountAmount} ₾ ({discountPercent}%)</span>
          </div>
        </div>
      )}

      <div className="border-t border-gray-200 pt-3 flex justify-between">
        <span className="text-base font-bold text-primary-dark">{t("total")}</span>
        <span className="text-base font-bold text-primary-dark">{total} ₾</span>
      </div>

      <div className="flex gap-3">
        {(["cash", "card", "mixed"] as const).map((m) => (
          <button key={m} type="button" onClick={() => onMethod(m)} className={`flex-1 rounded-xl border-2 px-4 py-3 text-sm font-medium transition-all cursor-pointer ${method === m ? "border-primary bg-primary/5 text-primary" : "border-gray-200 text-foreground-muted hover:border-gray-300"}`}>
            {t(m)}
          </button>
        ))}
      </div>

      {method === "mixed" && (
        <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
          <div className="grid grid-cols-2 gap-3">
            {(["cash", "card"] as const).map((side, i) => (
              <label key={side} className="block">
                <span className={label}>{t(side)}</span>
                <div className="relative mt-1">
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus={i === 0}
                    value={split[side]}
                    onChange={(e) => edit(side, e.target.value)}
                    placeholder="0"
                    className={`w-full rounded-lg border bg-white py-2 pl-3 pr-7 text-sm font-semibold tabular-nums focus:outline-none focus:ring-1 ${splitInvalid && typed ? "border-red-300 focus:border-red-400 focus:ring-red-400" : "border-gray-200 focus:border-primary focus:ring-primary"}`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-foreground-muted/60">₾</span>
                </div>
              </label>
            ))}
          </div>
          <p className={`mt-2 text-xs ${splitInvalid && typed ? "text-red-600" : "text-foreground-muted/60"}`}>
            {splitInvalid && typed ? t("mixedInvalid", { total, sum }) : t("mixedHint")}
          </p>
        </div>
      )}

      <button type="button" onClick={onPay} disabled={busy || disabled || splitInvalid} className="w-full rounded-xl bg-primary px-6 py-3.5 text-sm font-bold text-white hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
        {busy ? t("processing") : `${t("pay")} ${total} ₾`}
      </button>
    </>
  );
}
