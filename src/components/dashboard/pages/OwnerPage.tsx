"use client";
import {usePermissions} from "@/lib/hooks/useClinicFeatures";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError, apiRequest } from "@/lib/api/request";
import type { OwnerWithPets } from "@/lib/types/api";
import { useOwnerDetail } from "@/lib/hooks/useClinicData";
import { usePetProcedures, useUnpaidProcedures } from "@/lib/hooks/useClinicFeatures";
import { localizeSex, localizeSpeciesValue, speciesEmoji } from "@/lib/utils/localize";
import { ageParts, petHref, visitHref } from "@/lib/utils/routes";
import { Notice } from "@/components/ui/kit";
import { PageHeader, PhoneLink, Skeleton, pageCard, sectionTitle } from "./PageChrome";
import { useRegister } from "../FiscalCheckout";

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

      <fieldset disabled={employee} className={`${pageCard} p-5 lg:col-span-7`}>
        {locked && (
          <p className="mb-4 flex items-start gap-2 rounded-xl bg-primary/[0.05] px-3.5 py-2.5 text-xs text-primary-dark ring-1 ring-primary/10">
            <span aria-hidden="true">📱</span>
            <span>{t("ownerUsesApp")}</span>
          </p>
        )}
        <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
          <label className="block">
            <span className={fieldLabel}>{t("firstName")}: <span className="text-red-500">*</span></span>
            <input className={field} disabled={locked} value={f.first} onChange={(e) => set("first", e.target.value)} />
          </label>
          <label className="block">
            <span className={fieldLabel}>{t("lastName")}:</span>
            <input className={field} disabled={locked} value={f.last} onChange={(e) => set("last", e.target.value)} />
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

          <label className="block">
            <span className={fieldLabel}>{t("primaryPhone")}:{initial.phone && <span className="text-red-500"> *</span>}</span>
            {locked ? (
              <span className={readOnly}>{owner.phone ? <PhoneLink phone={owner.phone} className="text-sm" /> : "—"}</span>
            ) : (
              <input type="tel" className={field} value={f.phone} onChange={(e) => set("phone", e.target.value)} />
            )}
          </label>
          <label className="block">
            <span className={fieldLabel}>{t("email")}:</span>
            <input type="email" className={field} disabled={locked} value={f.email} onChange={(e) => set("email", e.target.value)} />
          </label>
          <div className="space-y-2 sm:col-span-2">
            {f.additionalPhones.map((number, i) => (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <label className="min-w-40 flex-1">
                  <span className={fieldLabel}>{t("extraPhone")} {i + 1}</span>
                  <input type="tel" className={field} value={number} onChange={(e) =>
                    set("additionalPhones", f.additionalPhones.map((n, j) => i === j ? e.target.value : n))} />
                </label>
                {!locked && (
                  <button type="button" className="py-3 text-xs font-semibold text-primary disabled:opacity-40"
                    disabled={!number.trim()} onClick={() => {
                      set("phone", number);
                      set("additionalPhones", f.additionalPhones.map((n, j) => i === j ? f.phone : n).filter(Boolean));
                    }}>{t("makePrimary")}</button>
                )}
                <button type="button" aria-label={t("removePhone")} title={t("removePhone")}
                  className="h-10 w-10 rounded-xl text-xl text-red-600 hover:bg-red-50"
                  onClick={() => set("additionalPhones", f.additionalPhones.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            <button type="button" className="text-sm font-semibold text-primary hover:underline"
              onClick={() => set("additionalPhones", [...f.additionalPhones, ""])}>+ {t("addPhone")}</button>
            <p className="text-xs text-foreground-muted">{t("phoneHint")}</p>
          </div>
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
          <label className="block sm:col-span-2">
            <span className={fieldLabel}>{t("address")}:</span>
            <input className={field} maxLength={300} value={f.address} onChange={(e) => set("address", e.target.value)} />
          </label>
          <label className="block sm:col-span-2">
            <span className={fieldLabel}>{t("notes")}:</span>
            <textarea rows={3} maxLength={2000} className={`${field} resize-y`} placeholder={t("ownerNotesPlaceholder")} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
          </label>
        </div>
        <p className="mt-4 text-[11px] text-foreground-muted/70">{t("clinicOnlyHint")}</p>
      </fieldset>
    </>
  );
}

/* The clinic's visits and balance with this owner, summed by the server. */
function OwnerSummary({ owner }: { owner: OwnerWithPets }) {
  const t = useTranslations("pages");
  const s = owner.summary;
  const cur = s?.currency === "RUB" ? "₽" : "₾";
  const debt = parseFloat(s?.debt ?? "0") || 0;
  const rows: [string, string][] = [
    [t("firstVisit"), s?.firstVisit || "—"],
    [t("lastVisit"), s?.lastVisit || "—"],
    [t("proceduresCount"), String(s?.procedures ?? 0)],
    [t("totalPaid"), `${s?.paid ?? "0"} ${cur}`],
  ];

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
      <div className={`mt-auto flex items-center justify-between rounded-xl px-4 py-3 ${debt > 0 ? "bg-red-50 ring-1 ring-red-100" : "bg-emerald-50 ring-1 ring-emerald-100"}`}>
        <span className={`text-sm font-semibold ${debt > 0 ? "text-red-700" : "text-emerald-700"}`}>{t("balance")}</span>
        <span className={`text-lg font-bold tabular-nums ${debt > 0 ? "text-red-700" : "text-emerald-700"}`}>
          {debt > 0 ? `−${s?.debt} ${cur}` : `0 ${cur}`}
        </span>
      </div>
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
