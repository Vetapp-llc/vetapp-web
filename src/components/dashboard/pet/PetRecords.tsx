"use client";
import {useSearchParams} from "next/navigation";
import { openDocument } from "@/lib/utils/openDocument";
import { PrintableDocument } from "@/components/ui/printable-document";
import { LabReport } from "./LabReport";
import { NoteHeading } from "../views/TemplatesView";
import { CheckoutAlert } from "@/components/dashboard/Operations";
import { FILE_ACCEPT, LockButton, fileAllowed, uploadFiles } from "../VisitExtras";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { ApiError, apiRequest, todayGeorgia } from "@/lib/api/request";
import { localizeProcedureType } from "@/lib/utils/localize";
import { useProcedureForms, type ProcedureForm } from "@/lib/hooks/useProcedureData";
import {
  usePetFiles, usePetProcedures, useUnpaidProcedures, useProcedureFiles, usePermissions,useProducts,useStaff, useInvalidatePet, type ProcedureRow,
} from "@/lib/hooks/useClinicFeatures";
import { CATEGORY_BY_TP, productByName, productName as namedProduct, productValues, stockErrorText, withoutProduct } from "@/lib/utils/stock";
import { StockPicker, useQuantityText } from "../StockPicker";
import { FiscalCheckout, FiscalSlip, useRegister } from "../FiscalCheckout";
import { Pagination } from "../Pagination";
import { AutoTextarea, Button, ConfirmButton, Empty, Field, Modal, Notice, RowActions, PaidBadge, inputClass } from "@/components/ui/kit";
import { ProcedureFieldInputs, RESULT_POSITIVE, detailIssue, fieldLabel, markKind, markLabel, MARK_CHIP, missingFields, quantityText, withDependents } from "../ProcedureFieldInputs";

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

/** A refused stale edit in the reader's language; other errors as they came. */
function noteErrorText(e: unknown, tv: VisitText, fallback: string): string {
  return e instanceof ApiError && e.code === "note_changed" ? tv("noteChanged") : e instanceof Error ? e.message : fallback;
}

type VisitText = ReturnType<typeof useTranslations<"visit">>;

/** The record's name: a neutering by the animal's sex, a mark by its kind. */
function recordTitle(r: ProcedureRow, neuteringLabel: string, locale: string, tv: VisitText): string {
  if (r.tp === 110) return neuteringLabel;
  if (r.tp === 115 && markKind(r.vac) !== MARK_CHIP) return markLabel(r.vac, tv);
  return localizeProcedureType(r.tpname, locale);
}

/** The product a vaccination / dehelminization / ectoparasite row holds, for the history line. */
function productName(r: ProcedureRow): string {
  const pick = (list: string, text: string) => (list === "სხვა" ? text : list || text);
  if (r.tp === 115) return r.coment;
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
  { column: "dani", label: "recommendations" },
  { column: "research", label: "research" },
  // The clinic's private note of visits recorded before the prescription took its place.
  { column: "koment", label: "vetNotes" },
] as const;

interface DayGroup {
  date: string;
  records: ProcedureRow[];
  /** Notes every procedure of the visit shares, shown once for the visit. */
  shared: Record<string, string>;
  /** Notes that differ between the procedures: edited on each of them. */
  mixed: string[];
  /** The owner sees the research note. */
  researchOpen: boolean;
}

