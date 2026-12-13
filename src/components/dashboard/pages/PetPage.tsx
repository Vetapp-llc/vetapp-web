"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { apiRequest } from "@/lib/api/request";
import { useOwnerDetail, usePetDetail } from "@/lib/hooks/useClinicData";
import { usePetProcedures, useUnpaidProcedures } from "@/lib/hooks/useClinicFeatures";
import { localizeProcedureType, localizeSpeciesValue, speciesEmoji, speciesKey } from "@/lib/utils/localize";
import { ageParts, ownerHref, petHref, visitHref } from "@/lib/utils/routes";
import { PetRecords } from "../pet/PetRecords";
import { AllergiesPanel, BookAppointmentModal, CertificateModal, PetAppointments } from "../pet/PetExtras";
import { Notice } from "@/components/ui/kit";
import { PageHeader, PhoneLink, Skeleton, Tabs, pageCard, sectionTitle } from "./PageChrome";

type Tab = "card" | "history" | "allergies" | "appointments";

const field = "mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-primary-dark transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15";
const fieldLabel = "text-xs font-medium text-foreground-muted";

function round2(v: number) {
  return Math.round(v * 100) / 100;
}

/* ═══ Page ═══ */

export function PetPage({ petId, ownerProof }: { petId: string; ownerProof?: string }) {
  const t = useTranslations("pages");
  const tf = useTranslations("features");
  const qc = useQueryClient();
  const { data: pet, isLoading, isError } = usePetDetail(petId, ownerProof);
  const [tab, setTab] = useState<Tab>("card");
  const [bookOpen, setBookOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Skeleton className="mb-4 h-9 w-64" />
        <Skeleton className="mb-4 h-14 w-full rounded-2xl" />
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-96 rounded-2xl lg:col-span-3" />
          <Skeleton className="h-96 rounded-2xl lg:col-span-4" />
          <Skeleton className="h-96 rounded-2xl lg:col-span-5" />
        </div>
      </div>
    );
  }
  if (isError || !pet) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <PageHeader crumbs={[{ label: t("notFound") }]} />
        <div className={`${pageCard} p-10 text-center text-sm text-foreground-muted`}>{t("petNotFound")}</div>
      </div>
    );
  }

  const id = String(pet.id ?? petId);
  const proof = ownerProof ?? (pet.ownerPersonalId || undefined);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <PageHeader crumbs={[
        ...(pet.ownerPersonalId ? [{ label: pet.ownerName || pet.ownerPersonalId, href: ownerHref(pet.ownerPersonalId) }] : []),
        { label: pet.name },
      ]} />

      <Tabs<Tab>
        center
        value={tab}
        onChange={setTab}
        tabs={[["card", t("cardTab")], ["history", t("historyTab")], ["allergies", tf("allergies")], ["appointments", tf("appointments")]]}
      />

      {/* Title bar */}
      <section className={`${pageCard} mb-4 flex flex-wrap items-center justify-between gap-3 px-5 py-4`}>
        <h1 className="text-xl font-bold text-primary-dark">
          {tab === "card" ? t("patientCard") : `${pet.name}`}
        </h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setBookOpen(true)} className="rounded-xl border border-primary/30 bg-white px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 cursor-pointer">
            {tf("bookAppointment")}
          </button>
          <button type="button" onClick={() => setCertOpen(true)} className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-primary-dark transition-colors hover:bg-gray-50 cursor-pointer">
            {tf("certificate")}
          </button>
          {tab !== "card" && (
            <Link href={visitHref(id, ownerProof)} className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary/90">
              + {t("addVisit")}
            </Link>
          )}
        </div>
      </section>

      {tab === "card" && (
        <PetCard
          key={JSON.stringify([pet.name, pet.species, pet.breed, pet.sex, pet.color, pet.birth, pet.chip, pet.chipDate, pet.cast, pet.castDate, pet.weight, pet.died, pet.diedOn, pet.notes])}
          pet={{
            id, name: pet.name, species: pet.species, breed: pet.breed, sex: pet.sex, color: pet.color,
            birth: pet.birth ?? "", chip: pet.chip, chipDate: pet.chipDate ?? "", cast: pet.cast ?? "", castDate: pet.castDate ?? "",
            weight: pet.weight ?? "", died: !!pet.died, diedOn: pet.diedOn ?? "", notes: pet.notes ?? "",
            ownerName: pet.ownerName, ownerPersonalId: pet.ownerPersonalId, ownerPhone: pet.ownerPhone, ownerEmail: pet.ownerEmail,
          }}
          ownerProof={ownerProof}
          onHistory={() => setTab("history")}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["clinic-pet", petId] });
            qc.invalidateQueries({ queryKey: ["clinic-pets"] });
            if (pet.ownerPersonalId) qc.invalidateQueries({ queryKey: ["clinic-owner", pet.ownerPersonalId] });
          }}
        />
      )}

      {tab === "history" && (
        <section className={`${pageCard} p-5`}>
          <PetRecords petId={id} species={speciesKey(pet.species)} />
        </section>
      )}
      {tab === "allergies" && (
        <section className={`${pageCard} p-5`}>
          <AllergiesPanel petId={id} ownerId={pet.ownerPersonalId} />
        </section>
      )}
      {tab === "appointments" && (
        <section className={`${pageCard} p-5`}>
          <PetAppointments petId={id} />
        </section>
      )}

      {bookOpen && (
        <BookAppointmentModal
          petId={id}
          petName={pet.name}
          ownerId={pet.ownerPersonalId}
          onClose={() => setBookOpen(false)}
          onBooked={() => {
            setBookOpen(false);
            qc.invalidateQueries({ queryKey: ["appointments"] });
            setTab("appointments");
          }}
        />
      )}
      {certOpen && <CertificateModal petId={id} ownerId={proof} onClose={() => setCertOpen(false)} />}
    </div>
  );
}

