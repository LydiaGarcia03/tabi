import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type CSSProperties } from 'react'
import { WIDE } from '../breakpoints'
import { DeleteTripDialog } from '../components/DeleteTripDialog'
import { Icon } from '../components/Icon'
import { ImportBackupSheet } from '../components/ImportBackup'
import { NewTripSheet } from '../components/NewTrip'
import { dateRange, daysBetween, today } from '../dates'
import { tripDatesText } from '../tripDates'
import { db } from '../db/db'
import type { Trip } from '../db/model'
import { usePendingDelete } from '../db/pendingDelete'
import { cityGroups, routeStays } from '../db/stays'
import { expenseNeedsBooking } from '../planning/journeys'
import { href } from '../router'
import { takeNewTripRequest } from '../tour/tour'
import { useMediaQuery } from '../useMediaQuery'
import { useSwipeRow } from '../useSwipeRow'
import { t, tc, tn } from '../i18n/t'

/**
 * All trips (User's picks from mocks, 2026-12-15): "Import a backup" beside "New trip". Phones: the cards as
 * before, a card swiped to the left deletes it. Computers (L2): the next trip (or the one happening) first with
 * a few facts — never money: it shows too much —, then the later ones as rows, past trips folded; a quiet trash
 * on each. Deleting asks first (DeleteTripDialog), then offers "Undo" (UndoDeleteBar).
 */
export function TripsPage() {
  const all = useLiveQuery(() => db.trips.orderBy('startDate').toArray())
  const pending = usePendingDelete()
  const wide = useMediaQuery(WIDE)
  // "Create my trip" at the end of the tour opens the form.
  const [creating, setCreating] = useState(takeNewTripRequest)
  const [importing, setImporting] = useState(false)
  const [deleting, setDeleting] = useState<Trip | null>(null)

  if (!all) return null
  const trips = all.filter((trip) => trip.id !== pending?.tripId)
  const now = today()
  const past = trips.filter((trip) => trip.endDate < now).reverse()
  const coming = trips.filter((trip) => trip.endDate >= now)

  return (
    <>
      <div className="page-title row between">
        <h1>{t('Trips')}</h1>
        <span className="row trips-actions">
          <button type="button" className="import-button" onClick={() => setImporting(true)}>
            <Icon name="upload" size={16} /> <span className="import-label-wide">{t('Import a backup')}</span>
            <span className="import-label-phone">{t('Import')}</span>
          </button>
          <button type="button" className="primary" onClick={() => setCreating(true)}>
            <Icon name="plus" /> {t('New trip')}
          </button>
        </span>
      </div>

      {creating && <NewTripSheet onClose={() => setCreating(false)} />}

      {trips.length === 0 && (
        <section className="empty-state">
          <p>{t('No trips yet.')}</p>
          <p className="muted small">{t('Create one to start planning, or import a backup from another device.')}</p>
        </section>
      )}

      {wide ? (
        <WideTrips coming={coming} past={past} onDelete={setDeleting} />
      ) : (
        <ul className="trip-cards">
          {trips.map((trip) => (
            <SwipeTripCard key={trip.id} trip={trip} onDelete={() => setDeleting(trip)} />
          ))}
        </ul>
      )}

      {importing && <ImportBackupSheet onClose={() => setImporting(false)} />}
      {deleting && <DeleteTripDialog trip={deleting} onClose={() => setDeleting(null)} />}
    </>
  )
}

/** Phones: the card as before; swiped to the left past the threshold it asks to delete the trip. */
function SwipeTripCard({ trip, onDelete }: { trip: Trip; onDelete: () => void }) {
  const { dx, handlers } = useSwipeRow(onDelete, 'left')
  return (
    <li className={`swipe-row trip-swipe${dx ? ' swiping' : ''}`} style={{ '--dx': `${dx}px` } as CSSProperties} {...handlers}>
      <span className="swipe-under" aria-hidden="true">
        <Icon name="trash" size={18} /> {t('Delete')}
      </span>
      <div className="swipe-content">
        <TripCard trip={trip} />
      </div>
    </li>
  )
}

function TripCard({ trip }: { trip: Trip }) {
  const days = dateRange(trip.startDate, trip.endDate).length
  return (
    <a className="trip-card" href={href({ page: 'trip', tripId: trip.id })} draggable={false}>
      <span className="trip-card-name">{trip.name}</span>
      <span className="muted small">
        {tripDatesText(trip)} · {tn(days, '{n} day', '{n} days')}
      </span>
      <span className="trip-card-when">{countdown(trip)}</span>
    </a>
  )
}

