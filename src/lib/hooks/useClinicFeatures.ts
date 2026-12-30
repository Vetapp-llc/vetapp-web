import {useCallback} from "react";
import {getStoredSession} from "@/lib/utils/session";
import {useBranch,branchCatalog} from "./useBranch";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { apiRequest, qs } from "@/lib/api/request";
import type { ExpenseRow, FinanceStats, PaginatedResponse, StockHistoryRow, StockProduct, StockReport } from "@/lib/types/api";

// Hooks for the clinic features added for PHP parity. Shapes mirror the
// Go handlers' JSON; column names are the legacy `vaccination` columns.

/** A priced item on a visit: from the price list (id) or the warehouse (productId, id 0). */
export interface VisitLine { productId?:number; id:number; name:string; quantity:string; unitPrice:string; unit:string; excluded:boolean }
export interface ProcedureRow {
  visitKey?: string;
  visitStart?: string; visitEnd?: string; jointVet?: string;
  lines?: VisitLine[];
  id: number;
  uuid: string;
  date: string;
  date2: string;
  tp: number;
  tpname: string;
  vac: string; vacn: string; ser: string; deh: string;
  vac1: string; vac2: string; vac3: string; vac4: string; vac5: string; vac6: string; vac7: string; vac8: string; vac9: string;
  test1: string; test2: string; test3: string; test4: string; test5: string; test6: string; test7: string; test8: string;
  address: string; sax: string;
  sk: string;
  phone: string; // "1" = paid
  company: string; // payment method label
  price: string;
  vetname: string;
  anam: string; diagn: string; nout: string; koment: string; coment: string; dani: string;
  name: string; // edit log
  pname: string; // pet name
  owner: string; // owner personal ID
  ownern: string; // owner name
  /** App-only details (vaccination, dehelminization, ectoparasites). */
  expiry?: string; quantity?: string; unit?: string;
  /** The visit's own notes; the owner sees the research only when it is open. */
  research?: string; researchOpen?: boolean; temperature?: string; weight?: string;
  /** Warehouse products the record took, as they were then. */
  used?: { productId: number; source: string; name: string; manufacturer: string; quantity: number; unit: string; expiry: string; serial: string }[];
}

export interface StaffMember { branchIds?:Record<string,number>; permissions?: Record<string, boolean>; employee?: boolean; activeBranch?:string; blockedBranches?:string[]; branches?:string[]; id: number; first_name: string; last_name: string; email: string; phone: string; status: string; role?: "owner" | "admin" }
export type PriceItem = import("@/lib/types/api").PriceResponse;
export interface Sale {
  id: number; name: string; price: string; date: string; method: string; comment: string;
  /** Set on sales made from stock. */
  productId?: number; quantity?: number;
}
export type Product = StockProduct;
export interface SalesTotals { card: string; cash: string; total: string }
export interface Appointment {
  duration?:number;
  branch?:string;
  id: number; uuid: string; date: string; booked_on: string; time: string; vetname: string;
  pname: string; owner: string; ownern: string; tpname: string; price: string; koment: string;
}
export interface Slot { time: string; available: boolean }
export interface Allergy { id: number; uuid: string; name: string; comment: string; date: string; mine: boolean }
export interface ProcedureFile { id: number; fileName: string; contentType: string; sizeBytes: number; createdAt: string }
export interface Member {
  id: number; group_id: number; first_name: string; personal_id: string; email: string; phone: string;
  zip: string; company_name: string; status: string; created?: string; last_login?: string; pet_count: number;
}
export interface Transaction { id: number; pet_id: number; pet_name: string; price: string; currency: string; status: string; provider: string; order_id: string; created_at?: string }
export interface Certificate {
  pet: { id: number; name: string; pet: string; sex: string; variety: string; color: string; date: string; chip: string; chipd: string; cast: string; castdate: string };
  owner: { name: string; personal_id: string; phone: string; address: string };
  rabies: CertTreatment | null;
  complex: CertTreatment | null;
  dehelminization: CertTreatment | null;
  ectoparasite: CertTreatment | null;
}
/** A certificate treatment line: only the fields the certificate prints. */
export interface CertTreatment {
  date: string; date2: string; vac: string; vacn: string; ser: string; deh: string;
  vac1: string; vac2: string; vac3: string; vac4: string; vac5: string; vac6: string; vac7: string;
}
export interface SmsPreview { date: string; kinds: Record<string, number>; sent_today: Record<string, number>; texts: Record<string, string> }

const GET = <T,>(path: string) => apiRequest<T>("GET", path);

/* ─── Pet records ─── */

/** One page of this clinic's records for the pet, newest first. */
export function usePetProcedures(petId: string | null, page = 1, tp?: number | "lab") {
  return useQuery<PaginatedResponse<ProcedureRow>>({
    queryKey: ["pet-procedures", petId, "page", page, tp],
    queryFn: () => GET(`/procedures${qs({ pet_id: petId, page, ...(tp === "lab" ? { category: tp } : { tp }), pageSize: 50 })}`),
    enabled: !!petId,
    placeholderData: keepPreviousData,
  });
}

