import { Fragment, useState, type FormEvent } from 'react'
import {
  CATEGORIES,
  CATEGORY_ICON,
  CATEGORY_LABEL,
  displayAmount,
  byBookingOrder,
  itemAmount,
  markedSpent,
  sumItems,
  type CategoryMoney,
  type MoneyItem,
  type TripMoney,
} from '../budget'
import type { Estimate, Expense, ExpenseCategory, Stay, Trip } from '../db/model'
import { updateTrip } from '../db/trips'
import { formatDay } from '../dates'
import type { IconName } from '../iconPaths'
import { dayCity } from '../db/stays'
import { formatMoney, MODE_ICON, MODE_LABEL } from '../format'
import type { SegmentMode } from '../routing/types'
import { href } from '../router'
import { useDraft } from '../useDraft'
import { HotelForm, JourneyForm, type BookingValues } from './BookingForms'
import { updateExpense } from '../db/expenses'
import { CategorySelect } from './CategorySelect'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { YourEstimates } from './YourEstimates'
import { SpentCells, type SpentControl } from './ItinerarySpent'
import { WIDE } from '../breakpoints'
import { useMediaQuery } from '../useMediaQuery'
import { MONEY_DISPLAY, MONEY_LOCALE } from '../i18n/language'
import { currencyChoices } from '../money/currencies'
import { t, tn } from '../i18n/t'

// The Budget page (User's model and picks from mocks, 2026-10-27): what needs booking is paid before the trip;
// everything else is an estimate (the itinerary + additional estimates); during the trip, estimated vs spent.
// Nothing about money really spent is shown before the trip's first day (`started`).

const useMoney = (trip: Trip) => (amount: number) => formatMoney({ amount, currency: trip.displayCurrency })

const compact = (amount: number, currency: string) =>
  new Intl.NumberFormat(MONEY_LOCALE, { style: 'currency', currency, currencyDisplay: MONEY_DISPLAY, notation: 'compact', maximumFractionDigits: 1 }).format(
    amount,
  )

/** Which rows are unfolded: any number at once (User, 2026-11-02: opening one used to close the other). */
function useOpenSet<T>(): [(key: T) => boolean, (key: T) => void] {
  const [open, setOpen] = useState<ReadonlySet<T>>(new Set())
  const toggle = (key: T) =>
    setOpen((now) => {
      const next = new Set(now)
      if (!next.delete(key)) next.add(key)
      return next
    })
  return [(key) => open.has(key), toggle]
}

const categoryColor = (category: ExpenseCategory) => `var(--cat-${category})`

/** "Book before the trip"'s groups, in the order of importance (`byBookingOrder`). */
const BOOKING_GROUPS: { kind: NonNullable<MoneyItem['booking']>; label: string; icon: IconName; category: ExpenseCategory }[] = [
  { kind: 'flight', label: t('Flights'), icon: 'plane', category: 'transport' },
  { kind: 'transport', label: t('Other transport'), icon: 'train', category: 'transport' },
  { kind: 'hotel', label: t('Hotels'), icon: 'home', category: 'lodging' },
  { kind: 'ticket', label: t('Tickets & reservations'), icon: 'ticket', category: 'activities' },
]

const share = (amount: number, of: number) => `${of > 0 ? Math.max(0, Math.min(100, (amount / of) * 100)) : 0}%`

/**
 * "Trip money" (1A): what was set aside for the trip, then what goes out of it — booked (paid), still to book,
 * estimated (before the trip) or spent + estimated still to spend (during it) — ending in "Left over" or "Missing".
 */
