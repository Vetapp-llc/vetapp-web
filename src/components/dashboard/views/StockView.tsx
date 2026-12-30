"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import type { StockCategory, StockPlace, StockProduct } from "@/lib/types/api";
import { useProductHistory, useProducts } from "@/lib/hooks/useClinicFeatures";
import { useProcedureForms } from "@/lib/hooks/useProcedureData";
import { drugColumns } from "@/lib/utils/drugColumns";
import {
  PRODUCT_KINDS, STOCK_CATEGORIES, STOCK_PLACES, ean13, generateBarcode, kindLabel, packUnits, parseQuantity, searchProducts, stockErrorText, unitCost,
} from "@/lib/utils/stock";
import { Button, Card, ConfirmButton, Empty, Field, Modal, Notice, PageTitle, inputClass } from "@/components/ui/kit";
import { Tabs } from "../pages/PageChrome";
import { useRegister } from "../FiscalCheckout";
import { UNIT_KEYS, unitLabel } from "../ProcedureFieldInputs";
import { useQuantityText } from "../StockPicker";
import { StockReports } from "./StockReports";

const MONEY = /^\d{1,9}(\.\d{1,2})?$/;
const COST = /^\d{1,9}(\.\d{1,4})?$/;
const money = (s: string) => s.trim().replace(",", ".");
const badge = "rounded-md px-1.5 py-0.5 text-[0.6875rem] font-semibold whitespace-nowrap";

type Tab = "products" | "expired" | "reports";
type Filter = "all" | "low" | "expiring";
type Dialog = { kind: "add" } | { kind: "edit" | "receive" | "writeOff" | "history"; product: StockProduct; reason?: string };

export function StockView() {
  const t = useTranslations("stock");
  const { data: products, error } = useProducts();
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const [tab, setTab] = useState<Tab>("products");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const expired = (products ?? []).filter((p) => p.expiredQuantity > 0);

  return (
    <div>
      <PageTitle actions={<Button onClick={() => setDialog({ kind: "add" })}>+ {t("addProduct")}</Button>}>{t("title")}</PageTitle>
      <Tabs label={t("title")} value={tab} onChange={setTab} tabs={[
        ["products", t("tabProducts")],
        ["expired", t("tabExpired") + (expired.length ? ` (${expired.length})` : "")],
        ["reports", t("tabReports")],
      ]} />
      {error && <Notice>{error.message}</Notice>}
      {!products ? !error && <p className="text-sm">{t("loading")}</p>
        : tab === "products" ? <ProductList products={products} currency={currency} open={setDialog} />
        : tab === "expired" ? <ExpiredList products={expired} open={setDialog} />
        : <StockReports products={products} currency={currency} />}

      {dialog?.kind === "add" && <ProductForm products={products ?? []} currency={currency} onClose={close} onReceive={(product) => setDialog({ kind: "receive", product })} />}
      {dialog?.kind === "edit" && <ProductForm product={dialog.product} products={products ?? []} currency={currency} onClose={close} />}
      {dialog?.kind === "receive" && <ReceiveForm product={dialog.product} currency={currency} onClose={close} />}
      {dialog?.kind === "writeOff" && <WriteOffForm product={dialog.product} reason={dialog.reason} onClose={close} />}
      {dialog?.kind === "history" && <History product={dialog.product} currency={currency} onClose={close} />}
    </div>
  );
}

/** Runs a change, shows what went wrong, and refreshes the stock. */
function useChange(onDone?: () => void) {
  const t = useTranslations("stock");
  const f = useTranslations("features");
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // One per opened form: saving again after a lost answer must not count twice.
  const [attempt] = useState(() => crypto.randomUUID());
  const run = async (method: string, path: string, body?: unknown) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(method, path, body, method === "POST" ? { "Idempotency-Key": attempt } : undefined);
      onDone?.();
    } catch (e) {
      setError(stockErrorText(e, t, f("error")));
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: ["shop-products"] });
    }
  };
  return { busy, error, run };
}

/** What a product is for; one only the shop sells is for no procedure. */
function categoryLabel(p: Pick<StockProduct, "category" | "place">, t: ReturnType<typeof useTranslations<"stock">>) {
  return p.category === "other" && p.place === "shop" ? t("otherProduct") : t(p.category);
}