// Records come newest first. The procedures saved together are one visit;
// older ones, saved without a visit, are grouped by their day.
function groupByDay(records: ProcedureRow[]): DayGroup[] {
  const groups: DayGroup[] = [];
  const byKey = new Map<string, DayGroup>();
  for (const r of records) {
    const key = `${r.date}|${r.visitKey ?? ""}`;
    const group = byKey.get(key) ?? { date: r.date, records: [], shared: {}, mixed: [], researchOpen: false };
    if (!group.records.length) {
      byKey.set(key, group);
      groups.push(group);
    }
    group.records.push(r);
  }
  for (const g of groups) {
    for (const { column } of VISIT_NOTES) {
      const first = (recordValues(g.records[0])[column] ?? "").trim();
      if (first && g.records.every((r) => (recordValues(r)[column] ?? "").trim() === first)) g.shared[column] = first;
      else if (g.records.some((r) => (recordValues(r)[column] ?? "").trim())) g.mixed.push(column);
    }
    g.researchOpen = !!g.shared.research && g.records.some((r) => r.researchOpen);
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
  const tp = useTranslations("pages");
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

  const [locking, setLocking] = useState(false);
  const toggleLock = async (day: DayGroup) => {
    setActionError(null);
    setLocking(true);
    try {
      await apiRequest("PUT", `/procedures/${day.records[0].id}/notes`, { researchOpen: !day.researchOpen, before: { research: day.shared.research ?? "" } });
    } catch (e) {
      setActionError(noteErrorText(e, tv, t("error")));
    } finally {
      setLocking(false);
      invalidate(petId);
    }
  };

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
            <CheckoutAlert pet={petId} />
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
                  <span className="text-sm font-bold text-primary-dark">
                    {!filter && <span className="mr-1.5 text-primary">{tp("visitTitle")}</span>}{day.date}
                    <VisitVitals records={day.records} />
                  </span>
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
                          <dd className="min-w-0 whitespace-pre-line font-medium text-primary-dark [overflow-wrap:anywhere]">
                            {day.shared[n.column]}
                            {n.column === "research" && <span className="ml-2 inline-block align-middle"><LockButton open={day.researchOpen} disabled={!access.procedures || locking} onToggle={() => void toggleLock(day)} /></span>}
                          </dd>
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
                      title={recordTitle(r, neuteringLabel, locale, tv)}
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
          own={days.find((d) => d.records.some((r) => r.id === editing.id))?.mixed ?? []}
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

/** The weight and temperature measured on the visit. */
function VisitVitals({ records }: { records: ProcedureRow[] }) {
  const t = useTranslations("pages");
  const weight = records.find((r) => r.weight)?.weight;
  const temperature = records.find((r) => r.temperature)?.temperature;
  if (!weight && !temperature) return null;
  return <span className="ml-2 font-medium text-foreground-muted">{[weight && `${weight} ${t("kg")}`, temperature && `${temperature} °C`].filter(Boolean).join(" · ")}</span>;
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
  currency, record: r, clinician, joint, title, focused, initiallyOpen, petId, form, vetName, hidden, onEdit, onDelete, readOnly = false,
}: {
  readOnly?: boolean;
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
  // Notes this kind of record has no field for, when the visit does not show them.
  const notes = VISIT_NOTES.filter((n) => !hidden.includes(n.column) && !form?.fields.some((f) => f.column === n.column) && (values[n.column] ?? "").trim());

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
                  <dt className="text-foreground-muted/70">{f.group ? `${f.group} — ` : ""}{fieldLabel(f, tv, values)}</dt>
                  <dd className={`text-right font-medium ${f.kind === "result" && values[f.column] === RESULT_POSITIVE ? "text-red-600" : "text-primary-dark"}`}>
                    {f.kind === "result"
                      ? (values[f.column] === RESULT_POSITIVE ? tv("positive") : tv("negative"))
                      : f.kind === "quantity" ? quantityText(values, tv) : r.tp === 115 && f.column === "vac" ? markLabel(values.vac, tv) : r.tp === 116 && f.column === "coment" ? values[f.column].split("\n").map((line,i)=><span key={i} className={/[↑↓]/.test(line) ? "block text-red-600" : "block"}>{line}</span>) : values[f.column]}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {notes.map((n) => <p key={n.column} className="whitespace-pre-line"><span className="text-foreground-muted/70">{tv(n.label)}:</span> <span className="font-medium text-primary-dark">{values[n.column]}</span>{n.column === "research" && <span className="text-xs text-foreground-muted"> · {tv(r.researchOpen ? "ownerSees" : "ownerHidden")}</span>}</p>)}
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
          {access.procedures&&!readOnly&&<div className="flex flex-wrap gap-2">
            <Button small variant="secondary" onClick={onEdit}>{t("edit")}</Button>
            {!paid && <ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={onDelete}>{t("delete")}</ConfirmButton>}
          </div>}
          <RecordFiles petId={petId} procId={r.id} />
        </div>
      )}
    </div>
  );
}

