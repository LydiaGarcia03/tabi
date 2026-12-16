// Tiny hash router: URLs look like /tabi/#/trip/<id>. Hash URLs work on
// GitHub Pages (no server rewrites) and offline.

import { useSyncExternalStore } from 'react'
import type { OptionKind } from './db/model'
import { OPTION_KINDS } from './planning/optionKinds'

export type Route =
  | { page: 'trips' }
  | { page: 'trip'; tripId: string }
  | { page: 'day'; tripId: string; dayId: string }
  /** `kind`: open on that tab (e.g. from the Cities card, "transport"). */
  | { page: 'options'; tripId: string; kind?: OptionKind }
  | { page: 'budget'; tripId: string }
  | { page: 'logbook'; tripId: string }
  /** The trip's own settings (name, dates, money, export, delete). */
  | { page: 'trip-settings'; tripId: string }
  | { page: 'settings' }
  | { page: 'transit-spike' }
  | { page: 'icons' }

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  if (parts[0] === 'trip' && parts[1]) {
    if (parts[2] === 'day' && parts[3]) return { page: 'day', tripId: parts[1], dayId: parts[3] }
    if (parts[2] === 'options') {
      const kind = OPTION_KINDS.find((k) => k === parts[3])
      return kind ? { page: 'options', tripId: parts[1], kind } : { page: 'options', tripId: parts[1] }
    }
    if (parts[2] === 'budget') return { page: 'budget', tripId: parts[1] }
    if (parts[2] === 'logbook') return { page: 'logbook', tripId: parts[1] }
    if (parts[2] === 'settings') return { page: 'trip-settings', tripId: parts[1] }
    return { page: 'trip', tripId: parts[1] }
  }
  if (parts[0] === 'settings') return { page: 'settings' }
  if (parts[0] === 'dev' && parts[1] === 'transit') return { page: 'transit-spike' }
  if (parts[0] === 'dev' && parts[1] === 'icons') return { page: 'icons' }
  return { page: 'trips' }
}

export function href(route: Route): string {
  switch (route.page) {
    case 'trips':
      return '#/'
    case 'trip':
      return `#/trip/${encodeURIComponent(route.tripId)}`
    case 'day':
      return `#/trip/${encodeURIComponent(route.tripId)}/day/${encodeURIComponent(route.dayId)}`
    case 'options':
      return `#/trip/${encodeURIComponent(route.tripId)}/options${route.kind ? `/${route.kind}` : ''}`
    case 'budget':
      return `#/trip/${encodeURIComponent(route.tripId)}/budget`
    case 'logbook':
      return `#/trip/${encodeURIComponent(route.tripId)}/logbook`
    case 'trip-settings':
      return `#/trip/${encodeURIComponent(route.tripId)}/settings`
    case 'settings':
      return '#/settings'
    case 'transit-spike':
      return '#/dev/transit'
    case 'icons':
      return '#/dev/icons'
  }
}

export function navigate(route: Route): void {
  window.location.hash = href(route)
}

// The page Settings was opened from, so its back button returns there. Pages
// opened from Settings (the developer pages) don't count.
const SETTINGS_PAGES: Route['page'][] = ['settings', 'transit-spike', 'icons']
let beforeSettings = '#/'
window.addEventListener('hashchange', (e) => {
  const from = new URL(e.oldURL).hash
  if (parseRoute(window.location.hash).page === 'settings' && !SETTINGS_PAGES.includes(parseRoute(from).page)) {
    beforeSettings = from || '#/'
  }
})

export function settingsBackHref(): string {
  return beforeSettings
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return parseRoute(hash)
}
