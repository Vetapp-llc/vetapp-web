import { useSyncExternalStore } from "react";
import { getStoredSession } from "@/lib/utils/session";
import type { PriceResponse } from "@/lib/types/api";

// This filters the working view within a clinic. Server authorization still
// derives the clinic from the signed-in account.
const eventName = "vetapp-branch";
export function branchStorageKey(s = getStoredSession()) {
  return [eventName, s?.clinic?.zip, s?.user.id].join(":");
}
function subscribe(f: () => void) {
  window.addEventListener(eventName, f);
  return () => window.removeEventListener(eventName, f);
}
// New tabs inherit the last choice in this login. An existing tab stays on its
// own branch, so switching elsewhere cannot redirect an in-progress save.
function restoreBranch() {
  const account = getStoredSession();
  if (!account) return;
  const key = branchStorageKey(account);
  if (sessionStorage.getItem(key+":session") === String(account.expiresAt)) return;
  try {
    const last = JSON.parse(localStorage.getItem(key) || "null");
    if (last?.expiresAt === account.expiresAt && typeof last.name === "string") {
      sessionStorage.setItem(key,last.name);
      if (last.id) sessionStorage.setItem(key+":id",String(last.id));
      else sessionStorage.removeItem(key+":id");
      sessionStorage.setItem(key+":session",String(account.expiresAt));
    }
  } catch { /* Keep the tab selection when local storage is unavailable. */ }
}
export function readBranch() {
  if (typeof window !== "undefined") restoreBranch();
  return typeof window === "undefined"
    ? ""
    : (sessionStorage.getItem(branchStorageKey()) ?? "");
}
export function useBranch() {
  return useSyncExternalStore(subscribe, readBranch, () => "");
}
export function readBranchId() {
  if (typeof window !== "undefined") restoreBranch();
  return typeof window === "undefined" ? null : sessionStorage.getItem(branchStorageKey() + ":id");
}
export function changeBranch(value: string, id?: number, account = getStoredSession()) {
  const key = branchStorageKey(account) + ":id";
  if (id && value) sessionStorage.setItem(key, String(id));
  else sessionStorage.removeItem(key);
  sessionStorage.setItem(branchStorageKey(account), value);
  if (account) {
    sessionStorage.setItem(branchStorageKey(account)+":session",String(account.expiresAt));
    try {
      localStorage.setItem(branchStorageKey(account), JSON.stringify({expiresAt:account.expiresAt,name:value,id}));
    } catch { /* Tab-local selection still works. */ }
  }
  window.dispatchEvent(new Event(eventName));
}
export function branchCatalog(branch: string, prices: PriceResponse[]) {
  return branch
    ? prices.filter(
        (p) =>
          !p.catalog?.branches?.length || p.catalog.branches.includes(branch),
      )
    : prices;
}
