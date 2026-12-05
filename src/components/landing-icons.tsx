// Outline icons for the static landing page. Same 24×24 grid, round caps
// and shapes as the mobile app's icon set (vetapp-mobile
// src/components/icons.tsx), so the site and the app read as one product.
import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Stroke({ size = 24, strokeWidth = 1.9, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const ClinicIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M4 21V9l8-5.5L20 9v12" />
    <path d="M2.5 21h19" />
    <path d="M12 9.5v6M9 12.5h6" />
  </Stroke>
);

export const PassportIcon = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="4.5" y="2.5" width="15" height="19" rx="2.5" />
    <circle cx="12" cy="10" r="3.2" />
    <path d="M8.5 17h7" />
  </Stroke>
);

export const GroomingIcon = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="6.5" cy="6.5" r="2.5" />
    <circle cx="6.5" cy="15.5" r="2.5" />
    <path d="M8.6 8l9.9 9.5M8.6 14l4.4-4.2M15.5 7.3l3-2.8" />
    <path d="M12 21h9M14 21v-1.8M16.5 21v-1.8M19 21v-1.8" />
  </Stroke>
);

export const WalkIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M4 4.5c3.5 0 5 2.5 5 5.5s1.5 4.5 4 4.5" />
    <path d="M4 4.5h-.5A1.5 1.5 0 0 0 2 6v1.5" />
    <circle cx="16.5" cy="16" r="4" />
    <circle cx="16.5" cy="16" r="1.2" />
  </Stroke>
);

export const ShopIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5 8h14l-1 11.2a2 2 0 0 1-2 1.8H8a2 2 0 0 1-2-1.8L5 8z" />
    <path d="M8.5 10V7a3.5 3.5 0 0 1 7 0v3" />
  </Stroke>
);

export const HotelIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M3.5 10.5L12 3.5l8.5 7V19a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-8.5z" />
    <path d="M14.2 12.6a3.3 3.3 0 1 1-3.9-3.9 2.6 2.6 0 0 0 3.9 3.9z" />
  </Stroke>
);

export const TrainingIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M9.5 9H20a1.5 1.5 0 0 1 1.5 1.5v1.2a1.5 1.5 0 0 1-1.1 1.4l-4.4 1.3A6 6 0 1 1 9.5 9z" />
    <circle cx="9.5" cy="15" r="2" />
    <path d="M9.5 9V5M7 6l2.5-1 2.5 1" />
  </Stroke>
);

export const TaxiIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5 11l1.6-4.2A2 2 0 0 1 8.5 5.5h7a2 2 0 0 1 1.9 1.3L19 11" />
    <rect x="3" y="11" width="18" height="6" rx="2" />
    <path d="M5.5 17v2M18.5 17v2M7 14h.01M17 14h.01" />
  </Stroke>
);

export const BellIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2z" />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
  </Stroke>
);

export const CalendarIcon = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
  </Stroke>
);

export const PillIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M10.5 20.5a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7l-6 6z" />
    <path d="M7 10.5l6.5 6.5" />
  </Stroke>
);

export const FaceIdIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M3 8V6a3 3 0 0 1 3-3h2M16 3h2a3 3 0 0 1 3 3v2M21 16v2a3 3 0 0 1-3 3h-2M8 21H6a3 3 0 0 1-3-3v-2" />
    <path d="M8.5 9v1.5M15.5 9v1.5M12 9v4.2h-1" />
    <path d="M8.8 16a4.6 4.6 0 0 0 6.4 0" />
  </Stroke>
);

export const TransferIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M4 8h14M14.5 4.5L18 8l-3.5 3.5" />
    <path d="M20 16H6M9.5 12.5L6 16l3.5 3.5" />
  </Stroke>
);

export const CheckCircleIcon = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.3l2.7 2.7L16 9.7" />
  </Stroke>
);

export const CheckIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Stroke>
);

export const SparkleIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1-5.1-1.9 5.1-1.9z" />
    <path d="M19 16.5v4M17 18.5h4" />
  </Stroke>
);

export const ArrowRightIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Stroke>
);

export const ChevronDownIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M6 9l6 6 6-6" />
  </Stroke>
);

export const DownloadIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5" />
    <path d="M4.5 16.5v1a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-1" />
  </Stroke>
);

