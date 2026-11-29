"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { getStoredSession, SESSION_KEY } from "@/lib/utils/session";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
          },
        },
      })
  );

  useEffect(() => {
    const initialToken = getStoredSession()?.accessToken;
    const reloadOnSessionChange = () => {
      if (getStoredSession()?.accessToken !== initialToken) {
        void queryClient.cancelQueries();
        queryClient.clear();
        window.location.reload();
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea === window.localStorage && (event.key === SESSION_KEY || event.key === null)) {
        reloadOnSessionChange();
      }
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reloadOnSessionChange();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
