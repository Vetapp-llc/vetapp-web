"use client";
import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { inputClass } from "@/components/ui/kit";

export function Privacy({ notice = false }: { notice?: boolean }) {
  const locale = useLocale(),
    t = useTranslations("access");
  return (
    <a
      target="_blank"
      rel="noopener noreferrer"
      className={
        notice
          ? "block mt-3 text-xs leading-relaxed text-foreground-muted underline decoration-gray-300 underline-offset-2 hover:text-primary"
          : "underline text-primary"
      }
      href={"/privacy-policy" + (locale === "en" ? "" : "-" + locale) + ".html"}
    >
      {t(notice ? "agreement" : "privacy")}
    </a>
  );
}
export function PasswordToggle({
  visible,
  toggle,
}: {
  visible: boolean;
  toggle: () => void;
}) {
  const t = useTranslations("access");
  return (
    <button
      type="button"
      aria-label={t(visible ? "hide" : "show")}
      aria-pressed={visible}
      onClick={toggle}
      className="absolute right-1 top-1/2 -translate-y-1/2 rounded-lg p-3 text-foreground-muted hover:bg-blue-50 hover:text-primary"
    >
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path d="M2 12Q12 -4 22 12Q12 28 2 12Z" />
        <circle cx="12" cy="12" r="3" />
        {visible && <path d="M3 3L21 21" />}
      </svg>
    </button>
  );
}
export function ClinicAccess({
  apply,
  back,
}: {
  apply: boolean;
  back: () => void;
}) {
  const t = useTranslations("access"),
    login = useTranslations("login");
  const [step, setStep] = useState<"start" | "sms" | "email" | "done">("start");
  // false: the server has no email step yet — the SMS code alone resets.
  const [emailStep, setEmailStep] = useState(true);
  const [id, setID] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [visible, toggle] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setError("");
    if (data.password && data.password !== data.confirm) {
      setError(t("mismatch"));
      return;
    }
    if (
      typeof data.password === "string" &&
      (Array.from(data.password).length < 10 ||
        new TextEncoder().encode(data.password).length > 72)
    ) {
      setError(t("passwordSize"));
      return;
    }
    delete data.confirm;
    setBusy(true);
    try {
      const res = await fetch(
        "/api/auth/clinic?action=" + (apply ? "application" : "recovery"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...data,
            consent: data.consent === "on",
            stage: step,
            id,
          }),
        },
      );
      if (!res.ok) {
        setError(
          res.status === 429
            ? login("errorRateLimited")
            : res.status >= 500
              ? t("unavailable")
              : t(apply ? "invalidApplication" : "invalid"),
        );
        return;
      }
      if (step === "start" && !apply) {
        const body = await res.json();
        setID(body.id);
        setEmailStep(body.email !== false);
        setStep("sms");
      } else if (step === "sms" && emailStep) setStep("email");
      else setStep("done");
    } catch {
      setError(t("unavailable"));
    } finally {
      setBusy(false);
    }
  }
  const field = (
    key: "email" | "phone" | "clinic" | "contact" | "address" | "code",
    type = "text",
    autoComplete = "off",
  ) => (
    <label className="grid gap-1 text-sm font-medium">
      {t(key)}
      <input
        className={inputClass}
        required
        name={key}
        type={type}
        autoComplete={autoComplete}
        maxLength={
          key === "code"
            ? 6
            : key === "address"
              ? 250
              : key === "email"
                ? 254
                : 200
        }
        pattern={key === "code" ? "[0-9]{6}" : undefined}
        inputMode={key === "code" ? "numeric" : undefined}
      />
    </label>
  );
  return (
    <section className="text-primary-dark">
      <h1 className="pr-20 text-xl font-bold">{t(apply ? "apply" : "recover")}</h1>
      <p role="status" className="text-sm text-foreground-muted mt-2">
        {t(
          step === "done"
            ? apply
              ? "submitted"
              : "changed"
            : apply
              ? "review"
              : step === "email"
                ? "emailStep"
                : step,
        )}
      </p>
      {step !== "done" && (
        <form key={step} onSubmit={submit} className="mt-5 space-y-3">
          {apply && (
            <>
              {field("clinic", "text", "organization")}
              {field("contact", "text", "name")}
              {field("address", "text", "street-address")}
            </>
          )}
          {step === "start" ? (
            <>
              {field("email", "email", "email")}
              {field("phone", "tel", "tel")}
            </>
          ) : (
            field("code", "text", "one-time-code")
          )}
          {(apply || step === "email" || (step === "sms" && !emailStep)) && (
            <>
              {["password", "confirm"].map((name) => (
                <div key={name}>
                  <label className="text-sm font-medium" htmlFor={name}>
                    {name === "password" ? t("newPassword") : t("confirm")}
                  </label>
                  <div className="relative">
                    <input
                      className={inputClass + " pr-12"}
                      id={name}
                      type={visible ? "text" : "password"}
                      name={name}
                      minLength={10}
                      maxLength={72}
                      autoComplete="new-password"
                      required
                    />
                    {name === "password" && (
                      <PasswordToggle
                        visible={visible}
                        toggle={() => toggle(!visible)}
                      />
                    )}
                  </div>
                </div>
              ))}
            </>
          )}
          {apply && (
            <label className="flex items-start gap-2 text-sm">
              <input
                className="mt-1 accent-primary"
                type="checkbox"
                name="consent"
                required
              />
              <span>
                {t("consent")} <Privacy />
              </span>
            </label>
          )}
          {error && (
            <p role="alert" className="text-red-700 text-sm">
              {error}
            </p>
          )}
          <button
            disabled={busy}
            className="w-full bg-primary rounded-xl text-white py-3 font-semibold disabled:opacity-50"
          >
            {t(apply ? "send" : step === "email" || (step === "sms" && !emailStep) ? "reset" : "next")}
          </button>
        </form>
      )}
      <button
        disabled={busy}
        onClick={back}
        className="text-primary font-medium mt-5 text-sm"
      >
        ← {t("back")}
      </button>
    </section>
  );
}
