"use client";
import { labPresets } from "./TemplatesView";
import { useAdminMode } from "@/lib/hooks/useAdminMode";
import { StockBatch, batches } from "../StockBatch";
import { unitLabel } from "../ProcedureFieldInputs";
import { useState } from "react";
import { useProcedureForms } from "@/lib/hooks/useProcedureData";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/request";
import {
  useProducts,
  usePrices,
  useStaff,
  type PriceItem,
} from "@/lib/hooks/useClinicFeatures";
import {
  Button,
  ConfirmButton,
  Field,
  Modal,
  Notice,
  inputClass,
} from "@/components/ui/kit";
import { Tabs, pageCard } from "../pages/PageChrome";
import { useRegister } from "../FiscalCheckout";
const categories = [
  "vaccine",
  "deworm",
  "ecto",
  "lab",
  "other",
  "drug",
  "supply",
] as const;
type Category = (typeof categories)[number];
type Catalog = NonNullable<PriceItem["catalog"]>;
const extra = [
  "subtype",
  "material",
  "product",
  "serial",
  "expiry",
  "quantity",
  "unit",
] as const;
const columns = [
  "name",
  "price",
  "category",
  "species",
  "duration",
  ...extra,
  "disabled",
  "perKg",
];
export function PricesView() {
  const local = useAdminMode().data?.branch;
  const team = useTranslations("teamProfile");
  const c = useTranslations("catalog"),
    t = useTranslations("templates"),
    f = useTranslations("features");
  const stock = useProducts(),
    prices = usePrices(true),
    staff = useStaff(),
    qc = useQueryClient(),
    currency = useRegister().data?.enabled ? "₽" : "₾";
  const branches = [...new Set(staff.data?.flatMap((m) => m.branches ?? []))];
  const [cat, setCat] = useState<Category>("other"),
    [query, search] = useState(""),
    [selected, select] = useState<number[]>([]),
    [draft, set] = useState<PriceItem>(),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const rows = (prices.data ?? []).filter(
    (x) =>
      (x.catalog?.category || "other") === cat &&
      x.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const filtered = rows.filter((x) => selected.includes(x.id));
  const meta = draft?.catalog ?? {};
  function patch(data: Catalog) {
    if (draft) set({ ...draft, catalog: { ...meta, ...data } });
  }
  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      await fn();
      set(undefined);
    } catch (e) {
      fail(e instanceof Error ? e.message : f("error"));
    } finally {
      await qc.invalidateQueries({ queryKey: ["clinic-prices"] });
      lock(false);
    }
  }
  function save(item: PriceItem) {
    return apiRequest(
      item.id ? "PUT" : "POST",
      item.id ? "/prices/" + item.id : "/prices",
      local
        ? { ...item, catalog: { ...item.catalog, branches: [local] } }
        : item,
    );
  }
  const editableHere = (x: PriceItem) => !local || (x.catalog?.branches?.length === 1 && x.catalog.branches[0] === local);
  async function download(csv = false) {
    const { Workbook } = (await import("exceljs")).default;
    const wb = new Workbook(),
      ws = wb.addWorksheet("Prices");
    ws.addRow(columns);
    for (const x of (filtered.length ? filtered : (prices.data ?? [])).filter(editableHere)) {
      const m = x.catalog ?? {};
      ws.addRow([
        x.name,
        x.price,
        m.category || "other",
        m.species || "all",
        m.duration ?? 0,
        ...extra.map((k) => m[k] ?? ""),
        m.disabled ? 1 : 0,
        m.perKg ?? "",
      ]);
    }
    ws.columns.forEach((col) => (col.width = 22));
    const blob = csv
      ? new Blob(
          [
            "\ufeff",
            (await import("papaparse")).default.unparse(
              ws
                .getSheetValues()
                .slice(1)
                .map((row) => (row as unknown[]).slice(1)),
              { escapeFormulae: true },
            ),
          ],
          { type: "text/csv;charset=utf-8" },
        )
      : new Blob([await wb.xlsx.writeBuffer()]);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csv ? "VetApp-prices.csv" : "VetApp-prices.xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  async function upload(file: File) {
    if (file.size > 5e6) throw Error("5 MB");
    const { Workbook } = (await import("exceljs")).default;
    const wb = new Workbook();
    if (/\.csv$/i.test(file.name)) {
      const { data, errors } = (await import("papaparse")).default.parse<string[]>(
        await file.text(),
        { skipEmptyLines: "greedy" },
      );
      if (errors.length || data.length > 2001) throw Error(c("missing"));
      wb.addWorksheet("Prices").addRows(data);
    } else await wb.xlsx.load(await file.arrayBuffer());
    const sheet = wb.worksheets[0];
    if (!sheet || sheet.rowCount > 2001 || sheet.rowCount < 2)
      throw Error(c("missing"));
    const entries: PriceItem[] = [];
    sheet.eachRow((row, i) => {
      if (i === 1) return;
      const [name, price, category, species, duration, ...rest] = columns.map(
        (_, k) => {
          const cell = row.getCell(k + 1);
          return cell.value instanceof Date
            ? cell.value.toISOString().slice(0, 10)
            : cell.text.trim();
        },
      );
      if (
        !name ||
        !price ||
        (category && !categories.includes(category as Category)) ||
        (duration && !/^\d+$/.test(duration))
      )
        throw Error(i + " · " + c("missing"));
      entries.push({
        id: 0,
        name,
        price,
        catalog: {
          category: category || cat,
          species: species || "all",
          duration: Number(duration || 0),
          ...Object.fromEntries(extra.map((k, j) => [k, rest[j]])),
          disabled: rest[extra.length] === "1",
          ...(sheet.getRow(1).getCell(columns.length).text === "perKg" ? {perKg:rest[extra.length+1]} : {}),
        },
      });
    });
    const seen = new Set<string>();
    const changes = entries.map((entry) => {
      const key = JSON.stringify([entry.name, entry.catalog?.category]);
      const matches =
        prices.data?.filter(
          (p) =>
            editableHere(p) && p.name === entry.name &&
            (p.catalog?.category || "other") === entry.catalog?.category,
        ) ?? [];
      if (seen.has(key) || matches.length > 1)
        throw Error(entry.name + " · " + c("missing"));
      seen.add(key);
      const existing = matches[0];
      if (!existing) return entry;
      return {
        ...entry,
        id: existing.id,
        catalog: {
          ...existing.catalog,
          ...entry.catalog,
          vets: existing.catalog?.vets,
          branches: existing.catalog?.branches,
        },
      };
    });
    const count = changes.filter((x) => x.id).length;
    const summary =
      t("add") +
      " " +
      (changes.length - count) +
      " · " +
      t("edit") +
      " " +
      count;
    if (!window.confirm(summary + "?")) return;
    await apiRequest("POST", "/prices/import", changes);
    window.alert(summary);
  }
  const visit = useTranslations("visit");
  const vaccineTypes = useProcedureForms(meta.species === "cat" ? "cat" : "dog").data
    ?.find(f => f.tp === 1)?.fields.find(f => f.column === "vac")?.options ?? [];
  const units =
    cat === "vaccine"
      ? ["დოზა", "ფლაკონი", "მლ"]
      : cat === "deworm"
        ? ["აბი", "წვეთი", "მლ"]
        : cat === "ecto"
          ? ["პიპეტი", "მლ", "აბი", "საყელო"]
          : [];
  const goods = cat === "drug" || cat === "supply";
  const columnsForCategory = goods ? ["serial","expiry"] as const : cat==="lab" ? ["subtype","material"] as const : cat==="other"?["subtype"] as const:["subtype","product","serial","expiry","quantity","unit"] as const;
  const fields = extra.filter((k) =>
    k === "subtype"
      ? !goods
      : k === "material"
        ? cat === "lab"
        : k === "product"
          ? !goods && cat !== "other" && cat !== "lab"
          : cat !== "other" && cat !== "lab",
  );
  return (
    <section className={pageCard + " p-4 sm:p-5"}>
      <header className="flex flex-wrap gap-2 mb-3 items-center">
        <h1 className="mr-auto font-bold text-xl">{f("prices")}</h1>
        <label className="cursor-pointer text-primary text-sm p-2 font-medium">
          {c("import")} · CSV / XLSX
          <input
            type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void run(() => upload(file));
            }}
          />
        </label>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => run(() => download())}
        >
          {c("export")} · XLSX
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => run(() => download(true))}
        >
          {c("export")} · CSV
        </Button>
        <Button
          onClick={() =>
            set({
              id: 0,
              name: "",
              price: "",
              catalog: { category: cat, species: "all" },
            })
          }
        >
          + {f("addPrice")}
        </Button>
      </header>
      <Tabs
        label={f("prices")}
        value={cat}
        onChange={(k) => {
          setCat(k);
          search("");
          select([]);
        }}
        tabs={categories.map((k) => [k, c(k)])}
      />
      <div className="flex gap-3 flex-wrap items-center mb-3 text-sm">
        <input
          className={inputClass + " max-w-sm"}
          placeholder={t("search")}
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {rows.length} · {c("selected")} {filtered.length}
      </div>
      {error && !draft && <Notice>{error}</Notice>}
      {prices.error && <Notice>{prices.error.message}</Notice>}
      <div className="overflow-auto">
        <table className="w-full text-sm text-left whitespace-nowrap [&_td]:p-2 [&_th]:p-2">
          <thead className="bg-slate-50 text-gray-600">
            <tr>
              <th>
                <input
                  aria-label={t("all")}
                  type="checkbox"
                  checked={!!rows.length && filtered.length === rows.length}
                  onChange={(e) =>
                    select(e.target.checked ? rows.map((x) => x.id) : [])
                  }
                />
              </th>
              <th>{t("name")}</th>
 {columnsForCategory.map(k=><th key={k}>{c(k)}</th>)}
              <th>{goods ? c("unit") : c("duration")}</th>
              <th>{f("price")}</th>
              {!goods && <th>{f("vet")}</th>}
              <th>{c("active")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => {
              const shared =
                !!local &&
                (x.catalog?.branches?.length !== 1 ||
                  x.catalog.branches[0] !== local);
              const vets =
                staff.data?.filter((s) => x.catalog?.vets?.includes(s.id)) ??
                [];
              return (
                <tr className="border-b border-gray-100" key={x.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={x.name}
                      checked={selected.includes(x.id)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, x.id]
                            : selected.filter((k) => k !== x.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <strong>{x.name}</strong>
                    </td>
 {columnsForCategory.map(k=><td key={k}>{k==="unit"&&x.catalog?.unit?unitLabel(x.catalog.unit,visit):x.catalog?.[k]||"—"}</td>)}
 <td>
                    {(goods ? x.catalog?.unit : x.catalog?.duration) || "—"}
                  </td>
                  <td>
                    {x.price} {currency}
                  </td>
                  {!goods && (
                    <td>
                      <details title={vets.map((s) => s.first_name).join(", ")}>
                        <summary className="cursor-pointer">
                          {vets.length}
                        </summary>
                        {vets.map((s) => (
                          <p key={s.id}>{s.first_name}</p>
                        ))}
                      </details>
                    </td>
                  )}
                  <td>
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={c("active") + " " + x.name}
                      disabled={busy || shared}
                      checked={!x.catalog?.disabled}
                      onChange={() =>
                        run(() =>
                          save({
                            ...x,
                            catalog: {
                              category: cat,
                              ...x.catalog,
                              disabled: !x.catalog?.disabled,
                            },
                          }),
                        )
                      }
                    />
                  </td>
                  <td>
                    <div className="flex gap-1">
                      <Button
                        small
                        disabled={shared}
                        variant="ghost"
                        onClick={() =>
                          set({
                            ...x,
                            catalog: { category: cat, ...x.catalog },
                          })
                        }
                      >
                        {t("edit")}
                      </Button>
                      <Button
                        small
                        variant="ghost"
                        onClick={() =>
                          set({
                            ...x,
                            id: 0,
                            name: x.name + " (2)",
                            catalog: { category: cat, ...x.catalog },
                          })
                        }
                      >
                        {t("duplicate")}
                      </Button>
                      <ConfirmButton
                        disabled={busy || shared}
                        confirmLabel={f("confirmDelete")}
                        onConfirm={() =>
                          run(() => apiRequest("DELETE", "/prices/" + x.id))
                        }
                      >
                        {t("remove")}
                      </ConfirmButton>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p className="p-8 text-center text-gray-500">
          {prices.isLoading ? f("loading") : f("none")}
        </p>
      )}
      {draft && (
        <Modal
          wide
          open
          title={c(cat)}
          onClose={() => {
            if (!busy) set(undefined);
          }}
        >
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => save(draft));
            }}
          >
            {error && <Notice>{error}</Notice>}
            <Field label={t("name")}>
              <input
                required
                className={inputClass}
                value={draft.name}
                list={cat === "lab" ? "preset-labs" : undefined}
                onChange={(e) => {
                  const name = e.target.value;
                  const preset =
                    cat === "lab" && labPresets.find((x) => x.name === name);
                  set({
                    ...draft,
                    name,
                    ...(preset
                      ? { catalog: { ...meta, species: preset.species } }
                      : {}),
                  });
                }}
              />
            </Field>
            {cat === "lab" && (
              <datalist id="preset-labs">
                {labPresets.map((x) => (
                  <option key={x.name}>{x.name}</option>
                ))}
              </datalist>
            )}
            <Field label={f("price")}>
              <input
                required
                className={inputClass}
                value={draft.price}
                onChange={(e) => set({ ...draft, price: e.target.value })}
              />
            </Field>
            <Field label={f("species")}>
              <select
                className={inputClass}
                value={meta.species || "all"}
                onChange={(e) => patch({ species: e.target.value, ...(cat === "vaccine" ? { subtype: "" } : {}) })}
              >
                {["all", "dog", "cat", "other"].map((s) => (
                  <option key={s} value={s}>
                    {t(s)}
                  </option>
                ))}
              </select>
            </Field>
            {!goods && (
              <Field label={c("duration")}>
                <input
                  min={0}
                  max={1440}
                  type="number"
                  className={inputClass}
                  value={meta.duration ?? ""}
                  onChange={(e) => patch({ duration: Number(e.target.value) })}
                />
              </Field>
            )}
            {cat==="deworm" && <Field label={visit("perKg")}>
              <input className={inputClass} type="number" min="0.001" step="0.001" value={meta.perKg??""}
                onChange={e=>patch({perKg:e.target.value})}/>
              <small>{visit("checkWeight")}</small>
            </Field>}
            {fields.map((k) => (
              <Field key={k} label={c(k)}>
                {k === "subtype" && cat === "vaccine" ? (
                  <select className={inputClass} value={meta.subtype ?? ""} onChange={e => patch({subtype: e.target.value})}>
                    <option value="">—</option>
                    {!!meta.subtype && !vaccineTypes.includes(meta.subtype) && <option disabled value={meta.subtype}>{meta.subtype}</option>}
                    {vaccineTypes.map(type => <option key={type}>{type}</option>)}
                  </select>
                ) : k === "unit" && units.length ? (
                  <select
                    className={inputClass}
                    value={meta.unit ?? ""}
                    onChange={(e) =>
                      patch({
                        unit: e.target.value,
                        quantity: meta.quantity || (e.target.value ? "1" : ""),
                      })
                    }
                  >
                    <option value="">—</option>
                    {units.map((u) => (
                      <option key={u} value={u}>
                        {unitLabel(u, visit)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={k === "expiry" ? "date" : "text"}
                    list={k === "product" ? "catalog-products" : undefined}
                    className={inputClass}
                    value={meta[k] ?? ""}
                    onChange={(e) => {
                      const drug =
                        k === "product"
                          ? prices.data?.find(
                              (x) =>
                                x.catalog?.category === "drug" &&
                                x.name === e.target.value,
                            )
                          : undefined;
                      if (k !== "product") {
                        patch({ [k]: e.target.value });
                        return;
                      }
                      const lots = batches(stock.data, e.target.value);
                      // Fill the batch details only when the name picks a
                      // known drug or stock batch; while typing (or fixing a
                      // typo) the fields already filled in stay as they are.
                      if (!drug && !lots.length) {
                        patch({ product: e.target.value });
                        return;
                      }
                      const lot = lots.length === 1 ? lots[0] : undefined;
                      patch({
                        product: e.target.value,
                        serial:
                          lot?.serial ??
                          (lots.length ? "" : (drug?.catalog?.serial ?? "")),
                        expiry:
                          lot?.expiry ??
                          (lots.length ? "" : (drug?.catalog?.expiry ?? "")),
                        unit: units.includes(drug?.catalog?.unit ?? "")
                          ? drug?.catalog?.unit
                          : meta.unit ?? "",
                        quantity: drug?.catalog?.quantity || meta.quantity || "1",
                      });
                    }}
                  />
                )}
              </Field>
            ))}
            {!!meta.product && (
              <StockBatch
                products={stock.data}
                name={meta.product}
                apply={(serial, expiry) => patch({ serial, expiry })}
              />
            )}
            <datalist id="catalog-products">
              {stock.data
                ?.filter((x) => x.quantity > 0)
                .map((x) => (
                  <option key={"stock" + x.id}>{x.name}</option>
                ))}
              {prices.data
                ?.filter(
                  (x) => x.catalog?.category === "drug" && !x.catalog.disabled,
                )
                .map((x) => (
                  <option key={x.id}>{x.name}</option>
                ))}
            </datalist>
            {!local && branches.length > 0 && (
              <fieldset className="sm:col-span-2">
                <legend className="text-sm mb-2">{team("branch")}</legend>
                <label className="mr-4 text-sm">
                  <input
                    type="checkbox"
                    checked={!meta.branches?.length}
                    onChange={() => patch({ branches: [] })}
                  />{" "}
                  {t("all")}
                </label>
                {branches.map((b) => (
                  <label key={b} className="mr-4 text-sm">
                    <input
                      type="checkbox"
                      checked={meta.branches?.includes(b) ?? false}
                      onChange={(e) =>
                        patch({
                          branches: e.target.checked
                            ? [...(meta.branches ?? []), b]
                            : meta.branches?.filter((x) => x !== b),
                        })
                      }
                    />{" "}
                    {b}
                  </label>
                ))}
              </fieldset>
            )}
            {!goods && (
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-sm font-semibold">
                  {f("vet")}
                </legend>
                {staff.data?.map((s) => (
                  <label className="inline-block text-sm mr-4" key={s.id}>
                    <input
                      type="checkbox"
                      checked={meta.vets?.includes(s.id) ?? false}
                      onChange={(e) =>
                        patch({
                          vets: e.target.checked
                            ? [...(meta.vets ?? []), s.id]
                            : meta.vets?.filter((id) => id !== s.id),
                        })
                      }
                    />{" "}
                    {s.first_name}
                  </label>
                ))}
              </fieldset>
            )}
            <button
              disabled={busy}
              className="rounded-lg bg-primary text-white py-2 sm:col-span-2"
            >
              {t("save")}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
