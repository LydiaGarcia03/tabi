// Budget totals per day and per trip. Amounts are kept per currency and only
// converted for display, each currency with its rate to "my money"
// (displayCurrency; see money/currencies.ts).

import { t } from './i18n/t'
import { today } from './dates'
import { dayRoute } from './db/baseStops'
import { legKey } from './db/legs'
import type { Day, Estimate, Expense, ExpenseCategory, Leg, Place, PlaceKind, RailPass, Segment, Trip, TripOption } from './db/model'
import { orderPlaces } from './db/trips'
import { formatMoney } from './format'
import type { IconName } from './iconPaths'
import { expenseNeedsBooking, JOURNEY_ICON, journeyTitle } from './planning/journeys'
import { dayRides, passCoverage } from './planning/railPasses'
import { rateOf } from './money/currencies'
import type { Money, SegmentMode } from './routing/types'

/** Amount per currency code, e.g. { JPY: 12300, BRL: 200 }. */
export type Totals = Record<string, number>

export interface Budget {
  total: Totals
  byCategory: Partial<Record<ExpenseCategory, Totals>>
}

export const CATEGORIES: ExpenseCategory[] = ['activities', 'transport', 'lodging', 'food', 'shopping', 'other']

/** Line icon of each category (see iconPaths.ts). */
export const CATEGORY_ICON: Record<ExpenseCategory, IconName> = {
  activities: 'ticket',
  transport: 'train',
  lodging: 'home',
  food: 'food',
  shopping: 'bag',
  other: 'box',
}

/** Plain text (dropdowns can't show icons; elsewhere it goes after CATEGORY_ICON). */
export const CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  activities: t('Activities'),
  transport: t('Transport'),
  lodging: t('Lodging'),
  food: t('Food'),
  shopping: t('Shopping'),
  other: t('Other'),
}

export function emptyBudget(): Budget {
  return { total: {}, byCategory: {} }
}

function add(budget: Budget, category: ExpenseCategory, money: Money | undefined): void {
  if (!money || !Number.isFinite(money.amount) || money.amount === 0) return
  const { amount, currency } = money
  budget.total[currency] = (budget.total[currency] ?? 0) + amount
  const totals = (budget.byCategory[category] ??= {})
  totals[currency] = (totals[currency] ?? 0) + amount
}

/** How many people are going on the trip (at least 1). */
export function travelersOf(trip: Pick<Trip, 'travelers'>): number {
  return trip.travelers != null && trip.travelers >= 1 ? Math.round(trip.travelers) : 1
}

/** A price of a place or of a restaurant/place/shop option: per person (default) or for the group. */
export interface Priced {
  price?: Money
  forGroup?: boolean
  /** People going; absent = everyone on the trip. */
  people?: number
}

/** Budget category of each kind of place. */
export const PLACE_KIND_CATEGORY: Record<PlaceKind, ExpenseCategory> = {
  place: 'activities',
  restaurant: 'food',
  shop: 'shopping',
  other: 'other',
}

/** How many people go: the item's own number, else everyone on the trip. */
export function peopleGoing(people: number | undefined, travelers: number): number {
  return people != null && people >= 1 ? Math.round(people) : travelers
}

/** What it costs the people going: the per-person price × people, or the group price as typed. */
export function pricedTotal({ price, forGroup, people }: Priced, travelers: number): Money | undefined {
  if (!price || forGroup) return price
  return { ...price, amount: price.amount * peopleGoing(people, travelers) }
}

/** Per-person price (a group price split among the people going), to compare options fairly. */
export function pricePerPerson({ price, forGroup, people }: Priced, travelers: number): Money | undefined {
  if (!price || !forGroup) return price
  return { ...price, amount: price.amount / peopleGoing(people, travelers) }
}