/** Every procedure the clinic recorded on one day (the home page's day list). */
export function useDayProcedures(date: string) {
  return useQuery<PaginatedResponse<ProcedureRow>>({
    queryKey: ["day-procedures", date],
    queryFn: () => GET(`/procedures${qs({ date_from: date, date_to: date, pageSize: 200 })}`),
  });
}

export function useUnpaidProcedures(petId: string | null) {
  return useQuery<PaginatedResponse<ProcedureRow>>({
    queryKey: ["pet-procedures", petId, "unpaid"],
    queryFn: () => GET(`/procedures${qs({ pet_id: petId, unpaid: 1, pageSize: 200 })}`),
    enabled: !!petId,
  });
}

/** What an owner still owes this clinic, over all their pets. */
export function useOwnerUnpaid(personalId: string) {
  return useQuery<PaginatedResponse<ProcedureRow>>({
    queryKey: ["owner-unpaid", personalId],
    queryFn: () => GET(`/procedures${qs({ owner: personalId, unpaid: 1, pageSize: 200 })}`),
    enabled: !!personalId,
    staleTime: 0,
  });
}

/** Invalidate everything that shows a pet's records or the clinic's takings. */
export function useInvalidatePet() {
  const qc = useQueryClient();
  return (petId: string) => {
    qc.invalidateQueries({ queryKey: ["pet-procedures", petId] });
    qc.invalidateQueries({ queryKey: ["clinic-pet", petId] });
    qc.invalidateQueries({ queryKey: ["pet-files",petId] });
    qc.invalidateQueries({queryKey:["shop-products"]});
    for (const key of ["owner-unpaid", "clinic-pets", "clinic-owner", "day-procedures", "visit-queue"]) qc.invalidateQueries({ queryKey: [key] });
    qc.invalidateQueries({ queryKey: ["clinic-daily-stats"] });
  };
}

export function useCertificate(petId: string | null, ownerProof?: string) {
  return useQuery<Certificate>({
    queryKey: ["certificate", petId],
    queryFn: () => GET(`/pets/${petId}/certificate${qs({ owner_id: ownerProof })}`),
    enabled: !!petId,
  });
}

export function useAllergies(petId: string | null, ownerProof?: string) {
  return useQuery<Allergy[]>({
    queryKey: ["allergies", petId],
    queryFn: () => GET(`/allergies${qs({ pet_id: petId, owner_id: ownerProof })}`),
    enabled: !!petId,
  });
}

interface PetFile { id: number; procedureId: number; fileName: string; date: string; tpname: string }

export function usePetFiles(petId: string, page: number) {
  return useQuery<PaginatedResponse<PetFile>>({
    queryKey: ["pet-files", petId, page],
    queryFn: () => GET(`/pets/${petId}/files${qs({ page, pageSize: 30 })}`),
    staleTime: 0,
  });
}

export function useProcedureFiles(petId: string, procId: number | null) {
  return useQuery<ProcedureFile[]>({
    queryKey: ["procedure-files", petId, procId],
    queryFn: () => GET(`/pets/${petId}/procedures/${procId}/files`),
    enabled: !!procId,
  });
}

/* ─── Clinic lists ─── */

export function useStaff(includeEmployees=false) {
  return useQuery<StaffMember[]>({ queryKey: ["clinic-staff"], queryFn: () => GET("/staff"),select: rows=>includeEmployees?rows:rows.filter(row=>!row.employee) });
}

export function usePermissions(){
 const session=getStoredSession();
 const {data}=useStaff(true);
 const current=data?.find(row=>row.id===Number(session?.user.id));
 const full=session?.clinic?.groupId==="4";
 const can=(permission:string)=>full||current?.permissions?.[permission]===true;
 return {bookings:can("bookings"),procedures:can("procedures"),payments:can("payments"),expenses:can("expenses"),sales:can("sales"),stock:can("stock"),employee:session?.clinic?.groupId==="5"};
}

export function usePrices(all=false) {
  const branch=useBranch();
  return useQuery<PriceItem[]>({ queryKey: ["clinic-prices"], select: rows=>branchCatalog(all?"":branch,rows), queryFn: () => GET("/prices") });
}

export function useSales(from: string, to: string, page: number, enabled = true) {
  return useQuery<PaginatedResponse<Sale> & { totals: SalesTotals }>({
    queryKey: ["shop", from, to, page],
    enabled,
    queryFn: () => GET(`/shop${qs({ date_from: from, date_to: to, page, pageSize: 50 })}`),
    placeholderData: keepPreviousData,
  });
}

