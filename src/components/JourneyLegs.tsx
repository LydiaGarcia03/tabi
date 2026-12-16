import { Fragment, type ReactNode } from 'react'
import { addDays, formatDay } from '../dates'
import type { Journey, JourneyLeg } from '../db/model'
import { AirportInput } from './AirportInput'
import { Icon } from './Icon'
import {
  formatDuration,
  journeyCarriers,
  journeyConnections,
  LONG_LAYOVER_MINUTES,
  TIGHT_CONNECTION_MINUTES,
  mergeLeg,
  totalMinutes,
  type Connection,
} from '../planning/journeys'
import { t } from '../i18n/t'

/** True when a leg has times, numbers or aircraft (shown only in the detailed editor). */
export function legsHaveDetails(journey: Journey): boolean {
  return (journey.legs ?? []).some((l) => l.departTime || l.arriveTime || l.minutes != null || l.number || l.aircraft)
}

/**
 * The fields opened by "+ Extra info", set apart on a tinted box with a title
 * so it's clear what was opened. Bookings (always open) show them plainly.
 */
export function ExtraInfo({ show, children }: { show: boolean; children: ReactNode }) {
  if (!show) return <>{children}</>
  return (
    <div className="journey-extra">
      <span className="journey-extra-title">{t('Extra info')}</span>
      {children}
    </div>
  )
}

/**
 * Editor for a journey with connections. Without `detailed`, only the
 * airlines and the connection cities (a rough sketch, to compare baggage
 * rules); `detailed` adds times, flight numbers and aircraft, and the layovers
 * (in an "Extra info" box when `boxed`).
 */
