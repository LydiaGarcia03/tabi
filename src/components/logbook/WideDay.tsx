import type { ReactNode } from 'react'
import { hoursText } from '../../export/itinerary'
import { distanceKm } from '../../geo'
import { compassDirection, formatDistance, type Position } from '../../location'
import type { Place } from '../../db/model'
import { floorLabel } from '../../places/floors'
import { Icon } from '../Icon'
import { DriverCardButton } from '../DriverCard'
import { StopCard, type Stop } from './StopCard'
import { SwipeRow } from './SwipeRow'
import { t, tn } from '../../i18n/t'

/**
 * Wide screens: the day as a list on the left (time, hours that day, distance while following; a click puts a
 * place in focus) and the place in focus on the right, sticky, with ‹ › to the one before / after.
 */
export function WideDay({
  stops,
  focus,
  onFocus,
  here,
  target,
  targetKicker,
  passing,
  guideChoice,
  onToggleVisited,
  date,
  travelers,
  position,
  error,
  radius,
  wayMap,
  baseRow,
}: {
  /** The map of the way to the place in focus, under its card. */
  wayMap?: ReactNode
  /** "Back to base" at the end of the list, with its driver card. */
  baseRow?: ReactNode
  stops: Stop[]
  focus: Stop
  onFocus: (placeId: string) => void
  here?: Stop
  /** The place you're guided to (next in order, or nearest). Only while following. */
  target?: Stop
  /** Its card's title: "Next · 2 of 5" / "Nearest". */
  targetKicker?: string
  /** Guiding in order: a later place you're at. Only while following. */
  passing?: Stop
  /** "Next in order | Nearest", above the day's list (User's choice 2C, 2026-11-01). */
  guideChoice: ReactNode
  /** A row swiped (dragged) to the right: visited / not visited. */
  onToggleVisited: (place: Place) => void
  date: string
  travelers: number
  position: Position | null
  error: string
  radius: number
}) {
  const index = stops.indexOf(focus)
  const visitedCount = stops.filter((s) => s.place.visited).length
  const kicker = focus === here ? undefined : focus === target ? targetKicker : t('Place {n} of {m}', { n: focus.number, m: stops.length })
  return (
    <div className="logbook-columns">
      <section className="card logbook-day">
        <div className="logbook-day-head">
          <p className="logbook-kicker">
            {t('The day ·')} {tn(stops.length, '{n} place', '{n} places')}
            {visitedCount > 0 && ` · ${t('{n} visited', { n: visitedCount })}`}
          </p>
          {guideChoice}
        </div>
        <ol className="logbook-list logbook-rows">
          {stops.map((stop) => {
            const m = position ? distanceKm(position, stop.place) * 1000 : null
            const hours = hoursText(stop.place, date)
            const floor = stop.place.inside && floorLabel(stop.place.inside.floor)
            return (
              <SwipeRow
                key={stop.place.id}
                visited={!!stop.place.visited}
                onToggle={() => onToggleVisited(stop.place)}
                className={[stop === here ? 'here' : stop.place.visited ? 'visited' : '', stop === focus ? 'focus' : ''].join(' ')}
              >
                <button type="button" className="logbook-row-main" aria-current={stop === focus} onClick={() => onFocus(stop.place.id)}>
                  <span className="logbook-number">{stop.place.visited ? <Icon name="check" size={14} /> : <span>{stop.number}</span>}</span>
                  <span className="logbook-name">
                    <span>{stop.place.name}</span>
                    {(stop.place.plannedTime || hours || floor) && (
                      <span className="muted small">{[stop.place.plannedTime, floor, hours].filter(Boolean).join(' · ')}</span>
                    )}
                  </span>
                  {m != null && (
                    <span className="logbook-distance">
                      {formatDistance(m)} {m >= radius && compassDirection(position!, stop.place)}
                    </span>
                  )}
                </button>
                <DriverCardButton place={stop.place} />
              </SwipeRow>
            )
          })}
        </ol>
        {baseRow}
        <p className="muted small logbook-swipe-hint">{t('Drag a place to the right when you\'ve visited it (again to untick).')}</p>
      </section>
      <div className="logbook-focus">
        <StopCard
          stop={focus}
          date={date}
          travelers={travelers}
          position={position}
          error={error}
          radius={radius}
          here={focus === here}
          kicker={kicker}
          passing={focus === target && passing ? { stop: passing, onOpen: () => onFocus(passing.place.id) } : undefined}
          onPrev={index > 0 ? () => onFocus(stops[index - 1].place.id) : undefined}
          onNext={index < stops.length - 1 ? () => onFocus(stops[index + 1].place.id) : undefined}
          withNext
        />
        {wayMap}
      </div>
    </div>
  )
}
