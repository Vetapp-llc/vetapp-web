"use client";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
const levels = [80, 90, 100, 110, 125, 150];
export function PageZoom() {
  const t = useTranslations("access"),
    select = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const root = document.documentElement,
      old = root.style.getPropertyValue("--clinic-scale");
    let saved = 100;
    try {
      saved = Number(localStorage.getItem("clinic-zoom"));
    } catch {}
    if (levels.includes(saved)) {
      if (select.current) select.current.value = String(saved);
      root.style.setProperty("--clinic-scale", saved + "%");
    }
    return () => {
      root.style.setProperty("--clinic-scale", old);
    };
  }, []);
  return (
    <label className="text-sm text-foreground-muted">
      <span className="sr-only">{t("zoom")}</span>
      <select
        title={t("zoom")}
        className="bg-white rounded-lg border border-border/40 px-2 py-1.5"
        ref={select}
        defaultValue={100}
        onChange={(e) => {
          const next = Number(e.target.value);

          document.documentElement.style.setProperty(
            "--clinic-scale",
            next + "%",
          );
          try {
            localStorage.setItem("clinic-zoom", String(next));
          } catch {}
        }}
      >
        {levels.map((v) => (
          <option key={v} value={v}>
            {v}%
          </option>
        ))}
      </select>
    </label>
  );
}
