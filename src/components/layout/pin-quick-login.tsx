"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { navigatePortal, notifySessionChanged } from "@/lib/utils/session";
import { changeBranch } from "@/lib/hooks/useBranch";
import { Avatar } from "@/components/ui/avatar";

interface QuickVet { id: number; first_name: string; has_pin: boolean; locked: boolean }
type QuickData = { available: true; clinicName: string; staff: QuickVet[] } | { available: false };

/**
 * Quick sign-in with a 4-digit PIN on a clinic computer. Lists the
 * clinic's vets; pick yourself, type your PIN, and the portal reloads as
 * you. Renders `fallback` when this browser is not a clinic computer.
 */
export function PinQuickLogin({
  currentUserId, fallback = null, title, after = null, photoFor, initialVetId,
}: {
  currentUserId?: string;
  /** Opens straight on this vet's PIN entry (the vets page's "switch" button). */
  initialVetId?: number;
  /** Photo URL for a vet; only inside the portal, where photos can be loaded. */
  photoFor?: (id: number) => string | undefined;
  fallback?: ReactNode;
  title?: ReactNode;
  /** Shown below the list, only when PIN sign-in is available. */
  after?: ReactNode;
}) {
  const t = useTranslations("pin");
  const access = useTranslations("access");
  const [data, setData] = useState<QuickData | null>(null);
  const [selected, setSelected] = useState<QuickVet | null>(null);
  const [branches,setBranches]=useState<{id:number;name:string}[]>([]);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/quick", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { available: false }))
      .catch(() => ({ available: false }))
      .then((body: QuickData) => {
        if (!active) return;
        setData(body);
        const vet = body.available ? body.staff.find((s) => s.id === initialVetId) : undefined;
        if (vet && vet.has_pin && !vet.locked) {
          setSelected(vet);
    setBranches([]);
          setTimeout(() => inputRef.current?.focus(), 0);
        }
      });
    return () => { active = false; };
  }, [initialVetId]);

  const choose = (vet: QuickVet) => {
    setSelected(vet);
    setBranches([]);
    setPin("");
    setError("");
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const submit = async (value: string, branchId?:number) => {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: selected.id, pin: value, branchId }),
      });
      if (res.ok) {
        const {account, branch}=await res.json();
        changeBranch(branch?.name ?? "",branch?.id,account);
        notifySessionChanged();
        navigatePortal("/dashboard");
        return;
      }
      const body = await res.json().catch(() => null);
      const code = body?.code;
      if(res.status===409 && code==="select_branch" && body.branches?.length){
        setBranches(body.branches);
        return;
      }
      setBranches([]);
      if (code === "wrong_pin") setError(t("wrongPin", { left: body?.attemptsLeft ?? 0 }));
      else if (code === "pin_locked") {
        setError(t("locked"));
        setData((d) => d && d.available
          ? { ...d, staff: d.staff.map((s) => (s.id === selected.id ? { ...s, locked: true } : s)) }
          : d);
      } else if (code === "device_not_trusted") setData({ available: false });
      else if (code==="account_locked") setError(access("locked"));
      else if (res.status === 429) setError(t("rateLimited"));
      else setError(t("error"));
      setPin("");
      inputRef.current?.focus();
    } catch {
      setError(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const onPinChange = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 4);
    setPin(digits);
    if (digits.length === 4) void submit(digits);
  };

  if (!data) return null;
  if (!data.available) return <>{fallback}</>;

  return (
    <div>
      {title && <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground-muted/60">{title}</p>}

      {!selected ? (
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {data.staff.map((vet) => {
            const isMe = currentUserId !== undefined && String(vet.id) === String(currentUserId);
            const usable = vet.has_pin && !vet.locked && !isMe;
            return (
              <li key={vet.id}>
                <button
                  type="button"
                  disabled={!usable}
                  onClick={() => choose(vet)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-primary-dark transition-colors enabled:hover:bg-primary/5 enabled:cursor-pointer disabled:opacity-60"
                >
                  <Avatar name={vet.first_name || "?"} src={photoFor?.(vet.id)} tone="soft" className="h-7 w-7 text-xs" />
                  <span className="min-w-0 flex-1 truncate">{vet.first_name}</span>
                  <span className="shrink-0 text-[11px] text-foreground-muted/50">
                    {isMe ? t("you") : vet.locked ? t("lockedShort") : !vet.has_pin ? t("noPin") : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-primary-dark">{selected.first_name}</p>
            <button type="button" onClick={() => {setSelected(null);setPin("");setBranches([])}} className="text-xs text-foreground-muted hover:text-primary-dark cursor-pointer">
              ‹ {t("back")}
            </button>
          </div>
          {branches.length>0 ? <fieldset disabled={busy} className="grid gap-2">
            <legend className="mb-2 font-medium">{access("selectBranch")}</legend>
            {branches.map(b=><button type="button" className="rounded-xl border border-gray-200 px-4 py-3 text-primary-dark hover:border-primary" key={b.id} onClick={()=>void submit(pin,b.id)}>{b.name}</button>)}
          </fieldset> : <label className="block">
            <span className="sr-only">{t("enterPin")}</span>
            <input
              ref={inputRef}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={pin}
              disabled={busy}
              onChange={(e) => onPinChange(e.target.value)}
              placeholder="••••"
              aria-label={t("enterPin")}
              className="w-full rounded-xl border border-gray-200 px-4 py-3 text-center text-2xl tracking-[0.6em] text-primary-dark outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </label>}
          <p className="mt-2 min-h-5 text-xs text-red-600" role="alert">{busy ? "" : error}</p>
        </div>
      )}
      {after}
    </div>
  );
}
