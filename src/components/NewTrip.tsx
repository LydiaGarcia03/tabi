import { LOCALE } from '../i18n/language'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { db } from '../db/db'
import { WIDE } from '../breakpoints'
import { addDays, dateParts, daysBetween, formatDay, today, weekdayName } from '../dates'
import { CURRENCIES, currencyName } from '../data/countries'
import { createTrip } from '../db/trips'
import { navigate } from '../router'
import { useMediaQuery } from '../useMediaQuery'
import { CountryPicker } from './CountriesMoney'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { t, tn } from '../i18n/t'

/** When a trip happens: exact dates, or only a month and how many days (User's item 5, 2026-12-15). */
export interface TripWhen {
  startDate: string
  endDate: string
  /** Only the month is known: the days are "Day 1…N" from the 1st, without weekdays, until real dates are set. */
  monthOnly: boolean
}

// Month and weekday names in the app's language (Sunday first): "Jan", "S" / "jan", "D".
const MONTHS = Array.from({ length: 12 }, (_, i) => dateParts(`2023-${String(i + 1).padStart(2, '0')}-01`).month)
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => weekdayName(i).charAt(0))
const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const longDay = { format: (d: Date) => formatDay(d.toISOString().slice(0, 10)) }
const longDayYear = { format: (d: Date) => `${longDay.format(d)} ${d.getUTCFullYear()}` }
const monthYear = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', month: 'long', year: 'numeric' })
const monthLong = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', month: 'long' })

/**
 * New trip (User's choice N2 from a mock, 2026-12-15): one line per thing, each with its icon; "When" is a calendar
 * like Time off's (tap the first day, then the last) or a month + number of days; "my money" has its own line.
 */
export function NewTripSheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [countries, setCountries] = useState<string[]>([])
  const [when, setWhen] = useState<TripWhen | null>(null)
  const [travelers, setTravelers] = useState(1)
  const [money, setMoney] = useState<string | null>(null)
  // "My money" starts as the last trip made's (BRL at first), shown as the currency itself (User, 2026-12-16).
  const lastMoney = useLiveQuery(
    async () => (await db.trips.toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1)?.displayCurrency ?? 'BRL',
  )
  const currency = money ?? lastMoney ?? 'BRL'
  const [busy, setBusy] = useState(false)
  const ready = !!name.trim() && !!when

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    const tripId = await createTrip({ name: name.trim(), ...when, travelers, countries, displayCurrency: currency })
    navigate({ page: 'trip', tripId })
  }

  return (
    <Sheet title={t('New trip')} onClose={onClose}>
      <form className="new-trip" onSubmit={submit}>
        <div className="nt-line">
          <Icon name="edit" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Name, e.g. Japan 2028')} aria-label={t('Name')} required autoFocus />
        </div>
        <div className="nt-line">
          <Icon name="pin" />
          <div>
            <CountryPicker
              selected={countries}
              onAdd={(code) => setCountries([...countries, code])}
              onRemove={(code) => setCountries(countries.filter((c) => c !== code))}
            />
            <p className="muted small">{t('Their currencies come with today\'s rates.')}</p>
          </div>
        </div>
        <div className="nt-line">
          <Icon name="calendar" />
          <WhenPicker value={when} onChange={setWhen} />
        </div>
        <div className="nt-line">
          <Icon name="people" />
          <span className="row">
            <Stepper value={travelers} min={1} max={30} onChange={setTravelers} label={t('Travelers')} />
            <span className="muted small">{travelers === 1 ? t('traveler') : t('travelers')}</span>
          </span>
        </div>
        <div className="nt-line">
          <Icon name="wallet" />
          <span className="row wrap">
            <MyMoney value={currency} onChange={setMoney} />
            <span className="muted small">{t('my money: where the totals are shown')}</span>
          </span>
        </div>
        <div className="sheet-actions row">
          <button type="submit" className="primary" disabled={!ready || busy}>
            {t('Create trip')}
          </button>
          <button type="button" onClick={onClose}>
            {t('Cancel')}
          </button>
          {!when && name.trim() && <span className="muted small">{t('Choose when')}</span>}
        </div>
      </form>
    </Sheet>
  )
}

