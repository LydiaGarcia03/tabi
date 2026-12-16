import { useState, type FormEvent } from 'react'
import { AIRLINES, findAirline } from '../data/airlines'
import { daysBetween } from '../dates'
import type { Expense, Journey, Trip } from '../db/model'
import { formatMoney } from '../format'
import {
  CABIN_HINTS,
  cleanJourney,
  JOURNEY_ICON,
  JOURNEY_LABEL,
  JOURNEY_MODES,
  journeyCarriers,
  mergeLegs,
  needsBooking,
  splitIntoLegs,
  withLegSummary,
} from '../planning/journeys'
import { BaggageBreakdown } from './AirlineGuide'
import { AirportInput } from './AirportInput'
import { Icon } from './Icon'
import { ExtraInfo, JourneyLegsEditor, legsHaveDetails } from './JourneyLegs'
import { currencyChoices } from '../money/currencies'
import { t, tn } from '../i18n/t'

/** "+ Connections" with what it does on a second line ("choose the airlines on the way"). */
function ToggleLink({ sign, label, hint, onClick }: { sign: '+' | '−'; label: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" className="link toggle-link" onClick={onClick}>
      <span>
        {sign} {label}
      </span>
      <span className="muted small">{hint}</span>
    </button>
  )
}

/** The journey without departure times, numbers or aircraft (and each leg's times). */
function withoutDetails(journey: Journey): Journey {
  return {
    ...journey,
    time: undefined,
    number: undefined,
    legs: journey.legs?.map(({ departTime, arriveTime, departDay, arriveDay, minutes, number, aircraft, ...leg }) => leg),
  }
}

/** What a booking form saves (the trip and day are added by the caller). */
export type BookingValues = Pick<Expense, 'category' | 'description' | 'amount' | 'notes'> &
  Partial<Pick<Expense, 'hotel' | 'journey' | 'booked'>>

/** "Booked": reserved in real life (being in the trip's expenses only means it's in the itinerary). */
function BookedCheck({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {t('Booked')}
    </label>
  )
}

interface FormProps {
  trip: Trip
  expense?: Expense
  onSave: (values: BookingValues) => Promise<void>
  onCancel: () => void
}