export function TripMoneyCard({
  trip,
  money,
  categories,
  started,
}: {
  trip: Trip
  money: TripMoney
  categories: CategoryMoney[] | null
  started: boolean
}) {
  const [editing, setEditing] = useState(false)
  const show = useMoney(trip)
  const reserve = trip.savedMoney ? displayAmount({ [trip.savedMoney.currency]: trip.savedMoney.amount }, trip) : null
  const paid = sumItems(money.bookAhead.filter((i) => i.booked), trip)
  const toBook = sumItems(money.bookAhead.filter((i) => !i.booked), trip)

  const head = (
    <div className="money-head">
      <p className="trip-money-kicker">
        <Icon name="wallet" size={16} /> {t('Trip money')}
      </p>
      {trip.savedMoney && !editing && (
        <button type="button" className="link" onClick={() => setEditing(true)}>
          <Icon name="edit" size={14} /> {t('Edit')}
        </button>
      )}
    </div>
  )

  if (!categories || paid == null || toBook == null) {
    return (
      <section className="card trip-money">
        {head}
        <p className="muted small">{t('Set the rate of each currency (Trip settings) to add up amounts in {code}.', { code: trip.displayCurrency })}</p>
        {editing || !trip.savedMoney ? <SavedEdit trip={trip} onDone={() => setEditing(false)} /> : <p className="money-reserve">{formatMoney(trip.savedMoney)}</p>}
      </section>
    )
  }

  const estimated = categories.reduce((sum, c) => sum + c.estimate, 0)
  const spent = categories.reduce((sum, c) => sum + c.spent, 0)
  const estimatedLeft = categories.reduce((sum, c) => sum + Math.max(0, c.estimate - c.spent), 0)
  const needed = paid + toBook + (started ? spent + estimatedLeft : estimated)
  const left = reserve == null ? null : reserve - needed
  const full = Math.max(reserve ?? 0, needed)

  return (
    <section className="card trip-money">
      {head}
      {editing || !trip.savedMoney ? (
        <SavedEdit trip={trip} onDone={() => setEditing(false)} />
      ) : (
        <>
          <p className="muted small money-reserve-label">{t('Set aside for the trip')}</p>
          <p className="money-reserve">{reserve != null ? show(reserve) : formatMoney(trip.savedMoney)}</p>
        </>
      )}
      {full > 0 && (
        <span className="money-bar" aria-hidden="true">
          <span className="paid" style={{ width: share(paid, full) }} />
          <span className="unbooked" style={{ width: share(toBook, full) }} />
          {started && <span className="spent" style={{ width: share(spent, full) }} />}
          <span className="estimated" style={{ width: share(started ? estimatedLeft : estimated, full) }} />
          {left != null && left > 0 && <span className="free" style={{ width: share(left, full) }} />}
          {left != null && left < 0 && <span className="missing" style={{ width: share(-left, full) }} />}
        </span>
      )}
      <ul className="money-lines">
        <MoneyLine swatch="paid" label={started ? t('Booked (paid before)') : t('Booked (paid)')} amount={-paid} show={show} />
        {(toBook > 0 || !started) && <MoneyLine swatch="unbooked" label={t('Still to book')} amount={-toBook} show={show} />}
        {started && <MoneyLine swatch="spent" label={t('Spent on the trip')} amount={-spent} show={show} />}
        <MoneyLine swatch="estimated" label={started ? t('Estimated, still to spend') : t('Estimated')} amount={-(started ? estimatedLeft : estimated)} show={show} />
        <li className="money-result">
          {left == null ? (
            <>
              <span>{t('Needed for the trip')}</span>
              <strong>{show(needed)}</strong>
            </>
          ) : left >= 0 ? (
            <>
              <span className="ok-text">
                <Icon name="check" size={16} /> {t('Left over')}
              </span>
              <strong className="ok-text">{show(left)}</strong>
            </>
          ) : (
            <>
              <span className="money-alert">
                <Icon name="warning" size={16} /> {t('Missing')}
              </span>
              <strong className="money-alert">{show(-left)}</strong>
            </>
          )}
        </li>
      </ul>
    </section>
  )
}

function MoneyLine({ swatch, label, amount, show }: { swatch: string; label: string; amount: number; show: (n: number) => string }) {
  return (
    <li>
      <span>
        <i className={`money-swatch ${swatch}`} aria-hidden="true" /> {label}
      </span>
      <span className="num">{amount ? `−${show(-amount)}` : show(0)}</span>
    </li>
  )
}

