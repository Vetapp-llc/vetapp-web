import { localeOptions, localeStorageKey, type Locale } from "../i18n/locale-options";

export function LandingLocalePicker({ locale }: { locale: Locale }) {
  const current = localeOptions.find((option) => option.code === locale);

  return (
    <details className="group relative" data-landing-language data-storage-key={localeStorageKey}>
      <summary
        aria-label="Select language"
        className="flex h-8 list-none items-center gap-1.5 rounded-full border border-gray-200 bg-gray-100 px-3 text-xs font-bold text-gray-600 transition-colors hover:bg-gray-200 cursor-pointer [&::-webkit-details-marker]:hidden"
      >
        {current?.short}
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true"
          className="transition-transform duration-200 group-open:rotate-180">
          <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <ul className="absolute right-0 z-50 mt-1.5 min-w-[140px] overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg">
        {localeOptions.map((option) => (
          <li key={option.code}>
            <a
              href={`/${option.code}`}
              hrefLang={option.code}
              lang={option.code}
              data-landing-locale={option.code}
              aria-current={locale === option.code ? "page" : undefined}
              className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-gray-50 ${locale === option.code ? "font-semibold text-primary" : "text-gray-600"}`}
            >
              {option.label}
              <span className="text-[0.625rem] font-bold text-gray-400">{option.short}</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
