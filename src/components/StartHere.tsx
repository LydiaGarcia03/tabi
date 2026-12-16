import { useState, type ReactNode } from 'react'
import type { Day, Stay, Trip, TripOption } from '../db/model'
import { cityGroups, routeStays } from '../db/stays'
import { updateTrip } from '../db/trips'
import { href } from '../router'
import { Icon, type IconName } from './Icon'
import { Sheet } from './Sheet'
import { StayForm } from './StaysEditor'
import { t } from '../i18n/t'

/**
 * "Start here" above the days of a new trip (User's choice C2 with C1's pin, 2026-12-15): 1 the cities, 2 where you
 * sleep, 3 the days. The step to do now has its icon in red and a button; done ones get a green ✓. It goes away
 * once all three are done, or for good with ✕ (`Trip.hideStartHere`, synced: not shown again for this trip).
 */
export function StartHere({ trip, stays, days, hotels }: { trip: Trip; stays: Stay[]; days: Day[]; hotels: TripOption[] }) {
  const [editing, setEditing] = useState<Stay | 'new' | null>(null)
  const sorted = [...stays].sort((a, b) => a.startDate.localeCompare(b.startDate))
  const route = routeStays(sorted)
  const withoutBase = cityGroups(route).find((group) => group.some((s) => !s.base))
  const firstDay = days[0]
  const steps: { done: boolean; icon: IconName; title: string; hint: string; action: ReactNode }[] = [
    {
      done: sorted.length > 0,
      icon: 'pin',
      title: sorted.length > 0 ? t('Cities') : t('Which cities are you going to?'),
      hint:
        sorted.length > 0 ? cityGroups(route).map((g) => g[0].city).join(' → ') : t('In the order you’ll visit them, with the nights in each'),
      action: (
        <button type="button" className="primary" onClick={() => setEditing('new')}>
          <Icon name="plus" size={16} /> {t('Add the first city')}
        </button>
      ),
    },
    {
      done: route.length > 0 && !withoutBase,
      icon: 'bed',
      title: t('Where will you sleep?'),
      hint: withoutBase ? t('A hotel or a base in {city}', { city: withoutBase[0].city }) : t('A hotel or a base in each city'),
      action: withoutBase ? (
        <button type="button" className="primary" onClick={() => setEditing(withoutBase.find((s) => !s.base)!)}>
          {t('Set it')}
        </button>
      ) : null,
    },
    {
      done: days.some((d) => d.placeIds.length > 0),
      icon: 'calendar',
      title: t('Plan the days'),
      hint: t('The places to visit, day by day'),
      action: firstDay ? (
        <a className="button primary" href={href({ page: 'day', tripId: trip.id, dayId: firstDay.id })}>
          {t('Open day 1')}
        </a>
      ) : null,
    },
  ]
  if (trip.hideStartHere || steps.every((s) => s.done)) return null
  const current = steps.findIndex((s) => !s.done)
  const doneCount = steps.filter((s) => s.done).length

  return (
    <section className="card start-here" aria-label={t('Start here')}>
      <header className="start-here-head">
        <strong>{t('Start here')}</strong>
        {doneCount > 0 && <span className="muted small">{t('{n} of 3 done', { n: doneCount })}</span>}
        <button
          type="button"
          className="ghost icon-button start-here-close"
          onClick={() => void updateTrip(trip.id, { hideStartHere: true })}
          aria-label={t('Close the guide (it won\'t show again for this trip)')}
          title={t('Close (it won\'t show again for this trip)')}
        >
          <Icon name="close" size={18} />
        </button>
      </header>
      <ol className="start-here-steps">
        {steps.map((step, i) => (
          <li key={step.icon} className={step.done ? 'done' : i === current ? 'now' : 'later'}>
            <span className="start-here-icon">
              <Icon name={step.done ? 'check' : step.icon} size={20} />
            </span>
            <span className="start-here-text">
              <strong>{step.title}</strong>
              {step.hint && <span className="small">{step.hint}</span>}
              {i === current && step.action && <span className="start-here-action">{step.action}</span>}
            </span>
          </li>
        ))}
      </ol>
      {editing && (
        <Sheet title={editing === 'new' ? t('New city') : `Edit ${editing.city}`} onClose={() => setEditing(null)}>
          <StayForm
            trip={trip}
            stay={editing === 'new' ? undefined : editing}
            stays={sorted}
            hotels={hotels}
            defaults={{ startDate: trip.startDate, endDate: trip.endDate }}
            onDone={() => setEditing(null)}
          />
        </Sheet>
      )}
    </section>
  )
}