/** "¥1,000 × 2 = ¥2,000", "¥1,000 · 1 person", "¥6,000 for the group", or just the price on a trip for one. */
export function describePriced(priced: Priced, travelers: number): string {
  const { price, forGroup, people } = priced
  if (!price) return ''
  const going = peopleGoing(people, travelers)
  if (forGroup) return t('{amount} for the group', { amount: formatMoney(price) })
  if (going === 1) return travelers > 1 ? `${formatMoney(price)} · ${t('1 person')}` : formatMoney(price)
  return `${formatMoney(price)} × ${going} = ${formatMoney(pricedTotal(priced, travelers)!)}`
}

export const placePriced = (place: Place): Priced => ({ price: place.cost, forGroup: place.costForGroup, people: place.people })

export const optionPriced = (option: TripOption): Priced => ({ price: option.price, forGroup: option.priceForGroup, people: option.people })

/** What a place costs the people going. */
export function placeCost(place: Place, travelers: number): Money | undefined {
  return pricedTotal(placePriced(place), travelers)
}

export function describePlaceCost(place: Place, travelers: number): string {
  return describePriced(placePriced(place), travelers)
}

/** Segment fares are per person, except taxis and cars (per car). */
export function segmentCost(segment: Pick<Segment, 'mode' | 'fare'>, travelers: number): Money | undefined {
  if (!segment.fare || segment.mode === 'taxi' || segment.mode === 'car') return segment.fare
  return { ...segment.fare, amount: segment.fare.amount * travelers }
}

/**
 * The money side of the trip (User's model, 2026-10-27): what needs booking is paid before the trip (the
 * checklist's items); everything else in the itinerary is an estimate; what is really spent is logged on the days.
 * `day` is the day's number (1-based); absent = the whole trip.
 */
export interface MoneyItem {
  id: string
  name: string
  day?: number
  category: ExpenseCategory
  /** Absent: no price typed yet (still counted as an item to book). */
  amount?: Money
  icon: IconName
  /** Only for what needs booking: ticked "Booked" (paid). */
  booked?: boolean
  /** Transport in the itinerary: its kind of transport, and how many rides the item adds up. */
  mode?: SegmentMode
  uses?: number
  /** A flight's fare as "¥29,500 × 2". */
  detail?: string
  /** The day's date (places, fares), a journey's date, a hotel's check-in. */
  date?: string
  /** What needs booking, in its order of importance (User, 2026-11-02): flights, other transport, hotels, tickets. */
  booking?: 'flight' | 'transport' | 'hotel' | 'ticket'
  /** A trip-wide cost (hotel, journey): the expense to edit. */
  expenseId?: string
  /**
   * Itinerary items: where what it really cost is kept (`Trip.itinerarySpent`). A day's fares of one kind share it
   * across currencies (User's choice 2A, 2026-12-16: one real cost per day and kind of transport).
   */
  spentKey?: string
}

export interface TripMoney {
  /** Hotels, flights, transport with "Booking needed", places needing a ticket or a reservation. */
  bookAhead: MoneyItem[]
  /** The rest of the itinerary: places, the days' fares, trip-wide costs that need no booking. Estimates. */
  itinerary: MoneyItem[]
  /** Money really spent, logged on the days (day expenses). */
  spent: MoneyItem[]
}

/** Where the real cost of a day's fares of one kind is kept (`Trip.itinerarySpent`). */
export const faresKey = (dayId: string, mode: SegmentMode) => `fares-${dayId}-${mode}`

/**
 * One day's items: its places (those needing a ticket or reservation apart) and the fares of the legs along
 * its route (base stops included: going back to the hotel costs its fares too), one item per currency.
 * `covered`: rides paid by a rail pass in use (`passCoverage`), left out of the fares.
 */
