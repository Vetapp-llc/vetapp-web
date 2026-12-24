"use client";

import { afterDialogClose } from "@/lib/hooks/useBackClose";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

export type ViewId =
  | "home" | "reminders" | "expenses" | "help"
  | "stats" | "patients"
  | "templates" | "stock" | "shop" | "prices" | "staff" | "appointments" | "promo" | "account";

interface DashboardViewContextValue {
  view: ViewId;
  setView: (v: ViewId) => void;
  /** Changes on every resetHome(); the dashboard remounts its page on it. */
  homeKey: number;
  /** Go home and drop all page state (search, open modals). */
  resetHome: () => void;
  /**
   * Show a view without touching history: for the pet and owner pages,
   * which navigate to the dashboard themselves.
   */
  showView: (v: ViewId) => void;
  /** The home search term, kept while the vet looks at a pet or owner. */
  homeSearch: string;
  setHomeSearch: (v: string) => void;
}

const DashboardViewContext = createContext<DashboardViewContextValue>({
  view: "home",
  setView: () => {},
  homeKey: 0,
  resetHome: () => {},
  showView: () => {},
  homeSearch: "",
  setHomeSearch: () => {},
});

export function DashboardViewProvider({ children }: { children: React.ReactNode }) {
  const [view, setViewState] = useState<ViewId>("home");
  const current = useRef<ViewId>("home");
  const [homeKey, setHomeKey] = useState(0);
  const [homeSearch, setHomeSearch] = useState("");

  // A view opened from home is a history entry, so the browser / phone
  // Back button returns home instead of leaving the dashboard. Switching
  // between views replaces the entry; going home pops it.
  const setView = useCallback((v: ViewId) => afterDialogClose(() => {
    const cur = current.current;
    if (cur === v) return;
    if (v === "home") {
      window.history.back(); // popstate below sets the view
      return;
    }
    const state = { ...window.history.state, vetappView: v };
    if (cur === "home") window.history.pushState(state, "");
    else window.history.replaceState(state, "");
    current.current = v;
    setViewState(v);
  }), []);

  const resetHome = useCallback(() => {
    setView("home");
    setHomeSearch("");
    setHomeKey((k) => k + 1);
  }, [setView]);

  const showView = useCallback((v: ViewId) => {
    current.current = v;
    setViewState(v);
    if (v === "home") {
      setHomeSearch("");
      setHomeKey((k) => k + 1);
    }
  }, []);

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const v = (e.state?.vetappView as ViewId | undefined) ?? "home";
      current.current = v;
      setViewState(v);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return (
    <DashboardViewContext.Provider value={{ view, setView, homeKey, resetHome, showView, homeSearch, setHomeSearch }}>
      {children}
    </DashboardViewContext.Provider>
  );
}

export function useDashboardView() {
  return useContext(DashboardViewContext);
}