/** Computers (User's choice L2 without its date badge and money, 2026-12-15). */
function WideTrips({ coming, past, onDelete }: { coming: Trip[]; past: Trip[]; onDelete: (trip: Trip) => void }) {
  const [next, ...later] = coming
  if (!next && past.length === 0) return null
  return (
    <div className="trips-wide">
      {next ? <NextTrip trip={next} onDelete={() => onDelete(next)} /> : <span />}
      <div className="trips-later">
        {later.length > 0 && <p className="section-title">{t('Later · {n}', { n: later.length })}</p>}
        {later.map((trip) => (
          <TripRow key={trip.id} trip={trip} onDelete={() => onDelete(trip)} />
        ))}
        {past.length > 0 && (
          <details className="card disclosure trips-past">
            <summary>{t('Past trips · {n}', { n: past.length })}</summary>
            <div className="trips-past-list">
              {past.map((trip) => (
                <TripRow key={trip.id} trip={trip} onDelete={() => onDelete(trip)} />
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  )
}

function NextTrip({ trip, onDelete }: { trip: Trip; onDelete: () => void }) {
  const facts = useLiveQuery(async () => {
    const [stays, places, expenses] = await Promise.all([
      db.stays.where('tripId').equals(trip.id).toArray(),
      db.places.where('tripId').equals(trip.id).toArray(),
      db.expenses.where('tripId').equals(trip.id).toArray(),
    ])
    // What to book, as the Checklist counts it (places needing a ticket/table, hotels, flights, booked transport).
    const toBook = [
      ...places.filter((p) => p.bookAhead != null).map((p) => !!p.booked),
      ...expenses.filter((e) => !e.dayId && expenseNeedsBooking(e)).map((e) => !!e.booked),
    ]
    return {
      cities: cityGroups(routeStays(stays)).map((group) => group[0].city),
      booked: toBook.filter(Boolean).length,
      toBook: toBook.length,
    }
  }, [trip.id])
  const days = dateRange(trip.startDate, trip.endDate).length
  const now = today()
  const toStart = daysBetween(now, trip.startDate)
  const happening = toStart <= 0

  return (
    <section className="card next-trip">
      <div className="row between">
        <span className="next-trip-kicker">{happening ? t('Happening now') : t('Next trip')}</span>
        <TrashButton trip={trip} onClick={onDelete} />
      </div>
      <a className="next-trip-main" href={href({ page: 'trip', tripId: trip.id })}>
        <span className="next-trip-text">
          <strong className="next-trip-name">{trip.name}</strong>
          <span className="muted small">
            {tripDatesText(trip)} · {tn(days, '{n} day', '{n} days')}
          </span>
          {facts && facts.cities.length > 0 && <span className="small">{facts.cities.join(' → ')}</span>}
        </span>
        <span className="next-trip-count">
          <span className="next-trip-number num">{happening ? t('Day {n}', { n: daysBetween(trip.startDate, now) + 1 }) : toStart}</span>
          <span className="muted small">{happening ? t('of {n}', { n: days }) : toStart === 1 ? t('day to go') : t('days to go')}</span>
        </span>
      </a>
      {facts && (
        <div className="next-trip-facts">
          <span>
            <strong className="num">{facts.toBook ? t('{n} of {m}', { n: facts.booked, m: facts.toBook }) : '—'}</strong> {t('booked')}
          </span>
          <span>
            <strong className="num">{facts.cities.length}</strong> {facts.cities.length === 1 ? t('city') : t('cities')}
          </span>
          <span>
            <strong className="num">{trip.travelers ?? 1}</strong> {(trip.travelers ?? 1) === 1 ? t('traveler') : t('travelers')}
          </span>
        </div>
      )}
    </section>
  )
}

function TripRow({ trip, onDelete }: { trip: Trip; onDelete: () => void }) {
  const days = dateRange(trip.startDate, trip.endDate).length
  return (
    <div className="trip-row">
      <a href={href({ page: 'trip', tripId: trip.id })}>
        <strong>{trip.name}</strong>
        <span className="muted small">
          {tripDatesText(trip)} · {tn(days, '{n} day', '{n} days')} · {countdown(trip)}
        </span>
      </a>
      <TrashButton trip={trip} onClick={onDelete} />
    </div>
  )
}

/** A quiet trash like the app's other row tools (gray, red on hover). */
function TrashButton({ trip, onClick }: { trip: Trip; onClick: () => void }) {
  return (
    <button type="button" className="ghost icon-button trip-trash" onClick={onClick} aria-label={t('Delete {name}', { name: trip.name })} title={t('Delete trip')}>
      <Icon name="trash" size={18} />
    </button>
  )
}

function countdown(trip: Trip): string {
  const now = today()
  const toStart = daysBetween(now, trip.startDate)
  if (toStart > 1) return t('In {n} days', { n: toStart })
  if (toStart === 1) return t('Tomorrow')
  if (now <= trip.endDate) return t('Day {n} · happening now', { n: daysBetween(trip.startDate, now) + 1 })
  return tc('trip', 'Done')
}