export function dayMoney(
  day: Day,
  number: number,
  dayPlaces: Place[],
  legs: Map<string, Leg>,
  travelers: number,
  covered?: Map<string, string>,
): Pick<TripMoney, 'bookAhead' | 'itinerary'> {
  const bookAhead: MoneyItem[] = []
  const itinerary: MoneyItem[] = []
  // The day's fares per kind of transport and currency, with how many rides; flights one by one.
  const fares = new Map<string, { mode: SegmentMode; amount: Money; uses: number }>()
  const route = dayRoute(day, orderPlaces(day, dayPlaces))
  route.forEach((stop, i) => {
    if (!stop.baseStop) {
      const category = PLACE_KIND_CATEGORY[stop.kind ?? 'place']
      const item: MoneyItem = { id: stop.id, name: stop.name, day: number, date: day.date, category, amount: placeCost(stop, travelers), icon: CATEGORY_ICON[category] }
      if (stop.bookAhead) bookAhead.push({ ...item, booked: !!stop.booked, booking: 'ticket' })
      else if (item.amount?.amount) itinerary.push({ ...item, spentKey: stop.id })
    }
    const next = route[i + 1]
    if (!next) return
    legs.get(legKey(stop.id, next.id))?.segments.forEach((s) => {
      if (covered?.has(s.id)) return
      const cost = segmentCost(s, travelers)
      if (!cost?.amount) return
      if (s.mode === 'flight') {
        const name = s.fromName && s.toName ? `${s.fromName} → ${s.toName}` : t('Flight')
        const detail = travelers > 1 && s.fare ? `${formatMoney(s.fare)} × ${travelers}` : undefined
        itinerary.push({ id: `fare-${s.id}`, name, day: number, date: day.date, category: 'transport', amount: cost, icon: 'plane', mode: 'flight', uses: 1, detail, spentKey: `fare-${s.id}` })
        return
      }
      const key = `${s.mode}|${cost.currency}`
      const sum = fares.get(key)
      if (sum) {
        sum.amount.amount += cost.amount
        sum.uses++
      } else fares.set(key, { mode: s.mode, amount: { ...cost }, uses: 1 })
    })
  })
  for (const [key, { mode, amount, uses }] of fares) {
    itinerary.push({ id: `fares-${day.id}-${key}`, name: t('Fares'), day: number, date: day.date, category: 'transport', amount, icon: 'train', mode, uses, spentKey: faresKey(day.id, mode) })
  }
  return { bookAhead, itinerary }
}

/**
 * Everything of the trip, split as in `TripMoney`. Only places in a day's order count. Rail passes in use are paid
 * before the trip (price per person × travelers) and the fares they cover leave the days.
 */
export function tripMoney(days: Day[], places: Place[], legs: Leg[], expenses: Expense[], travelers: number, passes?: RailPass[]): TripMoney {
  const legMap = new Map(legs.map((l) => [legKey(l.fromPlaceId, l.toPlaceId), l]))
  const money: TripMoney = { bookAhead: [], itinerary: [], spent: [] }
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const { covered } = passCoverage(passes, dayRides(sorted, places, legMap))
  sorted.forEach((day, i) => {
    const { bookAhead, itinerary } = dayMoney(day, i + 1, places.filter((p) => p.dayId === day.id), legMap, travelers, covered)
    money.bookAhead.push(...bookAhead)
    money.itinerary.push(...itinerary)
  })
  for (const pass of passes ?? []) {
    if (!pass.use) continue
    const amount = pass.price && { ...pass.price, amount: pass.price.amount * travelers }
    money.bookAhead.push({ id: pass.id, name: pass.name, category: 'transport', amount, icon: 'ticket', booked: !!pass.booked, booking: 'transport' })
  }
  const dayNumber = new Map(sorted.map((d, i) => [d.id, i + 1]))
  for (const e of expenses) {
    const item: MoneyItem = { id: e.id, name: e.description, category: e.category, amount: e.amount, icon: CATEGORY_ICON[e.category] }
    if (e.dayId) {
      if (dayNumber.has(e.dayId)) money.spent.push({ ...item, day: dayNumber.get(e.dayId) })
    } else if (expenseNeedsBooking(e)) {
      const icon = e.hotel ? 'home' : JOURNEY_ICON[e.journey!.mode]
      money.bookAhead.push({
        ...item,
        name: e.hotel?.name ?? journeyTitle(e.journey!),
        icon,
        booked: !!e.booked,
        booking: e.hotel ? 'hotel' : e.journey?.mode === 'flight' ? 'flight' : 'transport',
        date: e.hotel?.checkIn ?? e.journey?.date,
        expenseId: e.id,
      })
    } else {
      money.itinerary.push(
        e.journey
          ? { ...item, name: journeyTitle(e.journey), icon: JOURNEY_ICON[e.journey.mode], mode: e.journey.mode, uses: 1, spentKey: e.id }
          : { ...item, spentKey: e.id },
      )
    }
  }
  return money
}