/** Every file of the patient: attached here, or to any of its procedures. */
export function PetFiles({ petId, ownerId, species, neuteringLabel }: { petId: string; ownerId?: string; species: string; neuteringLabel: string }) {
  const t = useTranslations("features");
  const tp = useTranslations("pages");
  const locale = useLocale();
  const refreshPet = useInvalidatePet();
  const canEdit = usePermissions().procedures;
  const [page, setPage] = useState(1);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [record, setRecord] = useState<ProcedureRow>();
  const { data, isLoading, error } = usePetFiles(petId, page);

  const attach = async (chosen: File[]) => {
    setBusy(true);
    const failed = await uploadFiles(petId, null, chosen.filter(fileAllowed), ownerId);
    setFailure(!chosen.every(fileAllowed) ? tp("badFile") : failed.length ? tp("fileFailed", { names: failed.map((f) => f.name).join(", ") }) : "");
    refreshPet(petId);
    setPage(1);
    setBusy(false);
  };
  const run = async (act: () => Promise<unknown>) => {
    setFailure("");
    try {
      await act();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : t("error"));
    }
  };

  return (
    <div className="space-y-3">
      {canEdit && (
        <label className={`inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white transition-colors focus-within:ring-2 focus-within:ring-primary/40 ${busy ? "opacity-60" : "cursor-pointer hover:bg-primary/90"}`}>
          + {busy ? t("uploading") : tp("attachFiles")}
          <input type="file" multiple className="sr-only" accept={FILE_ACCEPT} disabled={busy}
            onChange={(e) => { if (e.target.files?.length) void attach([...e.target.files]); e.target.value = ""; }} />
        </label>
      )}
      <p className="text-xs text-foreground-muted">{t("fileHint")}</p>
      {(failure || error) && <Notice>{failure || error?.message}</Notice>}
      {isLoading ? <p className="text-sm text-foreground-muted">{t("loading")}</p> : !data?.data.length ? <Empty>{t("noFiles")}</Empty> : (
        <ul className="divide-y divide-gray-100">
          {data.data.map(file => (
            <li key={file.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
              <button type="button" className="min-w-0 cursor-pointer text-left font-semibold text-primary hover:underline [overflow-wrap:anywhere]"
                onClick={() => void run(() => openDocument(`/pets/${petId}/${file.procedureId ? `procedures/${file.procedureId}/` : ""}files/${file.id}`, t("openDocumentError")))}>
                {file.fileName}
              </button>
              <span className="text-foreground-muted">{file.date} · {file.procedureId ? localizeProcedureType(file.tpname, locale) : tp("patientFile")}</span>
              <RowActions>
                {!!file.procedureId && <Button small variant="secondary" onClick={() => void run(async () => setRecord(await apiRequest<ProcedureRow>("GET", `/procedures/${file.procedureId}`)))}>{tp("viewRecord")}</Button>}
                {canEdit && !file.procedureId && <ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={() => void run(async () => { await apiRequest("DELETE", `/pets/${petId}/files/${file.id}`); refreshPet(petId); })}>{t("delete")}</ConfirmButton>}
              </RowActions>
            </li>
          ))}
        </ul>
      )}
      {data && data.totalPages > 1 && <Pagination page={page} totalPages={data.totalPages} onPageChange={setPage} />}
      {record && <RecordView record={record} petId={petId} species={species} neuteringLabel={neuteringLabel} onClose={() => setRecord(undefined)} />}
    </div>
  );
}

/** One record, read only, with its files. */
function RecordView({ record, petId, species, neuteringLabel, onClose }: { record: ProcedureRow; petId: string; species: string; neuteringLabel: string; onClose: () => void }) {
  const tv = useTranslations("visit");
  const locale = useLocale();
  const { data: forms } = useProcedureForms(species);
  const { data: staff } = useStaff();
  const currency = useRegister(petId).data?.enabled ? "₽" : "₾";
  const vet = (id: string) => staff?.find((s) => String(s.id) === id)?.first_name ?? "";
  const title = recordTitle(record, neuteringLabel, locale, tv);
  return (
    <Modal open wide title={`${title} — ${record.date}`} onClose={onClose}>
      <RecordItem readOnly currency={currency} title={title} focused={false} initiallyOpen record={record} petId={petId}
        form={formFor(forms, record.tp)} clinician={vet(record.vetname)} vetName={vet(record.vetname)}
        joint={record.jointVet ? vet(record.jointVet) || record.jointVet : ""} hidden={[]} onEdit={() => {}} onDelete={() => {}} />
    </Modal>
  );
}

