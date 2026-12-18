"use client";
import {createPortal, flushSync} from "react-dom";
import { presetQuantity, quantityPrice } from "@/lib/utils/visitQuantity";

import { usePermissions } from "@/lib/hooks/useClinicFeatures";

import { useMemo, useState, useImperativeHandle, type Ref } from "react";
import { useLocale, useTranslations } from "next-intl";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { getStoredSession } from "@/lib/utils/session";
import { useOwnerDetail } from "@/lib/hooks/useClinicData";
import { useProcedureForms, type ProcedureForm } from "@/lib/hooks/useProcedureData";
import {StockBatch,batches} from "../StockBatch";
import { useProducts, usePrices, useStaff, useInvalidatePet, type PriceItem, type ProcedureRow } from "@/lib/hooks/useClinicFeatures";
import { localizeSex, localizeSpeciesValue, speciesEmoji } from "@/lib/utils/localize";
import { ageParts } from "@/lib/utils/routes";
import type { PetDetail } from "@/lib/types/api";
import { ConfirmButton, Notice, inputClass, labelClass } from "@/components/ui/kit";
import { ProcedureFieldInputs, detailIssue, fieldLabel, missingFields, quantityText, withDependents } from "../ProcedureFieldInputs";
import { matchesSpecies } from "../VisitItems";
import { useRegister } from "../FiscalCheckout";
import { PetRecords, PayUnpaidModal } from "./PetRecords";
import { PhoneLink, pageCard, sectionTitle } from "../pages/PageChrome";

/*
 * One procedure kind of the patient card — vaccination (tp 1),
 * ectoparasite prevention (11) or dehelminization (12) — laid out like
 * JetVet's visit page: the patient on the left, the form on the right,
 * the actions under it and this kind's history below.
 *
 * Deworming and ectoparasite products are one searchable field here.
 * The legacy row keeps them in per-kind column pairs (a list choice, or
 * "სხვა" plus the typed name), so the field is mapped onto those columns
 * on save and read back from them on edit — the old site and the owner
 * app keep showing the record as before.
 */

export type ProcedureTabTp = 1 | 11 | 12;

const OTHER = "სხვა";
const PRICE_RE = /^\d{1,9}(\.\d{1,2})?$/;
const QTY_RE = /^\d{1,5}([.,]\d{1,3})?$/;

/** The listed spelling of a product typed in any case, or the text as typed. */
function canonical(drug: string, options: string[]): string {
  const n = drug.toLowerCase();
  return options.find((o) => o.toLowerCase() === n) ?? drug;
}

/** The units that tell which kind of ectoparasite product a typed name is. */
const ECTO_GROUP_BY_UNIT: Record<string, string> = { "პიპეტი": "წვეთები", "აბი": "აბები", "საყელო": "საყელო", "მლ": "სპრეი" };

interface DrugColumns {
  /** Columns the product field replaces in the form. */
  columns: string[];
  /** Every product the form lists, for the search. */
  options: string[];
  /** Row values for a product (clears the other kinds' columns). */
  write: (drug: string, unit: string, original?: Record<string, string>) => Record<string, string>;
  /** The product a saved row holds (the first, when an old row has several). */
  read: (row: Record<string, string>) => string;
  /** Every product a saved row holds. */
  all: (row: Record<string, string>) => string[];
}

