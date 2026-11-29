"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

// Print in normal page flow, outside the scrollable screen dialog.
export function PrintableDocument({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      {typeof document !== "undefined" &&
        createPortal(<div className="vetapp-print-document">{children}</div>, document.body)}
    </>
  );
}
