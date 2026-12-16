// Trip data stored on the device (IndexedDB). Dates are local calendar dates
// as "YYYY-MM-DD" strings; timestamps are ISO 8601.

import type { Money, RouteOption, RouteSegment } from '../routing/types'

export interface Trip {
  id: string
  name: string
  startDate: string
  endDate: string
  /** The main currency: new prices start in it (e.g. JPY; the same as displayCurrency on a trip at home). */
  baseCurrency: string
  /** "My money": the currency totals are shown in (e.g. BRL). */
  displayCurrency: string
  /** 1 baseCurrency = exchangeRate displayCurrency (kept equal to its rate in `currencies`, for older data). */
  exchangeRate: number
  /** Countries visited (ISO 3166 codes, "JP"): suggest the currencies, steer place search and route times. */
  countries?: string[]
  /**
   * Currencies paid in other than displayCurrency, each with its rate to it. Absent on trips made before
   * (then baseCurrency with exchangeRate). Empty = a trip at home, no conversion.
   */
  currencies?: TripCurrency[]
  createdAt: string
  updatedAt: string
  /** Free notes for the whole trip (tips, flight time simulations…). */
  notes?: string
  /** Rough budget guesses, compared with what is already booked/spent. */
  estimates?: Estimate[]
  /**
   * What itinerary items really cost, typed on the Budget page (User, 2026-12-16), by `MoneyItem.spentKey`: a place's
   * id, a day's fares of one kind ("fares-<dayId>-<mode>"), a flight step ("fare-<segmentId>"), a trip-wide cost's
   * expense id. Absent = not yet; 0 = skipped. In "my money". Keys of items no longer in the itinerary are ignored.
   */
  itinerarySpent?: Record<string, Money>
  /** Reminders and shopping list. */
  checklist?: ChecklistItem[]
  /** Money already set aside for the trip (updated by hand). */
  savedMoney?: Money
  /** How many people are going (default 1): per-person prices are multiplied by it. */
  travelers?: number
  /** Rail passes compared with the fares of the days (Japan trips). */
  railPasses?: RailPass[]
  /** How many vacation days the trip takes (Itinerary → Time off). */
  timeOff?: TimeOff
  /**
   * Only the month is known (User's item 5, 2026-12-15): `startDate` is the month's 1st and `endDate` the last of
   * its N days; days are shown "Day 1…N" without dates or weekdays, holidays and time off wait for real dates, and
   * the weather is the month's average. Setting real dates (Settings) clears it.
   */
  monthOnly?: boolean
  /** The itinerary's "Start here" guide was closed with ✕ (not shown again for this trip, on any device). */
  hideStartHere?: boolean
}

/**
 * Time off (User's picks from mocks, 2026-11-02: A2 = the calendar + the count as a short sum, P1 = a card opening
 * it in a sheet, P3's "· 13 vacation days" beside the trip's dates). Unindexed, synced and backed up with the trip.
 * Leaving and coming back home come from the flights from and to home in the itinerary, else the trip's dates (the
 * typed `leave` / `back` of the first version are no longer read).
 */
export interface TimeOff {
  /** Work calendar: the company's country (ISO code) and region, whose holidays don't use vacation days. */
  country?: string
  region?: string
  /** Working weekdays, 0 = Sunday (default Monday–Friday). */
  workDays?: number[]
  /**
   * The vacation planned on the calendar (User, 2026-11-03), each period ticked `approved` once the company approved it;
   * until then the trip's checklist has "Get your vacation approved". Read with `vacationPeriods`.
   */
  vacation?: VacationPeriod[]
  /** Older data: periods already approved (read as approved vacation; replaced by `vacation` on the next save). */
  approved?: { from: string; to: string }[]
  /** Single days off that aren't vacation (a "folga", bank hours, a day the company gives), with an optional name. */
  daysOff?: { date: string; name?: string }[]
  /** Brazilian labor rules: vacation counted in calendar days, and the start / minimum length checks. */
  clt?: boolean
}

export interface VacationPeriod {
  /** "YYYY-MM-DD", inclusive. */
  from: string
  to: string
  approved?: boolean
}

/**
 * A rail pass (JR Pass, Kansai Area Pass…), typed by User: valid on some companies for some consecutive days. In use,
 * it is paid before the trip and the fares it covers leave the days' estimates.
 */
