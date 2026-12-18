"use client";
import { RESULT_NEGATIVE, RESULT_POSITIVE } from "../ProcedureFieldInputs";
import { usePermissions } from "@/lib/hooks/useClinicFeatures";
import { useState, useImperativeHandle, type Ref } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { getStoredSession } from "@/lib/utils/session";
import {
  usePrices,
  useStaff,
  useInvalidatePet,
  type ProcedureRow,
} from "@/lib/hooks/useClinicFeatures";
import { NoteHeading, useTemplates, useLabPresets } from "../views/TemplatesView";
import { PayUnpaidModal, PetRecords } from "./PetRecords";
import { PhoneLink } from "../pages/PageChrome";
import { inputClass, Notice, ConfirmButton, Modal } from "@/components/ui/kit";
import { pageCard } from "../pages/PageChrome";
import { LabReport } from "./LabReport";
import { PrintableDocument } from "@/components/ui/printable-document";
import { speciesKey, localizeSpeciesValue } from "@/lib/utils/localize";
import type { PetDetail } from "@/lib/types/api";

export function rangeArrow(value: string, range: string) {
  const match = range
    ?.trim()
    .match(/^([+-]?\d+(?:[.,]\d+)?)\s*[-–—]\s*([+-]?\d+(?:[.,]\d+)?)$/);
  if (!match || !/^[-+]?\d+(?:[.,]\d+)?$/.test(value.trim())) return "";
  const [x, min, max] = [value, match[1], match[2]].map((v) =>
    Number(v.replace(",", ".")),
  );
  return min > max ? "" : x < min ? "↓" : x > max ? "↑" : "";
}
const btn =
  "rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-primary disabled:opacity-50 cursor-pointer";
