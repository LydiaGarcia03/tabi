import { useMemo, useRef, useState } from 'react'
import { COUNTRIES, COUNTRY_CURRENCY } from '../data/countries'
import { addDays, daysBetween, formatDay, weekdayName } from '../dates'
import type { Expense, TimeOff, Trip, VacationPeriod } from '../db/model'
import { updateTrip } from '../db/trips'
import { useWorkHolidays, type WorkHolidays } from '../holidays/holidays'
import { countTimeOff, DEFAULT_WORK_DAYS, toAskOf, vacationDaysOf, vacationPeriods, weekday, type HomeFlight, type TimeOffCount } from '../planning/timeOff'
import { useTimeOff } from '../planning/useTimeOff'
import { useDismiss } from '../useDismiss'
import { useOnline } from '../useOnline'
import { useMediaQuery } from '../useMediaQuery'
import { PHONE } from '../breakpoints'
import { Icon } from './Icon'
import { InfoTip } from './InfoTip'
import { Sheet } from './Sheet'
import { t, tn } from '../i18n/t'
import { LOCALE } from '../i18n/language'

// Time off (User's picks from mocks, 2026-11-02): on computers a card in the itinerary's side column with the answer
// (P1), and the trip's dates say "· 13 vacation days" as plain text (P3's text, opens nothing); on phones P3's line
// above the days ("13 vacation days · 20 away · 4 to ask ›"). A click on the card or the line opens A2 — the count as
// a short sum and the calendar of the days away — in a sheet, with its settings.
// Settings and calendar (User's picks from mocks, 2026-11-03): A's lines with icons (work calendar, working days,
// vacation days, CLT) and, in place of typed dates, the calendar of style 1: the trip a solid blue band, the flight days
// there and back a paler blue with a line on top and a round plane where you leave and come back home; vacation marked
// by tapping its first and last day (a green pill), days off that aren't vacation by tapping a day (purple); the
// workdays still to ask for a dashed red pill (S2); the legend behind "Legend ?" (L3).

/** "1 day" / "16 days": `one` and `other` are dictionary keys with {n}. */
const plural = (n: number, one: string, other: string) => tn(n, one, other)
const DAYS: [string, string] = ['{n} day', '{n} days']
const VACATION_DAYS: [string, string] = ['{n} vacation day', '{n} vacation days']

// The itinerary's card and line show the vacation planned ("Mon 27 Mar → Thu 20 Apr"), not the trip's dates, which the
// itinerary already shows (User, 2026-11-09); without a plan, the days traveling ("away" read as away from work).
const sortedPeriods = (timeOff: TimeOff | undefined) => [...vacationPeriods(timeOff)].sort((a, b) => a.from.localeCompare(b.from))
// With the year (User): "Mon 27 Mar → Thu 20 Apr 2028"; across New Year each date with its year
// ("Mon 27 Dec 2027 → Fri 7 Jan 2028").
const periodText = (p: VacationPeriod) => {
  const [fromYear, toYear] = [p.from.slice(0, 4), p.to.slice(0, 4)]
  return `${formatDay(p.from)}${fromYear !== toYear ? ` ${fromYear}` : ''} → ${formatDay(p.to)} ${toYear}`
}

