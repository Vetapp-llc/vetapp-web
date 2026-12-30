"use client";
import { useBranch,changeBranch,readBranchId } from "@/lib/hooks/useBranch";
import { Alerts } from "@/components/dashboard/Operations";
import { useWaitingForMe } from "@/components/dashboard/Reception";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import {PageZoom} from "@/components/dashboard/PageZoom";
import { LocaleToggle } from "@/components/locale-toggle";
import { getClinicInfo, getStoredSession, signOut } from "@/lib/utils/session";
import { PinQuickLogin } from "@/components/layout/pin-quick-login";
import { PortalAccess } from "@/components/layout/portal-access";
import { useStaff,usePermissions } from "@/lib/hooks/useClinicFeatures";
import { clinicPhotoUrl, memberPhotoUrl, usePhotos } from "@/lib/hooks/usePhotos";
import { Avatar } from "@/components/ui/avatar";
import { DashboardViewProvider, useDashboardView } from "@/lib/context/DashboardViewContext";
import type { ViewId } from "@/lib/context/DashboardViewContext";
import { ADMIN_VIEWS, useAdminMode } from "@/lib/hooks/useAdminMode";
import { AdminModePill, lockIcon } from "@/components/dashboard/AdminGate";

/* ─── Dashboard menu ───
   Two layouts while we compare them: a left sidebar (default) and a row
   in the top bar (?nav=top). Both collapse to icons only; expanding slides
   the labels out to the right. */
const MENU_EXPANDED_KEY = "vetapp-nav-expanded";

type MenuLayout = "side" | "top";

// PortalAccess renders the dashboard only on the client, so the browser
// APIs below are safe to read during render.
function readMenuLayout(): MenuLayout {
  return new URLSearchParams(window.location.search).get("nav") === "top" ? "top" : "side";
}

function readMenuExpanded(): boolean {
  try {
    return localStorage.getItem(MENU_EXPANDED_KEY) !== "0";
  } catch {
    return true;
  }
}

function useMenuExpanded(): [boolean, () => void] {
  const [expanded, setExpanded] = useState(readMenuExpanded);
  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    try {
      localStorage.setItem(MENU_EXPANDED_KEY, next ? "1" : "0");
    } catch {
      // The menu still toggles; it just won't be remembered.
    }
  };
  return [expanded, toggle];
}

const chevronsIcon = (
  <path fillRule="evenodd" d="M4.21 14.77a.75.75 0 01.02-1.06L7.94 10 4.23 6.29a.75.75 0 111.06-1.06l4.24 4.24a.75.75 0 010 1.06l-4.24 4.24a.75.75 0 01-1.08 0zm6 0a.75.75 0 01.02-1.06L13.94 10l-3.71-3.71a.75.75 0 111.06-1.06l4.24 4.24a.75.75 0 010 1.06l-4.24 4.24a.75.75 0 01-1.08 0z" clipRule="evenodd" />
);

