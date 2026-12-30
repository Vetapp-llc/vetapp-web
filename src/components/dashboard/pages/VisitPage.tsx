"use client";

import { useEffect, useEffectEvent } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@/i18n/navigation";
import { useOwnerDetail, usePetDetail } from "@/lib/hooks/useClinicData";
import { ownerHref, petHref } from "@/lib/utils/routes";
import { VisitBuilder } from "../VisitBuilder";
import { useQueueStep } from "../Reception";
import { usePermissions } from "@/lib/hooks/useClinicFeatures";
import { PageHeader, Skeleton, pageCard } from "./PageChrome";

export function VisitPage({ petId, ownerProof, initialType }: { initialType?: number; petId: string; ownerProof?: string }) {
  const t = useTranslations("pages");
  const tc = useTranslations("clinic");
  const router = useRouter();
  const qc = useQueryClient();
  const { data: pet, isLoading, isError } = usePetDetail(petId, ownerProof);
  // Opening the visit takes the patient out of the waiting room.
  const canTreat = usePermissions().procedures;
  const step = useQueueStep();
  const startVisit = useEffectEvent((pet: string) => { void step("start", pet).catch(() => { /* The first saved procedure starts it too. */ }); });
  const loadedId = pet && String(pet.id ?? petId);
  useEffect(() => {
    if (loadedId && canTreat) startVisit(loadedId);
  }, [loadedId, canTreat]);
  // The owner card holds the clinic's standing discount; wait for it so
  // the visit starts with it filled in.
  const { data: owner, isLoading: ownerLoading } = useOwnerDetail(pet?.ownerPersonalId || null);

  if (isLoading || ownerLoading) {
    return (
      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6">
        <Skeleton className="mb-4 h-9 w-64" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }
  if (isError || !pet) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <PageHeader crumbs={[{ label: t("notFound") }]} />
        <div className={`${pageCard} p-10 text-center text-sm text-foreground-muted`}>{t("petNotFound")}</div>
      </div>
    );
  }

  const id = String(pet.id ?? petId);
  const back = () => router.push(petHref(id, ownerProof));

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6">
      <PageHeader crumbs={[
        ...(pet.ownerPersonalId ? [{ label: pet.ownerName || pet.ownerPersonalId, href: ownerHref(pet.ownerPersonalId) }] : []),
        { label: pet.name, href: petHref(id, ownerProof) },
        { label: tc("newVisit") },
      ]} />
      <VisitBuilder weight={pet.weight}
        initialType={initialType}
        petId={id}
        petName={pet.name ?? ""}
        species={pet.species ?? ""}
        ownerPersonalId={ownerProof || pet.ownerPersonalId || ""}
        ownerName={pet.ownerName ?? ""}
        ownerPhone={pet.ownerPhone ?? ""}
        defaultDiscount={owner?.discount ?? 0}
        onClose={back}
        onSuccess={() => {
          qc.invalidateQueries({ queryKey: ["clinic-pet", id] });
          qc.invalidateQueries({ queryKey: ["pet-procedures", id] });
          qc.invalidateQueries({ queryKey: ["day-procedures"] });
        }}
      />
    </div>
  );
}
