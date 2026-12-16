import type { IconName } from './iconPaths'
import { t, tn } from './i18n/t'
import { MONEY_DISPLAY, MONEY_LOCALE } from './i18n/language'
import type { Money, RouteSegment, SegmentMode } from './routing/types'

const tokyoTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' })

export function formatTime(iso: string | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : tokyoTime.format(date)
}

/** "Special Rapid · for Kyoto · 4 stops · Ride: Cars 1–3 · Platform 2" (what the signs and the train say). */
export function rideFacts(segment: RouteSegment): string[] {
  const stops = stopsMade(segment)
  return [
    segment.service,
    segment.headsign && t('for {headsign}', { headsign: segment.headsign }),
    stops && tn(stops.length + 1, '{n} stop', '{n} stops'),
    segment.carHint && t('Ride: {cars}', { cars: segment.carHint }),
    segment.fromPlatform && t('Platform {n}', { n: segment.fromPlatform }),
    segment.toPlatform && t('arrives on platform {n}', { n: segment.toPlatform }),
  ].filter((fact): fact is string => !!fact)
}

/**
 * The stations on the way where the train stops. NAVITIME gives a time only
 * where it stops: a Special Rapid lists every station but times only a few.
 */
export function stopsMade(segment: RouteSegment): RouteSegment['intermediateStops'] {
  const stops = segment.intermediateStops
  return stops?.some((stop) => stop.time) ? stops.filter((stop) => stop.time) : stops
}

export function formatDuration(minutes: number | undefined): string {
  if (minutes == null) return '—'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h} h ${m} min` : `${m} min`
}

export function formatDistance(meters: number | undefined): string {
  if (meters == null) return '—'
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`
}

// A number, or several joined by a range or a size ("32–34", "17.8 x 13.8 x 7.9"), then the unit.
const IMPERIAL = /(\d+(?:\.\d+)?(?:\s*[–x×-]\s*\d+(?:\.\d+)?)*)\s*(inches|inch|in\b|"|″|pounds|pound|lbs|lb\b)/gi

/**
 * The app is metric: any "32–34 in", "17.8 x 13.8 x 7.9 in" or "22 lb" in a
 * text (e.g. copied from an airline's page) is shown in cm or kg, rounded.
 */
export function metric(text: string): string {
  return text.replace(IMPERIAL, (_, numbers: string, unit: string) => {
    const inches = !/^(pounds?|lbs?)$/i.test(unit)
    const factor = inches ? 2.54 : 0.4536
    const converted = numbers.replace(/\d+(?:\.\d+)?/g, (n) => String(Math.round(Number(n) * factor)))
    return `${converted} ${inches ? 'cm' : 'kg'}`
  })
}

export function formatMoney(money: Money | undefined): string {
  if (!money) return '—'
  try {
    return new Intl.NumberFormat(MONEY_LOCALE, { style: 'currency', currency: money.currency, currencyDisplay: MONEY_DISPLAY }).format(
      money.amount,
    )
  } catch {
    // Not a currency code (a route saved with an empty one): the number alone, never a crash.
    return new Intl.NumberFormat(MONEY_LOCALE).format(money.amount)
  }
}

/** Short, for a difference beside an amount (User, 2026-12-16): "R$30", "R$1.2K" ("R$ 1,2 mil"): no cents. */
export function formatMoneyShort(money: Money): string {
  const big = Math.abs(money.amount) >= 1000
  try {
    return new Intl.NumberFormat(MONEY_LOCALE, {
      style: 'currency',
      currency: money.currency,
      currencyDisplay: MONEY_DISPLAY,
      notation: big ? 'compact' : 'standard',
      maximumFractionDigits: big ? 1 : 0,
      minimumFractionDigits: 0,
    }).format(money.amount)
  } catch {
    return formatMoney(money)
  }
}

/**
 * A paid ride whose price nobody knows yet (a provider sent none, or it was typed without one): said so, so it
 * isn't read as free. Walks and your own car cost nothing here; a flight from the itinerary is paid there.
 */
export function fareUnknown(segment: RouteSegment): boolean {
  return segment.mode !== 'walk' && segment.mode !== 'car' && !segment.fare && !segment.booking
}

/** Line icon of each mode (see iconPaths.ts). */
export const MODE_ICON: Record<SegmentMode, IconName> = {
  walk: 'walk',
  bus: 'bus',
  train: 'train',
  shinkansen: 'shinkansen',
  subway: 'subway',
  taxi: 'taxi',
  car: 'car',
  ferry: 'ferry',
  flight: 'plane',
  other: 'arrow',
}

/** Plain text (dropdowns, shared text and KML can't show icons). */
export const MODE_LABEL: Record<SegmentMode, string> = {
  walk: t('Walk'),
  bus: t('Bus'),
  train: t('Train'),
  shinkansen: t('Shinkansen'),
  subway: t('Subway'),
  taxi: t('Taxi'),
  car: t('Car'),
  ferry: t('Ferry'),
  flight: t('Flight'),
  other: t('Other'),
}

export const MODE_COLOR: Record<SegmentMode, string> = {
  // Bright blue, like walking in Google Maps: stands out on light and dark maps.
  walk: '#1a73e8',
  bus: '#16a34a',
  train: '#2563eb',
  shinkansen: '#0d9488',
  subway: '#9333ea',
  taxi: '#eab308',
  car: '#db2777',
  ferry: '#0891b2',
  flight: '#475569',
  other: '#f97316',
}

/**
 * Color a segment is drawn in: its line's color (e.g. the Ginza Line's
 * orange), except walking, which is always the walking blue (route
 * providers send walks in grays that vanish on the map).
 */
export function segmentColor(segment: { mode: SegmentMode; color?: string }): string {
  return segment.mode === 'walk' ? MODE_COLOR.walk : (segment.color ?? MODE_COLOR[segment.mode])
}
