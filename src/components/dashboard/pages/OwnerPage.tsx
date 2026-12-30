"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError, apiRequest } from "@/lib/api/request";
import type { OwnerWithPets } from "@/lib/types/api";
import { useOwnerDetail } from "@/lib/hooks/useClinicData";
import { useInvalidatePet, useOwnerUnpaid, usePermissions, usePetProcedures, useUnpaidProcedures, type ProcedureRow } from "@/lib/hooks/useClinicFeatures";
import { localizeProcedureType, localizeSex, localizeSpeciesValue, speciesEmoji } from "@/lib/utils/localize";
import { ageParts, petHref, visitHref } from "@/lib/utils/routes";
import { Notice } from "@/components/ui/kit";
import { PageHeader, PhoneLink, Skeleton, pageCard, sectionTitle } from "./PageChrome";
import { useRegister } from "../FiscalCheckout";
import { useBranch } from "@/lib/hooks/useBranch";
import { PayUnpaidModal } from "../pet/PetRecords";

type OwnerPet = { id: string; name: string; species: string; breed: string; sex: string; chip: string; birth?: string | null; color: string };

const readOnly = "mt-1.5 flex min-h-[42px] w-full items-center rounded-xl border border-gray-200 bg-gray-50/70 px-3.5 py-2 text-sm text-primary-dark";
const field = "mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-primary-dark transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 disabled:bg-gray-50/70 disabled:text-foreground-muted";
const fieldLabel = "text-xs font-medium text-foreground-muted";

function round2(v: number) {
  return Math.round(v * 100) / 100;
}

function splitName(full: string): [string, string] {
  const parts = full.trim().split(/\s+/);
  return [parts[0] ?? "", parts.slice(1).join(" ")];
}

export function OwnerPage({ personalId }: { personalId: string }) {
  const t = useTranslations("pages");
  const router = useRouter();
  const { data: owner, isLoading, isError } = useOwnerDetail(personalId);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Skeleton className="mb-4 h-9 w-64" />
        <Skeleton className="mb-4 h-16 w-full rounded-2xl" />
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-80 rounded-2xl lg:col-span-7" />
          <Skeleton className="h-80 rounded-2xl lg:col-span-5" />
        </div>
      </div>
    );
  }
  if (isError || !owner) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <PageHeader crumbs={[{ label: t("notFound") }]} />
        <div className={`${pageCard} p-10 text-center text-sm text-foreground-muted`}>{t("ownerNotFound")}</div>
      </div>
    );
  }

  const pets = owner.pets as OwnerPet[];
  const back = () => {
    if (window.history.length > 1) router.back();
    else router.push("/dashboard");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <PageHeader crumbs={[{ label: owner.name || personalId }]} />

      <div className="grid gap-4 lg:grid-cols-12">
        <OwnerForm
          key={JSON.stringify([owner.name, owner.phone, owner.additionalPhones, owner.email, owner.address, owner.discount, owner.notes, owner.hasAccount])}
          owner={owner}
          personalId={personalId}
          pets={pets}
          onClose={back}
        />
        <OwnerSummary owner={owner} />
      </div>

      {/* Pets */}
      <h2 className={`${sectionTitle} mb-3 mt-6`}>{t("ownerPets")} · {pets.length}</h2>
      {pets.length === 0 ? (
        <div className={`${pageCard} p-10 text-center text-sm text-foreground-muted`}>{t("noPets")}</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pets.map((p) => <PetTile key={p.id} pet={p} ownerId={personalId} />)}
        </div>
      )}
    </div>
  );
}

/*
 * Owner details in the JetVet layout. Name and contacts are shared by
 * every clinic and locked once the owner uses the app; address, discount
 * and notes are this clinic's own.
 */