/** "My money": where the trip's totals are shown. */
function MyMoney({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('My money')}>
      {CURRENCIES.map((code) => (
        <option key={code} value={code}>
          {code} · {currencyName(code)}
        </option>
      ))}
    </select>
  )
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="stepper" role="group" aria-label={label}>
      <button type="button" className="ghost" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={t('Fewer')}>
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Math.round(Number(e.target.value))
          if (Number.isFinite(n) && n >= min && n <= max) onChange(n)
        }}
        aria-label={label}
      />
      <button type="button" className="ghost" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={t('More')}>
        +
      </button>
    </span>
  )
}

/** Dates | Month, with the calendar or the months. Also the trip's Settings. */
export function WhenPicker({ value, onChange }: { value: TripWhen | null; onChange: (when: TripWhen | null) => void }) {
  const [mode, setMode] = useState<'dates' | 'month'>(value?.monthOnly ? 'month' : 'dates')
  const days = value ? daysBetween(value.startDate, value.endDate) + 1 : 10
  // Switching to the other kind: nothing is chosen there yet (`null`; the trip's Settings keep what was saved).
  const switchTo = (m: 'dates' | 'month') => {
    if (m === mode) return
    setMode(m)
    if (value && value.monthOnly !== (m === 'month')) onChange(null)
  }

  return (
    <div className="when-picker">
      <div className="when-head">
        <div className="segmented" role="radiogroup" aria-label={t('When')}>
          {(['dates', 'month'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? 'active' : ''} onClick={() => switchTo(m)}>
              {m === 'dates' ? t('Dates') : t('Month')}
            </button>
          ))}
        </div>
      </div>
      {mode === 'dates' ? (
        <RangeCalendar
          start={value && !value.monthOnly ? value.startDate : null}
          end={value && !value.monthOnly ? value.endDate : null}
          around={value?.startDate}
          onChange={(startDate, endDate) => onChange({ startDate, endDate, monthOnly: false })}
        />
      ) : (
        <MonthChooser
          start={value?.monthOnly ? value.startDate : null}
          days={days}
          onChange={(startDate, count) => onChange({ startDate, endDate: addDays(startDate, count - 1), monthOnly: true })}
        />
      )}
    </div>
  )
}

