"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest, todayGeorgia } from "@/lib/api/request";
import { usePermissions, useStaff, useVisitQueue, type Appointment, type QueueItem } from "@/lib/hooks/useClinicFeatures";
import { getStoredSession } from "@/lib/utils/session";
import { useBranch } from "@/lib/hooks/useBranch";
import { Link, useRouter } from "@/i18n/navigation";
import { ownerHref, petHref, visitHref } from "@/lib/utils/routes";
import { speciesEmoji } from "@/lib/utils/localize";
import { AutoTextarea, Button, ConfirmButton, Field, Modal, Notice, RowActions, inputClass } from "@/components/ui/kit";

/** Fired after the waiting list was changed here. */
export const QUEUE_EVENT = "vetapp-queue";

/** Moves a patient along the list: start the visit, finish it, or take off one who left. */
export function useQueueStep() {
  const qc = useQueryClient();
  return async (step: "start" | "finish" | "cancel", pet: string, id?: number) => {
    await apiRequest("POST", `/visits/queue/${step}`, { pet, id });
    window.dispatchEvent(new Event(QUEUE_EVENT)); // the notice bar checks again at once
    await qc.invalidateQueries({ queryKey: ["visit-queue"] });
  };
}

export function useVetName() {
  const t = useTranslations("reception");
  const { data: staff } = useStaff();
  return (id: string) => (id ? staff?.find((s) => String(s.id) === id)?.first_name ?? "" : t("anyVet"));
}

/** Patients waiting for the signed-in vet, or for any vet. */
export function useWaitingForMe() {
  const { data } = useVisitQueue(todayGeorgia());
  const me = String(getStoredSession()?.user.id ?? "");
  const { employee } = usePermissions();
  return (data ?? []).filter((q) => q.state === "waiting" && (employee || !q.vet || q.vet === me));
}

