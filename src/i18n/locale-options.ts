export const localeOptions = [
  { code: "ka", short: "GE", label: "ქართული" },
  { code: "en", short: "EN", label: "English" },
  { code: "ru", short: "RU", label: "Русский" },
] as const;

export type Locale = (typeof localeOptions)[number]["code"];

export const localeStorageKey = "vetapp-locale";
