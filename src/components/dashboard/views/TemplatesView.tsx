"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/request";
import { useClinicPrices } from "@/lib/hooks/useProcedureData";
import { Modal, Notice, ConfirmButton, inputClass } from "@/components/ui/kit";
import { Tabs, pageCard } from "../pages/PageChrome";

const kinds = ["diagnosis", "procedure", "lab", "test"] as const;
type Kind = (typeof kinds)[number];
const species = ["all", "dog", "cat", "other"] as const;
export type Template = {
  id?: number;
  name: string;
  species: string;
  kind: Kind;
  shared: boolean;
  mine?: boolean;
  editable?: boolean;
  data: {
    notes: string[];
    columns: string[];
    rows: string[][];
    prices: number[];
  };
};
export const labPresets = [
  {
    name: "CBC",
    species: "all",
    kind: "lab",
    labels: ["WBC", "RBC", "HGB", "PLT"],
  },
  {
    name: "Biochemistry",
    species: "all",
    kind: "lab",
    labels: ["ALT", "AST", "GLU", "CREA"],
  },
  { name: "FeLV / FIV", species: "cat", kind: "test", labels: ["FeLV", "FIV"] },
  { name: "CPV / CDV", species: "dog", kind: "test", labels: ["CPV", "CDV"] },
] as const;
export function useLabPresets(): Template[] {
  const t = useTranslations("templates");
  return labPresets.map(({ name, species, kind, labels }, i) => ({
    id: -1 - i,
    name,
    species,
    kind,
    shared: true,
    data: {
      notes: ["", "", "", ""],
      prices: [],
      columns: [
        t("indicator"),
        t("result"),
        ...(kind === "lab" ? [t("norm")] : []),
      ],
      rows: labels.map((l) => (kind === "lab" ? [l, "", ""] : [l, ""])),
    },
  }));
}
export function useTemplates() {
  return useQuery({
    queryKey: ["clinic-templates"],
    queryFn: () => apiRequest<Template[]>("GET", "/templates"),
    staleTime: 0,
  });
}
const btn =
  "rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-primary hover:bg-blue-50 cursor-pointer";
const primary =
  "rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white cursor-pointer disabled:opacity-50";
