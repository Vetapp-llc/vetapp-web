"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest, todayGeorgia } from "@/lib/api/request";
import {
  useSales, useProducts, usePrices, useStaff, useAppointments, usePromo,
  type Sale, type Product, type PriceItem, type StaffMember,
} from "@/lib/hooks/useClinicFeatures";
import { FiscalLedger, useRegister } from "../FiscalCheckout";
import { Pagination } from "../Pagination";
import { Button, Card, ConfirmButton, Empty, Field, Modal, Notice, PageTitle, inputClass } from "@/components/ui/kit";
import { BookAppointmentModal } from "../pet/PetExtras";
import { getClinicInfo, getStoredSession, signOut } from "@/lib/utils/session";
import { clinicPhotoUrl, memberPhotoUrl, squareJpeg, usePhotos } from "@/lib/hooks/usePhotos";
import { Avatar } from "@/components/ui/avatar";
import { useAdminMode } from "@/lib/hooks/useAdminMode";
import { UnlockPanel } from "../AdminGate";
import { PinQuickLogin } from "@/components/layout/pin-quick-login";

const MONEY = /^\d{1,9}(\.\d{1,2})?$/;

function monthStart(): string {
  return todayGeorgia().slice(0, 8) + "01";
}

function useError() {
  const t = useTranslations("features");
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
      return false;
    }
  };
  return { err, run, setErr };
}

/* ─── Shop: stock (საწყობი) and sales (vet/shop.php, shopadd.php, shopadit.php) ─── */

/** At or below this many units a product is flagged for restocking. */
const LOW_STOCK = 5;