/** How a form stores its product, or null when it is a plain field (vaccines, other species). */
function drugColumns(form: ProcedureForm | undefined): DrugColumns | null {
  if (!form) return null;
  if (form.tp === 12) {
    const deh = form.fields.find((f) => f.column === "deh");
    if (!deh) return null;
    const listed = (deh.options ?? []).filter((o) => o !== OTHER);
    return {
      columns: ["deh", "vac"],
      options: listed,
      write: (typed) => {
        const drug = canonical(typed, listed);
        return listed.includes(drug) ? { deh: drug, vac: "" } : { deh: OTHER, vac: drug };
      },
      read: (row) => (row.deh === OTHER ? row.vac ?? "" : row.deh || row.vac || ""),
      all: (row) => [row.deh === OTHER ? row.vac ?? "" : row.deh || row.vac || ""].filter(Boolean),
    };
  }
  if (form.tp === 11) {
    // Each kind is a list (select) followed by its free-text name.
    const groups: { group: string; select: string; text: string; options: string[] }[] = [];
    form.fields.forEach((f, i) => {
      const next = form.fields[i + 1];
      if (f.group && f.kind === "select" && next?.group === f.group && next.kind === "text") {
        groups.push({ group: f.group, select: f.column, text: next.column, options: (f.options ?? []).filter((o) => o !== OTHER) });
      }
    });
    if (!groups.length) return null;
    const columns = groups.flatMap((g) => [g.select, g.text]);
    const groupNames = (row: Record<string, string>) => groups
      .map((g) => (row[g.select] === OTHER ? row[g.text] ?? "" : row[g.select] || row[g.text] || ""))
      .filter(Boolean);
    return {
      columns,
      options: [...new Set(groups.flatMap((g) => g.options))],
      write: (typed, unit, original) => {
        // A legacy row can hold several products. Edit the first in its own
        // group, without moving it into an occupied group on a unit change.
        if (original && groupNames(original).length > 1) {
          const first = groups.find(g => original[g.select] || original[g.text])!;
          const drug = canonical(typed, first.options);
          if (drug === groupNames(original)[0]) return { [first.select]: original[first.select], [first.text]: original[first.text] };
          return first.options.includes(drug)
            ? { [first.select]: drug, [first.text]: "" }
            : { [first.select]: OTHER, [first.text]: drug };
        }
        const out = Object.fromEntries(columns.map((c) => [c, ""]));
        const drug = canonical(typed, groups.flatMap((g) => g.options));
        // The unit decides the kind first: "Bars" is both drops and a collar.
        const byUnit = groups.find((x) => x.group === ECTO_GROUP_BY_UNIT[unit]);
        const listed = byUnit?.options.includes(drug) ? byUnit : groups.find((g) => g.options.includes(drug));
        if (listed) out[listed.select] = drug;
        else {
          const g = byUnit ?? groups[0];
          out[g.select] = OTHER;
          out[g.text] = drug;
        }
        return out;
      },
      read: (row) => groupNames(row)[0] ?? "",
      all: (row) => groupNames(row),
    };
  }
  return null;
}

/** Ambiguous names and price ranges require explicit pricing. */
function listPrice(name: string, prices: PriceItem[] | undefined, unit?: string): string {
  const n = name.trim().toLowerCase();
  const matches = prices?.filter(p => (p.catalog?.product||p.name).trim().toLowerCase() === n);
  if (!n || matches?.length !== 1) return "";
  const listedUnit=matches[0].catalog?.unit;
  if (listedUnit && unit!==listedUnit) return "";
  if (!listedUnit && (unit==="მლ" || unit==="წვეთი")) return "";
  const price = matches[0].price.trim();
  return PRICE_RE.test(price) ? price : "";
}

function newAttempt() {
  return `proc-tab-${crypto.randomUUID()}`;
}

function round2(v: number) {
  return Math.round(v * 100) / 100;
}

interface Draft {
  date: string;
  vet: string;
  price: string;
  /** Typed by hand: the price list no longer fills it. */
  unitRate?:string;
  priceTouched: boolean;
  drug: string;
  values: Record<string, string>;
}

function emptyDraft(vet: string): Draft {
  return { date: todayGeorgia(), vet, price: "", priceTouched: false, drug: "", values: {} };
}

/** A draft with nothing typed in it (date and vet are always set). */
function isBlank(d: Draft): boolean {
  return !d.drug.trim() && !d.price.trim() && Object.values(d.values).every((v) => !v.trim());
}

