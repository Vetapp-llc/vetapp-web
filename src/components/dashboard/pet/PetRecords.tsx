"use client";
import {useSearchParams} from "next/navigation";
import { openDocument } from "@/lib/utils/openDocument";
import { PrintableDocument } from "@/components/ui/printable-document";
import { LabReport } from "./LabReport";
import { NoteHeading } from "../views/TemplatesView";
import { AlertAction } from "@/components/dashboard/Operations";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { localizeProcedureType } from "@/lib/utils/localize";
import { useProcedureForms, type ProcedureForm } from "@/lib/hooks/useProcedureData";
import {
  usePetFiles, usePetProcedures, useUnpaidProcedures, useProcedureFiles, usePermissions,useProducts,useStaff, useInvalidatePet, type ProcedureRow,
} from "@/lib/hooks/useClinicFeatures";
import { CATEGORY_BY_TP, productByName, productName as namedProduct, productValues, stockErrorText, withoutProduct } from "@/lib/utils/stock";
import { StockPicker, useQuantityText } from "../StockPicker";
import { FiscalCheckout, FiscalSlip, useRegister } from "../FiscalCheckout";
import { Pagination } from "../Pagination";
import { Button, ConfirmButton, Empty, Field, Modal, Notice, RowActions, PaidBadge, inputClass } from "@/components/ui/kit";
import { ProcedureFieldInputs, RESULT_POSITIVE, detailIssue, fieldLabel, missingFields, quantityText, withDependents } from "../ProcedureFieldInputs";

// A pet's records at this clinic, with the actions of vet/procedures.php:
// edit a record, delete an unpaid one, attach lab files, and take payment
// for the unpaid items.

const PRICE_RE = /^\d{1,9}(\.\d{1,2})?$/;

function recordValues(r: ProcedureRow): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(r)) if (typeof v === "string") out[k] = v;
  if (r.tp === 115) out.chip = r.coment;
  return out;
}

/** The product a vaccination / dehelminization / ectoparasite row holds, for the history line. */
function productName(r: ProcedureRow): string {
  const pick = (list: string, text: string) => (list === "სხვა" ? text : list || text);
  if (r.tp === 1) return [r.vacn, r.vac].filter(Boolean).join(" · ");
  if (r.tp === 12) return pick(r.deh, r.vac);
  if (r.tp === 11) {
    // An old row may hold several products (drops and a collar…): all of them.
    const names = [[r.vac1, r.vac], [r.vac3, r.vac2], [r.vac5, r.vac4], [r.vac7, r.vac6]]
      .map(([list, text]) => pick(list ?? "", text ?? ""))
      .filter(Boolean);
    if (names.length) return names.join(", ");
  }
  return r.vac;
}

function formFor(forms: ProcedureForm[] | undefined, tp: number) {
  return forms?.find((f) => f.tp === tp);
}

/** The notes a visit saves on each of its procedures (see VisitBuilder). */
const VISIT_NOTES = [
  { column: "anam", label: "anamnesis" },
  { column: "diagn", label: "diagnosis" },
  { column: "koment", label: "vetNotes" },
] as const;

interface DayGroup {
  date: string;
  records: ProcedureRow[];
  /** Notes every procedure of the day shares, shown once for the day. */
  shared: Record<string, string>;
}

// Records come newest first; one day's procedures form one block.
function groupByDay(records: ProcedureRow[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const r of records) {
    const last = groups[groups.length - 1];
    if (last && last.date === r.date && last.records[0].visitKey === r.visitKey) last.records.push(r);
    else groups.push({ date: r.date, records: [r], shared: {} });
  }
  for (const g of groups) {
    for (const { column } of VISIT_NOTES) {
      const first = (recordValues(g.records[0])[column] ?? "").trim();
      if (first && g.records.every((r) => (recordValues(r)[column] ?? "").trim() === first)) g.shared[column] = first;
    }
  }
  return groups;
}

function totalPrice(items: ProcedureRow[]) {
  return items.reduce((sum,item) => sum + Math.round((parseFloat(item.price) || 0) * 100), 0) / 100;
}

