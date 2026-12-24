"use client";
import { getStoredSession } from "@/lib/utils/session";
import { useBranch } from "@/lib/hooks/useBranch";
import { AlertAction } from "@/components/dashboard/Operations";

import { useRouter } from "@/i18n/navigation";
import { visitHref } from "@/lib/utils/routes";
import { usePermissions } from "@/lib/hooks/useClinicFeatures";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAllergies, useCertificate, useAppointments, useSlots, useStaff, usePrices, type CertTreatment, type Appointment,
} from "@/lib/hooks/useClinicFeatures";
import { Button, ConfirmButton, Empty, Field, Modal, Notice, RowActions, inputClass } from "@/components/ui/kit";
import { useRegister } from "../FiscalCheckout";
import { PrintableDocument } from "@/components/ui/printable-document";

/* ─── Border-crossing certificate (vet/cross.php) ─── */

// The certificate is trilingual by design, whatever the UI language.
const L = {
  title: "სასაზღვრო კვეთის ცნობა / Справка для пересечения границы / Pet border crossing certificate",
  pet: "ცხოველი / Животное / Animal",
  owner: "მფლობელი / Владелец / Owner",
  name: "სახელი / Кличка / Name",
  species: "სახეობა / Вид / Species",
  breed: "ჯიში / Порода / Breed",
  sex: "სქესი / Пол / Sex",
  color: "ფერი / Окрас / Colour",
  born: "დაბადების თარიღი / Дата рождения / Date of birth",
  chip: "მიკროჩიპი / Микрочип / Microchip",
  chipDate: "ჩიპირების თარიღი / Дата чипирования / Implanted",
  neutered: "სტერილიზაცია / Стерилизация / Neutered",
  ownerName: "სახელი / Имя / Name",
  personalId: "პირადი ნომერი / Личный номер / Personal ID",
  phone: "ტელეფონი / Телефон / Phone",
  address: "მისამართი / Адрес / Address",
  rabies: "ცოფის საწინააღმდეგო ვაქცინაცია / Вакцинация против бешенства / Rabies vaccination",
  complex: "კომპლექსური ვაქცინაცია / Комплексная вакцинация / Combined vaccination",
  dehel: "დეჰელმინთიზაცია / Дегельминтизация / Deworming",
  ecto: "ექტოპარაზიტების საწინააღმდეგო / Против эктопаразитов / Ectoparasite treatment",
  date: "თარიღი / Дата / Date",
  vaccine: "პრეპარატი / Препарат / Product",
  batch: "სერია / Серия / Batch",
  valid: "მოქმედებს / Действует до / Valid until",
  none: "—",
};

function Row({ k, v }: { k: string; v?: string }) {
  return (
    <tr className="border-b border-gray-100">
      <th className="w-1/2 py-1 pr-2 text-left text-[0.6875rem] font-medium text-gray-500">{k}</th>
      <td className="py-1 text-sm font-semibold">{v?.trim() || L.none}</td>
    </tr>
  );
}

function Treatment({ title, p, product, batch }: { title: string; p: CertTreatment | null; product: (p: CertTreatment) => string; batch?: boolean }) {
  return (
    <div className="mt-3">
      <h4 className="mb-1 text-xs font-bold uppercase tracking-wide">{title}</h4>
      <table className="w-full">
        <tbody>
          <Row k={L.date} v={p?.date} />
          <Row k={L.vaccine} v={p ? product(p) : ""} />
          {batch && <Row k={L.batch} v={p?.ser} />}
          <Row k={L.valid} v={p?.date2 && /^\d{4}-/.test(p.date2) ? p.date2 : ""} />
        </tbody>
      </table>
    </div>
  );
}

const ectoProduct = (p: CertTreatment) =>
  [p.vac1, p.vac, p.vac3, p.vac2, p.vac5, p.vac4, p.vac7, p.vac6].filter((v) => v && v !== "სხვა").join(", ");

