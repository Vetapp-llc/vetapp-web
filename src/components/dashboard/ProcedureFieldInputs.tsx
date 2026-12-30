"use client";

import { useTranslations } from "next-intl";
import type { FormField, ProcedureForm } from "@/lib/hooks/useProcedureData";
import { todayGeorgia } from "@/lib/api/request";

// Renders the inputs of one procedure form (from GET /procedures/forms),
// used both when recording a visit and when editing a saved record.

export const RESULT_NEGATIVE = "უარყოფითი";
export const RESULT_POSITIVE = "დადებითი";

type VisitT = ReturnType<typeof useTranslations<"visit">>;

/** The options a select offers, following its parent field for dependent lists. */
export function optionsFor(field: FormField, values: Record<string, string>): string[] {
  if (field.depends_on) return field.options_by?.[values[field.depends_on] ?? ""] ?? [];
  return field.options ?? [];
}

/**
 * Required fields still empty. `skip` lists columns not shown in this
 * form (price is always separate): a hidden field can never be filled, so
 * it must not block saving — e.g. a saved microchip record keeps its chip
 * number in `coment`, and the edit form hides the `chip` input.
 */
export function missingFields(values: Record<string, string>, form: ProcedureForm | undefined, skip: string[] = ["price"]): FormField[] {
  if (!form) return [];
  return form.fields.filter((f) => f.required && !skip.includes(f.column) && !(values[f.column] ?? "").trim());
}

/** Clears a dependent select whose value no longer fits its parent. */
export function withDependents(form: ProcedureForm | undefined, values: Record<string, string>, changed: string): Record<string, string> {
  const next = { ...values };
  // Another kind of mark: letters typed for it cannot be a chip number.
  if (changed === "vac" && form?.tp === 115 && markKind(next.vac) === MARK_CHIP && /\D/.test(next.chip ?? "")) next.chip = "";
  for (const f of form?.fields ?? []) {
    if (f.depends_on === changed && next[f.column] && !optionsFor(f, next).includes(next[f.column])) next[f.column] = "";
  }
  return next;
}

/** Translatable labels for columns every form shares; product names stay as data. */
const COLUMN_LABEL_KEYS: Record<string, string> = {
  coment: "ownerComment",
  date2: "nextDueDate",
  anam: "anamnesis",
  diagn: "diagnosis",
  nout: "treatment",
  koment: "vetNotes",
  dani: "prescription",
  expiry: "expiryDate",
  quantity: "quantity",
};

/** A preset ("21d", "3m", "1y") added to an ISO date, as an ISO date. */
export function addPreset(base: string, preset: string): string {
  const m = /^(\d+)([dmy])$/.exec(preset);
  const d = new Date(`${base}T00:00:00Z`);
  if (!m || Number.isNaN(d.getTime())) return "";
  const n = Number(m[1]);
  if (m[2] === "d") d.setUTCDate(d.getUTCDate() + n);
  else {
    // Month and year steps keep the day of month, falling back to the
    // month's last day (31 Jan + 1m = 28/29 Feb, not 3 Mar).
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + (m[2] === "m" ? n : 12 * n));
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  }
  return d.toISOString().slice(0, 10);
}

function presetLabel(preset: string, t: VisitT): string {
  const m = /^(\d+)([dmy])$/.exec(preset);
  if (!m) return preset;
  const n = Number(m[1]);
  return m[2] === "d" ? t("presetDays", { n }) : m[2] === "m" ? t("presetMonths", { n }) : t("presetYears", { n });
}

/** The stored (Georgian) unit names and their message keys. */
export const UNIT_KEYS: Record<string, string> = {
  "დოზა": "unitDose", "ფლაკონი": "unitVial", "მლ": "unitMl", "აბი": "unitTablet",
  "წვეთი": "unitDrop", "პიპეტი": "unitPipette", "საყელო": "unitCollar",
  "ცალი": "unitPiece", "ამპულა": "unitAmpoule", "ტუბი": "unitTube",
};

/** A unit as the reader's language names it; the stored value stays Georgian. */
export function unitLabel(unit: string, t?: VisitT): string {
  const key = unit === "შეფუთვა" ? "unitPack" : UNIT_KEYS[unit];
  return key && t ? t(key) : unit;
}

/** "2" → "2", "0.5" + "აბი" → "0.5 აბი" — how a saved amount reads. */
export function quantityText(values: Record<string, string>, t?: VisitT): string {
  const unit = values.unit?.trim() ? unitLabel(values.unit.trim(), t) : "";
  return [values.quantity?.trim() ?? "", unit].filter(Boolean).join(" ");
}

