import type { Budget } from '../budget'
import { dateParts } from '../dates'
import type { Day, Place, Trip } from '../db/model'
import { Icon } from './Icon'
import { formatDistance, formatDuration } from '../format'
import { href } from '../router'
import { MoneyTotals } from './BudgetView'
import { CityTag } from './TripLayout'
import { t, tn } from '../i18n/t'

interface Props {
  trip: Trip
  day: Day
  number: number
  /** "Osaka", "Osaka → Okinawa" or "". */
  city: string
  /** The day's places in visiting order. */
  places: Place[]
  /** Minutes of travel between the places (from the legs' segments). */
  travelMinutes: number
  /** Walked along the day's routes (`dayWalking`). */
  walking: { meters: number; estimated: boolean }
  /** The day's estimate: its places and routes (what needs booking is on the Budget page). */
  estimate: Budget | undefined
  /** Money really spent that day; only once the trip has started. */
  spent?: Budget
  /** A day off there (its name is in the note above the days). */
  holiday?: boolean
}

/** One day in the trip overview: calendar badge, title, route at a glance, totals. */
export function DayCard({ trip, day, number, city, places, travelMinutes, walking, estimate, spent, holiday }: Props) {
  const { weekday, day: dayOfMonth, month } = dateParts(day.date)
  const outside = day.date < trip.startDate || day.date > trip.endDate
  const shown = places.slice(0, 4)
  const hasEstimate = !!estimate && Object.keys(estimate.total).length > 0
  const hasSpent = !!spent && Object.keys(spent.total).length > 0
  const hasCosts = hasEstimate || hasSpent

  return (
    <a className={`day-card${places.length === 0 ? ' empty' : ''}`} href={href({ page: 'day', tripId: trip.id, dayId: day.id })}>
      {/* Only the month known: "Day / 3 / Jan", no weekday or date. */}
      <span className="date-badge" aria-hidden="true">
        <span className="date-badge-weekday">{trip.monthOnly ? t('Day') : weekday}</span>
        <span className="date-badge-day">{trip.monthOnly ? number : dayOfMonth}</span>
        <span className="date-badge-month">{month}</span>
      </span>
      <span className="day-card-body">
        <span className="day-card-kicker">
          {t('Day')} {number}
          {city && <CityTag city={city} />}
          {holiday && (
            <span className="tag holiday-tag">
              <Icon name="flag" size={11} /> {t('Holiday')}
            </span>
          )}
          {outside && <span className="tag">{t('outside trip dates')}</span>}
        </span>
        {/* Without a title, the route itself is the title. */}
        {day.title ? (
          <span className="day-card-title">{day.title}</span>
        ) : (
          places.length === 0 && <span className="day-card-title">{t('Free day')}</span>
        )}
        {places.length > 0 ? (
          <span className={day.title ? 'day-card-route' : 'day-card-route day-card-title'}>
            {shown.map((p) => p.name).join(' → ')}
            {places.length > shown.length && ` +${places.length - shown.length}`}
          </span>
        ) : (
          <span className="day-card-route muted">{t('Nothing planned yet')}</span>
        )}
        {(places.length > 0 || hasCosts) && (
          <span className="day-card-stats">
            {places.length > 0 && (
              <span>
                {tn(places.length, '{n} place', '{n} places')}
              </span>
            )}
            {travelMinutes > 0 && <span>{t('{time} travel', { time: formatDuration(travelMinutes) })}</span>}
            {walking.meters > 0 && (
              <span>
                {walking.estimated ? '≈ ' : ''}
                {formatDistance(walking.meters)} {t('on foot')}
              </span>
            )}
            {hasCosts && (
              <span>
                {/* Converted from yen, it reads "≈ R$420": an estimate either way. */}
                {hasEstimate && <MoneyTotals totals={estimate.total} trip={trip} resultOnly />}
                {hasSpent && (
                  <span className="spent-text">
                    {hasEstimate && ' · '}
                    <MoneyTotals totals={spent.total} trip={trip} resultOnly /> {t('spent')}
                  </span>
                )}
              </span>
            )}
          </span>
        )}
      </span>
    </a>
  )
}
