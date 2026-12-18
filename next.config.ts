import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
const landingPath = "/:locale(ka|en|ru)";
const landingFile = "/landing-assets/:locale(ka|en|ru).html";
const languageScriptHash = createHash("sha256").update(readFileSync("scripts/landing-language.js")).digest("base64");
const landingPolicy = [
  "default-src 'none'",
  `script-src 'sha256-${languageScriptHash}'`,
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // exceljs runs only in the browser (price list / payroll import-export). Its
  // Node entry pulls in unzipper's filesystem and S3 code; use the browser build.
  turbopack: {
    resolveAlias: { exceljs: "exceljs/dist/exceljs.min.js" },
  },
  async rewrites() {
    return { beforeFiles: [{ source: landingPath, destination: "/landing-assets/:locale.html" }] };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      ...[landingPath, landingFile].map((source) => ({
        source,
        headers: [
          { key: "Content-Security-Policy", value: landingPolicy },
          { key: "Vercel-CDN-Cache-Control", value: "public, s-maxage=3600" },
        ],
      })),
      ...["dashboard", "admin", "pet"].map((section) => ({
        source: `/:locale/${section}/:path*`,
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      })),
    ];
  },
};

export default withNextIntl(nextConfig);
