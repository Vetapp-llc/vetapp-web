"use client";
import { useState } from "react";
import { useLocale } from "next-intl";
import { Modal, Button, inputClass } from "@/components/ui/kit";
import { PrintableDocument } from "@/components/ui/printable-document";
import type { PetDetail } from "@/lib/types/api";
import { useStaff,usePetProcedures } from "@/lib/hooks/useClinicFeatures";
import {
  localizeProcedureType,
  localizeSpeciesValue,
} from "@/lib/utils/localize";

/** A draft form filled from a record; `name` is its title. */
export function Form100({ name: form, pet, close }: { name: string; pet: PetDetail; close: () => void }) {
  const locale = useLocale();
  const [title, record, history, diagnosis, care, vet, print, discard] =
    locale === "ka"
      ? [
          `${form} · სამუშაო ვერსია`,
          "ჩანაწერი",
          "ანამნეზი",
          "დიაგნოზი",
          "დანიშნულება",
          "ვეტერინარი",
          "ამობეჭდვა",
          "დაიკარგოს ცვლილებები?",
        ]
      : locale === "ru"
        ? [
            `${form} · Черновик`,
            "Запись",
            "Анамнез",
            "Диагноз",
            "Назначения",
            "Ветеринар",
            "Печать",
            "Сбросить изменения?",
          ]
        : [
            `${form} · Draft`,
            "Record",
            "History",
            "Diagnosis",
            "Treatment",
            "Veterinarian",
            "Print",
            "Discard changes?",
          ];
  const records = usePetProcedures(String(pet.id)).data?.data ?? [];
  const [id, select] = useState("");
  const [values, set] = useState(["", "", "", ""]);
  const {data:staff}=useStaff();
  const labels = [history, diagnosis, care, vet];
  const summary = [
    pet.name,
    localizeSpeciesValue(pet.species, locale),
    pet.breed,
    pet.birth,
    pet.chip,
    pet.ownerName,
  ]
    .filter(Boolean)
    .join(" · ");
  const current = records.find((r) => String(r.id) === id);
  const [dirty, change] = useState(false);
  const canLeave = () => !dirty || window.confirm(discard);
  return (
    <Modal
      open
      title={title}
      onClose={() => {
        if (canLeave()) close();
      }}
    >
      <p className="mb-3 text-sm">{summary}</p>
      <label>
        {record}
        <select
          className={inputClass}
          value={id}
          onChange={(e) => {
            if (!canLeave()) return;
            const key = e.target.value,
              r = records.find((row) => String(row.id) === key);
            select(key);
            change(false);
            const doctor=staff?.find(x=>String(x.id)===r?.vetname);
            set([r?.anam || "", r?.diagn || "", r?.dani || "", doctor ? doctor.first_name : r?.vetname && !/^\d+$/.test(r.vetname) ? r.vetname : ""]);
          }}
        >
          <option value="">—</option>
          {records.map((r) => (
            <option key={r.id} value={r.id}>
              {r.date} · {localizeProcedureType(r.tpname, locale)}
            </option>
          ))}
        </select>
      </label>
      {labels.map((name, i) => (
        <label key={name} className="block my-2 text-sm">
          {name}
          <textarea
            className={inputClass}
            rows={i === 3 ? 1 : 3}
            value={values[i]}
            onChange={(e) => {
              set(values.map((v, j) => (j === i ? e.target.value : v)));
              change(true);
            }}
          />
        </label>
      ))}
      <Button onClick={() => window.print()}>{print}</Button>
      <div hidden>
        <PrintableDocument>
          <h1 className="font-bold text-lg">{title}</h1>
          <p>{summary}</p>
          {current && (
            <p>
              {current.date} · {localizeProcedureType(current.tpname, locale)}
            </p>
          )}
          {labels.map((name, i) => (
            <section key={name} className="mt-6">
              <h2 className="font-bold">{name}</h2>
              <p className="whitespace-pre-wrap break-words">{values[i]}</p>
            </section>
          ))}
        </PrintableDocument>
      </div>
    </Modal>
  );
}
