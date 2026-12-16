// The world's airports for the flights' From / To autocomplete (`AirportInput`): src/data/airports.json, built by
// `npm run airports:update` from OurAirports (public domain). Loaded as a lazy chunk the first time a field is used
// (works offline once the app is cached). No API, no request.

import { LANGUAGE } from '../i18n/language'
import { fold } from '../planning/optionSearch'

export interface WorldAirport {
  code: string
  name: string
  city: string
  /** ISO 3166-1 alpha-2. */
  country: string
  lat: number
  lng: number
  /** 0 large, 1 medium, 2 small: bigger first when several match. */
  size: number
  /** Searched words (code, city, name, country; folded), made once at load. */
  words: string[]
  cityWords: string[]
}

/** code, name, city, country, lat, lng, size, other words that find it (keywords, region; never shown). */
type Row = [string, string, string, string, number, number, number, string]

let loading: Promise<WorldAirport[]> | null = null

const splitWords = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** All airports, loaded once. */
export function loadAirports(): Promise<WorldAirport[]> {
  loading ??= import('../data/airports.json').then((m) =>
    (m.default as Row[]).map(([code, name, city, country, lat, lng, size, also]) => ({
      code,
      name,
      city,
      country,
      lat,
      lng,
      size,
      words: splitWords(`${code} ${city} ${name} ${countryName(country)} ${also}`),
      cityWords: splitWords(city),
    })),
  )
  return loading
}

const countryNames = new Intl.DisplayNames([LANGUAGE], { type: 'region' })

/** "Brazil" */
export function countryName(code: string): string {
  try {
    return countryNames.of(code) ?? code
  } catch {
    return code
  }
}

/** The country's flag as an emoji ("BR" → 🇧🇷): two regional indicator letters. */
export function flagEmoji(country: string): string {
  return /^[A-Z]{2}$/.test(country) ? String.fromCodePoint(...[...country].map((c) => 0x1f1a5 + c.charCodeAt(0))) : ''
}

/** How a picked airport is written in the field: "Navegantes (NVT)" (the format the rest of the app reads). */
export const airportText = (a: WorldAirport) => `${a.city} (${a.code})`

/**
 * Airports matching a text, best first (at most `limit`): every word typed must start a word of the code, city,
 * airport name, country, keywords or region ("tokyo" finds Narita, "okinawa" Naha; accents ignored). The code typed exactly comes first, then cities starting with it,
 * then the rest; bigger airports first among equals.
 */
export function searchAirports(airports: WorldAirport[], text: string, limit = 8): WorldAirport[] {
  const words = splitWords(text)
  if (!words.length || (words.length === 1 && words[0].length < 2)) return []
  const [first] = words
  const scored: { a: WorldAirport; score: number }[] = []
  for (const a of airports) {
    if (!words.every((w) => a.words.some((p) => p.startsWith(w)))) continue
    const score =
      a.words[0] === first ? 0 : a.cityWords[0]?.startsWith(first) ? 1 : a.cityWords.some((p) => p.startsWith(first)) ? 2 : 3
    scored.push({ a, score: score * 10 + a.size })
  }
  return scored
    .sort((x, y) => x.score - y.score || x.a.city.localeCompare(y.a.city))
    .slice(0, limit)
    .map((s) => s.a)
}
