"use client";

import { useActionState, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { navigatePortal, notifySessionChanged } from "@/lib/utils/session";
import { PinQuickLogin } from "@/components/layout/pin-quick-login";

type LoginState = { error: string; mfa: boolean };

export default function LoginPage() {
  const t = useTranslations("login");
  const tp = useTranslations("pin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function loginAction(
    prev: LoginState,
    formData: FormData,
  ): Promise<LoginState> {
    const mfaCode = formData.get("mfa-code");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, mfa_code: mfaCode }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => null);
        if (error?.code === "mfa_required") {
          return { error: prev.mfa ? t("errorMfa") : "", mfa: true };
        }
        setPassword("");
        return {
          mfa: false,
          error: res.status === 401 ? t("errorInvalid")
            : res.status === 403 ? t("errorRole")
            : res.status === 429 ? t("errorRateLimited")
            : t("errorGeneric"),
        };
      }

      notifySessionChanged();
      navigatePortal("/dashboard");

      return { error: "", mfa: false };
    } catch {
      return { error: t("errorGeneric"), mfa: prev.mfa };
    }
  }

  const [state, action, pending] = useActionState(loginAction, {
    error: "",
    mfa: false,
  });

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-white via-[#f4f9ff] to-[#eaf3fd] px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="mb-10 flex justify-center">
          <Link href="/">
            <Image
              src="/images/vetapp-logo.png"
              alt="VetApp"
              priority
              width={120}
              height={116}
              className="invert"
            />
          </Link>
        </div>

        {/* Card */}
        <div className="rounded-2xl bg-white px-8 py-10 shadow-[0_16px_48px_rgba(0,0,0,0.07)]">
          <h1 className="text-2xl font-bold tracking-tight text-primary-dark">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-foreground-muted/60">
            {t("subtitle")}
          </p>

          {/* On a clinic computer, vets can switch in with their PIN. */}
          <div className="mt-6">
            <PinQuickLogin
              title={tp("quickTitle")}
              after={
                <div className="mt-6 flex items-center gap-3 text-xs text-foreground-muted/50">
                  <span className="h-px flex-1 bg-gray-200" />
                  {tp("orPassword")}
                  <span className="h-px flex-1 bg-gray-200" />
                </div>
              }
            />
          </div>

          <form action={action} className="mt-6 space-y-5">
            {/* Email / Username */}
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-primary-dark"
              >
                {t("email")}
              </label>
              <input
                id="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                name="email"
                type="text"
                required
                autoComplete="username"
                placeholder={t("emailPlaceholder")}
                className="w-full rounded-xl border border-border/40 bg-surface/20 px-4 py-3 text-sm text-primary-dark outline-none transition-colors placeholder:text-foreground-muted/40 focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-primary-dark"
              >
                {t("password")}
              </label>
              <input
                id="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder={t("passwordPlaceholder")}
                className="w-full rounded-xl border border-border/40 bg-surface/20 px-4 py-3 text-sm text-primary-dark outline-none transition-colors placeholder:text-foreground-muted/40 focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {state.mfa && (
              <div>
                <label htmlFor="mfa-code" className="mb-1.5 block text-sm font-medium text-primary-dark">
                  {t("mfa")}
                </label>
                <input
                  id="mfa-code"
                  name="mfa-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  required
                  className="w-full rounded-xl border border-border/40 bg-surface/20 px-4 py-3 text-sm text-primary-dark focus:ring-2 focus:ring-primary/20"
                />
              </div>
            )}

            {/* Error */}
            {state.error && (
              <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">
                {state.error}
              </p>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition-all hover:bg-primary/90 hover:shadow-[0_8px_40px_rgba(4,114,216,0.35)] active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none"
            >
              {pending ? t("submitting") : t("submit")}
            </button>
          </form>
        </div>

        {/* Back link */}
        <div className="mt-6 text-center">
          <Link
            href="/"
            className="text-sm text-foreground-muted/50 transition-colors hover:text-primary"
          >
            ← {t("backToHome")}
          </Link>
        </div>
      </div>
    </div>
  );
}
