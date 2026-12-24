"use client";
import {useSearchParams} from "next/navigation";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { apiRequest } from "@/lib/api/request";
import { useOwnerDetail, usePetDetail } from "@/lib/hooks/useClinicData";
import { usePermissions,type ProcedureRow, usePetProcedures, useUnpaidProcedures } from "@/lib/hooks/useClinicFeatures";
import { localizeProcedureType, localizeSex, localizeSpeciesValue, speciesEmoji, speciesKey } from "@/lib/utils/localize";
import { ageParts, ownerHref, petHref, visitHref } from "@/lib/utils/routes";
import { PetFiles, PetRecords } from "../pet/PetRecords";
import { AllergiesPanel, BookAppointmentModal, CertificateModal, PetAppointments } from "../pet/PetExtras";
import { Form100 } from "../pet/Form100";
import { LabTab } from "../pet/LabTab";
import { ProcedureTab } from "../pet/ProcedureTab";
import { Notice } from "@/components/ui/kit";
import { PageHeader, PhoneLink, Skeleton, Tabs, pageCard, sectionTitle } from "./PageChrome";
import { useRegister } from "../FiscalCheckout";

const filters = {
  vaccination: 1, ecto: 11, deworm: 12, lab: "lab", surgery: 110, chip: 115, history: undefined,
} as const;
type Tab = keyof typeof filters | "card" | "files" | "allergies" | "appointments";

