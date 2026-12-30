"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { PetListItem } from "@/lib/types/api";
import { localizeSex, localizeSpeciesValue, speciesEmoji } from "@/lib/utils/localize";
import { ageParts, petHref, visitHref } from "@/lib/utils/routes";
import { useRegister } from "./FiscalCheckout";
import { PhoneLink, pageCard } from "./pages/PageChrome";

/** As many cards in a row as fit, four at most. */
export const cardGrid = "grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,max(15.5rem,calc((100%-3rem)/4))),1fr))]";

/** A pet as a card: who it is, its last visit and debt here, and what to do next. */
export function PetTile({ pet, ownerProof, showOwner }: { pet: PetListItem; ownerProof?: string; showOwner?: boolean }) {
  const t = useTranslations("pages");
  const tc = useTranslations("clinic");
  const locale = useLocale();
  const currency = useRegister().data?.enabled ? "₽" : "₾";
  const age = ageParts(pet.birth);

  return (
    <article className={`${pageCard} group flex min-w-0 flex-col p-4 transition-shadow hover:shadow-[0_8px_24px_rgba(15,23,42,0.06)]`}>
      <Link href={petHref(pet.id, ownerProof)} className="flex items-start gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/[0.07] text-3xl transition-colors group-hover:bg-primary/[0.12]">
          {speciesEmoji(pet.species)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold text-primary-dark group-hover:text-primary" title={pet.name}>{pet.name}</p>
          <p className="line-clamp-2 text-xs text-foreground-muted">
            {[localizeSpeciesValue(pet.species, locale), pet.breed, pet.sex ? localizeSex(pet.sex, locale) : "", age ? t("ageShort", { y: age.y, m: age.m }) : ""].filter(Boolean).join(" · ")}
          </p>
          {pet.chip && <p className="mt-0.5 truncate text-xs tabular-nums text-foreground-muted/80" title={`${tc("chip")}: ${pet.chip}`}><span className="sr-only">{tc("chip")}: </span>{pet.chip}</p>}
        </div>
      </Link>
      {showOwner && (pet.ownerName || pet.ownerPhone) && (
        <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
          <span className="min-w-0 truncate font-semibold text-primary-dark" title={pet.ownerName}>{pet.ownerName}</span>
          {pet.ownerPhone && <PhoneLink phone={pet.ownerPhone} />}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="rounded-full bg-gray-50 px-2.5 py-1 text-foreground-muted ring-1 ring-gray-100">{t("lastVisit")}: <b className="text-primary-dark">{pet.lastVisit || "—"}</b></span>
        {pet.debt && <span className="rounded-full bg-red-50 px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-100">{t("debt")}: {pet.debt} {currency}</span>}
      </div>
      <div className="mt-auto pt-3">
        <div className="grid grid-cols-2 gap-2 border-t border-gray-100 pt-3 text-center text-xs font-semibold leading-tight">
          <Link href={petHref(pet.id, ownerProof)} className="flex items-center justify-center rounded-xl border border-gray-200 px-1 py-2.5 text-primary-dark transition-colors hover:bg-gray-50">
            {t("openCard")}
          </Link>
          <Link href={visitHref(pet.id, ownerProof)} className="flex items-center justify-center rounded-xl bg-primary px-1 py-2.5 text-white transition-colors hover:bg-primary/90">
            + {tc("newVisit")}
          </Link>
        </div>
      </div>
    </article>
  );
}
