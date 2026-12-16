// The additional estimates typed on the Budget page (`Trip.estimates`): changed one at a time from "Your estimates"
// (User's choice V1, 2026-12-16). Each write reads the trip again, so two quick changes never undo each other.

import type { Money } from '../routing/types'
import type { Estimate } from './model'
import { db } from './db'
import { updateTrip } from './trips'

async function estimatesOf(tripId: string): Promise<Estimate[]> {
  return (await db.trips.get(tripId))?.estimates ?? []
}

/** Changes one estimate; `spent: undefined` takes "spent" off (not yet). */
export async function changeEstimate(tripId: string, id: string, patch: Partial<Omit<Estimate, 'id'>>): Promise<void> {
  const all = await estimatesOf(tripId)
  const next = all.map((e) => {
    if (e.id !== id) return e
    const changed: Estimate = { ...e, ...patch }
    if ('spent' in patch && !patch.spent) delete changed.spent
    return changed
  })
  await updateTrip(tripId, { estimates: next })
}

/** What an itinerary item really cost (`Trip.itinerarySpent`); undefined = back to not yet. */
export async function setItinerarySpent(tripId: string, key: string, spent: Money | undefined): Promise<void> {
  const next = { ...(await db.trips.get(tripId))?.itinerarySpent }
  if (spent) next[key] = spent
  else delete next[key]
  await updateTrip(tripId, { itinerarySpent: next })
}

/** Deletes one estimate; returns how to put it back where it was (Undo). */
export async function deleteEstimate(tripId: string, id: string): Promise<() => Promise<void>> {
  const all = await estimatesOf(tripId)
  const index = all.findIndex((e) => e.id === id)
  const removed = all[index]
  await updateTrip(tripId, { estimates: all.filter((e) => e.id !== id) })
  return async () => {
    if (!removed) return
    const now = await estimatesOf(tripId)
    if (now.some((e) => e.id === id)) return
    await updateTrip(tripId, { estimates: [...now.slice(0, index), removed, ...now.slice(index)] })
  }
}
