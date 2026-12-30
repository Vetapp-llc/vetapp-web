"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import { apiRequest, qs } from "@/lib/api/request";
import { inputClass, labelClass } from "@/components/ui/kit";

/* What every procedure page and the visit page share: the patient's weight
   and temperature, the research note with its lock, and files to attach. */

export interface Vitals { weight: string; temperature: string }
export const NO_VITALS: Vitals = { weight: "", temperature: "" };

const WEIGHT_RE = /^\d{1,3}([.,]\d{1,2})?$/;
const TEMPERATURE_RE = /^[2-4]\d([.,]\d)?$/;

/** What is wrong with the vitals, as a "pages" message key, or null. */
export function vitalsIssue(v: Vitals): "badWeight" | "badTemperature" | null {
  const weight = v.weight.trim(), temperature = v.temperature.trim();
  if (weight && (!WEIGHT_RE.test(weight) || Number(weight.replace(",", ".")) <= 0)) return "badWeight";
  return temperature && !TEMPERATURE_RE.test(temperature) ? "badTemperature" : null;
}

/** The weight doses are worked out from: the one just measured, else the card's. */
export function doseWeight(v: Vitals, card?: string): string {
  return WEIGHT_RE.test(v.weight.trim()) ? v.weight.trim() : v.weight.trim() ? "" : card ?? "";
}

export function VitalsFields({ value, onChange, last, disabled }: {
  value: Vitals;
  onChange: (v: Vitals) => void;
  /** The weight on the patient card. */
  last?: string;
  disabled?: boolean;
}) {
  const t = useTranslations("pages");
  const issue = vitalsIssue(value);
  const input = (key: keyof Vitals, label: string, unit: string, bad: boolean, placeholder?: string) => (
    <label className="block min-w-0">
      <span className={labelClass}>{label}</span>
      <span className="relative block">
        <input inputMode="decimal" disabled={disabled} value={value[key]} placeholder={placeholder} aria-invalid={bad || undefined}
          onChange={(e) => onChange({ ...value, [key]: e.target.value.replace(/[^\d.,]/g, "") })}
          className={`${inputClass} pr-9 ${bad ? "border-red-400" : ""}`} />
        <span className="pointer-events-none absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-foreground-muted">{unit}</span>
      </span>
    </label>
  );
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {input("weight", t("weight"), t("kg"), issue === "badWeight", last)}
        {input("temperature", t("temperature"), "°C", issue === "badTemperature")}
      </div>
      <p role={issue ? "alert" : undefined} className={`mt-1 text-[11px] ${issue ? "font-semibold text-red-600" : "text-foreground-muted/70"}`}>
        {issue ? t(issue) : [last && t("lastWeight", { weight: `${last} ${t("kg")}` }), t("weightToCard")].filter(Boolean).join(" · ")}
      </p>
    </div>
  );
}

/** Open: the owner sees the note in the app. Closed: only the clinic does. */
export function LockButton({ open, onToggle, disabled, iconOnly }: { open: boolean; onToggle: () => void; disabled?: boolean; iconOnly?: boolean }) {
  const t = useTranslations("visit");
  return (
    <button type="button" aria-pressed={open} disabled={disabled} onClick={onToggle} title={t(open ? "lockOpen" : "lockClosed")} aria-label={t(open ? "ownerSees" : "ownerHidden")}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold transition-colors enabled:cursor-pointer disabled:opacity-60 ${open ? "bg-emerald-50 text-emerald-700 enabled:hover:bg-emerald-100" : "bg-gray-100 text-foreground-muted enabled:hover:bg-gray-200"}`}>
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="9" width="12" height="8" rx="2" />
        <path d={open ? "M7 9V6a3 3 0 0 1 5.8-1" : "M7 9V6a3 3 0 0 1 6 0v3"} />
      </svg>
      {!iconOnly && t(open ? "ownerSees" : "ownerHidden")}
    </button>
  );
}

export const FILE_ACCEPT = "application/pdf,image/jpeg,image/png,image/heic,image/heif,image/webp";

export function fileAllowed(f: File): boolean {
  return f.size <= 15 * 1024 * 1024 && (f.type === "application/pdf" || /^image\/(jpeg|png|heic|heif|webp)$/.test(f.type));
}

/** Attaches files to a saved record, or to the patient (`ownerId` proves the owner lookup); returns those that failed. */
export async function uploadFiles(petId: string, procId: number | null, files: File[], ownerId?: string): Promise<File[]> {
  const failed: File[] = [];
  for (const file of files) {
    const body = new FormData();
    body.append("file", file);
    try {
      await apiRequest("POST", `/pets/${petId}/${procId ? `procedures/${procId}/` : ""}files${qs({ owner_id: ownerId })}`, body);
    } catch {
      failed.push(file);
    }
  }
  return failed;
}

/** Files chosen before the record exists: they go up when it is saved. */
export function FileQueue({ files, onChange, onError, disabled }: {
  files: File[];
  onChange: (files: File[]) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("pages");
  const f = useTranslations("features");
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="rounded-xl border border-dashed border-gray-300 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" disabled={disabled} onClick={() => input.current?.click()}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary enabled:cursor-pointer enabled:hover:underline disabled:opacity-50">
          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m16 9-6.2 6.2a3.5 3.5 0 0 1-5-5L11 4a2.3 2.3 0 0 1 3.3 3.3l-6.1 6a1.2 1.2 0 0 1-1.7-1.6L12 6.2" /></svg>
          {t("attachFiles")}
        </button>
        <span className="text-xs text-foreground-muted">{t("attachHint")}</span>
        <input ref={input} type="file" multiple hidden accept={FILE_ACCEPT}
          onChange={(e) => {
            const chosen = [...e.target.files ?? []];
            onError(chosen.every(fileAllowed) ? "" : t("badFile"));
            onChange([...files, ...chosen.filter(fileAllowed)]);
            e.target.value = "";
          }} />
      </div>
      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {files.map((file, i) => (
            <li key={i} className="flex max-w-full items-center gap-1 rounded-lg bg-primary/5 py-1 pl-2.5 pr-1 text-xs font-semibold text-primary-dark">
              <span className="truncate">{file.name}</span>
              <button type="button" disabled={disabled} aria-label={`${f("delete")} ${file.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}
                className="flex h-6 w-6 items-center justify-center rounded text-base text-foreground-muted hover:text-red-600 enabled:cursor-pointer">×</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
