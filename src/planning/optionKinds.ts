import type { BookAhead, OptionKind, OptionStatus, PlaceKind } from '../db/model'
import type { IconName } from '../iconPaths'
import { t } from '../i18n/t'

export const OPTION_KINDS: OptionKind[] = ['hotel', 'restaurant', 'place', 'shop', 'transport']

/** Kinds of options that become places of a day, priced per person (hotels and transport go into the trip instead). */
export const DAY_KINDS: OptionKind[] = ['restaurant', 'place', 'shop']

export const PLACE_KINDS: PlaceKind[] = ['place', 'restaurant', 'shop', 'other']

/** Plain text: shown in a dropdown, which can't hold icons. */
export const PLACE_KIND_LABEL: Record<PlaceKind, string> = {
  place: t('Place'),
  restaurant: t('Restaurant'),
  shop: t('Shop'),
  other: t('Other'),
}

/** Line icon of each kind (see iconPaths.ts). */
export const KIND_ICON: Record<OptionKind, IconName> = {
  hotel: 'home',
  restaurant: 'food',
  place: 'binoculars',
  shop: 'bag',
  transport: 'plane',
}

/** Icon of a place's kind: before its name on the day's cards and as the kind choice in its editor. */
export const PLACE_KIND_ICON: Record<PlaceKind, IconName> = {
  place: 'binoculars',
  restaurant: 'food',
  shop: 'bag',
  other: 'sparkle',
}

export const KIND_PLURAL: Record<OptionKind, string> = {
  hotel: t('Hotels'),
  restaurant: t('Restaurants'),
  place: t('Places'),
  shop: t('Shops'),
  transport: t('Transport'),
}

export const KIND_SINGULAR: Record<OptionKind, string> = {
  hotel: t('Hotel'),
  restaurant: t('Restaurant'),
  place: t('Place'),
  shop: t('Shop'),
  transport: t('Transport'),
}

/** What the price means for each kind. */
export const PRICE_LABEL: Record<OptionKind, string> = {
  hotel: t('Price per night'),
  restaurant: t('Price per person'),
  place: t('Ticket'),
  shop: t('Budget'),
  transport: t('Price per ticket'),
}

/** Common types, picked with one tap (anything else can be typed). */
export const CATEGORY_PRESETS: Record<OptionKind, string[]> = {
  hotel: ['Business hotel', 'Ryokan', 'Resort', 'Hostel', 'Capsule hotel', 'Apartment'],
  restaurant: ['Ramen', 'Sushi', 'Izakaya', 'Yakiniku', 'Cafe', 'Street food'],
  place: ['Temple / shrine', 'Museum', 'Park / garden', 'Viewpoint', 'Theme park', 'Neighborhood'],
  shop: ['Anime / manga', 'Souvenirs', 'Records', 'Fashion', 'Department store', 'Market'],
  transport: [],
}

const PRESET_TYPES = new Set(Object.values(CATEGORY_PRESETS).flat())

/**
 * An option's type as shown: a preset is saved in English (so the chips match it in any language) and shown in the
 * app's language ("Business hotel" → "Hotel executivo"); a type typed by the user is shown as typed.
 */
export function typeLabel(category: string): string {
  return PRESET_TYPES.has(category) ? t(category) : category
}

/** What has to be arranged before going, for the kinds that can need it. */
export const BOOK_AHEAD_FOR: Partial<Record<OptionKind | PlaceKind, BookAhead>> = {
  restaurant: 'reservation',
  place: 'ticket',
}

export const BOOK_AHEAD_LABEL: Record<BookAhead, string> = {
  reservation: t('Reservation needed'),
  ticket: t('Ticket needed'),
  either: t('Ticket/Reservation needed'),
}

/** One word for tables, tickets, hotels and flights alike (User's rule, 2026-10-27). */
export const BOOKED_LABEL: Record<BookAhead, string> = {
  reservation: 'Booked',
  ticket: 'Booked',
  either: 'Booked',
}

export const STATUS_LABEL: Record<OptionStatus, string> = {
  idea: 'Idea',
  favorite: 'Favorite',
  chosen: 'Chosen',
  discarded: 'Discarded',
}