function useMenuItems() {
  const access=usePermissions();
  const tc = useTranslations("clinic");
  const tt = useTranslations("templates");
  const tm = useTranslations("menu");
  const { data: admin } = useAdminMode();
  const tr = useTranslations("reception");
  const waiting = useWaitingForMe().length;
  const items: { id: ViewId; label: string; icon: React.ReactNode; locked?: boolean; count?: number; note?: string }[] = [
    {
      id: "appointments",
      label: tm("appointments"),
      icon: <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" /></svg>,
    },
    {
      id: "patients",
      label: tm("patients"),
      icon: <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path d="M6.5 2C5.12 2 4 3.12 4 4.5S5.12 7 6.5 7 9 5.88 9 4.5 7.88 2 6.5 2zM13.5 2C12.12 2 11 3.12 11 4.5S12.12 7 13.5 7 16 5.88 16 4.5 14.88 2 13.5 2zM3 9c-1.38 0-2.5 1.12-2.5 2.5S1.62 14 3 14s2.5-1.12 2.5-2.5S4.38 9 3 9zM17 9c-1.38 0-2.5 1.12-2.5 2.5S15.62 14 17 14s2.5-1.12 2.5-2.5S18.38 9 17 9zM10 8c-2.21 0-4 2.24-4 5s1.79 5 4 5 4-2.24 4-5-1.79-5-4-5z" /></svg>,
    },
    {
      id: "stock",
      label: tm("stock"),
      icon: <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9" /></svg>,
    },
    {
      id: "shop",
      label: tm("shop"),
      icon: <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path d="M3 1a1 1 0 000 2h1.22l.305 1.222a.997.997 0 00.01.042l1.358 5.43-.893.892C3.74 11.846 4.632 14 6.414 14H15a1 1 0 000-2H6.414l1-1H14a1 1 0 00.894-.553l3-6A1 1 0 0017 3H6.28l-.31-1.243A1 1 0 005 1H3zM16 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM6.5 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" /></svg>,
    },
    {
      id: "reminders",
      label: tm("reminders"),
      // Lights up while someone is in the waiting room.
      count: waiting,
      note: waiting ? `${tr("waiting")}: ${waiting}` : undefined,
      icon: <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 16h16l-2-3V9a6 6 0 0 0-12 0v4z M10 20h4 M12 2v1" /></svg>,
    },
    {
      id: "stats",
      label: tc("statsTab"),
      icon: <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" /></svg>,
    },
    {
      id: "prices",
      label: tm("prices"),
      icon: <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M17.707 9.293a1 1 0 010 1.414l-7 7a1 1 0 01-1.414 0l-7-7A.997.997 0 012 10V5a3 3 0 013-3h5c.256 0 .512.098.707.293l7 7zM5 6a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" /></svg>,
    },
    {
      id: "templates",
      label: tt("title"),
      icon: <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M5 3h14v18H5zM8 8h8M8 12h8M8 16h5" /></svg>,
    },
    {
      id: "staff",
      label: tm("team"),
      icon: <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-3a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v3h-3zM4.75 12.094A5.973 5.973 0 004 15v3H1v-3a3 3 0 013.75-2.906z" /></svg>,
    },
    {
      id: "expenses",
      label: tm("expenses"),
      icon: <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 3h16v18l-4-2-4 2-4-2-4 2z M8 8h8 M8 13h5" /></svg>,
    },
    {
      id: "account",
      label: tm("account"),
      icon: <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h5m4 0h9M3 18h9m4 0h5M3 12h11m4 0h3 M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M16 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0" /></svg>,
    },
    {
      id: "help",
      label: tm("help"),
      icon: <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .5-1 2 M12 17h.01" /></svg>,
    },
  ];
  // Admin-mode views: hidden from vets who can never open them, marked
  // with a lock until this sign-in unlocks admin mode.
  return items
    .filter(item=> (item.id!=="expenses"||access.expenses) && (item.id!=="templates"||!access.employee) && (item.id!=="shop"||access.sales) && (item.id!=="stock"||access.stock))
    .filter((item) => !ADMIN_VIEWS.has(item.id) || (!!admin?.role && !(admin.branch && item.id==="promo")))
    .map((item) => ({ ...item, locked: ADMIN_VIEWS.has(item.id) && !admin?.unlocked }));
}

function MenuIcon({ icon, locked, count = 0 }: { icon: React.ReactNode; locked?: boolean; count?: number }) {
  return (
    <span className="relative shrink-0">
      {icon}
      {count > 0 && (
        <span className="absolute -right-1.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white motion-safe:animate-pulse">{count}</span>
      )}
      {locked && (
        <span className="absolute -bottom-1 -right-1.5 flex h-3 w-3 items-center justify-center rounded-full bg-white text-amber-600 [&>svg]:h-2.5 [&>svg]:w-2.5">
          {lockIcon}
        </span>
      )}
    </span>
  );
}

/** Opens a dashboard view; from a pet or owner page it goes back to the dashboard first. */
function useOpenView() {
  const { setView, showView } = useDashboardView();
  const pathname = usePathname();
  const router = useRouter();
  return (v: ViewId) => {
    if (pathname === "/dashboard") {
      setView(v);
      return;
    }
    showView(v);
    router.push("/dashboard");
  };
}