function OwnerForm({ owner, personalId, pets, onClose }: {
  owner: OwnerWithPets;
  personalId: string;
  pets: OwnerPet[];
  onClose: () => void;
}) {
  const t = useTranslations("pages");
  const qc = useQueryClient();
  const [first0, last0] = splitName(owner.name || "");
  const initial = {
    additionalPhones: owner.additionalPhones ?? [],
    first: first0, last: last0, phone: owner.phone || "", email: owner.email || "",
    address: owner.address ?? "", discount: owner.discount ? String(owner.discount) : "", notes: owner.notes ?? "",
  };
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setSaved(false);
    setF((prev) => ({ ...prev, [k]: v }));
  };
  const setPhones = ([phone = "", ...additionalPhones]: string[]) => {
    setSaved(false);
    setF((prev) => ({ ...prev, phone, additionalPhones }));
  };
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  const {employee}=usePermissions();
  const locked = !!owner.hasAccount;
  const contactsChanged = f.first !== initial.first || f.last !== initial.last || f.phone !== initial.phone || f.email !== initial.email;
  // A phone on record can be replaced but not removed (it decides who may
  // claim the owner's account in the app).
  const valid = !!f.first.trim() && (!(initial.phone || f.additionalPhones.length) || !!f.phone.trim())
    && f.additionalPhones.every((n) => n.trim());

  const save = async () => {
    setBusy(true);
    setErr(null);
    const body: Record<string, unknown> = {
      address: f.address, discount: parseInt(f.discount, 10) || 0, notes: f.notes,
    };
    if (JSON.stringify(f.additionalPhones) !== JSON.stringify(initial.additionalPhones) || (f.phone !== initial.phone && f.additionalPhones.length > 0)) {
      if (!Array.isArray(owner.additionalPhones)) {
        setErr(t("saveFailed"));
        setBusy(false);
        return;
      }
      body.additionalPhones = f.additionalPhones;
      if (!locked && f.phone.trim()) body.phone = f.phone;
    }
    if (!locked && contactsChanged) {
      body.name = `${f.first.trim()} ${f.last.trim()}`.trim();
      body.email = f.email;
      if (f.phone.trim()) body.phone = f.phone;
    }
    try {
      const updated = await apiRequest<OwnerWithPets>("PUT", `/owners/${encodeURIComponent(personalId)}`, body);
      qc.setQueryData(["clinic-owner", personalId], updated);
      qc.invalidateQueries({ queryKey: ["clinic-owners"] });
      qc.invalidateQueries({ queryKey: ["clinic-pet"] });
      setSaved(true);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      setErr(
        code === "invalid_phones" ? t("invalidPhones")
          : code === "owner_has_account" ? t("ownerHasAccount")
          : code === "not_clinic_patient" ? t("notClinicPatient")
            : e instanceof Error ? e.message : t("saveFailed"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className={`${pageCard} flex flex-wrap items-center justify-between gap-3 px-5 py-4 lg:col-span-12`}>
        <h1 className="text-xl font-bold text-primary-dark">{t("ownerCard")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {saved && !dirty && <span className="mr-1 text-sm font-semibold text-emerald-600">✓ {t("savedOk")}</span>}
          {dirty && (
            <button type="button" onClick={() => { setF(initial); setErr(null); }} className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-foreground-muted transition-colors hover:bg-gray-50 cursor-pointer">
              {t("reset")}
            </button>
          )}
          <button
            type="button"
            onClick={save}
            hidden={employee} disabled={employee || !dirty || busy || !valid}
            className="rounded-xl bg-primary px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {busy ? t("saving") : t("save")}
          </button>
          <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 bg-white px-5 py-2 text-sm font-semibold text-primary-dark transition-colors hover:bg-gray-50 cursor-pointer">
            {t("close")}
          </button>
        </div>
      </section>

      {err && <div className="lg:col-span-12"><Notice>{err}</Notice></div>}

      <fieldset disabled={employee} className={`${pageCard} flex min-w-0 flex-col p-5 lg:col-span-7`}>
        <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
          <label className="block">
            <span className={fieldLabel}>{t("firstName")}: <span className="text-red-500">*</span></span>
            <input className={field} disabled={locked} title={locked ? t("ownerHasAccount") : undefined} value={f.first} onChange={(e) => set("first", e.target.value)} />
          </label>
          <label className="block">
            <span className={fieldLabel}>{t("lastName")}:</span>
            <input className={field} disabled={locked} title={locked ? t("ownerHasAccount") : undefined} value={f.last} onChange={(e) => set("last", e.target.value)} />
          </label>

          <div className="sm:col-span-2">
            <span className={fieldLabel}>{t("ownerPets")}:</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {pets.length === 0 ? (
                <span className="text-sm text-foreground-muted">{t("noPets")}</span>
              ) : pets.map((p) => (
                <Link key={p.id} href={petHref(p.id, personalId)} className="inline-flex items-center gap-1.5 rounded-full bg-primary/[0.07] px-3 py-1.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/[0.14]">
                  <span>{speciesEmoji(p.species)}</span>{p.name}
                </Link>
              ))}
            </div>
          </div>

          {/* The first number is the primary one; the rest are this clinic's own. */}
          <FilledField
            label={t("phone")} required={!!initial.phone} type="tel"
            values={[f.phone, ...f.additionalPhones]}
            fixed={locked ? 1 : 0}
            keepFirst={!!initial.phone || f.additionalPhones.length > 0}
            hint={(i) => i === 0 ? t("primaryPhone") : `${t("extraPhone")} ${i}`}
            addLabel={t("addPhone")} removeLabel={t("removePhone")}
            render={(v) => <PhoneLink phone={v} className="text-sm" />}
            action={locked ? undefined : (i) => i > 0 && { label: t("makePrimary"), run: () => setPhones([f.additionalPhones[i - 1], f.phone, ...f.additionalPhones.filter((_, j) => j !== i - 1)].filter((v, j) => j === 0 || v.trim())) }}
            onChange={setPhones}
          />
          <FilledField
            label={t("address")} single maxLength={300}
            values={[f.address]}
            addLabel={t("addAddress")} removeLabel={t("removeAddress")}
            render={(v) => <span className="font-semibold text-primary [overflow-wrap:anywhere]">{v}</span>}
            onChange={([v]) => set("address", v ?? "")}
          />
          <label className="block">
            <span className={fieldLabel}>{t("email")}:</span>
            <input type="email" className={field} disabled={locked} value={f.email} onChange={(e) => set("email", e.target.value)} />
          </label>
          <div className="grid grid-cols-[1fr_7rem] gap-4">
            <div>
              <span className={fieldLabel}>{t("personalId")}:</span>
              <p className={`${readOnly} tabular-nums`}>{owner.personalId}</p>
            </div>
            <label className="block">
              <span className={fieldLabel}>{t("discount")}:</span>
              <span className="relative block">
                <input
                  inputMode="numeric"
                  className={`${field} pr-9`}
                  placeholder="0"
                  value={f.discount}
                  onChange={(e) => set("discount", String(Math.min(100, parseInt(e.target.value.replace(/\D/g, ""), 10) || 0) || ""))}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 mt-0.5 -translate-y-1/2 text-sm text-foreground-muted">%</span>
              </span>
            </label>
          </div>
        </div>
        <label className="mt-4 flex flex-1 flex-col">
          <span className={fieldLabel}>{t("notes")}:</span>
          <textarea rows={8} maxLength={2000} className={`${field} min-h-48 flex-1 resize-y`} placeholder={t("ownerNotesPlaceholder")} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
        </label>
        <p className="mt-3 text-[11px] text-foreground-muted/70">{t("clinicOnlyHint")}</p>
      </fieldset>
    </>
  );
}

/*
 * One box of filled-in values — phone numbers, the address. Each shows in
 * blue once it is there; + adds one, the pencil changes it. What is being
 * typed is already in the form, so saving never misses it.
 */
function FilledField({ label, required, values, fixed = 0, keepFirst, single, type = "text", maxLength, hint, addLabel, removeLabel, render, action, onChange }: {
  label: string;
  required?: boolean;
  values: string[];
  /** How many values from the start cannot be changed here. */
  fixed?: number;
  /** The first value can be replaced but not removed. */
  keepFirst?: boolean;
  single?: boolean;
  type?: string;
  maxLength?: number;
  hint?: (i: number) => string;
  addLabel: string;
  removeLabel: string;
  render: (value: string) => React.ReactNode;
  action?: (i: number) => { label: string; run: () => void } | false;
  onChange: (values: string[]) => void;
}) {
  const t = useTranslations("pages");
  const [editing, setEditing] = useState<{ i: number; was: string }>();
  // An empty first number is not a row of its own: + fills it.
  const rows = values.map((v, i) => ({ v, i })).filter((r) => r.v || r.i === editing?.i);
  const done = () => {
    if (!editing) return;
    const v = values[editing.i]?.trim() ?? "";
    if (!v) onChange(editing.was ? values.map((x, i) => (i === editing.i ? editing.was : x)) : values.filter((_, i) => i !== editing.i || (i === 0 && !single)));
    else if (v !== values[editing.i]) onChange(values.map((x, i) => (i === editing.i ? v : x)));
    setEditing(undefined);
  };
  const add = () => {
    const free = values.findIndex((v) => !v.trim());
    const i = free >= 0 ? free : values.length;
    if (i === values.length) onChange([...values, ""]);
    setEditing({ i, was: "" });
  };
  const icon = "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors enabled:cursor-pointer disabled:hidden";
  return (
    <div>
      <span className={fieldLabel}>{label}:{required && <span className="text-red-500"> *</span>}</span>
      <div className="mt-1.5 flex min-h-[42px] items-start gap-1 rounded-xl border border-gray-200 bg-white p-1">
        <ul className="min-w-0 flex-1 space-y-1">
          {!rows.length && <li className="px-2.5 py-1.5 text-sm text-foreground-muted/50">—</li>}
          {rows.map(({ v, i }) => editing?.i === i ? (
            <li key={i}>
              <input autoFocus type={type} maxLength={maxLength} aria-label={hint?.(i) ?? label} value={v}
                onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))}
                onBlur={done}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); done(); } }}
                className="h-8 w-full rounded-lg border border-primary bg-white px-2.5 text-base text-primary-dark outline-none md:text-sm" />
            </li>
          ) : (
            <li key={i} title={hint?.(i)} className="flex min-h-8 flex-wrap items-center rounded-lg bg-primary/[0.07] pl-2.5">
              <span className="min-w-0 flex-1 basis-28 py-1 text-sm">{render(v)}</span>
              <span className="ml-auto flex">
              {i >= fixed && (() => {
                const extra = action?.(i);
                return extra && (
                  <button type="button" aria-label={`${extra.label}: ${v}`} title={extra.label} onClick={extra.run} className={`${icon} text-primary/60 hover:text-primary`}>
                    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="m10 2.8 2.2 4.6 5 .7-3.6 3.5.8 5-4.4-2.4-4.4 2.4.8-5L2.800 8.100l5-.7z" /></svg>
                  </button>
                );
              })()}
              {i >= fixed && (
                <button type="button" aria-label={`${t("edit")}: ${v}`} title={t("edit")} onClick={() => setEditing({ i, was: v })} className={`${icon} text-primary/60 hover:text-primary`}>
                  <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13.5 3.5l3 3L7 16l-4 1 1-4z" /></svg>
                </button>
              )}
              {i >= fixed && !(keepFirst && i === 0) && (
                <button type="button" aria-label={`${removeLabel}: ${v}`} title={removeLabel} onClick={() => onChange(values.filter((_, j) => j !== i))} className={`${icon} text-lg text-foreground-muted/60 hover:text-red-600`}>×</button>
              )}
              </span>
            </li>
          ))}
        </ul>
        {!(single && rows.length) && (
          <button type="button" aria-label={addLabel} title={addLabel} onMouseDown={(e) => e.preventDefault()} onClick={add} disabled={!!editing} className={`${icon} bg-primary text-xl leading-none text-white hover:bg-primary/90 disabled:!flex disabled:opacity-40`}>+</button>
        )}
      </div>
    </div>
  );
}