/** Tells the vets that a patient has arrived. */
export function ArrivalModal({ petId, petName, ownerId, current, onClose }: {
  petId: string;
  petName: string;
  /** Proof of the owner lookup, for a pet of another clinic. */
  ownerId?: string;
  /** Already on the list: change the vet or the comment. */
  current?: QueueItem;
  onClose: () => void;
}) {
  const t = useTranslations("reception");
  const f = useTranslations("features");
  const qc = useQueryClient();
  const { data: staff } = useStaff();
  const branch = useBranch();
  const [vet, setVet] = useState(current?.vet ?? "");
  const [note, setNote] = useState(current?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const send = async () => {
    setBusy(true);
    setErr("");
    try {
      await apiRequest("POST", "/visits/queue", { pet: petId, owner: ownerId, vet, note: note.trim() });
      await qc.invalidateQueries({ queryKey: ["visit-queue"] });
      onClose();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "in_visit" ? t("inVisit") : code === "other_branch" ? t("otherBranch") : e instanceof Error ? e.message : f("error"));
      setBusy(false);
    }
  };
  return (
    <Modal open title={`${t("title")} — ${petName}`} onClose={onClose}>
      <div className="space-y-3">
        {err && <Notice>{err}</Notice>}
        <Field label={t("vet")}>
          <select className={inputClass} value={vet} onChange={(e) => setVet(e.target.value)}>
            <option value="">{t("anyVet")}</option>
            {staff?.filter((s) => !branch || !s.branches?.length || s.branches.includes(branch)).map((s) => <option key={s.id} value={String(s.id)}>{s.first_name}</option>)}
          </select>
        </Field>
        <Field label={t("note")}>
          <AutoTextarea rows={3} maxLength={1000} placeholder={t("notePlaceholder")} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <p className="text-xs text-foreground-muted">{t("hint")}</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{f("cancel")}</Button>
          <Button onClick={send} disabled={busy}>{busy ? f("saving") : t("send")}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** On the pet card: "arrived, waiting", or where the patient is now. */
export function PetArrival({ petId, petName, ownerId }: { petId: string; petName: string; ownerId?: string }) {
  const t = useTranslations("reception");
  const { data } = useVisitQueue(todayGeorgia());
  const access = usePermissions();
  const vetName = useVetName();
  const [open, setOpen] = useState(false);
  const now = data?.find((q) => q.pet === petId && q.state !== "done");
  if (!access.bookings && !now) return null;
  return (
    <>
      {now?.state === "visit" ? (
        <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-100">{t("visit")} · {now.started}</p>
      ) : (
        <button type="button" onClick={() => setOpen(true)} disabled={!access.bookings}
          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors enabled:cursor-pointer ${now ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200 enabled:hover:bg-amber-100" : "border border-primary/30 bg-white text-primary enabled:hover:bg-primary/5"}`}>
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5" /><path d="M10 5.5V10l3 2" /></svg>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {now ? `${t("waiting")} · ${now.arrived} · ${vetName(now.vet)}` : t("arrivedButton")}
            {now?.note && <span className="block text-xs font-normal">{now.note}</span>}
          </span>
          {now && access.bookings && <span className="shrink-0 text-xs underline">{t("change")}</span>}
        </button>
      )}
      {open && <ArrivalModal petId={petId} petName={petName} ownerId={ownerId} current={now} onClose={() => setOpen(false)} />}
    </>
  );
}

const row = "flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-100 py-3 text-sm first:border-t-0";
const time = "w-12 shrink-0 font-bold tabular-nums text-primary";

/** The patients waiting, or with a vet. */
export function QueueList({ rows, empty, readOnly = false }: {
  rows: QueueItem[];
  empty: string;
  /** Another day's list: only today's patients can be moved along. */
  readOnly?: boolean;
}) {
  const t = useTranslations("reception");
  const f = useTranslations("features");
  const access = usePermissions();
  const vetName = useVetName();
  const step = useQueueStep();
  const router = useRouter();
  const [err, setErr] = useState("");
  const [changing, setChanging] = useState<QueueItem>();
  const act = async (s: "start" | "finish" | "cancel", q: QueueItem) => {
    setErr("");
    try {
      await step(s, q.pet, q.id);
      if (s === "start") router.push(visitHref(q.pet, q.ownerId || undefined));
    } catch (e) {
      setErr(e instanceof Error ? e.message : f("error"));
    }
  };
  return (
    <>
      {err && <Notice>{err}</Notice>}
      {!rows.length && <p className="py-8 text-center text-sm text-foreground-muted/60">{empty}</p>}
      <ul>
        {rows.map((q) => (
          <li key={q.id} className={row}>
            <span className={time}>{q.state === "waiting" ? q.arrived : q.started}</span>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <Link href={petHref(q.pet, q.ownerId || undefined)} className="font-bold text-primary-dark hover:text-primary hover:underline">{speciesEmoji(q.species)} {q.name || `#${q.pet}`}</Link>
              {q.ownerName && <> · <Link href={ownerHref(q.ownerId)} className="text-foreground-muted hover:text-primary">{q.ownerName}</Link></>}
              <span className="block text-xs text-foreground-muted">{[vetName(q.vet), q.note].filter(Boolean).join(" · ")}</span>
            </span>
            {!readOnly && <RowActions>
              {q.state === "waiting" ? (
                <>
                  {access.procedures && <Button small onClick={() => act("start", q)}>{t("start")}</Button>}
                  {access.bookings && <>
                    <Button small variant="secondary" onClick={() => setChanging(q)}>{t("change")}</Button>
                    <ConfirmButton confirmLabel={t("confirmLeft")} onConfirm={() => act("cancel", q)}>{t("left")}</ConfirmButton>
                  </>}
                </>
              ) : (
                <>
                  {access.procedures && <Button small variant="secondary" onClick={() => router.push(visitHref(q.pet, q.ownerId || undefined))}>{t("openVisit")}</Button>}
                  {access.bookings && <Button small variant="secondary" onClick={() => act("finish", q)}>{t("finish")}</Button>}
                </>
              )}
            </RowActions>}
          </li>
        ))}
      </ul>
      {changing && <ArrivalModal petId={changing.pet} petName={changing.name} ownerId={changing.ownerId} current={changing} onClose={() => setChanging(undefined)} />}
    </>
  );
}

/** Marks a booked patient as arrived, for the vet of the booking. */
export function ArrivedButton({ booking }: { booking: Appointment }) {
  const t = useTranslations("reception");
  const f = useTranslations("features");
  const qc = useQueryClient();
  const { data } = useVisitQueue(todayGeorgia());
  const [state, setState] = useState<"" | "busy" | "error">("");
  const here = data?.find((q) => q.appointment === booking.id || (q.pet === booking.uuid && q.state !== "done"));
  if (!booking.uuid || booking.date !== todayGeorgia()) return null;
  return (
    <Button small variant="secondary" disabled={state === "busy" || !!here} title={state === "error" ? f("error") : undefined}
      onClick={async () => {
        setState("busy");
        try {
          await apiRequest("POST", "/visits/queue", { pet: booking.uuid, owner: booking.owner, vet: booking.vetname, note: booking.tpname, appointment: booking.id });
          await qc.invalidateQueries({ queryKey: ["visit-queue"] });
          setState("");
        } catch {
          setState("error");
        }
      }}>
      {here ? `✓ ${here.state === "waiting" ? t("waiting") : t("visit")}` : state === "error" ? `! ${t("arrived")}` : t("arrived")}
    </Button>
  );
}

/** Who is booked for the day and has not arrived yet. */
export function UpcomingList({ rows }: { rows: Appointment[] }) {
  const t = useTranslations("reception");
  const f = useTranslations("features");
  const access = usePermissions();
  const vetName = useVetName();
  if (!rows.length) return <p className="py-8 text-center text-sm text-foreground-muted/60">{t("emptyUpcoming")}</p>;
  return (
    <ul>
      {rows.map((a) => (
        <li key={a.id} className={row}>
          <span className={time}>{a.time || "—"}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {a.uuid ? <Link href={petHref(a.uuid, a.owner || undefined)} className="font-bold text-primary-dark hover:text-primary hover:underline">{a.pname || `#${a.uuid}`}</Link> : <b className="text-primary-dark">{a.pname}</b>}
            {a.ownern && <span className="text-foreground-muted"> · {a.ownern}</span>}
            <span className="block text-xs text-foreground-muted">{[a.tpname, a.vetname && vetName(a.vetname), !a.time && f("noTime"), a.koment].filter(Boolean).join(" · ")}</span>
          </span>
          <RowActions>{access.bookings && <ArrivedButton booking={a} />}</RowActions>
        </li>
      ))}
    </ul>
  );
}
