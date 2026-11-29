"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

type ProcedureCategoryCount = {
  tp: number;
  name: string;
  count: number;
};

type ProcedureItem = {
  id: string;
  date: string;
  nextDate?: string;
  name?: string;
  diagnosis?: string;
  notes?: string;
  vetName?: string;
};

export default function ProcedureCards({
  petId,
  shareToken,
  categories,
}: {
  petId: string;
  shareToken: string;
  categories: ProcedureCategoryCount[];
}) {
  const t = useTranslations("petProfile");
  const [expandedTp, setExpandedTp] = useState<number | null>(null);
  const { data: procedures = [], isPending, isError } = useQuery({
    queryKey: ["public-pet-procedures", petId, shareToken, expandedTp],
    enabled: expandedTp !== null,
    retry: false,
    queryFn: async ({ signal }) => {
      const query = new URLSearchParams({ tp: String(expandedTp), s: shareToken });
      const response = await fetch(
        `/api/public/pets/${encodeURIComponent(petId)}/procedures?${query}`,
        { signal, cache: "no-store" },
      );
      if (!response.ok) throw new Error("Could not load procedures");
      return response.json() as Promise<ProcedureItem[]>;
    },
  });

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {categories.map((cat) => (
        <div key={cat.tp}>
          <button
            onClick={() => setExpandedTp((current) => current === cat.tp ? null : cat.tp)}
            aria-expanded={expandedTp === cat.tp}
            className={`flex w-full cursor-pointer flex-col items-center gap-2 rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)] transition-all hover:shadow-md ${
              expandedTp === cat.tp
                ? "ring-2 ring-primary"
                : ""
            }`}
          >
            <svg aria-hidden="true" className="h-6 w-6 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6" />
            </svg>
            <span className="text-center text-xs font-semibold text-primary-dark">
              {t.has(`procedureTypes.${cat.tp}`) ? t(`procedureTypes.${cat.tp}`) : cat.name}
            </span>
            <span className="rounded-full bg-primary-light px-3 py-0.5 text-xs font-bold text-primary">
              {t("records", { count: cat.count })}
            </span>
          </button>

          {/* Expanded procedure list */}
          {expandedTp === cat.tp && (
            <div className="col-span-full mt-2 rounded-xl bg-white p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)] animate-fade-in">
              {isPending ? (
                <p role="status" className="text-center text-sm text-foreground-muted">
                  {t("recordsLoading")}
                </p>
              ) : isError ? (
                <p role="alert" className="text-center text-sm text-foreground-muted">
                  {t("recordsUnavailable")}
                </p>
              ) : procedures.length === 0 ? (
                <p className="text-center text-sm text-foreground-muted">
                  {t("noRecords")}
                </p>
              ) : (
                <div className="space-y-3">
                  {procedures.map((proc) => (
                    <div
                      key={proc.id}
                      className="rounded-lg border border-surface p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-foreground-muted">
                          {proc.date}
                        </span>
                        {proc.vetName && (
                          <span className="text-xs text-foreground-muted">
                            {proc.vetName}
                          </span>
                        )}
                      </div>
                      {proc.name && (
                        <p className="mt-1 text-sm font-semibold text-primary-dark">
                          {proc.name}
                        </p>
                      )}
                      {proc.diagnosis && (
                        <p className="mt-1 text-sm text-primary-dark">
                          {t("diagnosis")}:{" "}
                          {proc.diagnosis}
                        </p>
                      )}
                      {proc.notes && (
                        <p className="mt-1 text-xs text-foreground-muted">
                          {proc.notes}
                        </p>
                      )}
                      {proc.nextDate && (
                        <p className="mt-1 text-xs text-primary">
                          {t("nextProcedure")}: {proc.nextDate}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