/* The clinic's visits and balance with this owner, and paying what is due. */
function OwnerSummary({ owner }: { owner: OwnerWithPets }) {
  const t = useTranslations("pages");
  const tf = useTranslations("features");
  const locale = useLocale();
  const qc = useQueryClient();
  const refreshPet = useInvalidatePet();
  const canCollect = usePermissions().payments;
  const { data: unpaid } = useOwnerUnpaid(owner.personalId);
  const branch = useBranch();
  const [paying, setPaying] = useState<string>();
  const s = owner.summary;
  const cur = s?.currency === "RUB" ? "₽" : "₾";
  const debt = parseFloat(s?.debt ?? "0") || 0;
  const rows: [string, string][] = [
    [t("firstVisit"), s?.firstVisit || "—"],
    [t("lastVisit"), s?.lastVisit || "—"],
    [t("proceduresCount"), String(s?.procedures ?? 0)],
    [t("totalPaid"), `${s?.paid ?? "0"} ${cur}`],
  ];
  // A payment is taken for one pet at a time.
  const byPet = new Map<string, ProcedureRow[]>();
  for (const r of unpaid?.data ?? []) byPet.set(r.uuid, [...byPet.get(r.uuid) ?? [], r]);
  const due = [...byPet].filter(([, items]) => items.some((r) => parseFloat(r.price) > 0));
  // The balance is the whole clinic's; a branch collects only its own.
  const listed = (unpaid?.data ?? []).reduce((sum, r) => sum + (parseFloat(r.price) || 0), 0);
  const elsewhere = branch && unpaid && unpaid.total === unpaid.data.length ? round2(debt - listed) : 0;
  const payingItems = paying ? byPet.get(paying) : undefined;
  const close = () => {
    if (paying) refreshPet(paying);
    qc.invalidateQueries({ queryKey: ["clinic-owner", owner.personalId] });
    setPaying(undefined);
  };

  return (
    <section className={`${pageCard} flex flex-col p-5 lg:col-span-5`}>
      <h2 className={`${sectionTitle} mb-3`}>{t("visits")}</h2>
      <dl className="mb-4 divide-y divide-gray-100">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between py-2.5 text-sm">
            <dt className="text-foreground-muted">{label}</dt>
            <dd className="font-semibold tabular-nums text-primary-dark">{value}</dd>
          </div>
        ))}
      </dl>
      {!!owner.discount && (
        <div className="mb-3 flex items-center justify-between rounded-xl bg-primary/[0.06] px-4 py-2.5 text-sm">
          <span className="font-semibold text-primary-dark">{t("discount")}</span>
          <span className="font-bold text-primary">{owner.discount}%</span>
        </div>
      )}
      <div className={`mt-auto rounded-xl ${debt > 0 ? "bg-red-50 ring-1 ring-red-100" : "bg-emerald-50 ring-1 ring-emerald-100"}`}>
        <div className="flex items-center justify-between px-4 py-3">
          <span className={`text-sm font-semibold ${debt > 0 ? "text-red-700" : "text-emerald-700"}`}>{debt > 0 ? t("toPay") : t("nothingToPay")}</span>
          <span className={`text-lg font-bold tabular-nums ${debt > 0 ? "text-red-700" : "text-emerald-700"}`}>
            {debt > 0 ? `${s?.debt} ${cur}` : `0 ${cur}`}
          </span>
        </div>
        {elsewhere > 0 && (
          <p className="flex justify-between border-t border-red-100 px-4 py-2.5 text-sm text-red-700"><span>{t("dueElsewhere")}</span><b className="tabular-nums">{elsewhere} {cur}</b></p>
        )}
        {due.length > 0 && (
          <ul className="divide-y divide-red-100 border-t border-red-100">
            {due.map(([pet, items]) => (
              <li key={pet} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <Link href={petHref(pet, owner.personalId)} className="font-bold text-primary-dark hover:text-primary hover:underline">{items[0].pname || `#${pet}`}</Link>
                  <span className="block text-xs text-foreground-muted [overflow-wrap:anywhere]">{items.map((r) => localizeProcedureType(r.tpname, locale)).join(", ")}</span>
                </span>
                <b className="tabular-nums text-red-700">{round2(items.reduce((sum, r) => sum + (parseFloat(r.price) || 0), 0))} {cur}</b>
                {canCollect && (
                  <button type="button" onClick={() => setPaying(pet)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 cursor-pointer">
                    {t("confirmPayment")}
                  </button>
                )}
              </li>
            ))}
            {!!unpaid && unpaid.total > unpaid.data.length && <li className="px-4 py-2 text-xs text-foreground-muted">{tf("unpaidItems")}: {unpaid.data.length} / {unpaid.total}</li>}
          </ul>
        )}
      </div>
      {paying && payingItems && <PayUnpaidModal petId={paying} items={payingItems} locale={locale} onClose={close} onPaid={close} />}
    </section>
  );
}