/** Phones (P3): one line above the days; a tap opens the sheet. */
export function TimeOffLine({ trip, expenses }: { trip: Trip; expenses: Expense[] }) {
  const [open, setOpen] = useState(false)
  const { count } = useTimeOff(trip, expenses)
  const set = !!trip.timeOff?.country
  const toAsk = count?.plan?.toAsk
  const periods = sortedPeriods(trip.timeOff)

  return (
    <>
      <button type="button" className="time-off-line" onClick={() => setOpen(true)}>
        <span>
          {!set ? (
            <>
              <strong className="time-off-accent">{t('Plan your time off')}</strong> <span className="muted">{t('· Set up')}</span>
            </>
          ) : !count ? (
            <>
              <strong className="time-off-accent">{t('Time off')}</strong>{' '}
              <span className="muted">· {count === undefined ? t('loading holidays…') : t('check the dates')}</span>
            </>
          ) : (
            <>
              <strong className="time-off-accent">{plural(vacationDaysOf(count), ...VACATION_DAYS)}</strong>{' '}
              <span className="muted">
                ·{' '}
                {periods.length === 1
                  ? periodText(periods[0])
                  : periods.length > 1
                    ? t('{n} periods', { n: periods.length })
                    : tn(count.daysAway, '{n} day traveling', '{n} days traveling')}
                {toAsk ? ` · ${t('{n} to ask', { n: toAsk })}` : toAsk === 0 ? (' · ' + t('all approved')) : ''}
              </span>
              {count.clt && (!count.clt.startOk || count.clt.short) && (
                <span className="time-off-warn">
                  {' '}
                  <Icon name="warning" size={14} />
                </span>
              )}
            </>
          )}
        </span>
        <Icon name="forward" size={16} />
      </button>
      {open && (
        <Sheet title={t('Time off')} onClose={() => setOpen(false)}>
          <TimeOffSheet trip={trip} expenses={expenses} onClose={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  )
}

/** Computers (P1): a card in the side column; a click opens the sheet. */
export function TimeOffCard({ trip, expenses }: { trip: Trip; expenses: Expense[] }) {
  const [open, setOpen] = useState(false)
  const { count } = useTimeOff(trip, expenses)
  const set = !!trip.timeOff?.country
  const periods = sortedPeriods(trip.timeOff)

  return (
    <>
      <button type="button" className="card time-off-card" onClick={() => setOpen(true)}>
        <span className="row between">
          <strong>{t('Time off')}</strong>
          <Icon name="forward" size={16} />
        </span>
        {!set ? (
          <span className="muted small">{t('Plan your time off · Set up ›')}</span>
        ) : count === undefined ? (
          <span className="muted small">{t('Loading your work calendar\'s holidays (needs the internet once)…')}</span>
        ) : count === null ? (
          <span className="muted small">{t('Check the trip\'s dates.')}</span>
        ) : (
          <>
            <span>
              <strong className="time-off-number num">{vacationDaysOf(count)}</strong> {vacationDaysOf(count) === 1 ? t('vacation day') : t('vacation days')}
            </span>
            <span className="muted small">
              {periods.length
                ? periods.map((p, i) => (
                    <span key={p.from}>
                      {i > 0 && <br />}
                      {periodText(p)}
                    </span>
                  ))
                : `${tn(count.daysAway, '{n} day traveling', '{n} days traveling')} (${formatDay(count.away.leave)} → ${formatDay(count.away.back)})`}
              {count.plan ? (
                toAskOf(count) > 0 ? (
                  <>
                    {' · '}
                    <span className="time-off-warn">{toAskOf(count)} {t('still to ask for')}</span>
                  </>
                ) : (
                  (' · ' + t('all approved'))
                )
              ) : (
                (' · ' + t('not planned yet'))
              )}
            </span>
            {count.clt && (!count.clt.startOk || count.clt.short) && (
              <span className="small time-off-warn">
                <Icon name="warning" size={14} /> {!count.clt.startOk ? t("Can't start on {date} (CLT)", { date: formatDay(count.clt.start) }) : t('Shorter than 5 days (CLT)')}
              </span>
            )}
          </>
        )}
      </button>
      {open && (
        <Sheet title={t('Time off')} onClose={() => setOpen(false)}>
          <TimeOffSheet trip={trip} expenses={expenses} onClose={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  )
}

function TimeOffSheet({ trip, expenses, onClose }: { trip: Trip; expenses: Expense[]; onClose: () => void }) {
  const { count, holidays } = useTimeOff(trip, expenses)
  const [settings, setSettings] = useState(false)

  // Not set up yet: the settings first; cancelling them closes the sheet.
  if (settings || !trip.timeOff?.country)
    return (
      <div className="time-off-sheet">
        <TimeOffSettings trip={trip} expenses={expenses} onDone={() => (trip.timeOff?.country ? setSettings(false) : onClose())} />
      </div>
    )
  return (
    <div className="time-off-sheet">
      <div className="row between">
        <span className="muted small">{t('Work calendar:')} {workCalendarName(trip.timeOff ?? {}, holidays)}</span>
        {/* An orange pencil, so editing stands out (User, 2026-11-03: it was a "Settings" link). */}
        <button type="button" className="ghost icon-button time-off-edit" aria-label={t('Edit time off')} title={t('Edit')} onClick={() => setSettings(true)}>
          <Icon name="edit" size={18} />
        </button>
      </div>
      {count === undefined ? (
        <p className="muted small">{t('Loading your work calendar\'s holidays (needs the internet once)…')}</p>
      ) : count === null ? (
        <p className="muted small">{t('The trip\'s dates look wrong: check them in Trip settings.')}</p>
      ) : (
        <TimeOffSum count={count} trip={trip} holidays={holidays} onEdit={() => setSettings(true)} />
      )}
    </div>
  )
}

function workCalendarName(timeOff: TimeOff, holidays?: WorkHolidays): string {
  const country = COUNTRIES.find((c) => c.code === timeOff.country)?.name ?? timeOff.country ?? ''
  const region = timeOff.region && holidays?.regions.find(([code]) => code === timeOff.region)?.[1]
  return region ? `${country} · ${region}` : country
}

/**
 * R1 (User's choice from a mock, 2026-11-03): the vacation days as a big number with what is still to ask for, then
 * the same blocks as the editor (read-only), the CLT warnings and the calendar. The numbers follow the vacation
 * planned; what the trip needs is the minimum, under the days away.
 */
function TimeOffSum({ count, trip, holidays, onEdit }: { count: TimeOffCount; trip: Trip; holidays?: WorkHolidays; onEdit: () => void }) {
  const timeOff = trip.timeOff ?? {}
  const plan = count.plan
  return (
    <>
      <p className="time-off-hero">
        <strong className="num">{vacationDaysOf(count)}</strong> {vacationDaysOf(count) === 1 ? t('vacation day') : t('vacation days')}{' '}
        {!plan ? (
          <span className="muted">{t('· needed for the trip')}</span>
        ) : plan.toAsk === 0 ? (
          <span className="ok-text">{t('· all approved')}</span>
        ) : (
          <span className="time-off-warn">· {plan.approved === 0 ? t('all still to ask for') : t('{n} still to ask for', { n: plan.toAsk })}</span>
        )}
      </p>

      <AwayBlocks trip={trip} timeOff={timeOff} count={count} onPlan={onEdit} />

      <CltAlerts count={count} />

      <div className="row between away-cal-head">
        <span />
        <CalendarLegend flights={!!(count.away.out || count.away.home)} />
      </div>
      <AwayCalendar trip={trip} timeOff={timeOff} count={count} holidays={holidays?.dates} />
    </>
  )
}

interface BlocksEdit {
  setPeriods: (periods: VacationPeriod[]) => void
  setDaysOff: (daysOff: NonNullable<TimeOff['daysOff']>) => void
}

/**
 * D4 + N1 (User's choices from mocks, 2026-11-03): blocks whose left edge has the calendar's color — away (blue), each
 * vacation period (green; dashed while not approved), each day off (purple), the days away not in the vacation (dashed
 * red). With `edit` (the settings): an "Approved" switch and ✕ on each period, the day off's name edited in place;
 * without (the summary): a "To ask for" / "Approved" tag.
 */
function AwayBlocks({ trip, timeOff, count, edit, onPlan }: { trip: Trip; timeOff: TimeOff; count: TimeOffCount; edit?: BlocksEdit; onPlan?: () => void }) {
  const periods = vacationPeriods(timeOff)
  const daysOff = timeOff.daysOff ?? []
  const { out, home } = count.away
  const tripDays = daysBetween(trip.startDate, trip.endDate) + 1
  const holidayNames = count.holidays.map((h) => h.name)
  return (
    <div className="away-blocks">
      <div className="away-block away">
        <span className="away-block-body">
          <span className="away-block-head">{t('Traveling ·')} {plural(count.daysAway, ...DAYS)}</span>
          <span className="away-block-main">
            {formatDay(count.away.leave)} → {formatDay(count.away.back)}
          </span>
          {out || home ? (
            <span className="away-block-sub">
              {t('{n} of trip + {flights}', { n: tripDays, flights: plural(count.daysAway - tripDays, '{n} flight day', '{n} flight days') })}
            </span>
          ) : (
            <span className="away-block-sub">{t('The trip\'s dates · the flight days are added once your flights are in the itinerary')}</span>
          )}
          {[out, home].map(
            (f, i) =>
              f && (
                <span key={i} className="away-block-sub">
                  {airport(f.from)} → {airport(f.to)} {t('leaves {date}', { date: formatDay(f.leaves) })}
                  {f.time && ` ${f.time}`} · {t('lands {date}', { date: formatDay(f.lands) })}
                  {f.arriveTime && ` ${f.arriveTime}`}
                </span>
              ),
          )}
          {(out || home) && !(out && home) && <span className="away-block-sub">{out ? t('The flight back is added once it is in the itinerary') : t('The flight there is added once it is in the itinerary')}</span>}
          {!edit && (
            <span className="away-block-sub">
              {t('The trip needs at least {days}', { days: plural(count.vacation, ...VACATION_DAYS) })}
              {holidayNames.length > 0 && ` (${holidayNames.join(', ')} ${holidayNames.length === 1 ? t('is a holiday') : t('are holidays')})`}
            </span>
          )}
        </span>
      </div>

      {periods.length === 0 && (
        <div className="away-block vacation planned">
          <span className="away-block-body">
            <span className="away-block-head">{t('Vacation')}</span>
            {edit ? (
              <span className="away-block-sub">{t('Not planned yet: tap its first and last day on the calendar')}</span>
            ) : (
              <button type="button" className="link away-block-link" onClick={onPlan}>
                {t('Plan your vacation')} <Icon name="edit" size={13} />
              </button>
            )}
          </span>
        </div>
      )}
      {periods.map((p, i) => (
        <div key={p.from} className={`away-block vacation${p.approved ? '' : ' planned'}`}>
          <span className="away-block-body">
            <span className="away-block-head">{t('Vacation ·')} {plural(daysBetween(p.from, p.to) + 1, ...DAYS)}</span>
            <span className="away-block-main">
              {formatDay(p.from)} → {formatDay(p.to)}
            </span>
            {i === periods.length - 1 && count.unplanned === 0 && <span className="away-block-sub">{t('Covers every day traveling')}</span>}
          </span>
          {edit ? (
            <span className="away-block-end">
              <label className="away-approve" title={t('Tick it once your company approves this vacation')}>
                <input
                  type="checkbox"
                  role="switch"
                  className="toggle"
                  checked={!!p.approved}
                  onChange={(e) => edit.setPeriods(periods.map((q) => (q === p ? { ...q, approved: e.target.checked || undefined } : q)))}
                />
                {t('Approved')}
              </label>
              <button type="button" className="ghost icon-button" aria-label={t('Remove this vacation')} onClick={() => edit.setPeriods(periods.filter((q) => q !== p))}>
                <Icon name="close" size={14} />
              </button>
            </span>
          ) : (
            <span className={`away-tag ${p.approved ? 'yes' : 'no'}`}>{p.approved ? t('Approved') : t('To ask for')}</span>
          )}
        </div>
      ))}

      {daysOff.map((d) => (
        <div key={d.date} className="away-block dayoff">
          <span className="away-block-body">
            <span className="away-block-head">{t('Day off ·')} {formatDay(d.date)}</span>
            {edit ? (
              <DayOffName name={d.name} onChange={(name) => edit.setDaysOff(daysOff.map((x) => (x.date === d.date ? { ...x, name } : x)))} />
            ) : (
              <span className={`away-block-main${d.name ? '' : ' muted'}`}>{d.name || t('Not vacation')}</span>
            )}
          </span>
          {edit && (
            <span className="away-block-end">
              <button type="button" className="ghost icon-button" aria-label={t('Remove this day off')} onClick={() => edit.setDaysOff(daysOff.filter((x) => x.date !== d.date))}>
                <Icon name="close" size={14} />
              </button>
            </span>
          )}
        </div>
      ))}

      {count.unplanned > 0 && (
        <div className="away-block gap">
          <span className="away-block-body">
            <span className="away-block-head">{t('Not in your vacation ·')} {plural(count.unplanned, ...DAYS)}</span>
            <span className="away-block-main">{ranges(count.days.filter((d) => d.kind === 'vacation' && !d.planned).map((d) => d.date))}</span>
          </span>
        </div>
      )}
    </div>
  )
}

function CltAlerts({ count }: { count: TimeOffCount }) {
  const clt = count.clt
  return (
    <>
      {clt && !clt.startOk && (
        <p className="time-off-alert small">
          <strong>
            <Icon name="warning" size={14} /> {t("Vacation can't start on {date}", { date: formatDay(clt.start) })}
          </strong>
          <br />
          {t('Under the CLT it may not start in the 2 days before a holiday or the weekly rest (Sunday).')}
          {(clt.earlier || clt.later) &&
            ` ${t('Start on {dates} instead,', {
              dates: [clt.earlier, clt.later]
                .filter(Boolean)
                .map((d) => formatDay(d!))
                .join(` ${t('or')} `),
            })}`}{' '}
          {t('or confirm with your HR.')}
        </p>
      )}
      {clt?.short && (
        <p className="time-off-alert small">
          <strong>
            <Icon name="warning" size={14} /> {t('A vacation period is shorter than 5 days')}
          </strong>
          <br />
          {t('Under the CLT a period has at least 5 days (and one of the year\'s at least 14).')}
        </p>
      )}
    </>
  )
}

const monthFormat = new Intl.DateTimeFormat(LOCALE, { month: 'long', timeZone: 'UTC' })
const MONTHS = Array.from({ length: 12 }, (_, i) => {
  const name = monthFormat.format(new Date(Date.UTC(2000, i, 1)))
  return name[0].toUpperCase() + name.slice(1)
})

type Marking = 'vacation' | 'dayoff'

interface CalendarEdit {
  mode: Marking
  /** The first day of a vacation being marked, waiting for its last day. */
  pending?: string
  /** The day under the mouse while choosing the last day (the period shown dashed). */
  hover?: string
  /** The first day tapped is in the vacation: the period chosen is taken out of it (shown red). */
  removing?: boolean
  onDay: (date: string) => void
  onHover: (date: string | undefined) => void
}

/**
 * The months away: the trip as a solid blue band, the flight days there and back paler with a line on top (a round
 * plane where you leave home and come back), approved vacation as a green pill, days off as purple circles, the
 * workdays still to ask for as a dashed red pill, holidays as a dot. With `edit`, days are buttons.
 */
function AwayCalendar({ trip, timeOff, count, holidays, edit }: { trip: Trip; timeOff: TimeOff; count: TimeOffCount; holidays?: Map<string, string>; edit?: CalendarEdit }) {
  const { away } = count
  const work = new Set(timeOff.workDays ?? DEFAULT_WORK_DAYS)
  const periods = vacationPeriods(timeOff)
  const daysOff = new Map((timeOff.daysOff ?? []).map((d) => [d.date, d]))
  // The workdays away not in the vacation plan at all (planned but not approved ones are the outlined pill).
  const need = new Set(count.days.filter((d) => d.kind === 'vacation' && !d.planned).map((d) => d.date))
  const inFlight = (date: string, f?: HomeFlight) => !!f && date >= f.leaves && date <= f.lands
  const preview =
    edit?.mode === 'vacation' && edit.pending
      ? edit.hover && edit.hover !== edit.pending
        ? [edit.pending, edit.hover].sort()
        : [edit.pending, edit.pending]
      : undefined

  // Two months at a time (one on phones), from the month you leave home; ‹ › go to any month (User, 2026-11-03).
  const perPage = useMediaQuery(PHONE) ? 1 : 2
  const [firstMonth, setFirstMonth] = useState(away.leave.slice(0, 7))
  const months = Array.from({ length: perPage }, (_, i) => addMonths(firstMonth, i))

  return (
    <div className="away-cal">
      <div className="away-cal-nav">
        <button type="button" className="ghost icon-button" aria-label={t('Earlier months')} onClick={() => setFirstMonth(addMonths(firstMonth, -perPage))}>
          <Icon name="back" size={16} />
        </button>
        <button type="button" className="ghost icon-button" aria-label={t('Later months')} onClick={() => setFirstMonth(addMonths(firstMonth, perPage))}>
          <Icon name="forward" size={16} />
        </button>
      </div>
      {months.map((month) => {
        const start = `${month}-01`
        const cells: (string | null)[] = Array.from({ length: weekday(start) }, () => null)
        for (let d = start; d.startsWith(month); d = addDays(d, 1)) cells.push(d)
        // Always 6 weeks, so the calendar keeps its height when changing months (User, 2026-11-03: what was under
        // it moved up and down).
        while (cells.length < 42) cells.push(null)
        return (
          <div key={month} className="away-month">
            <h4>
              {MONTHS[Number(month.slice(5)) - 1]} {month.slice(0, 4)}
            </h4>
            <div className="away-grid" onMouseLeave={() => edit?.onHover(undefined)}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <span key={i} className="dow">
                  {d}
                </span>
              ))}
              {cells.map((date, i) => {
                if (!date) return <span key={i} className="pad" aria-hidden="true" />
                const isTrip = date >= trip.startDate && date <= trip.endDate
                const isAway = date >= away.leave && date <= away.back
                const period = periods.find((p) => date >= p.from && date <= p.to)
                const asks = need.has(date)
                const inPreview = preview && date >= preview[0] && date <= preview[1]
                const holiday = holidays?.get(date)
                const off = daysOff.get(date)
                const cls = [
                  'day',
                  !work.has(weekday(date)) && 'rest',
                  isTrip && 'trip',
                  isAway && !isTrip && 'fly',
                  (inFlight(date, away.out) || inFlight(date, away.home)) && 'flight',
                  date === away.leave && 'r0',
                  date === away.back && 'r1',
                  !inPreview && period && 'vac',
                  !inPreview && period && !period.approved && 'planned',
                  !inPreview && period?.from === date && 'v0',
                  !inPreview && period?.to === date && 'v1',
                  off && 'off',
                  !inPreview && !period && asks && 'ask',
                  asks && !need.has(addDays(date, -1)) && 'a0',
                  asks && !need.has(addDays(date, 1)) && 'a1',
                  inPreview && 'preview',
                  inPreview && edit?.removing && 'removing',
                  inPreview && date === preview[0] && 'p0',
                  inPreview && date === preview[1] && 'p1',
                ]
                  .filter(Boolean)
                  .join(' ')
                const title = [holiday, off && (off.name || t('Day off'))].filter(Boolean).join(' · ') || undefined
                const content = (
                  <>
                    {away.out && date === away.out.leaves && (
                      <span className="plane start" aria-hidden="true">
                        <Icon name="plane" size={10} weight={2.4} />
                      </span>
                    )}
                    {away.home && date === away.home.lands && (
                      <span className="plane end" aria-hidden="true">
                        <Icon name="plane" size={10} weight={2.4} />
                      </span>
                    )}
                    {holiday && <span className="holiday" aria-hidden="true" />}
                    <span className="n">{Number(date.slice(8))}</span>
                  </>
                )
                return edit ? (
                  <button
                    key={date}
                    type="button"
                    className={cls}
                    title={title}
                    aria-label={formatDay(date)}
                    onClick={() => edit.onDay(date)}
                    onMouseEnter={() => edit.onHover(date)}
                  >
                    {content}
                  </button>
                ) : (
                  <span key={date} className={cls} title={title}>
                    {content}
                  </span>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** L3: "Legend ?" opens a bubble over the calendar (hover with a mouse, a tap on touch screens). */
function CalendarLegend({ flights }: { flights: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, setOpen)
  return (
    <div ref={ref} className={`away-legend${open ? ' open' : ''}`}>
      <button type="button" className="away-legend-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t('Legend')} <span className="away-legend-q">?</span>
      </button>
      <div className="away-legend-pop" role="tooltip">
        <strong>{t('What the marks mean')}</strong>
        <span>
          <i className="k trip" /> <b>{t('Trip')}</b>
        </span>
        {flights && (
          <span>
            <i className="k fly" /> <b>{t('Flight days')}</b>
          </span>
        )}
        <span>
          <i className="k planned" /> <b>{t('Vacation')}</b> {t('planned, not approved yet')}
        </span>
        <span>
          <i className="k vac" /> <b>{t('Vacation')}</b> {t('approved')}
        </span>
        <span>
          <i className="k off" /> <b>{t('Day off')}</b> {t('not vacation')}
        </span>
        <span>
          <i className="k ask" /> <b>{t('Not in your vacation')}</b> {t('a workday while traveling')}
        </span>
        <span>
          <i className="k holiday" /> <b>{t('Holiday')}</b> {t('of your work calendar')}
        </span>
        {flights && (
          <span>
            <i className="k plane">
              <Icon name="plane" size={10} weight={2.4} />
            </i>{' '}
            <b>{t('Leave home / back home')}</b>
          </span>
        )}
      </div>
    </div>
  )
}

const WEEK = [1, 2, 3, 4, 5, 6, 0]
/** Sunday first, short ("Sun", "Dom"). */
const WEEK_LABEL = Array.from({ length: 7 }, (_, i) => weekdayName(i))

/** Guess from "my money": BRL → Brazil. */
const guessCountry = (trip: Trip) => Object.entries(COUNTRY_CURRENCY).find(([, currency]) => currency === trip.displayCurrency)?.[0]

/** "2028-03" + 2 → "2028-05". */
function addMonths(month: string, n: number): string {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1))
  return date.toISOString().slice(0, 7)
}

/** Consecutive dates as ranges: "Sat 1 → Sun 2 Apr, Thu 6 Apr". */
function ranges(dates: string[]): string {
  const parts: string[][] = []
  for (const d of dates) {
    const last = parts.at(-1)
    if (last && addDays(last.at(-1)!, 1) === d) last.push(d)
    else parts.push([d])
  }
  return parts.map((p) => (p.length === 1 ? formatDay(p[0]) : `${formatDay(p[0])} → ${formatDay(p.at(-1)!)}`)).join(', ')
}

/**
 * N1 (User's choice from a mock, 2026-11-03): a day off's name as its block's main line; "Add a name ✎" when there is
 * none; a tap turns it into an underlined field (no box), Enter or leaving it keeps it, Esc goes back.
 */
function DayOffName({ name, onChange }: { name?: string; onChange: (name: string | undefined) => void }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(name ?? '')
  if (editing)
    return (
      <input
        className="away-name-input"
        aria-label={t('Name of the day off')}
        placeholder={t('Bank hours, company day off…')}
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          onChange(text.trim() || undefined)
          setEditing(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            // Don't close the sheet: only leave the field.
            e.stopPropagation()
            e.preventDefault()
            setText(name ?? '')
            setEditing(false)
          }
        }}
      />
    )
  return (
    <button
      type="button"
      className={`away-name${name ? '' : ' empty'}`}
      onClick={() => {
        setText(name ?? '')
        setEditing(true)
      }}
    >
      {name || t('Add a name')} <Icon name="edit" size={12} />
    </button>
  )
}

/** "São Paulo (GRU)" → "GRU". */
const airport = (place: string) => place.match(/\(([A-Z]{3})\)/)?.[1] ?? place

/** Takes the days from → to out of the vacation periods (a period may split in two, each keeping its approval). */
function removePeriod(periods: VacationPeriod[], from: string, to: string): VacationPeriod[] {
  return periods.flatMap((p) => {
    if (p.to < from || p.from > to) return [p]
    return [p.from < from && { ...p, to: addDays(from, -1) }, p.to > to && { ...p, from: addDays(to, 1) }].filter((q): q is VacationPeriod => !!q)
  })
}

/**
 * Adds a planned (not approved) vacation period. Approved periods stay as they are (the new days around them become
 * periods of their own: they still need approving); the new days merge with the planned periods they touch.
 */
function addPeriod(periods: VacationPeriod[], from: string, to: string): VacationPeriod[] {
  const approved = periods.filter((p) => p.approved)
  let planned = periods.filter((p) => !p.approved)
  // The new days not already approved, as pieces.
  const pieces = approved.reduce<VacationPeriod[]>((left, p) => removePeriod(left, p.from, p.to), [{ from, to }])
  for (const piece of pieces) {
    const merged = { ...piece }
    planned = planned.filter((p) => {
      const touches = p.from <= addDays(merged.to, 1) && p.to >= addDays(merged.from, -1)
      if (touches) {
        if (p.from < merged.from) merged.from = p.from
        if (p.to > merged.to) merged.to = p.to
      }
      return !touches
    })
    planned.push(merged)
  }
  return [...approved, ...planned].sort((a, b) => a.from.localeCompare(b.from))
}

/** A's lines (User's choice from a mock, 2026-11-03), with the calendar to mark vacation and days off; Save / Cancel. */
function TimeOffSettings({ trip, expenses, onDone }: { trip: Trip; expenses: Expense[]; onDone: () => void }) {
  const [draft, setDraft] = useState<TimeOff>(() => {
    // Fields of the first version are dropped on save: typed leave / back, vacation days a year / used (User, 2026-11-03).
    const saved: TimeOff & { leave?: string; back?: string; perYear?: number; used?: number } = { ...trip.timeOff }
    delete saved.leave
    delete saved.back
    delete saved.perYear
    delete saved.used
    const country = saved.country ?? guessCountry(trip)
    return { ...saved, country, clt: saved.clt ?? (country === 'BR' ? true : undefined) }
  })
  const patch = (p: Partial<TimeOff>) => setDraft((d) => ({ ...d, ...p }))
  const online = useOnline()
  const holidays = useWorkHolidays(draft.country, draft.region, online)
  const count = useMemo(() => countTimeOff({ ...trip, timeOff: draft }, expenses, holidays?.dates ?? new Map()), [trip, draft, expenses, holidays])
  const [mode, setMode] = useState<Marking>('vacation')
  const [pending, setPending] = useState<string>()
  const [hover, setHover] = useState<string>()

  const workDays = draft.workDays ?? DEFAULT_WORK_DAYS
  const periods = vacationPeriods(draft)
  const daysOff = draft.daysOff ?? []
  const removing = !!pending && periods.some((p) => pending >= p.from && pending <= p.to)
  const setPeriods = (vacation: VacationPeriod[]) => patch({ vacation, approved: undefined })

  const onDay = (date: string) => {
    if (mode === 'dayoff') {
      patch({ daysOff: daysOff.some((d) => d.date === date) ? daysOff.filter((d) => d.date !== date) : [...daysOff, { date }].sort((a, b) => a.date.localeCompare(b.date)) })
    } else if (!pending) {
      setPending(date)
    } else {
      const [from, to] = [pending, date].sort()
      // Starting on a day already in the vacation takes the chosen days out of it (User, 2026-11-03).
      setPeriods(removing ? removePeriod(periods, from, to) : addPeriod(periods, from, to))
      setPending(undefined)
      setHover(undefined)
    }
  }

  const saveAll = async () => {
    const clean: TimeOff = {
      ...draft,
      vacation: periods.length ? periods.map((p) => (p.approved ? p : { from: p.from, to: p.to })) : undefined,
      approved: undefined,
      daysOff: daysOff.length ? daysOff.map((d) => (d.name?.trim() ? { date: d.date, name: d.name.trim() } : { date: d.date })) : undefined,
    }
    await updateTrip(trip.id, { timeOff: clean })
    onDone()
  }

  const { out, home } = count?.away ?? {}

  return (
    <div className="time-off-settings">
      <div className="to-line">
        <Icon name="building" size={18} />
        <div className="to-stack">
          <div className="to-pair">
            <select aria-label={t('Country of your work calendar')} value={draft.country ?? ''} onChange={(e) => {
              const country = e.target.value || undefined
              patch({ country, region: undefined, ...(country === 'BR' && draft.clt == null ? { clt: true } : {}) })
            }}>
              <option value="">{t('Choose a country…')}</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
            {draft.country && holidays && holidays.regions.length > 0 && (
              <select aria-label={t('Region of your work calendar')} value={draft.region ?? ''} onChange={(e) => patch({ region: e.target.value || undefined })}>
                <option value="">{t('National holidays only')}</option>
                {holidays.regions.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            <InfoTip label={t('About the work calendar')} align="end">
              <span className="tip-lines">
                <span>
                  <strong>{t('Choose where you work,')}</strong> {t('not where you travel.')}
                </span>
                <span>{t('A holiday there is a day off anyway, so it doesn’t use a vacation day.')}</span>
              </span>
            </InfoTip>
          </div>
        </div>
      </div>

      <div className="to-line">
        <Icon name="calendar" size={18} />
        <div className="chip-picker time-off-week" aria-label={t('Working days')}>
          {WEEK.map((d) => {
            const on = workDays.includes(d)
            return (
              <button
                key={d}
                type="button"
                className={on ? 'active' : undefined}
                aria-pressed={on}
                onClick={() => patch({ workDays: on ? workDays.filter((w) => w !== d) : [...workDays, d].sort() })}
              >
                {WEEK_LABEL[d]}
              </button>
            )
          })}
        </div>
      </div>

      <div className="to-line">
        <Icon name="done" size={18} />
        <div className="to-stack">
          <div className="row wrap between">
            <div className="segmented" role="radiogroup" aria-label={t('What a tap marks')}>
              {(
                [
                  ['vacation', t('Vacation')],
                  ['dayoff', t('Day off')],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  className={mode === value ? 'active' : ''}
                  onClick={() => {
                    setMode(value)
                    setPending(undefined)
                  }}
                >
                  <i className={`away-swatch ${value === 'vacation' ? 'vac' : 'off'}`} /> {label}
                </button>
              ))}
            </div>
            <CalendarLegend flights={!!(out || home)} />
          </div>
          <span className="muted small">
            {mode === 'dayoff' ? (
              t('Tap the days off that aren’t vacation (a tap again removes one)')
            ) : pending && hover && hover !== pending ? (
              <>
                {/* While choosing (mouse over the last day): how many days the period takes. */}
                <b className={removing ? 'time-off-removing' : undefined}>
                  {removing && `${t('Take out')} `}
                  {formatDay([pending, hover].sort()[0])} → {formatDay([pending, hover].sort()[1])} · {plural(Math.abs(daysBetween(pending, hover)) + 1, ...DAYS)}
                </b>{' '}
                {t('· tap to finish')}{' '}
                <button type="button" className="link" onClick={() => setPending(undefined)}>
                  {t('Cancel')}
                </button>
              </>
            ) : pending && removing ? (
              <>
                <b className="time-off-removing">{t('Take out from {date}', { date: formatDay(pending) })}</b> · {t('1 day · now tap the last day to take out')}{' '}
                <button type="button" className="link" onClick={() => setPending(undefined)}>
                  {t('Cancel')}
                </button>
              </>
            ) : pending ? (
              <>
                {t('Starts')} <b>{formatDay(pending)}</b> · {t('1 day · now tap the last day')}{' '}
                <button type="button" className="link" onClick={() => setPending(undefined)}>
                  {t('Cancel')}
                </button>
              </>
            ) : (
              <>
                {t('Tap the first and last day of your vacation')}{' '}
                <InfoTip label={t('How to change the vacation')}>
                  {t('Starting on a day already in your vacation takes the days you choose out of it. Each vacation period has an “Approved” box below: until it is ticked, the trip’s checklist has “Get your vacation approved”.')}
                </InfoTip>
              </>
            )}
          </span>
          {count ? (
            <AwayCalendar trip={trip} timeOff={draft} count={count} holidays={holidays?.dates} edit={{ mode, pending, hover, removing, onDay, onHover: setHover }} />
          ) : (
            <p className="muted small">{t('The trip\'s dates look wrong: check them in Trip settings.')}</p>
          )}

          {count && (
            <AwayBlocks trip={trip} timeOff={draft} count={count} edit={{ setPeriods, setDaysOff: (daysOff) => patch({ daysOff }) }} />
          )}
        </div>
      </div>

      <div className="to-line center">
        <Icon name="scale" size={18} />
        <div className="row between to-clt">
          <span>
            {t('Brazilian labor rules (CLT)')}{' '}
            <InfoTip label={t('About the CLT rules')}>
              {t('Vacation counts in calendar days (weekends and holidays inside it included); warns when it starts in the 2 days before a holiday or Sunday, or is shorter than 5 days.')}
            </InfoTip>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="toggle"
            aria-label={t('Brazilian labor rules (CLT)')}
            checked={!!draft.clt}
            onChange={(e) => patch({ clt: e.target.checked || undefined })}
          />
        </div>
      </div>

      <div className="row sheet-actions">
        <button type="button" className="primary" disabled={!draft.country} onClick={() => void saveAll()}>
          {t('Save')}
        </button>
        <button type="button" onClick={onDone}>
          {t('Cancel')}
        </button>
      </div>
    </div>
  )
}
