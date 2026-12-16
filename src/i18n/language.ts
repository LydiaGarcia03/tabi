// The app's language (User, 2026-12-16): English by default, Brazilian Portuguese or Spanish. Chosen in Settings,
// saved on the device (localStorage `tabi.language`). Changing it reloads the page, so every text, date and number
// (module-level ones included) is made again in the new language.

export type Language = 'en' | 'pt-BR' | 'es'

/** Each language in its own name (never translated). */
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'pt-BR', label: 'Português (Brasil)' },
  { value: 'es', label: 'Español' },
]

const STORAGE_KEY = 'tabi.language'

function stored(): Language {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'pt-BR' || value === 'es' ? value : 'en'
  } catch {
    return 'en'
  }
}

/** Read once: a change reloads the page. */
export const LANGUAGE: Language = stored()

/**
 * The locale for dates and numbers: British English keeps the app's "Sat 1 Apr" (day before month, 24 h clock).
 */
export const LOCALE: string = { en: 'en-GB', 'pt-BR': 'pt-BR', es: 'es-419' }[LANGUAGE]

/**
 * How money is written: English as before ("¥1,234", "R$1,234.50"); Portuguese "R$ 1.234,50"; Latin American Spanish
 * "R$1,234.50". The narrow symbol in both ("¥", not "JP¥"; Spanish would write "BRL 1,234.50" otherwise).
 */
export const MONEY_LOCALE: string = LANGUAGE === 'en' ? 'en' : LOCALE
export const MONEY_DISPLAY: 'symbol' | 'narrowSymbol' = LANGUAGE === 'en' ? 'symbol' : 'narrowSymbol'

export function setLanguage(language: Language): void {
  if (language === LANGUAGE) return
  try {
    if (language === 'en') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, language)
  } catch {
    return
  }
  location.reload()
}

document.documentElement.lang = LANGUAGE