function MenuLabel({ expanded, wrap = false, children }: { expanded: boolean; wrap?: boolean; children: React.ReactNode }) {
  return (
    <span
      aria-hidden={!expanded}
      className={`overflow-hidden ${wrap && expanded ? "wrap-anywhere" : "whitespace-nowrap"} transition-[max-width,opacity,margin] duration-300 ease-out ${
        expanded ? "ml-2 max-w-[22rem] opacity-100" : "ml-0 max-w-0 opacity-0"
      }`}
    >
      {children}
    </span>
  );
}

/* Left sidebar, md and up. */
function SideMenu({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const t = useTranslations("dashboard");
  const { view } = useDashboardView();
  const setView = useOpenView();
  const onDashboard = usePathname() === "/dashboard";
  const items = useMenuItems();
  const toggleLabel = expanded ? t("collapseMenu") : t("expandMenu");

  return (
    <aside
      className={`sticky top-[var(--dash-nav-h,0px)] hidden h-[calc(100dvh-var(--dash-nav-h,0px))] shrink-0 flex-col border-r border-border/30 bg-white/70 backdrop-blur-xl transition-[width] duration-300 ease-out md:flex ${
        expanded ? "w-72" : "w-16"
      }`}
    >
      <ul id="dashboard-nav-items" aria-label={t("menu")} className="flex flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden p-2">
        {items.map((item) => {
          const active = onDashboard && view === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setView(item.id)}
                aria-current={active ? "page" : undefined}
                aria-label={expanded ? undefined : item.label}
                title={expanded ? undefined : item.label}
                className={`flex min-h-10 w-full items-center rounded-xl px-4 py-2 text-left text-sm transition-colors cursor-pointer ${
                  active
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-primary-dark/80 hover:bg-gray-100 hover:text-primary-dark"
                }`}
              >
                <MenuIcon icon={item.icon} locked={item.locked} count={item.count} />
                <MenuLabel expanded={expanded} wrap>{item.label}{item.note && <span className="block text-xs font-semibold text-red-700">{item.note}</span>}</MenuLabel>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-border/30 p-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls="dashboard-nav-items"
          aria-label={expanded ? undefined : toggleLabel}
          title={expanded ? undefined : toggleLabel}
          className="flex h-10 w-full items-center rounded-xl px-4 text-sm text-foreground-muted/70 transition-colors hover:bg-gray-100 hover:text-primary-dark cursor-pointer"
        >
          <svg className={`h-4 w-4 shrink-0 transition-transform duration-300 ${expanded ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            {chevronsIcon}
          </svg>
          <MenuLabel expanded={expanded}>{toggleLabel}</MenuLabel>
        </button>
      </div>
    </aside>
  );
}

/* One row in the top bar. In sidebar mode it is still used on phones,
   where a sidebar would take too much of the screen. */
function TopMenu({ expanded, onToggle, className = "" }: { expanded: boolean; onToggle: () => void; className?: string }) {
  const t = useTranslations("dashboard");
  const { view } = useDashboardView();
  const setView = useOpenView();
  const onDashboard = usePathname() === "/dashboard";
  const items = useMenuItems();
  const toggleLabel = expanded ? t("collapseMenu") : t("expandMenu");

  return (
    <div className={`order-last flex w-full min-w-0 items-center gap-1 md:order-none md:w-auto md:flex-1 ${className}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls="dashboard-top-nav-items"
        aria-label={toggleLabel}
        title={toggleLabel}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-foreground-muted/60 transition-all hover:bg-gray-100 hover:text-primary-dark cursor-pointer"
      >
        <svg className={`h-5 w-5 transition-transform duration-300 ${expanded ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          {chevronsIcon}
        </svg>
      </button>

      <ul
        id="dashboard-top-nav-items"
        aria-label={t("menu")}
        className={`flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          expanded ? "" : "justify-center-safe"
        }`}
      >
        {items.map((item) => {
          const active = onDashboard && view === item.id;
          return (
            <li key={item.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setView(item.id)}
                aria-current={active ? "page" : undefined}
                aria-label={expanded ? undefined : item.label}
                title={expanded ? undefined : item.label}
                className={`flex h-9 items-center rounded-xl px-2.5 text-[13px] transition-colors cursor-pointer ${
                  active
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-primary-dark/80 hover:bg-gray-100 hover:text-primary-dark"
                }`}
              >
                <MenuIcon icon={item.icon} locked={item.locked} count={item.count} />
                <MenuLabel expanded={expanded}>{item.label}</MenuLabel>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ─── Clinic avatar: shows the clinic, click lists the clinic's vets ─── */

function ClinicBadge({ name }: { name: string }) {
  const t = useTranslations("dashboard");
  const tm = useTranslations("menu");
  const setView = useOpenView();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data: staff, isLoading } = useStaff();
  const { data: photos } = usePhotos();
  const myId = getStoredSession()?.user.id;
  const me = myId != null ? String(myId) : undefined;

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const avatar = (size: string) => (
    <Avatar name={name} src={clinicPhotoUrl(photos)} className={`ring-2 ring-white shadow-sm ${size}`} />
  );

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={name}
        title={name}
        className="flex items-center rounded-full transition-transform hover:scale-105 active:scale-95 cursor-pointer"
      >
        {avatar("h-10 w-10 text-sm")}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={name}
          className="absolute left-0 top-12 z-50 w-72 rounded-2xl border border-border/20 bg-white p-4 shadow-[0_8px_32px_rgba(0,0,0,0.12)]"
        >
          <div className="flex items-center gap-3">
            {avatar("h-12 w-12 text-base")}
            <p className="min-w-0 text-sm font-bold leading-snug text-primary-dark">{name}</p>
          </div>

          {/* On a clinic computer the list switches vets by PIN; elsewhere it only lists them. */}
          <div className="mt-4">
            <PinQuickLogin
              currentUserId={me}
              photoFor={(id) => memberPhotoUrl(photos, id)}
              title={t("clinicVets")}
              fallback={
                <>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground-muted/60">
                  {t("clinicVets")}
                </p>
                {isLoading ? (
                  <ul className="space-y-2">
                    {[0, 1].map((i) => <li key={i} className="h-5 animate-pulse rounded bg-gray-100" />)}
                  </ul>
                ) : staff && staff.length > 0 ? (
                  <ul className="max-h-64 space-y-1 overflow-y-auto">
                    {staff.map((s) => (
                      <li key={s.id} className="flex items-center gap-2 rounded-lg px-1 py-1 text-sm text-primary-dark">
                        <Avatar name={s.first_name || "?"} src={memberPhotoUrl(photos, s.id)} tone="soft" className="h-7 w-7 text-xs" />
                        <span className="truncate">{s.first_name || s.email}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-foreground-muted/60">{t("noClinicVets")}</p>
                )}
                </>
              }
            />
          </div>

          <button
            type="button"
            onClick={() => { setView("staff"); setOpen(false); }}
            className="mt-3 w-full rounded-xl bg-primary/5 px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 cursor-pointer"
          >
            {tm("staff")}
          </button>
        </div>
      )}
    </div>
  );
}

/* ─── Nav Bar Content (needs context) ─── */
function NavBar({ menu }: { menu: React.ReactNode }) {
  const t = useTranslations("dashboard");
  const ta = useTranslations("admin");
  const pathname = usePathname();
  const { resetHome, showView } = useDashboardView();
  const clinic = getClinicInfo();
  const clinicName = clinic?.companyName;
  const isAdmin = clinic?.groupId === "4";
  const navRef = useRef<HTMLElement>(null);

  // The sidebar sticks just below this bar, so it needs the bar's height,
  // which changes when the phone menu row wraps under it.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty("--dash-nav-h", `${nav.offsetHeight}px`));
    observer.observe(nav);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--dash-nav-h");
    };
  }, []);

  return (
    <nav ref={navRef} className="sticky top-0 z-40 border-b border-border/30 bg-white/80 backdrop-blur-xl">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 sm:px-4 md:flex-nowrap">
        <div className="flex shrink-0 items-center gap-3">
          {/* The logo goes back to a clean main page. On the dashboard the
              views are not routes, so it resets the page itself: home view,
              empty search, no open modals. */}
          <Link
            href="/dashboard"
            aria-label={t("home")}
            onClick={(e) => {
              if (pathname !== "/dashboard") {
                showView("home");
                return;
              }
              e.preventDefault();
              resetHome();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="flex items-center gap-2 rounded-lg transition-opacity hover:opacity-70"
          >
            <Image
              src="/images/vetapp-logo.png"
              alt="VetApp"
              priority
              width={80}
              height={78}
              className="h-10 w-auto invert"
            />
          </Link>
          {isAdmin ? (
            <span className="hidden sm:inline-flex items-center rounded-lg bg-red-500/10 px-3 py-1 text-xs font-bold text-red-600">
              {ta("title")}
            </span>
          ) : clinicName ? (
            <ClinicBadge name={clinicName} />
          ) : null}
        </div>

        {menu}

        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {!isAdmin && <><BranchMenu/><AdminModePill /></>}
          <PageZoom/><LocaleToggle />
          <button
            onClick={signOut}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-foreground-muted transition-all hover:border-red-200 hover:bg-red-50 hover:text-red-600 active:scale-[0.97] cursor-pointer"
          >
            {t("logout")}
          </button>
        </div>
      </div>
    </nav>
  );
}

function DashboardShell({ children }: { children: React.ReactNode }) {
  const isAdmin = getClinicInfo()?.groupId === "4";
  const [layout] = useState(readMenuLayout);
  const [expanded, toggle] = useMenuExpanded();
  const { homeKey, view } = useDashboardView();
  const pathname = usePathname();
  const openView = useOpenView();
  const showSide = !isAdmin && layout === "side";

  return (
    <div data-clinic-dashboard="" className="flex min-h-screen flex-col bg-gradient-to-b from-white via-[#f4f9ff] to-[#eaf3fd]">
      <NavBar
        menu={isAdmin ? null : (
          <TopMenu expanded={expanded} onToggle={toggle} className={showSide ? "md:hidden" : ""} />
        )}
      />
      <div className="flex flex-1">
        {showSide && <SideMenu expanded={expanded} onToggle={toggle} />}
        <div className="flex min-w-0 flex-1 flex-col">
          {!isAdmin && <Alerts onStock={pathname === "/dashboard" && view === "stock" ? undefined : () => openView("stock")} />}
          <main key={homeKey} className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PortalAccess>
      <DashboardViewProvider>
        <DashboardShell>{children}</DashboardShell>
      </DashboardViewProvider>
    </PortalAccess>
  );
}

function BranchMenu(){
 const {data}=useStaff(true),branch=useBranch(),t=useTranslations("teamProfile"),all=useTranslations("templates");
 const me=data?.find(m=>m.id===Number(getStoredSession()?.user.id));
 const restricted=me?.role!=="owner" && !!me?.branches?.length;
 const branches=[...new Set(restricted?me?.branches:data?.flatMap(m=>m.branches??[]))].filter(b=>!me?.blockedBranches?.includes(b));
 const active=me?.activeBranch??"";
 // Set while a picked branch reloads the page: the staff data still names
 // the old branch until then, and must not switch it back.
 const switching=useRef(false);
 useEffect(()=>{
 if(!me||switching.current)return;
 if(branch===active){
   const storedId=readBranchId();
   const activeId=me.branchIds?.[active];
   if(active && activeId && storedId!==String(activeId)){
     changeBranch(active,activeId);
     if(storedId) window.location.reload();
   }
   return;
 }
 changeBranch(active,me.branchIds?.[active]);
 if(branch)window.location.reload();
 },[me,branch,active]);
 if(!branches.length&&!branch)return null;
 return <select className="max-w-36 rounded-lg bg-white border border-gray-200 py-1.5 px-2 text-sm" aria-label={t("branch")} value={branch} onChange={e=>{switching.current=true;changeBranch(e.target.value,me?.branchIds?.[e.target.value]);window.location.reload()}}>
 {!restricted && <option value="">{t("branch")} · {all("all")}</option>}
 {branches.map(b=><option key={b}>{b}</option>)}
 </select>
}