/* ═══ Patient card: one form across the panels, saved together ═══ */

interface CardPet {
  id: string; name: string; species: string; breed: string; sex: string; color: string;
  birth: string; chip: string; chipDate: string; cast: string; castDate: string;
  weight: string; died: boolean; diedOn: string; notes: string;
  ownerName: string; ownerPersonalId: string; ownerPhone: string; ownerEmail: string;
}

const MALE = "ხვადი";
const FEMALE = "ძუ";
const SPECIES = ["ძაღლი", "კატა", "სხვა"];

function PetCard({ pet, ownerProof, onHistory, onSaved }: {
  pet: CardPet; ownerProof?: string; onHistory: () => void; onSaved: () => void;
}) {
  const t = useTranslations("pages");
  const tf = useTranslations("features");
  const initial = useMemo(() => ({
    name: pet.name, pet: pet.species.trim(), variety: pet.breed, sex: pet.sex.trim(), color: pet.color,
    date: pet.birth, chip: pet.chip, chipd: pet.chipDate, cast: pet.cast, castdate: pet.castDate,
    weight: pet.weight, died: pet.died, diedOn: pet.diedOn, notes: pet.notes,
  }), [pet]);
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { data: unpaid } = useUnpaidProcedures(pet.id);
  const debt = round2((unpaid?.data ?? []).reduce((s, r) => s + (parseFloat(r.price) || 0), 0));

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setSaved(false);
    setF((prev) => ({ ...prev, [k]: v }));
  };
  const dirty = (Object.keys(f) as (keyof typeof f)[]).some((k) => f[k] !== initial[k]);
  const isDate = (v: string) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v);
  const valid = f.name.trim() && f.pet && isDate(f.date) && isDate(f.chipd) && isDate(f.castdate) && isDate(f.diedOn)
    && (!f.weight || /^\d{1,3}([.,]\d{1,2})?$/.test(f.weight.trim()));
  const age = ageParts(f.date);
  const neutered = f.cast !== "";

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await apiRequest("PUT", `/pets/${pet.id}`, f);
      setSaved(true);
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : tf("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {err && <div className="mb-4"><Notice>{err}</Notice></div>}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Photo, owner, chip */}
        <section className={`${pageCard} p-5 lg:col-span-3`}>
          <div className={`mx-auto flex aspect-square w-full max-w-[12rem] items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/60 text-6xl ${f.died ? "opacity-50 grayscale" : ""}`}>
            {speciesEmoji(f.pet)}
          </div>

          <div className={`mt-4 rounded-xl px-3 py-2.5 text-center text-sm ${debt > 0 ? "bg-red-50 ring-1 ring-red-100" : "bg-primary/[0.06]"}`}>
            <span className="font-semibold text-primary-dark">{t("owner")}: </span>
            {pet.ownerPersonalId ? (
              <Link href={ownerHref(pet.ownerPersonalId)} className="font-semibold text-primary hover:underline">{pet.ownerName || pet.ownerPersonalId}</Link>
            ) : (
              <span className="font-semibold text-primary-dark">{pet.ownerName || "—"}</span>
            )}
            {debt > 0 && <span className="ml-1 font-bold text-red-700">(−{debt} ₾)</span>}
          </div>

          {pet.ownerPhone && (
            <div className="mt-3 text-center">
              <p className="text-xs font-medium text-foreground-muted">{t("ownerPhones")}:</p>
              <PhoneLink phone={pet.ownerPhone} className="mt-0.5 text-sm" />
            </div>
          )}

          <label className="mt-4 block">
            <span className={fieldLabel}>{t("chipNumber")}:</span>
            <input className={field} value={f.chip} onChange={(e) => set("chip", e.target.value)} />
          </label>

          {pet.ownerPersonalId && <OtherPets personalId={pet.ownerPersonalId} currentPetId={pet.id} />}
        </section>

        {/* Main details */}
        <section className={`${pageCard} p-5 lg:col-span-4`}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <label className="block">
              <span className={fieldLabel}>{tf("species")}: <span className="text-red-500">*</span></span>
              <select className={field} value={f.pet} onChange={(e) => set("pet", e.target.value)}>
                {!SPECIES.includes(f.pet) && <option value={f.pet}>{f.pet}</option>}
                <option value="ძაღლი">{tf("dog")}</option>
                <option value="კატა">{tf("cat")}</option>
                <option value="სხვა">{tf("otherSpecies")}</option>
              </select>
            </label>
            <label className="block">
              <span className={fieldLabel}>{tf("name")}: <span className="text-red-500">*</span></span>
              <input className={field} value={f.name} onChange={(e) => set("name", e.target.value)} />
            </label>
            <div>
              <span className={fieldLabel}>{t("owner")}:</span>
              {pet.ownerPersonalId ? (
                <Link href={ownerHref(pet.ownerPersonalId)} className={`${field} block truncate bg-gray-50/70 text-primary hover:border-primary/40`}>
                  {pet.ownerName || pet.ownerPersonalId}
                </Link>
              ) : (
                <p className={`${field} bg-gray-50/70`}>{pet.ownerName || "—"}</p>
              )}
            </div>
            <label className="block">
              <span className={fieldLabel}>{tf("color")}:</span>
              <input className={field} value={f.color} onChange={(e) => set("color", e.target.value)} />
            </label>
            <label className="col-span-2 block">
              <span className={fieldLabel}>{tf("breed")}:</span>
              <input className={field} value={f.variety} onChange={(e) => set("variety", e.target.value)} />
            </label>
            <label className="block">
              <span className={fieldLabel}>{tf("chipDate")}:</span>
              <input type="date" className={field} value={f.chipd} onChange={(e) => set("chipd", e.target.value)} />
            </label>
            <label className="block">
              <span className={fieldLabel}>{t("weight")}:</span>
              <span className="relative block">
                <input
                  inputMode="decimal"
                  className={`${field} pr-10`}
                  value={f.weight}
                  onChange={(e) => set("weight", e.target.value.replace(/[^\d.,]/g, ""))}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 mt-0.5 -translate-y-1/2 text-sm text-foreground-muted">{t("kg")}</span>
              </span>
            </label>
          </div>
        </section>

        {/* Recent visits + add visit */}
        <section className={`${pageCard} flex flex-col p-5 lg:col-span-5 lg:row-span-2`}>
          <RecentVisits petId={pet.id} onHistory={onHistory} />
          <label className="mt-4 block">
            <span className={fieldLabel}>{t("notes")}:</span>
            <textarea
              rows={3}
              className={`${field} resize-y`}
              placeholder={t("notesPlaceholder")}
              maxLength={2000}
              value={f.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
            <span className="mt-1 block text-[11px] text-foreground-muted/70">{t("notesClinicOnly")}</span>
          </label>
          <Link
            href={visitHref(pet.id, ownerProof)}
            className="mt-4 flex items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary/25 bg-primary/[0.03] px-4 py-7 text-xl font-semibold text-primary transition-colors hover:border-primary/50 hover:bg-primary/[0.07]"
          >
            <span className="text-3xl font-light leading-none">+</span>
            {t("addVisit")}
          </Link>
        </section>

        {/* Sex, neutering, birth, age */}
        <section className={`${pageCard} p-5 lg:col-span-7`}>
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <div>
              <span className={fieldLabel}>{tf("sex")}:</span>
              <div className="mt-2 flex gap-5">
                <Radio checked={f.sex === MALE} onChange={() => set("sex", MALE)} label={tf("male")} />
                <Radio checked={f.sex === FEMALE} onChange={() => set("sex", FEMALE)} label={tf("female")} />
              </div>
            </div>
            <div>
              <span className={fieldLabel}>{t("neutered")}:</span>
              <div className="mt-2 flex gap-5">
                <Radio
                  checked={neutered}
                  onChange={() => set("cast", f.sex === FEMALE ? "სტერილიზაცია" : "კასტრაცია")}
                  label={t("yes")}
                />
                <Radio checked={!neutered} onChange={() => { set("cast", ""); set("castdate", ""); }} label={t("no")} />
              </div>
            </div>
            <label className="block">
              <span className={fieldLabel}>{tf("birthDate")}:</span>
              <input type="date" className={field} value={f.date} onChange={(e) => set("date", e.target.value)} />
            </label>
            <div>
              <span className={fieldLabel}>{t("age")}:</span>
              <div className="mt-1.5 flex items-center gap-2">
                {([["y", t("yearsShort")], ["m", t("monthsShort")], ["d", t("daysShort")]] as const).map(([k, unit]) => (
                  <span key={k} className="flex items-center gap-1.5">
                    <span className="flex h-[42px] w-12 items-center justify-center rounded-xl border border-gray-200 bg-gray-50/70 text-sm font-semibold tabular-nums text-primary-dark">
                      {age ? age[k] : "—"}
                    </span>
                    <span className="text-sm font-medium text-foreground-muted">{unit}</span>
                  </span>
                ))}
              </div>
            </div>
            {neutered && (
              <label className="block">
                <span className={fieldLabel}>{tf("neuteredDate")}:</span>
                <input type="date" className={field} value={f.castdate} onChange={(e) => set("castdate", e.target.value)} />
              </label>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-gray-100 pt-4">
            <label className="inline-flex cursor-pointer items-center gap-2.5 pb-2.5 text-sm text-primary-dark">
              <input
                type="checkbox"
                className="h-5 w-5 cursor-pointer rounded-md border-gray-300 accent-red-600"
                checked={f.died}
                onChange={(e) => { set("died", e.target.checked); if (!e.target.checked) set("diedOn", ""); }}
              />
              {t("died")}
            </label>
            {f.died && (
              <label className="block min-w-[12rem] flex-1 sm:max-w-[16rem]">
                <span className={fieldLabel}>{t("diedDate")}:</span>
                <input type="date" max={new Date().toISOString().slice(0, 10)} className={`${field} border-red-200`} value={f.diedOn} onChange={(e) => set("diedOn", e.target.value)} />
              </label>
            )}
          </div>
        </section>
      </div>

      {/* Save bar */}
      {(dirty || saved) && (
        <div className="sticky bottom-4 z-30 mt-4">
          <div className="flex items-center justify-end gap-3 rounded-2xl border border-gray-100 bg-white/95 px-5 py-3 shadow-[0_12px_32px_rgba(15,23,42,0.12)] backdrop-blur">
            {saved && !dirty ? (
              <span className="text-sm font-semibold text-emerald-600">✓ {tf("saved")}</span>
            ) : (
              <>
                <span className="mr-auto text-sm text-foreground-muted">{t("unsaved")}</span>
                <button type="button" onClick={() => setF(initial)} className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-semibold text-foreground-muted hover:bg-gray-50 cursor-pointer">
                  {tf("cancel")}
                </button>
                <button type="button" onClick={save} disabled={busy || !valid} className="rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50 cursor-pointer">
                  {busy ? tf("saving") : tf("save")}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Radio({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="radio" aria-checked={checked} onClick={onChange} className="inline-flex items-center gap-2 text-sm text-primary-dark cursor-pointer">
      <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${checked ? "border-primary" : "border-gray-300"}`}>
        {checked && <span className="h-3 w-3 rounded-full bg-primary" />}
      </span>
      {label}
    </button>
  );
}

/* The last visit days at this clinic, with what was done and whether it is paid. */
function RecentVisits({ petId, onHistory }: { petId: string; onHistory: () => void }) {
  const t = useTranslations("pages");
  const locale = useLocale();
  const { data, isLoading } = usePetProcedures(petId);
  const days = useMemo(() => {
    const byDate = new Map<string, { date: string; names: string[]; total: number; unpaid: boolean }>();
    for (const r of data?.data ?? []) {
      const d = byDate.get(r.date) ?? { date: r.date, names: [], total: 0, unpaid: false };
      d.names.push(localizeProcedureType(r.tpname, locale));
      d.total = round2(d.total + (parseFloat(r.price) || 0));
      d.unpaid ||= r.phone !== "1";
      byDate.set(r.date, d);
    }
    return [...byDate.values()].slice(0, 6);
  }, [data, locale]);

  return (
    <div className="flex-1">
      <div className="mb-3 flex items-center justify-between">
        <h2 className={sectionTitle}>{t("recentVisits")}</h2>
        {days.length > 0 && (
          <button type="button" onClick={onHistory} className="text-xs font-semibold text-primary hover:underline cursor-pointer">{t("allHistory")} →</button>
        )}
      </div>
      {isLoading ? (
        <div className="space-y-2"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
      ) : days.length === 0 ? (
        <p className="rounded-xl bg-gray-50 px-4 py-8 text-center text-sm text-foreground-muted">{t("noVisits")}</p>
      ) : (
        <ul className="space-y-2">
          {days.map((d) => (
            <li key={d.date}>
              <button type="button" onClick={onHistory} className="flex w-full items-start gap-3 rounded-xl border border-gray-100 px-3.5 py-2.5 text-left transition-colors hover:border-primary/25 hover:bg-primary/[0.03] cursor-pointer">
                <span className="mt-0.5 shrink-0 rounded-lg bg-primary/[0.07] px-2 py-1 text-xs font-bold tabular-nums text-primary">{d.date}</span>
                <span className="min-w-0 flex-1 text-sm text-primary-dark">{d.names.join(", ")}</span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-semibold tabular-nums text-primary-dark">{d.total} ₾</span>
                  <span className={`text-[11px] font-semibold ${d.unpaid ? "text-red-600" : "text-emerald-600"}`}>{d.unpaid ? t("unpaid") : t("paid")}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* The owner's other pets, one click away. */
function OtherPets({ personalId, currentPetId }: { personalId: string; currentPetId: string }) {
  const t = useTranslations("pages");
  const locale = useLocale();
  const { data: owner } = useOwnerDetail(personalId || null);
  const others = (owner?.pets ?? []).filter((p) => String(p.id) !== currentPetId);
  if (!others.length) return null;
  return (
    <div className="mt-4 border-t border-gray-100 pt-3">
      <p className={`${sectionTitle} mb-1.5`}>{t("otherPets")}</p>
      <ul className="space-y-0.5">
        {others.map((p) => (
          <li key={p.id}>
            <Link href={petHref(p.id, personalId)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-50">
              <span>{speciesEmoji(p.species)}</span>
              <span className="font-semibold text-primary-dark">{p.name}</span>
              <span className="truncate text-xs text-foreground-muted">{localizeSpeciesValue(p.species, locale)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
