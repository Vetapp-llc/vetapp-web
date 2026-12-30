"use client";
import { StockPicker, useQuantityText } from "./StockPicker";
import { CATEGORY_BY_TP, parseQuantity, presetDose, productByName, productName, productValues, quantityProblem, stockErrorText, withoutProduct } from "@/lib/utils/stock";
import { drugColumns } from "@/lib/utils/drugColumns";
import type { StockProduct } from "@/lib/types/api";
import {useProducts} from "@/lib/hooks/useClinicFeatures";
import { presetQuantity, quantityPrice } from "@/lib/utils/visitQuantity";

import { usePermissions } from "@/lib/hooks/useClinicFeatures";

import {DoseHint,VisitItems,matchesSpecies,lineTotal,savedForm,validLine,type FormLine} from "./VisitItems";
import { SearchAdd, type SearchItem } from "./SearchAdd";
import { LockButton, NO_VITALS, VitalsFields, doseWeight, vitalsIssue, type Vitals } from "./VisitExtras";
import { DiagnosisPicker, NOTE_COLUMNS, NoteHeading, useTemplates } from "./views/TemplatesView";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import {
  useProcedureForms,
  useClinicPrices,
  useClinicStaff,
  type FormField,
  type ProcedureForm,
} from "@/lib/hooks/useProcedureData";
import {readBranch} from "@/lib/hooks/useBranch";
import { DRAFT_STORAGE_PREFIX, getStoredSession } from "@/lib/utils/session";
import { apiRequest, todayGeorgia } from "@/lib/api/request";
import { localizeProcedureType, speciesEmoji, speciesKey } from "@/lib/utils/localize";
import { FiscalCheckout, useRegister } from "./FiscalCheckout";
import { DiscountPayment, EMPTY_SPLIT, paymentFields, type PayMethod, type Split } from "./DiscountPayment";
import { PrintableDocument } from "@/components/ui/printable-document";
import type { PriceResponse } from "@/lib/types/api";
import { ProcedureFieldInputs, detailIssue, missingFields as missingFor, withDependents } from "./ProcedureFieldInputs";

/* ─── Types ─── */

interface ProcedureEntry {
  unitRate?: string;
  /** The warehouse product given; saving takes it off the stock. */
  productId?: number;
  /** Units per kilogram: the amount follows the weight until it is typed. */
  dose?: string;
  /** The price was typed or came from a chosen price-list item: a product does not replace it. */
  priceSet?: boolean;
  clientId: string;
  tp: number;
  tpname: string;
  price: string;
  /** Form values keyed by vaccination column (see backend procedure_forms.go). */
  values: Record<string, string>;
  /** Set once the procedure is saved, so a retry never saves it twice. */
  serverId?: number;
  error?: string;
}

interface VisitData {
  visitStart?: string; visitEnd?: string; jointVet?: string;
  /** Stable per visit; the payment's idempotency key, kept in the draft. */
  visitKey: string;
  lines?: FormLine[];
  savedLines?: FormLine[];
  vitals?: Vitals;
  petId: string;
  petName: string;
  ownerPersonalId: string;
  ownerName: string;
  ownerPhone: string;
  date: string;
  anam: string;
  diagn: string;
  /** Prescription and recommendations: the owner sees them. */
  dani: string;
  research: string;
  researchOpen: boolean;
  vetId: string;
  procedures: ProcedureEntry[];
}

type Step = "build" | "pay" | "receipt";

interface ReceiptData {
  petName: string;
  ownerName: string;
  date: string;
  clinicName: string;
  procedures: { name: string; price: number }[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  total: number;
  method: PayMethod;
  split?: { cash: number; card: number } | null;
}

/* ─── Helpers ─── */

function genId(): string {
  return crypto.randomUUID();
}

function matchPrice(typeName: string, priceList: PriceResponse[]): string {
  const lower = typeName.toLowerCase();
  const parenMatch = typeName.match(/^(.+?)\s*\((.+?)\)\s*$/);
  const geoName = parenMatch ? parenMatch[1].trim().toLowerCase() : lower;
  const engName = parenMatch ? parenMatch[2].trim().toLowerCase() : "";
  for (const p of priceList) {
    const pLower = p.name.toLowerCase();
    // Only whole-number prices can prefill: the list also holds ranges ("15/125").
    if (!/^\d+(\.\d{1,2})?$/.test(p.price.trim())) continue;
    if (pLower === lower || pLower === geoName) return p.price.trim();
    if (engName && pLower === engName) return p.price.trim();
  }
  return "";
}

function parsePrice(v: string): number {
  const n = parseFloat(v);
  return isNaN(n) ? 0 : Math.max(0, n);
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Amount as the backend accepts it: a number with at most two decimals. */
function money(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

const PRICE_RE = /^\d{1,9}(\.\d{1,2})?$/;

/**
 * A procedure needs a price the vet typed or the price list filled in.
 * An empty field used to be saved as 0 — with a 0 ₾ payment — and clinics
 * without a price list (most of them on the old site) got exactly that.
 * A free procedure is entered as 0 on purpose.
 */
function priceProblem(price: string): "missing" | "invalid" | null {
  const v = price.trim();
  if (v === "") return "missing";
  return PRICE_RE.test(v) ? null : "invalid";
}

/**
 * The visit's shared notes: entered once at the top and saved on every
 * procedure of the visit, so the procedure cards leave them out.
 */
const VISIT_NOTE_COLUMNS = ["anam", "diagn", "koment", "dani"];
const CARD_SKIP = ["price", ...VISIT_NOTE_COLUMNS];

/** Fields the vet must still fill before the visit can be paid. */
function missingFields(proc: ProcedureEntry, form: ProcedureForm | undefined): FormField[] {
  return missingFor(proc.values, form, CARD_SKIP);
}

function buildProcBody(proc: ProcedureEntry, visit: VisitData): Record<string, unknown> {
  const body: Record<string, unknown> = {
    uuid: visit.petId,
    visitKey: visit.visitKey,
    visitStart: visit.visitStart, visitEnd: visit.visitEnd, jointVet: visit.jointVet,
    lines: proc === visit.procedures[0] && visit.lines ? savedForm(visit.lines) : undefined,
    // Proof of the owner lookup: lets a clinic treat a pet registered elsewhere.
    owner: visit.ownerPersonalId || undefined,
    tp: proc.tp,
    tpname: proc.tpname,
    date: visit.date,
    price: proc.price.trim(),
    vetname: visit.vetId || undefined,
  };
  for (const [col, val] of Object.entries(proc.values)) {
    if (!CARD_SKIP.includes(col) && val.trim()) body[col] = val.trim();
  }
  // The visit's notes go on every procedure of the visit.
  if (visit.anam.trim()) body.anam = visit.anam.trim();
  if (visit.diagn.trim()) body.diagn = visit.diagn.trim();
  if (proc.productId) body.productId = proc.productId;
  if (visit.dani.trim()) body.dani = visit.dani.trim();
  if (visit.research.trim()) Object.assign(body, { research: visit.research.trim(), researchOpen: visit.researchOpen });
  if (visit.vitals?.weight.trim()) body.weight = visit.vitals.weight.trim();
  if (visit.vitals?.temperature.trim()) body.temperature = visit.vitals.temperature.trim();
  return body;
}

// Keep plaintext in memory and let the current tab recover a draft after
// reload. The authenticated portal session supplies the encryption key.
const DRAFT_TTL = 30 * 60 * 1000;
const drafts = new Map<string, { data: VisitData; expiry: ReturnType<typeof setTimeout> }>();
const draftScope = (petId: string) => {
  const session = getStoredSession();
  return session ? JSON.stringify([session.user.id, session.clinic?.zip, petId]) : null;
};

function importDraftKey(encoded: string) {
  return crypto.subtle.importKey(
    "raw", Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0)),
    "AES-GCM", false, ["encrypt", "decrypt"],
  );
}

function draftStorageKey(id:string){
 const branch=readBranch();
 return DRAFT_STORAGE_PREFIX+id+(branch?":"+encodeURIComponent(branch):"");
}
async function saveDraft(data: VisitData) {
  const scope = draftScope(data.petId);
  const session = getStoredSession();
  if (!scope) return;
  const previous = drafts.get(scope);
  if (previous) clearTimeout(previous.expiry);
  const expiry = setTimeout(() => drafts.delete(scope), DRAFT_TTL);
  const next = { data, expiry };
  drafts.set(scope, next);
  if (!session?.draftKey) return;

  try {
    const key = await importDraftKey(session.draftKey);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoder = new TextEncoder();
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(scope) },
      key, encoder.encode(JSON.stringify({ data, expiresAt: Date.now() + DRAFT_TTL })),
    );
    if (getStoredSession() !== session || drafts.get(scope) !== next) return;
    const encoded = btoa(Array.from(new Uint8Array(ciphertext), (byte) => String.fromCharCode(byte)).join(""));
    sessionStorage.setItem(draftStorageKey(data.petId), JSON.stringify({ iv: Array.from(iv), encoded }));
  } catch {
    // The in-memory draft is still available.
  }
}

