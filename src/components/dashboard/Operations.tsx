"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { apiRequest } from "@/lib/api/request";
import { useStaff } from "@/lib/hooks/useClinicFeatures";
import { getStoredSession } from "@/lib/utils/session";
import { useQuantityText } from "./StockPicker";
import { Link } from "@/i18n/navigation";
import { petHref } from "@/lib/utils/routes";
import { Notice, Button, inputClass } from "@/components/ui/kit";
const kinds = ["waiting", "booked", "late", "checkout"] as const;
type Kind = (typeof kinds)[number];
const stockKinds = { stock_low: "alertLow", stock_expiring: "alertExpiring", stock_expired: "alertExpired" } as const;
type StockKind = keyof typeof stockKinds;
type Event = { procedureId?: number; key: string; kind: Kind; pet: string; text: string }
  | { key: string; kind: StockKind; items: { name: string; expiry: string; quantity: number; unit: string }[] };
type Settings = {
  warehouse?: number;
  rules: { branch?: string; role: string; network: string; allow: boolean }[];
  alerts: Partial<Record<Kind, { recipients: number[]; text: string }>>;
};
type Log = {
  branch: string;
  member: number;
  peer: string;
  started: string;
  minutes: number;
};
/** `onStock` opens the warehouse; without it (already there) its reminders wait. */
export function Alerts({ onStock }: { onStock?: () => void }) {
  const t = useTranslations("operations"),
    ts = useTranslations("stock"),
    { amount } = useQuantityText(),
    id = getStoredSession()?.user.id;
  const [items, set] = useState<Event[]>([]);
  const dismissed = useRef(new Set<string>());
  const storageKey = "dismissed-alerts-" + id;
  const audio = useRef<AudioContext | null>(null);
  useEffect(() => {
    let active = true,
      running = false;
    const sounded = new Set<string>();
    dismissed.current = new Set();
    try {
      const stored = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
      if (Array.isArray(stored)) dismissed.current = new Set(stored.filter(k => typeof k === "string"));
    } catch { /* Storage may be disabled. Keep dismissals in memory. */ }
    const enable = () => {
      if (!window.AudioContext) return;
      audio.current ??= new AudioContext();
      void audio.current.resume().catch(() => {});
    };
    window.addEventListener("pointerdown", enable, { once: true });
    window.addEventListener("keydown", enable, { once: true });
    async function poll() {
      if (running || !id) return;
      running = true;
      try {
        const events = await apiRequest<Event[]>("GET", "/staff/alerts");
        if (!active) return;
        const pending = events.filter(e => !dismissed.current.has(e.key));
        set(pending);
        if (!pending.some(e => !sounded.has(e.key))) return;
        const ctx = audio.current;
        if (ctx?.state === "running") {
          pending.forEach(e => sounded.add(e.key));
          const osc = ctx.createOscillator(),
            gain = ctx.createGain();
          osc.frequency.value = 660;
          gain.gain.value = 0.08;
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
          osc.connect(gain).connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.3);
        }
      } catch {
        /* Retry on next interval without interrupting a visit. */
      } finally {
        running = false;
      }
    }
    void poll();
    const timer = setInterval(poll, 10000);
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", poll);
      document.removeEventListener("visibilitychange", poll);
      window.removeEventListener("pointerdown", enable);
      window.removeEventListener("keydown", enable);
      void audio.current?.close();
      audio.current = null;
    };
  }, [id, storageKey]);
  const dismiss = (key: string) => {
    dismissed.current.add(key);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify([...dismissed.current].slice(-500)));
    } catch { /* In-memory dismissal still works. */ }
    set(xs => xs.filter(x => x.key !== key));
  };
  const stock = onStock ? items.filter((e) => "items" in e) : [];
  return (
    <>
      {/* In the page rather than over it: these can stay up while the vet works. */}
      {stock.length > 0 && (
        <div role="status" className="divide-y divide-amber-200/60 border-b border-amber-200 bg-amber-50 text-sm text-amber-950">
          {stock.map((e) => (
            <div key={e.key} className="flex items-center gap-3 px-4 py-1.5 sm:px-6">
              <button type="button" className="min-w-0 flex-1 text-left cursor-pointer hover:underline [overflow-wrap:anywhere]" onClick={() => { dismiss(e.key); onStock?.(); }}>
                <b>{ts(stockKinds[e.kind])}:</b>{" "}
                {e.items.slice(0, 5).map((p) => `${p.name} — ${e.kind === "stock_low" ? amount(p.quantity, p.unit) : p.expiry}`).join(" · ")}
                {e.items.length > 5 && ` · ${ts("alertMore", { count: e.items.length - 5 })}`}
              </button>
              <button type="button" aria-label={ts("dismiss")} className="px-2 text-lg leading-none cursor-pointer" onClick={() => dismiss(e.key)}>×</button>
            </div>
          ))}
        </div>
      )}
      <aside
        aria-live="polite"
        className="fixed top-20 right-3 z-[85] max-h-[65vh] overflow-auto space-y-2 max-w-[90vw]"
      >
        {items.map((e) => "items" in e ? null : (
          <div
            key={e.key}
            className="bg-white border-l-4 border-primary p-4 shadow-lg rounded-lg flex gap-4 max-w-sm"
          >
            <Link
              className="text-sm font-semibold text-primary"
              onNavigate={(event) => {
                if (!window.dispatchEvent(new Event("vetapp-alert-open", { cancelable: true }))) {
                  event.preventDefault();
                  return;
                }
                dismiss(e.key);
              }}
              href={
                petHref(e.pet) + (e.kind === "checkout"
                  ? "?checkout=1" + (e.procedureId ? "&procedure=" + e.procedureId : "")
                  : "?appointments=1") + "&alert=" + encodeURIComponent(e.key)
              }
            >
              {e.text || t(e.kind)} · #{e.pet}
            </Link>
            <button onClick={() => dismiss(e.key)}>×</button>
          </div>
        ))}
      </aside>
    </>
  );
}
export function AlertAction({
  kind,
  pet,
  vet,
}: {
  kind: "waiting" | "checkout";
  pet: string;
  vet?: string;
}) {
  const t = useTranslations("operations"),
    [state, set] = useState("");
  return (
    <button
      type="button"
      className="text-xs font-semibold text-primary p-2"
      disabled={state === "busy" || state === "done"}
      onClick={async () => {
        set("busy");
        try {
          await apiRequest("POST", "/staff/alerts", { kind, pet, vet });
          set("done");
        } catch {
          set("error");
        }
      }}
    >
      {state === "done" ? "✓ " : state === "error" ? "! " : ""}
      {t(kind === "waiting" ? "arrived" : "send")}
    </button>
  );
}
export function OperationsPanel({
  profiles,
}: {
  profiles: {
    id?: number;
    name?: string;
    surname?: string;
    inactive?: boolean;
  }[];
}) {
  const t = useTranslations("operations"),
    f = useTranslations("features"),
    staff = useStaff(true);
  const q = useQuery({
    queryKey: ["ops", getStoredSession()?.user.id],
    queryFn: () =>
      apiRequest<{ settings: Settings; logs: Log[] }>(
        "GET",
        "/staff/operations",
      ),
    gcTime: 0,
  });
  const [draft, set] = useState<Settings>(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const d = draft ?? q.data?.settings;
  if (!d) return q.error ? <Notice>{q.error.message}</Notice> : null;
  return (
    <details className="my-4 p-3 bg-white rounded-xl text-sm">
      <summary className="text-primary cursor-pointer font-semibold">
        {t("title")}
      </summary>
      <label className="block my-3">
        {t("warehouse")}
        <select
          className={inputClass}
          value={d.warehouse || 0}
          onChange={(e) => set({ ...d, warehouse: Number(e.target.value) })}
        >
          <option value={0}>—</option>
          {profiles
            .filter((p) => p.id && !p.inactive)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.surname}
              </option>
            ))}
        </select>
      </label>
      {kinds.map((k) => {
        const a = d.alerts[k] ?? { text: "", recipients: [] };
        const patch = (p: Partial<typeof a>) =>
          set({ ...d, alerts: { ...d.alerts, [k]: { ...a, ...p } } });
        return (
          <fieldset className="my-4" key={k}>
            <legend>{t(k)}</legend>
            <p className="text-xs mb-2">{t("defaults")}</p>
            <input
              className={inputClass}
              placeholder={t(k)}
              value={a.text}
              onChange={(e) => patch({ text: e.target.value })}
            />
            {staff.data?.map((m) => (
              <label key={m.id} className="mr-3 inline-block">
                <input
                  type="checkbox"
                  checked={a.recipients?.includes(m.id)}
                  onChange={(e) =>
                    patch({
                      recipients: e.target.checked
                        ? [...(a.recipients ?? []), m.id]
                        : a.recipients?.filter((id) => id !== m.id),
                    })
                  }
                />{" "}
                {m.first_name}
              </label>
            ))}
          </fieldset>
        );
      })}
      <h3 className="font-bold mb-2">{t("rules")}</h3>
      {d.rules.map((r, i) => {
        const patch = (p: Partial<typeof r>) =>
          set({
            ...d,
            rules: d.rules.map((x, j) => (i === j ? { ...r, ...p } : x)),
          });
        return (
          <div key={i} className="flex flex-wrap gap-2 mb-2">
            <input
              placeholder="192.168.1.*"
              className="p-2 border rounded"
              value={r.network}
              onChange={(e) => patch({ network: e.target.value })}
            />
            <select
              value={r.branch ?? ""}
              onChange={(e) => patch({ branch: e.target.value })}
            >
              <option value="">{t("allBranches")}</option>
              {[
                ...new Set([
                  r.branch,
                  ...(staff.data ?? []).flatMap((m) => m.branches ?? []),
                ]),
              ]
                .filter(Boolean)
                .map((b) => (
                  <option key={b}>{b}</option>
                ))}
            </select>
            <select
              value={r.role}
              onChange={(e) => patch({ role: e.target.value })}
            >
              <option value="vet">{f("vet")}</option>
              <option value="employee">{t("employee")}</option>
              <option value="admin">{t("admin")}</option>
            </select>
            <select
              value={String(r.allow)}
              onChange={(e) => patch({ allow: e.target.value === "true" })}
            >
              <option value="true">{t("allow")}</option>
              <option value="false">{t("deny")}</option>
            </select>
            <button
              onClick={() =>
                set({ ...d, rules: d.rules.filter((_, j) => i !== j) })
              }
            >
              ×
            </button>
          </div>
        );
      })}
      <Button
        small
        variant="secondary"
        onClick={() =>
          set({
            ...d,
            rules: [...d.rules, { network: "", role: "vet", allow: false }],
          })
        }
      >
        + IP
      </Button>
      <Button
        disabled={!draft || busy}
        onClick={async () => {
          lock(true);
          fail("");
          try {
            await apiRequest("PUT", "/staff/operations", d);
            await q.refetch();
            set(undefined);
          } catch (e) {
            fail(e instanceof Error ? e.message : f("error"));
          } finally {
            lock(false);
          }
        }}
      >
        {f("save")}
      </Button>
      {error && <Notice>{error}</Notice>}
      <h3 className="font-bold my-3">{t("audit")}</h3>
      <div className="max-h-64 overflow-auto">
        {q.data?.logs?.map((l, i) => (
          <p key={i}>
            {staff.data?.find((m) => m.id === l.member)?.first_name ?? l.member}{" "}
            {l.branch && " · " + l.branch} ·{" "}
            {new Date(l.started).toLocaleString()} · {l.peer} · {l.minutes} min
          </p>
        ))}
      </div>
    </details>
  );
}
