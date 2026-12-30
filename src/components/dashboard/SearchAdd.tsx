"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { inputClass, labelClass } from "@/components/ui/kit";

export interface SearchItem {
  key: string;
  label: string;
  /** Second line, under the name. */
  detail?: string;
  /** Right side: price, what is in stock. */
  aside?: ReactNode;
  /** Text the words typed are looked for in; the label by default. */
  text?: string;
  /** An exact match (a scanned barcode) is picked on Enter. */
  code?: string;
  disabled?: boolean;
  onPick: () => void;
}

/** A search box that adds what is picked: type, use the arrows and Enter, or click. */
export function SearchAdd({ items, label, showLabel = true, placeholder, hint, disabled, loading }: {
  items: SearchItem[];
  label: string;
  showLabel?: boolean;
  placeholder: string;
  hint?: string;
  disabled?: boolean;
  loading?: boolean;
}) {
  const t = useTranslations("stock");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  // Nothing is chosen until something is typed or an arrow is pressed: a stray Enter must not pick.
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = items.filter((x) => {
    const text = `${x.text ?? x.label} ${x.code ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  }).slice(0, 60);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  const pick = (x: SearchItem) => {
    if (x.disabled) return;
    x.onPick();
    setQuery("");
    setActive(-1);
    setOpen(false);
  };
  const move = (step: number) => {
    const next = Math.max(0, Math.min(found.length - 1, active + step));
    setOpen(true);
    setActive(next);
    document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div>
      {showLabel && <span className={labelClass}>{label}</span>}
      <div ref={root} className="relative">
        <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted/40" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
        </svg>
        <input
          type="search" role="combobox" aria-label={label} aria-expanded={open} aria-controls={listId}
          aria-activedescendant={open && found[active] ? `${listId}-${active}` : undefined} autoComplete="off"
          className={`${inputClass} pl-9`} placeholder={placeholder} value={query} disabled={disabled}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setQuery(e.target.value); setActive(e.target.value.trim() ? 0 : -1); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const code = query.trim();
              const scanned = code && items.find((x) => x.code === code);
              if (scanned) pick(scanned);
              else if (open && found[active]) pick(found[active]);
            } else if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); }
            else if (e.key === "Tab") setOpen(false);
            else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              move(e.key === "ArrowDown" ? 1 : -1);
            }
          }}
        />
        {open && (
          <ul id={listId} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-40 mt-1 max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 shadow-lg">
            {!found.length && <li className="px-4 py-3 text-sm text-foreground-muted">{loading ? t("loading") : t("nothingFound")}</li>}
            {found.map((x, i) => (
              <li key={x.key} id={`${listId}-${i}`} role="option" aria-selected={i === active} aria-disabled={x.disabled}
                onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x)} onMouseEnter={() => setActive(i)}
                className={`flex items-center justify-between gap-3 px-4 py-2 text-sm ${x.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"} ${i === active ? "bg-primary/[0.06]" : ""}`}>
                <span className="min-w-0">
                  <span className="block font-semibold text-primary-dark [overflow-wrap:anywhere]">{x.label}</span>
                  {x.detail && <span className="block text-xs text-foreground-muted">{x.detail}</span>}
                </span>
                {x.aside && <span className="shrink-0 text-right">{x.aside}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {hint && <p className="mt-1 text-xs text-foreground-muted">{hint}</p>}
    </div>
  );
}