export function TemplatesView() {
  const c = useTranslations("catalog");
  const t = useTranslations("templates"),
    v = useTranslations("visit"),
    f = useTranslations("features");
  const q = useTemplates(),
    prices = useClinicPrices();
  const [kind, setKind] = useState<Kind>("diagnosis"),
    [search, setSearch] = useState(""),
    [mine, setMine] = useState(false);
  const [draft, set] = useState<Template | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const items = [...(q.data ?? []), ...useLabPresets()].filter(
    (x) =>
      x.kind === kind &&
      (!mine || x.mine) &&
      x.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  function create() {
    const columns = [
      t("indicator"),
      t("result"),
      ...(kind === "test" ? [] : [t("norm")]),
    ];
    setError("");
    set({
      name: "",
      kind,
      species: "all",
      shared: false,
      data: {
        notes: ["", "", "", ""],
        columns,
        rows: [columns.map(() => "")],
        prices: [],
      },
    });
  }
  async function commit(x: Template, remove = false) {
    setBusy(true);
    setError("");
    try {
      await apiRequest(
        remove ? "DELETE" : x.id ? "PUT" : "POST",
        "/templates" + (x.id ? "/" + x.id : ""),
        remove ? undefined : x,
      );
      await q.refetch();
      set(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : f("error"));
    } finally {
      setBusy(false);
    }
  }
  const d = draft?.data;
  function patch(data: Partial<Template["data"]>) {
    if (draft) set({ ...draft, data: { ...draft.data, ...data } });
  }
  return (
    <section className={pageCard + " p-4 sm:p-6"}>
      <div className="flex flex-wrap justify-between gap-3 mb-3">
        <h1 className="font-bold text-xl">{t("title")}</h1>
        <button className={primary} onClick={create}>
          + {t("add")}
        </button>
      </div>
      <Tabs
        label={t("title")}
        tabs={kinds.map((k) => [k, t(k)])}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setSearch("");
        }}
      />
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <input
          type="search"
          className={inputClass + " max-w-sm"}
          placeholder={t("search")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {[false, true].map((m) => (
          <button
            key={String(m)}
            aria-pressed={m === mine}
            className={m === mine ? primary : btn}
            onClick={() => setMine(m)}
          >
            {t(m ? "mine" : "all")}
          </button>
        ))}
        <span className="text-sm text-gray-500">{items.length}</span>
      </div>
      {(q.error || (!draft && error)) && (
        <Notice>{q.error?.message || error}</Notice>
      )}
      {q.isLoading
        ? f("loading")
        : !items.length && (
            <p className="py-12 text-center text-gray-500">{f("none")}</p>
          )}
      {items.map((x) => (
        <div
          key={x.id}
          className="flex flex-wrap items-center gap-2 border-t border-gray-100 py-3"
        >
          <div className="mr-auto">
            <strong>{x.name}</strong>
            <p className="text-xs text-gray-500">
              {t(x.species as (typeof species)[number])} ·{" "}
              {(x.id ?? 0) < 0 ? "VetApp" : t(x.shared ? "shared" : "mine")}
            </p>
          </div>
          <button
            className={btn}
            onClick={() =>
              set({ ...x, id: undefined, shared: false, name: x.name + " (2)" })
            }
          >
            {t("duplicate")}
          </button>
          {x.editable && (
            <>
              <button className={btn} onClick={() => set(x)}>
                {t("edit")}
              </button>
              <ConfirmButton
                disabled={busy}
                confirmLabel={f("confirmDelete")}
                onConfirm={() => void commit(x, true)}
              >
                {t("remove")}
              </ConfirmButton>
            </>
          )}
        </div>
      ))}
      {draft && d && (
        <Modal
          wide
          open
          title={draft.id ? t("edit") : t("add")}
          onClose={() => {
            if (!busy) set(null);
          }}
        >
          <form
            className="space-y-4 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              void commit(draft);
            }}
          >
            <div className="grid sm:grid-cols-2 gap-3">
              <label>
                {t("name")}
                <input
                  required
                  maxLength={120}
                  className={inputClass}
                  value={draft.name}
                  onChange={(e) => set({ ...draft, name: e.target.value })}
                />
              </label>
              <label>
                {f("species")}
                <select
                  className={inputClass}
                  value={draft.species}
                  onChange={(e) => set({ ...draft, species: e.target.value })}
                >
                  {species.map((s) => (
                    <option key={s} value={s}>
                      {t(s)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {kind === "diagnosis" ? (
              ["anamnesis", "diagnosis", "research", "recommendations"].map((key, i) => (
                <label className="block" key={key}>
                  {v(key)}
                  <textarea
                    rows={3}
                    className={inputClass}
                    value={d.notes[i] ?? ""}
                    onChange={(e) =>
                      patch({
                        notes: fourNotes(d.notes).map((n, j) =>
                          j === i ? e.target.value : n,
                        ),
                      })
                    }
                  />
                </label>
              ))
            ) : (
              <>
                <label className="block">
                  {t("select")}
                  <select
                    className={inputClass}
                    value={kind === "procedure" ? "" : (d.prices[0] ?? "")}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      set({
                        ...draft,
                        name:
                          draft.name ||
                          prices.data?.find((p) => p.id === id)?.name ||
                          "",
                        data: {
                          ...d,
                          prices:
                            kind === "procedure"
                              ? [...new Set([...d.prices, id])]
                              : id
                                ? [id]
                                : [],
                        },
                      });
                    }}
                  >
                    <option value="" disabled={kind === "procedure"}>
                      —
                    </option>
                    {kind !== "procedure" && !!d.prices[0] && !prices.data?.some(p => p.id === d.prices[0] && p.catalog?.category==="lab") && (
                      <option disabled value={d.prices[0]}>{c("unavailableItems")} #{d.prices[0]}</option>
                    )}
                    {prices.data?.filter(p=>kind==="procedure"||p.catalog?.category==="lab").map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.price}
                      </option>
                    ))}
                  </select>
                </label>
                {kind === "procedure" ? (
                  d.prices.map((id) => (
                    <div key={id}>
                      {prices.data?.find((p) => p.id === id)?.name ?? id}{" "}
                      <button
                        type="button"
                        className={btn}
                        onClick={() =>
                          patch({ prices: d.prices.filter((p) => p !== id) })
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr>
                            {d.columns.map((c, i) => (
                              <th key={i} className="min-w-32">
                                <input
                                  required
                                  className={inputClass}
                                  value={c}
                                  onChange={(e) =>
                                    patch({
                                      columns: d.columns.map((a, b) =>
                                        b === i ? e.target.value : a,
                                      ),
                                    })
                                  }
                                />
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {d.rows.map((row, i) => (
                            <tr key={i}>
                              {row.map((c, j) => (
                                <td key={j}>
                                  <input
                                    aria-label={d.columns[j]}
                                    required={j === 0}
                                    className={inputClass}
                                    value={c}
                                    onChange={(e) =>
                                      patch({
                                        rows: d.rows.map((r, a) =>
                                          a === i
                                            ? r.map((s, b) =>
                                                b === j ? e.target.value : s,
                                              )
                                            : r,
                                        ),
                                      })
                                    }
                                  />
                                </td>
                              ))}
                              <td>
                                <button
                                  type="button"
                                  disabled={d.rows.length === 1}
                                  className={btn}
                                  onClick={() =>
                                    patch({
                                      rows: d.rows.filter((_, a) => i !== a),
                                    })
                                  }
                                >
                                  ×
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <button
                      type="button"
                      className={btn}
                      onClick={() =>
                        patch({ rows: [...d.rows, d.columns.map(() => "")] })
                      }
                    >
                      + {t("row")}
                    </button>
                    {kind === "lab" && (
                      <button
                        type="button"
                        className={btn}
                        onClick={() =>
                          patch({
                            columns: [...d.columns, ""],
                            rows: d.rows.map((r) => [...r, ""]),
                          })
                        }
                      >
                        + {t("column")}
                      </button>
                    )}
                  </>
                )}
              </>
            )}
            <label className="block">
              <input
                type="checkbox"
                checked={draft.shared}
                onChange={(e) => set({ ...draft, shared: e.target.checked })}
              />{" "}
              {t("shared")}
            </label>
            {error && <Notice>{error}</Notice>}
            <button
              disabled={
                busy ||
                !draft.name.trim() ||
                (kind === "procedure" && !d.prices.length) ||
                (kind === "diagnosis" && !d.notes.join("").trim())
              }
              className={primary}
            >
              {t("save")}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

/**
 * What a diagnosis template's notes fill in. The third was the clinic's
 * private note before the prescription existed, so it fills the research
 * note, which has a lock; the owner's prescription is a fourth.
 */
export const NOTE_COLUMNS = ["anam", "diagn", "research", "dani"] as const;
type NoteColumn = (typeof NOTE_COLUMNS)[number];
const fourNotes = (notes: string[]) => NOTE_COLUMNS.map((_, i) => notes[i] ?? "");

export function NoteHeading({species, column, label, append}: {
  species: string;
  column: NoteColumn;
  label: string;
  append: (text: string) => void;
}) {
  const index = NOTE_COLUMNS.indexOf(column);
  return (
    <div className="flex min-h-8 items-center justify-between gap-2 text-sm font-semibold text-primary-dark">
      {label}
      <DiagnosisPicker species={species} field={{index, label}} apply={notes => append(notes[index] ?? "")} />
    </div>
  );
}

export function DiagnosisPicker({
  species,
  apply,
  field,
}: {
  field?: {index: number; label: string};
  species: string;
  apply: (notes: string[]) => void;
}) {
  const t = useTranslations("templates"),
    q = useTemplates();
  const items =
    q.data?.filter(
      (x) =>
        x.kind === "diagnosis" && (!field || x.data.notes[field.index]?.trim()) &&
        (x.species === "all" || x.species === species),
    ) ?? [];
  if (field && !items.length) return null;
  const caption = field ? t("apply") + " · " + field.label : t("apply");
  return (
    <select
      aria-label={caption}
      title={caption}
      className={field ? "size-8 appearance-none rounded-md bg-blue-50 text-center text-lg font-bold text-primary cursor-pointer hover:bg-blue-100" : btn + " max-w-full"}
      value=""
      onChange={(e) => {
        const item = items.find((x) => x.id === Number(e.target.value));
        if (item) apply(item.data.notes);
      }}
    >
      <option value="" disabled>
        {field ? "+" : "+ " + t("apply")}
      </option>
      {items.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </select>
  );
}