export const HandshakeIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M11 17l2 2a1.4 1.4 0 0 0 2-2" />
    <path d="M14 14l2.5 2.5a1.4 1.4 0 0 0 2-2l-3.9-3.9a2 2 0 0 0-2.8 0l-.9.9a1.4 1.4 0 0 1-2-2l2.8-2.8a3.2 3.2 0 0 1 3.9-.5l.5.3a2.6 2.6 0 0 0 1.4.4H21" />
    <path d="M21 4.5V13h-1.5M3 4.5l-.5 8.5 6.5 6.5a1.4 1.4 0 0 0 2-2" />
    <path d="M3 5.5h7" />
  </Stroke>
);

export const DogIcon = (p: IconProps) => (
  <Stroke strokeWidth={1.65} {...p}>
    <path d="M7.1 6.5C8.4 5.5 10.1 5 12 5s3.6.5 4.9 1.5M5.8 11.8l.5 4a5.8 5.8 0 0 0 11.4 0l.5-4" />
    <path d="M8.2 5.9 5.1 5a2 2 0 0 0-2.5 1.7l-.3 4a2 2 0 0 0 3.7 1.1l2.2-5.9Zm7.6 0 3.1-.9a2 2 0 0 1 2.5 1.7l.3 4a2 2 0 0 1-3.7 1.1l-2.2-5.9ZM9.5 11h.01m5 0h.01M11 14h2l-1 1-1-1ZM12 15v2" />
  </Stroke>
);

export const CatIcon = (p: IconProps) => (
  <Stroke strokeWidth={1.65} {...p}>
    <path d="M4.5 12V4.5l5 3a9.4 9.4 0 0 1 5 0l5-3V12a7.5 7.5 0 0 1-15 0ZM9.1 12h.01m5.8 0h.01M11 14.9l1 .8 1-.8m-10-.9 4 1m-4 3 4-1m14-3-4 1m4 3-4-1" />
  </Stroke>
);

export const HomeIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M3 10.5 12 3l9 7.5M5.5 9v11h4.3v-5.5h4.4V20h4.3V9" />
  </Stroke>
);

export const GridIcon = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="3.5" />
  </Stroke>
);

export const SettingsIcon = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" />
  </Stroke>
);

export function PawIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...rest}>
      <path d="M12 12.2c2.9 0 5.6 3 5.6 5.5 0 1.7-1.3 2.6-2.9 2.6-1.1 0-1.8-.5-2.7-.5s-1.6.5-2.7.5c-1.6 0-2.9-.9-2.9-2.6 0-2.5 2.7-5.5 5.6-5.5z" />
      <ellipse cx="8.6" cy="6.6" rx="1.9" ry="2.4" />
      <ellipse cx="15.4" cy="6.6" rx="1.9" ry="2.4" />
      <ellipse cx="4.9" cy="11" rx="1.7" ry="2.1" />
      <ellipse cx="19.1" cy="11" rx="1.7" ry="2.1" />
    </svg>
  );
}

export function AppleIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...rest}>
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
    </svg>
  );
}

// ─── Shop categories ───

export const BallIcon = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M5.5 6.5c3 1.5 4.5 4 4.5 7.5s-1.2 5.3-2.3 6.4M18.5 6.5c-3 1.5-4.5 4-4.5 7.5s1.2 5.3 2.3 6.4" />
  </Stroke>
);

export const CollarIcon = (p: IconProps) => (
  <Stroke {...p}>
    <ellipse cx="12" cy="9" rx="8.5" ry="4.5" />
    <path d="M3.5 9v2.5c0 2.5 3.8 4.5 8.5 4.5s8.5-2 8.5-4.5V9" />
    <circle cx="12" cy="19" r="2.2" />
    <path d="M12 16v.8" />
  </Stroke>
);

export const DropletIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z" />
    <path d="M9.2 14.5a2.8 2.8 0 0 0 2.8 2.8" />
  </Stroke>
);

export const BowlIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M3 12h18a9 9 0 0 1-18 0z" />
    <path d="M8 9.5c.5-1.2 1.6-2 3-2M13 8.5c.6-.8 1.5-1.3 2.5-1.3" />
    <path d="M7.5 21h9" />
  </Stroke>
);

export const PlusIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 5v14M5 12h14" />
  </Stroke>
);
