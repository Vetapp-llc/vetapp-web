import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, ADMIN_MODE_EVENT } from "@/lib/api/request";
import { getClinicInfo } from "@/lib/utils/session";
import type { ViewId } from "@/lib/context/DashboardViewContext";

/**
 * Clinic admin mode (backend: handlers/admin_mode.go). Revenue stats,
 * promo, vets and prices are for the clinic owner and the vets the owner
 * promoted, after unlocking with a one-time code (SMS + email). The
 * unlock lasts 60 minutes and belongs to this sign-in only.
 */
export type AdminRole = "owner" | "admin" | "platform" | "";

export interface AdminModeStatus {
  branch?: string;
  role: AdminRole;
  unlocked: boolean;
  unlocked_until?: string;
  phone?: string;
  email?: string;
}

export interface AdminCodeSent {
  sent_sms: boolean;
  sent_email: boolean;
  phone?: string;
  email?: string;
  expires_at: string;
}

/**
 * Views that need admin mode. The vets page is open to every vet (to see
 * colleagues and switch with a PIN); only its changes need admin mode.
 */
export const ADMIN_VIEWS: ReadonlySet<ViewId> = new Set<ViewId>(["stats", "prices", "promo"]);

export const ADMIN_MODE_KEY = ["admin-mode"] as const;

export function useAdminMode() {
  const qc = useQueryClient();
  const groupId = getClinicInfo()?.groupId;
  const query = useQuery<AdminModeStatus>({
    queryKey: ADMIN_MODE_KEY,
    queryFn: () =>
      groupId === "4"
        ? Promise.resolve({ role: "platform", unlocked: true })
        : apiRequest<AdminModeStatus>("GET", "/auth/admin-mode"),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });

  // The API reports a lapsed unlock on any guarded call; refresh then.
  useEffect(() => {
    const onLapse = () => qc.invalidateQueries({ queryKey: ADMIN_MODE_KEY });
    window.addEventListener(ADMIN_MODE_EVENT, onLapse);
    return () => window.removeEventListener(ADMIN_MODE_EVENT, onLapse);
  }, [qc]);

  // Re-check the moment the unlock runs out.
  const until = query.data?.unlocked_until;
  useEffect(() => {
    if (!until) return;
    const ms = new Date(until).getTime() - Date.now();
    const id = window.setTimeout(() => qc.invalidateQueries({ queryKey: ADMIN_MODE_KEY }), Math.max(ms, 0) + 500);
    return () => window.clearTimeout(id);
  }, [until, qc]);

  return query;
}

/** Whole minutes left in admin mode, updated every 15 s. */
export function useMinutesLeft(until: string | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const id = window.setInterval(() => setNow(Date.now()), 15 * 1000);
    return () => window.clearInterval(id);
  }, [until]);
  if (!until) return null;
  return Math.max(Math.ceil((new Date(until).getTime() - now) / 60000), 0);
}