function PetTile({ pet, ownerId }: { pet: OwnerPet; ownerId: string }) {
  const t = useTranslations("pages");
  const tc = useTranslations("clinic");
  const locale = useLocale();
  const { data: records } = usePetProcedures(pet.id);
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const { data: unpaid } = useUnpaidProcedures(pet.id);
  const age = ageParts(pet.birth);
  const last = records?.data?.[0]?.date;
  const debt = round2((unpaid?.data ?? []).reduce((s, r) => s + (parseFloat(r.price) || 0), 0));

  return (
    <article className={`${pageCard} group flex flex-col p-4 transition-shadow hover:shadow-[0_8px_24px_rgba(15,23,42,0.06)]`}>
      <Link href={petHref(pet.id, ownerId)} className="flex items-start gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/[0.07] text-3xl transition-colors group-hover:bg-primary/[0.12]">
          {speciesEmoji(pet.species)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold text-primary-dark group-hover:text-primary">{pet.name}</p>
          <p className="truncate text-xs text-foreground-muted">
            {[localizeSpeciesValue(pet.species, locale), pet.breed, pet.sex ? localizeSex(pet.sex, locale) : "", age ? t("ageShort", { y: age.y, m: age.m }) : ""].filter(Boolean).join(" · ")}
          </p>
          {pet.chip && <p className="mt-0.5 truncate text-xs text-foreground-muted/70">{tc("chip")}: {pet.chip}</p>}
        </div>
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="rounded-full bg-gray-50 px-2.5 py-1 text-foreground-muted ring-1 ring-gray-100">{t("lastVisit")}: <b className="text-primary-dark">{last || "—"}</b></span>
        {debt > 0 && <span className="rounded-full bg-red-50 px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-100">{t("debt")}: {debt} {currency}</span>}
      </div>
      <div className="mt-3 flex gap-2 border-t border-gray-100 pt-3">
        <Link href={petHref(pet.id, ownerId)} className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-center text-sm font-semibold text-primary-dark transition-colors hover:bg-gray-50">
          {t("openCard")}
        </Link>
        <Link href={visitHref(pet.id, ownerId)} className="flex-1 rounded-xl bg-primary px-3 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-primary/90">
          + {tc("newVisit")}
        </Link>
      </div>
    </article>
  );
}