export function PetRecords({ petId, species, focus, filter, neuteringLabel, onOpen, onRemoved }: {
  filter?: number | "lab"; petId: string; species: string; focus?: ProcedureRow; neuteringLabel: string;
  /** Edit a record in the page's own form instead of the edit dialog. */
  onOpen?: (record: ProcedureRow) => void;
  /** A record was deleted from this list. */
  onRemoved?: (id: number) => void;
}) {
  const t = useTranslations("features");
  const tv = useTranslations("visit");
  const locale = useLocale();
  const register = useRegister(petId);
  const currency = register.data?.enabled ? "₽" : "₾";
  const tf = useTranslations("fiscal");
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = usePetProcedures(petId, page, filter);
  // Unpaid items come from their own query: a page of history must never
  // decide the balance (an old unpaid item can sit behind newer paid ones).
  const { data: unpaidData } = useUnpaidProcedures(petId);
  const { data: forms } = useProcedureForms(species);
  const { data: staff } = useStaff();
  const invalidate = useInvalidatePet();
  const access=usePermissions();
  const [editing, setEditing] = useState<ProcedureRow | null>(null);
  const [editingDay, setEditingDay] = useState<DayGroup | null>(null);
  const [expanded, expand]=useState(false);
  const [historyOpen, setHistoryOpen] = useState<boolean | null>(null);
  const query = useSearchParams();
  const [paying, setPaying] = useState(() => !filter && query.get("checkout")==="1");
  const [targetProcedure, setTargetProcedure] = useState(() => paying ? Number(query.get("procedure")) : 0);
  function closeCheckout() {
    setPaying(false);
    setTargetProcedure(0);
    const url = new URL(window.location.href);
    if (url.searchParams.has("checkout")) {
      url.searchParams.delete("checkout");
      url.searchParams.delete("procedure");
      url.searchParams.delete("alert");
      window.history.replaceState(window.history.state, "", url);
    }
    invalidate(petId);
  }
  const [actionError, setActionError] = useState<string | null>(null);

  const records = useMemo(() => data?.data ?? [], [data]);
  const days = useMemo(() => groupByDay(records), [records]);
  const unpaid = unpaidData?.data ?? [];
  const vetName = (id: string) => staff?.find((s) => String(s.id) === id)?.first_name ?? "";

  const remove = async (r: ProcedureRow) => {
    setActionError(null);
    try {
      await apiRequest("DELETE", `/procedures/${r.id}`);
      invalidate(petId);
      onRemoved?.(r.id);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t("error"));
    }
  };

  if (isLoading) return <p className="text-sm text-foreground-muted/60">{t("loading")}</p>;
  if (error) return <Notice>{error.message}</Notice>;

  return (
    <div className="space-y-3">
      {!filter && register.isError && <Notice>{tf("unavailable")}</Notice>}
      {!filter && register.data?.enabled && !!register.data.receipts?.length && (
        <details open={historyOpen ?? register.data.busy} onToggle={(e) => setHistoryOpen(e.currentTarget.open)} className="space-y-2">
          <summary className="cursor-pointer text-sm font-semibold text-primary-dark">{tf("history")}</summary>
          {register.data.receipts.map((r) => <FiscalSlip key={r.id} receipt={r} register={register.data?.enabled ? register.data : undefined} />)}
        </details>
      )}
      {actionError && <Notice>{actionError}</Notice>}

      {!filter && unpaid.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="text-sm text-amber-900">
            <b>{t("unpaidItems")}:</b> {unpaidData?.total ?? unpaid.length} · {totalPrice(unpaid)} {currency}
            {(unpaidData?.total ?? 0) > unpaid.length && <span className="ml-1 text-xs">({unpaid.length} / {unpaidData?.total})</span>}
          </div>
          <RowActions>
            <AlertAction kind="checkout" pet={petId} />
            {access.payments&&<Button small disabled={!register.data || register.isError} onClick={() => { setTargetProcedure(0); setPaying(true); }}>{t("takePayment")}</Button>}
          </RowActions>
        </div>
      )}

      {records.length === 0 ? (
        <Empty>{t("none")}</Empty>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-foreground-muted">{t("procedureCount",{count:data?.total??records.length})}</p>
          {!filter&&<div className="flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
          {[false,true].map(full=><button key={String(full)} type="button" onClick={()=>expand(full)} aria-pressed={expanded===full} className={`px-3 py-1.5 rounded-md ${expanded===full?"bg-white text-primary shadow-sm":"text-foreground-muted"}`}>{t(full?"historyDetailed":"historyCompact")}</button>)}
          </div>}
          </div>
          {days.map((day) => {
            const sum = totalPrice(day.records);
            const vets = [...new Set(day.records.map((r) => vetName(r.vetname)).filter(Boolean))];
            return (
              <section key={`${day.date}-${day.records[0].id}`} className="overflow-hidden rounded-xl border border-gray-100 bg-white">
                <header className="flex flex-wrap items-baseline justify-between gap-2 bg-gray-50/80 px-4 py-2.5">
                  <span className="text-sm font-bold text-primary-dark">{day.date}</span>
                  <span className="text-xs text-foreground-muted/60">
                    {[vets.join(", "), t("procedureCount", { count: day.records.length }), `${sum} ${currency}`].filter(Boolean).join(" · ")}
                  </span>
                </header>
                {(!filter || Object.keys(day.shared).length > 0) && <div className="border-b border-gray-100 px-4 py-3">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-foreground-muted/60">{t("visitNotes")}</p>
                    {access.procedures&&<button onClick={() => setEditingDay(day)} className="text-xs font-semibold text-primary hover:underline cursor-pointer">{t("edit")}</button>}
                  </div>
                  {Object.keys(day.shared).length > 0 ? (
                    <dl className="space-y-1 text-sm">
                      {VISIT_NOTES.filter((n) => day.shared[n.column]).map((n) => (
                        <div key={n.column} className="flex gap-2">
                          <dt className="shrink-0 text-foreground-muted/70">{tv(n.label)}:</dt>
                          <dd className="whitespace-pre-line font-medium text-primary-dark">{day.shared[n.column]}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-xs text-foreground-muted/50">—</p>
                  )}
                </div>}
                <div className="divide-y divide-gray-100">
                  {day.records.map((r) => (
                    <RecordItem
                      key={r.id+"-"+expanded}
                      currency={currency}
                      title={r.tp === 110 ? neuteringLabel : localizeProcedureType(r.tpname, locale)}
                      focused={focus?.id === r.id}
                      initiallyOpen={expanded || filter === 110 || (filter === 115 && r === records[0])}
                      record={r}
                      petId={petId}
                      form={formFor(forms, r.tp)}
                      clinician={vetName(r.vetname)}
                      joint={r.jointVet ? vetName(r.jointVet)||r.jointVet : ""}
                      vetName={vets.length > 1 ? vetName(r.vetname) : ""}
                      hidden={Object.keys(day.shared)}
                      onEdit={() => {
                        if (!onOpen) return setEditing(r);
                        onOpen(r);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      onDelete={() => remove(r)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
          {data && data.totalPages > 1 && <Pagination page={page} totalPages={data.totalPages} onPageChange={setPage} />}
        </div>
      )}

      {editing && (
        <EditRecordModal
          record={editing}
          form={formFor(forms, editing.tp)}
          staff={staff ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); invalidate(petId); }}
        />
      )}
      {editingDay && (
        <DayNotesModal species={species}
          day={editingDay}
          onClose={() => setEditingDay(null)}
          onSaved={() => { setEditingDay(null); invalidate(petId); }}
        />
      )}
      {access.payments&&paying && unpaid.length>0 && (
        <PayUnpaidModal
          petId={petId}
          items={unpaid}
          initialProcedure={targetProcedure}
          locale={locale}
          onClose={closeCheckout}
          onPaid={closeCheckout}
        />
      )}
      <p className="sr-only">{tv("price")}</p>
    </div>
  );
}

/** What the record took from the warehouse, as it was on the day. */
function UsedProducts({ record: r }: { record: ProcedureRow }) {
  const t = useTranslations("stock");
  const { amount } = useQuantityText();
  if (!r.used?.length) return null;
  return (
    <div className="rounded-lg bg-primary/[0.04] px-3 py-2">
      <p className="text-xs font-bold text-primary-dark">{t("usedProducts")}</p>
      <ul className="mt-1 space-y-0.5">
        {r.used.map((u, i) => (
          <li key={i} className="text-primary-dark">
            <b>{u.name}</b> · {[u.manufacturer, amount(u.quantity, u.unit), u.expiry && t("until", { date: u.expiry }), u.serial].filter(Boolean).join(" · ")}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RecordItem({
  currency, record: r, clinician, joint, title, focused, initiallyOpen, petId, form, vetName, hidden, onEdit, onDelete,
}: {
  currency: string;
  title: string;
  focused: boolean;
  initiallyOpen: boolean;
  record: ProcedureRow;
  clinician: string; joint: string;
  petId: string;
  form: ProcedureForm | undefined;
  /** Shown only when the day's procedures were done by different vets. */
  vetName: string;
  /** Columns the day block already shows. */
  hidden: string[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("features");
  const tv = useTranslations("visit");
  const tf = useTranslations("fiscal");
  const access=usePermissions();
  const pages = useTranslations("pages");
  const [printing, setPrinting] = useState(false);
  const [open, setOpen] = useState(focused || initiallyOpen);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focused) {
      button.current?.focus({ preventScroll: true });
      button.current?.scrollIntoView({ block: "center" });
    }
  }, [focused]);
  const paid = r.phone === "1";
  const values = recordValues(r);
  const shown = (form?.fields ?? []).filter(
    (f) => f.column !== "price" && !hidden.includes(f.column) && (values[f.column] ?? "").trim(),
  );

  return (
    <div>
      <button ref={button} aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 px-4 py-3 text-left cursor-pointer">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-primary-dark">{title}</span>
            {r.tp !== 110 && productName(r) && <span className="truncate text-xs text-foreground-muted/60">{productName(r)}</span>}
            {r.company === "RUB-refunded"
              ? <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700">{tf("reversed")}</span>
              : <PaidBadge paid={paid} paidLabel={t("paid")} unpaidLabel={t("unpaid")} />}
          </div>
          <p className="mt-0.5 text-xs text-foreground-muted/60">
            {[vetName, r.visitStart && r.visitStart+"–"+r.visitEnd, joint && tv("jointVet")+" · "+joint, r.quantity ? [r.quantity, r.unit].filter(Boolean).join(" ") : "", r.price ? `${r.price} ${currency}` : "", r.date2 && /^\d{4}-/.test(r.date2) ? `${t("nextDue")}: ${r.date2}` : ""]
              .filter(Boolean).join(" · ")}
          </p>
        </div>
        <span className={`text-foreground-muted/40 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>

      {open && (
        <div className="space-y-3 border-t border-gray-50 px-4 py-3 text-sm">
          {shown.length > 0 ? (
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
              {shown.map((f) => r.tp===116 && f.column==="coment" ? (
                <div key={f.column} className="overflow-auto sm:col-span-2">
                  <dt className="sr-only">{fieldLabel(f,tv)}</dt>
                  <dd><LabReport report={r.coment}/></dd>
                </div>
              ) : (
                <div key={f.column} className="flex justify-between gap-2 border-b border-gray-50 py-1">
                  <dt className="text-foreground-muted/70">{f.group ? `${f.group} — ` : ""}{fieldLabel(f, tv)}</dt>
                  <dd className={`text-right font-medium ${f.kind === "result" && values[f.column] === RESULT_POSITIVE ? "text-red-600" : "text-primary-dark"}`}>
                    {f.kind === "result"
                      ? (values[f.column] === RESULT_POSITIVE ? tv("positive") : tv("negative"))
                      : f.kind === "quantity" ? quantityText(values, tv) : r.tp === 116 && f.column === "coment" ? values[f.column].split("\n").map((line,i)=><span key={i} className={/[↑↓]/.test(line) ? "block text-red-600" : "block"}>{line}</span>) : values[f.column]}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          <UsedProducts record={r} />
          {r.lines?.map((x,i)=><p key={i} className={x.excluded?"text-slate-500 line-through":""}>{x.name} · {x.quantity} {x.unit} × {x.unitPrice} {currency}</p>)}
          {r.name && <p className="text-xs text-foreground-muted/50">{t("editLog")}: {r.name}</p>}
          {r.tp === 116 && r.coment && <>
            <Button small variant="secondary" onClick={() => setPrinting(true)}>{pages("print")}</Button>
            {printing && <Modal wide open title={pages("print")} onClose={() => setPrinting(false)}>
              <PrintableDocument>
                <h1 className="font-bold">{r.pname || petId} · {r.vac || title}</h1>
                <p>{[r.date, clinician].filter(Boolean).join(" · ")}</p>
                <div className="my-4 overflow-auto print:overflow-visible"><LabReport report={r.coment} /></div>
                {r.anam && <p className="whitespace-pre-wrap">{tv("anamnesis")} — {r.anam}</p>}
                {r.dani && <p className="whitespace-pre-wrap">{tv("prescription")} — {r.dani}</p>}
              </PrintableDocument>
              <Button onClick={() => window.print()}>{pages("print")}</Button>
            </Modal>}
          </>}
          {access.procedures&&<div className="flex flex-wrap gap-2">
            <Button small variant="secondary" onClick={onEdit}>{t("edit")}</Button>
            {!paid && <ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={onDelete}>{t("delete")}</ConfirmButton>}
          </div>}
          <RecordFiles petId={petId} procId={r.id} />
        </div>
      )}
    </div>
  );
}

export function PetFiles({ petId }: { petId: string }) {
  const t = useTranslations("features");
  const locale = useLocale();
  const [page, setPage] = useState(1);
  const [failure, setFailure] = useState("");
  const { data, isLoading, error } = usePetFiles(petId, page);
  if (isLoading) return <p className="text-sm text-foreground-muted">{t("loading")}</p>;
  if (error) return <Notice>{error.message}</Notice>;
  if (!data?.data.length) return <Empty>{t("none")}</Empty>;

  return (
    <div className="space-y-3">
      {failure && <Notice>{failure}</Notice>}
      <ul className="divide-y divide-gray-100">
        {data.data.map(file => (
          <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <button type="button" className="min-w-0 cursor-pointer text-left font-semibold text-primary hover:underline [overflow-wrap:anywhere]"
              onClick={async () => {
                setFailure("");
                try {
                  await openDocument(`/pets/${petId}/procedures/${file.procedureId}/files/${file.id}`, t("openDocumentError"));
                } catch (e) {
                  setFailure(e instanceof Error ? e.message : t("error"));
                }
              }}>
              {file.fileName}
            </button>
            <span className="text-foreground-muted">{file.date} · {localizeProcedureType(file.tpname, locale)}</span>
          </li>
        ))}
      </ul>
      {data.totalPages > 1 && <Pagination page={page} totalPages={data.totalPages} onPageChange={setPage} />}
    </div>
  );
}

function RecordFiles({ petId, procId }: { petId: string; procId: number }) {
  const t = useTranslations("features");
  const refreshPet=useInvalidatePet();
  const canEdit=usePermissions().procedures;
  const { data: files, refetch } = useProcedureFiles(petId, procId);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const base = `/pets/${petId}/procedures/${procId}/files`;

  const upload = async (file: File) => {
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      await apiRequest("POST", base, fd);
      await refetch(); refreshPet(petId);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const openFile = async (id: number) => {
    try {
      await openDocument(`${base}/${id}`, t("openDocumentError"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    }
  };

  const remove = async (id: number) => {
    try {
      await apiRequest("DELETE", `${base}/${id}`);
      await refetch(); refreshPet(petId);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    }
  };

  return (
    <div className="rounded-lg bg-gray-50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold text-primary-dark">{t("files")}</span>
        <label hidden={!canEdit} className="cursor-pointer text-xs font-semibold text-primary">
          {busy ? t("uploading") : t("upload")}
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,image/*"
            className="hidden"
            disabled={busy}
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
      </div>
      {err && <Notice>{err}</Notice>}
      {files && files.length > 0 ? (
        <ul className="space-y-1">
          {files.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-2 text-xs">
              <button onClick={() => openFile(f.id)} className="truncate text-left text-primary underline cursor-pointer">{f.fileName}</button>
              {canEdit&&<ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={() => remove(f.id)}>{t("delete")}</ConfirmButton>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-foreground-muted/50">{t("noFiles")} · {t("fileHint")}</p>
      )}
    </div>
  );
}

function EditRecordModal({
  record, form, staff, onClose, onSaved,
}: {
  record: ProcedureRow;
  form: ProcedureForm | undefined;
  staff: { id: number; first_name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("features");
  const tv = useTranslations("visit");
  const ts = useTranslations("stock");
  const [values, setValues] = useState<Record<string, string>>(() => recordValues(record));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const paid = record.phone === "1";
  const currency = useRegister(record.uuid).data?.enabled ? "₽" : "₾";
  const { data: stock } = useProducts();
  const used = record.used?.find((u) => u.source === "clinical");
  const [productId, setProductId] = useState(used?.productId);
  const pickable = !!CATEGORY_BY_TP[record.tp] && !!(stock?.length || used);
  const change = (next: Record<string, string>) => {
    if (productId && namedProduct(form, next) !== namedProduct(form, values)) {
      // Another name: it is the warehouse product called that, or none.
      const named = productByName(stock, namedProduct(form, next));
      setProductId(named?.id);
      next = named ? productValues(form, named, next) : { ...next, ser: "", expiry: "" };
    }
    setValues(next);
  };
  // The visit's notes are edited for the whole day (DayNotesModal).
  const hidden = ["price", "chip", ...VISIT_NOTES.map((n) => n.column)];
  // A required field left empty on an old record does not block editing
  // the rest of it; a filled one cannot be cleared.
  const missing = missingFields(values, form, hidden).filter((f) => (recordValues(record)[f.column] ?? "").trim());
  const badPrice = values.price?.trim() && !PRICE_RE.test(values.price.trim());
  const issue = detailIssue(values, values.date);

  // Only the columns the form knows plus the shared ones are sent.
  const editable = useMemo(() => {
    const cols = new Set(["date", "date2", "price", "vetname", "coment"]);
    for (const f of form?.fields ?? []) {
      cols.add(f.column);
      if (f.kind === "quantity") cols.add("unit");
    }
    cols.delete("chip"); // the chip number lives in coment on saved records
    for (const n of VISIT_NOTES) cols.delete(n.column);
    return [...cols];
  }, [form]);

  const save = async () => {
    setSaving(true);
    setErr(null);
    const body: Record<string, string | number> = {};
    for (const c of editable) if ((values[c] ?? "") !== ((record as unknown as Record<string, string>)[c] ?? "")) body[c] = values[c] ?? "";
    // Amount and unit are saved together, or the stored unit would be
    // left without its amount.
    if ("quantity" in body || "unit" in body) {
      body.quantity = values.quantity ?? "";
      body.unit = values.unit ?? "";
    }
    if (productId !== used?.productId) Object.assign(body, { productId: productId ?? 0, quantity: values.quantity ?? "", unit: values.unit ?? "" });
    try {
      if (Object.keys(body).length > 0) await apiRequest("PUT", `/procedures/${record.id}`, body);
      onSaved();
    } catch (e) {
      setErr(stockErrorText(e, ts, t("error")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open title={`${t("editRecord")} — ${record.tpname}`} onClose={onClose} wide>
      <div className="space-y-4">
        {err && <Notice>{err}</Notice>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label={t("date")}>
            <input type="date" className={inputClass} value={values.date ?? ""} onChange={(e) => setValues({ ...values, date: e.target.value })} />
          </Field>
          <Field label={t("price")}>
            <input className={`${inputClass} ${badPrice ? "border-red-400" : ""}`} value={values.price ?? ""} disabled={paid || !!record.lines?.length} onChange={(e) => setValues({ ...values, price: e.target.value })} />
          </Field>
          <Field label={t("vet")}>
            <select className={inputClass} disabled={paid} value={values.vetname ?? ""} onChange={(e) => setValues({ ...values, vetname: e.target.value })}>
              {!staff.some((s) => String(s.id) === values.vetname) && <option value={values.vetname ?? ""}>{values.vetname || "—"}</option>}
              {staff.map((s) => <option key={s.id} value={String(s.id)}>{s.first_name}</option>)}
            </select>
          </Field>
        </div>
        {paid && <p className="text-xs text-foreground-muted/60">{t("paidLocked")}</p>}
        {pickable && (
          <StockPicker products={stock} category={CATEGORY_BY_TP[record.tp]} currency={currency} disabled={saving} label={ts("fromStock")}
            selected={productId ? stock?.find((p) => p.id === productId) ?? used : undefined}
            onPick={(p) => { setProductId(p.id); setValues(productValues(form, p, values)); }}
            onClear={() => { setProductId(undefined); setValues(withoutProduct(form, values)); }} />
        )}
        <ProcedureFieldInputs
          form={form}
          values={values}
          onChange={(col, v) => change(withDependents(form, { ...values, [col]: v }, col))}
          skip={hidden}
          baseDate={values.date}
          unitLocked={!!productId}
        />
        {missing.length > 0 && <p className="text-xs text-red-600">{tv("requiredMissing")}</p>}
        {issue && issue !== "expiredDrug" && <p className="text-xs text-red-600">{tv(issue)}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={saving || missing.length > 0 || !!badPrice || !!issue}>{saving ? t("saving") : t("save")}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Edits the visit's notes once and saves them on each of the day's procedures. */
function DayNotesModal({ species, day, onClose, onSaved }: { species: string; day: DayGroup; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("features");
  const tv = useTranslations("visit");
  const first = recordValues(day.records[0]);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(VISIT_NOTES.map((n) => [n.column, day.shared[n.column] ?? first[n.column] ?? ""])),
  );
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      for (const r of day.records) {
        const current = recordValues(r);
        const body: Record<string, string> = {};
        for (const n of VISIT_NOTES) if ((current[n.column] ?? "") !== values[n.column]) body[n.column] = values[n.column];
        if (Object.keys(body).length > 0) await apiRequest("PUT", `/procedures/${r.id}`, body);
      }
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open title={`${t("visitNotes")} — ${day.date}`} onClose={onClose}>
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        {VISIT_NOTES.map((n) => (
          <div key={n.column}>
            <NoteHeading species={species} column={n.column} label={tv(n.label)}
              append={text => setValues(p => ({ ...p, [n.column]: [p[n.column], text].filter(Boolean).join("\n") }))} />
            <textarea aria-label={tv(n.label)}
              rows={2}
              className={inputClass}
              value={values[n.column]}
              onChange={(e) => setValues({ ...values, [n.column]: e.target.value })}
            />
          </div>
        ))}
        <p className="text-xs text-foreground-muted/60">{t("visitNotesHint", { count: day.records.length })}</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={saving}>{saving ? t("saving") : t("save")}</Button>
        </div>
      </div>
    </Modal>
  );
}

export function PayUnpaidModal({
  petId, items, locale, onClose, onPaid, initialProcedure,
}: {
  petId: string;
  items: ProcedureRow[];
  initialProcedure?: number;
  locale: string;
  onClose: () => void;
  onPaid: () => void;
}) {
  const t = useTranslations("features");
  const register = useRegister(petId);
  const [selected, setSelected] = useState<Set<number>>(() => {
    const visit = items.find(i => i.id === initialProcedure)?.visitKey;
    return new Set(items.filter(i => !initialProcedure || i.id === initialProcedure || (visit && i.visitKey === visit)).map(i => i.id));
  });
  const sum = totalPrice(items.filter((i) => selected.has(i.id)));
  const [amount, setAmount] = useState(String(sum));
  const [paymentKey] = useState(() => crypto.randomUUID());
  const [method, setMethod] = useState<"cash" | "card">("cash");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggle = (id: number) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
    setAmount(String(totalPrice(items.filter((i) => next.has(i.id)))));
  };

  const pay = async () => {
    if (Number(amount) !== Number(sum) &&
        !window.confirm(t("confirmSettlement", { billed: String(sum), paid: amount.trim() }))) return;
    setBusy(true);
    setErr(null);
    try {
      await apiRequest("POST", "/payments/record", {
        uuid: petId, date: todayGeorgia(), method, amount: amount.trim(), procedure_ids: [...selected],
      }, { "Idempotency-Key": paymentKey });
      onPaid();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={t("takePayment")} onClose={onClose}>
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        {register.isLoading && <p>{t("loading")}</p>}
        {register.isError && <Notice>{register.error.message}</Notice>}
        {register.data?.enabled ? (
          <FiscalCheckout key={[...selected].join("-")} petId={petId} items={items} selected={selected} onToggle={toggle} onDone={onPaid} />
        ) : register.data && !register.isError && (
          <>
            <ul className="space-y-1">
              {items.map((i) => (
                <li key={i.id}>
                  <label className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-50">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={selected.has(i.id)} onChange={() => toggle(i.id)} />
                      {localizeProcedureType(i.tpname, locale)} <span className="text-xs text-foreground-muted/60">{i.date}</span>
                    </span>
                    <span className="font-semibold">{i.price || 0} ₾</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("amount")}>
                <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              <Field label={t("method")}>
                <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value as "cash" | "card")}>
                  <option value="cash">{t("cash")}</option>
                  <option value="card">{t("card")}</option>
                </select>
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
              <Button onClick={pay} disabled={busy || selected.size === 0 || !PRICE_RE.test(amount.trim())}>
                {busy ? t("saving") : `${t("takePayment")} ${amount} ₾`}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
