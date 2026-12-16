// The app tour (computers): opened by the help button, and by itself the first time the app is opened. It shows the
// app on the example trip, chapter by chapter (User, 2026-11-02: say where each thing is done — editing the trip,
// exporting, the settings, what choosing an option does), with the rest of the page darkened.

import { useSyncExternalStore } from 'react'
import type { IconName } from '../iconPaths'
import type { Route } from '../router'
import type { ExampleTrip } from './exampleTrip'
import { t } from '../i18n/t'

const SEEN_KEY = 'tabi.tourSeen'

export interface TourStep {
  /** The part of the app it belongs to, shown above the title. */
  chapter: string
  title: string
  /** The explanation (before the points, when there are some). */
  text?: string
  /** One line each: a name in bold (or a button's icon) and what it is. */
  points?: [string | { icon: IconName; label: string }, string][]
  /** A line after the points. */
  after?: string
  /** The page the step is on. */
  route: (example: ExampleTrip) => Route
  /** What it highlights (the first match of each selector, all together); not found = the card alone in the middle. */
  target: string | string[]
}

const trips = (): Route => ({ page: 'trips' })
const trip = (e: ExampleTrip): Route => ({ page: 'trip', tripId: e.tripId })
const day = (e: ExampleTrip): Route => ({ page: 'day', tripId: e.tripId, dayId: e.dayId })
const options = (e: ExampleTrip): Route => ({ page: 'options', tripId: e.tripId })
const budget = (e: ExampleTrip): Route => ({ page: 'budget', tripId: e.tripId })
const logbook = (e: ExampleTrip): Route => ({ page: 'logbook', tripId: e.tripId })
const tripSettings = (e: ExampleTrip): Route => ({ page: 'trip-settings', tripId: e.tripId })

