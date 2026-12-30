// Re-exports from generated types + frontend-only types.
//
// Generated types come from the Go backend's swagger.json via:
//   npm run generate:types
//
// This file re-exports them as convenience aliases so existing imports
// continue to work. Frontend-only types (not in the API) are defined here.

export type { components } from "./api.generated";

// Convenience aliases for generated schema types.
import type { components } from "./api.generated";
type Schemas = components["schemas"];

export type LoginRequest = Schemas["internal_handlers.LoginRequest"];
export type LoginResponse = Schemas["internal_handlers.LoginResponse"];
export type RegisterRequest = Schemas["internal_handlers.RegisterRequest"];
export type RefreshRequest = Schemas["internal_handlers.RefreshRequest"];
export type UserResponse = Schemas["internal_handlers.UserResponse"];
export type ErrorResponse = Schemas["internal_handlers.ErrorResponse"];
export type MessageResponse = Schemas["internal_handlers.MessageResponse"];

export type PetListItem = Schemas["internal_handlers.PetListItem"];
export type Pet = Schemas["internal_handlers.PetDetail"];
export type PetDetail = Schemas["internal_handlers.PetDetail"];
export type CreatePetRequest = Schemas["internal_handlers.CreatePetRequest"];
export type MedicalRecord = Schemas["internal_handlers.MedicalRecord"];
export type CertificateResponse = Schemas["internal_handlers.CertificateResponse"];

// petNames: the owner's pets (only the matching ones in a search), newest
// first. Added to the Go response after the types were generated.
export type Owner = Omit<Schemas["internal_handlers.OwnerWithPets"], "pets"> & { petNames?: string[] };
export type OwnerWithPets = Schemas["internal_handlers.OwnerWithPets"];

export type ClinicStats = Schemas["internal_handlers.ClinicStats"];

// PaginatedResponse is generic on the frontend side since Go uses interface{} for Data.
export interface PaginatedResponse<T = unknown> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type ProcedureTypeItem = Schemas["internal_handlers.ProcedureTypeItem"];
export type SelectOption = Schemas["internal_handlers.SelectOption"];
export type VaccineOptionsResponse = Schemas["internal_handlers.VaccineOptionsResponse"];
export type EctoOptionsResponse = Schemas["internal_handlers.EctoOptionsResponse"];

export type CreateProcedureRequest = Schemas["internal_handlers.CreateProcedureRequest"];
export type RecordPaymentRequest = Schemas["internal_handlers.RecordPaymentRequest"];
export type PaymentResponse = Schemas["internal_handlers.PaymentResponse"];
export type PriceResponse = Schemas["internal_handlers.PriceResponse"];

// Phase 5 types
export type OTPSendRequest = Schemas["internal_handlers.OTPSendRequest"];
export type OTPSendResponse = Schemas["internal_handlers.OTPSendResponse"];
export type OTPVerifyRequest = Schemas["internal_handlers.OTPVerifyRequest"];
export type OTPVerifyResponse = Schemas["internal_handlers.OTPVerifyResponse"];
export type PasswordResetRequest = Schemas["internal_handlers.PasswordResetRequest"];
// Override generated AdminStats to include company_name added to ClinicPetCount
export type AdminStats = Omit<Schemas["internal_handlers.AdminStats"], "pets_per_clinic"> & {
  pets_per_clinic: (Schemas["internal_handlers.ClinicPetCount"] & { company_name?: string })[];
};
export type PackageResponse = Schemas["internal_handlers.PackageResponse"];
export type CheckoutRequest = Schemas["internal_handlers.CheckoutRequest"];
export type CheckoutResponse = Schemas["internal_handlers.CheckoutResponse"];
export type ReminderResult = Schemas["internal_handlers.ReminderResult"];

/* ─── Frontend-only types (not in swagger) ─── */

export interface ClinicInfo {
  zip: string;
  companyName: string;
  groupId: string;
}

export interface StoredSession {
  expiresAt: number;
  draftKey?: string;
  user: Pick<AuthUser, "id">;
  clinic?: ClinicInfo;
}

export interface AuthUser {
  id: string | number;
  email: string;
  name: string;
}

export interface ProcedureTypeRevenue {
  tp: number;
  tpname: string;
  count: number;
  total: string;
}

export interface DailyClinicStats {
  date: string;
  card: string;
  cash: string;
  total: string;
  procedures: ProcedureTypeRevenue[];
}

export interface DailyTotal {
  date: string;
  total: string;
  count: number;
}

export interface MonthlyClinicStats {
  month: string;
  total: string;
  procedures: ProcedureTypeRevenue[];
  dailyBreakdown: DailyTotal[];
}

export interface MonthlyTotal {
  month: string;
  total: string;
  count: number;
}

export interface YearlyClinicStats {
  year: string;
  total: string;
  procedures: ProcedureTypeRevenue[];
  monthlyBreakdown: MonthlyTotal[];
}

export interface Operation {
  id: string;
  date: string | null;
  type: string;
  description: string;
  vetName: string;
  price: string;
}

// Warehouse
type RawProduct = Schemas["internal_handlers.ProductResponse"];
/** A warehouse product. The purchase price is there only for staff who manage stock. */
export type StockProduct = Required<Omit<RawProduct, "purchasePrice">> & Pick<RawProduct, "purchasePrice">;
export type StockCategory = StockProduct["category"];
/** Where a product is offered. */
export type StockPlace = StockProduct["place"];
export type StockReport = Schemas["internal_handlers.StockReportResponse"];
export type StockHistoryRow = Schemas["internal_handlers.StockHistoryRow"];

// Money
export type ExpenseRow = Required<Schemas["internal_handlers.ExpenseRow"]>;
export type ExpenseCategory = ExpenseRow["category"];
export type FinanceStats = Schemas["internal_handlers.FinanceStats"];

// Reception
type RawQueueItem = Schemas["internal_handlers.QueueItem"];
export type QueueItem = Required<Omit<RawQueueItem, "state">> & { state: "waiting" | "visit" | "done" };