function MonthChooser({ start, days, onChange }: { start: string | null; days: number; onChange: (start: string, days: number) => void }) {
  const [year, setYear] = useState(() => Number((start ?? today()).slice(0, 4)) + (start ? 0 : 1))
  const [count, setCount] = useState(days)
  const chosen = start ? { year: Number(start.slice(0, 4)), month: Number(start.slice(5, 7)) } : null
  const monthStart = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}-01`

  return (
    <div className="month-chooser">
      <div className="calendar-nav">
        <button type="button" className="ghost icon-button" onClick={() => setYear(year - 1)} aria-label={t('Previous year')}>
          <Icon name="back" size={18} />
        </button>
        <strong>{year}</strong>
        <button type="button" className="ghost icon-button" onClick={() => setYear(year + 1)} aria-label={t('Next year')}>
          <Icon name="forward" size={18} />
        </button>
      </div>
      <div className="month-grid">
        {MONTHS.map((label, i) => {
          const active = chosen?.year === year && chosen.month === i + 1
          return (
            <button key={label} type="button" className={active ? 'active' : ''} aria-pressed={active} onClick={() => onChange(monthStart(year, i + 1), count)}>
              {label}
            </button>
          )
        })}
      </div>
      <span className="row">
        <Stepper
          value={count}
          min={1}
          max={60}
          label={t('Days')}
          onChange={(n) => {
            setCount(n)
            if (start) onChange(start, n)
          }}
        />
        <span className="muted small">
          {chosen ? t('days sometime in {month}', { month: monthLong.format(utc(start!)) }) : t('days · choose the month')}
        </span>
      </span>
      <p className="muted small month-note">
        <Icon name="info" size={14} /> {t('Days are numbered (Day 1, Day 2…) until you choose the dates (any time, in the trip\'s Settings). The weather shows the month\'s average.')}
      </p>
    </div>
  )
}

/**
 * Like Time off's calendar: the trip as a blue band, Monday first; tap the first day, then the last (the days under
 * the mouse are shown while choosing). One month on phones, two on wider screens; ‹ › go to any month.
 */
export function RangeCalendar({
  start,
  end,
  around,
  onChange,
}: {
  start: string | null
  end: string | null
  /** The month to open on (else this month). */
  around?: string
  onChange: (start: string, end: string) => void
}) {
  const two = useMediaQuery(WIDE)
  const [first, setFirst] = useState(() => (start ?? around ?? today()).slice(0, 7) + '-01')
  // The first day tapped, waiting for the last.
  const [anchor, setAnchor] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const months = two ? [first, nextMonth(first)] : [first]

  const [from, to] = anchor ? sorted(anchor, hover ?? anchor) : [start, end]
  const tap = (date: string) => {
    if (!anchor) {
      setAnchor(date)
      return
    }
    const [a, b] = sorted(anchor, date)
    setAnchor(null)
    setHover(null)
    onChange(a, b)
  }

  const count = from && to ? daysBetween(from, to) + 1 : 0
  return (
    <div className="range-calendar">
      <p className="range-label small">
        {anchor ? (
          <>
            <strong>{longDay.format(utc(from!))} → {longDayYear.format(utc(to!))}</strong> · {tn(count, '{n} day', '{n} days')} {t('· tap the last day')}
          </>
        ) : start && end ? (
          <>
            <strong>
              {longDay.format(utc(start))} → {longDayYear.format(utc(end))}
            </strong>{' '}
            · {tn(count, '{n} day', '{n} days')}
          </>
        ) : (
          <span className="muted">{t('Tap the first day, then the last')}</span>
        )}
      </p>
      {/* The look of Time off's calendar (its classes): the trip as a blue band, Sunday first, always 6 weeks. */}
      <div className="away-cal range-cal">
        <div className="away-cal-nav">
          <button type="button" className="ghost icon-button" onClick={() => setFirst(nextMonth(first, -1))} aria-label={t('Previous month')}>
            <Icon name="back" size={16} />
          </button>
          <button type="button" className="ghost icon-button" onClick={() => setFirst(nextMonth(first))} aria-label={t('Next month')}>
            <Icon name="forward" size={16} />
          </button>
        </div>
        {months.map((month) => {
          const cells: (string | null)[] = Array.from({ length: utc(month).getUTCDay() }, () => null)
          cells.push(...monthDates(month))
          while (cells.length < 42) cells.push(null)
          return (
            <div key={month} className="away-month">
              <h4>{monthYear.format(utc(month))}</h4>
              <div className="away-grid" onMouseLeave={() => setHover(null)}>
                {WEEKDAYS.map((w, i) => (
                  <span key={i} className="dow">
                    {w}
                  </span>
                ))}
                {cells.map((date, i) => {
                  if (!date) return <span key={i} className="pad" aria-hidden="true" />
                  const inRange = !!from && !!to && date >= from && date <= to
                  const day = utc(date).getUTCDay()
                  const cls = [
                    'day',
                    (day === 0 || day === 6) && 'rest',
                    inRange && 'trip',
                    inRange && anchor && 'choosing',
                    date === from && 'r0 end',
                    date === to && 'r1 end',
                    date === today() && 'today',
                  ]
                    .filter(Boolean)
                    .join(' ')
                  return (
                    <button
                      key={date}
                      type="button"
                      className={cls}
                      aria-label={longDayYear.format(utc(date))}
                      aria-pressed={inRange}
                      onClick={() => tap(date)}
                      onMouseEnter={() => anchor && setHover(date)}
                    >
                      <span className="n">{Number(date.slice(8))}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function sorted(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a]
}

/** "YYYY-MM-01" of the month `step` months after `month`. */
function nextMonth(month: string, step = 1): string {
  const d = utc(month)
  d.setUTCMonth(d.getUTCMonth() + step)
  return d.toISOString().slice(0, 10)
}

function monthDates(month: string): string[] {
  const dates: string[] = []
  for (let date = month; date.slice(0, 7) === month.slice(0, 7); date = addDays(date, 1)) dates.push(date)
  return dates
}