const BOOKING_ORDER = ['flight', 'transport', 'hotel', 'ticket']

/** What needs booking in its order of importance, each kind by date (undated last). Also the Checklist's order. */
export function byBookingOrder(a: Pick<MoneyItem, 'booking' | 'date'>, b: Pick<MoneyItem, 'booking' | 'date'>): number {
  const rank = (i: Pick<MoneyItem, 'booking'>) => BOOKING_ORDER.indexOf(i.booking ?? 'ticket')
  return rank(a) - rank(b) || (a.date ?? '9999').localeCompare(b.date ?? '9999')
}

/** Items added up per category and currency. */
export function itemsBudget(items: Pick<MoneyItem, 'category' | 'amount'>[]): Budget {
  const budget = emptyBudget()
  items.forEach((item) => add(budget, item.category, item.amount))
  return budget
}

/** An item's amount in the display currency (null when it can't be converted exactly). */
export function itemAmount(item: { amount?: Money }, trip: Trip): number | null {
  return item.amount ? displayAmount({ [item.amount.currency]: item.amount.amount }, trip) : 0
}

/** The sum of items in the display currency, or null when one can't be converted. */
export function sumItems(items: { amount?: Money }[], trip: Trip): number | null {
  let sum = 0
  for (const item of items) {
    const value = itemAmount(item, trip)
    if (value == null) return null
    sum += value
  }
  return sum
}

/** One budget category: its estimate (itinerary + additional estimates) and what was spent, in the display currency. */
export interface CategoryMoney {
  category: ExpenseCategory
  /** From the itinerary (places, fares, trip-wide costs needing no booking). */
  items: MoneyItem[]
  additional: Estimate[]
  /** The itinerary as counted: its items not marked yet by their estimate, the others by what they really cost. */
  itinerary: number
  /** The itinerary items not marked yet (still guesses, striped on the bar), and what the marked ones really cost. */
  itineraryPending: number
  itinerarySpent: number
  /** The additional estimates not marked yet (no real cost typed): still guesses, striped on the bar. */
  extra: number
  /**
   * Itinerary + additional estimates, each one that has its real cost counted by that cost instead of its guess
   * (User, 2026-12-16): itinerary + extra + estimatesSpent.
   */
  estimate: number
  /** Logged on the days (day expenses). */
  spentItems: MoneyItem[]
  /** Day expenses + what the itinerary items and the additional estimates really cost. */
  spent: number
  /** What the additional estimates marked spent cost, and how many of them are marked (spent or skipped). */
  estimatesSpent: number
  estimatesDone: number
}

/** What the marked ones of these itinerary items really cost (each key once), in "my money"; undefined = none marked. */
export function markedSpent(items: Pick<MoneyItem, 'spentKey'>[], trip: Trip): number | undefined {
  const marked = trip.itinerarySpent ?? {}
  const keys = [...new Set(items.map((i) => i.spentKey).filter((k): k is string => !!k && !!marked[k]))]
  if (!keys.length) return undefined
  return sumItems(
    keys.map((k) => ({ amount: marked[k] })),
    trip,
  ) ?? undefined
}

