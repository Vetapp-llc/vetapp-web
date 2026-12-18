import {todayGeorgia} from "@/lib/api/request";
import type { Product } from "@/lib/hooks/useClinicFeatures";
import { useTranslations } from "next-intl";
import { inputClass } from "@/components/ui/kit";

export function batches(products: Product[] | undefined, name: string, day=todayGeorgia(), unit="") {
  const key = name.trim().toLowerCase();
  return (
    products?.filter(
      (p) =>
        p.quantity > 0 && (!p.expiry || p.expiry>=day) && (!unit || !p.clinicalUnit || p.clinicalUnit.trim().toLowerCase()===unit.trim().toLowerCase()) &&
        p.name.trim().toLowerCase() === key &&
        (p.serial || p.expiry),
    ) ?? []
  );
}
export function StockBatch({
  products,
  name,
  day, unit, apply,
}: {
  day?: string; unit?: string; products?: Product[];
  name: string;
  apply: (serial: string, expiry: string) => void;
}) {
  const t = useTranslations("catalog");
  const rows = batches(products, name, day, unit);
  if (!rows.length) return null;
  return (
    <label className="text-sm block">
      {t("serial")} · {t("expiry")}
      <select
        value=""
        className={inputClass}
        onChange={(e) => {
          const row = rows.find((x) => x.id === Number(e.target.value));
          if (row) apply(row.serial || "", row.expiry || "");
        }}
      >
        <option value="">—</option>
        {rows.map((row) => (
          <option value={row.id} key={row.id}>
            {row.serial || "—"} · {row.expiry || "—"} · {row.quantity} {row.clinicalUnit} · #{row.id}
          </option>
        ))}
      </select>
    </label>
  );
}
