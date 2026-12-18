"use client";

import { changeBranch } from "@/lib/hooks/useBranch";
import { keyboardScript } from "@/lib/utils/keyboardScript";
import { type KeyboardEvent } from "react";
import { LocaleToggle } from "@/components/locale-toggle";
import { ClinicAccess, PasswordToggle, Privacy } from "./ClinicAccess";
import { useActionState, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { navigatePortal, notifySessionChanged } from "@/lib/utils/session";
import { PinQuickLogin } from "@/components/layout/pin-quick-login";

type LoginState = { error: string; mfa: boolean };

function readEmail() {
  try {
    return localStorage.getItem("clinic-email") ?? "";
  } catch {
    return "";
  }
}
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export default function LoginPage() {
  const t = useTranslations("login");
  const a = useTranslations("access");
  const [screen, setScreen] = useState<"login" | "apply" | "recover">("login");
  const saved = useSyncExternalStore(subscribe, readEmail, () => "");
  const [choice, setRemember] = useState<boolean>();
  const remember = choice ?? !!saved;
  const [visible, toggle] = useState(false);
  const tp = useTranslations("pin");
  const [typed, setEmail] = useState<string>();
  const email = typed ?? saved;
  const [password, setPassword] = useState("");
  const [choices, choose] = useState<{ id: number; name: string }[]>([]);
  const [caps, setCaps] = useState(false);
  const [script, setScript] = useState<ReturnType<typeof keyboardScript>>(null);
  function keyboard(e: KeyboardEvent<HTMLInputElement>) {
    setCaps(e.getModifierState("CapsLock"));
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const detected = keyboardScript(e.key);
    if (detected) setScript(detected);
  }

  async function loginAction(
    prev: LoginState,
    formData: FormData,
  ): Promise<LoginState> {
    const mfaCode = formData.get("mfa-code");
    const identifier = String(formData.get("email") ?? email).trim();
    const secret = String(formData.get("password") ?? password);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: identifier,
          password: secret,
          mfa_code: mfaCode,
          branchId: Number(formData.get("branchId") || 0),
        }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => null);
        if (error?.code === "select_branch") {
          setEmail(identifier);
          setPassword(secret);
          toggle(false);
          choose(error.branches);
          setCaps(false);
          setScript(null);
          return { mfa: false, error: "" };
        }
        choose([]);
        if (error?.code === "mfa_required") {
          return { error: prev.mfa ? t("errorMfa") : "", mfa: true };
        }
        setPassword("");
        toggle(false);
        return {
          mfa: false,
          error:
            res.status === 401
              ? t("errorInvalid")
              : res.status === 403
                ? error?.error === "access restricted" || error?.error === "branch unavailable"
                  ? a("restricted")
                  : t("errorRole")
                : res.status === 429
                  ? error?.code === "account_locked"
                    ? a("locked")
                    : t("errorRateLimited")
                  : t("errorGeneric"),
        };
      }

      const { account, branch } = await res.json();
      changeBranch(branch?.name ?? "", branch?.id, account);
      try {
        if (remember) localStorage.setItem("clinic-email", identifier);
        else localStorage.removeItem("clinic-email");
      } catch {}
      // The browser owns password storage and prompts for consent.
      if (
        remember &&
        typeof window !== "undefined" &&
        "PasswordCredential" in window &&
        navigator.credentials?.store
      ) {
        try {
          const CredentialType = window.PasswordCredential as new (data: {
            id: string;
            password: string;
          }) => Credential;
          await navigator.credentials.store(
            new CredentialType({ id: identifier, password: secret }),
          );
        } catch {
          /* Saving is optional on shared or restricted computers. */
        }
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
        <div className="flex justify-end pt-4">
          <LocaleToggle />
        </div>
        {/* Logo */}
        <div className="mb-5 flex justify-center">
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
        <div className="rounded-2xl bg-white px-5 py-6 sm:px-8 sm:py-8 shadow-[0_16px_48px_rgba(0,0,0,0.07)]">
          {screen !== "login" ? (
            <ClinicAccess
              apply={screen === "apply"}
              back={() => setScreen("login")}
            />
          ) : choices.length ? (
            <form action={action} className="grid gap-3">
              <h1 className="text-xl font-bold text-primary-dark">
                {a("selectBranch")}
              </h1>
              <p className="break-all text-sm text-foreground-muted">{email}</p>
              {choices.map((branch) => (
                <button
                  key={branch.id}
                  type="submit"
                  name="branchId"
                  value={branch.id}
                  disabled={pending}
                  className="flex justify-between items-center gap-2 text-left font-semibold text-primary border border-blue-100 hover:bg-blue-50 rounded-xl px-4 py-3 disabled:opacity-60"
                >
                  <span className="break-words min-w-0">{branch.name}</span>
                  <span aria-hidden>→</span>
                </button>
              ))}
              {state.error && (
                <p role="alert" className="text-sm text-red-600">
                  {state.error}
                </p>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  choose([]);
                  setPassword("");
                }}
                className="text-sm text-foreground-muted py-2"
              >
                {a("back")}
              </button>
            </form>
          ) : (
            <>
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
                  <div className="relative">
                    <input
                      id="password"
                      aria-describedby="keyboard-status"
                      onKeyDown={keyboard}
                      onKeyUp={keyboard}
                      onBlur={() => {
                        setCaps(false);
                        setScript(null);
                      }}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      name="password"
                      type={visible ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      placeholder={t("passwordPlaceholder")}
                      className="w-full rounded-xl border border-border/40 bg-surface/20 pl-4 pr-12 py-3 text-sm text-primary-dark outline-none transition-colors placeholder:text-foreground-muted/40 focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                    <PasswordToggle
                      visible={visible}
                      toggle={() => toggle(!visible)}
                    />
                  </div>
                  <div
                    id="keyboard-status"
                    role="status"
                    className="flex flex-wrap items-center gap-2 text-xs mt-1.5 text-foreground-muted"
                  >
                    {caps && (
                      <span className="font-semibold text-amber-800 bg-amber-50 px-2 py-1 rounded">
                        {a("caps")}
                      </span>
                    )}
                    {script && (
                      <span>
                        {a("keyboard")} · {a(script)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex justify-between gap-2 flex-wrap text-sm">
                  <label className="flex gap-2 items-center">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => {
                        setEmail(email);
                        setRemember(e.target.checked);
                        if (!e.target.checked) {
                          try {
                            localStorage.removeItem("clinic-email");
                          } catch {}
                        }
                      }}
                    />
                    {a("remember")}
                  </label>
                  <button
                    type="button"
                    className="font-semibold text-primary"
                    onClick={() => {
                      setPassword("");
                      toggle(false);
                      setScreen("recover");
                    }}
                  >
                    {a("forgot")}
                  </button>
                </div>
                {state.mfa && (
                  <div>
                    <label
                      htmlFor="mfa-code"
                      className="mb-1.5 block text-sm font-medium text-primary-dark"
                    >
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
              <Privacy notice />
              <button
                className="mt-5 w-full border-t border-gray-100 pt-4 font-semibold text-sm text-primary"
                onClick={() => {
                  setPassword("");
                  toggle(false);
                  setScreen("apply");
                }}
              >
                {a("apply")}
              </button>
            </>
          )}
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