/** Hotel stay: nights from the dates (or typed), price per night or total. */
export function HotelForm({ trip, expense, onSave, onCancel }: FormProps) {
  const hotel = expense?.hotel
  const [name, setName] = useState(hotel?.name ?? '')
  const [checkIn, setCheckIn] = useState(hotel ? (hotel.checkIn ?? '') : trip.startDate)
  const [checkOut, setCheckOut] = useState(hotel ? (hotel.checkOut ?? '') : trip.endDate)
  const [typedNights, setTypedNights] = useState(hotel && !hotel.checkIn ? String(hotel.nights) : '')
  const [priceMode, setPriceMode] = useState<'night' | 'total'>(hotel && hotel.perNight == null ? 'total' : 'night')
  const [price, setPrice] = useState(
    hotel ? String(hotel.perNight ?? expense!.amount.amount) : '',
  )
  const [currency, setCurrency] = useState(expense?.amount.currency ?? trip.baseCurrency)
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [booked, setBooked] = useState(expense?.booked ?? false)

  const datesSet = !!checkIn && !!checkOut
  const nights = datesSet ? daysBetween(checkIn, checkOut) : Number(typedNights)
  const priceValue = Number(price)
  const total = priceMode === 'night' ? priceValue * nights : priceValue
  const valid =
    name.trim() !== '' &&
    Number.isInteger(nights) &&
    nights > 0 &&
    price.trim() !== '' &&
    Number.isFinite(priceValue) &&
    priceValue >= 0

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    await onSave({
      category: 'lodging',
      description: name.trim(),
      amount: { amount: total, currency },
      notes: notes.trim() || undefined,
      booked: booked || undefined,
      hotel: {
        name: name.trim(),
        checkIn: datesSet ? checkIn : undefined,
        checkOut: datesSet ? checkOut : undefined,
        nights,
        perNight: priceMode === 'night' ? priceValue : undefined,
      },
    })
  }

  return (
    <form className="expense-form booking-form" onSubmit={submit}>
      <h4>
        <Icon name="home" /> {t('Hotel')}
      </h4>
      <label>
        {t('Hotel name')}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Type the hotel’s name')} autoFocus />
      </label>
      <div className="field-row">
        <label>
          {t('Check-in')}
          <input type="date" value={checkIn} max={checkOut || undefined} onChange={(e) => setCheckIn(e.target.value)} />
        </label>
        <label>
          {t('Check-out')}
          <input type="date" value={checkOut} min={checkIn || undefined} onChange={(e) => setCheckOut(e.target.value)} />
        </label>
        {!datesSet && (
          <label>
            {t('Nights')}
            <input
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={typedNights}
              onChange={(e) => setTypedNights(e.target.value)}
            />
          </label>
        )}
      </div>
      {datesSet && (
        <p className="muted small">{nights > 0 ? tn(nights, '{n} night', '{n} nights') : t('Check-out must be after check-in.')}</p>
      )}
      <div className="segmented" role="radiogroup" aria-label={t('Price')}>
        {(
          [
            ['night', t('Price per night')],
            ['total', t('Total price')],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={priceMode === mode}
            className={priceMode === mode ? 'active' : ''}
            onClick={() => setPriceMode(mode)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="field-row">
        <label>
          {priceMode === 'night' ? t('Per night') : t('Total')}
          <input type="number" min="0" step="any" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <CurrencySelect trip={trip} value={currency} onChange={setCurrency} />
      </div>
      {priceMode === 'night' && valid && (
        <p className="small">
          {t('Total:')} <strong>{formatMoney({ amount: total, currency })}</strong> ({nights} × {formatMoney({ amount: priceValue, currency })})
        </p>
      )}
      <label>
        {t('Notes')}
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Booking number, breakfast included…')} />
      </label>
      <BookedCheck checked={booked} onChange={setBooked} />
      <FormButtons valid={valid} label={t('Save hotel')} onCancel={onCancel} />
    </form>
  )
}

/** A trip between cities (flight, shinkansen…) in the itinerary, as a trip-wide expense. */
export function JourneyForm({ trip, expense, onSave, onCancel }: FormProps) {
  const [journey, setJourney] = useState<Journey>(
    expense?.journey ?? { mode: 'flight', from: '', to: '', date: trip.startDate },
  )
  const [price, setPrice] = useState(expense ? String(expense.amount.amount) : '')
  const [currency, setCurrency] = useState(expense?.amount.currency ?? trip.displayCurrency)
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [booked, setBooked] = useState(expense?.booked ?? false)
  const priceValue = Number(price)
  const cleaned = cleanJourney(journey)
  const valid = cleaned.from !== '' && cleaned.to !== '' && price.trim() !== '' && Number.isFinite(priceValue) && priceValue >= 0

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    await onSave({
      category: 'transport',
      description: `${cleaned.from} → ${cleaned.to}`,
      amount: { amount: priceValue, currency },
      notes: notes.trim() || undefined,
      // Only something that needs booking can be booked (unticking "Booking needed" forgets it).
      booked: (booked && needsBooking(cleaned)) || undefined,
      journey: cleaned,
    })
  }

  return (
    <form className="expense-form booking-form" onSubmit={submit}>
      <h4>
        <Icon name={JOURNEY_ICON[journey.mode]} /> {JOURNEY_LABEL[journey.mode]}
      </h4>
      <JourneyFields journey={journey} onChange={setJourney} />
      <div className="field-row">
        <label>
          {t('Price')}
          <input type="number" min="0" step="any" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <CurrencySelect trip={trip} value={currency} onChange={setCurrency} />
      </div>
      <label>
        {t('Notes')}
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Booking code, seats, per person…')} />
      </label>
      {needsBooking(journey) && <BookedCheck checked={booked} onChange={setBooked} />}
      <FormButtons valid={valid} label={t('Save')} onCancel={onCancel} />
    </form>
  )
}

/**
 * Mode, route, time, carrier and class: shared by bookings and transport options.
 * `planning` (options): the departure time and number are only known once the
 * ticket is bought, so they stay folded under "+ Extra info" (with
 * connections: each leg's times, numbers and the layovers); the fare is in the
 * option's fares table, with its price.
 */
export function JourneyFields({
  journey,
  onChange,
  planning = false,
}: {
  journey: Journey
  onChange: (journey: Journey) => void
  planning?: boolean
}) {
  const set = (changes: Partial<Journey>) => onChange({ ...journey, ...changes })
  const isFlight = journey.mode === 'flight'
  const hasLegs = !!journey.legs?.length
  const [details, setDetails] = useState(!planning || !!journey.time || !!journey.number || legsHaveDetails(journey))
  const numberLabel = isFlight ? t('Flight number') : journey.mode === 'shinkansen' || journey.mode === 'train' ? t('Train') : t('Number')
  const detailsLabel = t('Extra info')
  const detailsHint = hasLegs
    ? isFlight
      ? t('times, flight numbers, aircraft, layovers')
      : t('times, numbers and layovers')
    : isFlight
      ? t('departure time, flight number')
      : t('departure time and {what}', { what: numberLabel.toLowerCase() })
  // With legs, the main airline is picked among theirs (the one flown longest by default).
  const airline = isFlight ? findAirline(hasLegs ? withLegSummary(journey).carrier : journey.carrier) : undefined

  // Right under the origin and destination: "+" opens more fields below, the same button as "−" closes them.
  const toggles = (
    <div className="journey-more">
      {hasLegs ? (
        <ToggleLink sign="−" label={t('Connections')} hint={isFlight ? t('back to a direct flight') : t('back to a direct journey')} onClick={() => onChange(mergeLegs(journey))} />
      ) : (
        <ToggleLink
          sign="+"
          label={t('Connections')}
          hint={isFlight ? t('choose the airlines on the way') : t('the stretches on the way')}
          onClick={() => onChange(splitIntoLegs(journey))}
        />
      )}
      {!details ? (
        <ToggleLink sign="+" label={detailsLabel} hint={detailsHint} onClick={() => setDetails(true)} />
      ) : (
        planning && (
          <ToggleLink
            sign="−"
            label={detailsLabel}
            hint={t('hide and clear the {what}', { what: detailsHint })}
            onClick={() => {
              setDetails(false)
              onChange(withoutDetails(journey))
            }}
          />
        )
      )}
    </div>
  )

  return (
    <>
      {isFlight && (
        <datalist id="airline-names">
          {AIRLINES.map((a) => (
            <option key={a.name} value={a.name} />
          ))}
        </datalist>
      )}
      <div className="segmented" role="radiogroup" aria-label={t('Mode')}>
        {JOURNEY_MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={journey.mode === m}
            className={journey.mode === m ? 'active' : ''}
            onClick={() => set({ mode: m })}
          >
            <Icon name={JOURNEY_ICON[m]} size={16} /> {JOURNEY_LABEL[m]}
          </button>
        ))}
      </div>
      <label>
        {hasLegs ? t('Date of the first departure') : t('Date')}
        <input type="date" value={journey.date ?? ''} onChange={(e) => set({ date: e.target.value || undefined })} />
      </label>
      {hasLegs ? (
        <JourneyLegsEditor journey={journey} onChange={onChange} detailed={details} toggles={toggles} boxed={planning} />
      ) : (
        <>
          <div className="field-row">
            <label>
              {t('From')}
              {isFlight ? (
                <AirportInput value={journey.from} onChange={(text) => set({ from: text })} placeholder={t('Type a city or airport')} />
              ) : (
                <input value={journey.from} onChange={(e) => set({ from: e.target.value })} placeholder={t('Type a city or station')} />
              )}
            </label>
            <label>
              {t('To')}
              {isFlight ? (
                <AirportInput value={journey.to} onChange={(text) => set({ to: text })} placeholder={t('Type a city or airport')} />
              ) : (
                <input value={journey.to} onChange={(e) => set({ to: e.target.value })} placeholder={t('Type a city or station')} />
              )}
            </label>
          </div>
          {toggles}
          <div className="field-row">
            <label>
              {isFlight ? t('Airline') : t('Operator')}
              <input
                value={journey.carrier ?? ''}
                list={isFlight ? 'airline-names' : undefined}
                onChange={(e) => set({ carrier: e.target.value })}
                placeholder={isFlight ? t('Type or choose the airline') : t('Type the company')}
              />
            </label>
            <label>
              {t('Total time (hours)')}
              <input
                type="number"
                min="0"
                step="0.25"
                inputMode="decimal"
                value={journey.durationHours ?? ''}
                onChange={(e) => set({ durationHours: e.target.value === '' ? undefined : Number(e.target.value) })}
              />
            </label>
          </div>
          {details && (
            <ExtraInfo show={planning}>
              <div className="field-row">
                <label>
                  {t('Departure time')}
                  <input type="time" value={journey.time ?? ''} onChange={(e) => set({ time: e.target.value || undefined })} />
                </label>
                <label>
                  {numberLabel}
                  <input value={journey.number ?? ''} onChange={(e) => set({ number: e.target.value })} placeholder={isFlight ? t('As on the ticket') : t('Train or bus number')} />
                </label>
              </div>
            </ExtraInfo>
          )}
          {journey.stops && <p className="muted small">{t('Connections noted:')} {journey.stops}.</p>}
        </>
      )}
      <div className="field-row">
        <label>
          {t('Class')}
          <input value={journey.cabin ?? ''} list={`cabins-${journey.mode}`} onChange={(e) => set({ cabin: e.target.value })} />
          <datalist id={`cabins-${journey.mode}`}>
            {CABIN_HINTS[journey.mode].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        {/* Options keep their fares (with prices) in their own table. */}
        {isFlight && !planning && (
          <label>
            {t('Fare')}
            <input
              value={journey.fare ?? ''}
              list="fare-names"
              onChange={(e) => set({ fare: e.target.value })}
              placeholder={t('The fare’s name, if any')}
            />
            {airline && (
              <datalist id="fare-names">
                {airline.checked.map((r) => (
                  <option key={r.fare} value={r.fare} />
                ))}
              </datalist>
            )}
          </label>
        )}
      </div>
      {isFlight && <BaggageBreakdown carriers={hasLegs ? journeyCarriers(journey) : [journey.carrier ?? '']} main={airline?.name} fare={journey.fare} />}
      {/* Flights always need booking (they go to the checklist); other modes when ticked, shinkansen by default. */}
      {!isFlight && (
        <label className="check">
          <input type="checkbox" checked={needsBooking(journey)} onChange={(e) => set({ bookingNeeded: e.target.checked })} />
          {t('Booking needed')}
        </label>
      )}
    </>
  )
}

function CurrencySelect({ trip, value, onChange }: { trip: Trip; value: string; onChange: (currency: string) => void }) {
  const currencies = currencyChoices(trip, value)
  return (
    <label>
      {t('Currency')}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {currencies.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  )
}

function FormButtons({ valid, label, onCancel }: { valid: boolean; label: string; onCancel: () => void }) {
  return (
    <div className="row sheet-actions">
      <button type="submit" className="primary" disabled={!valid}>
        {label}
      </button>
      <button type="button" onClick={onCancel}>
        {t('Cancel')}
      </button>
    </div>
  )
}
