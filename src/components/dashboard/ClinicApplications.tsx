"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { apiRequest } from "@/lib/api/request";
import { Button, Notice } from "@/components/ui/kit";
type Application = {
  id: number;
  clinic: string;
  contact: string;
  email: string;
  phone: string;
  address: string;
  consentAt: string;
};
const path = "/admin/clinic-applications";
export function ClinicApplications() {
  const t = useTranslations("access"),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["clinic-applications"],
    queryFn: () => apiRequest<Application[]>("GET", path),
    refetchInterval: 30000,
  });
  async function decide(a: Application, decision: "approve" | "reject") {
    if (!window.confirm(t(decision) + " · " + a.clinic + " · " + a.email + "?"))
      return;
    setBusy(true);
    setError(false);
    try {
      await apiRequest("POST", path + "/" + a.id, { decision });
    } catch {
      setError(true);
    } finally {
      await q.refetch();
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">
        {t("requests")} · {q.data?.length ?? "…"}
      </h2>
      {(error || q.isError) && <Notice>{t("reviewError")}</Notice>}
      {q.data?.length === 0 && <p>{t("empty")}</p>}
      {q.data?.map((a) => (
        <article
          key={a.id}
          className="flex flex-wrap items-center gap-4 bg-white rounded-xl p-5 border border-border/40"
        >
          <div className="mr-auto text-sm break-words min-w-0">
            <h3 className="font-semibold text-base">{a.clinic}</h3>
            <p>
              {a.contact} · {a.phone} · {a.email}
            </p>
            <p>{a.address}</p>
            <p className="text-foreground-muted">
              {t("consentAt")} · {new Date(a.consentAt).toLocaleString()}
            </p>
          </div>
          <Button disabled={busy} onClick={() => decide(a, "approve")}>
            {t("approve")}
          </Button>
          <Button
            disabled={busy}
            variant="secondary"
            onClick={() => decide(a, "reject")}
          >
            {t("reject")}
          </Button>
        </article>
      ))}
    </section>
  );
}