const QUANTITY_RE = /^\d{1,5}([.,]\d{1,3})?$/;

/**
 * What is wrong with the amount / expiry a form holds, as a "visit"
 * message key, or null: an amount that is not a number above 0, a unit
 * without an amount, a drug past its expiry on the procedure's date.
 */
export function detailIssue(values: Record<string, string>, date: string | undefined): "quantityInvalid" | "unitNeedsQuantity" | "expiredDrug" | null {
  const qty = (values.quantity ?? "").trim();
  if (qty && (!QUANTITY_RE.test(qty) || parseFloat(qty.replace(",", ".")) <= 0)) return "quantityInvalid";
  if (!qty && values.unit?.trim()) return "unitNeedsQuantity";
  if (values.expiry && date && values.expiry < date) return "expiredDrug";
  return null;
}

/** How an animal is marked: the stored (Georgian) kinds and their message keys. */
export const MARK_CHIP = "მიკროჩიპი";
export const MARK_KINDS = { [MARK_CHIP]: "markChip", "ტატუ": "markTattoo", "საჭდე": "markRing", "მარკირება": "markSign" } as const;

/** The kind a marking record holds; older records are all microchips. */
export function markKind(vac: string | undefined): keyof typeof MARK_KINDS {
  return vac && vac in MARK_KINDS ? (vac as keyof typeof MARK_KINDS) : MARK_CHIP;
}

export function markLabel(vac: string | undefined, t: VisitT): string {
  return t(MARK_KINDS[markKind(vac)] as "markChip");
}

/** `values` is the record the field belongs to: a mark has a sign, a chip a chip number. */
export function fieldLabel(f: FormField, t: VisitT, values?: Record<string, string>): string {
  if (f.column === "chip") {
    const kind = markKind(values?.vac);
    return kind === MARK_CHIP ? t("chipNumberLabel") : kind === "მარკირება" ? t("markSignLabel") : t("markNumber");
  }
  if (f.column === "vac2" && f.label === "ჩიპის განთავსების ადგილი") return markKind(values?.vac) === MARK_CHIP ? t("chipSite") : t("markSite");
  if (f.options?.includes(MARK_CHIP)) return t("markKind");
  if (f.column === "nout" && f.label === "კომენტარი") return t("ownerComment");
  const key = COLUMN_LABEL_KEYS[f.column];
  if (key) return t(key);
  if (f.column === "ser" && f.kind === "text" && f.label === "სერია") return t("serial");
  return f.label;
}

const inputBase = "rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";
const input = "mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";
const label = "text-[0.625rem] font-semibold uppercase tracking-wider text-foreground-muted/50";

