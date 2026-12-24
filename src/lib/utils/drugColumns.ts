import type { ProcedureForm } from "@/lib/hooks/useProcedureData";

const OTHER = "სხვა";

/** The listed spelling of a product typed in any case, or the text as typed. */
function canonical(drug: string, options: string[]): string {
  const n = drug.toLowerCase();
  return options.find((o) => o.toLowerCase() === n) ?? drug;
}

/** The units that tell which kind of ectoparasite product a typed name is. */
const ECTO_GROUP_BY_UNIT: Record<string, string> = { "პიპეტი": "წვეთები", "აბი": "აბები", "საყელო": "საყელო", "მლ": "სპრეი" };

const ECTO_GROUP_BY_KIND: Record<string, string> = { "წვეთები": "წვეთები", "აბი": "აბები", "საყელო": "საყელო", "სპრეი": "სპრეი" };

/** How the legacy row stores the product of a procedure form. */
export interface DrugColumns {
  /** Columns the product field replaces in the form. */
  columns: string[];
  /** Every product the form lists, for the search. */
  options: string[];
  /** Row values for a product (clears the other kinds' columns). `kind` is a
   * warehouse product's own type and decides before the unit does. */
  write: (drug: string, unit: string, original?: Record<string, string>, kind?: string) => Record<string, string>;
  /** The product a saved row holds (the first, when an old row has several). */
  read: (row: Record<string, string>) => string;
  /** Every product a saved row holds. */
  all: (row: Record<string, string>) => string[];
}

/** How a form stores its product, or null when it is a plain field (vaccines, other species). */
export function drugColumns(form: ProcedureForm | undefined): DrugColumns | null {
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
      write: (typed, unit, original, kind) => {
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
        const byUnit = groups.find((x) => x.group === (ECTO_GROUP_BY_KIND[kind ?? ""] ?? ECTO_GROUP_BY_UNIT[unit]));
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