export interface RailPass {
  id: string
  name: string
  /** Per person. */
  price?: Money
  /** Consecutive days it is valid. */
  days: number
  /** "All JR", a JR company ("JR West"…) or another company's name as in the routes ("Osaka Metro"). */
  validOn: string[]
  /** Whether it covers the shinkansen too (the JR Pass does; area passes usually don't). */
  shinkansen?: boolean
  /** First day it is used ("YYYY-MM-DD"); absent = the days where it covers the most. */
  startDate?: string
  /** "Use this pass": in the budget and the days. */
  use?: boolean
  /** Bought (paid before the trip). */
  booked?: boolean
}

export interface TripCurrency {
  code: string
  /** 1 code = rate displayCurrency; 0 = not set yet. */
  rate: number
  /** Date of the European Central Bank rate filled in ("YYYY-MM-DD"); absent = typed by hand. */
  rateDate?: string
}

export interface Estimate {
  id: string
  label: string
  category: ExpenseCategory
  amount: Money
  /**
   * What it really cost, typed with the circle on the Budget page (User's choice V1, 2026-12-16): absent = not yet,
   * an amount of 0 = skipped (didn't buy it; it leaves the estimate total).
   */
  spent?: Money
}

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
  /** "YYYY-MM-DD", optional. */
  due?: string
}

/**
 * Days spent in one city (inclusive), e.g. Osaka 30 Mar – 1 Apr. A day in
 * two stays is a travel day ("Osaka → Okinawa").
 */
export interface Stay {
  id: string
  tripId: string
  city: string
  startDate: string
  endDate: string
  /** Reference point for distances (a station, the hotel…). */
  base?: StayBase
  /** How the city is visited (default "stay"). */
  kind?: StayKind
  /** The city's color, picked in its form (one of `CITY_HUES`); none = automatic, by visiting order. */
  hue?: number
}

/**
 * - `stay`: you sleep there (hotel nights).
 * - `day-trip`: there and back the same day, sleeping in the city you're staying in (Kyoto from Osaka).
 * - `stopover`: visited on the way to the next city, without sleeping there.
 */
export type StayKind = 'stay' | 'day-trip' | 'stopover'

export interface StayBase {
  name: string
  lat: number
  lng: number
  /** What it is (older bases have none). */
  kind?: 'hotel' | 'station' | 'other'
  /** The hotel option it was picked from, if any. */
  optionId?: string
  /** Its name and address in the local language, for the driver card. */
  local?: LocalNames
}

/**
 * A place's name and address in the local language, and how they read (romaji, transliteration), shown on the
 * "show to the driver" card (User's choice 5b-B from a mock, 2026-10-31).
 */
export interface LocalNames {
  name?: string
  nameReading?: string
  address?: string
  addressReading?: string
}

export type OptionKind = 'hotel' | 'restaurant' | 'place' | 'shop' | 'transport'
export type OptionStatus = 'idea' | 'favorite' | 'chosen' | 'discarded'

/** One fare of a transport option: "Classic", "+1 × 23 kg", R$ 5.640 seen on 2026-10-21. */
export interface OptionFare {
  /** Optional when there is only one. */
  name?: string
  bags?: string
  price?: Money
  /** "YYYY-MM-DD": when the price was seen (prices change from day to day). */
  seenOn?: string
}

/** Something being considered (hotel, restaurant, place…), to compare and pick. */
export interface TripOption {
  id: string
  tripId: string
  kind: OptionKind
  /** 'favorite' only in data saved before `favorite` (2026-11-02); read it with `isFavorite`. */
  status: OptionStatus
  /** The ★, apart from the status: an option stays a favorite when it goes into the itinerary. */
  favorite?: boolean
  name: string
  city?: string
  /** Hotel: per night; restaurant: per person; place: ticket; transport: per ticket. */
  price?: Money
  /** Restaurants, places, shops: the price is for the whole group, not per person. Copied to the place. */
  priceForGroup?: boolean
  /** Restaurants, places, shops: how many people go (default: the trip's travelers). Copied to the place. */
  people?: number
  /** Hotel: total for the stay, when known (overrides price × nights). */
  totalPrice?: Money
  /** Your own rating, 1–5. */
  rating?: number
  /** Type or specialty: "Ramen", "Temple", "Resort"… */
  category?: string
  /** Free text, e.g. "Lunch and dinner" (before `openingHours`; kept while it has text). */
  hours?: string
  /** Restaurants, places, shops: copied to the place when added to a day. */
  openingHours?: OpeningHours
  /** Restaurants: a reservation is needed; places: a ticket must be bought ahead. Copied to the place. */
  bookAhead?: BookAhead
  /** Restaurants, places, shops inside a building: floor and how to get there. Copied to the place. */
  inside?: Inside
  link?: string
  notes?: string
  lat?: number
  lng?: number
  googlePlaceId?: string
  address?: string
  googleFetchedAt?: string
  /** For transport options: mode, route, airline, fare… */
  journey?: Journey
  /**
   * Transport options: the ways to buy it (Light, Classic…), each with its
   * price and the day it was seen. The chosen one (`fareIndex`) is copied to
   * `price` and `journey.fare`, so the comparison, budget and bookings use it.
   */
  fares?: OptionFare[]
  fareIndex?: number
  /** What was created from this option: a place in a day, or a hotel stay / journey in the trip (an expense). */
  placeId?: string
  expenseId?: string
  createdAt: string
}

