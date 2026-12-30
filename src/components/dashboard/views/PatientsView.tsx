"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useOwners, usePets } from "@/lib/hooks/useClinicData";
import type { Owner } from "@/lib/types/api";
import { ownerHref } from "@/lib/utils/routes";
import { Empty, Notice } from "@/components/ui/kit";
import { PetTile, cardGrid } from "../PetTile";
import { Pagination } from "../Pagination";
import { PhoneLink, Skeleton, pageCard } from "../pages/PageChrome";

const PAGE_SIZE = 24;

/** The clinic's pets and their owners, as cards. */
export function PatientsView() {
  const t = useTranslations("clinic");
  const [tab, setTab] = useState<"pets" | "owners">("pets");
  return (
    <div>
      <div role="tablist" aria-label={t("patientsTab")} className="mb-4 inline-flex rounded-xl bg-gray-100 p-1">
        {(["pets", "owners"] as const).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`rounded-lg px-4 py-1.5 text-sm transition-all cursor-pointer ${tab === id ? "bg-white font-semibold text-primary shadow-sm" : "text-foreground-muted hover:text-primary-dark"}`}>
            {t(id === "pets" ? "petsTab" : "ownersTab")}
          </button>
        ))}
      </div>
      <List key={tab} kind={tab} />
    </div>
  );
}

function List({ kind }: { kind: "pets" | "owners" }) {
  const t = useTranslations("clinic");
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  const pets = usePets(page, PAGE_SIZE, search, kind === "pets");
  const owners = useOwners(page, PAGE_SIZE, search, kind === "owners");
  const { data, error } = kind === "pets" ? pets : owners;
  const label = t(kind === "pets" ? "searchPets" : "searchOwners");

  return (
    <>
      <div className="relative mb-4 max-w-2xl">
        <svg className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted/50" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" />
        </svg>
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label={label} placeholder={label}
          className="w-full rounded-2xl border border-gray-200 bg-white py-3 pl-11 pr-4 text-sm text-primary-dark outline-none transition-all placeholder:text-foreground-muted/60 focus:border-primary focus:ring-2 focus:ring-primary/20" />
      </div>
      {error && <Notice>{error.message}</Notice>}
      {!data ? !error && (
        <div className={cardGrid} aria-busy>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-52 rounded-2xl" />)}</div>
      ) : (
        <>
          <p className="mb-3 text-xs text-foreground-muted" role="status">{t("totalResults", { count: data.total })}</p>
          {!data.data.length && <Empty>{t("nothingFound")}</Empty>}
          <div className={cardGrid}>
            {kind === "pets"
              ? pets.data?.data.map((pet) => <PetTile key={pet.id} pet={pet} showOwner />)
              : owners.data?.data.map((owner) => <OwnerTile key={owner.personalId} owner={owner} />)}
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onPageChange={setPage} />
        </>
      )}
    </>
  );
}

function OwnerTile({ owner }: { owner: Owner }) {
  const t = useTranslations("clinic");
  const names = owner.petNames ?? [];
  return (
    <article className={`${pageCard} group flex min-w-0 flex-col p-4 transition-shadow hover:shadow-[0_8px_24px_rgba(15,23,42,0.06)]`}>
      <Link href={ownerHref(owner.personalId)} className="flex flex-1 items-start gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/[0.07] text-primary transition-colors group-hover:bg-primary/[0.12]">
          <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-base font-bold text-primary-dark group-hover:text-primary [overflow-wrap:anywhere]">{owner.name || owner.personalId}</p>
          <p className="mt-0.5 line-clamp-2 text-xs text-foreground-muted">
            {owner.petCount} {t(owner.petCount === 1 ? "pet" : "petsPlural")}
            {names.length > 0 && <>: <span className="font-semibold text-primary">{names.slice(0, 4).join(", ")}{names.length > 4 && ` +${names.length - 4}`}</span></>}
          </p>
        </div>
      </Link>
      {(owner.phone || owner.email) && (
        <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-gray-100 pt-3 text-xs text-foreground-muted">
          {owner.phone && <PhoneLink phone={owner.phone} />}
          {owner.email && <span className="min-w-0 truncate" title={owner.email}>{owner.email}</span>}
        </div>
      )}
    </article>
  );
}
