// Public landing page (vet-app.info/{ka,en,ru}). Rendered to static HTML by
// scripts/build-landing-pages.tsx and served from the CDN under a strict CSP:
// no inline styles, no third-party assets, and the only script is the
// language picker. All motion is therefore CSS (see the "Landing" block in
// globals.css): entrance keyframes, loops, and scroll-driven reveals that
// fall back to plain, fully visible content where unsupported or when the
// visitor prefers reduced motion.
import type { ComponentProps, ReactNode } from "react";
import { LandingLocalePicker } from "./landing-locale-picker";
import type { Locale } from "../i18n/locale-options";
import {
  AppleIcon,
  ArrowRightIcon,
  BallIcon,
  BowlIcon,
  BellIcon,
  CalendarIcon,
  CatIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronDownIcon,
  ClinicIcon,
  CollarIcon,
  DropletIcon,
  DogIcon,
  FaceIdIcon,
  GridIcon,
  GroomingIcon,
  HandshakeIcon,
  HomeIcon,
  HotelIcon,
  PassportIcon,
  PawIcon,
  PillIcon,
  PlusIcon,
  SettingsIcon,
  ShopIcon,
  SparkleIcon,
  TaxiIcon,
  TrainingIcon,
  TransferIcon,
  WalkIcon,
} from "./landing-icons";

const APP_STORE_URL = "https://apps.apple.com/app/vetapp/id6444080057";

type Messages = { [key: string]: string | Messages };

type LandingPageProps = {
  locale: Locale;
  messages: Messages;
};

type Icon = (p: ComponentProps<"svg"> & { size?: number }) => ReactNode;

// Tints follow the mobile app's "Other" tab so a service has one colour
// everywhere.
const SERVICES: { key: string; Icon: Icon; tone: string; live?: boolean }[] = [
  { key: "vet", Icon: ClinicIcon, tone: "bg-[#DBEAFE] text-[#0472D8]", live: true },
  { key: "passport", Icon: PassportIcon, tone: "bg-[#E0F2FE] text-[#0369A1]", live: true },
  { key: "grooming", Icon: GroomingIcon, tone: "bg-[#FFEDD5] text-[#C2410C]" },
  { key: "walking", Icon: WalkIcon, tone: "bg-[#DCFCE7] text-[#15803D]" },
  { key: "shop", Icon: ShopIcon, tone: "bg-[#EDE9FE] text-[#7C3AED]" },
  { key: "hotel", Icon: HotelIcon, tone: "bg-[#FEF3C7] text-[#B45309]" },
  { key: "training", Icon: TrainingIcon, tone: "bg-[#FFE4E6] text-[#BE123C]" },
  { key: "taxi", Icon: TaxiIcon, tone: "bg-[#FEF9C3] text-[#A16207]" },
];

const CATEGORY_CARDS = ["vet", "shop", "grooming", "walking", "hotel"].map(
  (key) => SERVICES.find((s) => s.key === key)!,
);

const SHOP_CATEGORIES: { key: string; Icon: Icon; tone: string }[] = [
  { key: "dogFood", Icon: DogIcon, tone: "text-[#0472D8]" },
  { key: "catFood", Icon: CatIcon, tone: "text-[#C2410C]" },
  { key: "meds", Icon: PillIcon, tone: "text-[#7C3AED]" },
  { key: "accessories", Icon: CollarIcon, tone: "text-[#BE123C]" },
  { key: "toys", Icon: BallIcon, tone: "text-[#15803D]" },
  { key: "hygiene", Icon: DropletIcon, tone: "text-[#0369A1]" },
];

// Product cards in the shop preview: a generic food bag per tone.
const SHOP_PRODUCTS: { bag: string; label: string; Icon: Icon }[] = [
  { bag: "from-[#0472D8] to-[#0B4E95]", label: "text-[#0472D8]", Icon: DogIcon },
  { bag: "from-[#F97316] to-[#C2410C]", label: "text-[#C2410C]", Icon: CatIcon },
  { bag: "from-[#22C55E] to-[#15803D]", label: "text-[#15803D]", Icon: DogIcon },
  { bag: "from-[#8B5CF6] to-[#6D28D9]", label: "text-[#6D28D9]", Icon: CatIcon },
  { bag: "from-[#38BDF8] to-[#0369A1]", label: "text-[#0369A1]", Icon: BowlIcon },
];

const FAQ_KEYS = ["free", "soon", "addPet", "share", "privacy"] as const;

function LandingImage({ priority, alt, ...props }: ComponentProps<"img"> & { priority?: boolean }) {
  // The landing illustrations are already shipped as static, optimized assets.
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt={alt} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} {...props} />;
}