/** A photo of an option (hotel room, menu, view…), uploaded by the user and resized on the device. */
export interface OptionPhoto {
  id: string
  tripId: string
  optionId: string
  /** Position among the option's photos (0 first). */
  order: number
  /** JPEG image. */
  image: Blob
}

/** A vector tile of the offline map, "z/x/y" (shared by every trip that covers it). */
export interface MapTile {
  key: string
  data: ArrayBuffer
}

/** Offline map styles, fonts and icons: "style/liberty", "font/Noto Sans Regular/0-255", "sprite/ofm@2x.png"… */
export interface MapAsset {
  key: string
  data: ArrayBuffer | string
}

/** What was downloaded for a trip's offline map. */
export interface MapArea {
  tripId: string
  /** Keys of its tiles ("z/x/y"). */
  tiles: string[]
  bytes: number
  downloadedAt: string
  /** Most detailed zoom level downloaded around the places (the map zooms further by enlarging it). */
  detailZoom: number
}

export interface Day {
  id: string
  tripId: string
  date: string
  title: string
  /** Place ids in visiting order. */
  placeIds: string[]
  /** Going back to the city's base between places (or leaving from it), added by the user. */
  baseStops?: BaseStop[]
}

/**
 * "Back to base" between a day's places ("From base" when it comes first): a
 * stop with no details, only the way there (its legs use its id like a place's).
 */
export interface BaseStop {
  id: string
  /**
   * How many of the day's places come before it (0 = start of the day), so it
   * keeps its place in the day when places are reordered. "end" stays after
   * the last place when places are added.
   */
  slot: number | 'end'
  /** The stay whose base it is; `base` is a copy, kept in sync when that base changes. */
  stayId: string
  base: StayBase
}

export interface Place {
  id: string
  tripId: string
  dayId: string
  name: string
  lat: number
  lng: number
  /** Google place_id, when the place came from Google (may be stored indefinitely). */
  googlePlaceId?: string
  address?: string
  /** Its name and address in the local language, for the driver card. */
  local?: LocalNames
  /** When the Google-provided details (address, coordinates) were last fetched. */
  googleFetchedAt?: string
  /** Free text (markdown): history, tickets, opening hours, tips. */
  notes: string
  /** "HH:mm", local time at the destination. */
  plannedTime?: string
  /** Entry fee, ticket, average meal… per person unless `costForGroup`. */
  cost?: Money
  /** The cost is for the whole group (a private tour…), not per person. */
  costForGroup?: boolean
  /** How many people go to this place (default: the trip's travelers). */
  people?: number
  /** What it is (default "place"); decides the budget category of its cost. */
  kind?: PlaceKind
  /** Opening hours, entered by the user. Absent = unknown (treated as always open). */
  openingHours?: OpeningHours
  /** How long the visit takes, in minutes. */
  visitMinutes?: number
  /** Something to arrange before going (a reservation, a ticket): listed in the trip's checklist. */
  bookAhead?: BookAhead
  /** The reservation is made / the ticket bought (ticked in the checklist). */
  booked?: boolean
  /** Ticked in the Logbook during the trip (a row swiped right): skipped when looking for where you are. */
  visited?: boolean
  /** Inside a building (a mall, a tower): its floor, typed by the user. */
  inside?: Inside
}

/**
 * Where a place is inside a building, typed by the user (Google has no floors). Only kept with a floor:
 * the building and the way up are asked once a floor is typed.
 */
export interface Inside {
  /** As typed: "9", "9F", "B1", "9-10"… shown by `floorLabel`. */
  floor: string
  /** "Daimaru Shinsaibashi, North wing". */
  building?: string
  /** "Lifts behind the cosmetics hall". */
  way?: string
}

/** A place of a day: a sight, a restaurant, a shop (like the options it can come from) or anything else. */
export type PlaceKind = 'place' | 'restaurant' | 'shop' | 'other'

