"use client";

import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { useDashboardView } from "@/lib/context/DashboardViewContext";

export const pageCard = "rounded-2xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]";
export const sectionTitle = "text-[0.6875rem] font-bold uppercase tracking-wider text-foreground-muted/60";

/**
 * Back arrow and breadcrumb above a dashboard page. Back returns to where
 * the vet came from; a page opened from a link goes to the dashboard.
 */
export function PageHeader({ crumbs }: { crumbs: { label: string; href?: string }[] }) {
  const t = useTranslations("pages");
  const router = useRouter();
  const { setView } = useDashboardView();
  const back = () => {
    if (window.history.length > 1) router.back();
    else router.push("/dashboard");
  };
  return (
    <div className="mb-4 flex items-center gap-3">
      <button
        type="button"
        onClick={back}
        aria-label={t("back")}
        title={t("back")}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-foreground-muted transition-colors hover:border-primary/30 hover:text-primary cursor-pointer"
      >
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
        </svg>
      </button>
      <nav aria-label={t("breadcrumb")} className="min-w-0">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm">
          <li>
            <Link href="/dashboard" onClick={() => setView("patients")} className="text-foreground-muted hover:text-primary">
              {t("patients")}
            </Link>
          </li>
          {crumbs.map((c, i) => (
            <li key={i} className="flex min-w-0 items-center gap-1.5">
              <span className="text-foreground-muted/40">/</span>
              {c.href ? (
                <Link href={c.href} className="truncate text-foreground-muted hover:text-primary">{c.label}</Link>
              ) : (
                <span className="truncate font-semibold text-primary-dark" aria-current="page">{c.label}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, center = false }: {
  tabs: [T, string][]; value: T; onChange: (v: T) => void; center?: boolean;
}) {
  return (
    <div role="tablist" className={`mb-4 flex gap-1 overflow-x-auto rounded-2xl border border-gray-100 bg-white p-1 [scrollbar-width:none] ${center ? "sm:justify-center" : ""}`}>
      {tabs.map(([id, label]) => (
        <button
          key={id}
          role="tab"
          type="button"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
            value === id ? "bg-primary text-white shadow-sm" : "text-foreground-muted hover:bg-gray-50 hover:text-primary-dark"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function PhoneLink({ phone, className = "" }: { phone: string; className?: string }) {
  const tel = phone.replace(/[^\d+]/g, "");
  return (
    <a href={`tel:${tel}`} className={`inline-flex items-center gap-1.5 font-semibold text-primary hover:underline ${className}`}>
      <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" />
      </svg>
      {phone}
    </a>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-gray-100 ${className}`} />;
}
