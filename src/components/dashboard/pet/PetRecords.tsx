"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { localizeProcedureType } from "@/lib/utils/localize";
import { useProcedureForms, type ProcedureForm } from "@/lib/hooks/useProcedureData";
import {
  usePetFiles, usePetProcedures, useUnpaidProcedures, useProcedureFiles, useStaff, useInvalidatePet, type ProcedureRow,
} from "@/lib/hooks/useClinicFeatures";
import { FiscalCheckout, FiscalSlip, useRegister } from "../FiscalCheckout";
import { Pagination } from "../Pagination";
import { Button, ConfirmButton, Empty, Field, Modal, Notice, PaidBadge, inputClass } from "@/components/ui/kit";
import { ProcedureFieldInputs, RESULT_POSITIVE, fieldLabel, missingFields, withDependents } from "../ProcedureFieldInputs";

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
    if (last && last.date === r.date) last.records.push(r);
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

export function PetRecords({ petId, species, focus, filter, neuteringLabel }: { filter?: number | "lab"; petId: string; species: string; focus?: ProcedureRow; neuteringLabel: string }) {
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
  const [editing, setEditing] = useState<ProcedureRow | null>(null);
  const [editingDay, setEditingDay] = useState<DayGroup | null>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean | null>(null);
  const [paying, setPaying] = useState(false);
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
            <b>{t("unpaidItems")}:</b> {unpaidData?.total ?? unpaid.length} · {unpaid.reduce((s, r) => s + (parseFloat(r.price) || 0), 0)} {currency}
            {(unpaidData?.total ?? 0) > unpaid.length && <span className="ml-1 text-xs">({unpaid.length} / {unpaidData?.total})</span>}
          </div>
          <Button small disabled={!register.data || register.isError} onClick={() => setPaying(true)}>{t("takePayment")}</Button>
        </div>
      )}

      {records.length === 0 ? (
        <Empty>{t("none")}</Empty>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-foreground-muted/50">{data?.total ?? records.length}</p>
          {days.map((day) => {
            const sum = day.records.reduce((s, r) => s + (parseFloat(r.price) || 0), 0);
            const vets = [...new Set(day.records.map((r) => vetName(r.vetname)).filter(Boolean))];
            return (
              <section key={`${day.date}-${day.records[0].id}`} className="overflow-hidden rounded-xl border border-gray-100 bg-white">
                <header className="flex flex-wrap items-baseline justify-between gap-2 bg-gray-50/80 px-4 py-2.5">
                  <span className="text-sm font-bold text-primary-dark">{day.date}</span>
                  <span className="text-xs text-foreground-muted/60">
                    {[vets.join(", "), t("procedureCount", { count: day.records.length }), `${sum} ${currency}`].filter(Boolean).join(" · ")}
                  </span>
                </header>
                <div className="border-b border-gray-100 px-4 py-3">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-foreground-muted/60">{t("visitNotes")}</p>
                    <button onClick={() => setEditingDay(day)} className="text-xs font-semibold text-primary hover:underline cursor-pointer">{t("edit")}</button>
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
                </div>
                <div className="divide-y divide-gray-100">
                  {day.records.map((r) => (
                    <RecordItem
                      key={r.id}
                      currency={currency}
                      title={r.tp === 110 ? neuteringLabel : localizeProcedureType(r.tpname, locale)}
                      focused={focus?.id === r.id}
                      record={r}
                      petId={petId}
                      form={formFor(forms, r.tp)}
                      vetName={vets.length > 1 ? vetName(r.vetname) : ""}
                      hidden={Object.keys(day.shared)}
                      onEdit={() => setEditing(r)}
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
        <DayNotesModal
          day={editingDay}
          onClose={() => setEditingDay(null)}
          onSaved={() => { setEditingDay(null); invalidate(petId); }}
        />
      )}
      {paying && (
        <PayUnpaidModal
          petId={petId}
          items={unpaid}
          locale={locale}
          onClose={() => { setPaying(false); invalidate(petId); }}
          onPaid={() => { setPaying(false); invalidate(petId); }}
        />
      )}
      <p className="sr-only">{tv("price")}</p>
    </div>
  );
}

function RecordItem({
  currency, record: r, title, focused, petId, form, vetName, hidden, onEdit, onDelete,
}: {
  currency: string;
  title: string;
  focused: boolean;
  record: ProcedureRow;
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
  const [open, setOpen] = useState(focused);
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
            {r.tp !== 110 && r.vac && <span className="truncate text-xs text-foreground-muted/60">{r.vac}</span>}
            {r.company === "RUB-refunded"
              ? <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700">{tf("reversed")}</span>
              : <PaidBadge paid={paid} paidLabel={t("paid")} unpaidLabel={t("unpaid")} />}
          </div>
          <p className="mt-0.5 text-xs text-foreground-muted/60">
            {[vetName, r.price ? `${r.price} ${currency}` : "", r.date2 && /^\d{4}-/.test(r.date2) ? `${t("nextDue")}: ${r.date2}` : ""]
              .filter(Boolean).join(" · ")}
          </p>
        </div>
        <span className={`text-foreground-muted/40 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>

      {open && (
        <div className="space-y-3 border-t border-gray-50 px-4 py-3 text-sm">
          {shown.length > 0 ? (
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
              {shown.map((f) => (
                <div key={f.column} className="flex justify-between gap-2 border-b border-gray-50 py-1">
                  <dt className="text-foreground-muted/70">{f.group ? `${f.group} — ` : ""}{fieldLabel(f, tv)}</dt>
                  <dd className={`text-right font-medium ${f.kind === "result" && values[f.column] === RESULT_POSITIVE ? "text-red-600" : "text-primary-dark"}`}>
                    {f.kind === "result" ? (values[f.column] === RESULT_POSITIVE ? tv("positive") : tv("negative")) : values[f.column]}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {r.name && <p className="text-xs text-foreground-muted/50">{t("editLog")}: {r.name}</p>}
          <div className="flex flex-wrap gap-2">
            <Button small variant="secondary" onClick={onEdit}>{t("edit")}</Button>
            {!paid && <ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={onDelete}>{t("delete")}</ConfirmButton>}
          </div>
          <RecordFiles petId={petId} procId={r.id} />
        </div>
      )}
    </div>
  );
}

async function downloadFile(base: string, id: number) {
  const res = await apiRequest<{ url: string }>("GET", `${base}/${id}`);
  window.open(res.url, "_blank", "noopener");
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
                  await downloadFile(`/pets/${petId}/procedures/${file.procedureId}/files`, file.id);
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
      await refetch();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const openFile = async (id: number) => {
    try {
      await downloadFile(base, id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    }
  };

  const remove = async (id: number) => {
    try {
      await apiRequest("DELETE", `${base}/${id}`);
      await refetch();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    }
  };

  return (
    <div className="rounded-lg bg-gray-50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold text-primary-dark">{t("files")}</span>
        <label className="cursor-pointer text-xs font-semibold text-primary">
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
              <ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={() => remove(f.id)}>{t("delete")}</ConfirmButton>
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
  const [values, setValues] = useState<Record<string, string>>(() => recordValues(record));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const paid = record.phone === "1";
  // The visit's notes are edited for the whole day (DayNotesModal).
  const hidden = ["price", "chip", ...VISIT_NOTES.map((n) => n.column)];
  const missing = missingFields(values, form, hidden);
  const badPrice = values.price?.trim() && !PRICE_RE.test(values.price.trim());

  // Only the columns the form knows plus the shared ones are sent.
  const editable = useMemo(() => {
    const cols = new Set(["date", "date2", "price", "vetname", "coment"]);
    for (const f of form?.fields ?? []) cols.add(f.column);
    cols.delete("chip"); // the chip number lives in coment on saved records
    for (const n of VISIT_NOTES) cols.delete(n.column);
    return [...cols];
  }, [form]);

  const save = async () => {
    setSaving(true);
    setErr(null);
    const body: Record<string, string> = {};
    for (const c of editable) if ((values[c] ?? "") !== ((record as unknown as Record<string, string>)[c] ?? "")) body[c] = values[c] ?? "";
    try {
      if (Object.keys(body).length > 0) await apiRequest("PUT", `/procedures/${record.id}`, body);
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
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
            <input className={`${inputClass} ${badPrice ? "border-red-400" : ""}`} value={values.price ?? ""} disabled={paid} onChange={(e) => setValues({ ...values, price: e.target.value })} />
          </Field>
          <Field label={t("vet")}>
            <select className={inputClass} value={values.vetname ?? ""} onChange={(e) => setValues({ ...values, vetname: e.target.value })}>
              {!staff.some((s) => String(s.id) === values.vetname) && <option value={values.vetname ?? ""}>{values.vetname || "—"}</option>}
              {staff.map((s) => <option key={s.id} value={String(s.id)}>{s.first_name}</option>)}
            </select>
          </Field>
        </div>
        {paid && <p className="text-xs text-foreground-muted/60">{t("paidLocked")}</p>}
        <ProcedureFieldInputs
          form={form}
          values={values}
          onChange={(col, v) => setValues(withDependents(form, { ...values, [col]: v }, col))}
          skip={hidden}
        />
        {missing.length > 0 && <p className="text-xs text-red-600">{tv("requiredMissing")}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={saving || missing.length > 0 || !!badPrice}>{saving ? t("saving") : t("save")}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Edits the visit's notes once and saves them on each of the day's procedures. */
function DayNotesModal({ day, onClose, onSaved }: { day: DayGroup; onClose: () => void; onSaved: () => void }) {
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
          <Field key={n.column} label={tv(n.label)}>
            <textarea
              rows={2}
              className={inputClass}
              value={values[n.column]}
              onChange={(e) => setValues({ ...values, [n.column]: e.target.value })}
            />
          </Field>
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

function PayUnpaidModal({
  petId, items, locale, onClose, onPaid,
}: {
  petId: string;
  items: ProcedureRow[];
  locale: string;
  onClose: () => void;
  onPaid: () => void;
}) {
  const t = useTranslations("features");
  const register = useRegister(petId);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(items.map((i) => i.id)));
  const sum = items.filter((i) => selected.has(i.id)).reduce((s, i) => s + (parseFloat(i.price) || 0), 0);
  const [amount, setAmount] = useState(String(sum));
  const [method, setMethod] = useState<"cash" | "card">("cash");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggle = (id: number) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
    setAmount(String(items.filter((i) => next.has(i.id)).reduce((s, i) => s + (parseFloat(i.price) || 0), 0)));
  };

  const pay = async () => {
    setBusy(true);
    setErr(null);
    try {
      await apiRequest("POST", "/payments/record", {
        uuid: petId, date: todayGeorgia(), method, amount: amount.trim(), procedure_ids: [...selected],
      });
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