async function loadDraft(petId: string): Promise<VisitData | null> {
  const scope = draftScope(petId);
  const session = getStoredSession();
  if (!scope) return null;
  const current = drafts.get(scope);
  if (current) return current.data;
  if (!session?.draftKey) return null;

  try {
    const raw = sessionStorage.getItem(draftStorageKey(petId));
    if (!raw) return null;
    const { iv, encoded } = JSON.parse(raw);
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Uint8Array.from(iv), additionalData: new TextEncoder().encode(scope) },
      await importDraftKey(session.draftKey),
      Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0)),
    );
    if (getStoredSession() !== session) return null;
    const draft = JSON.parse(new TextDecoder().decode(plaintext));
    if (draft.expiresAt > Date.now() && draft.data.petId === petId && Array.isArray(draft.data.procedures)) {
      return draft.data;
    }
  } catch {
    // Another session or invalid clipboard/storage data cannot restore it.
  }
  return null;
}

function clearDraft(petId: string) {
  const scope = draftScope(petId);
  if (!scope) return;
  const draft = drafts.get(scope);
  if (draft) clearTimeout(draft.expiry);
  drafts.delete(scope);
  try {
    sessionStorage.removeItem(draftStorageKey(petId));
  } catch {
    // Storage may be disabled on a shared workstation.
  }
}

/* ─── Main component ─── */

interface VisitBuilderProps {
  weight?: string;
  initialType?: number;
  petId: string;
  petName: string;
  species: string;
  ownerPersonalId: string;
  ownerName: string;
  ownerPhone: string;
  /** The clinic's standing discount for this owner (owner card), in %. */
  defaultDiscount?: number;
  onClose: () => void;
  onSuccess: () => void;
}

