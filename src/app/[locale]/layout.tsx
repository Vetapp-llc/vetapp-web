import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { routing } from "@/i18n/routing";
import { Providers } from "@/components/layout/providers";
import { siteUrl } from "@/lib/site";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "VetApp",
  description: "Veterinary management application",
  metadataBase: new URL(siteUrl),
  icons: { icon: "/images/vetapp-logo.png" },
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  await connection();
  const { locale } = await params;

  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    notFound();
  }

  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider messages={messages}>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