/** Rows drawn at a time; the search looks through all of them. */
const PAGE = 100;

function ProductList({ products, currency, open }: { products: StockProduct[]; currency: string; open: (d: Dialog) => void }) {
  const t = useTranslations("stock");
  const { amount, inPacks } = useQuantityText();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<StockCategory | "">("");
  const [place, setPlace] = useState<"" | "shop" | "procedures">("");
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const { error, run } = useChange();
  const low = products.filter((p) => p.low);
  const expiring = products.filter((p) => p.expiring);
  const rows = searchProducts(filter === "low" ? low : filter === "expiring" ? expiring : products, query, category, place || undefined);
  const filters: [Filter, string, number][] = [["all", t("filterAll"), products.length], ["low", t("filterLow"), low.length], ["expiring", t("filterExpiring"), expiring.length]];

  if (!products.length) return <Empty>{t("empty")}</Empty>;
  return (
    <Card>
      {error && <Notice>{error}</Notice>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input type="search" className={`${inputClass} !mt-0 sm:!w-80`} aria-label={t("search")} placeholder={t("search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className={`${inputClass} !mt-0 sm:!w-60`} aria-label={t("procedureType")} value={category} onChange={(e) => setCategory(e.target.value as StockCategory | "")}>
          <option value="">{t("allCategories")}</option>
          {STOCK_CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}
        </select>
        <select className={`${inputClass} !mt-0 sm:!w-52`} aria-label={t("place")} value={place} onChange={(e) => setPlace(e.target.value as typeof place)}>
          <option value="">{t("allPlaces")}</option>
          <option value="shop">{t("placeShop")}</option>
          <option value="procedures">{t("placeProcedures")}</option>
        </select>
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
          {filters.map(([id, text, count]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
              className={`rounded-md px-3 py-1.5 cursor-pointer ${filter === id ? "bg-white text-primary shadow-sm" : count && id !== "all" ? "text-red-700" : "text-foreground-muted"}`}>
              {text} {count}
            </button>
          ))}
        </div>
      </div>
      {!rows.length ? <Empty>{t("nothingFound")}</Empty> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="max-xl:hidden"><tr className="text-left text-xs text-foreground-muted [&>th]:py-2 [&>th]:pr-4 [&>th]:font-semibold">
              <th>{t("product")}</th><th>{t("inStock")}</th><th>{t("expiryShort")}</th><th className="text-right">{t("purchase")}</th><th className="text-right">{t("sale")}</th><th />
            </tr></thead>
            <tbody>
              {rows.slice(0, shown).map((p) => (
                <tr key={p.id} className="border-t border-gray-100 align-top max-xl:flex max-xl:flex-wrap max-xl:py-2 [&>td]:py-3 [&>td]:pr-4 max-xl:[&>td]:py-1">
                  <td className="min-w-48 max-xl:w-full">
                    <button type="button" onClick={() => open({ kind: "history", product: p })} className="text-left font-semibold text-primary-dark hover:text-primary hover:underline cursor-pointer">{p.name}</button>
                    <span className="block text-xs text-foreground-muted">{[p.manufacturer, categoryLabel(p, t), p.procedureName || kindLabel(p.subtype, t)].filter(Boolean).join(" · ")}</span>
                    {p.place !== "both" && <span className={`${badge} mt-1 inline-block bg-slate-100 text-slate-700`}>{t(p.place === "shop" ? "onlyShop" : "onlyProcedures")}</span>}
                  </td>
                  <td className="whitespace-nowrap">
                    <span className={`font-bold tabular-nums ${p.low ? "text-red-700" : "text-primary-dark"}`}>{amount(p.quantity, p.unit)}</span>
                    {p.low && <span className={`${badge} ml-2 bg-red-50 text-red-700`}>{p.quantity > 0 ? t("low") : t("outOfStock")}</span>}
                    <span className="block text-xs text-foreground-muted">{[inPacks(p.quantity, p), t("minimum", { quantity: p.minQuantity })].filter(Boolean).join(" · ")}</span>
                    {p.expiredQuantity > 0 && <span className="block text-xs text-red-700">{t("expired")}: {amount(p.expiredQuantity, p.unit)}</span>}
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    {p.expiry || "—"}
                    {p.expiring && <span className={`${badge} mt-0.5 block w-fit bg-amber-50 text-amber-800`}>{t("expiring")}</span>}
                  </td>
                  <td className="whitespace-nowrap text-right tabular-nums"><span className="text-xs text-foreground-muted xl:hidden">{t("purchase")}: </span>{p.purchasePrice ? `${p.purchasePrice} ${currency}` : "—"}</td>
                  <td className="whitespace-nowrap text-right font-semibold tabular-nums"><span className="text-xs font-normal text-foreground-muted xl:hidden">{t("sale")}: </span>{p.unitPrice} {currency}</td>
                  <td className="!pr-0 max-xl:w-full">
                    <div className="flex flex-wrap gap-1 whitespace-nowrap xl:ml-auto xl:grid xl:w-fit xl:grid-cols-2 min-[1400px]:flex min-[1400px]:flex-nowrap">
                      <Button small variant="secondary" disabled={!p.unit} onClick={() => open({ kind: "receive", product: p })}>{t("receive")}</Button>
                      <Button small variant="secondary" disabled={p.quantity + p.expiredQuantity <= 0} onClick={() => open({ kind: "writeOff", product: p })}>{t("writeOff")}</Button>
                      <Button small variant="ghost" onClick={() => open({ kind: "edit", product: p })}>{t("edit")}</Button>
                      <ConfirmButton confirmLabel={t("confirmRemove")} onConfirm={() => run("DELETE", `/shop/products/${p.id}`)}>{t("remove")}</ConfirmButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > shown && (
            <div className="pt-3 text-center">
              <Button variant="secondary" onClick={() => setShown(shown + PAGE)}>{t("showMore", { count: rows.length - shown })}</Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function ExpiredList({ products, open }: { products: StockProduct[]; open: (d: Dialog) => void }) {
  const t = useTranslations("stock");
  const { amount } = useQuantityText();
  if (!products.length) return <Empty>{t("noExpired")}</Empty>;
  return (
    <Card>
      <ul className="divide-y divide-gray-100">
        {products.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 text-sm">
            <div className="min-w-48 flex-1">
              <p className="font-semibold text-primary-dark">{p.name}</p>
              <p className="text-xs text-foreground-muted">{[p.manufacturer, categoryLabel(p, t)].filter(Boolean).join(" · ")}</p>
            </div>
            <p className="text-red-700">{t("expiredOn")}: <b className="tabular-nums">{p.expiredOn}</b></p>
            <p className="font-bold tabular-nums text-primary-dark sm:w-24 sm:text-right">{amount(p.expiredQuantity, p.unit)}</p>
            <Button small onClick={() => open({ kind: "writeOff", product: p, reason: "expired" })}>{t("writeOff")}</Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ─── Forms ─── */

function Req({ children }: { children: React.ReactNode }) {
  return <>{children} <span className="text-red-500">*</span></>;
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      {title && <legend className="mb-2 text-sm font-bold text-primary-dark">{title}</legend>}
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function UnitSelect({ value, onChange, options, disabled }: { value: string; onChange: (unit: string) => void; options: string[]; disabled?: boolean }) {
  const t = useTranslations("stock");
  const v = useTranslations("visit");
  const [custom, setCustom] = useState(!!value && !options.includes(value));
  return (
    <>
      <select className={inputClass} disabled={disabled} value={custom ? "custom" : value} onChange={(e) => {
        setCustom(e.target.value === "custom");
        onChange(e.target.value === "custom" ? "" : e.target.value);
      }}>
        <option value="" disabled>—</option>
        {options.map((u) => <option key={u} value={u}>{unitLabel(u, v)}</option>)}
        <option value="custom">{t("customUnit")}</option>
      </select>
      {custom && <input aria-label={t("customUnit")} className={inputClass} disabled={disabled} maxLength={40} value={value} onChange={(e) => onChange(e.target.value)} />}
    </>
  );
}

interface ReceiptDraft { byPacks: boolean; count: string; price: string; expiry: string; serial: string }

/** The quantity, cost and dates of one delivery. */
function ReceiptFields({ value, set, unit, packUnit, packSize, category, currency }: {
  value: ReceiptDraft; set: (v: ReceiptDraft) => void; unit: string; packUnit: string; packSize: number; category: StockCategory; currency: string;
}) {
  const t = useTranslations("stock");
  const v = useTranslations("visit");
  const { amount } = useQuantityText();
  const hasPacks = !!packUnit && packSize > 0 && packSize !== 1;
  const byPacks = hasPacks && value.byPacks;
  const name = unitLabel(byPacks ? packUnit : unit, v) || t("anyUnit");
  const count = byPacks && /^\d{1,6}$/.test(value.count.trim()) ? Number(value.count) : 0;
  const cost = count ? unitCost(value.price, packSize) : "";
  return (
    <Section title={t("sectionReceipt")}>
      {hasPacks && (
        <Field label={t("receiveBy")} className="sm:col-span-2">
          <select className={inputClass} value={byPacks ? "packs" : "units"} onChange={(e) => set({ ...value, byPacks: e.target.value === "packs", count: "", price: "" })}>
            <option value="packs">{t("byPacks")} ({unitLabel(packUnit, v)})</option>
            <option value="units">{t("byUnits")} ({unitLabel(unit, v)})</option>
          </select>
        </Field>
      )}
      <Field label={<Req>{byPacks ? t("packCount", { unit: name }) : t("quantity", { unit: name })}</Req>}>
        <input className={inputClass} inputMode="decimal" value={value.count} onChange={(e) => set({ ...value, count: e.target.value })} />
      </Field>
      <Field label={<Req>{t(byPacks ? "packPrice" : "purchasePrice", { unit: name })} ({currency})</Req>}>
        <input className={inputClass} inputMode="decimal" value={value.price} onChange={(e) => set({ ...value, price: e.target.value })} />
      </Field>
      {cost && (
        <p role="status" className="rounded-lg bg-primary/5 px-3 py-2 text-sm text-primary-dark sm:col-span-2">
          {t("calculated", { total: amount(packUnits(count, packSize), unit), unit: unitLabel(unit, v), price: `${cost} ${currency}` })}
        </p>
      )}
      <Field label={<Req>{t("expiry")}</Req>}>
        <input type="date" className={inputClass} min={todayGeorgia()} value={value.expiry} onChange={(e) => set({ ...value, expiry: e.target.value })} />
      </Field>
      {(category === "vaccine" || category === "other") && (
        <Field label={category === "vaccine" ? <Req>{t("serial")}</Req> : `${t("serial")} — ${t("optional")}`}>
          <input className={inputClass} maxLength={100} value={value.serial} onChange={(e) => set({ ...value, serial: e.target.value })} />
        </Field>
      )}
    </Section>
  );
}

function receiptBody(r: ReceiptDraft, byPacks: boolean) {
  const count = Number(r.count.trim().replace(",", "."));
  return { expiry: r.expiry, serial: r.serial.trim(), ...(byPacks ? { packs: count, packPrice: money(r.price) } : { quantity: count, purchasePrice: money(r.price) }) };
}

function receiptReady(r: ReceiptDraft, byPacks: boolean, category: StockCategory) {
  return (byPacks ? /^[1-9]\d{0,5}$/.test(r.count.trim()) && MONEY.test(money(r.price)) : parseQuantity(r.count) !== null && COST.test(money(r.price)))
    && r.expiry >= todayGeorgia() && (category !== "vaccine" || !!r.serial.trim());
}

const newReceipt = (byPacks: boolean): ReceiptDraft => ({ byPacks, count: "", price: "", expiry: "", serial: "" });

const UNIT_ORDER: Record<StockCategory, string[]> = {
  vaccine: ["დოზა", "ფლაკონი", "მლ"], ecto: ["აბი", "პიპეტი", "საყელო", "მლ"], deworm: ["აბი", "მლ", "ტუბი"], other: ["ცალი", "მლ", "აბი", "ამპულა"],
};

/** Names the procedure forms already know, to be typed the same way. */
function useKnownNames(category: StockCategory | "", subtype: string): string[] {
  const { data: dog } = useProcedureForms("dog");
  const { data: cat } = useProcedureForms("cat");
  return useMemo(() => {
    const tp = ({ vaccine: 1, ecto: 11, deworm: 12 } as Record<string, number>)[category];
    const names = [dog, cat].flatMap((forms) => {
      const form = forms?.find((f) => f.tp === tp);
      return tp === 1 ? form?.fields.find((f) => f.column === "vacn")?.options_by?.[subtype] ?? [] : drugColumns(form)?.options ?? [];
    });
    return [...new Set(names.map((n) => n.trim()))];
  }, [dog, cat, category, subtype]);
}

function ProductForm({ product, products, currency, onClose, onReceive }: {
  product?: StockProduct; products: StockProduct[]; currency: string; onClose: () => void; onReceive?: (p: StockProduct) => void;
}) {
  const t = useTranslations("stock");
  const v = useTranslations("visit");
  const { busy, error, run } = useChange(onClose);
  const [category, setCategory] = useState<StockCategory | "">(product?.category ?? "");
  const [place, setPlace] = useState<StockPlace>(product?.place ?? "both");
  const shopOnly = place === "shop";
  const [f, setF] = useState({
    subtype: product?.subtype ?? "", procedureName: product?.procedureName ?? "", name: product?.name ?? "", manufacturer: product?.manufacturer ?? "",
    unit: product?.unit ?? "", hasPacks: !!product?.packUnit, packUnit: product?.packUnit ?? "", packSize: product?.packUnit ? String(product.packSize) : "",
    minQuantity: product ? String(product.minQuantity) : "", warnDays: String(product?.warnDays ?? 30), perKg: product?.perKg ? String(product.perKg) : "", unitPrice: product?.unitPrice ?? "", barcode: product?.barcode ?? "",
  });
  const [receipt, setReceipt] = useState(newReceipt(true));
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const names = useKnownNames(category, f.subtype);
  const kinds = category ? PRODUCT_KINDS[category] : [];
  const size = f.hasPacks ? parseQuantity(f.packSize) : 1;
  const packs = f.hasPacks && !!f.packUnit.trim() && !!size && size !== 1;
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const existing = !product && !!f.name.trim() && products.find((p) => p.category === category && p.subtype === f.subtype && same(p.name, f.name) && same(p.manufacturer, f.manufacturer) && (!f.unit || p.unit === f.unit));
  const perKg = shopOnly || !f.perKg.trim() || (/^\d{1,5}([.,]\d{1,3})?$/.test(f.perKg.trim()) && Number(f.perKg.replace(",", ".")) > 0);
  const minimum = /^\d{1,6}([.,]\d{1,3})?$/.test(f.minQuantity.trim());
  const ready = !!category && (!kinds.length || kinds.includes(f.subtype)) && (category !== "other" || shopOnly || !!f.procedureName.trim()) && !!f.name.trim() && !!f.manufacturer.trim() && !!f.unit.trim()
    && (!f.hasPacks || packs) && MONEY.test(money(f.unitPrice)) && minimum && perKg && /^\d{1,4}$/.test(f.warnDays) && Number(f.warnDays) <= 3650
    && /^[0-9A-Za-z._/+-]*$/.test(f.barcode.trim()) && (!!product || receiptReady(receipt, packs && receipt.byPacks, category));

  const save = () => {
    const fields = {
      place, category, subtype: f.subtype, procedureName: f.procedureName.trim(), name: f.name.trim(), manufacturer: f.manufacturer.trim(), barcode: f.barcode.trim(),
      unit: f.unit.trim(), packUnit: packs ? f.packUnit.trim() : "", packSize: packs ? size : 1,
      minQuantity: Number(f.minQuantity.trim().replace(",", ".")), warnDays: Number(f.warnDays), perKg: Number(f.perKg.trim().replace(",", ".")) || 0, unitPrice: money(f.unitPrice),
    };
    void run(product ? "PUT" : "POST", product ? `/shop/products/${product.id}` : "/shop/products",
      product ? fields : { ...fields, receipt: receiptBody(receipt, packs && receipt.byPacks) });
  };
  const units = [...new Set([...(category ? UNIT_ORDER[category] : []), ...Object.keys(UNIT_KEYS)])];
  const unitName = f.unit ? unitLabel(f.unit, v) : t("anyUnit");

  return (
    <Modal open wide title={t(product ? "editProduct" : "addProduct")} onClose={onClose}>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (ready && !existing) save(); }}>
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-primary-dark">{t("place")}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {STOCK_PLACES.map((p) => (
              <label key={p} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold text-primary-dark ${place === p ? "border-primary bg-primary/[0.06]" : "border-gray-200"}`}>
                <input type="radio" name="place" className="h-4 w-4 shrink-0 accent-primary" checked={place === p} onChange={() => setPlace(p)} />
                {t(p === "both" ? "placeBoth" : p === "shop" ? "placeShop" : "placeProcedures")}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={<Req>{t(shopOnly ? "productType" : "procedureType")}</Req>}>
          <select autoFocus={!product} className={inputClass} value={category} onChange={(e) => { setCategory(e.target.value as StockCategory); set({ subtype: "", procedureName: "" }); }}>
            <option value="" disabled>—</option>
            {STOCK_CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel({ category: c, place }, t)}</option>)}
          </select>
        </Field>
        {category && <>
          <Section title={t("sectionProduct")}>
            {kinds.length > 0 && (
              <Field label={<Req>{t(category === "vaccine" ? "vaccineType" : "drugType")}</Req>} className="sm:col-span-2">
                <select className={inputClass} value={f.subtype} onChange={(e) => set({ subtype: e.target.value })}>
                  <option value="" disabled>—</option>
                  {kinds.map((k) => <option key={k} value={k}>{kindLabel(k, t)}</option>)}
                </select>
              </Field>
            )}
            {category === "other" && !shopOnly && (
              <Field label={<Req>{t("procedureName")}</Req>} className="sm:col-span-2">
                <input className={inputClass} maxLength={100} value={f.procedureName} onChange={(e) => set({ procedureName: e.target.value })} />
              </Field>
            )}
            <Field label={<Req>{t(category === "vaccine" ? "vaccineName" : category === "other" ? "productName" : "drugName")}</Req>}>
              <input className={inputClass} maxLength={100} list="stock-names" value={f.name} onChange={(e) => set({ name: e.target.value })} />
              <datalist id="stock-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
            </Field>
            <Field label={<Req>{t("manufacturer")}</Req>}>
              <input className={inputClass} maxLength={100} list="stock-makers" value={f.manufacturer} onChange={(e) => set({ manufacturer: e.target.value })} />
              <datalist id="stock-makers">{[...new Set(products.map((p) => p.manufacturer))].filter(Boolean).map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
          </Section>
          {existing ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
              {t("alreadyInStock")}
              <Button small onClick={() => onReceive?.(existing)}>{t("addReceipt")}</Button>
            </div>
          ) : <>
            <Section>
              <Field label={<Req>{t("unit")}</Req>}>
                <UnitSelect key={category} value={f.unit} options={units} onChange={(unit) => set({ unit })} />
              </Field>
              <label className="flex items-center gap-2 self-end py-2.5 text-sm text-primary-dark">
                <input type="checkbox" className="h-4 w-4" checked={f.hasPacks} onChange={(e) => set({ hasPacks: e.target.checked, packUnit: e.target.checked ? f.packUnit || "ფლაკონი" : "" })} />
                {t("packs")}
              </label>
              {f.hasPacks && <>
                <Field label={<Req>{t("packUnit")}</Req>}>
                  <UnitSelect value={f.packUnit} options={["ფლაკონი", "შეფუთვა", "ტუბი", "ამპულა"]} onChange={(packUnit) => set({ packUnit })} />
                </Field>
                <Field label={<Req>{t("packSize", { unit: unitName })}</Req>}>
                  <input className={inputClass} inputMode="decimal" placeholder={t("packHint")} value={f.packSize} onChange={(e) => set({ packSize: e.target.value })} />
                </Field>
              </>}
              {!shopOnly && <Field label={t("perKg", { unit: unitName })}>
                <input className={`${inputClass} ${perKg ? "" : "border-red-400"}`} inputMode="decimal" placeholder={t("perKgHint")} title={t("perKgHint")} value={f.perKg} onChange={(e) => set({ perKg: e.target.value })} />
              </Field>}
            </Section>
            {!product && <ReceiptFields value={receipt} set={setReceipt} unit={f.unit} packUnit={packs ? f.packUnit : ""} packSize={size ?? 1} category={category} currency={currency} />}
            <Section title={t("sectionPrices")}>
              <Field label={<Req>{t("salePrice", { unit: unitName })} ({currency})</Req>}>
                <input className={inputClass} inputMode="decimal" value={f.unitPrice} onChange={(e) => set({ unitPrice: e.target.value })} />
              </Field>
            </Section>
            <Section title={t("sectionReminders")}>
              <Field label={<Req>{t("minQuantity", { unit: unitName })}</Req>}>
                <input className={inputClass} inputMode="decimal" value={f.minQuantity} onChange={(e) => set({ minQuantity: e.target.value })} />
              </Field>
              <Field label={<Req>{t("warnDays")}</Req>}>
                <input className={inputClass} inputMode="numeric" value={f.warnDays} onChange={(e) => set({ warnDays: e.target.value })} />
              </Field>
            </Section>
            <Section title={`${t("barcode")} — ${t("optional")}`}>
              <div className="flex items-end gap-2 self-start">
                <input aria-label={t("barcode")} className={inputClass} maxLength={64} value={f.barcode} onChange={(e) => set({ barcode: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); /* a scanner ends with Enter */ }} />
                <Button variant="secondary" onClick={() => set({ barcode: generateBarcode() })}>{t("generate")}</Button>
              </div>
              <Barcode code={f.barcode.trim()} />
            </Section>
          </>}
        </>}
        {error && <Notice>{error}</Notice>}
        <div className="sticky bottom-0 -mx-6 -mb-4 flex justify-end gap-2 border-t border-gray-100 bg-white px-6 py-3">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button type="submit" disabled={busy || !ready || !!existing}>{t(busy ? "saving" : "save")}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Barcode({ code }: { code: string }) {
  const bars = ean13(code);
  if (!bars) return null;
  return (
    <svg viewBox="0 0 113 40" role="img" aria-label={code} className="h-20 w-56 bg-white">
      {[...bars].map((b, i) => b === "1" && <rect key={i} x={i + 9} y={2} width={1} height={28} fill="black" />)}
      <text x={56.5} y={38} textAnchor="middle" fontSize={8} fontFamily="monospace" fill="black">{code}</text>
    </svg>
  );
}

function ReceiveForm({ product: p, currency, onClose }: { product: StockProduct; currency: string; onClose: () => void }) {
  const t = useTranslations("stock");
  const v = useTranslations("visit");
  const { amount, inPacks } = useQuantityText();
  const { busy, error, run } = useChange(onClose);
  const [receipt, setReceipt] = useState(newReceipt(true));
  const [price, setPrice] = useState(p.unitPrice);
  const byPacks = !!p.packUnit && p.packSize !== 1 && receipt.byPacks;
  const ready = receiptReady(receipt, byPacks, p.category) && MONEY.test(money(price));
  return (
    <Modal open title={t("receiveTitle", { name: p.name })} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) void run("POST", `/shop/products/${p.id}/receipts`, { ...receiptBody(receipt, byPacks), unitPrice: money(price) }); }}>
        <p className="text-sm text-foreground-muted">{[p.manufacturer, t("availableNow", { quantity: amount(p.quantity, p.unit) }), inPacks(p.quantity, p)].filter(Boolean).join(" · ")}</p>
        <ReceiptFields value={receipt} set={setReceipt} unit={p.unit} packUnit={p.packUnit} packSize={p.packSize} category={p.category} currency={currency} />
        <Field label={<Req>{t("salePrice", { unit: unitLabel(p.unit, v) })} ({currency})</Req>}>
          <input className={inputClass} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        {error && <Notice>{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button type="submit" disabled={busy || !ready}>{t(busy ? "saving" : "receive")}</Button>
        </div>
      </form>
    </Modal>
  );
}

function WriteOffForm({ product: p, reason: initial = "", onClose }: { product: StockProduct; reason?: string; onClose: () => void }) {
  const t = useTranslations("stock");
  const v = useTranslations("visit");
  const { amount } = useQuantityText();
  const { busy, error, run } = useChange(onClose);
  const [reason, setReason] = useState(initial);
  const [quantity, setQuantity] = useState(initial === "expired" ? String(p.expiredQuantity) : "");
  const [note, setNote] = useState("");
  const units = parseQuantity(quantity);
  const left = reason === "expired" ? p.expiredQuantity : p.quantity + p.expiredQuantity;
  const tooMuch = !!reason && units !== null && units > left;
  const ready = !!reason && units !== null && !tooMuch && (reason !== "other" || !!note.trim());
  return (
    <Modal open title={t("writeOffTitle", { name: p.name })} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) void run("POST", `/shop/products/${p.id}/write-offs`, { quantity: units, reason, note: note.trim() }); }}>
        <p className="text-sm text-foreground-muted">
          {[t("availableNow", { quantity: amount(p.quantity, p.unit) }), p.expiredQuantity > 0 && `${t("expired")}: ${amount(p.expiredQuantity, p.unit)}`].filter(Boolean).join(" · ")}
        </p>
        <Field label={<Req>{t("reason")}</Req>}>
          <select autoFocus className={inputClass} value={reason} onChange={(e) => { setReason(e.target.value); if (e.target.value === "expired") setQuantity(String(p.expiredQuantity)); }}>
            <option value="" disabled>—</option>
            {(["damage", "expired", "lost", "other"] as const).map((r) => <option key={r} value={r} disabled={r === "expired" && p.expiredQuantity <= 0}>{t(`reason_${r}`)}</option>)}
          </select>
        </Field>
        <Field label={<Req>{t("writeOffQuantity", { unit: p.unit ? unitLabel(p.unit, v) : v("unitPiece") })}</Req>}>
          <input className={inputClass} inputMode="decimal" value={quantity} aria-invalid={tooMuch} onChange={(e) => setQuantity(e.target.value)} />
        </Field>
        {tooMuch && <p role="alert" className="text-xs font-semibold text-red-700">{t("tooMuch", { quantity: amount(left, p.unit) })}</p>}
        <Field label={reason === "other" ? <Req>{t("noteRequired")}</Req> : `${t("note")} — ${t("optional")}`}>
          <input className={inputClass} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <Notice>{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button type="submit" variant="danger" disabled={busy || !ready}>{t(busy ? "saving" : "writeOff")}</Button>
        </div>
      </form>
    </Modal>
  );
}

const HISTORY_KINDS = ["receipt", "procedure", "sale", "damage", "expired", "lost", "other"] as const;

function History({ product: p, currency, onClose }: { product: StockProduct; currency: string; onClose: () => void }) {
  const t = useTranslations("stock");
  const { amount } = useQuantityText();
  const { data, error } = useProductHistory(p.id);
  return (
    <Modal open wide title={t("historyTitle", { name: p.name })} onClose={onClose}>
      {error && <Notice>{error.message}</Notice>}
      <Barcode code={p.barcode} />
      {!data ? !error && <p className="text-sm">{t("loading")}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-foreground-muted [&>th]:py-2 [&>th]:pr-4 [&>th]:font-semibold">
              <th>{t("date")}</th><th>{t("reason")}</th><th className="text-right">{t("amount")}</th><th className="text-right">{t("purchase")}</th><th className="text-right">{t("sale")}</th><th>{t("expiry")}</th><th>{t("by")}</th>
            </tr></thead>
            <tbody>
              {data.map((r, i) => {
                const kind = HISTORY_KINDS.find((k) => k === r.kind);
                const received = r.kind === "receipt";
                return (
                  <tr key={i} className="border-t border-gray-100 align-top [&>td]:py-2 [&>td]:pr-4">
                    <td className="whitespace-nowrap tabular-nums">{r.date}</td>
                    <td>{kind && t(`reason_${kind}`)}{r.note && <span className="block text-xs text-foreground-muted">{r.note}</span>}</td>
                    <td className={`whitespace-nowrap text-right font-semibold tabular-nums ${received ? "text-emerald-700" : "text-primary-dark"}`}>
                      {received ? "+" : "−"}{amount(r.quantity, r.unit ?? "")}
                      {!!r.packs && <span className="block text-xs font-normal text-foreground-muted">{amount(r.packs, r.packUnit ?? "")}</span>}
                    </td>
                    <td className="whitespace-nowrap text-right tabular-nums">{r.purchasePrice ? `${r.purchasePrice} ${currency}` : "—"}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">{r.salePrice} {currency}</td>
                    <td className="whitespace-nowrap tabular-nums">{r.expiry || "—"}{r.serial && <span className="block text-xs text-foreground-muted">{r.serial}</span>}</td>
                    <td>{r.by}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
