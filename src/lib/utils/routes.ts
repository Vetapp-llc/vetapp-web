/**
 * Dashboard page URLs. A pet registered at another clinic is opened with
 * the owner's personal ID as proof (the same one the search found it by).
 */
export function petHref(petId: string | number, ownerProof?: string): string {
  const q = ownerProof ? `?owner=${encodeURIComponent(ownerProof)}` : "";
  return `/dashboard/pets/${encodeURIComponent(String(petId))}${q}`;
}

export function visitHref(petId: string | number, ownerProof?: string, tp?: number): string {
  const q = new URLSearchParams();
  if (ownerProof) q.set("owner", ownerProof);
  if (tp) q.set("tp", String(tp));
  return `/dashboard/pets/${encodeURIComponent(String(petId))}/visit${q.size ? "?" + q : ""}`;
}

export function ownerHref(personalId: string): string {
  return `/dashboard/owners/${encodeURIComponent(personalId)}`;
}

/** Years, months and days from a YYYY-MM-DD birth date to today. */
export function ageParts(birth: string | null | undefined, now = new Date()): { y: number; m: number; d: number } | null {
  const m = birth?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const b = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(b.getTime()) || b > now) return null;
  let y = now.getFullYear() - b.getFullYear();
  let mo = now.getMonth() - b.getMonth();
  let d = now.getDate() - b.getDate();
  if (d < 0) {
    mo -= 1;
    d += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  }
  if (mo < 0) {
    y -= 1;
    mo += 12;
  }
  return { y, m: mo, d };
}