/** `either` = ticked on a place of a day, where it isn't known which one (options say). */
export type BookAhead = 'reservation' | 'ticket' | 'either'

/** "HH:mm" local times. A close at or before the open time ends after midnight ("00:00" = midnight). */
export interface TimeRange {
  open: string
  close: string
}

export interface OpeningHours {
  /**
   * Index 0 = Sunday … 6 = Saturday: that day's opening times in order
   * (several when it closes in between, e.g. 11:00–13:00 and 18:00–22:00);
   * null = closed that day.
   */
  days: (TimeRange[] | null)[]
  /** Entered day by day (otherwise the same hours every open day). */
  perDay?: boolean
  /** Free text, e.g. "last entry 16:30", "closed on holidays". */
  note?: string
}

export type ExpenseCategory = 'lodging' | 'transport' | 'food' | 'activities' | 'shopping' | 'other'

/** A cost not tied to a place or segment: hotel, rail pass, meals, souvenirs… */
export interface Expense {
  id: string
  tripId: string
  /** Day it belongs to; absent for trip-wide costs (hotel, insurance, passes). */
  dayId?: string
  category: ExpenseCategory
  description: string
  /** Total cost (for a hotel: all nights). */
  amount: Money
  notes?: string
  /** Set for hotel stays (category "lodging"). */
  hotel?: HotelStay
  /** Set for a trip between cities: flight, shinkansen… (category "transport"). */
  journey?: Journey
  /**
   * Hotels and journeys: reserved in real life (ticked by the user, like a
   * place's `booked`). Being here only means it is in the itinerary.
   */
  booked?: boolean
}

export interface HotelStay {
  name: string
  /** "YYYY-MM-DD" (optional: the nights can be typed instead). */
  checkIn?: string
  checkOut?: string
  nights: number
  /** Price per night, when the stay was entered that way (same currency as the amount). */
  perNight?: number
}

export type JourneyMode = 'flight' | 'shinkansen' | 'train' | 'bus' | 'ferry' | 'car'

/** Getting from one city to another (or from home): a flight, a shinkansen… */
export interface Journey {
  mode: JourneyMode
  /** City or airport/station, e.g. "Navegantes (NVT)" or "Shin-Osaka". */
  from: string
  to: string
  /** "YYYY-MM-DD" and "HH:mm", local time at departure. */
  date?: string
  time?: string
  /** Airline or operator. Airline names that match the airline guide show its baggage rules. */
  carrier?: string
  /** Flight or train number: "EK262", "Nozomi 21". */
  number?: string
  /** Cabin or car class: "Economy", "Premium economy", "Green Car"… */
  cabin?: string
  /** Fare family ("Saver", "Classic", "Light"): decides the checked baggage. */
  fare?: string
  /** Door-to-door time of the whole trip, connections included. */
  durationHours?: number
  /** Connections, e.g. "via Dubai". */
  stops?: string
  /** Has to be booked ahead (flights always; absent = only shinkansen, see `needsBooking`). */
  bookingNeeded?: boolean
  /**
   * Each flight (or train) of a trip with connections, in order. When set,
   * from/to/time/number/stops/durationHours are derived from them (see
   * withLegSummary) and carrier is the main airline (its baggage rules apply).
   */
  legs?: JourneyLeg[]
}

/** One flight of a journey with connections, as shown by Google Flights. */
export interface JourneyLeg {
  /** Airport, ideally with its code: "São Paulo (GRU)". */
  from: string
  to: string
  /** "HH:mm" local times. */
  departTime?: string
  arriveTime?: string
  /** Days after the journey's date (Google's "+1", "+2"). */
  departDay?: number
  arriveDay?: number
  /** Time on board in minutes (local times can't give it: time zones differ). */
  minutes?: number
  carrier?: string
  number?: string
  /** "Airbus A350" */
  aircraft?: string
}

/** One step of a leg, e.g. "walk 400 m" or "Ginza Line from Kanda to Asakusa". */
export interface Segment extends RouteSegment {
  id: string
  notes?: string
}

/**
 * How to get from one place to the next. Stored per (from, to) pair, so a
 * leg survives reordering: if the two places become consecutive again, it
 * shows up again.
 */
export interface Leg {
  id: string
  tripId: string
  fromPlaceId: string
  toPlaceId: string
  segments: Segment[]
  /** Where the current segments came from. */
  source: 'manual' | 'google' | 'navitime'
  fetchedAt?: string
  /** Last route suggestions, kept so choosing another one costs no request. */
  alternatives?: RouteOption[]
  /** Date the suggestions were computed for (may differ from the trip day). */
  alternativesDate?: string
}