/** An additional estimate ticked skipped (spent 0). */
export const isSkipped = (e: Estimate): boolean => e.spent?.amount === 0

/** Per category, biggest estimate first; null when an amount can't be converted (no exchange rate). */
export function categoryMoney(money: TripMoney, trip: Trip): CategoryMoney[] | null {
  const result: CategoryMoney[] = []
  for (const category of CATEGORIES) {
    const items = money.itinerary.filter((i) => i.category === category)
    const additional = (trip.estimates ?? []).filter((e) => e.category === category)
    const spentItems = money.spent.filter((i) => i.category === category)
    if (!items.length && !additional.length && !spentItems.length) continue
    const marked = trip.itinerarySpent ?? {}
    const itineraryPending = sumItems(
      items.filter((i) => !i.spentKey || !marked[i.spentKey]),
      trip,
    )
    // Each key once (a day's fares of one kind may be several items, one per currency).
    const keys = [...new Set(items.map((i) => i.spentKey).filter((k): k is string => !!k && !!marked[k]))]
    const itinerarySpent = sumItems(
      keys.map((k) => ({ amount: marked[k] })),
      trip,
    )
    const extra = sumItems(
      additional.filter((e) => !e.spent),
      trip,
    )
    const logged = sumItems(spentItems, trip)
    const estimatesSpent = sumItems(
      additional.map((e) => ({ amount: e.spent })),
      trip,
    )
    if (itineraryPending == null || itinerarySpent == null || extra == null || logged == null || estimatesSpent == null) return null
    const itinerary = itineraryPending + itinerarySpent
    result.push({
      category,
      items,
      additional,
      itinerary,
      itineraryPending,
      itinerarySpent,
      extra,
      estimate: itinerary + extra + estimatesSpent,
      spentItems,
      spent: logged + itinerarySpent + estimatesSpent,
      estimatesSpent,
      estimatesDone: additional.filter((e) => e.spent).length,
    })
  }
  return result.sort((a, b) => b.estimate - a.estimate)
}

/** True from the trip's first day on: only then the app talks about money really spent. */
export function tripStarted(trip: Pick<Trip, 'startDate'>): boolean {
  return today() >= trip.startDate
}
export function expensesBudget(expenses: Expense[]): Budget {
  const budget = emptyBudget()
  expenses.forEach((e) => add(budget, e.category, e.amount))
  return budget
}

/**
 * Total in the display currency: each currency converted with its rate.
 * Currencies without a rate can't be converted and are returned apart.
 * `null` when nothing at all can be converted (no rate set yet).
 */
export function inDisplayCurrency(totals: Totals, trip: Trip): { amount: number; unconverted: Money[] } | null {
  let amount = 0
  let converted = false
  const unconverted: Money[] = []
  for (const [currency, value] of Object.entries(totals)) {
    const rate = rateOf(trip, currency)
    if (rate == null) unconverted.push({ amount: value, currency })
    else {
      amount += value * rate
      if (currency !== trip.displayCurrency) converted = true
    }
  }
  // Only amounts already in the display currency and others without a rate: as if the rate weren't set.
  if (!converted && unconverted.length > 0) return null
  return { amount, unconverted }
}

/**
 * One number in the display currency, or null when that can't be done
 * exactly (a currency without a rate).
 */
export function displayAmount(totals: Totals, trip: Trip): number | null {
  const converted = inDisplayCurrency(totals, trip)
  return converted && converted.unconverted.length === 0 ? converted.amount : null
}

/** Totals as money values, base currency first. */
export function totalsList(totals: Totals, trip: Trip): Money[] {
  return Object.entries(totals)
    .map(([currency, amount]) => ({ amount, currency }))
    .sort((a, b) => Number(b.currency === trip.baseCurrency) - Number(a.currency === trip.baseCurrency))
}