export function LabTab({
  another,
  pet,
  petId,
  owner,
  guard,
  done,
  neuteringLabel,
}: {
  another:()=>void;
  pet: PetDetail;
  petId: string;
  owner?: string;
  guard: Ref<() => boolean>;
  done: () => void;
  neuteringLabel: string;
}) {
  const t = useTranslations("templates"),
    v = useTranslations("visit"),
    p = useTranslations("pages"),
    f = useTranslations("features"),
    locale = useLocale();
  const canCollect = usePermissions().payments;
  const templates = useTemplates(),
    prices = usePrices(),
    staff = useStaff(),
    invalidate = useInvalidatePet(),
    qc = useQueryClient();
  const species = speciesKey(pet.species);
  const [printing, setPrinting] = useState(false);
  const [selected, choose] = useState(""),
    [name, setName] = useState(""),
    [price, setPrice] = useState(""),
    [date, setDate] = useState(todayGeorgia),
    [vet, setVet] = useState(String(getStoredSession()?.user.id ?? ""));
  const [rows, setRows] = useState<string[][]>([]),
    [columns, setColumns] = useState<string[]>([]),
    [test, setTest] = useState(false);
  const [anam, setAnam] = useState(""),
    [dani, setDani] = useState(""),
    [file, setFile] = useState<File>(),
    [saved, setSaved] = useState<ProcedureRow>(),
    [pay, setPay] = useState(false),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  const [attempt] = useState(() => crypto.randomUUID());
  useImperativeHandle(
    guard,
    () => () =>
      !busy &&
      ((saved && !file) ||
        (!name && !file && !anam && !dani && !price && !selected && !rows.length) ||
        window.confirm(p("discardChanges"))),
  );
  const labPrices = prices.data?.filter(
    (x) =>
      !x.catalog ||
      (x.catalog.category === "lab" &&
        !x.catalog.disabled &&
        [undefined, "", "all", species].includes(x.catalog.species)),
  );
  const options = [...(templates.data ?? []), ...useLabPresets()].filter(
    (x) =>
      ["lab", "test"].includes(x.kind) && [species, "all"].includes(x.species),
  );
  function pick(value: string) {
    if (rows.length && !window.confirm(p("discardChanges"))) return;
    const x = options.find((x) => String(x.id) === value);
    choose(value);
    setRows(x?.data.rows ?? []);
    setColumns(x?.data.columns ?? []);
    setTest(x?.kind === "test");
    if (x) {
      const item = labPrices?.find((a) =>
        x.data.prices[0] ? a.id === x.data.prices[0] : a.name === x.name,
      );
      setName(item?.name ?? x.name);
      setPrice(item?.price ?? "");
    }
  }
  const resultRows = rows.map((r) =>
    r.map((c, j) =>
      j === 1 && !test ? (c + " " + rangeArrow(c, r[2])).trim() : c,
    ),
  );
  const report = columns.length
    ? [columns, ...resultRows].map((r) => r.join(" | ")).join("\n")
    : "";
  async function save(finish: boolean) {
    setBusy(true);
    setErr("");
    try {
      let row = saved;
      if (!row) {
        if (file)
          await apiRequest("GET", "/pets/" + petId + "/files/availability");
        row = await apiRequest<ProcedureRow>(
          "POST",
          "/procedures",
          {
            uuid: petId,
            owner,
            tp: 116,
            date,
            price,
            vetname: vet,
            vac: name.trim(),
            anam,
            dani,
            coment: report,
          },
          { "Idempotency-Key": attempt },
        );
        setSaved(row);
        invalidate(petId);
      }
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        await apiRequest(
          "POST",
          `/pets/${petId}/procedures/${row.id}/files`,
          fd,
        );
        setFile(undefined);
        qc.invalidateQueries({ queryKey: ["pet-files", petId] });
        qc.invalidateQueries({ queryKey: ["procedure-files", petId, row.id] });
      }
      if (finish) {
        await apiRequest("POST", `/procedures/${row.id}/finish`);
        done();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : f("error"));
    } finally {
      setBusy(false);
    }
  }
  const ready =
    !!name.trim() &&
    !!date &&
    !!vet &&
    /^\d+(?:\.\d{1,2})?$/.test(price) &&
    !!(file || saved || rows.length) &&
    columns.every(c => c.trim() && !c.includes(" | ")) &&
    rows.every(r => r[0]?.trim() && r.every(c => !c.includes(" | ")) && (!test || r[1]));
  return (
    <div className="grid gap-3 items-start @min-[780px]:grid-cols-[240px_minmax(0,1fr)]">
      <aside className={pageCard + " p-4 space-y-2 text-sm"}>
        <strong className="text-lg">{pet.name}</strong>
        <p>
          {[localizeSpeciesValue(pet.species, locale), pet.breed].filter(Boolean).join(" · ")}
        </p>
        <p>{pet.ownerName}</p>
        {pet.ownerPhone && <PhoneLink phone={pet.ownerPhone} />}
      </aside>
      <div className="min-w-0 space-y-3">
        <section className={pageCard + " p-4 text-sm space-y-3"}>
          <h2 className="text-lg font-bold">{p("labTab")}</h2>
          <fieldset
            disabled={busy || !!saved}
            className="min-w-0 grid gap-3 sm:grid-cols-2"
          >
            <label>
              {t("apply")}
              <select
                className={inputClass}
                value={selected}
                onChange={(e) => pick(e.target.value)}
              >
                <option value="">—</option>
                {options.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("name")}
              <input
                list="lab-prices"
                className={inputClass}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  const selectedPrice=labPrices?.find((a)=>a.name===e.target.value);
                  if(selectedPrice)setPrice(selectedPrice.price);
                  else if(labPrices?.some(a=>a.name===name && price===a.price))setPrice("");
                }}
              />
              <datalist id="lab-prices">
                {labPrices?.map((a) => (
                  <option key={a.id} value={a.name} />
                ))}
              </datalist>
            </label>
            <label>
              {f("vet")}
              <select
                className={inputClass}
                value={vet}
                onChange={(e) => setVet(e.target.value)}
              >
                {staff.data?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.first_name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {f("date")}
              <input
                className={inputClass}
                type="date"
                max={todayGeorgia()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              {f("price")}
              <input
                className={inputClass}
                value={price}
                inputMode="decimal"
                onChange={(e) => setPrice(e.target.value.replace(",", "."))}
              />
            </label>
          </fieldset>
          <label className={btn + " inline-flex items-center gap-2 focus-within:ring-2"}>
            + {f("upload")}
            <input
              className="sr-only"
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/heic,image/heif,image/webp"
              disabled={busy || (!!saved && !file)}
              onChange={(e) => {
                const x = e.target.files?.[0];
                if (!x) return;
                if (
                  x.size > 15 * 1024 * 1024 ||
                  !(
                    x.type === "application/pdf" ||
                    /^image\/(jpeg|png|heic|heif|webp)$/.test(x.type)
                  )
                ) {
                  setErr("PDF / JPG / PNG · 15 MB");
                  e.target.value = "";
                  return;
                }
                setErr("");
                setFile(x);
              }}
            />
          </label>
          {file && (
            <button
              className={btn}
              disabled={busy || (!!saved && !rows.length)}
              onClick={() => {
                setFile(undefined);
                setErr("");
              }}
            >
              {f("delete")} · {file.name}
            </button>
          )}
          {!saved && <fieldset disabled={busy} className="flex flex-wrap gap-2">
            {!columns.length ? <button type="button" className={btn} onClick={() => {
              setColumns([t("indicator"), t("result"), t("norm")]);
              setRows([["", "", ""]]);
              setTest(false);
            }}>+ {t("indicator")} / {t("result")} / {t("norm")}</button> : <>
              <button type="button" className={btn} onClick={() => setRows([...rows, columns.map(() => "")])}>+ {t("row")}</button>
              {!test && <button type="button" className={btn} onClick={() => {
                setColumns([...columns, t("column")+" "+(columns.length+1)]);
                setRows(rows.map(r => [...r, ""]));
              }}>+ {t("column")}</button>}
            </>}
          </fieldset>}
          {columns.length > 0 && (
            <div className="overflow-x-auto">
              {saved ? (
                <LabReport report={report} />
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr>
                      {columns.map((c, i) => (
                        <th className="p-2" key={i}>
                          <div className="flex items-center gap-1">
                            <input disabled={busy} className={inputClass} value={c} aria-label={t("column")+" "+(i+1)}
                              onChange={e => setColumns(columns.map((v,j) => j===i ? e.target.value : v))}/>
                            {i>=3 && <button type="button" disabled={busy} aria-label={f("delete")+" "+c} onClick={()=>{
                              setColumns(columns.filter((_,j)=>i!==j));
                              setRows(rows.map(r=>r.filter((_,j)=>i!==j)));
                            }}>×</button>}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((c, j) => {
                          const flag =
                            j === 1 && !test ? rangeArrow(c, r[2]) : "";
                          const change = (x: string) =>
                            setRows(
                              rows.map((a, k) =>
                                k === i
                                  ? a.map((b, l) => (l === j ? x : b))
                                  : a,
                              ),
                            );
                          return (
                            <td className="min-w-32 p-1" key={j}>
                              {test && j === 1 ? (
                                <select
                                  className={inputClass}
                                  disabled={busy} aria-label={r[0]}
                                  value={c}
                                  onChange={(e) => change(e.target.value)}
                                >
                                  <option value="">—</option>
                                  <option value={RESULT_POSITIVE}>{v("positive")}</option>
                                  <option value={RESULT_NEGATIVE}>{v("negative")}</option>
                                </select>
                              ) : (
                                <div className="flex items-center">
                                  <input
                                    disabled={busy} aria-label={columns[j] + " " + (i + 1)}
                                    className={
                                      inputClass +
                                      (flag ? " !text-red-600 font-bold" : "")
                                    }
                                    value={c}
                                    onChange={(e) => change(e.target.value)}
                                  />
                                  {flag && (
                                    <b className="text-red-600">{flag}</b>
                                  )}
                                </div>
                              )}
                            </td>
                          );
                        })}
                        <td><button type="button" disabled={busy} className="p-2 text-red-600"
                          aria-label={f("delete")+" "+t("row")+" "+(i+1)}
                          onClick={()=>{
                            setRows(rows.filter((_,k)=>k!==i));
                            if(rows.length===1){setColumns([]); choose(""); setTest(false);}
                          }}>×</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
          {!!(rows.length || file || saved) && (
            <fieldset
              disabled={busy || !!saved}
              className="grid gap-3 sm:grid-cols-2"
            >
              <div>
                <NoteHeading species={species} column="anam" label={v("anamnesis")}
                  append={text => setAnam(p => [p, text].filter(Boolean).join("\n"))} />
                <textarea aria-label={v("anamnesis")}
                  className={inputClass}
                  value={anam}
                  onChange={(e) => setAnam(e.target.value)}
                />
              </div>
              <label>
                {v("prescription")}
                <textarea
                  className={inputClass}
                  value={dani}
                  onChange={(e) => setDani(e.target.value)}
                />
              </label>
            </fieldset>
          )}
          {err && <Notice>{err}</Notice>}
          {saved && !file && (
            <p role="status" className="text-emerald-700">
              {p("savedInfo")}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              className={btn}
              disabled={!ready || busy || (!!saved && !file)}
              onClick={() => save(false)}
            >
              {f("save")}
            </button>
            <button
              className={btn}
              disabled={!ready || busy}
              onClick={() => save(true)}
            >
              {p("finishVisit")}
            </button>
            <button
              className={btn}
              disabled={!saved || !!file}
              onClick={() => setPrinting(true)}
            >
              {p("print")}
            </button>
            <button
              className={btn}
              hidden={!canCollect}
              disabled={!saved || busy || !!file || saved.phone === "1"}
              onClick={() => setPay(true)}
            >
              {p("confirmPayment")}
            </button>
            {saved && <button type="button" className={btn} disabled={busy||!!file} onClick={another}>+ {p("newRecord")}</button>}
            <ConfirmButton
              disabled={!saved || busy || saved.phone === "1"}
              confirmLabel={f("confirmDelete")}
              onConfirm={async () => {
                try {
                  if (saved)
                    await apiRequest("DELETE", "/procedures/" + saved.id);
                  invalidate(petId);
                  done();
                } catch (e) {
                  setErr(e instanceof Error ? e.message : f("error"));
                }
              }}
            >
              {f("delete")}
            </ConfirmButton>
          </div>
          {saved && printing && (
            <Modal wide open title={p("print")} onClose={() => setPrinting(false)}>
              <PrintableDocument>
                <h1>
                  {pet.name} · {name}
                </h1>
                <p>
                  {date} ·{" "}
                  {staff.data?.find((s) => String(s.id) === vet)?.first_name}
                </p>
                <LabReport report={report} />
                <p>
                  {v("anamnesis")} — {anam}
                </p>
                <p>
                  {v("prescription")} — {dani}
                </p>
              </PrintableDocument>
              <button className={btn} onClick={() => window.print()}>{p("print")}</button>
            </Modal>
          )}
        </section>
        <section className={pageCard + " p-4"}>
          <PetRecords
            petId={petId}
            species={species}
            filter="lab"
            neuteringLabel={neuteringLabel}
            onRemoved={(id) => {
              if (saved?.id === id) done();
            }}
          />
        </section>
      </div>
      {pay && saved && (
        <PayUnpaidModal
          petId={petId}
          items={[saved]}
          locale={locale}
          onClose={() => setPay(false)}
          onPaid={() => {
            invalidate(petId);
            done();
          }}
        />
      )}
    </div>
  );
}
