import { readBranch, readBranchId } from "@/lib/hooks/useBranch";
import { getStoredSession, sessionExpiresAt, signOut } from "@/lib/utils/session";

/** Error carrying the backend's status and message. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/** Fired when the API says the clinic admin mode is needed (or ran out). */
export const ADMIN_MODE_EVENT = "vetapp:admin-mode";

/**
 * Calls the Go API through the same-origin proxy (/api/v1/...), with the
 * portal session in an HttpOnly cookie.
 *
 *   apiRequest<Sale[]>("GET", "/shop?date_from=2026-09-01")
 *   apiRequest("POST", "/shop", { name, price })
 */
export async function apiRequest<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  const session = getStoredSession();
  if (session && sessionExpiresAt(session) <= Date.now()) {
    signOut();
    throw new ApiError(401, "Session expired");
  }
  const headers: Record<string, string> = { ...extraHeaders };
  const branch = readBranch();
  const branchId = readBranchId();
  if (branch && branchId) headers["X-Vetapp-Branch-Id"] = branchId;
  if (branch) headers["X-Vetapp-Branch"] = encodeURIComponent(branch);
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body; // browser sets the multipart boundary
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`/api/v1${path}`, { method, headers, body: payload });
  const text = await res.text();
  let data: unknown = undefined;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    let code: string | undefined;
    if (data && typeof data === "object" && "error" in data) msg = String((data as { error: unknown }).error);
    if (data && typeof data === "object" && "code" in data) code = String((data as { code: unknown }).code);
    if (res.status === 403 && code === "admin_mode_required" && typeof window !== "undefined") {
      window.dispatchEvent(new Event(ADMIN_MODE_EVENT));
    }
    else if (typeof data === "string" && data) msg = data;
    if (session && res.status === 401 && msg === "invalid or expired token" && getStoredSession() === session) {
      signOut();
    }
    throw new ApiError(res.status, msg, code);
  }
  return data as T;
}

/** Builds a query string, skipping empty values. */
export function qs(params: Record<string, string | number | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Today's date in Georgia (UTC+4, no DST) as YYYY-MM-DD. */
export function todayGeorgia(): string {
  return new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 10);
}