export const TOUR_STEPS: TourStep[] = [
  // The app
  {
    chapter: t('The app'),
    title: t('Your trips'),
    text: t('Every trip is a card here. New trip asks for a name, dates, how many people go and the countries; all of it can be changed later. The example trip is one of the cards.'),
    route: trips,
    target: ['.page-trips .page-title', '.page-trips .trips-wide'],
  },
  {
    chapter: t('The app'),
    title: t('Import a backup'),
    text: t('Open a trip’s backup file here to add that trip to this device: one exported on another device, or a copy you saved.'),
    route: trips,
    target: '.page-trips .import-button',
  },
  {
    chapter: t('The app'),
    title: t('App settings'),
    text: t('The button at the top right:'),
    points: [
      [t('Appearance'), t('light or dark theme.')],
      [t('Account & sync'), t('sign in with Google to have the same trips on your phone and computer.')],
      [t('Install the app'), t('to use it offline.')],
      [t('Your API keys'), t('your Google Maps key (the map, place search) and your NAVITIME key (train routes in Japan).')],
    ],
    route: trips,
    after: t('The globe beside it changes the app’s language.'),
    target: ['.app-bar .language-menu-button', '.app-bar .app-settings-link'],
  },

  // The trip
  {
    chapter: t('The trip'),
    title: t('The trip’s sections'),
    points: [
      [t('Itinerary'), t('the days, the cities and what to book.')],
      [t('Logbook'), t('your guide during the trip.')],
      [t('Options'), t('hotels, restaurants, places and transport you’re still deciding on.')],
      [t('Budget'), t('what it all costs.')],
      [t('Settings'), t('the trip’s dates, travelers, money, export and backup.')],
    ],
    after: t('Below them, every day with its city.'),
    route: trip,
    target: '.trip-sidebar',
  },
  {
    chapter: t('The trip'),
    title: t('Name and dates'),
    text: t('Click the name to rename the trip. Dates, travelers, countries and currencies are changed in the trip’s Settings section.'),
    route: trip,
    target: '.trip-hero',
  },
  {
    chapter: t('The trip'),
    title: t('One card per day'),
    text: t('Each day shows its city, its places, the time spent getting around and what it should cost. Click a day to plan it.'),
    route: trip,
    target: '.overview-days',
  },
  {
    chapter: t('The trip'),
    title: t('Cities and hotels'),
    text: t('Add each city with its dates: the days get their city from here. The pencil edits a city and its base (your hotel, or a station), used for distances and the way back at night. Between two cities, + Transport says how you’ll go.'),
    route: trip,
    target: '.overview-part[data-tab="cities"] > .card',
  },
  {
    chapter: t('The trip'),
    title: t('What to book'),
    text: t('Made from the itinerary: hotels, flights, the shinkansen, and tickets or tables marked as needing booking. Tick one once it’s booked for real. Your own reminders go at the end.'),
    route: trip,
    target: '.checklist-card',
  },
  {
    chapter: t('The trip'),
    title: t('The trip’s settings'),
    text: t('The Settings section changes:'),
    points: [
      [t('Details'), t('name, dates and how many people go.')],
      [t('Countries & money'), t('the countries, “my money” (where totals are shown) and the exchange rates.')],
    ],
    after: t('Deleting the trip is here too.'),
    route: tripSettings,
    target: '.trip-settings-main',
  },
  {
    chapter: t('The trip'),
    title: t('Export & backup'),
    text: t('Export to Organic Maps (KML or GPX) to have your places and routes on an offline map on your phone. The backup file is a copy of the whole trip, to keep or to open on another device.'),
    route: tripSettings,
    target: '.export-card',
  },

  // A day
  {
    chapter: t('A day'),
    title: t('The day, in order'),
    text: t('Click a place to edit it: arrival time, how long you stay, opening hours, cost, “ticket needed”, notes. Drag the handle on the right to change the order; Optimize order suggests the best one.'),
    route: day,
    target: '.day-list-column .timeline',
  },
  {
    chapter: t('A day'),
    title: t('Getting from one place to the next'),
    text: t('Between two places, the exact way: walk to the station, take the Ginza Line, walk to the park. Click it to see every step, edit them or draw them on the map, or get a suggested route (NAVITIME in Japan, Google elsewhere).'),
    route: day,
    target: '.leg-item:not(.empty)',
  },
  {
    chapter: t('A day'),
    title: t('Adding places'),
    text: t('Three ways:'),
    points: [
      [t('Search'), t('a name on Google, or paste coordinates.')],
      [t('The map'), t('click a spot, or a shop or sight on it.')],
      [t('Choose from my options'), t('the restaurants and places you’ve already compared.')],
    ],
    route: day,
    target: '.add-place',
  },
  {
    chapter: t('A day'),
    title: t('The map'),
    text: t('Places are numbered in order and each step is drawn in its line’s color. Offline map shows a map downloaded for the trip, for when there’s no internet.'),
    route: day,
    target: '.day-map-column',
  },
  {
    chapter: t('A day'),
    title: t('Share, print, next day'),
    text: t('Share sends the day as text (ready for WhatsApp, with Google Maps links); print gives it on paper. The arrows go to the day before and after.'),
    route: day,
    target: '.day-hero-actions',
  },

  // Options
  {
    chapter: t('Options'),
    title: t('Ideas to compare'),
    text: t('Everything you’re considering, by kind (hotels, restaurants, places, shops, transport) and by city. Add option saves one with its price, rating, location, photos and notes. Nothing here is in the itinerary yet.'),
    route: options,
    target: ['.page-options .hero', '.options-toolbar'],
  },
  {
    chapter: t('Options'),
    title: t('The score'),
    text: t('The options of a group are compared: price, distance (from your hotel) and your rating make a score from 0 to 100. “How the score works”, at the end of the page, changes what counts most.'),
    route: options,
    target: '.option-group',
  },
  {
    chapter: t('Options'),
    title: t('Favorite, choose, discard'),
    points: [
      [{ icon: 'star', label: t('Favorite') }, t('a favorite.')],
      [{ icon: 'check', label: t('Choose') }, t('into the itinerary. A hotel or transport asks for dates and price, and goes into the trip and the budget; a restaurant or place goes into a day.')],
      [{ icon: 'close', label: t('Discard') }, t('discarded.')],
    ],
    after: t('Putting something in the itinerary doesn’t mean it’s booked. When you really book it, tick “Booked” on it.'),
    route: options,
    target: '.option-row.status-chosen .option-actions',
  },

  // Money
  {
    chapter: t('Money'),
    title: t('Trip money'),
    text: t('What you’ve set aside, what is booked (paid), still to book and estimated, and whether money is left over or missing. Everything in your money.'),
    route: budget,
    target: '.trip-money',
  },
  {
    chapter: t('Money'),
    title: t('Estimates'),
    text: t('Per category: the prices in the itinerary plus your own estimates (souvenirs, the Suica…). Click a category to add one. Once the trip starts, what you spend each day is compared with them.'),
    route: budget,
    target: '.estimates-card',
  },

  // During the trip
  {
    chapter: t('During the trip'),
    title: t('The Logbook'),
    text: t('On the trip, pick the day and tap Follow: it uses your location to show where you are, what’s next and how to get there, even offline. Swipe a place to the right once you’ve visited it.'),
    route: logbook,
    target: ['.logbook-bar', '.logbook-day'],
  },
]

export type TourState =
  | { phase: 'closed' }
  | { phase: 'intro'; starting?: boolean }
  | { phase: 'steps'; step: number; example: ExampleTrip }
  | { phase: 'end'; example: ExampleTrip }

let state: TourState = { phase: 'closed' }
const listeners = new Set<() => void>()

export function setTour(next: TourState): void {
  state = next
  if (next.phase !== 'closed') markSeen()
  listeners.forEach((l) => l())
}

export function useTour(): TourState {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
    () => state,
  )
}

export function tourSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1'
  } catch {
    // Storage blocked: don't open it by itself on every visit.
    return true
  }
}

function markSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    // Not remembered.
  }
}

// "Create my trip" at the end of the tour opens the Trips page with the new trip form.
let newTripRequested = false

export function requestNewTrip(): void {
  newTripRequested = true
}

/** Whether the new trip form was asked for (once). */
export function takeNewTripRequest(): boolean {
  const asked = newTripRequested
  newTripRequested = false
  return asked
}
