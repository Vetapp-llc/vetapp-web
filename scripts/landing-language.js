(() => {
  const picker = document.querySelector("[data-landing-language]");
  const links = Array.from(picker.querySelectorAll("[data-landing-locale]"));
  const storageKey = picker.dataset.storageKey;
  const current = document.documentElement.lang;
  const cookieFlags = location.protocol === "https:" ? "; Secure" : "";
  const remember = (locale) => {
    document.cookie = "NEXT_LOCALE=" + locale + "; Path=/; SameSite=Lax" + cookieFlags;
  };

  try {
    const saved = localStorage.getItem(storageKey);
    const preferred = links.find((link) => link.dataset.landingLocale === saved);
    if (preferred && saved !== current) {
      remember(saved);
      location.replace(preferred.href);
      return;
    }
  } catch {
    // Language links still work when browser storage is unavailable.
  }

  remember(current);
  for (const link of links) {
    link.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const locale = link.dataset.landingLocale;
      try {
        localStorage.setItem(storageKey, locale);
      } catch {
        // The locale cookie also remembers this choice.
      }
      remember(locale);
      picker.open = false;
    });
  }

  document.addEventListener("click", (event) => {
    if (!picker.contains(event.target)) picker.open = false;
  });
  picker.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && picker.open) {
      picker.open = false;
      picker.querySelector("summary").focus();
    }
  });
})();
