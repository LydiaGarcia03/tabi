// How a trip's dates read, also when only its month is known (`Trip.monthOnly`, User's item 5, 2026-12-15).

import { LOCALE } from './i18n/language'
import { formatDate } from './dates'
import type { Trip } from './db/model'

const monthYear = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', month: 'long', year: 'numeric' })

/** "Sat 1 Apr 2028 – Fri 14 Apr 2028", or "January 2030" when only the month is known. */
export function tripDatesText(trip: Pick<Trip, 'startDate' | 'endDate' | 'monthOnly'>): string {
  if (trip.monthOnly) return monthYear.format(new Date(`${trip.startDate}T00:00:00Z`))
  return `${formatDate(trip.startDate)} – ${formatDate(trip.endDate)}`
}

/** Only the month is known: days have no real date (no weekday, holidays or time off). */
export function datesUnknown(trip: Pick<Trip, 'monthOnly'> | null | undefined): boolean {
  return !!trip?.monthOnly
}