/** The warehouse: all of it, or what it offers in the shop or in procedures. */
export function useProducts(place?: "shop" | "procedures") {
  const branch=useBranch();
  return useQuery<Product[]>({
    queryKey: ["shop-products", branch],
    queryFn: () => GET("/shop/products"),
    select: useCallback((rows: Product[]) => (place ? rows.filter((p) => p.place === "both" || p.place === place) : rows), [place]),
  });
}

/** Expenses that fall in a period; monthly ones in each of its months. */
export function useExpenses(from: string, to: string) {
  const branch=useBranch();
  return useQuery<ExpenseRow[]>({
    queryKey: ["expenses", branch, from, to],
    queryFn: () => GET(`/expenses${qs({ from, to })}`),
    placeholderData: keepPreviousData,
  });
}

/** Income, expenses and profit of a period. Always read again: every sale changes it. */
export function useFinance(from: string, to: string) {
  const branch=useBranch();
  return useQuery<FinanceStats>({
    queryKey: ["clinic-finance", branch, from, to],
    queryFn: () => GET(`/stats/clinic/finance${qs({ from, to })}`),
    enabled: !!from && !!to && from <= to,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
}

export function useStockReport(from: string, to: string, reason = "") {
  const branch=useBranch();
  return useQuery<StockReport>({
    queryKey: ["shop-products", branch, "report", from, to, reason],
    queryFn: () => GET(`/shop/products/report${qs({ from, to, reason: reason || undefined })}`),
    enabled: !!from && !!to && from <= to,
    placeholderData: keepPreviousData,
  });
}

export function useProductHistory(id: number) {
  return useQuery<StockHistoryRow[]>({ queryKey: ["shop-products", "history", id], queryFn: () => GET(`/shop/products/${id}/history`), staleTime: 0 });
}

/** A patient at the clinic: waiting, with a vet, or done. */
export type QueueItem = import("@/lib/types/api").QueueItem;

/** The day's patients at the clinic, kept fresh while shown. */
export function useVisitQueue(date: string, enabled = true) {
  const branch=useBranch();
  return useQuery<QueueItem[]>({
    queryKey: ["visit-queue", date, branch],
    queryFn: () => GET(`/visits/queue${qs({ date })}`),
    enabled,
    staleTime: 0,
    refetchInterval: 15000,
  });
}

export function useAppointments(from: string, to: string, petId?: string) {
  const branch=useBranch();
  return useQuery<PaginatedResponse<Appointment>>({
    queryKey: ["appointments", from, to, petId ?? "",branch],
    queryFn: () => GET(`/appointments${qs({ date_from: from, date_to: to, pet_id: petId, branch, pageSize: 200 })}`),
  });
}

/** Free and taken times for one vet and day. Always re-read when shown: a
 * cached list offered a slot that had just been booked. */
export function useSlots(date: string, vetId: string, branch="", duration=30, except?:number) {
  return useQuery<Slot[]>({
    queryKey: ["slots", date, vetId, branch, duration,except],
    queryFn: () => GET(`/appointments/slots${qs({ date, vet_id: vetId, branch, duration,except })}`),
    enabled: !!date,
    staleTime: 0,
    refetchOnMount: "always",
  });
}

export function usePromo(page: number, search: string) {
  return useQuery<PaginatedResponse<Member>>({
    queryKey: ["promo", page, search],
    queryFn: () => GET(`/promo${qs({ page, search, pageSize: 50 })}`),
    placeholderData: keepPreviousData,
  });
}

/* ─── Admin ─── */

export function useMembers(group: number, page: number, search: string) {
  return useQuery<PaginatedResponse<Member>>({
    queryKey: ["admin-members", group, page, search],
    queryFn: () => GET(`/admin/members${qs({ group, page, search, pageSize: 50 })}`),
    placeholderData: keepPreviousData,
  });
}

export function useTransactions(page: number) {
  return useQuery<PaginatedResponse<Transaction>>({
    queryKey: ["admin-transactions", page],
    queryFn: () => GET(`/admin/transactions${qs({ page, pageSize: 50 })}`),
    placeholderData: keepPreviousData,
  });
}

export function useSmsPreview() {
  return useQuery<SmsPreview>({ queryKey: ["sms-preview"], queryFn: () => GET("/notifications/sms/reminders") });
}

/* ─── Generic mutation ─── */

/** A mutation that calls the API and then invalidates the given query keys. */
export function useApiMutation<TBody = unknown, TRes = unknown>(
  method: "POST" | "PUT" | "DELETE",
  path: (body: TBody) => string,
  invalidate: unknown[][],
  bodyOf: (body: TBody) => unknown = (b) => b,
) {
  const qc = useQueryClient();
  return useMutation<TRes, Error, TBody>({
    mutationFn: (body) => apiRequest<TRes>(method, path(body), method === "DELETE" ? undefined : bodyOf(body)),
    onSuccess: () => invalidate.forEach((key) => qc.invalidateQueries({ queryKey: key })),
  });
}
