"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/api/request";
import {
  useAdminMode, useMinutesLeft, ADMIN_MODE_KEY,
  type AdminCodeSent, type AdminModeStatus,
} from "@/lib/hooks/useAdminMode";
import { Button, Card, Notice, inputClass } from "@/components/ui/kit";

const RESEND_SECONDS = 60;

export const shieldIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d="M10 1.944A11.954 11.954 0 012.166 5C2.056 5.649 2 6.319 2 7c0 5.225 3.34 9.67 8 11.317C14.66 16.67 18 12.225 18 7c0-.682-.057-1.35-.166-2.001A11.954 11.954 0 0110 1.944zM13.707 8.707a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
  </svg>
);

export const lockIcon = (
  <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
  </svg>
);

/** Shows its children only in admin mode; otherwise the unlock screen. */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const t = useTranslations("adminMode");
  const { data, isLoading, isError, refetch } = useAdminMode();

  if (isLoading) return <p className="py-10 text-center text-sm text-foreground-muted">{t("loading")}</p>;
  if (isError || !data) {
    return (
      <Card className="mx-auto mt-6 max-w-md text-center">
        <Notice>{t("error")}</Notice>
        <Button variant="secondary" onClick={() => refetch()}>{t("retry")}</Button>
      </Card>
    );
  }
  if (data.unlocked) return <>{children}</>;
  if (!data.role) {
    return (
      <Card className="mx-auto mt-6 max-w-md text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-foreground-muted">{lockIcon}</div>
        <h2 className="text-base font-bold text-primary-dark">{t("noAccessTitle")}</h2>
        <p className="mt-1 text-sm text-foreground-muted/80">{t("noAccessHint")}</p>
      </Card>
    );
  }
  return <UnlockPanel status={data} />;
}

export function UnlockPanel({ status }: { status: AdminModeStatus }) {
  const t = useTranslations("adminMode");
  const qc = useQueryClient();
  const [sent, setSent] = useState<AdminCodeSent | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await apiRequest<AdminCodeSent>("POST", "/auth/admin-mode/code");
      setSent(res);
      setCode("");
      setWait(RESEND_SECONDS);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 429 ? t("rateLimited")
        : e instanceof ApiError && e.code === "no_channel" ? t("noChannel")
        : t("sendFailed"));
    } finally {
      setBusy(false);
    }
  };

  const unlock = async (value: string) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await apiRequest<AdminModeStatus>("POST", "/auth/admin-mode/unlock", { code: value });
      qc.setQueryData(ADMIN_MODE_KEY, res);
      // Anything that failed while locked loads again.
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== ADMIN_MODE_KEY[0] });
    } catch (e) {
      setCode("");
      if (e instanceof ApiError && e.code === "code_expired") {
        setSent(null);
        setErr(t("codeExpired"));
      } else if (e instanceof ApiError && e.code === "wrong_code") {
        setErr(t("wrongCode"));
        inputRef.current?.focus();
      } else {
        setErr(e instanceof ApiError && e.status === 429 ? t("rateLimited") : t("error"));
      }
    } finally {
      setBusy(false);
    }
  };

  const onCode = (raw: string) => {
    const v = raw.replace(/\D/g, "").slice(0, 6);
    setCode(v);
    if (v.length === 6 && !busy) unlock(v);
  };

  const channels = [
    status.phone && `📱 ${status.phone}`,
    status.email && `✉️ ${status.email}`,
  ].filter(Boolean).join("  ·  ");
  const sentTo = sent
    ? [sent.sent_sms && sent.phone, sent.sent_email && sent.email].filter(Boolean).join(t("and"))
    : "";

  return (
    <Card className="mx-auto mt-6 max-w-md">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary [&>svg]:h-6 [&>svg]:w-6">{shieldIcon}</div>
        <h2 className="text-base font-bold text-primary-dark">{t("title")}</h2>
        <p className="mt-1 text-sm text-foreground-muted/80">{t("hint")}</p>
      </div>

      {err && <div className="mt-4"><Notice>{err}</Notice></div>}

      {!sent ? (
        <div className="mt-5 text-center">
          {channels && <p className="mb-3 text-xs text-foreground-muted">{t("willSendTo")} {channels}</p>}
          <Button onClick={send} disabled={busy}>{busy ? t("sending") : t("sendCode")}</Button>
        </div>
      ) : (
        <div className="mt-5">
          {sentTo && <p className="mb-2 text-center text-xs text-foreground-muted">{t("sentTo", { to: sentTo })}</p>}
          <input
            ref={inputRef}
            value={code}
            onChange={(e) => onCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label={t("codeLabel")}
            placeholder="••••••"
            maxLength={6}
            disabled={busy}
            className={`${inputClass} text-center text-2xl font-bold tracking-[0.5em]`}
          />
          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={send}
              disabled={busy || wait > 0}
              className="text-xs font-semibold text-primary disabled:cursor-default disabled:text-foreground-muted/50 cursor-pointer"
            >
              {wait > 0 ? t("resendIn", { s: wait }) : t("resend")}
            </button>
            <Button onClick={() => unlock(code)} disabled={busy || code.length !== 6}>{busy ? t("checking") : t("unlock")}</Button>
          </div>
        </div>
      )}
      <p className="mt-4 text-center text-[11px] text-foreground-muted/60">{t("duration")}</p>
    </Card>
  );
}

/** Navbar pill while admin mode is on: minutes left and a way out. */
export function AdminModePill() {
  const t = useTranslations("adminMode");
  const qc = useQueryClient();
  const { data } = useAdminMode();
  const left = useMinutesLeft(data?.unlocked_until);
  if (!data?.unlocked || data.role === "platform" || left === null) return null;

  const close = async () => {
    try {
      await apiRequest("DELETE", "/auth/admin-mode");
    } finally {
      qc.invalidateQueries({ queryKey: ADMIN_MODE_KEY });
    }
  };

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 py-1 pl-2.5 pr-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
      {shieldIcon}
      <span className="hidden lg:inline">{t("pill")}</span>
      <span className="tabular-nums">{t("minutesLeft", { m: left })}</span>
      <button
        type="button"
        onClick={close}
        title={t("exit")}
        aria-label={t("exit")}
        className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full text-emerald-700/70 transition-colors hover:bg-emerald-100 hover:text-emerald-900 cursor-pointer"
      >
        <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
      </button>
    </span>
  );
}