export function CertificateModal({ petId, ownerId, onClose }: { petId: string; ownerId?: string; onClose: () => void }) {
  const t = useTranslations("features");
  const { data: c, isLoading, error } = useCertificate(petId, ownerId);
  return (
    <Modal open title={t("certificate")} onClose={onClose} wide zIndex="z-[75]">
      {isLoading && <p className="text-sm">{t("loading")}</p>}
      {error && <Notice>{error.message}</Notice>}
      {c && (
        <div>
          <PrintableDocument>
            <div className="certificate-content text-primary-dark">
              <h3 className="mb-3 text-center text-sm font-bold">{L.title}</h3>
              <div className="certificate-details grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <h4 className="mb-1 text-xs font-bold uppercase tracking-wide">{L.pet}</h4>
                  <table className="w-full"><tbody>
                    <Row k={L.name} v={c.pet.name} />
                    <Row k={L.species} v={c.pet.pet} />
                    <Row k={L.breed} v={c.pet.variety} />
                    <Row k={L.sex} v={c.pet.sex} />
                    <Row k={L.color} v={c.pet.color} />
                    <Row k={L.born} v={c.pet.date} />
                    <Row k={L.chip} v={c.pet.chip} />
                    <Row k={L.chipDate} v={c.pet.chipd} />
                    <Row k={L.neutered} v={[c.pet.cast, c.pet.castdate].filter(Boolean).join(" ")} />
                  </tbody></table>
                </div>
                <div>
                  <h4 className="mb-1 text-xs font-bold uppercase tracking-wide">{L.owner}</h4>
                  <table className="w-full"><tbody>
                    <Row k={L.ownerName} v={c.owner.name} />
                    <Row k={L.personalId} v={c.owner.personal_id} />
                    <Row k={L.phone} v={c.owner.phone} />
                    <Row k={L.address} v={c.owner.address} />
                  </tbody></table>
                </div>
              </div>
              <Treatment title={L.rabies} p={c.rabies} product={(p) => p.vacn} batch />
              <Treatment title={L.complex} p={c.complex} product={(p) => p.vacn} batch />
              <Treatment title={L.dehel} p={c.dehelminization} product={(p) => [p.deh !== "სხვა" ? p.deh : "", p.vac].filter(Boolean).join(" ")} />
              <Treatment title={L.ecto} p={c.ectoparasite} product={ectoProduct} />
            </div>
          </PrintableDocument>
          <div className="mt-4 flex justify-end">
            <Button onClick={() => window.print()}>{t("print")}</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ─── Allergies & diseases (vet/veals.php, addeals.php) ─── */

export function AllergiesPanel({ petId, ownerId }: { petId: string; ownerId?: string }) {
  const t = useTranslations("features");
  const qc = useQueryClient();
  const { data, isLoading, error } = useAllergies(petId, ownerId);
  const [name, setName] = useState("");
  const [comment, setComment] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["allergies", petId] });

  const add = async () => {
    setBusy(true);
    setErr(null);
    try {
      const proof = ownerId ? `?owner_id=${encodeURIComponent(ownerId)}` : "";
      await apiRequest("POST", `/allergies${proof}`, { uuid: petId, name: name.trim(), comment: comment.trim() });
      setName("");
      setComment("");
      refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await apiRequest("DELETE", `/allergies/${id}`);
      refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    }
  };

  return (
    <div className="space-y-3">
      {(err || error) && <Notice>{err ?? error?.message}</Notice>}
      {isLoading ? (
        <p className="text-sm">{t("loading")}</p>
      ) : !data || data.length === 0 ? (
        <Empty>{t("none")}</Empty>
      ) : (
        <ul className="space-y-2">
          {data.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-2 rounded-xl border border-gray-100 px-3 py-2">
              <div>
                <p className="text-sm font-semibold text-primary-dark">{a.name}</p>
                <p className="text-xs text-foreground-muted/60">
                  {a.date}{a.comment ? ` · ${a.comment}` : ""}{!a.mine ? ` · ${t("otherClinic")}` : ""}
                </p>
              </div>
              {a.mine && <ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={() => remove(a.id)}>{t("delete")}</ConfirmButton>}
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label={t("allergyName")}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t("comment")}>
          <input className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
        <Button onClick={add} disabled={busy || !name.trim()}>{t("add")}</Button>
      </div>
    </div>
  );
}

/* ─── Edit pet (vet/updatepet.php) ─── */

export interface EditablePet {
  id: string;
  name: string;
  species: string;
  breed: string;
  sex: string;
  color: string;
  birth?: string | null;
  chip: string;
  chipDate?: string;
  cast?: string;
  castDate?: string | null;
}

type PetFormState = {
  name: string; pet: string; variety: string; sex: string; color: string;
  date: string; chip: string; chipd: string; cast: string; castdate: string;
};

function petFormState(pet: EditablePet): PetFormState {
  const trimmed = (v?: string | null) => (v ?? "").trim();
  return {
    name: pet.name, pet: trimmed(pet.species), variety: pet.breed, sex: trimmed(pet.sex), color: pet.color,
    date: pet.birth ?? "", chip: pet.chip, chipd: pet.chipDate ?? "", cast: pet.cast ?? "", castdate: pet.castDate ?? "",
  };
}

/**
 * The pet's editable details. On the pet page it is the patient card
 * itself (save appears once something changed); the modal wraps it too.
 */
export function PetEditForm({
  pet, onSaved, onCancel, columns = 3, extra,
}: {
  pet: EditablePet;
  onSaved: () => void;
  onCancel?: () => void;
  columns?: 2 | 3;
  /** Shown under a field, keyed by field: e.g. the age next to the birth date. */
  extra?: Partial<Record<keyof PetFormState, React.ReactNode>>;
}) {
  const t = useTranslations("features");
  const initial = petFormState(pet);
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const set = (k: keyof PetFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setSaved(false);
    setF({ ...f, [k]: e.target.value });
  };
  const isDate = (v: string) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v);
  const valid = f.name.trim() && isDate(f.date) && isDate(f.chipd) && isDate(f.castdate);
  const dirty = (Object.keys(f) as (keyof PetFormState)[]).some((k) => f[k] !== initial[k]);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await apiRequest("PUT", `/pets/${pet.id}`, f);
      setSaved(true);
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    } finally {
      setBusy(false);
    }
  };

  const speciesOptions = ["ძაღლი", "კატა", "სხვა"];
  const field = (k: keyof PetFormState, label: string, control: React.ReactNode) => (
    <Field label={label}>
      {control}
      {extra?.[k]}
    </Field>
  );
  return (
    <div className="space-y-3">
      {err && <Notice>{err}</Notice>}
      <div className={`grid grid-cols-1 gap-3 ${columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {field("name", t("name"), <input className={inputClass} value={f.name} onChange={set("name")} />)}
        {field("pet", t("species"), (
          <select className={inputClass} value={f.pet} onChange={set("pet")}>
            {!speciesOptions.includes(f.pet) && <option value={f.pet}>{f.pet}</option>}
            <option value="ძაღლი">{t("dog")}</option>
            <option value="კატა">{t("cat")}</option>
            <option value="სხვა">{t("otherSpecies")}</option>
          </select>
        ))}
        {field("variety", t("breed"), <input className={inputClass} value={f.variety} onChange={set("variety")} />)}
        {field("sex", t("sex"), (
          <select className={inputClass} value={f.sex} onChange={set("sex")}>
            <option value="">—</option>
            <option value="ხვადი">{t("male")}</option>
            <option value="ძუ">{t("female")}</option>
          </select>
        ))}
        {field("color", t("color"), <input className={inputClass} value={f.color} onChange={set("color")} />)}
        {field("date", t("birthDate"), <input type="date" className={inputClass} value={f.date} onChange={set("date")} />)}
        {field("chip", t("chip"), <input className={inputClass} value={f.chip} onChange={set("chip")} />)}
        {field("chipd", t("chipDate"), <input type="date" className={inputClass} value={f.chipd} onChange={set("chipd")} />)}
        {field("cast", t("neutered"), (
          <select className={inputClass} value={f.cast} onChange={set("cast")}>
            <option value="">—</option>
            <option value="კასტრაცია">კასტრაცია</option>
            <option value="სტერილიზაცია">სტერილიზაცია</option>
          </select>
        ))}
        {field("castdate", t("neuteredDate"), <input type="date" className={inputClass} value={f.castdate} onChange={set("castdate")} />)}
      </div>
      {(onCancel || dirty || saved) && (
        <div className="flex items-center justify-end gap-2">
          {saved && !dirty && <span className="text-xs font-semibold text-emerald-600">✓ {t("saved")}</span>}
          {onCancel && <Button variant="secondary" onClick={onCancel}>{t("cancel")}</Button>}
          {!onCancel && dirty && <Button variant="secondary" onClick={() => setF(initial)}>{t("cancel")}</Button>}
          {(onCancel || dirty) && <Button onClick={save} disabled={busy || !valid || !dirty}>{busy ? t("saving") : t("save")}</Button>}
        </div>
      )}
    </div>
  );
}

export function EditPetModal({ pet, onClose, onSaved }: { pet: EditablePet; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("features");
  return (
    <Modal open title={t("editPet")} onClose={onClose} wide zIndex="z-[75]">
      <PetEditForm pet={pet} onSaved={onSaved} onCancel={onClose} />
    </Modal>
  );
}

/* ─── Book an appointment (vet/addproceduredate.php, addoperationdate.php + timeslot.php) ─── */

// The procedure list of vet/addproceduredate.php. vet/addoperationdate.php
// wrote the same column from free text; OTHER_PROCEDURE opens that input.
const BOOKABLE_PROCEDURES = [
  "კონსულტაცია", "ვაქცინაცია", "ტესტი", "ლაბორატორია", "რადიოლოგია", "სტომატოლოგია",
  "დეჰელმინთიზაცია", "ექტოპარაზიტების პრევენცია", "სტერილიზაცია/კასტრაცია", "ქირურგია",
  "თერაპია", "ოფთალმოლოგია", "ტრავმატოლოგია", "კარდიოლოგია", "ოქსიგენოთერაპია",
  "დერმატოლოგია", "სხვა პროცედურა",
];
const OTHER_PROCEDURE = "__other__";

export function BookAppointmentModal({
  petId, petName, ownerId, onClose, onBooked,
}: {
  petId?: string;
  petName?: string;
  ownerId?: string;
  onClose: () => void;
  onBooked: () => void;
}) {
  const t = useTranslations("features");
  const { data: staff } = useStaff();
  const [date, setDate] = useState(todayGeorgia());
  const [vet, setVet] = useState("");
  const [time, setTime] = useState("");
  const [choice, setChoice] = useState("");
  const [customName, setCustomName] = useState("");
  const {data:prices}=usePrices(true);
  const team=useTranslations("teamProfile");
  const initialBranch=useBranch();
  const [branch,setBranch]=useState(initialBranch);
  const branches=initialBranch?[initialBranch]:[...new Set(staff?.flatMap(m=>m.branches??[]))];
  const current=Number(getStoredSession()?.user.id);
  const assigned=staff?.find(m=>m.id===(Number(vet)||current))?.branches??[];
  const bookable=prices?.filter(p=>(p.catalog||!prices.some(other=>other.name===p.name&&other.catalog))&&(!p.catalog?.branches?.length||p.catalog.branches.includes(branch))&&!p.catalog?.disabled&&!["drug","supply"].includes(p.catalog?.category??""))??[];
  const tpname = choice === OTHER_PROCEDURE ? customName : choice;
  const matches=bookable.filter(p=>p.name===tpname.trim());
  const allowed=matches.some(p=>!p.catalog?.vets?.length)?[]:matches.flatMap(p=>p.catalog?.vets??[]);
  const needsVet=!!branch||allowed.length>0;
  const needsBranch=!branch && assigned.length>0;
  const unavailable=prices?.some(p=>p.name===tpname.trim())&&!matches.length;
  const [price, setPrice] = useState("");
  const [koment, setKoment] = useState("");
  const [pname, setPname] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const qc = useQueryClient();
  const { data: slots, isFetching: slotsLoading } = useSlots((needsVet&&!vet)||needsBranch?"":date, vet, branch, Math.max(30,...matches.filter(p=>!p.catalog?.vets?.length||p.catalog.vets.includes(Number(vet)||current)).map(p=>p.catalog?.duration||0)));

  const book = async () => {
    setBusy(true);
    setErr(null);
    try {
      await apiRequest("POST", "/appointments", {
        uuid: petId || undefined, owner: ownerId || undefined, pname: petId ? undefined : pname.trim(),
        branch, date, time: time || undefined, vetname: vet || undefined, tpname: tpname.trim(), price: price.trim(), koment,
      });
      qc.invalidateQueries({ queryKey: ["slots"] });
      onBooked();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`${t("bookAppointment")}${petName ? ` — ${petName}` : ""}`} onClose={onClose} wide zIndex="z-[75]">
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!petId && (
            <Field label={t("patientDescription")} className="sm:col-span-2">
              <input className={inputClass} value={pname} onChange={(e) => setPname(e.target.value)} />
            </Field>
          )}
          {branches.length>0&&<Field label={team("branch")+(needsBranch?" *":"")} className="sm:col-span-2"><select className={inputClass} value={branch} disabled={!!initialBranch} onChange={e=>{setBranch(e.target.value);setVet("");setChoice("");setPrice("");setTime("")}}><option value="">—</option>{branches.map(b=><option key={b}>{b}</option>)}</select></Field>}
          <Field label={t("procedure")}>
            <select className={inputClass} value={choice} onChange={(e) => {
              setChoice(e.target.value);setVet("");setTime("");
              const options=bookable.filter(p=>p.name===e.target.value);setPrice(options.length===1?options[0].price:"");
            }}>
              <option value="">—</option>
              {[...new Set([...bookable.map(x=>x.name),...BOOKABLE_PROCEDURES.filter(n=>!prices?.some(p=>p.name===n))])].map((p) => <option key={p} value={p}>{p}</option>)}
              <option value={OTHER_PROCEDURE}>{t("otherProcedure")}</option>
            </select>
            {choice === OTHER_PROCEDURE && (
              <input className={inputClass} placeholder={t("operationName")} value={customName} onChange={(e) => setCustomName(e.target.value)} />
            )}
          </Field>
          <Field label={t("price")}><input className={inputClass} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
          <Field label={t("date")}><input type="date" className={inputClass} min={todayGeorgia()} value={date} onChange={(e) => { setDate(e.target.value); setTime(""); }} /></Field>
          <Field label={t("vet")+(needsVet?" *":"")}>
            <select className={inputClass} value={vet} onChange={(e) => { setVet(e.target.value); setTime(""); }}>
              <option value="">{allowed?.length||branch?"—":t("you")}</option>
              {(staff ?? []).filter(s=>(!branch||!s.branches?.length||s.branches.includes(branch))&&(!allowed?.length||allowed.includes(s.id))).map((s) => <option key={s.id} value={String(s.id)}>{s.first_name}</option>)}
            </select>
          </Field>
          <Field label={t("comment")} className="sm:col-span-2"><input className={inputClass} value={koment} onChange={(e) => setKoment(e.target.value)} /></Field>
        </div>
        <div>
          <span className="text-[0.625rem] font-semibold uppercase tracking-wider text-foreground-muted/60">{t("time")}</span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <button onClick={() => setTime("")} className={`rounded-lg px-2.5 py-1 text-xs cursor-pointer ${time === "" ? "bg-primary text-white" : "bg-gray-100"}`}>{t("noTime")}</button>
            {(slots ?? []).map((s) => (
              <button
                key={s.time}
                disabled={!s.available || slotsLoading}
                title={s.available ? "" : t("slotTaken")}
                onClick={() => setTime(s.time)}
                className={`rounded-lg px-2.5 py-1 text-xs cursor-pointer disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-300 disabled:line-through ${time === s.time ? "bg-primary text-white" : "bg-gray-100"}`}
              >
                {s.time}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={book} disabled={busy || (!!time && !slots?.some(s=>s.available&&s.time===time)) || unavailable || (branch?!vet||(assigned.length>0&&!assigned.includes(branch)):assigned.length>0) || (!!allowed?.length&&!allowed.includes(Number(vet))) || !tpname.trim() || !date || (!petId && !pname.trim())}>{busy ? t("saving") : t("book")}</Button>
        </div>
      </div>
    </Modal>
  );
}

export function PetAppointments({ petId }: { petId: string }) {
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const t = useTranslations("features");
  const qc = useQueryClient();
  const { data, isLoading } = useAppointments(todayGeorgia(), "", petId);
  const refresh = () => qc.invalidateQueries({ queryKey: ["appointments"] });
  const [err, setErr] = useState<string | null>(null);
  const op = useTranslations("operations");
  const access = usePermissions();
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const start = async (id: number) => {
    setOpening(true);
    setErr(null);
    try {
      await apiRequest("POST", `/appointments/${id}/start`);
      router.push(visitHref(petId));
    } catch (e) {
      setOpening(false);
      setErr(e instanceof Error ? e.message : t("error"));
    }
  };
  const cancel = async (id: number) => {
    setErr(null);
    try {
      await apiRequest("DELETE", `/appointments/${id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("error"));
    }
    refresh();
    qc.invalidateQueries({ queryKey: ["slots"] });
  };
  return (
    <div className="space-y-3">
      {err && <Notice>{err}</Notice>}
      {isLoading ? (
        <p className="text-sm">{t("loading")}</p>
      ) : !data || data.data.length === 0 ? (
        <Empty>{t("none")}</Empty>
      ) : (
        <ul className="space-y-2">
          {data.data.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-gray-100 px-3 py-2 text-sm">
              <span className="min-w-0 [overflow-wrap:anywhere]"><b>{a.date}</b> {a.time || t("noTime")} · {a.tpname}{a.branch && " · "+a.branch}{a.price ? ` · ${a.price} ${currency}` : ""}</span>
              <RowActions>
                {a.date === todayGeorgia() && access.procedures && String(getStoredSession()?.user.id) === a.vetname &&
                  <Button small disabled={opening} onClick={() => start(a.id)}>{op("startVisit")}</Button>}
                {access.bookings && <AlertAction kind="waiting" pet={petId} vet={a.vetname} />}
                {access.bookings && <><Reschedule booking={a}/><ConfirmButton confirmLabel={t("confirmDelete")} onConfirm={() => cancel(a.id)}>{t("cancelAppointment")}</ConfirmButton></>}
              </RowActions>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Reschedule({booking:a}:{booking:Appointment}) {
  const t=useTranslations("features"), visit=useTranslations("visit");
  const [open,show]=useState(false), [date,setDate]=useState(a.date), [vet,setVet]=useState(a.vetname);
  const [time,setTime]=useState(""), [busy,setBusy]=useState(false), [error,setError]=useState("");
  const qc=useQueryClient();
  const {data:staff}=useStaff();
  const {data:prices}=usePrices();
  const currentBranch=useBranch();
  const team=useTranslations("teamProfile");
  const [location,setLocation]=useState("");
  const branches=[...new Set(staff?.flatMap(m=>m.branches??[]))];
  const branch=a.branch || currentBranch || location;
  const matches=prices?.filter(p=>p.name===a.tpname && (p.catalog||!prices.some(other=>other.name===p.name&&other.catalog)) && !p.catalog?.disabled && (!p.catalog?.branches?.length||p.catalog.branches.includes(branch)));
  const {data:slots,isFetching}=useSlots(open&&vet?date:"",vet,branch,a.duration,a.id);
  async function move(){
    setBusy(true);setError("");
    try{
      await apiRequest("PUT","/appointments/"+a.id+(branch ? "?branch="+encodeURIComponent(branch) : ""),{date,time,vetname:vet});
      show(false);
      await qc.invalidateQueries({queryKey:["appointments"]});
    }catch(e){setError(e instanceof Error?e.message:t("error"));setTime("");}
    finally{setBusy(false);qc.invalidateQueries({queryKey:["slots"]});}
  }
  return <>
    <Button small variant="secondary" onClick={()=>{setDate(a.date);setVet(a.vetname);setTime("");setError("");show(true)}}>{visit("reschedule")}</Button>
    {open&&<Modal open onClose={()=>show(false)} title={visit("reschedule")}>
      <div className="space-y-3">
        <p>{a.pname} · {a.tpname} · {a.date} {a.time} {branch}</p>
        {!a.branch&&!currentBranch&&branches.length>0&&<Field label={team("branch")}><select className={inputClass} value={location} onChange={e=>{setLocation(e.target.value);setVet("");setTime("")}}>
          <option value="">—</option>{branches.map(b=><option key={b}>{b}</option>)}
        </select></Field>}
        <Field label={t("date")}><input type="date" className={inputClass} min={todayGeorgia()} value={date} onChange={e=>{setDate(e.target.value);setTime("")}}/></Field>
        <Field label={t("vet")}><select className={inputClass} value={vet} onChange={e=>{setVet(e.target.value);setTime("")}}>
          <option value="">—</option>
          {staff?.filter(s=>(!branch||!s.branches?.length||s.branches.includes(branch))&&(!matches?.length||matches.some(p=>!p.catalog?.vets?.length||p.catalog.vets.includes(s.id)))).map(s=><option key={s.id} value={s.id}>{s.first_name}</option>)}
        </select></Field>
        <Field label={t("time")}><select className={inputClass} disabled={isFetching} value={time} onChange={e=>setTime(e.target.value)}>
          <option value="">—</option>
          {slots?.filter(s=>s.available).map(s=><option key={s.time}>{s.time}</option>)}
        </select></Field>
        {error&&<Notice>{error}</Notice>}
        <Button disabled={busy||!vet||!time||!date||date<todayGeorgia()||isFetching} onClick={move}>{t("save")}</Button>
      </div>
    </Modal>}
  </>;
}