/** How much was set aside for the trip (everything put aside, including what already paid the bookings). */
function SavedEdit({ trip, onDone }: { trip: Trip; onDone: () => void }) {
  const [currency, setCurrency] = useState(trip.savedMoney?.currency ?? trip.displayCurrency)
  const [amount, setAmount] = useDraft(trip.savedMoney ? String(trip.savedMoney.amount) : '', (text) => {
    const value = Number(text.replace(',', '.'))
    if (text.trim() === '') void updateTrip(trip.id, { savedMoney: undefined })
    else if (Number.isFinite(value) && value >= 0) void updateTrip(trip.id, { savedMoney: { amount: value, currency } })
  })
  const currencies = [...new Set([trip.displayCurrency, ...currencyChoices(trip, currency)])]

  return (
    <div className="saved-edit">
      <label className="field-label" htmlFor="saved-money">
        {t('Set aside for the trip')} <span className="muted">{t('(including what you already paid)')}</span>
      </label>
      <div className="savings-input">
        <input
          id="saved-money"
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0"
        />
        <select
          aria-label={t('Currency')}
          value={currency}
          onChange={(e) => {
            setCurrency(e.target.value)
            if (trip.savedMoney) void updateTrip(trip.id, { savedMoney: { ...trip.savedMoney, currency: e.target.value } })
          }}
        >
          {currencies.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {trip.savedMoney && (
          <button type="button" className="primary" onClick={onDone}>
            {t('Done')}
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * "Book before the trip" (2B): the checklist's items with their prices — how many are booked, paid vs still to
 * book, the ones left (with their category's icon), and the paid ones behind "Show the N paid".
 */
export function BookAheadCard({ trip, items, expenses }: { trip: Trip; items: MoneyItem[]; expenses: Expense[] }) {
  const [showPaid, setShowPaid] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const show = useMoney(trip)
  const sorted = [...items].sort(byBookingOrder)
  const booked = sorted.filter((i) => i.booked)
  const left = sorted.filter((i) => !i.booked)
  const paid = sumItems(booked, trip)
  const toBook = sumItems(left, trip)
  const amount = (item: MoneyItem) => {
    const value = itemAmount(item, trip)
    return !item.amount ? '—' : value != null ? show(value) : formatMoney(item.amount)
  }
  // A hotel or journey opens its form (they used to be edited in "Hotels, transport & other trip costs", removed
  // 2026-11-02: User found it repeated this card).
  const expenseOf = (item: MoneyItem) => (item.expenseId ? expenses.find((e) => e.id === item.expenseId) : undefined)
  // Just the name (User, 2026-12-16: no date or nights beside it), cut with "…" well before the price.
  const row = (item: MoneyItem) => {
    const name = <span>{item.name}</span>
    return (
      <li key={item.id} className={item.booked ? 'paid' : undefined}>
        {expenseOf(item) ? (
          <button type="button" className="money-item-name money-item-edit" onClick={() => setEditing(expenseOf(item)!)}>
            {name}
          </button>
        ) : (
          <span className="money-item-name">{name}</span>
        )}
        <span className={`num${item.booked ? ' ok-text' : ''}`}>
          {amount(item)}
          {item.booked && <Icon name="check" size={14} />}
        </span>
      </li>
    )
  }
  // Grouped by kind (User's choice 2B from a mock, 2026-12-16): a small heading with the count and subtotal, the
  // items under it, indented, in the order of importance (`byBookingOrder`).
  const grouped = (list: MoneyItem[]) =>
    BOOKING_GROUPS.map((group) => {
      const groupItems = list.filter((i) => (i.booking ?? 'ticket') === group.kind)
      if (!groupItems.length) return null
      const subtotal = sumItems(groupItems, trip)
      return (
        <div key={group.kind} className="book-group" style={{ ['--cat' as string]: categoryColor(group.category) }}>
          <div className="book-group-head">
            <span>
              <Icon name={group.icon} size={14} /> {group.label} · {groupItems.length}
            </span>
            {subtotal != null && <span className="num">{show(subtotal)}</span>}
          </div>
          <ul className="money-items book-items">{groupItems.map(row)}</ul>
        </div>
      )
    })

  return (
    <section className="card book-ahead">
      <div className="money-head">
        <p className="trip-money-kicker">
          <Icon name="calendar" size={16} /> {t('Book before the trip')}
        </p>
        <a className="link small" href={href({ page: 'trip', tripId: trip.id })}>
          {t('Checklist')} <Icon name="forward" size={14} />
        </a>
      </div>
      {items.length === 0 ? (
        <p className="muted small">{t("Hotels, flights and tickets that need booking show up here once they're in the itinerary.")}</p>
      ) : (
        <>
          <div className="book-ahead-count small">
            <span className="muted">
              {t('{n} of {m} booked', { n: booked.length, m: items.length })}
            </span>
            {paid != null && toBook != null && <span className="num">{show(paid + toBook)}</span>}
          </div>
          <span className={`progress${left.length === 0 ? ' done' : ''}`} aria-hidden="true">
            <span style={{ width: share(booked.length, items.length) }} />
          </span>
          {paid != null && toBook != null && (
            <div className="book-ahead-count small">
              <span className="ok-text num">{t('{amount} paid', { amount: show(paid) })}</span>
              <span className="num">{t('{amount} to book', { amount: show(toBook) })}</span>
            </div>
          )}
          {grouped(left)}
          {booked.length > 0 && (
            <div className="book-paid-toggle">
              <button type="button" className="link-quiet" aria-expanded={showPaid} onClick={() => setShowPaid(!showPaid)}>
                <Icon name={showPaid ? 'down' : 'forward'} size={14} />{' '}
                {left.length === 0
                  ? t('All {n} booked', { n: booked.length })
                  : showPaid
                    ? tn(booked.length, 'Hide the paid one', 'Hide the {n} paid')
                    : tn(booked.length, 'Show the paid one', 'Show the {n} paid')}
              </button>
            </div>
          )}
          {showPaid && grouped(booked)}
        </>
      )}
      {editing && (
        <Sheet title={editing.hotel ? t('Hotel') : t('Transport')} onClose={() => setEditing(null)}>
          <div className="trip-costs-sheet">
            {(() => {
              const props = {
                trip,
                expense: editing,
                onCancel: () => setEditing(null),
                onSave: async (values: BookingValues) => {
                  await updateExpense(editing.id, { hotel: undefined, journey: undefined, ...values })
                  setEditing(null)
                },
              }
              return editing.hotel ? <HotelForm {...props} /> : <JourneyForm {...props} />
            })()}
          </div>
        </Sheet>
      )}
    </section>
  )
}

/** How a category's itinerary items read in a chip: "9 restaurants", "fares on 5 days", "2 in the itinerary". */
function itinerarySummary(category: ExpenseCategory, items: MoneyItem[]): string {
  const n = items.length
  if (category === 'transport' && items.every((i) => i.mode)) {
    const rides = items.reduce((sum, i) => sum + (i.uses ?? 1), 0)
    return tn(rides, '{n} ride', '{n} rides')
  }
  if (category === 'food') return tn(n, '{n} restaurant', '{n} restaurants')
  if (category === 'shopping') return tn(n, '{n} shop', '{n} shops')
  if (category === 'activities') return tn(n, '{n} place', '{n} places')
  return t('{n} in the itinerary', { n })
}

const dayText = (item: { day?: number }) => (item.day ? t('Day {n}', { n: item.day }) : t('Trip'))

/** An item's name and its day: side by side on computers (two cells), the day under the name on phones (3A). */
function NameCell({ item, wide }: { item: MoneyItem; wide: boolean }) {
  if (wide)
    return (
      <>
        <td>{item.name}</td>
        <td className="muted">{dayText(item)}</td>
      </>
    )
  return (
    <td>
      <span className="name-with-day">
        {item.name}
        <span className="muted small">{dayText(item)}</span>
      </span>
    </td>
  )
}

/**
 * Transport in "Estimates" (User's choice E2 from a mock, 2026-11-02): one row per kind of transport with how many
 * rides and its estimate, biggest first; a tap opens it by day (never the lines: irrelevant for a budget), flights
 * one by one with their route. Items with no kind (a free-form cost) stay plain rows.
 */
function TransportRows({ items, ctl }: { items: MoneyItem[]; ctl: SpentControl }) {
  const { trip } = ctl
  const [isOpen, toggle] = useOpenSet<SegmentMode>()
  const kinds = new Map<SegmentMode, MoneyItem[]>()
  for (const item of items) if (item.mode) kinds.set(item.mode, [...(kinds.get(item.mode) ?? []), item])
  const rows = [...kinds].map(([mode, list]) => ({ mode, list, sum: sumItems(list, trip), uses: list.reduce((n, i) => n + (i.uses ?? 1), 0) }))
  rows.sort((a, b) => (b.sum ?? 0) - (a.sum ?? 0))

  /** The kind's items by day (a trip-wide journey by its name), added up. */
  const byDay = (list: MoneyItem[]) => {
    const groups = new Map<string, { label: string; list: MoneyItem[] }>()
    for (const item of list) {
      const key = item.day ? `d${item.day}` : item.id
      const label = item.day ? `${t('Day {n}', { n: item.day })}${item.date ? ` · ${formatDay(item.date)}` : ''}` : item.name
      groups.set(key, { label, list: [...(groups.get(key)?.list ?? []), item] })
    }
    return [...groups].map(([key, g]) => ({ key, ...g, uses: g.list.reduce((n, i) => n + (i.uses ?? 1), 0), sum: sumItems(g.list, trip) }))
  }

  return (
    <>
      {rows.map(({ mode, list, sum, uses }) => {
        const flight = mode === 'flight'
        const unfolded = isOpen(mode)
        return (
          <Fragment key={mode}>
            <tr className="estimate-group">
              <td>
                <button type="button" className="estimate-group-name" aria-expanded={unfolded} onClick={() => toggle(mode)}>
                  <span className="estimate-group-tri">
                    <Icon name={unfolded ? 'down' : 'forward'} size={13} />
                  </span>
                  <Icon name={MODE_ICON[mode]} size={15} /> {MODE_LABEL[mode]}
                </button>
              </td>
              <td className="num">{uses}</td>
              <SpentCells ctl={ctl} estimate={sum} spent={markedSpent(list, trip)} />
            </tr>
            {unfolded &&
              (flight
                ? list.map((item) => (
                    <tr key={item.id} className="estimate-group-sub">
                      <td>
                        {item.name} <span className="muted">· {dayText(item)}</span>
                      </td>
                      <td className="num muted">{item.detail ?? ''}</td>
                      <SpentCells ctl={ctl} estimate={itemAmount(item, trip)} spentKey={item.spentKey} />
                    </tr>
                  ))
                : // One real cost per day of this kind (User's choice 2A, 2026-12-16).
                  byDay(list).map((g) => (
                    <tr key={g.key} className="estimate-group-sub">
                      <td className="muted">{g.label}</td>
                      <td className="num muted">{g.uses}</td>
                      <SpentCells ctl={ctl} estimate={g.sum} spentKey={g.list[0].spentKey} />
                    </tr>
                  )))}
          </Fragment>
        )
      })}
      {items
        .filter((item) => !item.mode)
        .map((item) => (
          <tr key={item.id}>
            <td>
              {item.name} <span className="muted">· {dayText(item)}</span>
            </td>
            <td />
            <SpentCells ctl={ctl} estimate={itemAmount(item, trip)} spentKey={item.spentKey} />
          </tr>
        ))}
    </>
  )
}

/**
 * Food and Shopping in "Estimates" (User, 2026-11-02): one row per city (in the trip's order) with how many places
 * and their estimate; a tap opens its restaurants / shops with the day and estimate. The city of a day is `dayCity` (a day trip's
 * city alone; a travel day "Osaka → Okinawa").
 */
function CityRows({ items, stays, ctl }: { items: MoneyItem[]; stays: Stay[]; ctl: SpentControl }) {
  const { trip } = ctl
  const [isOpen, toggle] = useOpenSet<string>()
  const cities = new Map<string, MoneyItem[]>()
  const ordered = [...items].sort((a, b) => (a.day ?? 1e9) - (b.day ?? 1e9))
  for (const item of ordered) {
    const city = (item.date && dayCity(stays, item.date)) || (item.day ? t('No city') : t('Trip'))
    cities.set(city, [...(cities.get(city) ?? []), item])
  }
  return (
    <>
      {[...cities].map(([city, list]) => {
        const unfolded = isOpen(city)
        const sum = sumItems(list, trip)
        return (
          <Fragment key={city}>
            <tr className="estimate-group">
              <td>
                <button type="button" className="estimate-group-name" aria-expanded={unfolded} onClick={() => toggle(city)}>
                  <span className="estimate-group-tri">
                    <Icon name={unfolded ? 'down' : 'forward'} size={13} />
                  </span>
                  {city} <span className="muted">· {list.length}</span>
                </button>
              </td>
              {ctl.wide && <td />}
              <SpentCells ctl={ctl} estimate={sum} spent={markedSpent(list, trip)} />
            </tr>
            {unfolded &&
              list.map((item) => (
                <tr key={item.id} className="estimate-group-sub">
                  <NameCell item={item} wide={ctl.wide} />
                  <SpentCells ctl={ctl} estimate={itemAmount(item, trip)} spentKey={item.spentKey} />
                </tr>
              ))}
          </Fragment>
        )
      })}
    </>
  )
}

/**
 * "Estimates" (3C) before the trip, "Estimated vs spent" (5A) from its first day: one row per category; its name
 * opens the category's sheet, the chevron unfolds a small table of what is in it (or of what was spent).
 */
export function EstimatesCard({
  trip,
  categories,
  started,
  stays,
}: {
  trip: Trip
  categories: CategoryMoney[] | null
  started: boolean
  stays: Stay[]
}) {
  const [isOpen, toggle] = useOpenSet<ExpenseCategory>()
  const [sheet, setSheet] = useState<ExpenseCategory | 'new' | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const wide = useMediaQuery(WIDE)
  const ctl: SpentControl = { trip, wide, editing, setEditing }
  const show = useMoney(trip)
  const total = (categories ?? []).reduce((sum, c) => sum + c.estimate, 0)
  const amount = (item: { amount?: { amount: number; currency: string } }) => {
    const value = itemAmount(item, trip)
    return value != null ? show(value) : formatMoney(item.amount)
  }

  return (
    <section className="card estimates-card">
      <div className="money-head">
        <h2 className="trip-money-kicker">
          {/* Thinner than the bold title would make it: thick, the slice merged with the pie. */}
          <Icon name="pie" size={16} weight={1.8} /> {started ? t('Estimated vs spent') : t('Estimates')}
        </h2>
        {!started && categories && <strong className="num">{show(total)}</strong>}
      </div>
      {!categories ? (
        <p className="muted small">{t('Set the rate of each currency (Trip settings) to add up amounts in different currencies.')}</p>
      ) : (
        <>
          {!started && (
            <p className="muted small">{t("From your itinerary, plus additional estimates. Tap a name to change it, the arrow to see what's in it.")}</p>
          )}
          <ul className="estimate-cats">
            {categories.map((c) => {
              const over = c.spent > c.estimate
              const unfolded = isOpen(c.category)
              const transportKinds = c.category === 'transport'
              const foodCities = c.category === 'food' || c.category === 'shopping'
              return (
                <li key={c.category} className="estimate-cat" style={{ ['--cat' as string]: categoryColor(c.category) }}>
                  {/* A click anywhere on the head or the bar folds / unfolds like the chevron (User, 2026-12-16); the
                      name still opens the category's sheet. Keyboard: the chevron. */}
                  <div
                    className="estimate-cat-toggle"
                    onClick={(e) => {
                      if (!(e.target as HTMLElement).closest('button')) toggle(c.category)
                    }}
                  >
                  <div className="estimate-cat-head">
                    <button type="button" className="estimate-cat-name" onClick={() => setSheet(c.category)}>
                      <Icon name={CATEGORY_ICON[c.category]} size={17} /> {CATEGORY_LABEL[c.category]}
                    </button>
                    <span className="estimate-cat-total num">
                      {started ? (
                        <>
                          <strong>{show(c.spent)}</strong> <span className="muted">{t('of {amount}', { amount: show(c.estimate) })}</span>
                        </>
                      ) : (
                        <strong>{show(c.estimate)}</strong>
                      )}
                      <button
                        type="button"
                        className={`ghost icon-button estimate-chevron${unfolded ? ' open' : ''}`}
                        aria-expanded={unfolded}
                        aria-label={t("What's in {name}", { name: CATEGORY_LABEL[c.category] })}
                        onClick={() => toggle(c.category)}
                      >
                        <Icon name={unfolded ? 'down' : 'forward'} size={16} />
                      </button>
                    </span>
                  </div>
                  {started ? (
                    <span className="estimate-bar" aria-hidden="true">
                      <span className="fill" style={{ width: share(Math.min(c.spent, c.estimate), Math.max(c.spent, c.estimate)) }} />
                      {over && <span className="over" style={{ width: share(c.spent - c.estimate, c.spent) }} />}
                    </span>
                  ) : (
                    // Solid: what has its real cost typed (itinerary items and added estimates); striped: still
                    // guesses, the itinerary's too (User, 2026-12-16).
                    <span className="estimate-bar" aria-hidden="true">
                      <span className="fill" style={{ width: share(c.itinerarySpent + c.estimatesSpent, c.estimate) }} />
                      <span className="extra" style={{ width: share(c.itineraryPending + c.extra, c.estimate) }} />
                    </span>
                  )}
                  </div>
                  {started ? (
                    <>
                      <div className="estimate-cat-status small">
                        <span className="muted">{c.estimate > 0 ? t('{n}% spent', { n: Math.round((c.spent / c.estimate) * 100) }) : t('Not estimated')}</span>
                        {over ? (
                          <span className="money-alert">
                            <Icon name="warning" size={14} /> {t('{amount} over', { amount: show(c.spent - c.estimate) })}
                          </span>
                        ) : (
                          <span className="ok-text">{t('{amount} left', { amount: show(c.estimate - c.spent) })}</span>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="estimate-chips">
                        {c.items.length > 0 && (
                          <span className="estimate-chip">
                            <Icon name="calendar" size={12} /> {t('Itinerary')} · {itinerarySummary(c.category, c.items)} ·{' '}
                            {compact(c.itinerary, trip.displayCurrency)}
                          </span>
                        )}
                        {/* The estimates typed on this page as one chip (User's choice 1A, 2026-12-16): how many and
                            their total (those with a real cost at that cost); a check once all have one. */}
                        {c.additional.length > 0 && (
                          <span className={`estimate-chip additional${c.estimatesDone === c.additional.length ? ' spent' : ''}`}>
                            <Icon name={c.estimatesDone === c.additional.length ? 'check' : 'edit'} size={12} /> {t('Added by you')} ·{' '}
                            {c.additional.length} · {compact(c.extra + c.estimatesSpent, trip.displayCurrency)}
                          </span>
                        )}
                        <button
                          type="button"
                          className="estimate-chip add"
                          aria-label={t('Add an estimate to {name}', { name: CATEGORY_LABEL[c.category] })}
                          onClick={() => setSheet(c.category)}
                        >
                          <Icon name="plus" size={12} />
                        </button>
                      </div>
                    </>
                  )}
                  {/* The itinerary's items with what they really cost (User's choice 1A, 2026-12-16), before and
                      during the trip. */}
                  {unfolded && c.items.length > 0 && (
                    <table className={`estimate-table spent-table${wide ? ' wide' : ''}${c.items.some((i) => i.spentKey && i.spentKey === editing) ? ' editing' : ''}${transportKinds ? ' grouped by-kind' : foodCities ? ' grouped' : ''}`}>
                      <thead>
                        <tr>
                          <th>{CATEGORY_LABEL[c.category]}</th>
                          {transportKinds ? <th className="num">{t('Uses')}</th> : wide && <th>{t('Day')}</th>}
                          <th className="num">{t('Estimate')}</th>
                          {wide && <th className="num">{t('Spent')}</th>}
                          <th className="spent-actions" aria-label={t('Actions')} />
                        </tr>
                      </thead>
                      <tbody>
                        {transportKinds ? (
                          <TransportRows items={c.items} ctl={ctl} />
                        ) : foodCities ? (
                          <CityRows items={c.items} stays={stays} ctl={ctl} />
                        ) : (
                          c.items.map((item) => (
                            <tr key={item.id}>
                              <NameCell item={item} wide={wide} />
                              <SpentCells ctl={ctl} estimate={itemAmount(item, trip)} spentKey={item.spentKey} />
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}
                  {unfolded && started && (c.spentItems.length > 0 || (!c.items.length && !c.additional.length)) && (
                    <table className="estimate-table">
                      <thead>
                        <tr>
                          <th>{t('Logged on the days')}</th>
                          <th>{t('Day')}</th>
                          <th className="num">{t('Amount')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.spentItems.map((item) => (
                          <tr key={item.id}>
                            <td>{item.name}</td>
                            <td className="muted">{dayText(item)}</td>
                            <td className="num">{amount(item)}</td>
                          </tr>
                        ))}
                        {c.spentItems.length === 0 && (
                          <tr>
                            <td colSpan={3} className="muted">
                              {t('Nothing logged on the days yet.')}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  )}
                  {/* The estimates typed by hand, each with its circle (User's choice V1, 2026-12-16). */}
                  {unfolded && c.additional.length > 0 && (
                    <YourEstimates trip={trip} estimates={c.additional} spent={c.estimatesSpent} done={c.estimatesDone} />
                  )}
                </li>
              )
            })}
          </ul>
          {categories.length === 0 && <p className="muted small">{t('Prices on the places of your days and their routes add up here.')}</p>}
          {/* A real button, not a link (User, 2026-12-16). */}
          <button type="button" className="estimate-add" onClick={() => setSheet('new')}>
            <Icon name="plus" size={14} /> {t('Add an estimate')}
          </button>
        </>
      )}
      {sheet && (
        <EstimateSheet
          trip={trip}
          category={sheet === 'new' ? undefined : sheet}
          categories={categories}
          onClose={() => setSheet(null)}
        />
      )}
    </section>
  )
}

interface ItemDraft {
  id: string
  label: string
  amount: string
  currency: string
}

/**
 * A category's estimate (4A): its total, what comes from the itinerary (read-only: changed on the places
 * themselves) and the additional estimates ("Action figures", "Suica"…; the name is optional) as name · amount ·
 * remove. Nothing is saved until Save. Without a given category ("Add an estimate") it starts with a picker.
 */
function EstimateSheet({
  trip,
  category: fixed,
  categories,
  onClose,
}: {
  trip: Trip
  category?: ExpenseCategory
  categories: CategoryMoney[] | null
  onClose: () => void
}) {
  const all = trip.estimates ?? []
  const newItem = (): ItemDraft => ({ id: crypto.randomUUID(), label: '', amount: '', currency: trip.displayCurrency })
  const draftsOf = (category: ExpenseCategory): ItemDraft[] => {
    const own = all
      .filter((e) => e.category === category)
      .map((e) => ({ id: e.id, label: e.label, amount: String(e.amount.amount), currency: e.amount.currency }))
    return own.length ? own : [newItem()]
  }
  const [category, setCategory] = useState<ExpenseCategory>(
    () => fixed ?? CATEGORIES.find((c) => !categories?.some((m) => m.category === c)) ?? 'other',
  )
  const [items, setItems] = useState(() => draftsOf(category))
  const show = useMoney(trip)
  const currencies = [...new Set([trip.displayCurrency, ...currencyChoices(trip)])]
  const current = categories?.find((c) => c.category === category)
  const fromItinerary = current?.items ?? []

  const typed = items.filter((item) => item.amount.trim() !== '')
  const valid = typed.every((item) => Number.isFinite(Number(item.amount)) && Number(item.amount) >= 0)
  const extra = valid ? sumItems(typed.map((i) => ({ amount: { amount: Number(i.amount), currency: i.currency } })), trip) : null
  const total = extra != null && current ? current.itinerary + extra : extra

  const change = (id: string, patch: Partial<ItemDraft>) => setItems(items.map((item) => (item.id === id ? { ...item, ...patch } : item)))

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    const kept: Estimate[] = typed.map((item) => ({
      id: item.id,
      label: item.label.trim() || CATEGORY_LABEL[category],
      category,
      amount: { amount: Number(item.amount), currency: item.currency },
      // What it really cost (the circle) stays as it was.
      ...(all.find((x) => x.id === item.id)?.spent ? { spent: all.find((x) => x.id === item.id)!.spent } : {}),
    }))
    void updateTrip(trip.id, { estimates: [...all.filter((x) => x.category !== category), ...kept] }).then(onClose)
  }

  return (
    <Sheet title={fixed ? CATEGORY_LABEL[fixed] : t('New estimate')} onClose={onClose}>
      <form className="estimate-sheet" onSubmit={submit}>
        {!fixed && (
          <div className="category-field">
            <label className="field-label" htmlFor="estimate-category">
              {t('Category')}
            </label>
            <CategorySelect
              id="estimate-category"
              value={category}
              onChange={(next) => {
                setCategory(next)
                setItems(draftsOf(next))
              }}
            />
          </div>
        )}
        <div>
          <p className="estimate-sheet-total">{total != null ? show(total) : '—'}</p>
          <p className="muted small">{t('estimated for the trip')}</p>
        </div>
        <div className="estimate-sheet-cols">
          <div>
            <p className="estimate-items-title">
              {t('From the itinerary')} · {current ? show(current.itinerary) : show(0)}
            </p>
            {fromItinerary.length ? (
              <>
                <ul className="money-items">
                  {fromItinerary.map((item) => (
                    <li key={item.id}>
                      <span className="money-item-name">
                        <span>{item.name}</span>
                        <span className="muted small">{dayText(item)}</span>
                      </span>
                      <span className="num muted">{formatMoney(item.amount)}</span>
                    </li>
                  ))}
                </ul>
                <p className="muted small">{t('Change these on the places themselves.')}</p>
              </>
            ) : (
              <p className="muted small">{t('Nothing of it in the itinerary yet.')}</p>
            )}
          </div>
          <div className="estimate-additional">
            <p className="estimate-items-title">
              {t('Additional estimates')}
              {extra != null ? ` · ${show(extra)}` : ''}
            </p>
            {items.map((item) => (
              <div key={item.id} className="estimate-item">
                <input
                  aria-label={t('What')}
                  placeholder={t('What')}
                  value={item.label}
                  onChange={(e) => change(item.id, { label: e.target.value })}
                />
                <span className="estimate-amount">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    aria-label={t('Amount')}
                    placeholder="0"
                    value={item.amount}
                    onChange={(e) => change(item.id, { amount: e.target.value })}
                  />
                  {currencies.length > 1 ? (
                    <button
                      type="button"
                      className="estimate-currency"
                      title={t('Change the currency')}
                      onClick={() => change(item.id, { currency: currencies[(currencies.indexOf(item.currency) + 1) % currencies.length] })}
                    >
                      {item.currency}
                    </button>
                  ) : (
                    <span className="estimate-currency">{item.currency}</span>
                  )}
                </span>
                <button type="button" className="ghost icon-button" aria-label={t('Remove')} onClick={() => setItems(items.filter((x) => x.id !== item.id))}>
                  <Icon name="trash" size={18} />
                </button>
              </div>
            ))}
            <button type="button" className="link estimate-add" onClick={() => setItems([...items, newItem()])}>
              <Icon name="plus" size={14} /> {t('Add')}
            </button>
          </div>
        </div>
        <div className="row sheet-actions">
          <button type="submit" className="primary" disabled={!valid}>
            {t('Save')}
          </button>
          <button type="button" onClick={onClose}>
            {t('Cancel')}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
