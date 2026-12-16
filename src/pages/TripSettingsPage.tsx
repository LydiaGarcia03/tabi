import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { CountriesMoney } from '../components/CountriesMoney'
import { DeleteTripDialog } from '../components/DeleteTripDialog'
import { ExportCard } from '../components/ExportCard'
import { Icon } from '../components/Icon'
import { TripLayout } from '../components/TripLayout'
import { db } from '../db/db'
import type { Trip } from '../db/model'
import { setTripDates, updateTrip } from '../db/trips'
import { daysBetween } from '../dates'
import { WhenPicker, type TripWhen } from '../components/NewTrip'
import { Sheet } from '../components/Sheet'
import { navigate } from '../router'
import { tripDatesText } from '../tripDates'
import { useDraft } from '../useDraft'
import { NotFound } from './TripPage'
import { t, tn } from '../i18n/t'

/**
 * The trip's settings as a section of its own (User's choice S1 from a mock, 2026-12-15; they were folds at the
 * end of the itinerary): the trip (name, dates, travelers), countries & money, export & backup, delete.
 * Phones: one column; wide screens: two.
 */
export function TripSettingsPage({ tripId }: { tripId: string }) {
  const trip = useLiveQuery(async () => (await db.trips.get(tripId)) ?? null, [tripId])
  const [deleting, setDeleting] = useState(false)
  if (trip === undefined) return null
  if (!trip) return <NotFound />

  return (
    <TripLayout trip={trip} active="settings">
      {/* Phones: no title (the bottom bar says where you are), like Budget. */}
      <header className="hero trip-settings-hero">
        <p className="hero-kicker trip-kicker">{trip.name}</p>
        <h1>{t('Settings')}</h1>
      </header>
      {/* Wide screens (User, 2026-12-16): Details with Countries & money under it on the left; export and delete on
          the right. Phones: one column in that order. */}
      <div className="trip-settings">
        <div className="trip-settings-main">
          <section className="card">
            <h2>{t('Details')}</h2>
            <TripDetails key={trip.id} trip={trip} />
          </section>
          <section className="card">
            <CountriesMoney trip={trip} />
          </section>
        </div>
        <div className="trip-settings-side">
          <ExportCard tripId={trip.id} plain />
          <section className="card danger-zone">
            <button type="button" className="danger-outline" onClick={() => setDeleting(true)}>
              <Icon name="trash" size={16} /> {t('Delete trip…')}
            </button>
          </section>
        </div>
      </div>
      {deleting && <DeleteTripDialog trip={trip} onClose={() => setDeleting(false)} onDeleted={() => navigate({ page: 'trips' })} />}
    </TripLayout>
  )
}

function TripDetails({ trip }: { trip: Trip }) {
  const [name, setName] = useDraft(trip.name, (value) => updateTrip(trip.id, { name: value.trim() || trip.name }))
  const [travelers, setTravelers] = useDraft(trip.travelers != null ? String(trip.travelers) : '', (value) => {
    const number = Number(value)
    if (value.trim() === '') void updateTrip(trip.id, { travelers: undefined })
    else if (Number.isInteger(number) && number >= 1) void updateTrip(trip.id, { travelers: number })
  })
  const [choosing, setChoosing] = useState(false)
  const dayCount = daysBetween(trip.startDate, trip.endDate) + 1

  return (
    <div className="settings-grid">
      <label>
        {t('Name')}
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="settings-when">
        <span className="settings-when-label">{t('When')}</span>
        <span className="settings-when-value">
          <Icon name="calendar" size={16} /> {tripDatesText(trip)} · {tn(dayCount, '{n} day', '{n} days')}
        </span>
        <button type="button" className="dashed-pill" onClick={() => setChoosing(true)}>
          <Icon name="edit" size={14} /> {t('Change')}
        </button>
      </div>
      <p className="muted small">
        {trip.monthOnly
          ? t('Only the month is set: days are numbered until you choose the dates. Each day keeps its places.')
          : t('Changing dates adds the new days. Days outside the dates are removed only if empty.')}
      </p>
      {choosing && <ChangeWhen trip={trip} onClose={() => setChoosing(false)} />}
      <label>
        {t('Travelers')}
        <input
          type="number"
          min="1"
          step="1"
          inputMode="numeric"
          placeholder="1"
          value={travelers}
          onChange={(e) => setTravelers(e.target.value)}
        />
      </label>
      <p className="muted small">
        {t('Tickets, meals and fares are per person: the budget counts them for everyone, unless a place says fewer people go.')}
      </p>
    </div>
  )
}

/** The same calendar / months as "New trip"; nothing changes before Save. */
function ChangeWhen({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const [when, setWhen] = useState<TripWhen | null>({ startDate: trip.startDate, endDate: trip.endDate, monthOnly: !!trip.monthOnly })
  const [busy, setBusy] = useState(false)

  async function save() {
    if (!when) return
    setBusy(true)
    await setTripDates(trip.id, when)
    onClose()
  }

  return (
    <Sheet title={t('When')} onClose={onClose}>
      <WhenPicker value={when} onChange={setWhen} />
      <div className="sheet-actions row">
        <button type="button" className="primary" disabled={!when || busy} onClick={() => void save()}>
          {t('Save')}
        </button>
        <button type="button" onClick={onClose}>
          {t('Cancel')}
        </button>
      </div>
    </Sheet>
  )
}