export function JourneyLegsEditor({
  journey,
  onChange,
  detailed,
  toggles,
  boxed = false,
}: {
  journey: Journey
  onChange: (journey: Journey) => void
  detailed: boolean
  /** "− Connections / ± Extra info", shown with the route. */
  toggles: ReactNode
  boxed?: boolean
}) {
  const legs = journey.legs ?? []
  const isFlight = journey.mode === 'flight'
  const noun = isFlight ? t('Flight') : t('Leg')
  const connections = journeyConnections(journey)
  const total = totalMinutes(journey)
  const carriers = journeyCarriers(journey)

  const setLeg = (i: number, changes: Partial<JourneyLeg>) =>
    onChange({ ...journey, legs: legs.map((leg, j) => (j === i ? { ...leg, ...changes } : leg)) })
  /** A connection city is both where one leg lands and where the next leaves: keep them in step. */
  const setPlace = (i: number, end: 'from' | 'to', value: string) => {
    const j = end === 'to' ? i + 1 : i - 1
    const other = end === 'to' ? 'from' : 'to'
    const old = legs[i][end]
    onChange({
      ...journey,
      legs: legs.map((leg, k) => {
        if (k === i) return { ...leg, [end]: value }
        if (k === j && (!leg[other] || leg[other] === old)) return { ...leg, [other]: value }
        return leg
      }),
    })
  }
  const removeLeg = (i: number) => {
    const rest = legs.filter((_, j) => j !== i)
    onChange(rest.length === 1 ? mergeLeg(journey, rest[0]) : { ...journey, legs: rest })
  }
  const addLeg = () => {
    const last = legs[legs.length - 1]
    // The new leg leaves from where the last one arrived; the old destination moves to the new leg.
    onChange({
      ...journey,
      legs: [...legs.slice(0, -1), { ...last, to: '' }, { from: '', to: last.to, carrier: last.carrier, departDay: last.arriveDay }],
    })
  }

  const mainAirline = carriers.length > 1 && (
    <label>
      {t('Main airline (its checked baggage usually applies on one ticket)')}
      <select
        value={journey.carrier && carriers.includes(journey.carrier) ? journey.carrier : ''}
        onChange={(e) => onChange({ ...journey, carrier: e.target.value || undefined })}
      >
        <option value="">{t('Best guess')}{detailed ? (' ' + t('(the one you fly longest)')) : ''}</option>
        {carriers.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  )

  // Flights: the airports autocomplete; other transport: a plain field.
  const placeField = (value: string, change: (text: string) => void, placeholder: string, label?: string) =>
    isFlight ? (
      <AirportInput value={value} onChange={change} placeholder={placeholder} aria-label={label} />
    ) : (
      <input value={value} onChange={(e) => change(e.target.value)} placeholder={placeholder} aria-label={label} />
    )

  if (!detailed) {
    return (
      <div className="journey-legs">
        <ol className="journey-route">
          <li>
            {placeField(legs[0]?.from ?? '', (text) => setLeg(0, { from: text }), isFlight ? t('From: city or airport') : t('From'), t('From'))}
          </li>
          {legs.map((leg, i) => (
            <li key={i} className="journey-route-leg">
              <span aria-hidden="true">
                <Icon name={isFlight ? 'plane' : 'arrow'} size={16} />
              </span>
              <input
                value={leg.carrier ?? ''}
                list={isFlight ? 'airline-names' : undefined}
                onChange={(e) => setLeg(i, { carrier: e.target.value })}
                placeholder={isFlight ? t('Airline') : t('Operator')}
                aria-label={isFlight ? t('Flight {n} airline', { n: i + 1 }) : t('Leg {n} operator', { n: i + 1 })}
              />
              <span aria-hidden="true">→</span>
              {placeField(
                leg.to,
                (text) => setPlace(i, 'to', text),
                i < legs.length - 1 ? t('Connection (optional)') : isFlight ? t('To: city or airport') : t('To'),
                i < legs.length - 1 ? t('Connection {n}', { n: i + 1 }) : t('To'),
              )}
              <button type="button" className="icon-button" onClick={() => removeLeg(i)} aria-label={isFlight ? t('Remove flight {n}', { n: i + 1 }) : t('Remove leg {n}', { n: i + 1 })}>
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ol>
        <button type="button" onClick={addLeg}>
          {isFlight ? t('+ Add a flight') : t('+ Add a leg')}
        </button>
        {toggles}
        {mainAirline}
      </div>
    )
  }

  return (
    <div className="journey-legs">
      {toggles}
      <ol className="journey-leg-list">
        {legs.map((leg, i) => (
          <li key={i}>
            {i > 0 && <ConnectionInfo connection={connections[i - 1]} />}
            <fieldset className="journey-leg">
              <legend>
                {noun} {i + 1}
              </legend>
              <div className="field-row">
                <label>
                  {t('From')}
                  {placeField(leg.from, (text) => setPlace(i, 'from', text), isFlight ? t('Type a city or airport') : t('Type a city or station'))}
                </label>
                <label>
                  {t('To')}
                  {placeField(leg.to, (text) => setPlace(i, 'to', text), isFlight ? t('Type a city or airport') : t('Type a city or station'))}
                </label>
              </div>
              <label>
                {isFlight ? t('Airline') : t('Operator')}
                <input value={leg.carrier ?? ''} list={isFlight ? 'airline-names' : undefined} onChange={(e) => setLeg(i, { carrier: e.target.value })} />
              </label>
              <ExtraInfo show={boxed}>
                <div className="field-row time-fields">
                  <TimeAndDay
                    label={t('Departs')}
                    date={journey.date}
                    time={leg.departTime}
                    day={leg.departDay}
                    onChange={(departTime, departDay) => setLeg(i, { departTime, departDay })}
                  />
                  <TimeAndDay
                    label={t('Arrives')}
                    date={journey.date}
                    time={leg.arriveTime}
                    day={leg.arriveDay}
                    onChange={(arriveTime, arriveDay) => setLeg(i, { arriveTime, arriveDay })}
                  />
                  <DurationInput label={isFlight ? t('Flight time') : t('Travel time')} minutes={leg.minutes} onChange={(minutes) => setLeg(i, { minutes })} />
                </div>
                <div className="field-row">
                  <label>
                    {isFlight ? t('Flight number') : t('Number')}
                    <input value={leg.number ?? ''} onChange={(e) => setLeg(i, { number: e.target.value })} placeholder={isFlight ? t('As on the ticket') : ''} />
                  </label>
                  {isFlight && (
                    <label>
                      {t('Aircraft')}
                      <input value={leg.aircraft ?? ''} onChange={(e) => setLeg(i, { aircraft: e.target.value })} placeholder={t('If you know it')} />
                    </label>
                  )}
                </div>
              </ExtraInfo>
              <button type="button" className="link danger-outline" onClick={() => removeLeg(i)}>
                {isFlight ? t('Remove flight {n}', { n: i + 1 }) : t('Remove leg {n}', { n: i + 1 })}
              </button>
            </fieldset>
          </li>
        ))}
      </ol>
      <button type="button" onClick={addLeg}>
        {isFlight ? t('+ Add a flight') : t('+ Add a leg')}
      </button>

      <p className="small journey-total">
        <strong>{legs.length - 1 === 1 ? '1 connection' : `${legs.length - 1} connections`}</strong>
        {total != null
          ? ` · ${t('total {time} door to door (flights + layovers)', { time: formatDuration(total) })}`
          : (' · ' + t('fill in every time and flight time to get the total'))}
      </p>

      {mainAirline}
    </div>
  )
}

/**
 * Each flight and layover, like Google Flights shows them, folded under a
 * one-line summary ("2 connections · 18 h of layovers", with a warning icon when one needs care).
 */
export function JourneyItinerary({ journey, timesOnly = false }: { journey: Journey; timesOnly?: boolean }) {
  const legs = journey.legs ?? []
  if (legs.length < 2) return null
  // A rough sketch (airlines only): one line, "NVT Gol → GRU Qatar Airways → DOH…", airlines in their own type style.
  if (!legs.some((l) => l.departTime || l.arriveTime || l.minutes != null)) {
    // Where the route is already shown (RouteChain), only the timed details are added.
    if (timesOnly) return null
    return (
      <span className="small journey-chain">
        {legs[0].from}
        {legs.map((l, i) => (
          <Fragment key={i}>
            {' '}
            <span className="carrier">{l.carrier ?? '?'}</span> → {l.to || (i < legs.length - 1 ? '…' : '?')}
          </Fragment>
        ))}
      </span>
    )
  }
  const connections = journeyConnections(journey)
  const layover = connections.every((c) => c.minutes != null && c.minutes >= 0)
    ? connections.reduce((sum, c) => sum + c.minutes!, 0)
    : undefined
  const warn = connections.some(
    (c) => c.changesAirport || (c.minutes != null && (c.minutes < TIGHT_CONNECTION_MINUTES || c.minutes >= LONG_LAYOVER_MINUTES)),
  )
  const day = (d?: number) => (d ? <sup>+{d}</sup> : null)
  return (
    <details className="journey-itinerary">
      <summary className="small">
        {connections.length === 1 ? '1 connection' : `${connections.length} connections`}
        {layover != null && ` · ${t('{time} of layovers', { time: formatDuration(layover) })}`}
        {warn && (
          <span className="warning">
            {' '}
            <Icon name="warning" size={14} />
          </span>
        )}
      </summary>
      <ol>
        {legs.map((leg, i) => (
          <li key={i}>
            {i > 0 && <ConnectionInfo connection={connections[i - 1]} />}
            <div className="journey-itinerary-leg small">
              <span>
                <strong>
                  {leg.departTime ?? '?'}
                  {day(leg.departDay)}
                </strong>{' '}
                {leg.from} →{' '}
                <strong>
                  {leg.arriveTime ?? '?'}
                  {day(leg.arriveDay)}
                </strong>{' '}
                {leg.to}
              </span>
              <span className="muted">
                {[leg.carrier, leg.number, leg.aircraft, leg.minutes != null && formatDuration(leg.minutes)].filter(Boolean).join(' · ')}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </details>
  )
}

/** "NVT" from "Navegantes (NVT)"; otherwise the name as typed. */
const shortPlace = (name: string) => /\(([A-Z0-9]{3,4})\)/.exec(name)?.[1] ?? name.trim()

/** The route as a chain, each carrier between the places it flies: NVT Gol → GRU Qatar → DOH Qatar → KIX. */
export function RouteChain({ journey }: { journey: Journey }) {
  const legs = journey.legs?.length ? journey.legs : [{ from: journey.from, to: journey.to, carrier: journey.carrier }]
  return (
    <span className="route-chain">
      <b>{shortPlace(legs[0].from) || '?'}</b>
      {legs.map((leg, i) => (
        <Fragment key={i}>
          {' '}
          <span className="route-chain-step">
            {leg.carrier && <span className="muted">{leg.carrier}</span>}
            <span aria-hidden="true">→</span>
            <b>{shortPlace(leg.to) || '?'}</b>
          </span>
        </Fragment>
      ))}
    </span>
  )
}

/**
 * Short facts about a journey as chips: date, stops, connections to watch
 * (long, tight, change of airport) and class.
 */
export function journeyChips(journey: Journey): { text: string; warn?: boolean }[] {
  const legs = journey.legs ?? []
  const stops = legs.length - 1
  const city = (name: string) => name.replace(/\s*\(.*?\)\s*/g, '').trim() || name
  const chips: { text: string; warn?: boolean }[] = []
  if (journey.date) chips.push({ text: formatDay(journey.date) + (journey.time ? ` ${journey.time}` : '') })
  if (stops > 0) chips.push({ text: stops === 1 ? '1 stop' : `${stops} stops` })
  else if (journey.stops) chips.push({ text: journey.stops })
  for (const c of journeyConnections(journey)) {
    // Warning chips get the warning icon where they are shown.
    if (c.changesAirport) chips.push({ text: t('change of airport in {city}', { city: city(c.at) }), warn: true })
    else if (c.minutes != null && c.minutes >= LONG_LAYOVER_MINUTES) chips.push({ text: `${formatDuration(c.minutes)} in ${city(c.at)}`, warn: true })
    else if (c.minutes != null && c.minutes >= 0 && c.minutes < TIGHT_CONNECTION_MINUTES) chips.push({ text: t('tight in {city}', { city: city(c.at) }), warn: true })
  }
  if (journey.cabin) chips.push({ text: journey.cabin })
  return chips
}

/** The time on the ground between two legs, with what to watch out for. */
export function ConnectionInfo({ connection }: { connection: Connection }) {
  const { minutes, at, changesAirport } = connection
  const warnings = [
    changesAirport && t('Change of airport: you must cross the city between them, with your bags'),
    minutes != null && minutes < 0 && t('The next flight leaves before this one lands: check the times and days'),
    minutes != null && minutes >= 0 && minutes < TIGHT_CONNECTION_MINUTES && t('Tight connection'),
    minutes != null && minutes >= LONG_LAYOVER_MINUTES && t('Long layover'),
  ].filter((w): w is string => !!w)
  return (
    <div className={`journey-connection${warnings.length ? ' warn' : ''}`}>
      <span>
        <Icon name="clock" size={15} /> {minutes != null && minutes >= 0 ? `${formatDuration(minutes)} layover` : t('Layover')}
        {at && ` in ${at}`}
      </span>
      {warnings.map((w) => (
        <span key={w} className="warning small">
          <Icon name="warning" size={14} /> {w}
        </span>
      ))}
    </div>
  )
}

/** Days after the first departure a time can be on ("+4"). */
const MAX_DAY_OFFSET = 4

function TimeAndDay({
  label,
  date,
  time,
  day,
  onChange,
}: {
  label: string
  date?: string
  time?: string
  day?: number
  onChange: (time: string | undefined, day: number | undefined) => void
}) {
  return (
    <label>
      {label}
      <span className="row time-and-day">
        <input type="time" value={time ?? ''} onChange={(e) => onChange(e.target.value || undefined, day)} />
        <select value={day ?? 0} onChange={(e) => onChange(time, Number(e.target.value) || undefined)} aria-label={t('{name}: day', { name: label })}>
          {/* Up to +4, not Google Flights' +2: a whole trip with long layovers takes days (User's 57 h to Japan). */}
          {Array.from({ length: Math.max(MAX_DAY_OFFSET, day ?? 0) + 1 }, (_, d) => d).map((d) => (
            <option key={d} value={d}>
              {d === 0 ? t('same day') : `+${d}`}
              {date ? ` (${formatDay(addDays(date, d))})` : ''}
            </option>
          ))}
        </select>
      </span>
    </label>
  )
}

function DurationInput({ label, minutes, onChange }: { label: string; minutes?: number; onChange: (minutes: number | undefined) => void }) {
  const h = minutes == null ? '' : String(Math.floor(minutes / 60))
  const m = minutes == null ? '' : String(minutes % 60)
  const update = (hours: string, mins: string) =>
    onChange(hours === '' && mins === '' ? undefined : (Number(hours) || 0) * 60 + (Number(mins) || 0))
  return (
    <label>
      {label}
      <span className="row time-and-day">
        <input type="number" min="0" inputMode="numeric" value={h} onChange={(e) => update(e.target.value, m)} aria-label={t('{name}: hours', { name: label })} placeholder="h" />
        <input type="number" min="0" max="59" inputMode="numeric" value={m} onChange={(e) => update(h, e.target.value)} aria-label={t('{name}: minutes', { name: label })} placeholder="min" />
      </span>
    </label>
  )
}
