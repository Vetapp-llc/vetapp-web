"use client";

import { useState } from "react";

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => Array.from(w)[0]).join("").toUpperCase() || "?";
}

/** A round photo, or the name's initials when there is none (or it fails to load). */
export function Avatar({
  name, src, className = "h-10 w-10 text-sm", tone = "solid",
}: {
  name: string;
  src?: string;
  className?: string;
  tone?: "solid" | "soft";
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const showPhoto = src && failed !== src;
  return (
    <span
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold ${
        tone === "solid" ? "bg-gradient-to-br from-primary to-primary-dark text-white" : "bg-primary/10 text-primary"
      } ${className}`}
    >
      {showPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element -- authenticated API image, not a static asset
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(src)} />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
