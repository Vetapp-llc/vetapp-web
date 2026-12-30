"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { useDashboardView } from "@/lib/context/DashboardViewContext";

export const pageCard = "rounded-2xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]";
export const sectionTitle = "text-[0.6875rem] font-bold uppercase tracking-wider text-foreground-muted/60";

/**
 * Back arrow and breadcrumb above a dashboard page. Back returns to where
 * the vet came from; a page opened from a link goes to the dashboard.
 */
export function PageHeader({ crumbs, actions }: { actions?: React.ReactNode; crumbs: { label: string; href?: string }[] }) {
  const t = useTranslations("pages");
  const router = useRouter();
  const { setView } = useDashboardView();
  const back = () => {
    if (window.history.length > 1) router.back();
    else router.push("/dashboard");
  };
  return (
    <div className={actions ? "mb-2 flex flex-wrap items-center gap-2" : "mb-4 flex items-center gap-3"}>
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
      <nav aria-label={t("breadcrumb")} className="min-w-0 flex-1">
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
      {actions}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: {
  label?: string;
  tabs: [T, string][]; value: T; onChange: (v: T) => void;
}) {
  const t = useTranslations("pages");
  const viewport = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useLayoutEffect(() => {
    const el = viewport.current!;
    const row = el.firstElementChild as HTMLElement;
    const update = () => {
      const overflow = row.scrollWidth > el.parentElement!.clientWidth;
      const left = overflow && el.scrollLeft > 1;
      const right = overflow && el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdges(prev => prev.left === left && prev.right === right ? prev : { left, right });
    };
    const reveal = () => {
      const selected = row.querySelector<HTMLElement>('[aria-selected="true"]');
      if (selected) {
        const start = selected.offsetLeft;
        const end = start + selected.offsetWidth;
        if (start < el.scrollLeft) el.scrollLeft = start;
        else if (end > el.scrollLeft + el.clientWidth) el.scrollLeft = end - el.clientWidth;
      }
      update();
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    observer.observe(row);
    el.addEventListener("scroll", update);
    reveal();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [value]);

  function arrow(side: "left" | "right") {
    const left = side === "left";
    return (
      <button type="button" disabled={!edges[side]} aria-label={t(left ? "scrollLeft" : "scrollRight")}
        className="grid h-11 w-9 shrink-0 cursor-pointer place-items-center rounded-lg text-primary hover:bg-primary/5 disabled:cursor-default disabled:text-gray-300 disabled:hover:bg-transparent"
        onClick={() => {
          const el = viewport.current!;
          el.scrollBy({ left: el.clientWidth * (left ? -0.75 : 0.75), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }}>
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={left ? "M12 5l-5 5 5 5" : "M8 5l5 5-5 5"} />
        </svg>
      </button>
    );
  }

  const overflow = edges.left || edges.right;
  return (
    <div className="mb-3 flex min-w-0 items-center border-b border-gray-200">
      {overflow && arrow("left")}
      <div ref={viewport} className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div role="tablist" aria-label={label ?? t("patientCard")} className="relative flex w-max gap-1">
          {tabs.map(([id, label], index) => (
            <button key={id} role="tab" type="button" aria-selected={value === id} tabIndex={value === id || (index === 0 && !tabs.some(([x]) => x === value)) ? 0 : -1}
              onClick={() => onChange(id)}
              onKeyDown={event => {
                const n = tabs.length;
                const next = { ArrowLeft: (index + n - 1) % n, ArrowRight: (index + 1) % n, Home: 0, End: n - 1 }[event.key];
                if (next === undefined) return;
                event.preventDefault();
                (event.currentTarget.parentElement!.children[next] as HTMLElement).focus({ preventScroll: true });
                onChange(tabs[next][0]);
              }}
              className={`min-h-11 shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-2 text-sm font-semibold outline-offset-[-3px] transition-colors @max-[380px]:text-xs ${
                value === id ? "border-primary text-primary" : "border-transparent text-foreground-muted hover:text-primary-dark"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {overflow && arrow("right")}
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
