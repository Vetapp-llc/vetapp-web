"use client";
import { openDocument } from "@/lib/utils/openDocument";
import { OperationsPanel } from "@/components/dashboard/Operations";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { payrollWorkbook, paymentWorkbook, paymentFields, paymentHeaders, validMapping, type PaymentColumn, type PaymentField } from "@/lib/utils/payroll";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { getStoredSession } from "@/lib/utils/session";
import { type StaffMember, usePrices } from "@/lib/hooks/useClinicFeatures";
import {
  ConfirmButton,
  Modal,
  Notice,
  Field,
  inputClass,
  Button,
} from "@/components/ui/kit";
import { Tabs, pageCard } from "../pages/PageChrome";
const fields = [
  "name",
  "surname",
  "position",
  "phone",
  "email",
  "personal",
  "address",
  "bio",
  "salary",
  "percent",
  "account",
  "bank",
  "transfer",
] as const;
type Shift = { branch: string; days: number[]; start: string; end: string };
const capabilities = [
  "bookings",
  "procedures",
  "payments",
  "sales",
  "stock",
  "expenses",
] as const;
type Grant = {
  role: "vet" | "admin" | "employee";
  exceptions?: Partial<Record<(typeof capabilities)[number], boolean>>;
};
type Profile = Partial<Record<(typeof fields)[number], string>> & {
  id?: number;
  vetId: number;
  employee?: boolean;
  password?: string;
  shifts?: Shift[];
  access?: Record<string, Grant>;
  from?: string;
  to?: string;
  inactive?: boolean;
  public?: boolean;
  employedFrom?: string;
  employedTo?: string;
  fixed?: number;
  commission?: number;
  earnings?: number;
};
export function TeamPanel({
  members,
  addVet,
}: {
  members: StaffMember[];
  addVet: () => void;
}) {
  const t = useTranslations("teamProfile"),
    f = useTranslations("features"),
    c = useTranslations("catalog"),
    locale = useLocale();
  const me = Number(getStoredSession()?.user.id),
    qc = useQueryClient();
  const q = useQuery({
    queryKey: ["private-team", me],
    queryFn: () => apiRequest<Profile[]>("GET", "/staff/team"),
    gcTime: 0,
  });
  const prices = usePrices(true);
  const [tab, setTab] = useState<"vets" | "employees">("vets"),
    [draft, set] = useState<Profile>(),
    [branch, setBranch] = useState(""),
    [inactive, toggle] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const today = todayGeorgia(),
    [from, start] = useState(today.slice(0, 8) + "01"),
    [to, end] = useState(today);
  const [changes, assign] = useState<Record<number, boolean>>({});
  const data = q.data ?? [];
  const list: Profile[] = [
    ...data,
    ...members
      .filter((m) => !data.some((x) => x.vetId === m.id))
      .map((m) => ({
        vetId: m.id,
        name: m.first_name,
        personal: m.last_name,
        phone: m.phone,
        email: m.email,
      })),
  ];
  const branches = Array.from(
    new Set(data.flatMap((p) => p.shifts?.map((x) => x.branch) ?? [])),
  );
  const shifts = (draft?.shifts ?? []).map(s => ({ ...s, days: s.days ?? [] }));
  function edit(p: Profile) {
    set({ ...p, employee: p.employee || !p.vetId });
    fail("");
    assign({});
  }
  function shift(i: number, patch: Partial<Shift>) {
    if (draft)
      set({
        ...draft,
        shifts: shifts.map((x, j) => (i === j ? { ...x, ...patch } : x)),
      });
  }
  const services =
    prices.data?.filter(
      (p) => !["drug", "supply"].includes(p.catalog?.category ?? ""),
    ) ?? [];
  const assigned = services
    .filter(
      (s) => changes[s.id] ?? s.catalog?.vets?.includes(draft?.vetId ?? 0),
    )
    .map((s) => s.id);
  async function run(fn: () => Promise<void>) {
    lock(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : f("error"));
    } finally {
      lock(false);
    }
  }
  async function save() {
    if (!draft) return;
    const assignments = draft.vetId
      ? Object.entries(changes).map(([id, add]) => ({ id: Number(id), add }))
      : [];
    await apiRequest("PUT", "/staff/team", {
      ...draft,
      assignments,
      access: Object.fromEntries(
        Object.entries(draft.access ?? {}).filter(([key]) =>
          shifts.some((s) => s.branch === key),
        ),
      ),
    });
    await Promise.all([
      q.refetch(),
      ...["clinic-staff", "clinic-prices", "slots"].map((key) =>
        qc.invalidateQueries({ queryKey: [key] }),
      ),
    ]);
    set(undefined);
  }
  const [columns,mapColumns]=useState<PaymentColumn[]>([]);
  async function payroll(mapped=false) {
    const {profiles, unlinked} = await apiRequest<{profiles: Profile[]; unlinked:number}>(
      "GET",
      "/staff/team?report=1&from=" + from + "&to=" + to,
    );
    if (unlinked && !window.confirm(t("unlinked") + " · " + unlinked)) return;
    const wb = mapped ? await paymentWorkbook(profiles,columns,from,to,t("checkPayees")) : await payrollWorkbook(profiles,from,to,unlinked,k=>t(k));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()]));
    a.download = (mapped?"Payment-":"Payroll-") + from + "-" + to + ".xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <section className={pageCard + " p-4 mb-4"}>
      <OperationsPanel profiles={data} />
      <Tabs
        label={t("access")}
        value={tab}
        onChange={setTab}
        tabs={[
          ["vets", t("vets")],
          ["employees", t("employees")],
        ]}
      />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select
          aria-label={t("branch")}
          className="p-2 border border-gray-200 rounded-lg"
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
        >
          <option value="">
            {t("branch")} · {branches.length}
          </option>
          {branches.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={inactive}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          {t("inactive")}
        </label>
        <Button
          onClick={() => (tab === "vets" ? addVet() : edit({ vetId: 0 }))}
        >
          + {t("new")}
        </Button>
      </div>
      {q.error && <Notice>{q.error.message}</Notice>}
      {error && !draft && <Notice>{error}</Notice>}
      {list
        .filter(
          (p) =>
            (!!p.vetId && !p.employee) === (tab === "vets") &&
            (!p.inactive || inactive) &&
            (!branch || p.shifts?.some((x) => x.branch === branch)),
        )
        .map((p) => (
          <div
            key={p.vetId ? "v" + p.vetId : "s" + p.id}
            className="py-3 border-b border-gray-100 flex flex-wrap items-center gap-3 text-sm"
          >
            <strong>
              {p.name} {p.surname}
            </strong>
            {p.position} · {p.shifts?.map((s) => s.branch).join(", ")}
            <span className="ml-auto">
              {p.inactive
                ? t("inactive")
                : p.from && p.to && p.from <= today && today <= p.to
                  ? t("leave")
                  : c("active")}
            </span>
            <Button small onClick={() => edit(p)}>
              {f("edit")}
            </Button>
          </div>
        ))}
      <div className="flex flex-wrap gap-3 text-sm mt-4">
        <label>
          {t("from")}{" "}
          <input
            type="date"
            value={from}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          {t("to")}{" "}
          <input type="date" value={to} onChange={(e) => end(e.target.value)} />
        </label>
        <Button
          small
          disabled={busy || !from || !to || from > to}
          onClick={() => run(()=>payroll())}
        >
          {t("payroll")}
        </Button>
      </div>
      <p className="mt-2 text-xs text-foreground-muted">{t("payrollBasis")}</p>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold text-primary">{t("mapPayroll")}</summary>
        <p className="my-2">{t("mappingHelp")}</p>
        <input type="file" accept=".xlsx" aria-label={t("mapPayroll")} disabled={busy} onChange={e=>{
          const file=e.target.files?.[0];e.target.value="";mapColumns([]);
          if(file)void run(async()=>{
            const fields=file.size<=1048576 ? await paymentHeaders(await file.arrayBuffer()).catch(()=>[]) : [];
            if(!fields.length)throw Error(t("mappingHelp"));
            mapColumns(fields);
          });
        }}/>
        {columns.length>0 && <>
          <div className="my-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {columns.map(({field,title},i)=><Field key={i} label={title}>
              <select value={field} className={inputClass} onChange={e=>mapColumns(columns.map((c,j)=>j===i?{...c,field:e.target.value as PaymentField}:c))}>
                <option value="">—</option>
                {paymentFields.map(k=><option key={k} value={k}>{t(k==="earnings"?"total":k==="fixed"?"fixedDue":k)}</option>)}
              </select>
            </Field>)}
          </div>
          <Button small disabled={busy||!from||!to||from>to||!validMapping(columns)} onClick={()=>run(()=>payroll(true))}>{t("mapPayroll")} · XLSX</Button>
        </>}
      </details>
      {draft && (
        <Modal
          wide
          open
          title={!draft.employee ? t("vets") : t("employees")}
          onClose={() => {
            if (!busy) set(undefined);
          }}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(save);
            }}
          >
            <div className="grid sm:grid-cols-2 gap-3">
              {fields
                .filter(
                  (k) => !draft.employee || !["percent", "bio"].includes(k),
                )
                .map((k, i) => (
                  <Field key={k} label={t(k) + (i < 6 ? " *" : "")}>
                    <input
                      type={k === "email" ? "email" : "text"}
                      required={i < 6}
                      className={inputClass}
                      value={draft[k] ?? ""}
                      onChange={(e) => set({ ...draft, [k]: e.target.value })}
                    />
                  </Field>
                ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["employedFrom", "employedTo"] as const).map(k => (
                <Field key={k} label={t(k)}>
                  <input className={inputClass} type="date" value={draft[k] ?? ""}
                    min={k === "employedTo" ? draft.employedFrom : undefined}
                    onChange={e => set({ ...draft, [k]: e.target.value })} />
                </Field>
              ))}
            </div>
            {draft.employee && !draft.inactive && (
              <Field label={t("loginPassword")}>
                <input
                  type="password"
                  className={inputClass}
                  minLength={10}
                  maxLength={72}
                  autoComplete="new-password"
                  value={draft.password ?? ""}
                  onChange={(e) => set({ ...draft, password: e.target.value })}
                />
              </Field>
            )}
            {draft.employee && !!draft.password && !shifts.length && (
              <Notice>{t("needsShift")}</Notice>
            )}
            {!!draft.vetId && !draft.employee && (
              <>
                <label className="text-sm">
                  <input
                    type="checkbox"
                    checked={!!draft.public}
                    onChange={(e) =>
                      set({ ...draft, public: e.target.checked })
                    }
                  />{" "}
                  {t("online")}
                </label>
                {!draft.inactive && <Credentials vet={draft.vetId} />}
                <details>
                  <summary className="text-sm cursor-pointer">
                    {f("procedure")} · {assigned.length}
                  </summary>
                  {services.map((item) => (
                    <label key={item.id} className="mr-4 inline-block text-sm">
                      <input
                        type="checkbox"
                        checked={assigned.includes(item.id)}
                        onChange={(e) =>
                          assign({ ...changes, [item.id]: e.target.checked })
                        }
                      />{" "}
                      {item.name}
                    </label>
                  ))}
                </details>
              </>
            )}
            <h3 className="font-semibold">{t("shifts")}</h3>
            {shifts.map((s, i) => (
              <div key={i} className="flex flex-wrap gap-2 text-sm">
                <input
                  required
                  list="branches"
                  className={inputClass + " max-w-44"}
                  placeholder={t("branch")}
                  value={s.branch}
                  onChange={(e) => shift(i, { branch: e.target.value })}
                />
                <input
                  required
                  type="time"
                  value={s.start}
                  onChange={(e) => shift(i, { start: e.target.value })}
                />
                <input
                  required
                  type="time"
                  value={s.end}
                  onChange={(e) => shift(i, { end: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() =>
                    set({ ...draft, shifts: shifts.filter((_, j) => j !== i) })
                  }
                >
                  ×
                </button>
                <div className="w-full flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                    <label key={day}>
                      <input
                        type="checkbox"
                        checked={s.days.includes(day)}
                        onChange={(e) =>
                          shift(i, {
                            days: e.target.checked
                              ? [...s.days, day]
                              : s.days.filter((d) => d !== day),
                          })
                        }
                      />{" "}
                      {locale === "ka" ? ["კვი","ორშ","სამ","ოთხ","ხუთ","პარ","შაბ"][day] : new Date(2024, 0, 7 + day).toLocaleDateString(locale, {
                        weekday: "short",
                      })}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <datalist id="branches">
              {branches.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
            <button
              type="button"
              className="text-primary text-sm"
              onClick={() =>
                set({
                  ...draft,
                  shifts: [
                    ...shifts,
                    {
                      branch: "",
                      days: [1, 2, 3, 4, 5],
                      start: "10:00",
                      end: "18:00",
                    },
                  ],
                })
              }
            >
              + {t("branch")}
            </button>
            {(!!draft.vetId || !!draft.password) &&
              draft.vetId !== me &&
              [...new Set(shifts.map((s) => s.branch).filter(Boolean))].map(
                (branch) => {
                  const grant: Grant = draft.access?.[branch] ?? {
                    role: draft.employee
                      ? "employee"
                      : members.find((m) => m.id === draft.vetId)?.role ===
                          "admin"
                        ? "admin"
                        : "vet",
                  };
                  const update = (value: Grant) =>
                    set({
                      ...draft,
                      access: { ...draft.access, [branch]: value },
                    });
                  return (
                    <fieldset
                      key={branch}
                      className="rounded-xl border border-gray-200 p-3 space-y-2 text-sm"
                    >
                      <legend className="font-semibold px-1">
                        {t("access")} · {branch}
                      </legend>
                      <select
                        className={inputClass}
                        value={grant.role}
                        onChange={(e) =>
                          update({ role: e.target.value as Grant["role"] })
                        }
                      >
                        {draft.employee ? (
                          <option value="employee">{t("employees")}</option>
                        ) : (
                          <option value="vet">{f("vet")}</option>
                        )}
                        <option value="admin">{t("branchAdmin")}</option>
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        {capabilities
                          .filter((k) => !draft.employee || k !== "procedures")
                          .map((k) => (
                            <label key={k} className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={
                                  grant.exceptions?.[k] ??
                                  (grant.role === "admin" ||
                                    (grant.role === "employee"
                                      ? k === "bookings"
                                      : !["stock", "expenses"].includes(k)))
                                }
                                onChange={(e) =>
                                  update({
                                    ...grant,
                                    exceptions: {
                                      ...grant.exceptions,
                                      [k]: e.target.checked,
                                    },
                                  })
                                }
                              />
                              {t(k)}
                            </label>
                          ))}
                      </div>
                    </fieldset>
                  );
                },
              )}
            <div className="flex flex-wrap gap-3 text-sm">
              {t("leave")}
              <input
                type="date"
                required={!!draft.to}
                value={draft.from ?? ""}
                onChange={(e) => set({ ...draft, from: e.target.value })}
              />{" "}
              —{" "}
              <input
                type="date"
                min={draft.from}
                required={!!draft.from}
                value={draft.to ?? ""}
                onChange={(e) => set({ ...draft, to: e.target.value })}
              />
            </div>
            {draft.vetId !== me && (
              <label className="block text-sm">
                <input
                  type="checkbox"
                  checked={!!draft.inactive}
                  onChange={(e) =>
                    set({ ...draft, inactive: e.target.checked, employedTo:e.target.checked ? draft.employedTo || todayGeorgia() : "" })
                  }
                />{" "}
                {t("inactive")}
              </label>
            )}
            {error && <Notice>{error}</Notice>}
            <button
              disabled={busy}
              className="bg-primary rounded-lg px-4 py-2 text-white"
            >
              {f("save")}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

type OwnProfile = Record<
  "name" | "surname" | "phone" | "position" | "email" | "address" | "bio",
  string
> & { public: boolean };
export function MyProfile() {
  const employee = getStoredSession()?.clinic?.groupId === "5";
  const me = getStoredSession()?.user.id;
  const t = useTranslations("teamProfile"),
    f = useTranslations("features"),
    locale = useLocale();
  const title =
    locale === "ka"
      ? "ჩემი პროფილი"
      : locale === "ru"
        ? "Мой профиль"
        : "My profile";
  const query = useQuery({
    queryKey: ["my-profile", me],
    queryFn: () => apiRequest<OwnProfile | null>("GET", "/staff/profile"),
    gcTime: 0,
  });
  const [draft, set] = useState<OwnProfile>(),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  if (!query.data) return null;
  return (
    <div className="mb-3">
      <Button variant="secondary" onClick={() => set(query.data ?? undefined)}>
        {title}
      </Button>
      {draft && (
        <Modal
          open
          title={title}
          onClose={() => {
            if (!busy) set(undefined);
          }}
        >
          <form
            className="grid gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              lock(true);
              fail("");
              try {
                await apiRequest("PUT", "/staff/profile", draft);
                await query.refetch();
                set(undefined);
              } catch (e) {
                fail(e instanceof Error ? e.message : f("error"));
              } finally {
                lock(false);
              }
            }}
          >
            {(
              [
                "name",
                "surname",
                "position",
                "email",
                "phone",
                "address",
              ] as const
            ).map((k) => (
              <Field key={k} label={t(k)}>
                <input
                  required={k !== "address"}
                  type={k === "email" ? "email" : "text"}
                  className={inputClass}
                  value={draft[k]}
                  onChange={(e) => set({ ...draft, [k]: e.target.value })}
                />
              </Field>
            ))}
            {!employee && (
              <>
                <Field label={t("bio")}>
                  <textarea
                    className={inputClass}
                    value={draft.bio}
                    onChange={(e) => set({ ...draft, bio: e.target.value })}
                  />
                </Field>
                <label>
                  <input
                    type="checkbox"
                    checked={draft.public}
                    onChange={(e) =>
                      set({ ...draft, public: e.target.checked })
                    }
                  />{" "}
                  {t("online")}
                </label>
              </>
            )}
            {error && <Notice>{error}</Notice>}
            {!employee && me && <Credentials vet={Number(me)} />}
            <button
              disabled={busy}
              className="bg-primary text-white rounded-lg p-2"
            >
              {f("save")}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Credentials({ vet }: { vet: number }) {
  const t = useTranslations("teamProfile"),
    f = useTranslations("features");
  const path = "/staff/credentials/" + vet;
  const q = useQuery({
    queryKey: ["credentials", getStoredSession()?.user.id, vet],
    queryFn: () =>
      apiRequest<{ id: number; name: string; visible: boolean }[]>("GET", path),
    gcTime: 0,
  });
  const [error, fail] = useState(""),
    [busy, lock] = useState(false);
  async function action(method: string, id = "", body?: unknown) {
    lock(true);
    fail("");
    try {
      if (method === "GET") return await openDocument(path + id, f("openDocumentError"));
      await apiRequest(method, path + id, body);
      await q.refetch();
    } catch (e) {
      fail(e instanceof Error ? e.message : f("error"));
    } finally {
      lock(false);
    }
  }
  return (
    <fieldset className="space-y-2 text-sm" disabled={busy}>
      <legend className="font-semibold">{t("documents")}</legend>
      <input
        className="block w-full text-sm"
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const data = new FormData();
          data.append("file", file);
          void action("POST", "", data);
        }}
      />
      {q.data?.map((d) => (
        <div key={d.id} className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            className="text-primary break-all"
            onClick={() => void action("GET", "/" + d.id)}
          >
            {d.name}
          </button>
          <label>
            <input
              type="checkbox"
              checked={d.visible}
              onChange={(e) =>
                void action("PUT", "/" + d.id, { visible: e.target.checked })
              }
            />{" "}
            {t("public")}
          </label>
          <ConfirmButton
            confirmLabel={f("confirmDelete")}
            onConfirm={() => void action("DELETE", "/" + d.id)}
          >
            {f("delete")}
          </ConfirmButton>
        </div>
      ))}
      {(q.error || error) && <Notice>{error || q.error?.message}</Notice>}
    </fieldset>
  );
}