export function LandingPage({ locale, messages }: LandingPageProps) {
  const t = (key: string) => {
    let node: string | Messages | undefined = messages;
    for (const part of key.split(".")) {
      node = typeof node === "object" ? node[part] : undefined;
    }
    if (typeof node !== "string") throw new Error(`Missing landing translation: ${locale}.${key}`);
    return node;
  };
  const suffix = locale === "en" ? "" : `-${locale}`;
  const supportHref = `/support${suffix}.html`;

  return (
    <div className="landing min-h-screen overflow-x-clip bg-white text-primary-dark antialiased">
      <div className="lp-progress" aria-hidden="true" />

      {/* ─── NAV ─── */}
      <header className="sticky top-0 z-40 border-b border-[#E6EEF7]/80 bg-white/80 backdrop-blur-xl">
        <nav className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <a href={`/${locale}`} className="flex items-center gap-2" aria-label="VetApp">
            <LandingImage src="/images/vetapp-logo.png" alt="VetApp" priority width={52} height={50} className="invert" />
          </a>
          <div className="hidden items-center gap-7 text-sm font-semibold text-foreground-muted md:flex">
            <a href="#services" className="transition-colors hover:text-primary">{t("nav.services")}</a>
            <a href="#shop" className="transition-colors hover:text-primary">{t("nav.shop")}</a>
            <a href="#features" className="transition-colors hover:text-primary">{t("nav.features")}</a>
            <a href="#clinics" className="transition-colors hover:text-primary">{t("nav.clinics")}</a>
            <a href="#faq" className="transition-colors hover:text-primary">{t("nav.faq")}</a>
          </div>
          <div className="flex items-center gap-2.5">
            <LandingLocalePicker locale={locale} />
            <a
              href={`/${locale}/login`}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white shadow-[0_6px_18px_-6px_rgba(4,114,216,0.7)] transition-all hover:bg-[#0363BD] active:scale-[0.97]"
            >
              {t("nav.logIn")}
            </a>
          </div>
        </nav>
      </header>

      <main>
        {/* ─── HERO ─── */}
        <section className="relative isolate overflow-hidden bg-gradient-to-b from-[#F5FAFF] via-[#EEF6FF] to-white">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
            <div className="lp-blob lp-blob-a" />
            <div className="lp-blob lp-blob-b" />
            <div className="lp-blob lp-blob-c" />
            <div className="absolute inset-0 bg-[url('/images/paw.png')] bg-[length:110px_110px] opacity-[0.035]" />
          </div>

          <div className="mx-auto grid max-w-7xl items-center gap-14 px-4 pt-12 pb-20 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pt-16 lg:pb-24">
            <div className="text-center lg:text-left">
              <span className="lp-in inline-flex items-center gap-2 rounded-full border border-[#CFE3F8] bg-white/80 px-3 py-1.5 text-xs font-bold text-primary shadow-sm">
                <span className="relative flex h-2 w-2">
                  <span className="lp-ping absolute inline-flex h-full w-full rounded-full bg-[#22C55E]" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#22C55E]" />
                </span>
                {t("hero.badge")}
              </span>

              <h1 className="lp-in lp-d1 mt-6 text-[2.4rem] font-extrabold leading-[1.12] tracking-tight sm:text-[3.4rem] lg:text-[2.85rem]">
                {t("hero.title1")}{" "}
                <span className="lp-gradient-text">{t("hero.title2")}</span>
                <br className="hidden sm:block" /> {t("hero.title3")}
              </h1>

              <p className="lp-in lp-d2 mx-auto mt-6 max-w-xl text-lg leading-relaxed text-foreground-muted/80 lg:mx-0">
                {t("hero.desc")}
              </p>

              <div className="lp-in lp-d3 mt-9 flex flex-col items-center gap-4 sm:flex-row sm:justify-center lg:justify-start">
                <AppStoreButton line1={t("appStore.line1")} line2={t("appStore.line2")} />
                <a
                  href="#services"
                  className="group inline-flex items-center gap-2 rounded-2xl border border-[#CFE3F8] bg-white px-6 py-4 text-sm font-bold text-primary-dark transition-all hover:border-primary hover:text-primary"
                >
                  {t("hero.secondary")}
                  <ArrowRightIcon size={16} className="transition-transform group-hover:translate-x-1" />
                </a>
              </div>

              <ul className="lp-in lp-d4 mt-10 flex flex-wrap justify-center gap-x-6 gap-y-3 text-sm font-semibold text-foreground-muted/80 lg:justify-start">
                {(["trust1", "trust2", "trust3"] as const).map((k) => (
                  <li key={k} className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
                      <CheckIcon size={13} strokeWidth={2.6} />
                    </span>
                    {t(`hero.${k}`)}
                  </li>
                ))}
              </ul>
            </div>

            {/* Phone mockup with floating cards */}
            <div className="relative mx-auto w-full max-w-[420px] lg:max-w-none">
              <div className="lp-in lp-d2 lp-hero-phone relative mx-auto w-[270px] sm:w-[300px]">
                <PhoneMockup t={t} />
              </div>

              <FloatCard className="lp-float-a left-0 top-[24%] max-sm:hidden sm:left-auto sm:right-[calc(50%+96px)]" tone="bg-[#FFEDD5] text-[#C2410C]" Icon={GroomingIcon}
                title={t("hero.card1Title")} sub={t("hero.card1Sub")} />
              <FloatCard className="lp-float-b right-0 top-[52%] sm:left-[calc(50%+92px)] sm:right-auto" tone="bg-[#DCFCE7] text-[#15803D]" Icon={WalkIcon}
                title={t("hero.card2Title")} sub={t("hero.card2Sub")} />
              <FloatCard className="lp-float-c bottom-[5%] left-[2%] sm:left-auto sm:right-[calc(50%+80px)]" tone="bg-[#DBEAFE] text-primary" Icon={CheckCircleIcon}
                title={t("hero.card3Title")} sub={t("hero.card3Sub")} />

              <div aria-hidden="true" className="lp-orbit pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[460px] w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#B9D6F5]">
                <span className="lp-orbit-dot absolute -top-3 left-1/2 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full bg-white text-primary shadow-md">
                  <PawIcon size={14} />
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ─── CATEGORIES ─── */}
        <section aria-label={t("services.eyebrow")} className="relative z-10 -mt-10 px-4 sm:px-6">
          <ul className="lp-reveal mx-auto flex max-w-5xl snap-x gap-3 overflow-x-auto px-1 pb-4 pt-3 sm:justify-center sm:gap-4 [scrollbar-width:none]">
            {CATEGORY_CARDS.map(({ key, Icon, tone }, i) => (
              <li key={key} className="shrink-0 snap-start">
                <a
                  href="#services"
                  className={`lp-cat group relative flex h-32 w-32 flex-col items-center justify-center gap-3 rounded-3xl bg-white text-center shadow-[0_16px_36px_-18px_rgba(1,34,65,0.45)] ring-1 transition-all duration-300 hover:-translate-y-2 sm:h-36 sm:w-36 ${
                    i === 0 ? "ring-2 ring-primary" : "ring-[#E6EEF7]"
                  } lp-cat-${i}`}
                >
                  {i > 0 && (
                    <span className="absolute -right-1.5 -top-2 rounded-full bg-primary px-2 py-0.5 text-[0.6rem] font-bold text-white shadow">
                      {t("services.soon")}
                    </span>
                  )}
                  <span className={`lp-icon flex h-12 w-12 items-center justify-center rounded-2xl ${tone}`}>
                    <Icon size={26} />
                  </span>
                  <span className="px-2 text-[0.8rem] font-extrabold leading-tight text-primary-dark">{t(`services.${key}.title`)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* ─── SERVICES ─── */}
        <section id="services" className="scroll-mt-20 px-4 pb-24 pt-16 sm:px-6 lg:pb-28 lg:pt-20">
          <div className="mx-auto max-w-7xl">
            <div className="lp-reveal mx-auto max-w-2xl text-center">
              <Eyebrow>{t("services.eyebrow")}</Eyebrow>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.6rem] lg:leading-tight">
                {t("services.title")}
              </h2>
              <p className="mt-4 text-base leading-relaxed text-foreground-muted/75">{t("services.desc")}</p>
            </div>

            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SERVICES.map(({ key, Icon, tone, live }) => (
                <article
                  key={key}
                  className={`lp-reveal lp-card group relative overflow-hidden rounded-3xl border p-6 transition-all duration-300 hover:-translate-y-1.5 ${
                    live
                      ? "border-[#CFE3F8] bg-gradient-to-br from-white to-[#F1F7FE] hover:shadow-[0_24px_50px_-24px_rgba(4,114,216,0.45)]"
                      : "border-[#EEF2F6] bg-[#FBFCFE] hover:shadow-[0_24px_50px_-28px_rgba(1,34,65,0.35)]"
                  }`}
                >
                  <span
                    className={`absolute right-4 top-4 rounded-full px-2.5 py-1 text-[0.68rem] font-bold ${
                      live ? "bg-[#DCFCE7] text-[#15803D]" : "bg-primary text-white"
                    }`}
                  >
                    {live ? t("services.live") : t("services.soon")}
                  </span>
                  <span className={`lp-icon flex h-14 w-14 items-center justify-center rounded-2xl ${tone}`}>
                    <Icon size={28} />
                  </span>
                  <h3 className="mt-5 text-lg font-extrabold">{t(`services.${key}.title`)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-foreground-muted/75">{t(`services.${key}.desc`)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ─── SHOP PREVIEW ─── */}
        <section id="shop" className="scroll-mt-20 bg-[#F3F8FE] px-4 py-24 sm:px-6 lg:py-28">
          <div className="mx-auto max-w-7xl">
            <div className="lp-reveal flex flex-col items-center gap-6 text-center lg:flex-row lg:items-end lg:justify-between lg:text-left">
              <div className="max-w-2xl">
                <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#7C3AED] shadow-sm">
                  <ShopIcon size={14} />
                  {t("shop.eyebrow")}
                </span>
                <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.6rem] lg:leading-tight">{t("shop.title")}</h2>
                <p className="mt-4 text-base leading-relaxed text-foreground-muted/75">{t("shop.desc")}</p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-bold text-primary shadow-sm ring-1 ring-[#DCE9F7]">
                <BellIcon size={17} className="lp-ring-self" />
                {t("shop.notify")}
              </span>
            </div>

            <ul className="lp-reveal mt-10 flex flex-wrap justify-center gap-2.5 lg:justify-start">
              {SHOP_CATEGORIES.map(({ key, Icon, tone }) => (
                <li
                  key={key}
                  className="group inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-bold shadow-[0_8px_20px_-14px_rgba(1,34,65,0.4)] ring-1 ring-[#E1ECF8] transition-transform hover:-translate-y-0.5"
                >
                  <Icon size={18} className={`${tone} transition-transform group-hover:scale-110`} />
                  {t(`shop.cats.${key}`)}
                </li>
              ))}
            </ul>

            <div aria-hidden="true" className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
              {SHOP_PRODUCTS.map(({ bag, label, Icon }, i) => (
                <div key={i} className={`lp-reveal group relative rounded-3xl bg-white p-4 ring-1 ring-[#E6EEF7] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_24px_44px_-26px_rgba(1,34,65,0.45)] ${i === 4 ? "max-lg:hidden" : ""}`}>
                  <span className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#E8F2FD] text-primary transition-transform group-hover:rotate-90">
                    <PlusIcon size={16} strokeWidth={2.4} />
                  </span>
                  <div className="flex h-36 items-end justify-center rounded-2xl bg-[#F7FAFD] pb-3">
                    <div className={`lp-bag relative h-28 w-20 rounded-b-xl rounded-t-md bg-gradient-to-b ${bag} shadow-[0_14px_20px_-12px_rgba(1,34,65,0.6)] lp-bag-${i % 3}`}>
                      <div className="absolute inset-x-0 top-0 h-3 rounded-t-md bg-black/15" />
                      <div className={`absolute left-1/2 top-8 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full bg-white ${label}`}>
                        <Icon size={22} />
                      </div>
                      <div className="absolute inset-x-3 bottom-4 h-1.5 rounded-full bg-white/50" />
                    </div>
                  </div>
                  <div className="mt-4 space-y-2">
                    <div className="lp-shimmer h-3 w-1/2 rounded-full" />
                    <div className="lp-shimmer h-2.5 w-full rounded-full" />
                    <div className="lp-shimmer h-2.5 w-3/4 rounded-full" />
                  </div>
                  <span className="absolute bottom-4 right-4 rounded-full bg-primary px-2 py-0.5 text-[0.6rem] font-bold text-white">{t("services.soon")}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── FEATURES (bento) ─── */}
        <section id="features" className="scroll-mt-20 bg-gradient-to-b from-white via-[#F4F9FF] to-white px-4 py-24 sm:px-6 lg:py-28">
          <div className="mx-auto max-w-7xl">
            <div className="lp-reveal mx-auto max-w-2xl text-center">
              <Eyebrow>{t("features.eyebrow")}</Eyebrow>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.6rem] lg:leading-tight">
                {t("features.title")}
              </h2>
              <p className="mt-4 text-base leading-relaxed text-foreground-muted/75">{t("features.desc")}</p>
            </div>

            <div className="mt-14 grid gap-4 md:grid-cols-6">
              {/* Passport — large */}
              <article className="lp-reveal relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[#0B4E95] p-7 text-white md:col-span-6 lg:col-span-3 lg:row-span-2">
                <div aria-hidden="true" className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
                <div aria-hidden="true" className="absolute -bottom-20 right-10 h-44 w-44 rounded-full bg-white/5" />
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
                  <PassportIcon size={24} />
                </span>
                <h3 className="mt-5 text-2xl font-extrabold">{t("features.passport.title")}</h3>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-white/80">{t("features.passport.desc")}</p>

                <div className="relative mt-8 rounded-2xl bg-white p-5 text-primary-dark shadow-2xl lg:mt-12">
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F2FD] text-primary">
                      <DogIcon size={26} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-extrabold">{t("mock.petName")}</p>
                      <p className="text-xs text-foreground-muted/70">{t("mock.petBreed")}</p>
                    </div>
                    <span className="rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[0.68rem] font-bold text-[#15803D]">
                      {t("mock.active")}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-[#F3F8FE] p-3">
                      <p className="text-foreground-muted/60">{t("mock.chip")}</p>
                      <p className="mt-0.5 font-bold tracking-wider">985 112 004 731</p>
                    </div>
                    <div className="rounded-xl bg-[#F3F8FE] p-3">
                      <p className="text-foreground-muted/60">{t("mock.rabies")}</p>
                      <p className="mt-0.5 flex items-center gap-1 font-bold text-[#15803D]">
                        <CheckIcon size={13} strokeWidth={2.6} /> {t("mock.done")}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between rounded-xl border border-dashed border-[#B9D6F5] px-4 py-3">
                    <span className="text-xs font-semibold text-foreground-muted/70">{t("mock.pin")}</span>
                    <span className="flex gap-1.5">
                      {["4", "8", "1", "9", "0", "6"].map((d, i) => (
                        <span key={i} className="lp-pin flex h-8 w-6 items-center justify-center rounded-md bg-[#E8F2FD] text-sm font-extrabold text-primary">
                          {d}
                        </span>
                      ))}
                    </span>
                  </div>
                </div>
              </article>

              <FeatureTile className="md:col-span-3 lg:col-span-3" Icon={BellIcon} iconClass="lp-ring bg-[#FFEDD5] text-[#C2410C]"
                title={t("features.reminders.title")} desc={t("features.reminders.desc")}>
                <div className="mt-5 space-y-2">
                  <MiniRow Icon={BellIcon} tone="bg-[#FFEDD5] text-[#C2410C]" title={t("mock.reminder1")} sub={t("mock.reminder1Sub")} />
                  <MiniRow Icon={PillIcon} tone="bg-[#EDE9FE] text-[#7C3AED]" title={t("mock.reminder2")} sub={t("mock.reminder2Sub")} />
                </div>
              </FeatureTile>

              <FeatureTile className="md:col-span-6 lg:col-span-3" Icon={CalendarIcon} iconClass="bg-[#DBEAFE] text-primary"
                title={t("features.calendar.title")} desc={t("features.calendar.desc")}>
                <MiniCalendar />
              </FeatureTile>
              <FeatureTile row className="md:col-span-3" Icon={FaceIdIcon} iconClass="bg-[#DCFCE7] text-[#15803D]"
                title={t("features.secure.title")} desc={t("features.secure.desc")} />
              <FeatureTile row className="md:col-span-3" Icon={TransferIcon} iconClass="bg-[#FFE4E6] text-[#BE123C]"
                title={t("features.transfer.title")} desc={t("features.transfer.desc")} />
            </div>
          </div>
        </section>

        {/* ─── HOW IT WORKS ─── */}
        <section className="px-4 py-24 sm:px-6 lg:py-28">
          <div className="mx-auto max-w-6xl">
            <div className="lp-reveal mx-auto max-w-2xl text-center">
              <Eyebrow>{t("steps.eyebrow")}</Eyebrow>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("steps.title")}</h2>
            </div>
            <ol className="relative mt-16 grid gap-10 md:grid-cols-3 md:gap-6">
              <div aria-hidden="true" className="absolute left-[16%] right-[16%] top-9 hidden h-0.5 overflow-hidden rounded bg-[#E6EEF7] md:block">
                <div className="lp-line h-full w-full origin-left bg-gradient-to-r from-primary to-[#38BDF8]" />
              </div>
              {(["1", "2", "3"] as const).map((n, i) => {
                const StepIcon = [AppleIcon, PawIcon, SparkleIcon][i];
                return (
                  <li key={n} className="lp-reveal relative flex flex-col items-center text-center">
                    <span className="relative flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-3xl bg-white text-primary shadow-[0_14px_34px_-14px_rgba(4,114,216,0.55)] ring-1 ring-[#E1ECF8]">
                      <StepIcon size={28} />
                      <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-white ring-4 ring-white">
                        {n}
                      </span>
                    </span>
                    <h3 className="mt-6 text-lg font-extrabold">{t(`steps.s${n}.title`)}</h3>
                    <p className="mt-2 max-w-xs text-sm leading-relaxed text-foreground-muted/75">{t(`steps.s${n}.desc`)}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* ─── PARTNERS ─── */}
        <section className="px-4 pb-24 sm:px-6 lg:pb-28">
          <div className="lp-reveal relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#FFF7ED] via-[#FFFBF5] to-[#F0FDF4] p-6 ring-1 ring-[#F3E8D8] sm:p-12">
            <div className="grid items-center gap-10 lg:grid-cols-2">
              <div>
                <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#C2410C] shadow-sm">
                  <HandshakeIcon size={14} />
                  {t("partners.eyebrow")}
                </span>
                <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("partners.title")}</h2>
                <p className="mt-4 max-w-lg text-base leading-relaxed text-foreground-muted/80">{t("partners.desc")}</p>
                <a
                  href={supportHref}
                  className="group mt-8 inline-flex items-center gap-2 rounded-2xl bg-[#C2410C] px-6 py-3.5 text-sm font-bold text-white shadow-[0_12px_28px_-12px_rgba(194,65,12,0.8)] transition-all hover:-translate-y-0.5 hover:bg-[#A8380A]"
                >
                  {t("partners.cta")}
                  <ArrowRightIcon size={16} className="transition-transform group-hover:translate-x-1" />
                </a>
              </div>
              <div className="flex flex-wrap justify-center gap-3 lg:justify-end">
                {SERVICES.filter((s) => !s.live).map(({ key, Icon, tone }, i) => (
                  <span
                    key={key}
                    className={`lp-bob inline-flex items-center gap-2 rounded-2xl bg-white px-3 py-2.5 text-[0.8rem] font-bold sm:gap-2.5 sm:px-4 sm:py-3 sm:text-sm shadow-[0_10px_24px_-14px_rgba(1,34,65,0.35)] lp-bob-${i % 3}`}
                  >
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>
                      <Icon size={19} />
                    </span>
                    {t(`partners.who.${key}`)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ─── CLINICS ─── */}
        <section id="clinics" className="relative isolate scroll-mt-20 overflow-hidden bg-[#06213F] px-4 py-24 text-white sm:px-6 lg:py-28">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
            <div className="lp-blob lp-blob-dark-a" />
            <div className="lp-blob lp-blob-dark-b" />
          </div>
          <div className="mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2">
            <div className="lp-reveal">
              <Eyebrow light>{t("clinics.eyebrow")}</Eyebrow>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.6rem] lg:leading-tight">
                {t("clinics.title")}
              </h2>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-white/70">{t("clinics.desc")}</p>
              <ul className="mt-8 grid gap-3 sm:grid-cols-2">
                {(["p1", "p2", "p3", "p4"] as const).map((k) => (
                  <li key={k} className="flex items-start gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#38BDF8]/20 text-[#7DD3FC]">
                      <CheckIcon size={14} strokeWidth={2.6} />
                    </span>
                    <span className="text-sm font-semibold text-white/90">{t(`clinics.${k}`)}</span>
                  </li>
                ))}
              </ul>
              <a
                href={`/${locale}/login`}
                className="group mt-9 inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-primary-dark transition-all hover:-translate-y-0.5 hover:shadow-[0_14px_40px_-10px_rgba(56,189,248,0.6)]"
              >
                {t("clinics.cta")}
                <ArrowRightIcon size={16} className="transition-transform group-hover:translate-x-1" />
              </a>
            </div>
            <div className="lp-reveal lp-tilt relative">
              <ClinicMockup t={t} />
            </div>
          </div>
        </section>

        {/* ─── FAQ ─── */}
        <section id="faq" className="scroll-mt-20 px-4 py-24 sm:px-6 lg:py-28">
          <div className="mx-auto max-w-3xl">
            <div className="lp-reveal text-center">
              <Eyebrow>{t("faq.eyebrow")}</Eyebrow>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("faq.title")}</h2>
            </div>
            <div className="mt-12 space-y-3">
              {FAQ_KEYS.map((k) => (
                <details key={k} className="lp-reveal lp-faq group rounded-2xl border border-[#E6EEF7] bg-white px-5 transition-colors open:border-[#CFE3F8] open:bg-[#F7FBFF]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left font-bold [&::-webkit-details-marker]:hidden">
                    {t(`faq.${k}.q`)}
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F2FD] text-primary transition-transform duration-300 group-open:rotate-180">
                      <ChevronDownIcon size={18} />
                    </span>
                  </summary>
                  <p className="pb-5 text-sm leading-relaxed text-foreground-muted/80">{t(`faq.${k}.a`)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ─── DOWNLOAD ─── */}
        <section className="px-4 pb-24 sm:px-6">
          <div className="lp-reveal relative isolate mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#38A8F5] via-primary to-[#0B4E95] px-6 pt-12 text-white sm:px-12 lg:pt-14">
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[url('/images/paw.png')] bg-[length:90px_90px] opacity-[0.07] invert" />
            <div aria-hidden="true" className="lp-blob lp-blob-cta" />
            <div className="grid items-center gap-10 lg:grid-cols-[1.25fr_0.75fr]">
              <div className="pb-12 text-center lg:pb-14 lg:text-left">
                <h2 className="text-3xl font-extrabold tracking-tight sm:text-[2.6rem] sm:leading-tight">{t("cta.title")}</h2>
                <p className="mx-auto mt-4 max-w-xl text-base text-white/80 lg:mx-0">{t("cta.desc")}</p>
                <div className="mt-9 flex flex-col items-center gap-6 sm:flex-row lg:items-center">
                  <div className="relative hidden rounded-3xl bg-white p-4 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.5)] sm:block">
                    <LandingImage src="/images/app-store-qr.svg" alt={t("cta.qrAlt")} width={112} height={112} className="block h-28 w-28" />
                    <span aria-hidden="true" className="lp-scan absolute inset-x-3 top-3 h-0.5 rounded-full bg-[#38BDF8] shadow-[0_0_12px_2px_rgba(56,189,248,0.8)]" />
                    <span aria-hidden="true" className="absolute left-1.5 top-1.5 h-5 w-5 rounded-tl-xl border-l-[3px] border-t-[3px] border-primary" />
                    <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-5 w-5 rounded-tr-xl border-r-[3px] border-t-[3px] border-primary" />
                    <span aria-hidden="true" className="absolute bottom-1.5 left-1.5 h-5 w-5 rounded-bl-xl border-b-[3px] border-l-[3px] border-primary" />
                    <span aria-hidden="true" className="absolute bottom-1.5 right-1.5 h-5 w-5 rounded-br-xl border-b-[3px] border-r-[3px] border-primary" />
                  </div>
                  <div className="flex flex-col items-center gap-3 sm:items-start">
                    <p className="hidden max-w-[14rem] text-sm font-semibold text-white/85 sm:block">{t("cta.scan")}</p>
                    <AppStoreButton line1={t("appStore.line1")} line2={t("appStore.line2")} dark={false} />
                  </div>
                </div>
              </div>
              <div className="relative mx-auto h-[300px] w-[260px] self-end overflow-hidden sm:h-[340px] lg:h-[360px]">
                <div className="lp-peek absolute inset-x-0 top-0">
                  <PhoneMockup t={t} />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ─── FOOTER ─── */}
      <footer className="bg-primary px-4 pb-8 pt-14 text-white sm:px-6">
        <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <LandingImage src="/images/vetapp-logo.png" alt="VetApp" width={64} height={62} />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/75">{t("footer.tagline")}</p>
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-white/55">{t("footer.product")}</p>
            <ul className="mt-4 space-y-2.5 text-sm font-semibold text-white/90">
              <li><a href="#services" className="hover:text-white hover:underline">{t("nav.services")}</a></li>
              <li><a href={`/${locale}/pin`} className="hover:text-white hover:underline">{t("footer.petPin")}</a></li>
              <li><a href={`/${locale}/login`} className="hover:text-white hover:underline">{t("footer.clinicPortal")}</a></li>
              <li><a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" className="hover:text-white hover:underline">{t("footer.downloadIos")} ↗</a></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-white/55">{t("footer.company")}</p>
            <ul className="mt-4 space-y-2.5 text-sm font-semibold text-white/90">
              <li><a href={supportHref} className="hover:text-white hover:underline">{t("footer.support")}</a></li>
              <li><a href={`/privacy-policy${suffix}.html`} className="hover:text-white hover:underline">{t("footer.privacy")}</a></li>
              <li><a href={supportHref} className="hover:text-white hover:underline">{t("partners.eyebrow")}</a></li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-12 flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-white/20 pt-6 text-xs text-white/65">
          <p>&copy; {new Date().getFullYear()} VetApp</p>
          <p className="flex items-center gap-1.5">
            <PawIcon size={12} /> {t("footer.madeIn")}
          </p>
        </div>
      </footer>
    </div>
  );
}

function AppStoreButton({ line1, line2, dark = true }: { line1: string; line2: string; dark?: boolean }) {
  return (
    <a
      href={APP_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`group inline-flex items-center gap-3 rounded-2xl px-5 py-3 transition-all hover:-translate-y-0.5 active:scale-[0.98] ${
        dark
          ? "bg-[#0B1220] text-white shadow-[0_12px_30px_-10px_rgba(1,34,65,0.6)] hover:shadow-[0_18px_40px_-12px_rgba(1,34,65,0.7)]"
          : "bg-white text-[#0B1220] shadow-[0_12px_30px_-10px_rgba(0,0,0,0.35)]"
      }`}
    >
      <AppleIcon size={26} className="transition-transform group-hover:-rotate-6" />
      <span className="flex flex-col text-left leading-tight">
        <span className="text-[0.68rem] font-medium opacity-75">{line1}</span>
        <span className="text-[1.05rem] font-bold tracking-tight">{line2}</span>
      </span>
    </a>
  );
}

function Eyebrow({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <span
      className={`mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold tracking-wide ${
        light ? "bg-white/10 text-[#9CCBFF] ring-1 ring-white/15" : "bg-[#E8F2FD] text-primary"
      }`}
    >
      <PawIcon size={13} />
      {children}
    </span>
  );
}

function FloatCard({ className, tone, Icon, title, sub }: { className: string; tone: string; Icon: Icon; title: string; sub: string }) {
  return (
    <div
      aria-hidden="true"
      className={`absolute z-10 flex w-max items-center gap-2.5 rounded-2xl bg-white/95 p-2.5 pr-3.5 shadow-[0_18px_40px_-16px_rgba(1,34,65,0.35)] ring-1 ring-[#E6EEF7] backdrop-blur ${className}`}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
        <Icon size={18} />
      </span>
      <span className="min-w-0">
        <span className="block whitespace-nowrap text-[0.72rem] font-extrabold text-primary-dark">{title}</span>
        <span className="block whitespace-nowrap text-[0.62rem] text-foreground-muted/70">{sub}</span>
      </span>
    </div>
  );
}

function FeatureTile({
  className,
  Icon,
  iconClass,
  title,
  desc,
  children,
  row,
}: {
  row?: boolean;
  className: string;
  Icon: Icon;
  iconClass: string;
  title: string;
  desc: string;
  children?: ReactNode;
}) {
  return (
    <article className={`lp-reveal group rounded-3xl border border-[#E6EEF7] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-28px_rgba(1,34,65,0.35)] ${row ? "flex items-center gap-5" : ""} ${className}`}>
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${iconClass}`}>
        <Icon size={24} />
      </span>
      <div>
        <h3 className={`${row ? "" : "mt-5"} text-lg font-extrabold`}>{title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-foreground-muted/75">{desc}</p>
      </div>
      {children}
    </article>
  );
}

function MiniRow({ Icon, tone, title, sub }: { Icon: Icon; tone: string; title: string; sub: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-[#F7FAFD] p-3 ring-1 ring-[#EEF2F6]">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
        <Icon size={18} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold">{title}</span>
        <span className="block truncate text-xs text-foreground-muted/70">{sub}</span>
      </span>
    </div>
  );
}

function MiniCalendar() {
  // A two-week strip with procedure dots, like the app's calendar tab.
  const dots: Record<number, string[]> = { 3: ["bg-primary"], 6: ["bg-[#F97316]", "bg-primary"], 10: ["bg-[#22C55E]"], 12: ["bg-[#8B5CF6]"] };
  return (
    <div aria-hidden="true" className="mt-5 grid grid-cols-7 gap-1.5 text-center text-[0.7rem] font-bold text-foreground-muted/70">
      {Array.from({ length: 14 }, (_, i) => (
        <span key={i} className={`flex h-10 flex-col items-center justify-center rounded-lg ${i === 6 ? "bg-primary text-white" : "bg-[#F3F8FE]"}`}>
          {i + 7}
          <span className="mt-0.5 flex h-1 gap-0.5">
            {(dots[i] ?? []).map((c, j) => (
              <span key={j} className={`h-1 w-1 rounded-full ${i === 6 ? "bg-white" : c}`} />
            ))}
          </span>
        </span>
      ))}
    </div>
  );
}

function PhoneMockup({ t }: { t: (key: string) => string }) {
  const tiles: { key: string; Icon: Icon; tone: string }[] = [
    { key: "vet", Icon: ClinicIcon, tone: "bg-[#DBEAFE] text-[#0472D8]" },
    { key: "grooming", Icon: GroomingIcon, tone: "bg-[#FFEDD5] text-[#C2410C]" },
    { key: "walking", Icon: WalkIcon, tone: "bg-[#DCFCE7] text-[#15803D]" },
    { key: "shop", Icon: ShopIcon, tone: "bg-[#EDE9FE] text-[#7C3AED]" },
  ];
  return (
    <div aria-hidden="true" className="relative rounded-[2.6rem] bg-[#0B1220] p-[10px] shadow-[0_50px_90px_-30px_rgba(1,34,65,0.55)] ring-1 ring-black/10">
      <div className="relative overflow-hidden rounded-[2.05rem] bg-[#F6F9FC]">
        {/* Dynamic island */}
        <div className="absolute left-1/2 top-2 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-[#0B1220]" />
        {/* Cycling notifications */}
        <div className="lp-toast lp-toast-a absolute inset-x-2.5 top-10 z-30 flex items-center gap-2.5 rounded-2xl bg-white/95 p-2.5 shadow-lg ring-1 ring-black/5 backdrop-blur">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white"><BellIcon size={16} /></span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[0.68rem] font-extrabold text-primary-dark">{t("mock.toast1Title")}</span>
            <span className="block truncate text-[0.62rem] text-foreground-muted/80">{t("mock.toast1Body")}</span>
          </span>
        </div>
        <div className="lp-toast lp-toast-b absolute inset-x-2.5 top-10 z-30 flex items-center gap-2.5 rounded-2xl bg-white/95 p-2.5 shadow-lg ring-1 ring-black/5 backdrop-blur">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F97316] text-white"><GroomingIcon size={16} /></span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[0.68rem] font-extrabold text-primary-dark">{t("mock.toast2Title")}</span>
            <span className="block truncate text-[0.62rem] text-foreground-muted/80">{t("mock.toast2Body")}</span>
          </span>
        </div>

        <div className="px-4 pb-3 pt-11">
          <p className="text-[0.62rem] font-semibold text-foreground-muted/60">{t("mock.hello")}</p>
          <p className="text-base font-extrabold text-primary-dark">{t("mock.myPets")}</p>

          {/* Pet card */}
          <div className="mt-3 rounded-2xl bg-gradient-to-br from-primary to-[#0B4E95] p-3.5 text-white shadow-[0_14px_28px_-14px_rgba(4,114,216,0.9)]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20"><DogIcon size={22} /></span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-sm font-extrabold">{t("mock.petName")}</span>
                <span className="block text-[0.62rem] text-white/75">{t("mock.petBreed")}</span>
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-white/15 px-2.5 py-2">
              <CalendarIcon size={14} />
              <span className="min-w-0 flex-1 text-[0.62rem] font-semibold leading-snug">{t("mock.next")}</span>
            </div>
          </div>

          {/* Second pet */}
          <div className="mt-2 flex items-center gap-2.5 rounded-2xl bg-white p-2.5 ring-1 ring-[#EEF2F6]">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFEDD5] text-[#C2410C]"><CatIcon size={18} /></span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-xs font-extrabold text-primary-dark">{t("mock.pet2Name")}</span>
              <span className="block text-[0.58rem] text-foreground-muted/70">{t("mock.pet2Breed")}</span>
            </span>
            <CheckCircleIcon size={16} className="text-[#22C55E]" />
          </div>

          {/* Services */}
          <p className="mt-4 text-[0.7rem] font-extrabold text-primary-dark">{t("mock.services")}</p>
          <div className="mt-2 space-y-1.5">
            <div className="flex items-center gap-2.5 rounded-xl bg-white p-2 ring-1 ring-[#EEF2F6]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DBEAFE] text-primary"><ClinicIcon size={16} /></span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[0.68rem] font-extrabold text-primary-dark">{t("services.vet.title")}</span>
                <span className="block truncate text-[0.56rem] text-foreground-muted/70">{t("mock.vetSub")}</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl bg-white p-2 ring-1 ring-[#EEF2F6]">
              <span className="flex shrink-0 -space-x-2">
                {tiles.slice(1).map(({ key, Icon, tone }) => (
                  <span key={key} className={`flex h-7 w-7 items-center justify-center rounded-full ring-2 ring-white ${tone}`}><Icon size={13} /></span>
                ))}
              </span>
              <span className="min-w-0 flex-1 text-[0.6rem] font-extrabold leading-tight text-primary-dark">{t("mock.newServices")}</span>
              <span className="rounded-full bg-primary px-1.5 py-0.5 text-[0.5rem] font-bold text-white">{t("services.soon")}</span>
            </div>
          </div>
        </div>

        {/* Tab bar */}
        <div className="mt-1 flex items-center justify-around border-t border-[#EEF2F6] bg-white px-3 pb-4 pt-2.5">
          <HomeIcon size={18} className="text-primary" />
          <CalendarIcon size={18} className="text-gray-400" />
          <GridIcon size={18} className="text-gray-400" />
          <SettingsIcon size={18} className="text-gray-400" />
        </div>
      </div>
    </div>
  );
}

function ClinicMockup({ t }: { t: (key: string) => string }) {
  // Simplified clinic portal: today's visits and a weekly chart.
  const rows: { key: string; Icon: Icon; tone: string; status: string }[] = [
    { key: "r1", Icon: DogIcon, tone: "bg-[#E8F2FD] text-primary", status: "bg-[#DCFCE7] text-[#15803D]" },
    { key: "r2", Icon: CatIcon, tone: "bg-[#FFEDD5] text-[#C2410C]", status: "bg-[#DBEAFE] text-primary" },
    { key: "r3", Icon: DogIcon, tone: "bg-[#DCFCE7] text-[#15803D]", status: "bg-[#FEF3C7] text-[#B45309]" },
  ];
  const bars = ["h-[40%]", "h-[62%]", "h-[48%]", "h-[80%]", "h-[66%]", "h-[92%]", "h-[54%]"];
  return (
    <div
      role="img"
      aria-label={t("dash.alt")}
      className="overflow-hidden rounded-2xl bg-[#F6F9FC] text-primary-dark shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)] ring-1 ring-white/20"
    >
      <div className="flex items-center gap-1.5 border-b border-[#E6EEF7] bg-white px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
        <span className="ml-3 rounded-md bg-[#F3F6FA] px-3 py-0.5 text-[0.65rem] text-gray-400">vet-app.info/dashboard</span>
      </div>
      <div className="flex">
        <div className="hidden flex-col items-center gap-4 border-r border-[#E6EEF7] bg-white px-3 py-4 text-gray-400 sm:flex">
          <PawIcon size={18} className="text-primary" />
          <HomeIcon size={17} className="text-primary" />
          <CalendarIcon size={17} />
          <ClinicIcon size={17} />
          <SettingsIcon size={17} />
        </div>
        <div className="min-w-0 flex-1 p-4">
          <p className="text-sm font-extrabold">{t("dash.title")}</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(["visits", "patients", "vaccines"] as const).map((k, i) => (
              <div key={k} className="rounded-xl bg-white p-2.5 ring-1 ring-[#EEF2F6]">
                <p className="truncate text-[0.6rem] font-semibold text-foreground-muted/60">{t(`dash.${k}`)}</p>
                <p className="mt-0.5 text-lg font-extrabold">{["12", "3", "7"][i]}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-1.5">
            {rows.map(({ key, Icon, tone, status }, i) => (
              <div key={key} className={`lp-row flex items-center gap-2.5 rounded-xl bg-white p-2 ring-1 ring-[#EEF2F6] lp-row-${i}`}>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon size={16} /></span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-xs font-extrabold">{t(`dash.${key}.pet`)}</span>
                  <span className="block truncate text-[0.6rem] text-foreground-muted/70">{t(`dash.${key}.proc`)}</span>
                </span>
                <span className="text-[0.6rem] font-semibold text-foreground-muted/60">{["10:00", "11:30", "12:15"][i]}</span>
                <span className={`rounded-full px-2 py-0.5 text-[0.55rem] font-bold ${status}`}>{t(`dash.${key}.status`)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-xl bg-white p-3 ring-1 ring-[#EEF2F6]">
            <p className="text-[0.6rem] font-semibold text-foreground-muted/60">{t("dash.week")}</p>
            <div className="mt-2 flex h-16 items-end gap-2">
              {bars.map((h, i) => (
                <span key={i} className={`lp-bar flex-1 rounded-t-md ${i === 5 ? "bg-primary" : "bg-[#CFE3F8]"} ${h}`} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