export function VisitBuilder({
  weight,
  initialType,
  petId, petName, species, ownerPersonalId, ownerName, ownerPhone, defaultDiscount = 0, onClose, onSuccess,
}: VisitBuilderProps) {
  const t = useTranslations("visit");
  const tf = useTranslations("fiscal");
  const page = useTranslations("pages");
  const canCollect = usePermissions().payments;
  const ts = useTranslations("stock");
  const tc = useTranslations("catalog");
  const register = useRegister(petId);
  const fiscal = register.data?.enabled;
  const currency = fiscal ? "₽" : "₾";
  const { amount } = useQuantityText();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const { data: stock } = useProducts("procedures");

  const { data: forms, isLoading: formsLoading } = useProcedureForms(speciesKey(species));
  const { data: catalog, isLoading: pricesLoading } = useClinicPrices();
  const prices = useMemo(()=>catalog?.filter(p=>matchesSpecies(p,speciesKey(species))),[catalog,species]);
  const { data: staffList } = useClinicStaff();

  const formByTp = useMemo(() => {
    const m = new Map<number, ProcedureForm>();
    for (const f of forms ?? []) m.set(f.tp, f);
    return m;
  }, [forms]);

  const [visitData, setVisitData] = useState<VisitData>({
    visitKey: genId(),
    petId, petName, ownerPersonalId, ownerName, ownerPhone,
    date: todayGeorgia(), anam: "", diagn: "", dani: "", research: "", researchOpen: false, vetId: "",
    procedures: [],
  });

  const [step, setStep] = useState<Step>("build");
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [discountPercent, setDiscountPercent] = useState(defaultDiscount);
  const [paymentMethod, setPaymentMethod] = useState<PayMethod>("cash");
  const [split, setSplit] = useState<Split>(EMPTY_SPLIT);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [undoItem, setUndoItem] = useState<{ proc: ProcedureEntry; timer: ReturnType<typeof setTimeout> } | null>(null);
  const [draftAvailable, setDraftAvailable] = useState(false);



  useEffect(() => {
    let active = true;
    void loadDraft(petId).then((draft) => {
      if (active && draft && draft.procedures.length > 0) setDraftAvailable(true);
    });
    return () => { active = false; };
  }, [petId]);

  // Back-fill prices once the price list arrives.
  useEffect(() => {
    if (!prices || prices.length === 0) return;
    setVisitData((prev) => {
      let changed = false;
      const procedures = prev.procedures.map((proc) => {
        if (proc.unitRate || proc.price || proc.serverId) return proc;
        const matched = matchPrice(proc.tpname, prices);
        if (!matched) return proc;
        changed = true;
        return { ...proc, price: matched };
      });
      return changed ? { ...prev, procedures } : prev;
    });
  }, [prices]);

  // Autosave the draft until the visit is paid (see saveDraft).
  const saveTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    // Never overwrite a saved draft the vet has not answered yet, and never
    // save an empty visit — opening the form would otherwise replace a
    // half-paid draft (and its saved ids) with nothing after a second.
    if (step === "receipt" || draftAvailable || visitData.procedures.length === 0) return;
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => saveDraft(visitData), 1000);
    return () => clearTimeout(saveTimerRef.current);
  }, [visitData, step, draftAvailable]);

  const weightOf = useCallback((v: VisitData) => doseWeight(v.vitals ?? NO_VITALS, weight), [weight]);

  const restoreDraft = useCallback(async () => {
    const draft = await loadDraft(petId);
    if (draft) {
      // A draft of the previous version: the vets' private note becomes the
      // locked research note, each procedure's prescription the visit's.
      const old = draft as VisitData & { koment?: string };
      const prescriptions = [...new Set(draft.procedures.map((p) => p.values.dani?.trim()).filter(Boolean))].join("\n");
      const kg = weightOf(draft);
      setVisitData({ ...draft, dani: draft.dani ?? prescriptions, research: draft.research ?? old.koment ?? "", researchOpen: !!draft.researchOpen,
        procedures: draft.procedures.map((p) => dosed(p, kg)), lines: draft.lines?.map((x) => dosedLine(x, kg)), savedLines:draft.savedLines??(draft.procedures[0]?.serverId?draft.lines??[]:undefined), visitKey: draft.visitKey || genId() });
      setStep("build");
    }
    setDraftAvailable(false);
  }, [petId, weightOf]);

  const discardDraft = useCallback(() => {
    clearDraft(petId);
    setDraftAvailable(false);
  }, [petId]);

  // A procedure is added once per visit, collapsed: the vet opens a card
  // only to fill in its details.
  const addProcedure = useCallback((form: ProcedureForm, expand = false) => {
    const proc: ProcedureEntry = {
      clientId: genId(), tp: form.tp, tpname: form.name,
      price: matchPrice(form.name, prices ?? []), values: {},
    };
    setVisitData((prev) => (
      prev.procedures.some((p) => p.tp === form.tp) ? prev : { ...prev, procedures: [...prev.procedures, proc] }
    ));
    if (expand) setExpandedCardId(proc.clientId);
  }, [prices]);

  const initialized = useRef(false);
  useEffect(() => {
    const form = initialType && formByTp.get(initialType);
    if (!form || initialized.current) return;
    initialized.current = true;
    addProcedure(form, true);
  }, [initialType, formByTp, addProcedure]);

  /** Adds template text under what is already written. */
  const addNote = (column: (typeof NOTE_COLUMNS)[number], text: string) => setVisitData((p) => ({
    ...p, [column]: [p[column], text].filter(Boolean).join("\n"),
    // A template may bring a note meant for the clinic only.
    ...(column === "research" && text.trim() ? { researchOpen: false } : {}),
  }));

  const updateProcedure = useCallback((clientId: string, patch: Partial<ProcedureEntry>) => {
    setVisitData((prev) => ({
      ...prev,
      procedures: prev.procedures.map((p) => (p.clientId === clientId ? { ...p, ...patch } : p)),
    }));
  }, []);

  const setValue = useCallback((clientId: string, column: string, value: string) => {
    setVisitData((prev) => ({
      ...prev,
      procedures: prev.procedures.map((p) =>
        p.clientId === clientId
          ? followName(formByTp.get(p.tp), p, { ...p, ...(column === "quantity" ? { dose: undefined } : {}), ...(p.unitRate && column==="quantity"?{price:quantityPrice(p.unitRate,value)}:p.unitRate && ["unit","vac","deh","vac1","vac2","vac3","vac4","vac5","vac6","vac7","vac8","vac9"].includes(column)?{unitRate:undefined,price:"",priceSet:false}:{}), values: withDependents(formByTp.get(p.tp), { ...p.values, [column]: value }, column) }, stock, weightOf(prev))
          : p,
      ),
    }));
  }, [formByTp, stock, weightOf]);

  const setProduct = useCallback((clientId: string, product: StockProduct | null) => {
    setVisitData((prev) => ({
      ...prev,
      procedures: prev.procedures.map((p) => {
        if (p.clientId !== clientId) return p;
        const form = formByTp.get(p.tp);
        if (product) return withProduct(form, p, product, weightOf(prev));
        return { ...p, productId: undefined, dose: undefined, values: withoutProduct(form, p.values), ...(p.unitRate ? { unitRate: undefined, price: "", priceSet: false } : {}) };
      }),
    }));
  }, [formByTp, weightOf]);

  // A new weight works out every dose again that nobody typed over. Without
  // a usable weight the amount is left empty: an old one would be wrong.
  const setVitals = (vitals: Vitals) => setVisitData((prev) => {
    const next = { ...prev, vitals };
    const kg = weightOf(next);
    return {
      ...next,
      lines: prev.lines?.map((x) => dosedLine(x, kg)),
      procedures: prev.procedures.map((p) => dosed(p, kg)),
    };
  });

  const removeProcedure = useCallback((clientId: string) => {
    const proc = visitData.procedures.find((p) => p.clientId === clientId);
    if (!proc || proc.serverId) return;
    if (undoItem) clearTimeout(undoItem.timer);
    setVisitData((prev) => ({ ...prev, procedures: prev.procedures.filter((p) => p.clientId !== clientId) }));
    const timer = setTimeout(() => setUndoItem(null), 5000);
    setUndoItem({ proc, timer });
  }, [visitData.procedures, undoItem]);

  const undoRemove = useCallback(() => {
    if (!undoItem) return;
    clearTimeout(undoItem.timer);
    setVisitData((prev) => ({ ...prev, procedures: [...prev.procedures, dosed(undoItem.proc, weightOf(prev))] }));
    setUndoItem(null);
  }, [undoItem, weightOf]);

  const lines = visitData.lines ?? [];
  const lineSum = round2(lines.reduce((sum,x)=>sum+lineTotal(x),0));
  const kg = weightOf(visitData);
  const addItems = (items: PriceResponse[]) => {
    const goods = items.filter(x=>["drug","supply"].includes(x.catalog?.category??""));
    const additions = items.filter(x=>!goods.includes(x)).map(x=>{
      const m=x.catalog;
      const tp=({vaccine:1,deworm:12,ecto:11,lab:116} as Record<string,number>)[m?.category??""]??107;
      const values:Record<string,string>=tp===107||tp===116?{vac:x.name}:{ser:m?.serial??"",expiry:m?.expiry??"",unit:m?.unit??""};
      if ([1,11,12].includes(tp)) {
        const product = m?.product || x.name;
        if (speciesKey(species) === "other") values.vac = product;
        else if (tp === 1) {
          const types = formByTp.get(tp)?.fields.find(f => f.column === "vac")?.options;
          values.vac = types?.includes(m?.subtype || "") ? m?.subtype || "" : "";
          values.vacn = product;
        } else {
          values[tp === 12 ? "deh" : "vac1"] = "სხვა";
          values.vac = product;
        }
      }
      const named = [1,11,12].includes(tp) ? productByName(stock, m?.product || x.name, m?.unit, CATEGORY_BY_TP[tp]) : undefined;
      const given = [1,11,12].includes(tp) ? presetDose(m, named, kg) : undefined;
      if (named) Object.assign(values, productValues(formByTp.get(tp), named, values));
      if (given) values.quantity = given.quantity;
      return {clientId:genId(),tp,dose:given?.dose,productId:named?.id,priceSet:true,tpname:formByTp.get(tp)?.name??x.name,unitRate:(tp===11||tp===12)&&m?.unit&&PRICE_RE.test(x.price)?x.price:undefined,price:(tp===11||tp===12)&&m?.unit?quantityPrice(x.price,values.quantity??""):x.price,values};
    });
    const extra:FormLine[]=goods.map(x=>({id:x.id,name:x.name,quantity:x.catalog?.perKg?presetQuantity(x.catalog.perKg,kg):x.catalog?.quantity||"1",unitPrice:x.price,unit:x.catalog?.unit||"",excluded:false,dose:x.catalog?.perKg||undefined}));
    setVisitData(p=>({...p,procedures:[...p.procedures,...additions],lines:[...p.lines??[],...extra]}));
    if(additions.length)setExpandedCardId(additions[0].clientId);
  };
  // Another of the same product adds to its line. A line whose product has
  // changed in the warehouse since is brought up to date instead, unless it
  // is already saved: that one keeps its price and the new units get their own.
  const addProduct = (p: StockProduct) => setVisitData((v) => {
    const dose = p.perKg ? String(p.perKg) : undefined;
    const current = (x: FormLine) => x.name === p.name && x.unit === p.unit && Number(x.unitPrice) === Number(p.unitPrice);
    const stale = (x: FormLine) => x.productId === p.id && !current(x) && !v.savedLines?.some((s) => s.productId === p.id && s.name === x.name && s.unitPrice === x.unitPrice);
    if (v.lines?.some(stale)) return { ...v, lines: v.lines.map((x) => (stale(x) ? { ...x, name: p.name, unit: p.unit, unitPrice: p.unitPrice } : x)) };
    const at = v.lines?.findIndex((x) => x.productId === p.id && !x.excluded && current(x)) ?? -1;
    // A dose by weight is given once: picking it again adds nothing.
    const more = (x: FormLine) => (dose ? x : { ...x, quantity: String(Math.round(((parseQuantity(x.quantity) ?? 0) + 1) * 1000) / 1000) });
    return { ...v, lines: at >= 0
      ? v.lines!.map((x, i) => (i === at ? more(x) : x))
      : [...v.lines ?? [], { id: 0, productId: p.id, name: p.name, quantity: dose ? presetQuantity(dose, weightOf(v)) : "1", unitPrice: p.unitPrice, unit: p.unit, excluded: false, dose }] };
  });
  // What this visit will still take from the warehouse, per product.
  const shortages = useMemo(() => {
    const needed = new Map<number, number>();
    const need = (id: number | undefined, quantity: string, sign = 1) => {
      if (id) needed.set(id, (needed.get(id) ?? 0) + sign * (parseQuantity(quantity) ?? 0));
    };
    for (const p of visitData.procedures) if (!p.serverId) need(p.productId, p.values.quantity ?? "");
    for (const x of visitData.lines ?? []) need(x.productId, x.quantity);
    for (const x of visitData.savedLines ?? []) need(x.productId, x.quantity, -1);
    if (visitData.date < todayGeorgia()) return [];
    return (stock ?? []).filter((p) => Math.round((needed.get(p.id) ?? 0) * 1000) > Math.round(p.quantity * 1000));
  }, [visitData.procedures, visitData.lines, visitData.savedLines, visitData.date, stock]);
  const subtotal = useMemo(
    () => round2(lineSum + visitData.procedures.reduce((sum, p) => sum + parsePrice(p.price), 0)),
    [visitData.procedures,lineSum],
  );
  const discountAmount = round2((subtotal * discountPercent) / 100);
  const total = round2(Math.max(0, subtotal - discountAmount));

  // Each procedure once per visit: the ones already added are not offered.
  const availableForms = useMemo(() => {
    const seen = new Set<number>(visitData.procedures.map((p) => p.tp));
    return (forms ?? []).filter((f) => (seen.has(f.tp) ? false : (seen.add(f.tp), true)));
  }, [forms, visitData.procedures]);

  // One search for everything a vet can do: the procedures, the clinic's own
  // priced services and its procedure templates.
  const templates = useTemplates();
  const isGoods = (p: PriceResponse) => ["drug", "supply"].includes(p.catalog?.category ?? "");
  const [unavailable, setUnavailable] = useState<number[]>([]);
  const priceTag = (price: string) => <span className="font-semibold tabular-nums text-primary-dark">{price} {currency}</span>;
  const procedureItems: SearchItem[] = [
    ...availableForms.map((f) => {
      const price = matchPrice(f.name, prices ?? []);
      const name = localizeProcedureType(f.name, locale);
      return { key: `form-${f.tp}`, label: name, text: `${name} ${f.name}`, aside: price ? priceTag(price) : undefined, onPick: () => addProcedure(f) };
    }),
    ...(prices ?? []).filter((p) => !isGoods(p)).map((p) => ({
      key: `price-${p.id}`, label: p.name, detail: tc((p.catalog?.category || "other") as "other"),
      disabled: !PRICE_RE.test(p.price), aside: priceTag(p.price), onPick: () => addItems([p]),
    })),
    ...(templates.data ?? []).filter((x) => x.kind === "procedure" && [speciesKey(species), "all"].includes(x.species)).map((x) => ({
      key: `template-${x.id}`, label: x.name, detail: t("template"),
      onPick: () => {
        const found = x.data.prices.map((id) => prices?.find((p) => p.id === id && PRICE_RE.test(p.price)));
        setUnavailable(x.data.prices.filter((_, i) => !found[i]));
        addItems(found.filter((p): p is PriceResponse => !!p));
      },
    })),
  ];

  const invalid = useMemo(
    () => visitData.procedures.some(
      (p) => missingFields(p, formByTp.get(p.tp)).length > 0 || priceProblem(p.price) !== null || detailIssue(p.values, visitData.date) !== null
        || (!!p.productId && !p.serverId && !parseQuantity(p.values.quantity ?? "")),
    ),
    [visitData.procedures, formByTp, visitData.date],
  );
  const priceMissing = useMemo(
    () => !pricesLoading && visitData.procedures.some((p) => priceProblem(p.price) === "missing"),
    [visitData.procedures, pricesLoading],
  );
  const weightMissing=visitData.procedures.some(p=>!p.serverId&&!p.values.quantity&&(!!p.dose||(!!p.unitRate&&!p.productId)));
  const badVitals=!!vitalsIssue(visitData.vitals??NO_VITALS);
  const invalidInterval = !!(visitData.visitStart || visitData.visitEnd) &&
    (!visitData.visitStart || !visitData.visitEnd || visitData.visitStart >= visitData.visitEnd);
  const primaryVet = visitData.vetId || String(getStoredSession()?.user.id);
  const canProceedToPayment = !shortages.length && !weightMissing && !badVitals && !invalidInterval && lines.every(validLine) && visitData.procedures.length > 0 && !invalid && !pricesLoading && !!visitData.date;

  /* ─── Submission ─── */

  // Save the procedures once. Fiscal clinics then confirm collection in
  // FiscalCheckout. Other clinics keep their original one-step payment.
  const submitVisit = async (finishOnly = false) => {
    if (submitting || (!finishOnly && (!canCollect || !register.data || register.isError))) return;
    setSubmitting(true);
    setPaymentError(null);
    await saveDraft(visitData);

    const first=visitData.procedures[0];
    if(first?.serverId && JSON.stringify(savedForm(visitData.savedLines??[]))!==JSON.stringify(savedForm(lines))){
      try{
        await apiRequest("PUT",`/procedures/${first.serverId}/lines`,{
          base:first.price.trim(),visitKey:visitData.visitKey,previous:savedForm(visitData.savedLines??[]),lines:savedForm(lines)
        });
        setVisitData(p=>({...p,savedLines:lines}));
        queryClient.invalidateQueries({queryKey:["shop-products"]});
        queryClient.invalidateQueries({queryKey:["pet-procedures",petId]});
      }catch(e){
        setPaymentError(stockErrorText(e,ts,t("paymentFailed")));
        setSubmitting(false); setStep("build");
        queryClient.invalidateQueries({queryKey:["shop-products"]});
        queryClient.invalidateQueries({queryKey:["clinic-prices"]});
        return;
      }
    }
    const ids: number[] = [];
    let failed = 0;
    for (const proc of visitData.procedures) {
      if (proc.serverId) {
        ids.push(proc.serverId);
        continue;
      }
      try {
        // The client id is the idempotency key: if a save committed but its
        // response was lost, the retry gets the same record back.
        const created = await apiRequest<{ id: number }>("POST", "/procedures", buildProcBody(proc, visitData), {
          "Idempotency-Key": `proc-${proc.clientId}`,
        });
        ids.push(created.id);
        queryClient.invalidateQueries({queryKey:["shop-products"]});
        if(proc===first)setVisitData(p=>({...p,savedLines:lines}));
        updateProcedure(proc.clientId, { serverId: created.id, error: undefined });
      } catch (err) {
        failed++;
        queryClient.invalidateQueries({queryKey:["clinic-prices"]});
        queryClient.invalidateQueries({queryKey:["shop-products"]});
        updateProcedure(proc.clientId, { error: stockErrorText(err, ts, "error") });
        if (proc === visitData.procedures[0] && lines.length) break;
      }
    }

    if (failed === 0 && (fiscal || finishOnly)) {
      await saveDraft({ ...visitData,savedLines:lines, procedures: visitData.procedures.map((p, i) => ({ ...p, serverId: ids[i] })) });
      queryClient.invalidateQueries({ queryKey: ["pet-procedures", petId] });
    }
    if (finishOnly) {
      try {
        if (!failed && ids.length) {
          await apiRequest("POST", `/procedures/${ids[0]}/finish`);
          clearDraft(petId);
          handleDone();
        }
      } catch (error) {
        setPaymentError(error instanceof Error ? error.message : t("paymentFailed"));
      } finally {
        setSubmitting(false);
      }
      return;
    }
    const fields = paymentFields(paymentMethod, total, split);
    if (failed === 0 && !fiscal && fields) {
      try {
        await apiRequest(
          "POST",
          "/payments/record",
          { uuid: petId, date: todayGeorgia(), ...fields.body, procedure_ids: ids },
          // Same visit, same payment → same key (a lost response is replayed);
          // a changed method, amount or split is a different payment, not a replay.
          { "Idempotency-Key": `pay-${visitData.visitKey}-${fields.key}` },
        );
        setReceiptData({
          petName,
          ownerName,
          date: visitData.date,
          clinicName: getStoredSession()?.clinic?.companyName ?? "",
          procedures: [...visitData.procedures.map((p) => ({
            name: localizeProcedureType(p.tpname, locale) + (productOf(p, formByTp) ? ` — ${productOf(p, formByTp)}` : ""),
            price: parsePrice(p.price),
          })), ...lines.filter(x=>!x.excluded).map(x=>({name:x.name+" × "+x.quantity,price:lineTotal(x)}))],
          subtotal,
          discountPercent,
          discountAmount,
          total,
          method: fields.method,
          split: fields.parts,
        });
        clearDraft(petId);
        queryClient.invalidateQueries({ queryKey: ["clinic-pet", petId] });
        queryClient.invalidateQueries({ queryKey: ["pet-procedures", petId] });
        setStep("receipt");
      } catch (err) {
        setPaymentError(err instanceof Error ? err.message : "Payment failed");
      }
    }
    setSubmitting(false);
  };

  const handleDone = useCallback(() => {
    for (const key of ["visit-queue", "day-procedures", "owner-unpaid", "clinic-owner"]) queryClient.invalidateQueries({ queryKey: [key] });
    queryClient.invalidateQueries({ queryKey: ["clinic-pet", petId] });
    onSuccess();
    onClose();
  }, [queryClient, petId, onSuccess, onClose]);

  const savedCount = visitData.procedures.filter((p) => p.serverId).length;
  const errorCount = visitData.procedures.filter((p) => p.error && !p.serverId).length;
  const input = "mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";
  const label = "text-[0.625rem] font-semibold uppercase tracking-wider text-foreground-muted/50";

  /* ─── Render ─── */

  const card = "rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]";
  const area = "mt-1 w-full resize-y rounded-xl border border-gray-200 bg-gray-50/40 px-3 py-2.5 text-sm leading-relaxed focus:border-primary focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary";

  return (
    <div className="space-y-4 pb-24">
      {draftAvailable && step === "build" && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <span className="text-sm text-amber-800">{t("draftRestore")}</span>
          <div className="ml-auto flex gap-2">
            <button onClick={restoreDraft} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer">{t("restore")}</button>
            <button onClick={discardDraft} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100 cursor-pointer">{t("discard")}</button>
          </div>
        </div>
      )}

      {submitting && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3">
          <p className="text-sm text-blue-800">{t("saving")} ({savedCount}/{visitData.procedures.length})</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-blue-100">
            <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${(savedCount / Math.max(1, visitData.procedures.length)) * 100}%` }} />
          </div>
        </div>
      )}

      {!submitting && step === "pay" && (errorCount > 0 || paymentError) && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
          <p className="text-sm text-red-800">
            {errorCount > 0
              ? t("partialError", { success: savedCount, total: visitData.procedures.length })
              : `${t("paymentFailed")}: ${paymentError}`}
          </p>
          {visitData.procedures.filter((p) => p.error && !p.serverId).map((p) => (
            <p key={p.clientId} className="mt-1 text-xs text-red-700">{localizeProcedureType(p.tpname, locale)}: {p.error}</p>
          ))}
          <button onClick={() => void submitVisit()} className="mt-2 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer">
            {t("retry")}
          </button>
        </div>
      )}

      {/* Step 1: the visit */}
      {step === "build" && (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Patient, vet, date */}
            <section className={card}>
              <div className="flex flex-col items-center text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/[0.07] text-4xl ring-1 ring-primary/10">{speciesEmoji(species)}</div>
                <p className="mt-3 text-lg font-bold text-primary-dark">{petName}</p>
                {ownerName && (
                  <p className="mt-2 w-full rounded-xl bg-primary/[0.06] px-3 py-2 text-sm font-semibold text-primary-dark">
                    {ownerName}
                  </p>
                )}
                {ownerPhone && (
                  <a href={`tel:${ownerPhone.replace(/[^\d+]/g, "")}`} className="mt-2 text-sm font-semibold text-primary hover:underline">{ownerPhone}</a>
                )}
              </div>
              <div className="mt-4 border-t border-gray-100 pt-3">
                <VitalsFields value={visitData.vitals ?? NO_VITALS} onChange={setVitals} last={weight} disabled={savedCount > 0} />
              </div>
              <div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
                <div>
                  <label className={label}>{t("vet")}</label>
                  <select disabled={savedCount>0} value={visitData.vetId} onChange={(e) => setVisitData((p) => ({ ...p, vetId: e.target.value, jointVet:"" }))} className={`${input} bg-white`}>
                    <option value="">{t("vetMe")}</option>
                    {(staffList ?? []).map((s) => (
                      <option key={s.id} value={String(s.id)}>{s.first_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label}>{t("date")}</label>
                  <input type="date" disabled={savedCount>0} value={visitData.date} max={todayGeorgia()} onChange={(e) => setVisitData((p) => ({ ...p, date: e.target.value }))} className={input} />
                </div>
                <fieldset disabled={savedCount>0} className="grid grid-cols-2 gap-2">
                  {(["visitStart","visitEnd"] as const).map(k=><label key={k} className={label}>{t(k)}
                    <input type="time" className={input} value={visitData[k]??""} onChange={e=>setVisitData(p=>({...p,[k]:e.target.value}))}/>
                  </label>)}
                  {invalidInterval && <p role="alert" className="col-span-2 text-xs text-red-600">{t("badInterval")}</p>}
                  <label className={label+" col-span-2"}>{t("jointVet")}
                    <select className={input} value={visitData.jointVet??""} onChange={e=>setVisitData(p=>({...p,jointVet:e.target.value}))}>
                      <option value="">—</option>
                      {staffList?.filter(s=>String(s.id)!==primaryVet).map(s=><option key={s.id} value={s.id}>{s.first_name}</option>)}
                    </select>
                  </label>
                </fieldset>
              </div>
            </section>

            {/* The visit's notes — saved with the procedures, so fixed once any is saved */}
            <fieldset disabled={savedCount > 0} className={`${card} flex min-w-0 flex-col lg:col-span-2`}>
              <div className="mb-3"><DiagnosisPicker species={speciesKey(species)} apply={(notes) => NOTE_COLUMNS.forEach((column, i) => addNote(column, notes[i] ?? ""))} /></div>
              <div className="grid flex-1 gap-4 sm:auto-rows-fr sm:grid-cols-2">
                {([["anam", "anamnesis"], ["diagn", "diagnosis"], ["dani", "recommendations"]] as const).map(([column, key]) => (
                  <div key={column} className="flex min-w-0 flex-col">
                    <NoteHeading species={speciesKey(species)} column={column} label={t(key)} append={text => addNote(column, text)} />
                    <textarea aria-label={t(key)} rows={5} value={visitData[column]} onChange={(e) => setVisitData((p) => ({ ...p, [column]: e.target.value }))} placeholder={t(`${key}Placeholder`)} className={`${area} flex-1`} />
                    {column === "dani" && <p className="mt-1 text-[11px] text-emerald-700">{t("ownerSees")}</p>}
                  </div>
                ))}
                {/* What was examined and done; the lock decides whether the owner sees it */}
                <div className="flex min-w-0 flex-col">
                  <div className="flex min-h-8 items-center justify-between gap-2 text-sm font-semibold text-primary-dark">
                    {t("research")}
                    <LockButton iconOnly open={visitData.researchOpen} onToggle={() => setVisitData((p) => ({ ...p, researchOpen: !p.researchOpen }))} disabled={savedCount > 0} />
                  </div>
                  <textarea aria-label={t("research")} rows={5} maxLength={5000} value={visitData.research} onChange={(e) => setVisitData((p) => ({ ...p, research: e.target.value }))} placeholder={t("researchPlaceholder")} className={`${area} flex-1`} />
                  <p className={`mt-1 text-[11px] ${visitData.researchOpen ? "text-emerald-700" : "text-foreground-muted"}`}>{t(visitData.researchOpen ? "ownerSees" : "ownerHidden")}</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-foreground-muted/70">{t(savedCount > 0 ? "savedLocked" : "sharedNotesHint")}</p>
            </fieldset>
          </div>

          {/* Procedures on the left, what they used on the right */}
          <div className="grid items-start gap-4 lg:grid-cols-2">
          <section className={`${card} min-w-0`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-primary-dark">{t("proceduresTitle")}</h3>
              {visitData.procedures.length > 0 && (
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">{visitData.procedures.length}</span>
              )}
            </div>
            <SearchAdd items={procedureItems} showLabel={false} label={t("addProcedure")} placeholder={t("addProcedure")} loading={formsLoading} disabled={submitting} />
            {!!unavailable.length && <p role="alert" className="mt-2 text-xs font-semibold text-amber-700">{tc("unavailableItems")} {unavailable.map((id) => `#${id}`).join(", ")}</p>}

            {visitData.procedures.length === 0 ? (
              <div className="mt-3 rounded-xl border-2 border-dashed border-gray-200 py-8 text-center">
                <p className="text-sm text-foreground-muted/60">{t("noProceduresYet")}</p>
              </div>
            ) : (
              <div className="mt-4 overflow-hidden rounded-xl border border-gray-100">
                <div className="hidden grid-cols-[1fr_9rem_2.5rem] gap-3 bg-gray-50 px-4 py-2 text-[0.6875rem] font-bold uppercase tracking-wider text-foreground-muted/60 sm:grid">
                  <span>{t("procedureName")}</span>
                  <span className="text-right">{t("price")}</span>
                  <span />
                </div>
                <div className="divide-y divide-gray-100">
                  {visitData.procedures.map((proc) => (
                    <ProcedureCard
                      key={proc.clientId}
                      weight={kg}
                      currency={currency}
                      proc={proc}
                      form={formByTp.get(proc.tp)}
                      date={visitData.date}
                      expanded={expandedCardId === proc.clientId}
                      onToggle={() => setExpandedCardId(expandedCardId === proc.clientId ? null : proc.clientId)}
                      onPrice={(price) => updateProcedure(proc.clientId, { price, unitRate: undefined, priceSet: !!price.trim() })}
                      onProduct={(p) => setProduct(proc.clientId, p)}
                      onValue={(col, v) => setValue(proc.clientId, col, v)}
                      onRemove={() => removeProcedure(proc.clientId)}
                      locale={locale}
                      t={t}
                      pricesLoading={pricesLoading}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className={`${card} min-w-0`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-primary-dark">{t("productsTitle")}</h3>
              {lines.length > 0 && <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">{lines.length}</span>}
            </div>
            <VisitItems prices={(prices ?? []).filter(isGoods)} currency={currency} disabled={submitting} weight={kg}
              stock={stock} addProduct={addProduct} lines={lines} add={(x) => addItems([x])} change={next=>setVisitData(p=>({...p,lines:next}))}/>
          </section>
          </div>

          {undoItem && (
            <div className="fixed bottom-24 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3 rounded-xl bg-gray-900 px-4 py-3 text-white shadow-lg animate-fade-in">
              <span className="text-sm">{t("procedureRemoved")}</span>
              <button onClick={undoRemove} className="rounded-lg bg-white/20 px-3 py-1 text-xs font-medium hover:bg-white/30 cursor-pointer">{t("undo")}</button>
            </div>
          )}

          {/* Totals and next step */}
          <div className="sticky bottom-4 z-30">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-gray-100 bg-white/95 px-5 py-4 shadow-[0_12px_32px_rgba(15,23,42,0.12)] backdrop-blur">
              <div>
                <p className="text-[11px] text-foreground-muted">{t("proceduresTitle")}</p>
                <p className="text-base font-bold text-primary-dark">{visitData.procedures.length}</p>
              </div>
              <div>
                <p className="text-[11px] text-foreground-muted">{t("total")}</p>
                <p className="text-xl font-bold text-primary-dark">{pricesLoading ? "…" : `${subtotal} ${currency}`}</p>
              </div>
              {weightMissing && <p role="alert" className="text-xs font-semibold text-red-600">{t("checkWeight")}</p>}
              {shortages.map((p) => <p key={p.id} role="alert" className="text-xs font-semibold text-red-600">{p.name}: {ts("tooMuch", { quantity: amount(p.quantity, p.unit) })}</p>)}
              {invalid && <p className="text-xs text-red-600">{priceMissing ? t("priceMissing") : t("requiredMissing")}</p>}
              {register.isError && <span role="alert" className="text-xs text-red-700">{tf("unavailable")}</span>}
              {errorCount > 0 && <span role="alert" className="text-sm text-red-700">{t("partialError", { success: savedCount, total: visitData.procedures.length })}</span>}
              {paymentError && <span role="alert" className="text-sm text-red-700">{paymentError}</span>}
              <div className="ml-auto flex flex-wrap gap-2">
                <button type="button" onClick={() => void submitVisit(true)}
                  disabled={submitting || !canProceedToPayment}
                  className="rounded-xl border border-primary/30 px-4 py-2 text-sm font-bold text-primary disabled:opacity-50">
                  {page("finishVisit")}
                </button>
                <button onClick={onClose} className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-semibold text-foreground-muted transition-colors hover:bg-gray-50 cursor-pointer">
                  {t("close")}
                </button>
                <button hidden={!canCollect}
                  onClick={() => { setStep("pay"); if (fiscal) void submitVisit(); }}
                  disabled={!canProceedToPayment || !register.data || register.isError}
                  className="rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {fiscal ? tf("save") : t("continueToPayment")} →
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Step 2: payment */}
      {step === "pay" && register.isError && <p role="alert" className="text-sm text-red-700">{tf("unavailable")}</p>}
      {step === "pay" && fiscal && !submitting && (
        <section className={`${card} mx-auto max-w-2xl`}>
          <button type="button" className="mb-3 font-semibold text-primary" onClick={()=>setStep("build")}>← {t("back")}</button>
          {savedCount === visitData.procedures.length ? (
            <FiscalCheckout petId={petId}
              items={visitData.procedures.map((p,i) => ({ id: p.serverId!, tp: p.tp, price: String(round2(parsePrice(p.price)+(i===0?lineSum:0))) }))}
              onDone={() => {
                clearTimeout(saveTimerRef.current);
                clearDraft(petId);
                queryClient.invalidateQueries({ queryKey: ["pet-procedures", petId] });
                handleDone();
              }}
            />
          ) : !errorCount && <button onClick={() => void submitVisit()} className="text-sm font-semibold text-primary">{tf("save")}</button>}
        </section>
      )}
      {step === "pay" && fiscal === false && (
        <div className="grid gap-4 animate-fade-in lg:grid-cols-5">
          <section className={`${card} lg:col-span-3`}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-primary-dark">{t("proceduresTitle")}</h3>
              {(
                <button onClick={() => setStep("build")} className="flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary/80 cursor-pointer">
                  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  {t("back")}
                </button>
              )}
            </div>
            <ul className="divide-y divide-gray-100">
              {visitData.procedures.map((proc) => (
                <li key={proc.clientId} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-sm text-primary-dark">
                    {proc.serverId ? <span className="mr-1 text-emerald-600">✓</span> : null}
                    {localizeProcedureType(proc.tpname, locale)}
                    {productOf(proc, formByTp) ? <span className="ml-1 text-foreground-muted/60">— {productOf(proc, formByTp)}</span> : null}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-primary-dark">{parsePrice(proc.price)} ₾</span>
                </li>
              ))}
              {lines.filter(x=>!x.excluded).map((x,i)=><li key={"item"+i} className="flex justify-between py-2 text-sm"><span>{x.name} × {x.quantity}</span><b>{lineTotal(x)} {currency}</b></li>)}
            </ul>
            {(visitData.anam || visitData.diagn || visitData.dani) && (
              <dl className="mt-4 space-y-2 rounded-xl bg-gray-50 p-3 text-sm">
                {visitData.anam && <div><dt className={label}>{t("anamnesis")}</dt><dd className="text-primary-dark">{visitData.anam}</dd></div>}
                {visitData.diagn && <div><dt className={label}>{t("diagnosis")}</dt><dd className="text-primary-dark">{visitData.diagn}</dd></div>}
                {visitData.dani && <div><dt className={label}>{t("recommendations")}</dt><dd className="whitespace-pre-line text-primary-dark">{visitData.dani}</dd></div>}
              </dl>
            )}
          </section>
          <section className={`${card} space-y-4 lg:col-span-2`}>
            <h3 className="text-base font-bold text-primary-dark">{t("payment")}</h3>
            <DiscountPayment
              subtotal={subtotal}
              discountPercent={discountPercent}
              onDiscount={setDiscountPercent}
              method={paymentMethod}
              onMethod={setPaymentMethod}
              split={split}
              onSplit={setSplit}
              onPay={() => submitVisit()}
              busy={submitting}
              disabled={register.isError}
            />
          </section>
        </div>
      )}

      {step === "receipt" && receiptData && (
        <section className={`${card} mx-auto max-w-lg`}>
          <Receipt data={receiptData} t={t} onDone={handleDone} />
        </section>
      )}
    </div>
  );
}

/** What the card is about: the drug given, or the name typed for other procedures. */
function productOf(p: ProcedureEntry, forms: Map<number, ProcedureForm>): string {
  return (CATEGORY_BY_TP[p.tp] ? productName(forms.get(p.tp), p.values) : p.values.vac) ?? "";
}

/** The procedure with its dose by weight worked out for this weight; empty without one. */
function dosed(p: ProcedureEntry, weight: string): ProcedureEntry {
  if (!p.dose || p.serverId) return p;
  const quantity = presetQuantity(p.dose, weight);
  return { ...p, values: { ...p.values, quantity }, ...(p.unitRate ? { price: quantityPrice(p.unitRate, quantity) } : {}) };
}

function dosedLine(x: FormLine, weight: string): FormLine {
  return x.dose ? { ...x, quantity: presetQuantity(x.dose, weight) } : x;
}

/** The card with this warehouse product: its details, and its sale price unless one was set. */
function withProduct(form: ProcedureForm | undefined, proc: ProcedureEntry, p: StockProduct, weight: string): ProcedureEntry {
  const values = productValues(form, p, proc.values, weight);
  return {
    ...proc, productId: p.id, dose: p.perKg ? String(p.perKg) : undefined, values, error: undefined,
    // A rate that came from the price list belonged to the product it named.
    ...(proc.priceSet && !proc.unitRate ? {} : { priceSet: false, unitRate: p.unitPrice, price: quantityPrice(p.unitPrice, values.quantity) }),
  };
}

/** Typing another product name lets go of the warehouse product, or picks the one called that. */
function followName(form: ProcedureForm | undefined, was: ProcedureEntry, now: ProcedureEntry, stock: StockProduct[] | undefined, weight: string): ProcedureEntry {
  if (!CATEGORY_BY_TP[was.tp] || productName(form, was.values) === productName(form, now.values)) return now;
  const named = productByName(stock, productName(form, now.values), now.values.unit, CATEGORY_BY_TP[was.tp]);
  if (named) return withProduct(form, now, named, weight);
  if (!was.productId) return { ...now, dose: undefined };
  return { ...now, productId: undefined, dose: undefined, values: { ...now.values, ser: "", expiry: "" }, ...(was.priceSet && !was.unitRate ? {} : { priceSet: false, unitRate: undefined, price: "" }) };
}

/* ─── ProcedureCard ─── */

type VisitT = ReturnType<typeof useTranslations<"visit">>;

interface ProcedureCardProps {
  currency: string;
  proc: ProcedureEntry;
  form: ProcedureForm | undefined;
  /** The visit's date: quick periods and the expiry check count from it. */
  date: string;
  expanded: boolean;
  onToggle: () => void;
  onPrice: (price: string) => void;
  onValue: (column: string, value: string) => void;
  onProduct: (product: StockProduct | null) => void;
  onRemove: () => void;
  locale: string;
  t: VisitT;
  pricesLoading: boolean;
  /** For doses per kilogram. */
  weight: string;
}

function ProcedureCard({ weight, currency, proc, form, date, expanded, onToggle, onPrice, onValue, onProduct, onRemove, locale, t, pricesLoading }: ProcedureCardProps) {
  // Already saved: this page no longer changes it (edit it from the history).
  const locked = !!proc.serverId;
  const missing = missingFields(proc, form);
  const name = CATEGORY_BY_TP[proc.tp] ? productName(form, proc.values) : proc.values.vac;
  const issue = detailIssue(proc.values, date);
  const ts = useTranslations("stock");
  const { amount } = useQuantityText();
  const { data: stock } = useProducts("procedures");
  const category = CATEGORY_BY_TP[proc.tp];
  const product = stock?.find((p) => p.id === proc.productId);
  // The picked product already says which kind it is: no need for the empty lists.
  const named = product ? drugColumns(form)?.columns ?? [] : [];
  const problem = proc.productId && !locked ? quantityProblem(product, proc.values.quantity ?? "", 0, date < todayGeorgia()) : null;
  // While the price list loads it may still fill the field: don't flag it yet.
  const badPrice = !pricesLoading && priceProblem(proc.price) !== null;
  return (
    <div className={missing.length || badPrice || issue || problem || proc.error ? "bg-red-50/40" : "bg-white"}>
      <div className="grid grid-cols-[1fr_auto_2.5rem] items-center gap-3 px-4 py-3 sm:grid-cols-[1fr_9rem_2.5rem]">
        <button onClick={onToggle} aria-expanded={expanded} className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer">
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors ${expanded ? "bg-primary text-white" : "bg-gray-100 text-foreground-muted"}`}>
            <svg className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-90" : ""}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-primary-dark">{localizeProcedureType(proc.tpname, locale)}</span>
            {(name || missing.length > 0 || issue) && (
              <span className="block truncate text-xs">
                {name && <span className="text-foreground-muted">{name}</span>}
                {(missing.length > 0 || issue) && (
                  <span className={`text-red-600 ${name ? "ml-2" : ""}`}>{missing.length > 0 ? t("requiredMissing") : t(issue!)}</span>
                )}
              </span>
            )}
            {(proc.error || problem) && !locked && <span className="block text-xs text-red-600">{proc.error || ts(problem!)}</span>}
          </span>
        </button>
        <div className="relative">
          <input
            type="text" inputMode="decimal" value={proc.price}
            onChange={(e) => onPrice(e.target.value)}
            disabled={locked}
            placeholder={pricesLoading ? "..." : "—"}
            aria-label={t("price")}
            aria-invalid={badPrice}
            className={`w-24 rounded-lg border py-1.5 pl-2 pr-6 text-right text-sm font-semibold tabular-nums focus:outline-none focus:ring-1 sm:w-full ${badPrice ? "border-red-400 focus:ring-red-400" : "border-gray-200 focus:border-primary focus:ring-primary"}`}
          />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-foreground-muted">{currency}</span>
        </div>
        <button onClick={onRemove} disabled={locked} aria-label={t("remove")} title={locked ? t("savedLocked") : t("remove")} className="disabled:invisible flex h-8 w-8 items-center justify-center rounded-lg text-foreground-muted/50 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer">
          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
        </button>
      </div>
      {expanded && (
        <div className="border-t border-gray-100 bg-gray-50/50 px-4 py-4">
          {!form ? <p className="text-xs text-foreground-muted/60">{t("loading")}</p> : (
            form.fields.some((f) => !CARD_SKIP.includes(f.column))
              ? <fieldset disabled={locked} className="min-w-0 space-y-3">
                {category && <StockPicker products={stock} category={category} currency={currency} disabled={locked}
                  label={ts("fromStock")} hint={ts("fromStockHint")} selected={product} onPick={onProduct} onClear={() => onProduct(null)}
                  status={ts(locked ? "writtenOff" : "autoWriteOff", { quantity: amount(parseQuantity(proc.values.quantity ?? "") ?? 0, proc.values.unit ?? "") })} />}
                <ProcedureFieldInputs form={form} values={proc.values} onChange={onValue} skip={[...CARD_SKIP, ...named]} baseDate={date} unitLocked={!!proc.productId} />
                {proc.dose && <DoseHint dose={proc.dose} unit={proc.values.unit ?? ""} weight={weight} />}
              </fieldset>
              : <p className="text-xs text-foreground-muted/60">{t("noExtraFields")}</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Receipt ─── */

interface ReceiptProps {
  data: ReceiptData;
  t: VisitT;
  onDone: () => void;
}

function Receipt({ data, t, onDone }: ReceiptProps) {
  const tc = useTranslations("clinic");
  const metadata = [
    [t("date"), data.date],
    [t("patient"), data.petName],
    [t("ownerLabel"), data.ownerName],
  ];

  return (
    <div className="space-y-4">
      <PrintableDocument>
        <div className="receipt-content">
          <div className="mb-5 text-center">
            <h2 className="text-lg font-bold text-primary-dark">{t("receipt")}</h2>
            {data.clinicName && <p className="mt-1 font-medium">{data.clinicName}</p>}
          </div>

          <dl className="receipt-metadata mb-4 space-y-1 text-sm">
            {metadata.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt>{label}</dt>
                <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{value || "—"}</dd>
              </div>
            ))}
          </dl>

          <table className="w-full border-collapse text-sm">
            <thead className="border-y border-gray-200">
              <tr>
                <th scope="col" className="py-2 pr-3 text-left">{tc("procedures")}</th>
                <th scope="col" className="py-2 text-right">{t("price")}</th>
              </tr>
            </thead>
            <tbody>
              {data.procedures.map((p, i) => (
                <tr key={i} className="border-b border-gray-100">
                  <td className="py-2 pr-3 [overflow-wrap:anywhere]">{p.name}</td>
                  <td className="whitespace-nowrap py-2 text-right tabular-nums">{money(p.price)} ₾</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="receipt-summary space-y-1 pt-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt>{t("subtotal")}</dt>
              <dd className="whitespace-nowrap tabular-nums">{money(data.subtotal)} ₾</dd>
            </div>
            {data.discountPercent > 0 && (
              <div className="flex justify-between gap-4">
                <dt>{t("discount")} ({data.discountPercent}%)</dt>
                <dd className="whitespace-nowrap tabular-nums">-{money(data.discountAmount)} ₾</dd>
              </div>
            )}
            <div className="flex justify-between gap-4 border-t border-gray-200 pt-2 text-base font-bold">
              <dt>{t("total")}</dt>
              <dd className="whitespace-nowrap tabular-nums">{money(data.total)} ₾</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{t("paymentMethod")}</dt>
              <dd className="text-right">
                {data.method === "mixed" && data.split
                  ? t("mixedPaid", { cash: money(data.split.cash), card: money(data.split.card) })
                  : data.method === "cash" ? t("cash") : t("card")}
              </dd>
            </div>
          </dl>
        </div>
      </PrintableDocument>

      <div className="flex gap-3">
        <button
          onClick={() => window.print()}
          className="flex-1 rounded-xl border-2 border-gray-200 px-6 py-3 text-sm font-bold text-foreground-muted hover:bg-gray-50 transition-colors cursor-pointer"
        >
          {t("print")}
        </button>
        <button
          onClick={onDone}
          className="flex-1 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white hover:bg-primary/90 transition-colors cursor-pointer"
        >
          {t("done")}
        </button>
      </div>
    </div>
  );
}
