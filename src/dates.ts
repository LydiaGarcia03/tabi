// Calendar dates as "YYYY-MM-DD" strings, computed in UTC so the device's
// time zone never shifts a day.

import { LOCALE } from './i18n/language'

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Every date from start to end, inclusive. Empty if end is before start. */
export function dateRange(start: string, end: string): string[] {
  const dates: string[] = []
  for (let date = start; date <= end && dates.length < 366; date = addDays(date, 1)) dates.push(date)
  return dates
}

/** Today on the device's calendar, "YYYY-MM-DD". */
export function today(): string {
  return new Date().toLocaleDateString('en-CA')
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

// In the app's language, always short and in the same order (Portuguese "Sáb 1 abr", not "sáb., 1 de abr."), so
// dates take the same room in every language.
const weekdayFormat = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', weekday: 'short' })
const monthFormat = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', month: 'short' })
const clean = (text: string) => text.replace(/\.$/, '')
const capital = (text: string) => text.charAt(0).toLocaleUpperCase(LOCALE) + text.slice(1)

/** A short weekday ("Sat", "Sáb") for a weekday number, Sunday = 0. */
export function weekdayName(day: number): string {
  return capital(clean(weekdayFormat.format(new Date(Date.UTC(2023, 0, 1 + day)))))
}

/** Parts of a date for calendar-style badges: { weekday: "Sat", day: "1", month: "Apr" }. */
export function dateParts(date: string): { weekday: string; day: string; month: string } {
  const d = new Date(`${date}T00:00:00Z`)
  return {
    weekday: capital(clean(weekdayFormat.format(d))),
    day: String(d.getUTCDate()),
    month: clean(monthFormat.format(d)),
  }
}

/** "Mon 3 Apr" */
export function formatDay(date: string): string {
  const { weekday, day, month } = dateParts(date)
  return `${weekday} ${day} ${month}`
}

/** "3 Apr 2028" */
export function formatDate(date: string): string {
  const { day, month } = dateParts(date)
  return `${day} ${month} ${date.slice(0, 4)}`
}