export function RecordFiles({ petId, procId }: { petId: string; procId: number }) {
  const t = useTranslations("features");
  const tp = useTranslations("pages");
  const refreshPet=useInvalidatePet();
  const canEdit=usePermissions().procedures;
  const { data: files, refetch } = useProcedureFiles(petId, procId);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const base = `/pets/${petId}/procedures/${procId}/files`;

  const upload = async (chosen: File[]) => {
    setBusy(true);
    const failed = await uploadFiles(petId, procId, chosen.filter(fileAllowed));
    setErr(!chosen.every(fileAllowed) ? tp("badFile") : failed.length ? tp("fileFailed", { names: failed.map((f) => f.name).join(", ") }) : null);
    await refetch();
    refreshPet(petId);
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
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
            multiple
            accept={FILE_ACCEPT}
            className="hidden"
            disabled={busy}
            onChange={(e) => e.target.files?.length && void upload([...e.target.files])}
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
  record, form, staff, own, onClose, onSaved,
}: {
  /** Notes that are this record's own, not the whole visit's. */
  own: string[];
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
  const { data: stock } = useProducts("procedures");
  const used = record.used?.find((u) => u.source === "clinical");
  const [productId, setProductId] = useState(used?.productId);
  const pickable = !!CATEGORY_BY_TP[record.tp] && !!(stock?.length || used);
  const change = (next: Record<string, string>) => {
    if (productId && namedProduct(form, next) !== namedProduct(form, values)) {
      // Another name: it is the warehouse product called that, or none.
      const named = productByName(stock, namedProduct(form, next), next.unit, CATEGORY_BY_TP[record.tp]);
      setProductId(named?.id);
      next = named ? productValues(form, named, next) : { ...next, ser: "", expiry: "" };
    }
    setValues(next);
  };
  // The visit's notes are edited for the whole day (DayNotesModal).
  const ownNotes = VISIT_NOTES.filter((n) => own.includes(n.column));
  const [open, setOpen] = useState(!!record.researchOpen);
  const hidden: string[] = ["price", "chip", ...VISIT_NOTES.map((n) => n.column)];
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
    const body: Record<string, string | number | boolean> = {};
    for (const n of ownNotes) if ((values[n.column] ?? "") !== (recordValues(record)[n.column] ?? "")) body[n.column] = values[n.column] ?? "";
    if (open !== !!record.researchOpen) body.researchOpen = open;
    if ("research" in body || "researchOpen" in body) body.researchSeen = record.research ?? "";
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
      setErr(e instanceof ApiError && e.code === "note_changed" ? tv("noteChanged") : stockErrorText(e, ts, t("error")));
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
        {ownNotes.map((n) => (
          <div key={n.column}>
            <div className="flex min-h-8 items-center justify-between gap-2 text-sm font-semibold text-primary-dark">
              {tv(n.label)}
              {n.column === "research" && <LockButton open={open} onToggle={() => setOpen(!open)} />}
            </div>
            <AutoTextarea rows={2} aria-label={tv(n.label)} value={values[n.column] ?? ""} onChange={(e) => setValues({ ...values, [n.column]: e.target.value })} />
          </div>
        ))}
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

/** Edits the visit's notes once and saves them on each of its procedures. */
function DayNotesModal({ species, day, onClose, onSaved }: { species: string; day: DayGroup; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("features");
  const tv = useTranslations("visit");
  // Notes that differ between the procedures are edited on each of them.
  const notes = VISIT_NOTES.filter((n) => day.shared[n.column] || (n.column !== "koment" && !day.mixed.includes(n.column)));
  const [initial] = useState<Record<string, string>>(() => {
    const first = recordValues(day.records[0]);
    return Object.fromEntries(notes.map((n) => [n.column, first[n.column] ?? ""]));
  });
  const [values, setValues] = useState(initial);
  const [open, setOpen] = useState(day.researchOpen);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setErr(null);
    const body: Record<string, string | boolean> = {};
    for (const n of notes) if (values[n.column] !== initial[n.column]) body[n.column] = values[n.column];
    if (open !== day.researchOpen) body.researchOpen = open;
    // What was on screen: the server refuses if someone changed it since.
    const before = Object.fromEntries(notes.filter((n) => n.column in body || (n.column === "research" && "researchOpen" in body)).map((n) => [n.column, initial[n.column]]));
    try {
      if (Object.keys(body).length > 0) await apiRequest("PUT", `/procedures/${day.records[0].id}/notes`, { ...body, before });
      onSaved();
    } catch (e) {
      setErr(noteErrorText(e, tv, t("error")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open title={`${t("visitNotes")} — ${day.date}`} onClose={onClose}>
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        {notes.map((n) => (
          <div key={n.column}>
            {n.column === "koment" || n.column === "research" ? (
              <div className="flex min-h-8 items-center justify-between gap-2 text-sm font-semibold text-primary-dark">
                {tv(n.label)}
                {n.column === "research" && <LockButton open={open} onToggle={() => setOpen(!open)} />}
              </div>
            ) : (
              <NoteHeading species={species} column={n.column} label={tv(n.label)}
                append={text => setValues(p => ({ ...p, [n.column]: [p[n.column], text].filter(Boolean).join("\n") }))} />
            )}
            <AutoTextarea aria-label={tv(n.label)}
              rows={2}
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