export function ProcedureFieldInputs({
  form, values, onChange, skip = ["price"], baseDate, unitLocked,
}: {
  /** The product comes from the warehouse, which counts it in this unit. */
  unitLocked?: boolean;
  form: ProcedureForm | undefined;
  values: Record<string, string>;
  onChange: (column: string, value: string) => void;
  skip?: string[];
  /** Check expiry against the procedure date. Follow-up shortcuts start today. */
  baseDate?: string;
}) {
  const t = useTranslations("visit");
  const fields = (form?.fields ?? []).filter((f) => !skip.includes(f.column));

  // Consecutive fields of one group share a heading (test panels, ecto kinds).
  const rows: { group?: string; fields: FormField[] }[] = [];
  for (const f of fields) {
    const last = rows[rows.length - 1];
    if (last && last.group === f.group) last.fields.push(f);
    else rows.push({ group: f.group, fields: [f] });
  }

  const renderField = (f: FormField) => {
    const value = values[f.column] ?? "";
    const req = f.required ? " *" : "";
    switch (f.kind) {
      case "result":
        return (
          <div key={f.column} className="flex items-center justify-between gap-2 py-1">
            <span className="text-sm text-primary-dark">{f.label}</span>
            <div className="flex gap-1">
              {[RESULT_NEGATIVE, RESULT_POSITIVE].map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={value === r}
                  onClick={() => onChange(f.column, value === r ? "" : r)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    value === r
                      ? r === RESULT_POSITIVE ? "bg-red-600 text-white" : "bg-emerald-600 text-white"
                      : "bg-gray-100 text-foreground-muted hover:bg-gray-200"
                  }`}
                >
                  {r === RESULT_POSITIVE ? t("positive") : t("negative")}
                </button>
              ))}
            </div>
          </div>
        );
      case "select": {
        if (f.options?.includes(MARK_CHIP)) {
          return (
            <div key={f.column} className="sm:col-span-2">
              <span className={label}>{fieldLabel(f, t)}</span>
              <div role="radiogroup" aria-label={fieldLabel(f, t)} className="mt-1 flex flex-wrap gap-2">
                {f.options.map((o) => (
                  <button key={o} type="button" role="radio" aria-checked={markKind(value) === o} onClick={() => onChange(f.column, o)}
                    className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${markKind(value) === o ? "border-primary bg-primary text-white" : "border-gray-200 bg-white text-primary-dark hover:border-primary/40"}`}>
                    {markLabel(o, t)}
                  </button>
                ))}
              </div>
            </div>
          );
        }
        const opts = optionsFor(f, values);
        // Keep a legacy value that is no longer in the list selectable.
        const all = value && !opts.includes(value) ? [value, ...opts] : opts;
        return (
          <label key={f.column} className="block">
            <span className={label}>{fieldLabel(f, t)}{req}</span>
            <select value={value} onChange={(e) => onChange(f.column, e.target.value)} className={input} disabled={!!f.depends_on && all.length === 0}>
              <option value="">{t("select")}</option>
              {all.map((o) => (
                <option key={o} value={o}>{o === "სხვა" ? t("other") : o}</option>
              ))}
            </select>
          </label>
        );
      }
      case "textarea":
        return (
          <label key={f.column} className="block sm:col-span-2">
            <span className={label}>{fieldLabel(f, t)}{req}</span>
            <textarea value={value} rows={2} onChange={(e) => onChange(f.column, e.target.value)} className={input} />
          </label>
        );
      case "date": {
        const base = baseDate || todayGeorgia();
        const expired = f.column === "expiry" && !!value && value < base;
        return (
          <div key={f.column} className={f.presets?.length ? "sm:col-span-2" : undefined}>
            <label className="block">
              <span className={label}>{fieldLabel(f, t)}{req}</span>
              <input
                type="date"
                value={value}
                onChange={(e) => onChange(f.column, e.target.value)}
                aria-invalid={expired || undefined}
                className={`${input} ${expired ? "border-red-400 text-red-700" : ""}`}
              />
            </label>
            {expired && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{t("expiredDrug")}</p>}
            {!!f.presets?.length && (
              <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label={t("quickPeriod")}>
                {f.presets.map((p) => {
                  const date = addPreset(todayGeorgia(), p);
                  const on = !!date && date === value;
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={on}
                      title={date}
                      onClick={() => date && onChange(f.column, date)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        on ? "border-primary bg-primary text-white" : "border-gray-200 bg-white text-primary-dark hover:border-primary/40 hover:bg-primary/5"
                      }`}
                    >
                      {presetLabel(p, t)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      }
      case "quantity":
        return (
          <div key={f.column} className="block">
            <span className={label}>{fieldLabel(f, t)}{req}</span>
            <div className="mt-1 flex gap-2">
              <input
                type="text"
                inputMode="decimal"
                aria-label={fieldLabel(f, t)}
                value={value}
                onChange={(e) => onChange("quantity", e.target.value)}
                className={`${inputBase} min-w-0 flex-1`}
              />
              {!!f.units?.length && (
                <select
                  aria-label={t("unit")}
                  value={values.unit ?? ""}
                  disabled={unitLocked}
                  onChange={(e) => onChange("unit", e.target.value)}
                  className={`${inputBase} w-32 shrink-0`}
                >
                  <option value="">{t("unit")}</option>
                  {/* A warehouse product may be counted in the clinic's own unit. */}
                  {(values.unit && !f.units.includes(values.unit) ? [values.unit, ...f.units] : f.units).map((u) => <option key={u} value={u}>{unitLabel(u, t)}</option>)}
                </select>
              )}
            </div>
          </div>
        );
      default:
        return (
          <label key={f.column} className="block">
            <span className={label}>{fieldLabel(f, t, values)}{req}</span>
            <input type="text" value={value} onChange={(e) => onChange(f.column, f.column === "chip" && markKind(values.vac) === MARK_CHIP ? e.target.value.replace(/\D/g, "") : e.target.value)} className={input} />
          </label>
        );
    }
  };

  return (
    <div className="space-y-3">
      {rows.map((row, i) =>
        row.group ? (
          <div key={i} className="rounded-lg border border-gray-100 p-3">
            <p className="mb-1 text-xs font-bold text-primary-dark">{row.group}</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{row.fields.map(renderField)}</div>
          </div>
        ) : (
          <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-2">{row.fields.map(renderField)}</div>
        ),
      )}
    </div>
  );
}