export function ShopView() {
  const register = useRegister();
  const tf = useTranslations("fiscal");
  const t = useTranslations("features");
  const qc = useQueryClient();
  const [from, setFrom] = useState(todayGeorgia());
  const [to, setTo] = useState(todayGeorgia());
  const [page, setPage] = useState(1);
  const { data, isLoading } = useSales(from, to, page);
  const { data: products } = useProducts();
  const [editing, setEditing] = useState<Sale | null>(null);
  const [product, setProduct] = useState<Product | "new" | null>(null);
  const [realizing, setRealizing] = useState(false);
  const { err, run } = useError();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["shop"] });
    qc.invalidateQueries({ queryKey: ["shop-products"] });
  };

  return (
    <div>
      <PageTitle actions={<>
        <Button variant="secondary" onClick={() => setProduct("new")}>{t("addProduct")}</Button>
        <Button disabled={!register.data || register.isError || register.data.enabled} onClick={() => setRealizing(true)}>{t("realize")}</Button>
      </>}>{t("shop")}</PageTitle>
      {register.data?.enabled && <Notice kind="info">{tf("servicesOnly")}</Notice>}
      {err && <Notice>{err}</Notice>}

      <Card className="mb-4">
        <h2 className="mb-2 text-sm font-bold text-primary-dark">{t("stock")}</h2>
        {!products ? <p className="text-sm">{t("loading")}</p> : products.length === 0 ? <Empty>{t("noProducts")}</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[0.625rem] uppercase text-foreground-muted/60">
                <th className="py-2 pr-3">{t("product")}</th><th className="pr-3 text-right">{t("inStock")}</th><th className="pr-3 text-right">{t("unitPrice")}</th><th />
              </tr></thead>
              <tbody>
                {products.map((p) => {
                  const low = p.quantity <= LOW_STOCK;
                  return (
                    <tr key={p.id} className="border-t border-gray-50">
                      <td className="py-2 pr-3 font-medium text-primary-dark">{p.name}</td>
                      <td className="whitespace-nowrap pr-3 text-right">
                        <span className={`font-bold tabular-nums ${low ? "text-red-600" : "text-primary-dark"}`}>{p.quantity}</span>
                        {low && <span className="ml-2 rounded-md bg-red-50 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-red-600">{t("lowStock")}</span>}
                      </td>
                      <td className="whitespace-nowrap pr-3 text-right tabular-nums">{p.unitPrice} {register.data?.enabled ? "₽" : "₾"}</td>
                      <td className="whitespace-nowrap text-right">
                        <Button small variant="ghost" onClick={() => setProduct(p)}>{t("edit")}</Button>
                        <ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={() => run(async () => { await apiRequest("DELETE", `/shop/products/${p.id}`); refresh(); })}>{t("delete")}</ConfirmButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {register.data?.enabled ? <FiscalLedger /> : (
        <>
          <Card className="mb-4">
            <h2 className="mb-2 text-sm font-bold text-primary-dark">{t("sales")}</h2>
            <div className="flex flex-wrap items-end gap-3">
              <Field label={t("from")}><input type="date" className={inputClass} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></Field>
              <Field label={t("to")}><input type="date" className={inputClass} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></Field>
              <Button variant="secondary" onClick={() => { setFrom(todayGeorgia()); setTo(todayGeorgia()); setPage(1); }}>{t("today")}</Button>
              <Button variant="secondary" onClick={() => { setFrom(monthStart()); setTo(todayGeorgia()); setPage(1); }}>{todayGeorgia().slice(0, 7)}</Button>
            </div>
            {data && (
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-gray-50 py-2"><p className="text-[0.625rem] uppercase text-foreground-muted/60">{t("card")}</p><p className="font-bold">{data.totals.card} ₾</p></div>
                <div className="rounded-xl bg-gray-50 py-2"><p className="text-[0.625rem] uppercase text-foreground-muted/60">{t("cash")}</p><p className="font-bold">{data.totals.cash} ₾</p></div>
                <div className="rounded-xl bg-primary/10 py-2"><p className="text-[0.625rem] uppercase text-foreground-muted/60">{t("total")}</p><p className="font-bold text-primary">{data.totals.total} ₾</p></div>
              </div>
            )}
          </Card>
          {isLoading ? <p className="text-sm">{t("loading")}</p> : !data || data.data.length === 0 ? <Empty>{t("none")}</Empty> : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[0.625rem] uppercase text-foreground-muted/60">
                    <th className="py-2">{t("date")}</th><th>{t("product")}</th><th>{t("comment")}</th><th>{t("method")}</th><th className="text-right">{t("price")}</th><th />
                  </tr></thead>
                  <tbody>
                    {data.data.map((s) => (
                      <tr key={s.id} className="border-t border-gray-50">
                        <td className="py-2 pr-3 whitespace-nowrap">{s.date}</td>
                        <td className="pr-3 whitespace-nowrap">{s.name}</td>
                        <td className="min-w-[8rem] pr-3 text-foreground-muted/70">{saleComment(s, t)}</td>
                        <td className="pr-3 whitespace-nowrap">{s.method === "ბარათი" ? t("card") : s.method ? t("cash") : ""}</td>
                        <td className="text-right font-semibold whitespace-nowrap">{s.price} ₾</td>
                        <td className="whitespace-nowrap text-right">
                          {/* A sale from stock is deleted, not edited: deleting returns its units. */}
                          {!s.productId && <Button small variant="ghost" onClick={() => setEditing(s)}>{t("edit")}</Button>}
                          <ConfirmButton
                            confirmLabel={s.productId ? t("confirmDeleteSale") : t("confirmDelete")}
                            onConfirm={() => run(async () => { await apiRequest("DELETE", `/shop/${s.id}`); refresh(); })}
                          >{t("delete")}</ConfirmButton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} totalPages={data.totalPages} onPageChange={setPage} />
            </Card>
          )}
        </>
      )}
      {editing && <SaleModal sale={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
      {product && <ProductModal product={product === "new" ? null : product} onClose={() => setProduct(null)} onSaved={() => { setProduct(null); refresh(); }} />}
      {realizing && <RealizeModal products={products ?? []} onClose={() => setRealizing(false)} onSaved={() => { setRealizing(false); refresh(); }} />}
    </div>
  );
}

function ProductModal({ product, onClose, onSaved }: { product: Product | null; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("features");
  const [f, setF] = useState({
    name: product?.name ?? "", quantity: product ? String(product.quantity) : "", unitPrice: product?.unitPrice ?? "",
  });
  const [busy, setBusy] = useState(false);
  const { err, run } = useError();
  const valid = f.name.trim() && /^\d{1,7}$/.test(f.quantity.trim()) && MONEY.test(f.unitPrice.trim());
  const save = async () => {
    setBusy(true);
    const body = { name: f.name.trim(), quantity: Number(f.quantity.trim()), unitPrice: f.unitPrice.trim() };
    const ok = await run(() => apiRequest(product ? "PUT" : "POST", product ? `/shop/products/${product.id}` : "/shop/products", body));
    setBusy(false);
    if (ok) onSaved();
  };
  return (
    <Modal open title={product ? t("edit") : t("addProduct")} onClose={onClose}>
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        <Field label={<Req>{t("productName")}</Req>}><input className={inputClass} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={<Req>{t("quantityInStock")}</Req>}><input className={inputClass} inputMode="numeric" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
          <Field label={<Req>{t("unitPrice")}</Req>}><input className={inputClass} inputMode="decimal" value={f.unitPrice} onChange={(e) => setF({ ...f, unitPrice: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={busy || !valid}>{busy ? t("saving") : t("save")}</Button>
        </div>
      </div>
    </Modal>
  );
}

function RealizeModal({ products, onClose, onSaved }: { products: Product[]; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("features");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [date, setDate] = useState(todayGeorgia());
  const [method, setMethod] = useState<"cash" | "card">("cash");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const { err, run } = useError();
  const product = products.find((p) => String(p.id) === productId);
  const qty = /^\d{1,7}$/.test(quantity.trim()) ? Number(quantity.trim()) : 0;
  const tooMany = !!product && qty > product.quantity;
  const total = product ? Math.round(Number(product.unitPrice) * qty * 100) / 100 : 0;
  const valid = !!product && qty >= 1 && !tooMany && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const save = async () => {
    setBusy(true);
    const ok = await run(() => apiRequest("POST", "/shop/realize", { productId: Number(productId), quantity: qty, date, method, comment: comment.trim() }));
    setBusy(false);
    if (ok) onSaved();
  };
  return (
    <Modal open title={t("realize")} onClose={onClose}>
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        {products.length === 0 ? <Empty>{t("noProducts")}</Empty> : (
          <>
            <Field label={<Req>{t("product")}</Req>}>
              <select className={inputClass} value={productId} onChange={(e) => setProductId(e.target.value)}>
                <option value="">{t("selectProduct")}</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id} disabled={p.quantity === 0}>
                    {p.name} — {t("unitsLeft", { count: p.quantity })} · {p.unitPrice} ₾
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={<Req>{t("quantity")}</Req>}>
                <input className={`${inputClass} ${tooMany ? "border-red-400" : ""}`} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </Field>
              <Field label={<Req>{t("date")}</Req>}><input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label={t("method")}>
                <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value as "cash" | "card")}>
                  <option value="cash">{t("cash")}</option><option value="card">{t("card")}</option>
                </select>
              </Field>
              <Field label={t("comment")}><input className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
            </div>
            {tooMany && <p className="text-xs text-red-600">{t("notEnoughStock", { count: product!.quantity })}</p>}
            {product && qty > 0 && !tooMany && (
              <div className="flex justify-between rounded-xl bg-primary/5 px-4 py-3 text-sm">
                <span className="text-foreground-muted/70">{qty} × {product.unitPrice} ₾</span>
                <b className="text-primary-dark">{total} ₾</b>
              </div>
            )}
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={busy || !valid}>{busy ? t("saving") : t("confirm")}</Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * A sale's comment. Sales from stock store "N ცალი" (and the vet's own
 * note after " · ") for the old site's sales list; here the units are
 * shown in the viewer's language.
 */
function saleComment(s: Sale, t: ReturnType<typeof useTranslations<"features">>): string {
  if (!s.productId || !s.quantity) return s.comment;
  const prefix = `${s.quantity} ცალი`;
  if (!s.comment.startsWith(prefix)) return s.comment;
  const note = s.comment.slice(prefix.length).replace(/^ · /, "");
  return [t("units", { count: s.quantity }), note].filter(Boolean).join(" · ");
}

/** A required field's label, marked with an asterisk. */
function Req({ children }: { children: React.ReactNode }) {
  return <>{children} <span className="text-red-500">*</span></>;
}

function SaleModal({ sale, onClose, onSaved }: { sale: Sale; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("features");
  const [f, setF] = useState({
    name: sale.name, price: sale.price, date: sale.date,
    method: sale.method === "ბარათი" ? "card" : "cash", comment: sale.comment,
  });
  const [busy, setBusy] = useState(false);
  const { err, run } = useError();
  const valid = f.name.trim() && MONEY.test(f.price.trim()) && /^\d{4}-\d{2}-\d{2}$/.test(f.date);
  const save = async () => {
    setBusy(true);
    const ok = await run(() => apiRequest("PUT", `/shop/${sale.id}`, { ...f, name: f.name.trim(), price: f.price.trim() }));
    setBusy(false);
    if (ok) onSaved();
  };
  return (
    <Modal open title={t("edit")} onClose={onClose}>
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        <Field label={t("product")}><input className={inputClass} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("price")}><input className={inputClass} inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
          <Field label={t("date")}><input type="date" className={inputClass} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={t("method")}>
            <select className={inputClass} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
              <option value="cash">{t("cash")}</option><option value="card">{t("card")}</option>
            </select>
          </Field>
          <Field label={t("comment")}><input className={inputClass} value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={busy || !valid}>{busy ? t("saving") : t("save")}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ─── Price list (vet/prices.php, priceadd.php, priceadit.php) ─── */

export function PricesView() {
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const t = useTranslations("features");
  const qc = useQueryClient();
  const { data, isLoading } = usePrices();
  const [editing, setEditing] = useState<PriceItem | "new" | null>(null);
  const [filter, setFilter] = useState("");
  const { err, run } = useError();
  const refresh = () => qc.invalidateQueries({ queryKey: ["clinic-prices"] });
  const rows = (data ?? []).filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div>
      <PageTitle actions={<Button onClick={() => setEditing("new")}>{t("addPrice")}</Button>}>{t("prices")}</PageTitle>
      <input className={`${inputClass} mb-3`} placeholder={t("search")} value={filter} onChange={(e) => setFilter(e.target.value)} />
      {err && <Notice>{err}</Notice>}
      {isLoading ? <p className="text-sm">{t("loading")}</p> : rows.length === 0 ? <Empty>{t("none")}</Empty> : (
        <Card>
          <ul className="divide-y divide-gray-50">
            {rows.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="text-primary-dark">{p.name}</span>
                <span className="flex items-center gap-1">
                  <b className="whitespace-nowrap">{p.price} {currency}</b>
                  <Button small variant="ghost" onClick={() => setEditing(p)}>{t("edit")}</Button>
                  <ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={() => run(async () => { await apiRequest("DELETE", `/prices/${p.id}`); refresh(); })}>{t("delete")}</ConfirmButton>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {editing && <PriceModal item={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
    </div>
  );
}

function PriceModal({ item, onClose, onSaved }: { item: PriceItem | null; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("features");
  const [name, setName] = useState(item?.name ?? "");
  const [price, setPrice] = useState(item?.price ?? "");
  const [busy, setBusy] = useState(false);
  const { err, run } = useError();
  const save = async () => {
    setBusy(true);
    const ok = await run(() => apiRequest(item ? "PUT" : "POST", item ? `/prices/${item.id}` : "/prices", { name: name.trim(), price: price.trim() }));
    setBusy(false);
    if (ok) onSaved();
  };
  return (
    <Modal open title={item ? t("edit") : t("addPrice")} onClose={onClose}>
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        <Field label={t("service")}><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t("price")}><input className={inputClass} value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
        <p className="text-xs text-foreground-muted/60">{t("priceHint")}</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={busy || !name.trim() || !price.trim()}>{busy ? t("saving") : t("save")}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ─── Staff (vet/vets.php, addvet.php, updatevet.php, delatevet.php) ─── */

export function StaffView() {
  const t = useTranslations("features");
  const ta = useTranslations("adminMode");
  const tp = useTranslations("pin");
  const qc = useQueryClient();
  const { data, isLoading } = useStaff();
  const [editing, setEditing] = useState<StaffMember | "new" | null>(null);
  const [switchTo, setSwitchTo] = useState<StaffMember | null>(null);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const { err, run } = useError();
  const me = getStoredSession()?.user?.id;
  const { data: photos } = usePhotos();
  const { data: admin } = useAdminMode();
  const refresh = () => qc.invalidateQueries({ queryKey: ["clinic-staff"] });
  // Every vet sees colleagues and can switch to them with a PIN. Adding,
  // editing and removing vets needs admin mode; promoting needs the owner.
  const canManage = !!admin?.unlocked;
  const canUnlock = !!admin?.role && !admin.unlocked;
  const canPromote = canManage && (admin?.role === "owner" || admin?.role === "platform");
  const setAdmin = (s: StaffMember, value: boolean) =>
    run(async () => { await apiRequest("PUT", `/staff/${s.id}/admin`, { admin: value }); refresh(); });


  const actions = canManage
    ? <Button onClick={() => setEditing("new")}>{t("addVet")}</Button>
    : canUnlock
      ? <Button variant="secondary" onClick={() => setUnlockOpen(true)}>{ta("manage")}</Button>
      : null;

  return (
    <div>
      <PageTitle actions={actions}>{t("staff")}</PageTitle>
      <p className="mb-3 text-xs text-foreground-muted/60">{ta("staffHint")}</p>
      {canManage && <p className="mb-3 text-xs text-foreground-muted/60">{t("removeHint")}</p>}
      {canPromote && <p className="mb-3 text-xs text-foreground-muted/60">{ta("adminToggleHint")}</p>}
      {err && <Notice>{err}</Notice>}
      {isLoading ? <p className="text-sm">{t("loading")}</p> : !data || data.length === 0 ? <Empty>{t("none")}</Empty> : (
        <Card>
          <ul className="divide-y divide-gray-50">
            {data.map((s) => {
              const isMe = String(s.id) === String(me);
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="flex items-center gap-3">
                    <Avatar name={s.first_name || "?"} src={memberPhotoUrl(photos, s.id)} tone="soft" className="h-10 w-10 text-xs" />
                    <div>
                      <p className="flex flex-wrap items-center gap-1.5 font-semibold text-primary-dark">
                        {s.first_name}{isMe ? ` (${t("you")})` : ""}
                        {s.role && (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${s.role === "owner" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
                            {s.role === "owner" ? ta("roleOwner") : ta("roleAdmin")}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-foreground-muted/60">
                        {(canManage ? [s.email, s.phone, s.last_name] : [s.email]).filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                  <span className="flex flex-wrap items-center gap-1">
                    {!isMe && (
                      <Button small onClick={() => setSwitchTo(s)}>{tp("switchTo")}</Button>
                    )}
                    {canPromote && s.role !== "owner" && (
                      <label className="mx-2 inline-flex cursor-pointer items-center gap-1.5 text-xs text-foreground-muted" title={ta("adminToggleHint")}>
                        <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={s.role === "admin"} onChange={(e) => setAdmin(s, e.target.checked)} />
                        {ta("adminToggle")}
                      </label>
                    )}
                    {canManage && <Button small variant="ghost" onClick={() => setEditing(s)}>{t("edit")}</Button>}
                    {canManage && !isMe && (
                      <ConfirmButton confirmLabel={t("confirmRemove")} onConfirm={() => run(async () => { await apiRequest("DELETE", `/staff/${s.id}`); refresh(); })}>{t("remove")}</ConfirmButton>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {editing && <StaffModal member={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
      {switchTo && (
        <Modal open title={tp("switchTitle", { name: switchTo.first_name })} onClose={() => setSwitchTo(null)}>
          <PinQuickLogin
            currentUserId={me != null ? String(me) : undefined}
            initialVetId={switchTo.id}
            photoFor={(id) => memberPhotoUrl(photos, id)}
            fallback={<Notice kind="info">{tp("deviceNotRegistered")}</Notice>}
          />
        </Modal>
      )}
      {/* Closes by itself once admin mode is on. */}
      {unlockOpen && admin && !admin.unlocked && (
        <Modal open title={ta("title")} onClose={() => setUnlockOpen(false)}>
          <UnlockPanel status={admin} />
        </Modal>
      )}
    </div>
  );
}

function StaffModal({ member, onClose, onSaved }: { member: StaffMember | null; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("features");
  const [f, setF] = useState({
    first_name: member?.first_name ?? "", last_name: member?.last_name ?? "",
    email: member?.email ?? "", phone: member?.phone ?? "", password: "",
  });
  const [busy, setBusy] = useState(false);
  const { err, run } = useError();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim());
  // Adding a vet needs every field; an existing one (some have no phone
  // or personal ID on file) keeps the old minimum, name and email.
  const valid = f.first_name.trim() && emailOk && (member ? true : f.last_name.trim() && f.phone.trim() && f.password.length >= 6);
  const opt = (label: string) => (member ? label : <Req>{label}</Req>);
  const save = async () => {
    setBusy(true);
    const body = member
      ? { first_name: f.first_name, last_name: f.last_name, email: f.email.trim(), phone: f.phone }
      : { ...f, email: f.email.trim() };
    const ok = await run(() => apiRequest(member ? "PUT" : "POST", member ? `/staff/${member.id}` : "/staff", body));
    setBusy(false);
    if (ok) onSaved();
  };
  return (
    <Modal open title={member ? t("edit") : t("addVet")} onClose={onClose}>
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        <Field label={<Req>{t("firstName")}</Req>}><input className={inputClass} required value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} /></Field>
        <Field label={opt(t("personalId"))}><input className={inputClass} required={!member} value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} /></Field>
        <Field label={<Req>{t("email")}</Req>}><input className={inputClass} required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={opt(t("phone"))}><input className={inputClass} required={!member} type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        {!member && (
          <Field label={<Req>{`${t("password")} — ${t("passwordHint")}`}</Req>}>
            <input className={inputClass} required type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </Field>
        )}
        <p className="text-xs text-foreground-muted/60"><span className="text-red-500">*</span> {t("requiredFields")}</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={busy || !valid}>{busy ? t("saving") : t("save")}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ─── Appointments (vet/operationdate.php, voperationdate.php, delate.php) ─── */

export function AppointmentsView() {
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const t = useTranslations("features");
  const qc = useQueryClient();
  const [from, setFrom] = useState(todayGeorgia());
  const [to, setTo] = useState(todayGeorgia());
  const { data, isLoading } = useAppointments(from, to);
  const { data: staff } = useStaff();
  const [booking, setBooking] = useState(false);
  const { err, run } = useError();
  const refresh = () => qc.invalidateQueries({ queryKey: ["appointments"] });
  const vetName = (id: string) => staff?.find((s) => String(s.id) === id)?.first_name ?? "";

  return (
    <div>
      <PageTitle actions={<Button onClick={() => setBooking(true)}>{t("bookAppointment")}</Button>}>{t("appointments")}</PageTitle>
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t("from")}><input type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label={t("to")}><input type="date" className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Button variant="secondary" onClick={() => { setFrom(todayGeorgia()); setTo(todayGeorgia()); }}>{t("today")}</Button>
        </div>
      </Card>
      {err && <Notice>{err}</Notice>}
      {isLoading ? <p className="text-sm">{t("loading")}</p> : !data || data.data.length === 0 ? <Empty>{t("none")}</Empty> : (
        <Card>
          <ul className="divide-y divide-gray-50">
            {data.data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="font-semibold text-primary-dark">{a.date} · {a.time || t("noTime")} · {a.tpname}</p>
                  <p className="text-xs text-foreground-muted/60">
                    {[a.pname, a.ownern, vetName(a.vetname), a.price ? `${a.price} ${currency}` : "", a.koment].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={() => run(async () => { await apiRequest("DELETE", `/appointments/${a.id}`); refresh(); qc.invalidateQueries({ queryKey: ["slots"] }); })}>{t("cancelAppointment")}</ConfirmButton>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {booking && <BookAppointmentModal onClose={() => setBooking(false)} onBooked={() => { setBooking(false); refresh(); }} />}
    </div>
  );
}

/* ─── Promo sign-ups (vet/promo.php) ─── */

export function PromoView() {
  const t = useTranslations("features");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const { data, isLoading } = usePromo(page, q);
  useEffect(() => {
    const id = setTimeout(() => { setQ(search); setPage(1); }, 300);
    return () => clearTimeout(id);
  }, [search]);
  return (
    <div>
      <PageTitle>{t("promo")}</PageTitle>
      <p className="mb-3 text-xs text-foreground-muted/60">{t("promoHint")}</p>
      <input className={`${inputClass} mb-3`} placeholder={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} />
      {isLoading ? <p className="text-sm">{t("loading")}</p> : !data || data.data.length === 0 ? <Empty>{t("none")}</Empty> : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[0.625rem] uppercase text-foreground-muted/60">
                <th className="py-2">{t("name")}</th><th>{t("personalId")}</th><th>{t("phone")}</th><th>{t("email")}</th><th>{t("pets")}</th><th>{t("registered")}</th>
              </tr></thead>
              <tbody>
                {data.data.map((m) => (
                  <tr key={m.id} className="border-t border-gray-50">
                    <td className="py-2">{m.first_name}</td><td>{m.personal_id}</td><td>{m.phone}</td><td>{m.email}</td><td>{m.pet_count}</td><td>{m.created}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={data.totalPages} onPageChange={setPage} />
        </Card>
      )}
    </div>
  );
}

/* ─── My account (vet/acount.php) ─── */

interface Me { first_name: string; phone: string; address: string; city: string; email: string; company_name?: string }

export function AccountView() {
  const t = useTranslations("features");
  const ta = useTranslations("adminMode");
  const { data: me, refetch } = useQuery<Me>({ queryKey: ["me"], queryFn: () => apiRequest<Me>("GET", "/auth/me") });
  const [f, setF] = useState({ first_name: "", phone: "", address: "", city: "" });
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { err, run } = useError();

  useEffect(() => {
    if (me) setF({ first_name: me.first_name ?? "", phone: me.phone ?? "", address: me.address ?? "", city: me.city ?? "" });
  }, [me]);

  const saveProfile = async () => {
    setBusy(true);
    setMsg(null);
    const phone = f.phone.trim();
    const changes = { ...f, phone: phone === (me?.phone ?? "").trim() ? undefined : phone };
    const ok = await run(async () => {
      try {
        await apiRequest("PUT", "/auth/me", changes);
      } catch (e) {
        // The owner's and admins' phones receive admin-mode codes.
        if (e instanceof ApiError && e.code === "admin_mode_required") throw new Error(ta("phoneNeedsAdminMode"));
        throw e;
      }
    });
    if (ok) {
      setMsg(t("saved"));
      refetch();
    }
    setBusy(false);
  };
  const changePassword = async () => {
    setBusy(true);
    setMsg(null);
    if (await run(() => apiRequest("POST", "/auth/change-password", pw))) {
      setPw({ current_password: "", new_password: "" });
      signOut();
    }
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <PageTitle>{t("account")}</PageTitle>
      {err && <Notice>{err}</Notice>}
      {msg && <Notice kind="success">{msg}</Notice>}
      <PhotosCard myName={me?.first_name ?? ""} />
      <Card>
        <p className="mb-3 text-sm text-foreground-muted/70">{me?.email}{me?.company_name ? ` · ${me.company_name}` : ""}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t("firstName")}><input className={inputClass} value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} /></Field>
          <Field label={t("phone")}><input className={inputClass} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label={t("address")}><input className={inputClass} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
          <Field label={t("city")}><input className={inputClass} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
        </div>
        <div className="mt-3 flex justify-end"><Button onClick={saveProfile} disabled={busy || !f.first_name.trim()}>{t("save")}</Button></div>
      </Card>
      {getClinicInfo()?.groupId === "2" && <PinCard />}
      <Card>
        <h2 className="mb-3 text-sm font-bold text-primary-dark">{t("changePassword")}</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t("currentPassword")}><input type="password" autoComplete="current-password" className={inputClass} value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
          <Field label={`${t("newPassword")} — ${t("passwordHint8")}`}><input type="password" autoComplete="new-password" className={inputClass} value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></Field>
        </div>
        <div className="mt-3 flex justify-end">
          <Button onClick={changePassword} disabled={busy || !pw.current_password || pw.new_password.length < 8}>{t("changePassword")}</Button>
        </div>
      </Card>
    </div>
  );
}

/* ─── Quick sign-in PIN (account settings) ─── */
interface PinStatus { has_pin: boolean; locked: boolean }

function PinCard() {
  const t = useTranslations("pin");
  const { data: status, refetch } = useQuery<PinStatus>({ queryKey: ["my-pin"], queryFn: () => apiRequest<PinStatus>("GET", "/auth/pin") });
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ pin: "", repeat: "", password: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 4);
  const valid = /^\d{4}$/.test(f.pin) && f.pin === f.repeat && f.password.length > 0;

  const save = async () => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await apiRequest("PUT", "/auth/pin", { pin: f.pin, current_password: f.password });
      setF({ pin: "", repeat: "", password: "" });
      setEditing(false);
      setMsg(t("saved"));
      refetch();
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 400 ? t("weak")
        : e instanceof ApiError && e.status === 401 ? t("wrongPassword")
        : e instanceof ApiError && e.status === 429 ? t("rateLimited")
        : t("error"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setErr(null);
    setMsg(null);
    try {
      await apiRequest("DELETE", "/auth/pin");
      setMsg(t("removed"));
      refetch();
    } catch {
      setErr(t("error"));
    }
  };

  return (
    <Card>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-primary-dark">{t("cardTitle")}</h2>
        {status && (
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${status.locked ? "bg-red-50 text-red-700" : status.has_pin ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-foreground-muted"}`}>
            {status.locked ? t("statusLocked") : status.has_pin ? t("statusOn") : t("statusOff")}
          </span>
        )}
      </div>
      <p className="mb-3 text-xs text-foreground-muted/60">{t("cardHint")}</p>
      {err && <Notice>{err}</Notice>}
      {msg && <Notice kind="success">{msg}</Notice>}
      {editing ? (
        <>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label={t("newPin")}><input type="password" inputMode="numeric" autoComplete="off" maxLength={4} className={inputClass} value={f.pin} onChange={(e) => setF({ ...f, pin: digits(e.target.value) })} /></Field>
            <Field label={t("repeatPin")}><input type="password" inputMode="numeric" autoComplete="off" maxLength={4} className={inputClass} value={f.repeat} onChange={(e) => setF({ ...f, repeat: digits(e.target.value) })} /></Field>
            <Field label={t("currentPassword")}><input type="password" autoComplete="current-password" className={inputClass} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          </div>
          {f.repeat.length === 4 && f.pin !== f.repeat && <p className="mt-2 text-xs text-red-600">{t("mismatch")}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setEditing(false); setF({ pin: "", repeat: "", password: "" }); }}>{t("cancel")}</Button>
            <Button onClick={save} disabled={busy || !valid}>{busy ? t("saving") : t("save")}</Button>
          </div>
        </>
      ) : (
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          {status?.has_pin && <ConfirmButton confirmLabel={t("confirmRemove")} onConfirm={remove}>{t("remove")}</ConfirmButton>}
          <Button onClick={() => { setEditing(true); setMsg(null); setErr(null); }}>{status?.has_pin ? t("change") : t("set")}</Button>
        </div>
      )}
    </Card>
  );
}

/* ─── Photos: the clinic's photo and your own (account settings) ─── */
function PhotosCard({ myName }: { myName: string }) {
  const t = useTranslations("photos");
  const isClinic = getClinicInfo()?.groupId === "2";
  const clinicName = getClinicInfo()?.companyName ?? "";
  const myId = getStoredSession()?.user?.id;
  const { data: photos } = usePhotos();

  return (
    <Card>
      <div className={`grid grid-cols-1 gap-6 ${isClinic ? "sm:grid-cols-2" : ""}`}>
        {isClinic && (
          <PhotoEditor title={t("clinicPhoto")} hint={t("clinicHint")} name={clinicName} src={clinicPhotoUrl(photos)} path="/photos/clinic" />
        )}
        <PhotoEditor title={t("myPhoto")} hint={t("myHint")} name={myName || "?"} src={memberPhotoUrl(photos, myId)} path="/photos/me" />
      </div>
    </Card>
  );
}

function PhotoEditor({ title, hint, name, src, path }: { title: string; hint: string; name: string; src?: string; path: string }) {
  const t = useTranslations("photos");
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputId = `photo-${path.replace(/\W/g, "")}`;

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      let blob: Blob;
      try {
        blob = await squareJpeg(file);
      } catch {
        setErr(t("unreadable"));
        return;
      }
      const form = new FormData();
      form.append("file", blob, "photo.jpg");
      await apiRequest("PUT", path, form);
      await qc.invalidateQueries({ queryKey: ["photos"] });
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 503 ? t("unavailable") : t("error"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setErr(null);
    try {
      await apiRequest("DELETE", path);
      await qc.invalidateQueries({ queryKey: ["photos"] });
    } catch {
      setErr(t("error"));
    }
  };

  return (
    <div className="flex items-start gap-4">
      <Avatar name={name} src={src} className={`h-20 w-20 text-xl ${busy ? "opacity-50" : ""}`} />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-bold text-primary-dark">{title}</h2>
        <p className="mt-0.5 text-xs text-foreground-muted/60">{hint}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <label htmlFor={inputId} className={`inline-flex items-center rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-primary/90 ${busy ? "pointer-events-none opacity-60" : "cursor-pointer"}`}>
            {busy ? t("uploading") : src ? t("change") : t("upload")}
          </label>
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            className="sr-only"
            disabled={busy}
            onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }}
          />
          {src && !busy && <ConfirmButton confirmLabel={t("confirmRemove")} onConfirm={remove}>{t("remove")}</ConfirmButton>}
        </div>
        {err && <p className="mt-2 text-xs text-red-600" role="alert">{err}</p>}
      </div>
    </div>
  );
}
