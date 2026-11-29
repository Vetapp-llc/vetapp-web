import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(
    routing.locales.map((locale) => [locale, new URL(`/${locale}`, siteUrl).toString()]),
  );
  return routing.locales.flatMap((locale) => {
    const suffix = locale === "en" ? "" : `-${locale}`;
    return [
      { url: languages[locale], alternates: { languages } },
      { url: new URL(`/support${suffix}.html`, siteUrl).toString() },
      { url: new URL(`/privacy-policy${suffix}.html`, siteUrl).toString() },
    ];
  });
}