export function ProcedureTab({
  tp, pet, petId, species, ownerProof, title, neuteringLabel, onDone, guard,
}: {
  guard: Ref<() => boolean>;
  tp: ProcedureTabTp;
  pet: PetDetail;
  petId: string;
  species: string;
  ownerProof?: string;
  /** The tab's name: "ვაქცინაცია" … */
  title: string;
  neuteringLabel: string;
  /** "Finish visit": back to the card. */
  onDone: () => void;
}) {
  const t = useTranslations("pages");
  const tf = useTranslations("features");
  const tv = useTranslations("visit");
  const fiscalText = useTranslations("fiscal");
  const locale = useLocale();
  const me = String(getStoredSession()?.user.id ?? "");
  const { data: forms } = useProcedureForms(species);
  const { data: staff } = useStaff();
  const { data: catalog } = usePrices();
  const stock=useProducts();
  const prices = catalog?.filter(x=>matchesSpecies(x,species)&&(!x.catalog||x.catalog.category==="drug"||x.catalog.category===(tp===1?"vaccine":tp===11?"ecto":"deworm")));
  const presets = catalog?.filter(x=>matchesSpecies(x,species)&&x.catalog?.category===(tp===1?"vaccine":tp===11?"ecto":"deworm"));
  const canCollect = usePermissions().payments;
  const register = useRegister(petId);
  const currency = register.data?.enabled ? "₽" : "₾";
  const invalidate = useInvalidatePet();
  const { refetch: refetchOwner, data: owner } = useOwnerDetail(pet.ownerPersonalId || null);
  const invalidateOwner = () => { if (pet.ownerPersonalId) void refetchOwner(); };

  const form = useMemo(() => forms?.find((f) => f.tp === tp), [forms, tp]);
  const drugs = useMemo(() => drugColumns(form), [form]);
  // The form without the product columns the search field replaces.
  const shownForm = useMemo<ProcedureForm | undefined>(
    () => (form && drugs ? { ...form, fields: form.fields.filter((f) => !drugs.columns.includes(f.column)) } : form),
    [form, drugs],
  );
  // For vaccines the product is the brand list; elsewhere the search field.
  const productOf = (d: Draft) => (drugs ? d.drug : (species === "other" ? d.values.vac : d.values.vacn) || "");

  const [draft, setDraft] = useState<Draft>(() => emptyDraft(me));
  const [saved, setSaved] = useState<ProcedureRow | null>(null);
  const [savedDraft, setSavedDraft] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [okAt, setOkAt] = useState(0);
  const [paying, setPaying] = useState(false);
  // One key per new record, so a retry after a lost response can't save it twice.
  const [attempt, setAttempt] = useState(newAttempt);

  const dirty = JSON.stringify(draft) !== savedDraft;
  const paid = saved?.phone === "1";

  /** Price from the price list × amount, unless the vet typed one. */
  const autoPrice = (d: Draft): Draft => {
    if (d.priceTouched || paid) return d;
    const unit = listPrice(productOf(d), prices,d.values.unit);
    // Not on the price list: don't keep a price filled for another product.
    if (!unit) return { ...d, price: "" };
    const typed = QTY_RE.test((d.values.quantity ?? "").trim()) ? parseFloat(d.values.quantity.replace(",", ".")) : 0;
    return { ...d, price: String(round2(parseFloat(unit) * (typed > 0 ? typed : 1))) };
  };
  const update = (next: Draft) => {
    if(next.unitRate && (productOf(next)!==productOf(draft)||next.values.unit!==draft.values.unit)) next={...next,unitRate:undefined,priceTouched:false,price:""};
    if(productOf(next)!==productOf(draft)){
      const rows=batches(stock.data,productOf(next),next.date,next.values.unit);
      const single=rows.length===1?rows[0]:undefined;
      next={...next,values:{...next.values,ser:single?.serial??"",expiry:single?.expiry??""}};
    }
    if(next.unitRate && next.values.quantity!==draft.values.quantity) next.price=quantityPrice(next.unitRate,next.values.quantity);
    setDraft(autoPrice(next));
  };
  const setValue = (col: string, v: string) => update({ ...draft, values: withDependents(form, { ...draft.values, [col]: v }, col) });

  // The record as opened: an old record may lack fields that are required
  // now — those don't block editing the rest of it.
  const baseline: Draft | null = saved && savedDraft ? JSON.parse(savedDraft) : null;
  const wasFilled = (v: string | undefined) => !baseline || !!v?.trim();

  // Validation: what still blocks saving, in the order shown.
  const missing = missingFields(draft.values, shownForm).filter((f) => wasFilled(baseline?.values[f.column]));
  const problems: string[] = [];
  if (!draft.date) problems.push(tf("date"));
  if (drugs && !draft.drug.trim() && wasFilled(baseline?.drug)) problems.push(tv("product"));
  for (const f of missing) problems.push(fieldLabel(f, tv));
  if (!draft.vet) problems.push(tf("vet"));
  // A paid record's price is fixed (and may be an old free-text one).
  const priceBad = !paid && !PRICE_RE.test(draft.price.trim());
  if (priceBad) problems.push(tf("price"));
  const issue = detailIssue(draft.values, draft.date);
  const blocked = problems.length > 0 || issue !== null;

  const body = (d: Draft): Record<string, string> => {
    const out: Record<string, string> = {
      date: d.date, price: d.price.trim(), vetname: d.vet, ...Object.fromEntries(
        (shownForm?.fields ?? []).filter((f) => f.column !== "price").map((f) => [f.column, (d.values[f.column] ?? "").trim()]),
      ),
    };
    if ((shownForm?.fields ?? []).some((f) => f.kind === "quantity")) {
      out.quantity = (d.values.quantity ?? "").trim().replace(",", ".");
      out.unit = out.quantity ? (d.values.unit ?? "").trim() : "";
    }
    if (drugs) Object.assign(out, drugs.write(d.drug.trim(), d.values.unit ?? "", baseline?.values));
    return out;
  };

  /** The form's state for a saved row. */
  const draftFromRow = (r: ProcedureRow): Draft => {
    const values: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) if (typeof v === "string") values[k] = v;
    return {
      date: r.date, vet: r.vetname || me, price: r.price ?? "", priceTouched: true,
      drug: drugs ? drugs.read(values) : "", values,
    };
  };

  const save = async (finish = false): Promise<boolean> => {
    setShown(true);
    if (saved && !dirty && !finish) return true;
    if (blocked && !(saved && !dirty && finish)) return false;
    setBusy(true);
    setErr(null);
    try {
      const fields = body(draft);
      let row: ProcedureRow;
      if (saved && !dirty) row = saved;
      else if (!saved || !baseline) {
        const payload: Record<string, unknown> = { uuid: petId, owner: ownerProof || pet.ownerPersonalId || undefined, tp };
        for (const [k, v] of Object.entries(fields)) if (v) payload[k] = v;
        row = await apiRequest<ProcedureRow>("POST", "/procedures", payload, { "Idempotency-Key": attempt });
      } else {
        // Only what changed: an untouched vet who has since left the clinic,
        // or a second product on an old ectoparasite row, stays as it is.
        const before = body(baseline);
        const changed = Object.fromEntries(Object.entries(fields).filter(([k, v]) => v !== (before[k] ?? "")));
        if ("quantity" in changed || "unit" in changed) Object.assign(changed, { quantity: fields.quantity, unit: fields.unit });
        if (paid) delete changed.price;
        row = Object.keys(changed).length
          ? await apiRequest<ProcedureRow>("PUT", `/procedures/${saved.id}`, changed)
          : saved;
      }
      // Show what the server stored ("0,50" → "0.5").
      const next = { ...draftFromRow(row), priceTouched: draft.priceTouched };
      setSaved(row);
      setDraft(next);
      setSavedDraft(JSON.stringify(next));
      setAttempt(newAttempt());
      setOkAt((n) => n + 1);
      invalidate(petId);
      invalidateOwner();
      if (finish) await apiRequest("POST", `/procedures/${row.id}/finish`);
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : tf("error"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!saved) return;
    setBusy(true);
    setErr(null);
    try {
      await apiRequest("DELETE", `/procedures/${saved.id}`);
      reset(draft.vet || me);
      invalidate(petId);
      invalidateOwner();
    } catch (e) {
      setErr(e instanceof Error ? e.message : tf("error"));
    } finally {
      setBusy(false);
    }
  };

  const reloadSaved = async () => {
    if (!saved) return;
    try {
      setSaved(await apiRequest<ProcedureRow>("GET", `/procedures/${saved.id}`));
    } catch { /* the history list shows the state anyway */ }
    invalidate(petId);
    invalidateOwner();
  };

  const [report, setReport] = useState<[string,string][] | null>(null);
  const print = () => {
    if (!saved) return;
    const vet = staff?.find((s) => String(s.id) === saved.vetname);
    const rows: [string, string][] = [
      [tf("date"), saved.date],
      [tf("vet"), vet?.first_name || (/^\d+$/.test(saved.vetname) ? t("formerVet") : saved.vetname)],
      ...(drugs ? [[tv("product"), [draft.drug,...otherProducts].join(", ")] as [string, string]] : []),
      ...(shownForm?.fields ?? [])
        .filter((f) => f.column !== "price" && (f.column !== "date2" || /^\d{4}-/.test(draft.values.date2)))
        .map((f): [string, string] => [fieldLabel(f, tv), f.kind === "quantity" ? quantityText(draft.values, tv) : draft.values[f.column] ?? ""]),
      [tf("price"), `${saved.price} ${currency}`],
      [t("payment"), saved.company === "RUB-refunded" ? fiscalText("reversed") : paid ? tf("paid") : tf("unpaid")],
    ];
    flushSync(() => setReport(rows.filter(([,value])=>value?.trim())));
    window.addEventListener("afterprint", () => setReport(null), {once:true});
    window.print();
  };

  /** Typed changes would be lost: ask first. */
  const mayDiscard = () => !(saved ? dirty : !isBlank(draft)) || window.confirm(t("discardChanges"));

  useImperativeHandle(guard, () => () => !busy && mayDiscard());

  const reset = (vet: string) => {
    setSaved(null);
    setSavedDraft("");
    setDraft(emptyDraft(vet));
    setAttempt(newAttempt());
    setShown(false);
    setErr(null);
    setOkAt(0);
  };

  /** Open a saved record of this kind in the form. */
  const openRecord = (r: ProcedureRow) => {
    if (!mayDiscard()) return;
    const d = draftFromRow(r);
    setSaved(r);
    setDraft(d);
    setSavedDraft(JSON.stringify(d));
    setShown(false);
    setErr(null);
    setOkAt(0);
  };

  const newRecord = () => {
    if (mayDiscard()) reset(draft.vet || me);
  };

  const debt = parseFloat(owner?.summary?.debt ?? "0") || 0;
  const age = ageParts(pet.birth);
  const facts: [string, string][] = [
    [tf("breed"), pet.breed || pet.variety || ""],
    [t("sex"), localizeSex(pet.sex, locale)],
    [t("age"), age ? [age.y && `${age.y} ${t("yearsShort")}`, age.m && `${age.m} ${t("monthsShort")}`].filter(Boolean).join(" ") || `${age.d} ${t("daysShort")}` : ""],
    [t("weight"), pet.weight ? `${pet.weight} ${t("kg")}` : ""],
    [t("microchip"), pet.chip || ""],
  ];
  const vets = staff ?? [];
  const productList = [...new Set([...(drugs?.options??[]),...(prices??[]).map(x=>x.name),...(stock.data??[]).filter(x=>x.quantity>0).map(x=>x.name)])];
  const listId = `products-${tp}`;
  const unitPrice = listPrice(productOf(draft), prices,draft.values.unit);
  // An old record with several products: the field edits the first, the rest stay.
  const otherProducts = drugs && baseline ? drugs.all(baseline.values).slice(1) : [];

  return (
    <div className="grid items-start gap-3 @min-[900px]:grid-cols-[minmax(220px,260px)_minmax(0,1fr)]">
      {report && createPortal(
        <article className="vetapp-print-document" lang={locale}>
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="mb-4">{[pet.name, localizeSpeciesValue(pet.species,locale),pet.ownerName].filter(Boolean).join(" · ")}</p>
          <table className="w-full"><tbody>{report.map(([label,value],i)=>
            <tr key={i} className="border-b align-top"><th className="text-left w-2/5 py-2">{label}</th><td className="whitespace-pre-wrap py-2">{value}</td></tr>
          )}</tbody></table>
        </article>,document.body)}
      {/* Patient, as JetVet keeps it beside every procedure */}
      <aside className={`${pageCard} p-4 @min-[900px]:sticky @min-[900px]:top-3`}>
        <div className="flex items-center gap-3 @min-[900px]:flex-col @min-[900px]:text-center">
          <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/[0.07] text-3xl @min-[900px]:h-20 @min-[900px]:w-20 @min-[900px]:text-5xl">
            {speciesEmoji(pet.species)}
          </span>
          <div className="min-w-0">
            <p className="text-base font-bold text-primary-dark [overflow-wrap:anywhere]">
              {pet.name} <span className="font-normal text-foreground-muted">({localizeSpeciesValue(pet.species, locale)})</span>
            </p>
            {pet.ownerName && (
              <p className={`mt-1 inline-block rounded-md px-2 py-0.5 text-sm font-semibold ${debt > 0 ? "bg-red-100 text-red-700" : "bg-gray-100 text-primary-dark"}`}>
                {pet.ownerName}{debt > 0 && ` (−${debt} ${currency})`}
              </p>
            )}
            {pet.ownerPhone && <div className="mt-1 text-sm"><PhoneLink phone={pet.ownerPhone} /></div>}
          </div>
        </div>
        <p className="mt-2 text-xs text-foreground-muted @min-[900px]:hidden">
          {facts.filter(([k, v]) => v && k !== t("microchip")).map(([, v]) => v).join(" · ")}
        </p>
        <dl className="mt-3 hidden space-y-1 border-t border-gray-100 pt-3 text-sm @min-[900px]:block">
          {facts.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2">
              <dt className="text-foreground-muted">{k}</dt>
              <dd className="text-right font-medium text-primary-dark [overflow-wrap:anywhere]">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-100 pt-3 @min-[900px]:grid-cols-1">
          <label className="block">
            <span className={labelClass}>{tf("vet")} *</span>
            <select className={`${inputClass} ${shown && !draft.vet ? "border-red-400" : ""}`} value={draft.vet} disabled={paid} onChange={(e) => update({ ...draft, vet: e.target.value })}>
              {/* A vet no longer on the staff list keeps the record without showing a bare id. */}
              {!vets.some((s) => String(s.id) === draft.vet) && <option value={draft.vet}>{!draft.vet ? tv("select") : staff ? t("formerVet") : "…"}</option>}
              {vets.map((s) => <option key={s.id} value={String(s.id)}>{s.first_name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>{tf("date")} *</span>
            <input type="date" className={`${inputClass} ${shown && !draft.date ? "border-red-400" : ""}`} value={draft.date} max={todayGeorgia()} onChange={(e) => update({ ...draft, date: e.target.value })} />
          </label>
        </div>
      </aside>

      <div className="min-w-0 space-y-3">
        <section className={`${pageCard} p-4`} aria-labelledby={`proc-${tp}-title`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id={`proc-${tp}-title`} className="text-base font-bold text-primary-dark">
              {saved ? title : t("newProcedure", { name: title })}
            </h2>
            {saved && (
              <span className="flex items-center gap-2 text-xs">
                <span className={`rounded-md px-2 py-0.5 font-semibold ${paid ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                  {paid ? tf("paid") : tf("unpaid")}
                </span>
                <button type="button" onClick={newRecord} className="font-semibold text-primary hover:underline cursor-pointer">+ {t("newRecord")}</button>
              </span>
            )}
          </div>

          {!form ? (
            <p className="text-sm text-foreground-muted">{tf("loading")}</p>
          ) : (
            <div className="space-y-3">
              {!!presets?.length && <select className={inputClass} value="" onChange={e=>{
                const item=presets.find(x=>x.id===Number(e.target.value));
                const m=item?.catalog;
                if(!item||!m)return;
                const product = m.product || item.name;
                const subtype = form?.fields.find(f => f.column === "vac")?.options?.includes(m.subtype ?? "") ? m.subtype : "";
                const lots=batches(stock.data,product,draft.date,m.unit);
                const lot=lots.length===1?lots[0]:undefined;
                const qty=presetQuantity(m.perKg,pet.weight,m.quantity);
                setErr(m.perKg && !qty ? tv("checkWeight") : null);
                setDraft({...draft,drug:drugs ? product : "",unitRate:tp!==1&&m.unit&&PRICE_RE.test(item.price)?item.price:undefined,price:tp!==1&&m.unit?quantityPrice(item.price,qty):PRICE_RE.test(item.price)?item.price:"",priceTouched:true,
                  vet:m.vets?.length&&!m.vets.includes(Number(draft.vet))?(m.vets.length===1?String(m.vets[0]):""):draft.vet,
                  values:{...draft.values,...(species==="other"?{vac:product}:tp===1?{vac:subtype??"",vacn:product}:{}),unit:m.unit??"",quantity:qty,ser:lot?.serial??(lots.length?"":m.serial??""),expiry:lot?.expiry??(lots.length?"":m.expiry??"")}});
              }} disabled={!!saved}><option value="" disabled>+ {title}</option>{presets.map(x=><option key={x.id} value={x.id}>{x.name} · {x.price} {currency}</option>)}</select>}
              {drugs && (
                <label className="block">
                  <span className={labelClass}>{tv("product")} *</span>
                  <input
                    className={`${inputClass} ${shown && problems.includes(tv("product")) ? "border-red-400" : ""}`}
                    list={listId}
                    value={draft.drug}
                    placeholder={t("productSearch")}
                    onChange={(e) => update({ ...draft, drug: e.target.value })}
                  />
                  <datalist id={listId}>
                    {productList.map((o) => <option key={o} value={o} />)}
                  </datalist>
                  {otherProducts.length > 0 && (
                    <span className="mt-1 block text-xs text-foreground-muted">{t("alsoOnRecord", { names: otherProducts.join(", ") })}</span>
                  )}
                </label>
              )}
              <StockBatch day={draft.date} unit={draft.values.unit} products={stock.data} name={productOf(draft)} apply={(ser,expiry)=>update({...draft,values:{...draft.values,ser,expiry}})}/>
              <ProcedureFieldInputs
                form={shownForm}
                values={draft.values}
                onChange={setValue}
                skip={["price"]}
                baseDate={draft.date}
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className={labelClass}>{tf("price")} ({currency}) *</span>
                  <input
                    className={`${inputClass} ${shown && priceBad ? "border-red-400" : ""}`}
                    inputMode="decimal"
                    value={draft.price}
                    disabled={paid}
                    onChange={(e) => setDraft({ ...draft, price: e.target.value, unitRate:undefined, priceTouched: true })}
                  />
                </label>
                {unitPrice && !paid && (
                  <p className="self-end pb-2 text-xs text-foreground-muted">
                    {t("fromPriceList", { price: `${unitPrice} ${currency}` })}
                    {draft.priceTouched && (
                      <button type="button" className="ml-2 font-semibold text-primary hover:underline cursor-pointer"
                        onClick={() => update({ ...draft, unitRate: undefined, priceTouched: false })}>
                        {t("usePriceList")}
                      </button>
                    )}
                  </p>
                )}
              </div>
              {issue && issue !== "expiredDrug" && <p className="text-xs font-semibold text-red-600">{tv(issue)}</p>}
            </div>
          )}
          {err && <div className="mt-3"><Notice>{err}</Notice></div>}
        </section>

        {/* JetVet's action row; what blocks saving shows right above it */}
        <div className="sticky bottom-3 z-20 rounded-xl border border-gray-100 bg-white/95 shadow-[0_8px_24px_rgba(15,23,42,0.10)] backdrop-blur">
        {shown && blocked && (
          <p role="alert" className="border-b border-red-100 px-3 py-1.5 text-xs font-semibold text-red-600">
            {problems.length > 0 && `${t("fillRequired")}: ${problems.join(", ")}`}
            {problems.length > 0 && issue && " · "}
            {issue && tv(issue)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 p-2 max-sm:[&>button]:flex-auto max-sm:[&>button]:px-3 max-sm:[&>button]:text-xs">
          <button type="button" disabled={busy || (!!saved && !dirty)} onClick={() => void save()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary/90 disabled:opacity-50 cursor-pointer">
            {busy ? tf("saving") : tf("save")}
          </button>
          <button type="button" disabled={busy} onClick={async () => {
            if (await save(true)) onDone();
          }}
            className="rounded-lg border border-primary/30 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 disabled:opacity-50 cursor-pointer">
            {t("finishVisit")}
          </button>
          <button type="button" disabled={!saved || dirty} title={!saved || dirty ? t("saveFirst") : undefined} onClick={print}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-primary-dark transition-colors hover:bg-gray-50 disabled:opacity-40 cursor-pointer">
            {t("print")}
          </button>
          <button type="button" hidden={!canCollect} disabled={!saved || dirty || paid || busy || !register.data || register.isError} title={!saved || dirty ? t("saveFirst") : register.isError ? fiscalText("unavailable") : undefined} onClick={() => setPaying(true)}
            className="rounded-lg border border-emerald-200 px-4 py-2 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-40 cursor-pointer">
            {t("confirmPayment")}
          </button>
          <span className="ml-auto">
            <ConfirmButton disabled={!saved || paid || busy} confirmLabel={tf("confirmDelete")} onConfirm={() => void remove()}>
              {tf("delete")}
            </ConfirmButton>
          </span>
        </div>
        </div>
        {okAt > 0 && !dirty && <p role="status" key={okAt} className="-mt-1 px-1 text-xs font-semibold text-emerald-700">✓ {t("savedInfo")}</p>}

        <section className={`${pageCard} p-4`}>
          <h2 className={`${sectionTitle} mb-3`}>{t("historyOf", { name: title })}</h2>
          <PetRecords neuteringLabel={neuteringLabel} filter={tp} petId={petId} species={species} onOpen={openRecord}
            onRemoved={(id) => { if (saved?.id === id) reset(draft.vet || me); }} />
        </section>
      </div>

      {paying && saved && (
        <PayUnpaidModal
          petId={petId}
          items={[saved]}
          locale={locale}
          onClose={() => { setPaying(false); void reloadSaved(); }}
          onPaid={() => { setPaying(false); void reloadSaved(); }}
        />
      )}
    </div>
  );
}
