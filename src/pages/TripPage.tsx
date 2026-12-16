import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { dayMoney, expensesBudget, itemsBudget, travelersOf, tripStarted } from '../budget'
import { MoneyTotals } from '../components/BudgetView'
import { Checklist, type PlaceToBook } from '../components/Checklist'
import { DayCard } from '../components/DayCard'
import { Icon, type IconName } from '../components/Icon'
import { StartHere } from '../components/StartHere'
import { StaysEditor } from '../components/StaysEditor'
import { TripLayout } from '../components/TripLayout'
import { tripDatesText } from '../tripDates'
import { dayRoute } from '../db/baseStops'
import { db } from '../db/db'
import { dayWalking, legKey } from '../db/legs'
import type { Trip } from '../db/model'
import { cityLabel } from '../db/stays'
import { orderPlaces, updateTrip } from '../db/trips'
import { useRefreshStalePlaces } from '../places/refresh'
import { expenseNeedsBooking } from '../planning/journeys'
import { dayRides, passCoverage } from '../planning/railPasses'
import { href } from '../router'
import { useDraft } from '../useDraft'
import { useOnline } from '../useOnline'
import { DaysTitle } from '../components/DaysTitle'
import { useTripHolidays } from '../holidays/holidays'
import { TimeOffCard, TimeOffLine } from '../components/TimeOff'
import { useTimeOff } from '../planning/useTimeOff'
import { vacationDaysOf, vacationPeriods } from '../planning/timeOff'
import { t, tn } from '../i18n/t'
type OverviewView = 'days' | 'cities' | 'checklist' | 'notes'

/**
 * Phones: the itinerary page's tabs (User's choice A from a mock, 2026-10-27). The last one was "More" (notes,
 * export, trip settings) until those moved to the Settings section (User, 2026-12-15): now just the notes.
 */
const VIEWS: { id: OverviewView; label: string; icon: IconName }[] = [
  { id: 'days', label: t('Days'), icon: 'calendar' },
  { id: 'cities', label: t('Cities'), icon: 'pin' },
  { id: 'checklist', label: t('Checklist'), icon: 'check' },
  { id: 'notes', label: t('Notes'), icon: 'note' },
]