const field = "mt-1 min-w-0 w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-base md:text-sm text-primary-dark transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15";
const cardGrid = "grid items-stretch @min-[620px]:grid-cols-[minmax(0,4fr)_minmax(0,6fr)] @min-[920px]:grid-cols-[minmax(0,26fr)_minmax(0,36fr)_minmax(0,38fr)]";
const visitsColumn = "@min-[620px]:col-span-2 @min-[920px]:col-span-1";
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
  const guard = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    const check = (e: Event) => {
      if (guard.current && !guard.current()) e.preventDefault();
    };
    window.addEventListener("vetapp-alert-open", check);
    return () => window.removeEventListener("vetapp-alert-open", check);
  }, []);
  const access=usePermissions();
  const query = useSearchParams();
  const [tab, setTab] = useState<Tab>(()=>query.get("checkout")==="1"?"history":query.has("appointments")?"appointments":"card");
  const [focus, setFocus] = useState<ProcedureRow>();
  const [savedAt, setSavedAt] = useState(0);
  useEffect(() => {
    if (!savedAt) return;
    const timer = window.setTimeout(() => setSavedAt(0), 3000);
    return () => window.clearTimeout(timer);
  }, [savedAt]);
  const locale=useLocale();
  const [labKey,newLab]=useState(0);
  const [formOpen,openForm]=useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="@container mx-auto max-w-[1680px] px-3 py-3 sm:px-4">
        <Skeleton className="mb-4 h-9 w-64" />
        <Skeleton className="mb-4 h-14 w-full rounded-2xl" />
        <div className={`${cardGrid} gap-3`}>
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className={`h-64 rounded-2xl ${visitsColumn}`} />
        </div>
      </div>
    );
  }
  if (isError || !pet) {
    return (
      <div className="@container mx-auto max-w-[1680px] px-3 py-3 sm:px-4">
        <PageHeader crumbs={[{ label: t("notFound") }]} />
        <div className={`${pageCard} p-10 text-center text-sm text-foreground-muted`}>{t("petNotFound")}</div>
      </div>
    );
  }

  const id = String(pet.id ?? petId);
  const sex = localizeSex(pet.sex, "ka");
  const neuteringLabel = sex === FEMALE ? t("spaying") : sex === MALE ? t("castration") : tf("neutered");
  const proof = ownerProof ?? (pet.ownerPersonalId || undefined);

  return (
    <div className="@container mx-auto flex min-h-[calc(100dvh-var(--dash-nav-h,0px))] max-w-[1680px] flex-col px-3 py-3 sm:px-4">
      <h1 className="sr-only">{pet.name} · {t("patientCard")}</h1>
      <PageHeader actions={(
        <div className="flex max-w-full flex-wrap gap-2 @max-[680px]:w-full @max-[380px]:[&>button]:px-2 @max-[380px]:[&>button]:text-xs">
          <button type="button" onClick={() => openForm(true)} className="rounded-lg border border-primary/30 bg-white px-3 py-1.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 cursor-pointer">
            {locale==="ka"?"ფორმა 100":locale==="ru"?"Форма 100":"Form 100"}
          </button>
          <button type="button" onClick={() => setCertOpen(true)} className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-primary-dark transition-colors hover:bg-gray-50 cursor-pointer">
            {tf("certificate")}
          </button>
          {access.procedures && tab !== "card" && tab !== "surgery" && tab !== "chip" && (
            <Link href={visitHref(id, ownerProof)} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-bold text-white transition-colors hover:bg-primary/90">
              + {t("addVisit")}
            </Link>
          )}
        </div>
      )} crumbs={[
        ...(pet.ownerPersonalId ? [{ label: pet.ownerName || pet.ownerPersonalId, href: ownerHref(pet.ownerPersonalId) }] : []),
        { label: pet.name },
      ]} />

      {savedAt > 0 && (
        <div key={savedAt} role="status" className="pointer-events-none fixed left-1/2 top-4 z-[80] w-max max-w-[94vw] [transform:translateX(-50%)] rounded-2xl bg-emerald-700 px-5 py-3 text-center text-sm font-semibold text-white shadow-lg motion-safe:animate-[toast-in_0.3s_ease-out]">
          ✓ {t("savedInfo")}
        </div>
      )}
      <Tabs<Tab>
        value={tab}
        onChange={(next) => { if (next !== tab && guard.current && !guard.current()) return; setFocus(undefined); setTab(next); }}
        tabs={[
          ["card", t("cardTab")], ["vaccination", t("vaccinationTab")],
          ["ecto", t("ectoTab")], ["deworm", t("dewormTab")],
          ["lab", t("labTab")], ["surgery", t("surgeryTab")],
          ["chip", t("chipping")], ["history", t("visitsTab")], ["files", t("filesTab")],
          ["allergies", tf("allergies")], ["appointments", tf("appointments")],
        ]}
      />

      <div className={tab === "card" ? "flex flex-1 flex-col" : "hidden"}>
        <PetCard
          key={JSON.stringify([pet.name, pet.species, pet.breed, pet.sex, pet.color, pet.birth, pet.chip, pet.chipDate, pet.cast, pet.castDate, pet.weight, pet.died, pet.diedOn, pet.notes])}
          pet={{
            id, name: pet.name, species: pet.species, breed: pet.breed, sex: pet.sex, color: pet.color,
            birth: pet.birth ?? "", chip: pet.chip, chipDate: pet.chipDate ?? "", cast: pet.cast ?? "", castDate: pet.castDate ?? "",
            weight: pet.weight ?? "", died: !!pet.died, diedOn: pet.diedOn ?? "", notes: pet.notes ?? "",
            ownerName: pet.ownerName, ownerPersonalId: pet.ownerPersonalId, ownerPhone: pet.ownerPhone, ownerEmail: pet.ownerEmail,
          }}
          ownerProof={ownerProof}
          onHistory={(record) => { setFocus(record); setTab(record?.tp === 115 ? "chip" : record?.tp === 110 ? "surgery" : "history"); }}
          onSaved={() => {
            setSavedAt(Date.now());
            qc.invalidateQueries({ queryKey: ["clinic-pet", petId] });
            qc.invalidateQueries({ queryKey: ["clinic-pets"] });
            if (pet.ownerPersonalId) qc.invalidateQueries({ queryKey: ["clinic-owner", pet.ownerPersonalId] });
          }}
        />
      </div>

      {tab === "files" && (
        <section className={`${pageCard} p-4`}>
          <PetFiles petId={id} />
        </section>
      )}
      {access.procedures && (tab === "vaccination" || tab === "ecto" || tab === "deworm") && !focus && (
        <ProcedureTab
          guard={guard}
          key={tab}
          tp={filters[tab]}
          pet={pet}
          petId={id}
          species={speciesKey(pet.species)}
          ownerProof={proof}
          title={t(`${tab}Tab`)}
          neuteringLabel={neuteringLabel}
          onDone={() => { setFocus(undefined); setTab("card"); }}
        />
      )}
      {access.procedures && tab === "lab" && <LabTab key={labKey} another={()=>newLab(k=>k+1)} pet={pet} petId={id} owner={proof} guard={guard} done={() => setTab("card")} neuteringLabel={neuteringLabel} />}
      {(!access.procedures||tab !== "lab") && tab !== "card" && tab !== "files" && tab !== "allergies" && tab !== "appointments" && !(access.procedures && (tab === "vaccination" || tab === "ecto" || tab === "deworm") && !focus) && (
        <section className={`${pageCard} p-5`}>
          {access.procedures && tab === "chip" && (
            <Link href={visitHref(id, ownerProof, 115)} className="mb-4 mr-4 inline-flex items-center rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary/90">
              + {pet.chip ? t("repeatChip") : t("chipping")}
            </Link>
          )}
          {focus && <button type="button" className="mb-4 text-sm font-semibold text-primary hover:underline" onClick={() => { setFocus(undefined); setTab("history"); }}>← {t("allHistory")}</button>}
          <PetRecords neuteringLabel={neuteringLabel} key={tab + (focus?.id ?? "")} filter={filters[tab]} focus={focus} petId={id} species={speciesKey(pet.species)} />
        </section>
      )}
      {tab === "allergies" && (
        <section className={`${pageCard} p-5`}>
          <AllergiesPanel petId={id} ownerId={pet.ownerPersonalId} />
        </section>
      )}
      {tab === "appointments" && (
        <section className={`${pageCard} p-5`}>
          {access.bookings&&<button type="button" onClick={() => setBookOpen(true)} className="mb-3 rounded-lg border border-primary/30 bg-white px-3 py-1.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 cursor-pointer">
            {tf("bookAppointment")}
          </button>}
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
      {formOpen && <Form100 pet={pet} close={()=>openForm(false)} />}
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
  pet: CardPet; ownerProof?: string; onHistory: (record?: ProcedureRow) => void; onSaved: () => void;
}) {
  const t = useTranslations("pages");
  const tf = useTranslations("features");
  const locale = useLocale();
  const access=usePermissions();
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const initial = useMemo(() => ({
    name: pet.name, pet: pet.species.trim(), variety: pet.breed, sex: localizeSex(pet.sex, "ka"), color: pet.color,
    date: pet.birth, chip: pet.chip, chipd: pet.chipDate, cast: pet.cast, castdate: pet.castDate,
    weight: pet.weight, died: pet.died, diedOn: pet.diedOn, notes: pet.notes,
  }), [pet]);
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { data: owner } = useOwnerDetail(pet.ownerPersonalId || null);
  // Filter on the server so an older procedure remains accessible beyond page one.
  const chipRecord = usePetProcedures(pet.id, 1, 115).data?.data[0];
  const castRecord = usePetProcedures(pet.id, 1, 110).data?.data[0];
  const castLabel = f.sex === FEMALE ? t("spaying") : f.sex === MALE ? t("castration") : tf("neutered");
  const procedureLink = (record: ProcedureRow, label: string) => (
    <button type="button" onClick={() => onHistory(record)}
      className="mt-[calc(0.5rem_+_var(--room,0px))] flex w-full flex-wrap items-center justify-between gap-1 rounded-xl bg-primary/5 px-3 py-2 text-left text-xs font-semibold text-primary hover:bg-primary/10 hover:underline">
      <span>{label}</span><time dateTime={record.date}>{record.date} →</time>
    </button>
  );
  const { data: unpaid } = useUnpaidProcedures(pet.id);
  const debt = round2((unpaid?.data ?? []).reduce((s, r) => s + (parseFloat(r.price) || 0), 0));

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((prev) => ({ ...prev, [k]: v }));
  };
  const dirty = (Object.keys(f) as (keyof typeof f)[]).some((k) => f[k] !== initial[k]);
  const isDate = (v: string) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v);
  const valid = f.name.trim() && f.pet && isDate(f.date) && isDate(f.chipd) && isDate(f.castdate) && isDate(f.diedOn)
    && (!f.weight || /^\d{1,3}([.,]\d{1,2})?$/.test(f.weight.trim()));
  const age = ageParts(f.date);
  const neutered = !!castRecord || f.cast !== "";
  const selectSex = (sex: string) => {
    set("sex", sex);
    if (f.cast) set("cast", sex === FEMALE ? "სტერილიზაცია" : "კასტრაცია");
  };

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const changes = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== initial[k as keyof typeof f]));
      await apiRequest("PUT", `/pets/${pet.id}`, changes);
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
      <div className={`${cardGrid} ${pageCard} @min-[920px]:grow @min-[920px]:[--room:clamp(0px,calc(5dvh_-_36px),14px)] @min-[920px]:[&>section]:py-[calc(1rem_+_var(--room))]`}>
        {/* Photo, owner, chip */}
        <fieldset disabled={access.employee} className="min-w-0 p-4 [overflow-wrap:anywhere]">
          <div className="flex items-center gap-3">
            <div aria-hidden="true" className={`flex size-[72px] shrink-0 items-center justify-center rounded-xl bg-primary/5 text-4xl ${f.died ? "opacity-50 grayscale" : ""}`}>
              {speciesEmoji(f.pet)}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-primary-dark">{f.name || pet.name}</h2>
              <p className="text-sm text-foreground-muted">{f.variety || localizeSpeciesValue(f.pet, locale)}</p>
              {age && <p className="text-xs text-foreground-muted" title={t("age")}>{age.y} {t("yearsShort")} {age.m} {t("monthsShort")} {age.d} {t("daysShort")}</p>}
            </div>
          </div>
          <div className="mt-[calc(0.75rem_+_var(--room,0px))] flex flex-wrap items-center justify-between gap-1 border-t border-gray-100 pt-2 text-sm font-semibold">
            {pet.ownerPersonalId ? (
              <Link href={ownerHref(pet.ownerPersonalId)} className="text-primary hover:underline">{pet.ownerName || pet.ownerPersonalId} ↗</Link>
            ) : <span>{pet.ownerName || "—"}</span>}
            {debt > 0 && <span className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-700">−{debt} {currency}</span>}
          </div>
          <div role="group" aria-label={t("ownerPhones")} className="flex flex-col items-start">
            {pet.ownerPhone && <PhoneLink phone={pet.ownerPhone} className="py-1 text-sm" />}
            {owner?.additionalPhones?.map((phone) => (
              <PhoneLink key={phone} phone={phone} className="py-1 text-sm" />
            ))}
          </div>
          <label className="mt-2 block">
            <span className={fieldLabel}>{t("chipNumber")}:</span>
            <input className={field} inputMode="numeric" value={f.chip} onChange={(e) => set("chip", e.target.value.replace(/\D/g,""))} />
          </label>

          {chipRecord ? procedureLink(chipRecord, t("chipping")) : (
            <label className="mt-3 block">
              <span className={fieldLabel}>{tf("chipDate")}:</span>
              <input type="date" className={field} value={f.chipd} onChange={(e) => set("chipd", e.target.value)} />
            </label>
          )}

          <div className="grid gap-2">
            <div>
              {castRecord ? procedureLink(castRecord, castLabel) : (
                <>
                  <span className={fieldLabel}>{castLabel}:</span>
                  <div className="mt-2 flex gap-5">
                    <Radio
                      checked={neutered}
                      onChange={() => set("cast", f.sex === FEMALE ? "სტერილიზაცია" : "კასტრაცია")}
                      label={t("yes")}
                    />
                    <Radio checked={!neutered} onChange={() => { set("cast", ""); set("castdate", ""); }} label={t("no")} />
                  </div>
                </>
              )}
            </div>
            {neutered && !castRecord && (
              <label className="block">
                <span className={fieldLabel}>{castLabel} · {tf("date")}:</span>
                <input type="date" className={field} value={f.castdate} onChange={(e) => set("castdate", e.target.value)} />
              </label>
            )}
          </div>

          {pet.ownerPersonalId && <OtherPets personalId={pet.ownerPersonalId} currentPetId={pet.id} />}
        </fieldset>

        {/* Main details */}
        <fieldset disabled={access.employee} className="min-w-0 border-t border-gray-200 p-4 @min-[620px]:border-t-0 @min-[620px]:border-l">
          <div className="grid grid-cols-2 gap-x-3 gap-y-[calc(0.5rem_+_var(--room,0px))] [&>*]:min-w-0">
            <label className="block">
              <span className={fieldLabel}>{tf("species")}: <span className="text-red-500">*</span></span>
              <span className="relative mt-1 block">
                <select className={`${field} mt-0! block cursor-pointer appearance-none pr-10`} value={f.pet} onChange={(e) => set("pet", e.target.value)}>
                  {!SPECIES.includes(f.pet) && <option value={f.pet}>{f.pet}</option>}
                  <option value="ძაღლი">{tf("dog")}</option>
                  <option value="კატა">{tf("cat")}</option>
                  <option value="სხვა">{tf("otherSpecies")}</option>
                </select>
                <svg aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3.5 my-auto size-4 text-primary-dark" viewBox="0 0 16 16" fill="none">
                  <path d="m3 5.5 5 5 5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </label>
            <label className="block">
              <span className={fieldLabel}>{tf("name")}: <span className="text-red-500">*</span></span>
              <input className={field} value={f.name} onChange={(e) => set("name", e.target.value)} />
            </label>
            <label className="block">
              <span className={fieldLabel}>{tf("birthDate")}:</span>
              <input type="date" className={field} value={f.date} onChange={(e) => set("date", e.target.value)} />
            </label>
            <label className="block">
              <span className={fieldLabel}>{tf("color")}:</span>
              <input className={field} value={f.color} onChange={(e) => set("color", e.target.value)} />
            </label>
            <label className="col-span-2 block">
              <span className={fieldLabel}>{tf("breed")}:</span>
              <input className={field} value={f.variety} onChange={(e) => set("variety", e.target.value)} />
            </label>
            <div>
              <span className={fieldLabel}>{tf("sex")}:</span>
              <div className="mt-2 flex flex-wrap gap-2">
                <Radio checked={f.sex === MALE} onChange={() => selectSex(MALE)} label={tf("male")} />
                <Radio checked={f.sex === FEMALE} onChange={() => selectSex(FEMALE)} label={tf("female")} />
              </div>
            </div>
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
          <label className="mt-2 flex flex-col">
            <span className={fieldLabel}>{t("notes")}:</span>
            <textarea
              rows={3}
              className={`${field} resize-y @min-[920px]:min-h-[calc(4.625rem_+_4_*_var(--room))]`}
              placeholder={t("notesPlaceholder")}
              maxLength={2000}
              value={f.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
            <span className="mt-1 block text-[11px] text-foreground-muted/70">{t("notesClinicOnly")}</span>
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-primary-dark">
              <input
                type="checkbox"
                className="h-4 w-4 cursor-pointer rounded-md border-gray-300 accent-red-600"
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
        </fieldset>

        {/* Recent visits + add visit */}
        <section className={`min-w-0 border-t border-gray-200 p-4 @min-[920px]:border-t-0 @min-[920px]:border-l ${visitsColumn}`}>
          <RecentVisits neuteringLabel={castLabel} petId={pet.id} onHistory={() => onHistory()} />
          {access.procedures&&<Link
            href={visitHref(pet.id, ownerProof)}
            className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
          >
            <span aria-hidden="true" className="text-lg leading-none">+</span>
            {t("addVisit")}
          </Link>}
        </section>
      </div>

      {/* Save bar */}
      {dirty && (
        <div className="sticky bottom-4 z-30 mt-4">
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl border border-gray-100 bg-white/95 px-3 py-2 shadow-[0_12px_32px_rgba(15,23,42,0.12)] backdrop-blur">
            <span className="mr-auto text-sm text-foreground-muted">{t("unsaved")}</span>
            <button type="button" onClick={() => setF(initial)} className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-semibold text-foreground-muted hover:bg-gray-50 cursor-pointer">
              {tf("cancel")}
            </button>
            <button type="button" onClick={save} disabled={busy || !valid} className="rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50 cursor-pointer">
              {busy ? tf("saving") : tf("save")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Radio({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="radio" aria-checked={checked} onClick={onChange} className="inline-flex min-h-7 items-center gap-1.5 text-sm text-primary-dark cursor-pointer">
      <span className={`flex h-4 w-4 items-center justify-center rounded-full border-2 transition-colors ${checked ? "border-primary" : "border-gray-300"}`}>
        {checked && <span className="h-2 w-2 rounded-full bg-primary" />}
      </span>
      {label}
    </button>
  );
}

/* The last visit days at this clinic, with what was done and whether it is paid. */
function RecentVisits({ petId, onHistory, neuteringLabel }: { neuteringLabel: string; petId: string; onHistory: () => void }) {
  const t = useTranslations("pages");
  const locale = useLocale();
  const { data, isLoading } = usePetProcedures(petId);
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const days = useMemo(() => {
    const byDate = new Map<string, { date: string; names: string[]; total: number; unpaid: boolean }>();
    for (const r of data?.data ?? []) {
      const d = byDate.get(r.date) ?? { date: r.date, names: [], total: 0, unpaid: false };
      d.names.push(r.tp === 110 ? neuteringLabel : localizeProcedureType(r.tpname, locale));
      d.total = round2(d.total + (parseFloat(r.price) || 0));
      d.unpaid ||= r.phone !== "1";
      byDate.set(r.date, d);
    }
    return [...byDate.values()].slice(0, 6);
  }, [data, locale, neuteringLabel]);

  return (
    <div>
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
              <button type="button" onClick={onHistory} className="flex w-full items-center gap-2 rounded-lg border border-gray-100 px-2 py-[calc(0.5rem_+_var(--room,0px))] text-left transition-colors hover:border-primary/25 hover:bg-primary/[0.03] cursor-pointer">
                <span className="mt-0.5 shrink-0 rounded-lg bg-primary/[0.07] px-2 py-1 text-xs font-bold tabular-nums text-primary">{d.date}</span>
                <span className="min-w-0 flex-1 text-sm text-primary-dark [overflow-wrap:anywhere]">{d.names.join(", ")}</span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-semibold tabular-nums text-primary-dark">{d.total} {currency}</span>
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
  const { data: owner } = useOwnerDetail(personalId || null);
  const others = (owner?.pets ?? []).filter((p) => String(p.id) !== currentPetId);
  if (!others.length) return null;
  return (
    <div className="mt-[calc(0.75rem_+_var(--room,0px))] border-t border-gray-100 pt-2">
      <p className={`${sectionTitle} mb-1.5`}>{t("otherPets")}</p>
      <ul className="flex flex-wrap gap-1">
        {others.map((p) => (
          <li key={p.id}>
            <Link href={petHref(p.id, personalId)} className="flex items-center gap-1 rounded-lg bg-primary/5 px-2 py-1.5 text-sm hover:bg-primary/10">
              <span>{speciesEmoji(p.species)}</span>
              <span className="font-semibold text-primary-dark">{p.name}</span>

            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
