"use client";

import { useLocale, useTranslations } from "next-intl";
import type { FinanceStats } from "@/lib/types/api";
import { useClinicStats } from "@/lib/hooks/useClinicData";
import { localizeSex, localizeSpeciesValue } from "@/lib/utils/localize";
import { Skeleton } from "../pages/PageChrome";
import { DonutChart, SPECIES_COLORS, fmtNum } from "../shared";
import { Panel, Shares, Tile } from "./charts";

/** Who came in the period, and the clinic's patients as a whole. */
export function PatientStats({ data }: { data: FinanceStats }) {
  const t = useTranslations("stats");
  const tc = useTranslations("clinic");
  const locale = useLocale();
  const { data: stats } = useClinicStats();
  const bars = (rows: { label: string; value: number }[]) => <Shares empty={tc("noStats")} rows={rows.map((r, i) => ({ ...r, label: r.label || "—", key: String(i) }))} />;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label={t("patientsSeen")} value={fmtNum(data.totals.patients)} note={t("before", { value: data.previous.patients })} />
        <Tile label={t("newPatients")} value={fmtNum(data.newPatients)} note={t("newPatientsHint")} />
        <Tile label={t("visits")} value={fmtNum(data.totals.visits)} note={t("before", { value: data.previous.visits })} />
      </div>
      <h2 className="pt-2 text-sm font-bold text-primary-dark">{t("allTime")}</h2>
      {!stats ? <Skeleton className="h-64 rounded-2xl" /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Tile label={tc("totalPets")} value={fmtNum(stats.totalPets)} />
            <Tile label={tc("totalOwners")} value={fmtNum(stats.totalOwners)} />
            <Tile label={tc("totalRecords")} value={fmtNum(stats.totalRecords)} />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Panel title={tc("speciesBreakdown")}>
              <DonutChart data={stats.speciesBreakdown.map((s) => ({ label: localizeSpeciesValue(s.species, locale) || "—", value: s.count }))} colors={SPECIES_COLORS} />
            </Panel>
            <Panel title={tc("sexDistribution")}>
              {bars(stats.sexDistribution.map((s) => ({ label: localizeSex(s.sex, locale), value: s.count })))}
            </Panel>
            <Panel title={tc("topBreeds")}>{bars(stats.topBreeds.map((b) => ({ label: b.breed, value: b.count })))}</Panel>
            <Panel title={tc("topVaccines")}>{bars(stats.topVaccines.map((v) => ({ label: v.name, value: v.count })))}</Panel>
          </div>
        </>
      )}
    </>
  );
}