export function TripPage({ tripId }: { tripId: string }) {
  const [view, setView] = useState<OverviewView>('days')
  // `null` = not found; `undefined` = still loading.
  const trip = useLiveQuery(async () => (await db.trips.get(tripId)) ?? null, [tripId])
  const days = useLiveQuery(() => db.days.where('tripId').equals(tripId).sortBy('date'), [tripId])
  const places = useLiveQuery(() => db.places.where('tripId').equals(tripId).toArray(), [tripId])
  const legs = useLiveQuery(() => db.legs.where('tripId').equals(tripId).toArray(), [tripId])
  const expenses = useLiveQuery(() => db.expenses.where('tripId').equals(tripId).toArray(), [tripId])
  const stays = useLiveQuery(() => db.stays.where('tripId').equals(tripId).toArray(), [tripId])
  const options = useLiveQuery(() => db.options.where('tripId').equals(tripId).toArray(), [tripId])
  useRefreshStalePlaces(places)
  const online = useOnline()
  // TripLayout computes them too, for its sidebar (the country files are fetched once, shared).
  const holidays = useTripHolidays(trip, days, places, stays, online)
  const travelers = trip ? travelersOf(trip) : 1
  // Beside the trip's dates: "· 13 vacation days" (Time off, User 2026-11-02).
  const timeOff = useTimeOff(trip, expenses).count

  const overview = useMemo(() => {
    if (!days || !places || !legs || !expenses) return null
    const legMap = new Map(legs.map((l) => [legKey(l.fromPlaceId, l.toPlaceId), l]))
    // Fares covered by a rail pass in use leave the days' estimates.
    const { covered } = passCoverage(trip?.railPasses, dayRides(days, places, legMap))
    const byDay = new Map(
      days.map((day) => {
        const dayPlaces = places.filter((p) => p.dayId === day.id)
        const ordered = orderPlaces(day, dayPlaces)
        const route = dayRoute(day, ordered)
        const travelMinutes = route
          .slice(1)
          .flatMap((p, i) => legMap.get(legKey(route[i].id, p.id))?.segments ?? [])
          .reduce((sum, s) => sum + (s.durationMinutes ?? 0), 0)
        const money = dayMoney(day, 0, dayPlaces, legMap, travelers, covered)
        const estimate = itemsBudget(money.itinerary)
        const spent = expensesBudget(expenses.filter((e) => e.dayId === day.id))
        return [day.id, { places: ordered, travelMinutes, walking: dayWalking(route, legMap), estimate, spent, money }]
      }),
    )
    // Needed for the trip: what is booked ahead + the itinerary's estimates + the additional estimates.
    const total = itemsBudget([
      ...[...byDay.values()].flatMap((d) => [...d.money.bookAhead, ...d.money.itinerary]),
      ...expenses.filter((e) => !e.dayId),
      ...(trip?.estimates ?? []),
    ])
    // Phones: the Checklist tab shows how many things are still to book.
    const toBookCount =
      [...byDay.values()].flatMap((d) => d.money.bookAhead).filter((i) => !i.booked).length +
      expenses.filter((e) => !e.dayId && expenseNeedsBooking(e) && !e.booked).length +
      vacationPeriods(trip?.timeOff).filter((p) => !p.approved).length
    return { byDay, total, toBookCount }
  }, [days, places, legs, expenses, travelers, trip?.estimates, trip?.railPasses, trip?.timeOff])

  if (trip === undefined || days === undefined || !overview || !stays) return null
  if (!trip) return <NotFound />
  const { toBookCount } = overview

  return (
    <TripLayout trip={trip} active="itinerary">
      <TripHeader key={trip.id} trip={trip} dayCount={days.length} vacation={timeOff ? vacationDaysOf(timeOff) : undefined} />

      {/* Phones only: the days and the rest of the plan as a segmented control (User's choice B1 from a mock: unlike the
          bottom bar, which changes page); no title, the top bar has the trip's name and dates. */}
      <div className="overview-tabs overview-switch" role="tablist" aria-label={t('View')}>
        {VIEWS.map((v) => (
          <button key={v.id} type="button" role="tab" aria-selected={view === v.id} className={view === v.id ? 'active' : ''} onClick={() => setView(v.id)}>
            <Icon name={v.icon} size={15} />
            <span className="overview-tab-label">
              {v.label}
              {v.id === 'checklist' && toBookCount > 0 && (
                <span className="overview-tab-count" aria-label={t('{n} to book', { n: toBookCount })}>
                  {toBookCount}
                </span>
              )}
            </span>
          </button>
        ))}
      </div>

      {/* A new trip's first steps; on phones only on the Days tab. */}
      {view === 'days' && <StartHere trip={trip} stays={stays} days={days} hotels={(options ?? []).filter((o) => o.kind === 'hotel')} />}

      <div className={`overview-grid show-${view}`}>
        <section className="section overview-days">
          {/* Phones only (P3's phone version). */}
          {/* Time off needs real dates (not with only the month). */}
          {!trip.monthOnly && <TimeOffLine trip={trip} expenses={expenses ?? []} />}
          <DaysTitle holidays={holidays} />
          <ol className="day-cards">
            {days.map((day, i) => {
              const info = overview.byDay.get(day.id)!
              return (
                <li key={day.id}>
                  <DayCard
                    trip={trip}
                    day={day}
                    number={i + 1}
                    city={cityLabel(stays, day.date)}
                    places={info.places}
                    travelMinutes={info.travelMinutes}
                    walking={info.walking}
                    estimate={info.estimate}
                    spent={tripStarted(trip) ? info.spent : undefined}
                    holiday={holidays?.byDay.has(day.id)}
                  />
                </li>
              )
            })}
          </ol>
        </section>

        <div className="overview-side">
          <div className="overview-part" data-tab="cities">
          <StaysEditor
            trip={trip}
            stays={stays}
            expenses={expenses?.filter((e) => !e.dayId) ?? []}
            options={options ?? []}
            days={days ?? []}
            legs={legs ?? []}
          />
          </div>

          {/* Not on phones: there the bottom bar has Budget. */}
          <a className="card budget-link" href={href({ page: 'budget', tripId: trip.id })}>
            <span className="row between">
              <strong>{t('Trip budget')}</strong>
              <Icon name="forward" size={16} />
            </span>
            <MoneyTotals totals={overview.total.total} trip={trip} />
            <span className="muted small">{t('Needed for the trip: booked ahead + estimated')}</span>
          </a>

          {/* Not on phones: there it is a line above the days (TimeOffLine). */}
          {!trip.monthOnly && <TimeOffCard trip={trip} expenses={expenses ?? []} />}

          <div className="overview-part" data-tab="checklist">
          <Checklist
            trip={trip}
            toBook={days.flatMap((day) =>
              overview.byDay
                .get(day.id)!
                .places.filter((place): place is PlaceToBook['place'] => place.bookAhead != null)
                .map((place) => ({ place, day })),
            )}
            expenses={expenses?.filter((e) => !e.dayId) ?? []}
          />
          </div>
          <div className="overview-part" data-tab="notes">
          <TripNotes key={trip.id} trip={trip} />
          </div>
        </div>
      </div>
    </TripLayout>
  )
}

function TripHeader({ trip, dayCount, vacation }: { trip: Trip; dayCount: number; vacation?: number }) {
  const [name, setName] = useDraft(trip.name, (value) => updateTrip(trip.id, { name: value.trim() || trip.name }))
  return (
    <header className="hero trip-hero">
      <input className="hero-title" value={name} onChange={(e) => setName(e.target.value)} aria-label={t('Trip name')} />
      <p className="hero-meta">
        <Icon name="calendar" size={16} /> {tripDatesText(trip)} · {tn(dayCount, '{n} day', '{n} days')}
        {vacation != null && !trip.monthOnly && ` · ${tn(vacation, '{n} vacation day', '{n} vacation days')}`}
      </p>
    </header>
  )
}

function TripNotes({ trip }: { trip: Trip }) {
  const [notes, setNotes] = useDraft(trip.notes ?? '', (value) => updateTrip(trip.id, { notes: value || undefined }))
  return (
    <section className="card">
      <h2>{t('Notes')}</h2>
      <textarea
        rows={5}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder={t('Tips, flight time simulations, best area to stay…')}
        aria-label={t('Trip notes')}
      />
    </section>
  )
}

export function NotFound() {
  return (
    <section className="card">
      <p>{t('Not found. It may have been deleted.')}</p>
      <a href={href({ page: 'trips' })}>{t('← All trips')}</a>
    </section>
  )
}
